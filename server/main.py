from pathlib import Path
from fastapi import FastAPI, HTTPException, Depends, status, Request
from fastapi.security import OAuth2PasswordBearer, OAuth2PasswordRequestForm
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, EmailStr
from database import get_database
from auth_utils import get_password_hash, verify_password, create_access_token, verify_token
from pymongo import MongoClient
from datetime import timedelta
from typing import Optional
from googlesearch import search
import os

app = FastAPI(title="VisionForensics Backend")

# CORS Config - allow requests from frontend
origins = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:5174",
    "http://127.0.0.1:5174",
]

allowed_origins_env = os.getenv("ALLOWED_ORIGINS")
if allowed_origins_env:
    origins.extend([origin.strip() for origin in allowed_origins_env.split(",")])

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Static files for uploaded images
from fastapi.staticfiles import StaticFiles
uploads_path = Path("./uploads")
uploads_path.mkdir(exist_ok=True)
app.mount("/uploads", StaticFiles(directory=str(uploads_path)), name="uploads")

# Models
class UserCreate(BaseModel):
    first_name: str
    last_name: str
    email: EmailStr
    password: str
    role: Optional[str] = "user"

class UserLogin(BaseModel):
    email: EmailStr
    password: str

class UserResponse(BaseModel):
    email: str
    first_name: Optional[str] = None
    last_name: Optional[str] = None
    id: str
    role: Optional[str] = "user"

class AggregatorProfile(BaseModel):
    org_name: str
    phone: Optional[str] = None
    address: Optional[str] = None
    service_areas: Optional[list[str]] = None
    capabilities: Optional[list[str]] = None

class BuyerProfile(BaseModel):
    org_name: Optional[str] = None
    phone: Optional[str] = None
    address: Optional[str] = None
    preferred_materials: Optional[list[str]] = None
    budget_range: Optional[str] = None

class GarbageAlertCreate(BaseModel):
    address: str
    note: Optional[str] = None
    email: Optional[str] = None
    recipient_email: EmailStr  # Required - aggregator to notify
    waste_details: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None


class PickupSchedule(BaseModel):
    scheduled_time: str  # ISO format datetime


class PickupStatusUpdate(BaseModel):
    status: str  # EnRoute | Arrived | Collected | Completed

class MarketListingCreate(BaseModel):
    item_type: str
    quantity: int
    unit_price: float
    description: Optional[str] = None
    photo: Optional[str] = None

def send_email_notification(to_email: str, subject: str, body: str) -> bool:
    try:
        import smtplib
        from email.mime.text import MIMEText
        smtp_host = os.getenv("SMTP_HOST")
        smtp_port = int(os.getenv("SMTP_PORT", "587"))
        smtp_user = os.getenv("SMTP_USER")
        smtp_pass = os.getenv("SMTP_PASS")
        from_email = os.getenv("FROM_EMAIL", smtp_user or "noreply@example.com")
        if not (smtp_host and smtp_user and smtp_pass):
            print("ℹ️ SMTP not configured; skipping email send")
            return False
        msg = MIMEText(body)
        msg["Subject"] = subject
        msg["From"] = from_email
        msg["To"] = to_email
        with smtplib.SMTP(smtp_host, smtp_port) as server:
            server.starttls()
            server.login(smtp_user, smtp_pass)
            server.sendmail(from_email, [to_email], msg.as_string())
        print(f"✅ Email sent to {to_email}")
        return True
    except Exception as e:
        print(f"❌ Failed to send email: {e}")
        return False

class Token(BaseModel):
    access_token: str
    token_type: str

# Auth Dependency
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="login")

def get_current_user(token: str = Depends(oauth2_scheme), db = Depends(get_database)):
    payload = verify_token(token)
    if not payload:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Could not validate credentials",
            headers={"WWW-Authenticate": "Bearer"},
        )
    email: str = payload.get("sub")
    user = db.users.find_one({"email": email})
    if user is None:
        raise HTTPException(status_code=401, detail="User not found")
    return {
        "email": user["email"], 
        "first_name": user.get("first_name"), 
        "last_name": user.get("last_name"), 
        "id": str(user["_id"]),
        "role": user.get("role", "user")
    }

# Routes
@app.get("/")
def read_root():
    return {"message": "VisionForensics Backend (MongoDB) is running"}

@app.post("/register", response_model=dict)
def register(user: UserCreate, db = Depends(get_database)):
    if db.users.find_one({"email": user.email}):
        raise HTTPException(status_code=400, detail="Email already registered")
    
    hashed_password = get_password_hash(user.password)
    # Basic role validation
    role_value = (user.role or "user").lower()
    if role_value not in {"user", "aggregator", "buyer"}:
        raise HTTPException(status_code=400, detail="Invalid role")
    user_dict = {
        "email": user.email,
        "password": hashed_password,
        "first_name": user.first_name,
        "last_name": user.last_name,
        "role": role_value
    }
    result = db.users.insert_one(user_dict)
    return {"message": "User created successfully", "userId": str(result.inserted_id)}

@app.post("/login", response_model=Token)
def login(user_data: UserLogin, db = Depends(get_database)):
    user = db.users.find_one({"email": user_data.email})
    if not user or not verify_password(user_data.password, user["password"]):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email or password",
            headers={"WWW-Authenticate": "Bearer"},
        )
    
    access_token_expires = timedelta(minutes=30)
    access_token = create_access_token(
        data={"sub": user["email"]}, expires_delta=access_token_expires
    )
    return {"access_token": access_token, "token_type": "bearer"}


from fastapi import File, UploadFile
import io
import uuid
from PIL import Image
import cv2
import numpy as np
import os
import google.generativeai as genai
from dotenv import load_dotenv
from datetime import datetime
from bson.objectid import ObjectId

# Import our custom modules
from yolo_detector import YOLODetector
from ocr_extractor import OCRExtractor

# Load environment variables
load_dotenv()

# Configure Gemini with the old but stable SDK
GENAI_API_KEY = os.getenv("GEMINI_API_KEY")

# Clear any potentially conflicting environment variables
# (Found an OpenAI key in GOOGLE_API_KEY in the environment)
if "GOOGLE_API_KEY" in os.environ:
    os.environ.pop("GOOGLE_API_KEY")

genai.configure(api_key=GENAI_API_KEY)
# We test these in order until one works. This key has unusual model accessibility.
AI_MODELS = ['gemini-2.0-flash', 'gemini-2.5-flash', 'gemini-pro']

# Initialize YOLO detector and OCR extractor
print("🚀 Initializing YOLO detector and OCR extractor...")
yolo_detector = YOLODetector(model_dir="./models")
ocr_extractor = OCRExtractor(languages=['en'])
print("✅ Initialization complete")

@app.post("/analyze-food")
async def analyze_food(front_image: UploadFile = File(...), back_image: UploadFile = File(...)):
    try:
        print("\n" + "="*60)
        print("🔍 Starting Food Product Analysis")
        print("="*60)
        
        # Read images
        front_content = await front_image.read()
        back_content = await back_image.read()

        # Convert to PIL Images for Gemini
        front_pil = Image.open(io.BytesIO(front_content))
        back_pil = Image.open(io.BytesIO(back_content))

        # Step 1: YOLO Object Detection
        print("\n📦 Step 1: YOLOv8 Object Detection")
        yolo_detections = yolo_detector.detect(front_content, confidence_threshold=0.4)
        detected_object = None
        
        if yolo_detections:
            detected_object = yolo_detector.get_primary_object(yolo_detections)
            print(f"   ✅ YOLOv8 detected: {detected_object}")
        else:
            print("   ℹ️  No objects detected by YOLOv8")
        
        # Step 2: OCR Text Extraction
        print("\n📝 Step 2: OCR Text Extraction")
        ocr_data = ocr_extractor.extract_from_both_images(front_content, back_content)
        
        product_name = ocr_data.get("product_name")
        expiry_date = ocr_data.get("expiry_date")
        all_text = ocr_data.get("all_text", "")
        
        print(f"   Product Name: {product_name or 'Not detected'}")
        print(f"   Expiry Date: {expiry_date or 'Not detected'}")
        print(f"   Extracted Text Length: {len(all_text)} characters")
        
        # Step 3: Google Search
        print("\n🌐 Step 3: Google Search")
        search_query = product_name or detected_object
        
        # If the search query is too short or generic, try to use more text
        if (not search_query or len(search_query) < 4) and all_text:
             # Take the first 30 chars of all_text if no good name found
             search_query = all_text[:30].replace('\n', ' ').strip()
             print(f"   ℹ️  Using extended text for search: {search_query}")
        
        if not search_query:
            search_query = "sustainable food waste recycling"

        search_results = []
        try:
            if search_query:
                print(f"   Searching for: {search_query} sustainability reuse")
                results = search(search_query + " sustainability reuse", num_results=3, advanced=True)
                for result in results:
                    search_results.append({
                        "title": result.title,
                        "url": result.url,
                        "description": result.description
                    })
                print(f"   ✅ Found {len(search_results)} search results")
        except Exception as e:
            print(f"   ⚠️ Google Search failed: {e}")

        # Step 4: Build Enhanced Prompt for Gemini
        print("\n🤖 Step 4: Building Enhanced Gemini Prompt")
        
        context_parts = []
        
        if detected_object:
            context_parts.append(f"YOLO detected this as: {detected_object}")
        
        if product_name:
            context_parts.append(f"OCR extracted product name: {product_name}")
        
        if expiry_date:
            context_parts.append(f"OCR extracted expiry date: {expiry_date}")
        
        if all_text and len(all_text) > 10:
            context_parts.append(f"OCR extracted text: {all_text[:500]}")  # Limit to 500 chars
        
        context_info = "\n".join(context_parts) if context_parts else "No automated detection available."
        
        prompt = f"""You are an expert in food safety and sustainability.

**Automated Detection Results:**
{context_info}

**Your Task:**
Please analyze the provided images of this food product (front and back) and:

1. **Identify the Product**: Confirm or identify what this product is. Use the automated detection results above as hints, but verify with the images.

2. **Check Expiry Information**: Look for expiry dates, best before dates, or use by dates on the packaging. If found, mention it.

3. **Sustainability Suggestions**: Assuming this product IS EXPIRED or about to expire, provide 3-5 creative and practical ways to reuse it instead of throwing it away. Think outside the box!

Examples:
- Expired milk → Plant fertilizer, facial cleanser, leather conditioner
- Expired bread → Croutons, breadcrumbs, bird feed, compost
- Expired yogurt → Face mask, plant fertilizer, cleaning agent
- Expired coffee → Deodorizer, exfoliant, plant fertilizer, pest repellent

**Format your response as:**

## Product Identified
[Product name and brief description]

## Expiry Information
[Expiry date if visible, or "Not visible on packaging"]

## Sustainability Reuse Suggestions
- [Suggestion 1 with brief explanation]
- [Suggestion 2 with brief explanation]
- [Suggestion 3 with brief explanation]
- [Suggestion 4 with brief explanation]
- [Suggestion 5 with brief explanation]

Keep it practical, creative, and helpful!
"""
        
        # Step 4: Call Gemini API with Fallbacks
        print(f"\n🌟 Step 4: Calling Gemini API...")
        result_text = None
        for model_name in AI_MODELS:
            try:
                print(f"   🚀 Trying model: {model_name}")
                model_instance = genai.GenerativeModel(model_name)
                response = model_instance.generate_content([prompt, front_pil, back_pil])
                
                if response and response.text:
                    result_text = response.text
                    print(f"   ✅ Gemini response received from {model_name}")
                    break
            except Exception as e:
                print(f"   ⚠️ Model {model_name} failed: {str(e)[:100]}")
                continue

        if not result_text:
            # Fallback response generation
            print("   ℹ️  Generating fallback response (all AI models failed)")
            import traceback
            traceback.print_exc()
            
            # Fallback response generation
            print("   ℹ️  Generating fallback response due to API error")
            
            product_id = detected_object or product_name or "Unknown Product"
            expiry_info = expiry_date or "Not detected"
            
            result_text = f"""## Product Identified
{product_id} (Automated Detection)

## Expiry Information
{expiry_info}

## Sustainability Reuse Suggestions
**Note: AI generation is currently unavailable due to high traffic.**

Please check the Google Search results below for specific sustainability ideas for **{product_id}**.

General ideas for expired food:
- **Composting**: Most organic waste can be composted.
- **Animal Feed**: Some expired grains or breads can be used for bird or animal feed.
- **Fertilizer**: Products like milk or coffee grounds can be good for plants.
"""
            # We continue execution instead of raising an exception, 
            # so the user still gets the OCR/Search results.

        # Prepare classification label
        classification_label = (detected_object or product_name or "AI Analyzed")
        
        print("\n" + "="*60)
        print(f"✅ Analysis Complete")
        print("="*60 + "\n")
        
        return {
            "result": result_text,
            "classification": classification_label,
            "metadata": {
                "yolo_detected": detected_object,
                "ocr_product_name": product_name,
                "ocr_expiry_date": expiry_date,
                "google_search_results": search_results,
                "is_fallback": False
            }
        }

    except HTTPException as he:
        raise he
    except Exception as e:
        print(f"\n❌ Error in analyze_food: {str(e)}")
        import traceback
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(e))


# YOLO class to waste cluster mapping
YOLO_TO_CLUSTER = {
    "paper": "Paper",
    "cardboard": "Cardboard",
    "metal": "Metal",
    "plastic": "Plastic",
    "glass": "Glass",
    "bottle": "Plastic",
    "can": "Metal",
    "trash": "Trash",
}

@app.post("/analyze-garbage")
async def analyze_garbage(image: UploadFile = File(...), request: Request = None, db = Depends(get_database)):
    try:
        print("\n" + "="*60)
        print("🗑️ Starting Garbage Analysis")
        print("="*60)
        
        content = await image.read()
        
        # YOLO Object Detection
        print("\n📦 Running YOLOv8 detection...")
        detections = yolo_detector.detect(content, confidence_threshold=0.4)
        
        counts = {}
        if detections:
            for det in detections:
                cls = det['class']
                counts[cls] = counts.get(cls, 0) + 1
        
        print(f"   ✅ Counts: {counts}")
        
        # Resolve primary predicted cluster
        predicted_cluster = "Trash"
        if counts:
            primary_class = max(counts, key=counts.get)
            predicted_cluster = YOLO_TO_CLUSTER.get(primary_class.lower(), "Trash")
        
        # Get aggregator_id from auth if present
        aggregator_id = ""
        if request:
            auth_header = request.headers.get("Authorization", "")
            if auth_header.startswith("Bearer "):
                token = auth_header.split(" ", 1)[1]
                payload = verify_token(token)
                if payload:
                    user = db.users.find_one({"email": payload.get("sub")})
                    if user:
                        aggregator_id = str(user["_id"])
        
        # Save image and create persistent item
        uploads_dir = Path("./uploads")
        uploads_dir.mkdir(exist_ok=True)
        file_ext = image.filename.split(".")[-1] if image.filename and "." in image.filename else "jpg"
        unique_id = str(uuid.uuid4())
        image_filename = f"{unique_id}.{file_ext}"
        image_path = uploads_dir / image_filename
        image_path.write_bytes(content)
        image_url = f"/uploads/{image_filename}"
        
        now = datetime.utcnow()
        item_doc = {
            "image_url": image_url,
            "predicted_cluster": predicted_cluster,
            "aggregator_id": aggregator_id,
            "status": "Available",
            "base_price": None,
            "auction_end_time": None,
            "sold_price": None,
            "buyer_id": None,
            "created_at": now,
            "sold_at": None,
        }
        item_result = db.items.insert_one(item_doc)
        item_id = str(item_result.inserted_id)
        
        return {
            "counts": counts,
            "raw_detections": detections,
            "item_id": item_id,
        }
    except Exception as e:
        print(f"❌ Error in analyze_garbage: {str(e)}")
        import traceback
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/analyze-item")
async def analyze_item(image: UploadFile = File(...)):
    """
    Accepts a single image of any object (not just food) and returns
    Gemini-powered creative sustainability / reuse suggestions.
    """
    try:
        print("\n" + "="*60)
        print("♻️  Starting Item Reuse Analysis")
        print("="*60)

        content = await image.read()
        pil_image = Image.open(io.BytesIO(content))

        # YOLO detection for context
        print("\n📦 Running YOLOv8 detection...")
        detections = yolo_detector.detect(content, confidence_threshold=0.3)
        detected_object = None
        if detections:
            detected_object = yolo_detector.get_primary_object(detections)
            print(f"   ✅ Detected: {detected_object}")
        else:
            print("   ℹ️  No YOLO detection")

        # Build prompt for Gemini
        context = f"YOLO detected: {detected_object}" if detected_object else "No automated detection available."

        prompt = f"""You are a creative sustainability and circular-economy expert.

**Automated Detection (hint only — verify from the image):**
{context}

**Your Task:**
Look at the image carefully and:

1. **Identify the Item**: What is this object? Describe it briefly.

2. **Current Condition**: Does it look new, used, worn-out, or damaged?

3. **Creative Reuse & Sustainability Suggestions**: Give 5 imaginative, practical ways this specific item can be reused, upcycled, repurposed, or sustainably disposed of — instead of being thrown away.

Think beyond the obvious! Consider:
- DIY projects / upcycling
- Donation / community sharing
- Material recovery
- Artistic / decorative reuse
- Functional second-life uses

**Examples of thinking style:**
- Old jeans → tote bag, pocket organiser, denim patches, garden kneeling pad, compost
- Broken umbrella → walking stick, plant support, wind chime frame, fabric scraps for crafts
- Empty glass jar → herb garden, candle holder, dry-goods storage, desk organiser, snow globe
- Old t-shirt → cleaning rags, tote bag, dog toy, yarn for knitting, window cleaner

**Format your response as:**

## Item Identified
[Name and brief description]

## Condition Assessment
[New / Used / Worn / Damaged — one line]

## ♻️ Creative Reuse Suggestions
- **[Idea 1]**: [Short explanation]
- **[Idea 2]**: [Short explanation]
- **[Idea 3]**: [Short explanation]
- **[Idea 4]**: [Short explanation]
- **[Idea 5]**: [Short explanation]

## 🌍 Eco Impact
[One sentence on the environmental benefit of reusing this item]

Be inspiring, specific, and practical!
"""

        print(f"\n🌟 Calling Gemini API with Fallbacks...")
        result_text = None
        for model_name in AI_MODELS:
            try:
                print(f"   🚀 Trying model: {model_name}")
                model_instance = genai.GenerativeModel(model_name)
                response = model_instance.generate_content([prompt, pil_image])
                
                if response and response.text:
                    result_text = response.text
                    print(f"   ✅ Gemini response received from {model_name}")
                    break
            except Exception as e:
                print(f"   ⚠️ Model {model_name} failed: {str(e)[:100]}")
                continue

        if not result_text:
            print("   ⚠️ All Gemini models failed. Using static fallback.")
            import traceback
            traceback.print_exc()
            item_name = detected_object or "this item"
            result_text = f"""## Item Identified
{item_name.title()} (Auto-detected)

## Condition Assessment
Could not assess — AI temporarily unavailable.

## ♻️ Creative Reuse Suggestions
- **Donate**: If still functional, donate to a local charity or community group.
- **Repurpose**: Explore DIY projects to give {item_name} a new purpose.
- **Recycle**: Check local recycling guidelines for proper material disposal.
- **Repair**: Consider repairing instead of replacing.
- **Compost**: If organic materials are involved, compost them.

## 🌍 Eco Impact
Reusing items reduces landfill waste and conserves the energy used in manufacturing new products.
"""

        print("\n" + "="*60)
        print("✅ Item Analysis Complete")
        print("="*60 + "\n")

        return {
            "result": result_text,
            "classification": detected_object or "AI Analyzed",
            "metadata": {
                "yolo_detected": detected_object,
                "raw_detections": detections or []
            }
        }

    except HTTPException as he:
        raise he
    except Exception as e:
        print(f"\n❌ Error in analyze_item: {str(e)}")
        import traceback
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/users/me")
def read_users_me(current_user: dict = Depends(get_current_user)):
    return current_user

# Aggregators
@app.post("/aggregators/profile")
def upsert_aggregator_profile(profile: AggregatorProfile, current_user: dict = Depends(get_current_user), db = Depends(get_database)):
    if current_user.get("role", "user").lower().strip() != "aggregator":
        raise HTTPException(status_code=403, detail="Only aggregators can update profiles")
    db.aggregators.update_one(
        {"user_id": current_user["id"]},
        {"$set": {
            "user_id": current_user["id"],
            "email": current_user["email"],
            "org_name": profile.org_name,
            "phone": profile.phone,
            "address": profile.address,
            "service_areas": profile.service_areas or [],
            "capabilities": profile.capabilities or []
        }},
        upsert=True
    )
    return {"message": "Aggregator profile updated"}

@app.get("/aggregators/stats")
def get_aggregator_stats(current_user: dict = Depends(get_current_user), db = Depends(get_database)):
    if current_user.get("role", "user").lower().strip() != "aggregator":
        raise HTTPException(status_code=403, detail="Only aggregators can view stats")
        
    available_listings = db.market_listings.count_documents({"aggregator_id": current_user["id"], "status": "available"})
    sold_listings = db.market_listings.count_documents({"aggregator_id": current_user["id"], "status": "sold"})
    
    # Calculate revenue from COMPLETED transactions
    pipeline = [
        {"$match": {"aggregator_id": current_user["id"], "status": "completed"}},
        {"$group": {"_id": None, "total": {"$sum": "$total_cost"}}}
    ]
    revenue_cursor = db.buyer_transactions.aggregate(pipeline)
    revenue_list = list(revenue_cursor)
    total_revenue = revenue_list[0]["total"] if revenue_list else 0
    
    return {
        "available_listings": available_listings,
        "sold_listings": sold_listings,
        "total_revenue": total_revenue
    }

@app.post("/buyers/profile")
def upsert_buyer_profile(profile: BuyerProfile, current_user: dict = Depends(get_current_user), db = Depends(get_database)):
    if current_user.get("role", "user").lower().strip() != "buyer":
        raise HTTPException(status_code=403, detail="Only buyers can update profiles")
    db.buyers.update_one(
        {"user_id": current_user["id"]},
        {"$set": {
            "user_id": current_user["id"],
            "email": current_user["email"],
            "org_name": profile.org_name,
            "phone": profile.phone,
            "address": profile.address,
            "preferred_materials": profile.preferred_materials or [],
            "budget_range": profile.budget_range or ""
        }},
        upsert=True
    )
    return {"message": "Buyer profile updated"}

@app.get("/buyers/profile")
def get_buyer_profile(current_user: dict = Depends(get_current_user), db = Depends(get_database)):
    if current_user.get("role", "user").lower().strip() != "buyer":
        raise HTTPException(status_code=403, detail="Only buyers can view profiles")
    profile = db.buyers.find_one({"user_id": current_user["id"]})
    if not profile:
        return {}
    return {
        "org_name": profile.get("org_name"),
        "phone": profile.get("phone"),
        "address": profile.get("address"),
        "preferred_materials": profile.get("preferred_materials", []),
        "budget_range": profile.get("budget_range")
    }

# Garbage Alerts / Pickup Requests
@app.post("/alerts/garbage")
def create_garbage_alert(alert: GarbageAlertCreate, request: Request, db = Depends(get_database)):
    auth_header = request.headers.get("Authorization", "")
    email = None
    user_id = None
    if auth_header.startswith("Bearer "):
        token = auth_header.split(" ", 1)[1]
        payload = verify_token(token)
        if payload:
            email = payload.get("sub")
            user = db.users.find_one({"email": email})
            if user:
                user_id = str(user["_id"])
    if not email:
        email = alert.email
    if not email:
        raise HTTPException(status_code=401, detail="Could not validate credentials")
    alert_doc = {
        "user_id": user_id or "",
        "email": email,
        "address": alert.address,
        "note": alert.note or "",
        "recipient_email": alert.recipient_email,
        "waste_details": alert.waste_details or "",
        "latitude": alert.latitude,
        "longitude": alert.longitude,
        "status": "Requested",
        "aggregator_id": None,
        "aggregator_email": None,
        "scheduled_time": None,
        "created_at": datetime.utcnow()
    }
    result = db.alerts.insert_one(alert_doc)
    email_sent = False
    if alert.recipient_email:
        subject = "New Garbage Pickup Alert"
        body = f"""A new garbage pickup alert has been created.

Address: {alert.address}
Note: {alert.note or "-"}
From: {email}
"""
        email_sent = send_email_notification(alert.recipient_email, subject, body)
    return {"message": "Pickup request created", "id": str(result.inserted_id), "email_sent": email_sent}


@app.get("/pickup-requests")
def get_my_pickup_requests(current_user: dict = Depends(get_current_user), db = Depends(get_database)):
    """Return pickup requests for the current user."""
    cursor = db.alerts.find({"$or": [{"user_id": current_user["id"]}, {"email": current_user["email"]}]}).sort("created_at", -1)
    requests = []
    for r in cursor:
        requests.append({
            "id": str(r["_id"]),
            "address": r.get("address") or "",
            "note": r.get("note") or "",
            "waste_details": r.get("waste_details") or "",
            "status": r.get("status", "Requested"),
            "scheduled_time": r.get("scheduled_time"),
            "created_at": r.get("created_at"),
            "aggregator_email": r.get("aggregator_email"),
        })
    return {"requests": requests}

@app.get("/aggregators/alerts")
def list_garbage_alerts(status: Optional[str] = None, mine: Optional[bool] = False, current_user: dict = Depends(get_current_user), db = Depends(get_database)):
    if current_user.get("role", "user").lower().strip() != "aggregator":
        raise HTTPException(status_code=403, detail="Only aggregators can view alerts")
    query = {"status": {"$nin": ["resolved", "Rejected", "Completed"]}}
    if status == "Requested":
        query = {"status": {"$in": ["Requested", "new"]}}
    elif status:
        query = {"status": status}
    if mine:
        query["aggregator_id"] = current_user["id"]
    raw = db.alerts.find(query).sort("created_at", -1)
    alerts = []
    for a in raw:
        alerts.append({
            "id": str(a.get("_id")),
            "user_id": a.get("user_id", ""),
            "email": a.get("email", ""),
            "address": a.get("address", ""),
            "note": a.get("note", ""),
            "waste_details": a.get("waste_details", ""),
            "latitude": a.get("latitude"),
            "longitude": a.get("longitude"),
            "status": a.get("status", "Requested"),
            "aggregator_id": a.get("aggregator_id"),
            "scheduled_time": a.get("scheduled_time"),
            "created_at": a.get("created_at"),
            "recipient_email": a.get("recipient_email", None)
        })
    return {"alerts": alerts}

@app.patch("/aggregators/alerts/{alert_id}/resolve")
def resolve_garbage_alert(alert_id: str, current_user: dict = Depends(get_current_user), db = Depends(get_database)):
    if current_user.get("role", "user").lower().strip() != "aggregator":
        raise HTTPException(status_code=403, detail="Only aggregators can resolve alerts")
    try:
        oid = ObjectId(alert_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid alert id")
    alert_doc = db.alerts.find_one({"_id": oid})
    if not alert_doc:
        raise HTTPException(status_code=404, detail="Alert not found")
    res = db.alerts.update_one({"_id": oid}, {"$set": {"status": "Completed", "resolved_at": datetime.utcnow()}})
    if res.matched_count == 0:
        raise HTTPException(status_code=404, detail="Alert not found")
    user_email = alert_doc.get("email")
    notified = False
    if user_email:
        subject = "Your Garbage Pickup Request Has Been Completed"
        body = f"""Hello,

Your garbage pickup request has been completed by an aggregator.

Address: {alert_doc.get('address', '-')}
Note: {alert_doc.get('note', '-')}
Completed At: {datetime.utcnow().isoformat()} UTC

Thank you for contributing to a cleaner environment.
"""
        notified = send_email_notification(user_email, subject, body)
    return {"message": "Alert resolved", "user_notified": notified}


@app.patch("/aggregators/alerts/{alert_id}/accept")
def accept_pickup_request(alert_id: str, current_user: dict = Depends(get_current_user), db = Depends(get_database)):
    if current_user.get("role", "user").lower().strip() != "aggregator":
        raise HTTPException(status_code=403, detail="Only aggregators can accept requests")
    try:
        oid = ObjectId(alert_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid alert id")
    doc = db.alerts.find_one({"_id": oid})
    if not doc:
        raise HTTPException(status_code=404, detail="Request not found")
    if doc.get("status") != "Requested":
        raise HTTPException(status_code=400, detail="Request is no longer available")
    db.alerts.update_one({"_id": oid}, {"$set": {"status": "Accepted", "aggregator_id": current_user["id"], "aggregator_email": current_user["email"]}})
    return {"message": "Pickup request accepted"}


@app.patch("/aggregators/alerts/{alert_id}/reject")
def reject_pickup_request(alert_id: str, current_user: dict = Depends(get_current_user), db = Depends(get_database)):
    if current_user.get("role", "user").lower().strip() != "aggregator":
        raise HTTPException(status_code=403, detail="Only aggregators can reject requests")
    try:
        oid = ObjectId(alert_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid alert id")
    doc = db.alerts.find_one({"_id": oid})
    if not doc:
        raise HTTPException(status_code=404, detail="Request not found")
    if doc.get("status") != "Requested":
        raise HTTPException(status_code=400, detail="Request is no longer available")
    db.alerts.update_one({"_id": oid}, {"$set": {"status": "Rejected"}})
    return {"message": "Pickup request rejected"}


@app.patch("/aggregators/alerts/{alert_id}/schedule")
def schedule_pickup(alert_id: str, body: PickupSchedule, current_user: dict = Depends(get_current_user), db = Depends(get_database)):
    if current_user.get("role", "user").lower().strip() != "aggregator":
        raise HTTPException(status_code=403, detail="Only aggregators can schedule pickups")
    try:
        oid = ObjectId(alert_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid alert id")
    doc = db.alerts.find_one({"_id": oid})
    if not doc:
        raise HTTPException(status_code=404, detail="Request not found")
    if doc.get("status") != "Accepted":
        raise HTTPException(status_code=400, detail="Request must be accepted first")
    if doc.get("aggregator_id") != current_user["id"]:
        raise HTTPException(status_code=403, detail="You did not accept this request")
    db.alerts.update_one({"_id": oid}, {"$set": {"status": "Scheduled", "scheduled_time": body.scheduled_time}})
    return {"message": "Pickup scheduled"}


@app.patch("/aggregators/alerts/{alert_id}/status")
def update_pickup_status(alert_id: str, body: PickupStatusUpdate, current_user: dict = Depends(get_current_user), db = Depends(get_database)):
    if current_user.get("role", "user").lower().strip() != "aggregator":
        raise HTTPException(status_code=403, detail="Only aggregators can update status")
    allowed = {"EnRoute", "Arrived", "Collected", "Completed"}
    if body.status not in allowed:
        raise HTTPException(status_code=400, detail=f"Status must be one of: {', '.join(allowed)}")
    try:
        oid = ObjectId(alert_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid alert id")
    doc = db.alerts.find_one({"_id": oid})
    if not doc:
        raise HTTPException(status_code=404, detail="Request not found")
    if doc.get("aggregator_id") != current_user["id"]:
        raise HTTPException(status_code=403, detail="You did not accept this request")
    db.alerts.update_one({"_id": oid}, {"$set": {"status": body.status}})
    if body.status == "Completed":
        db.alerts.update_one({"_id": oid}, {"$set": {"resolved_at": datetime.utcnow()}})
    return {"message": "Status updated"}

@app.post("/market/listings")
def create_market_listing(listing: MarketListingCreate, current_user: dict = Depends(get_current_user), db = Depends(get_database)):
    if current_user.get("role", "user").lower().strip() != "aggregator":
        raise HTTPException(status_code=403, detail="Only aggregators can create listings")
    doc = {
        "item_type": listing.item_type,
        "quantity": listing.quantity,
        "unit_price": listing.unit_price,
        "description": listing.description or "",
        "photo": listing.photo or "",
        "aggregator_id": current_user["id"],
        "aggregator_email": current_user["email"],
        "status": "available",
        "created_at": datetime.utcnow()
    }
    res = db.market_listings.insert_one(doc)
    return {"message": "Listing created", "id": str(res.inserted_id)}

@app.get("/market/listings")
def get_market_listings(db = Depends(get_database)):
    raw = db.market_listings.find({"status": "available"}).sort("created_at", -1)
    out = []
    for r in raw:
        listing_id = str(r.get("_id"))
        bid_count = db.market_bids.count_documents({"listing_id": listing_id})
        
        # Get highest bid
        highest_bid_doc = db.market_bids.find_one(
            {"listing_id": listing_id},
            sort=[("amount", -1)]
        )
        highest_bid = highest_bid_doc["amount"] if highest_bid_doc else 0
        
        out.append({
            "id": listing_id,
            "item_type": r.get("item_type"),
            "quantity": r.get("quantity"),
            "unit_price": r.get("unit_price"),
            "description": r.get("description"),
            "photo": r.get("photo", ""),
            "aggregator_email": r.get("aggregator_email"),
            "created_at": r.get("created_at"),
            "bid_count": bid_count,
            "highest_bid": highest_bid
        })
    return {"listings": out}
 
@app.get("/market/listings/mine")
def get_my_market_listings(current_user: dict = Depends(get_current_user), db = Depends(get_database)):
    if current_user.get("role", "user").lower().strip() != "aggregator":
        raise HTTPException(status_code=403, detail="Only aggregators can view selling history")
    raw = db.market_listings.find({"aggregator_id": current_user["id"]}).sort("created_at", -1)
    out = []
    for r in raw:
        listing_id = str(r.get("_id"))
        bid_count = db.market_bids.count_documents({"listing_id": listing_id})
        out.append({
            "id": listing_id,
            "item_type": r.get("item_type"),
            "quantity": r.get("quantity"),
            "unit_price": r.get("unit_price"),
            "description": r.get("description"),
            "photo": r.get("photo", ""),
            "status": r.get("status", "available"),
            "created_at": r.get("created_at"),
            "bid_count": bid_count
        })
    return {"listings": out}

class BidCreate(BaseModel):
    amount: float

@app.post("/market/listings/{listing_id}/bid")
def place_bid(listing_id: str, bid: BidCreate, current_user: dict = Depends(get_current_user), db = Depends(get_database)):
    user_role = current_user.get("role", "user").lower().strip()
    if user_role != "buyer":
        print(f"DEBUG: Bid blocked. User: {current_user['email']}, Role: '{user_role}'")
        raise HTTPException(status_code=403, detail=f"Only buyers can place bids. Your role is: '{user_role}'")
        
    try:
        oid = ObjectId(listing_id)
    except:
        raise HTTPException(status_code=400, detail="Invalid listing ID")
        
    listing = db.market_listings.find_one({"_id": oid, "status": "available"})
    if not listing:
        raise HTTPException(status_code=404, detail="Listing not found or unavailable")
        
    bid_doc = {
        "listing_id": listing_id,
        "buyer_id": current_user["id"],
        "buyer_email": current_user["email"],
        "amount": bid.amount,
        "timestamp": datetime.utcnow(),
        "status": "pending"
    }
    db.market_bids.insert_one(bid_doc)
    return {"message": "Bid placed successfully"}

@app.get("/market/listings/{listing_id}/bids")
def get_listing_bids(listing_id: str, current_user: dict = Depends(get_current_user), db = Depends(get_database)):
    user_role = current_user.get("role", "user").lower().strip()
    if user_role != "aggregator":
        raise HTTPException(status_code=403, detail="Only aggregators can view bids")
        
    try:
        oid = ObjectId(listing_id)
    except:
        raise HTTPException(status_code=400, detail="Invalid listing ID")
        
    listing = db.market_listings.find_one({"_id": oid})
    if not listing:
        raise HTTPException(status_code=404, detail="Listing not found")
        
    if listing["aggregator_id"] != current_user["id"]:
        raise HTTPException(status_code=403, detail="You do not own this listing")
        
    raw_bids = db.market_bids.find({"listing_id": listing_id}).sort("amount", -1)
    bids = []
    for b in raw_bids:
        bids.append({
            "id": str(b["_id"]),
            "buyer_email": b["buyer_email"],
            "amount": b["amount"],
            "timestamp": b["timestamp"],
            "status": b.get("status", "pending")
        })
    return {"bids": bids}
    
@app.get("/market/bids/mine")
def get_my_bids(current_user: dict = Depends(get_current_user), db = Depends(get_database)):
    user_role = current_user.get("role", "user").lower().strip()
    if user_role != "buyer":
        raise HTTPException(status_code=403, detail="Only buyers can view their bid history")
        
    raw_bids = db.market_bids.find({"buyer_id": current_user["id"]}).sort("timestamp", -1)
    bids = []
    for b in raw_bids:
        listing = db.market_listings.find_one({"_id": ObjectId(b["listing_id"])})
        order_id = None
        payment_status = None
        if b.get("status") == "accepted":
            tx = db.buyer_transactions.find_one({
                "listing_id": b["listing_id"],
                "buyer_id": current_user["id"],
                "via_bid": True
            })
            if tx:
                order_id = str(tx["_id"])
                payment_status = tx.get("payment_status")
        bids.append({
            "id": str(b["_id"]),
            "listing_id": b["listing_id"],
            "item_type": listing.get("item_type", "Unknown") if listing else "Deleted",
            "amount": b["amount"],
            "timestamp": b["timestamp"],
            "status": b["status"],
            "aggregator_email": listing.get("aggregator_email", "N/A") if listing else "N/A",
            "order_id": order_id,
            "payment_status": payment_status,
        })
    return {"bids": bids}

@app.post("/market/listings/{listing_id}/bids/{bid_id}/accept")
def accept_bid(listing_id: str, bid_id: str, current_user: dict = Depends(get_current_user), db = Depends(get_database)):
    user_role = current_user.get("role", "user").lower().strip()
    if user_role != "aggregator":
        raise HTTPException(status_code=403, detail="Only aggregators can accept bids")
        
    try:
        l_oid = ObjectId(listing_id)
        b_oid = ObjectId(bid_id)
    except:
        raise HTTPException(status_code=400, detail="Invalid IDs")
        
    listing = db.market_listings.find_one({"_id": l_oid})
    if not listing:
        raise HTTPException(status_code=404, detail="Listing not found")
        
    if listing["aggregator_id"] != current_user["id"]:
        raise HTTPException(status_code=403, detail="You do not own this listing")
        
    if listing["status"] != "available":
        raise HTTPException(status_code=400, detail="Listing is no longer available")
        
    bid = db.market_bids.find_one({"_id": b_oid, "listing_id": listing_id})
    if not bid:
        raise HTTPException(status_code=404, detail="Bid not found")
        
    # Process sale
    total_cost = bid["amount"] # Total bid amount for the lot usually, or unit * qty. Assuming total bid for the listing item/qty.
    # If the bid is per unit, we'd multiply, but usually bids are "I'll pay X for this lot".
    # Let's assume the bid amount is the TOTAL amount the buyer is willing to pay for the listing's quantity.
    
    purchase_record = {
        "buyer_id": bid["buyer_id"],
        "buyer_email": bid["buyer_email"],
        "aggregator_id": current_user["id"],
        "aggregator_email": current_user["email"],
        "listing_id": listing_id,
        "item_type": listing["item_type"],
        "quantity": listing["quantity"],
        "unit_price": total_cost / listing["quantity"] if listing["quantity"] > 0 else 0,
        "total_cost": total_cost,
        "timestamp": datetime.utcnow(),
        "status": "completed",
        "via_bid": True,
        "payment_status": "Pending",
        "transaction_id": None,
        "buyer_wallet_address": None,
    }
    
    res = db.buyer_transactions.insert_one(purchase_record)
    
    # Update listing
    db.market_listings.update_one({"_id": l_oid}, {"$set": {"status": "sold", "quantity": 0}})
    
    # Update bids
    db.market_bids.update_one({"_id": b_oid}, {"$set": {"status": "accepted"}})
    db.market_bids.update_many(
        {"listing_id": listing_id, "_id": {"$ne": b_oid}},
        {"$set": {"status": "rejected"}}
    )
    return {"message": "Bid accepted", "order_id": str(res.inserted_id)}


@app.post("/market/listings/{listing_id}/bids/{bid_id}/reject")
def reject_bid(listing_id: str, bid_id: str, current_user: dict = Depends(get_current_user), db = Depends(get_database)):
    user_role = current_user.get("role", "user").lower().strip()
    if user_role != "aggregator":
        raise HTTPException(status_code=403, detail="Only aggregators can reject bids")
    try:
        l_oid = ObjectId(listing_id)
        b_oid = ObjectId(bid_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid IDs")
    listing = db.market_listings.find_one({"_id": l_oid})
    if not listing:
        raise HTTPException(status_code=404, detail="Listing not found")
    if listing["aggregator_id"] != current_user["id"]:
        raise HTTPException(status_code=403, detail="You do not own this listing")
    bid = db.market_bids.find_one({"_id": b_oid, "listing_id": listing_id})
    if not bid:
        raise HTTPException(status_code=404, detail="Bid not found")
    if bid.get("status") != "pending":
        raise HTTPException(status_code=400, detail="Bid is already accepted or rejected")
    db.market_bids.update_one({"_id": b_oid}, {"$set": {"status": "rejected"}})
    return {"message": "Bid rejected"}


class BuyerTransaction(BaseModel):
    listing_id: str
    quantity: int


class VerifyPaymentBody(BaseModel):
    transaction_id: str
    order_id: str
    expected_amount_micro_algos: int


@app.post("/verify-payment")
def verify_payment(body: VerifyPaymentBody, current_user: dict = Depends(get_current_user), db = Depends(get_database)):
    """Verify Algorand Testnet payment and update order payment_status if valid. Sender is read from the transaction."""
    try:
        oid = ObjectId(body.order_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid order ID")
    order = db.buyer_transactions.find_one({"_id": oid})
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")
    if order.get("buyer_id") != current_user["id"]:
        raise HTTPException(status_code=403, detail="Not your order")
    if order.get("payment_status") == "Paid":
        return {"message": "Order already paid", "payment_status": "Paid"}
    from algorand_verify import verify_algorand_payment
    ok, err, sender_address = verify_algorand_payment(
        body.transaction_id,
        body.expected_amount_micro_algos,
    )
    if not ok:
        raise HTTPException(status_code=400, detail=err or "Payment verification failed")
    db.buyer_transactions.update_one(
        {"_id": oid},
        {"$set": {
            "payment_status": "Paid",
            "transaction_id": body.transaction_id,
            "buyer_wallet_address": sender_address or "",
        }}
    )
    return {"message": "Payment verified", "payment_status": "Paid"}


@app.post("/buyers/purchase")
def purchase_item(transaction: BuyerTransaction, current_user: dict = Depends(get_current_user), db = Depends(get_database)):
    user_role = current_user.get("role", "user").lower().strip()
    if user_role != "buyer":
        raise HTTPException(status_code=403, detail=f"Only buyers can purchase items. Your role is: '{user_role}'")
    
    try:
        oid = ObjectId(transaction.listing_id)
    except:
        raise HTTPException(status_code=400, detail="Invalid listing ID")
        
    listing = db.market_listings.find_one({"_id": oid, "status": "available"})
    if not listing:
        raise HTTPException(status_code=404, detail="Listing not found or unavailable")
        
    if listing["quantity"] < transaction.quantity:
        raise HTTPException(status_code=400, detail="Insufficient quantity available")
        
    total_cost = listing["unit_price"] * transaction.quantity
    
    # Create transaction record
    purchase_record = {
        "buyer_id": current_user["id"],
        "buyer_email": current_user["email"],
        "aggregator_id": listing["aggregator_id"],
        "aggregator_email": listing["aggregator_email"],
        "listing_id": str(listing["_id"]),
        "item_type": listing["item_type"],
        "quantity": transaction.quantity,
        "unit_price": listing["unit_price"],
        "total_cost": total_cost,
        "timestamp": datetime.utcnow(),
        "status": "completed",
        "payment_status": "Pending",
        "transaction_id": None,
        "buyer_wallet_address": None,
    }
    
    db.buyer_transactions.insert_one(purchase_record)
    
    # Update listing quantity
    new_quantity = listing["quantity"] - transaction.quantity
    if new_quantity == 0:
        db.market_listings.update_one({"_id": oid}, {"$set": {"quantity": 0, "status": "sold"}})
    else:
        db.market_listings.update_one({"_id": oid}, {"$set": {"quantity": new_quantity}})
        
    return {"message": "Purchase successful", "total_cost": total_cost}

@app.get("/buyers/transactions")
def get_buyer_transactions(current_user: dict = Depends(get_current_user), db = Depends(get_database)):
    if current_user.get("role", "user").lower().strip() != "buyer":
        raise HTTPException(status_code=403, detail="Only buyers can view transactions")
        
    raw = db.buyer_transactions.find({"buyer_id": current_user["id"]}).sort("timestamp", -1)
    transactions = []
    for t in raw:
        transactions.append({
            "id": str(t["_id"]),
            "item_type": t["item_type"],
            "quantity": t["quantity"],
            "unit_price": t["unit_price"],
            "total_cost": t["total_cost"],
            "aggregator_email": t["aggregator_email"],
            "timestamp": t["timestamp"],
            "payment_status": t.get("payment_status", "Pending"),
            "transaction_id": t.get("transaction_id"),
            "buyer_wallet_address": t.get("buyer_wallet_address"),
        })
    return {"transactions": transactions}

@app.get("/aggregators/stats")
def get_aggregator_stats(current_user: dict = Depends(get_current_user), db = Depends(get_database)):
    role = current_user.get("role", "user").lower().strip()
    if role != "aggregator":
        raise HTTPException(status_code=403, detail="Only aggregators can view stats")
    pipeline = [
        {"$match": {"aggregator_id": current_user["id"]}},
        {"$group": {
            "_id": None,
            "total_revenue": {"$sum": "$total_cost"},
            "sold_count": {"$sum": 1}
        }}
    ]
    agg = list(db.buyer_transactions.aggregate(pipeline))
    total_revenue = agg[0]["total_revenue"] if agg else 0.0
    sold_count = agg[0]["sold_count"] if agg else 0
    available_listings = db.market_listings.count_documents({"aggregator_id": current_user["id"], "status": "available"})
    sold_listings = db.market_listings.count_documents({"aggregator_id": current_user["id"], "status": "sold"})
    return {
        "total_revenue": total_revenue,
        "sold_count": sold_count,
        "available_listings": available_listings,
        "sold_listings": sold_listings
    }

# Waste Management
WASTE_PRICES = {
    "bottle": 2.0,
    "can": 5.0,
    "paper": 1.0,
    "plastic": 1.5,
    "glass": 3.0,
    "cardboard": 2.0,
    "metal": 10.0
}

class WasteItem(BaseModel):
    item_type: str
    quantity: int


class ItemStartAuction(BaseModel):
    base_price: float
    auction_end_time: int  # seconds from now, or unix timestamp if > 1e9


class ItemAcceptBid(BaseModel):
    sold_price: float
    buyer_id: str


@app.get("/items")
def get_items_by_cluster(cluster: str, db = Depends(get_database)):
    """Return items where predicted_cluster = cluster AND status = 'Available'."""
    cursor = db.items.find({"predicted_cluster": cluster, "status": "Available"})
    items = []
    for doc in cursor:
        items.append({
            "id": str(doc["_id"]),
            "image_url": doc.get("image_url"),
            "predicted_cluster": doc.get("predicted_cluster"),
            "aggregator_id": doc.get("aggregator_id"),
            "status": doc.get("status"),
            "base_price": doc.get("base_price"),
            "auction_end_time": doc.get("auction_end_time"),
            "created_at": doc.get("created_at"),
        })
    return {"items": items}


@app.patch("/items/{item_id}/start-auction")
def start_item_auction(item_id: str, body: ItemStartAuction, current_user: dict = Depends(get_current_user), db = Depends(get_database)):
    """Update status='In Auction', base_price, auction_end_time."""
    try:
        oid = ObjectId(item_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid item id")
    doc = db.items.find_one({"_id": oid})
    if not doc:
        raise HTTPException(status_code=404, detail="Item not found")
    if doc.get("status") != "Available":
        raise HTTPException(status_code=400, detail="Item is not available for auction")
    # auction_end_time: if < 1e9 treat as seconds from now, else as unix timestamp
    if body.auction_end_time >= 1000000000:
        end_time = datetime.utcfromtimestamp(body.auction_end_time)
    else:
        end_time = datetime.utcnow() + timedelta(seconds=body.auction_end_time)
    db.items.update_one(
        {"_id": oid},
        {"$set": {"status": "In Auction", "base_price": body.base_price, "auction_end_time": end_time}}
    )
    return {"message": "Auction started"}


@app.patch("/items/{item_id}/accept-bid")
def accept_item_bid(item_id: str, body: ItemAcceptBid, current_user: dict = Depends(get_current_user), db = Depends(get_database)):
    """Update status='Sold', sold_price, buyer_id, sold_at."""
    try:
        oid = ObjectId(item_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid item id")
    doc = db.items.find_one({"_id": oid})
    if not doc:
        raise HTTPException(status_code=404, detail="Item not found")
    if doc.get("status") != "In Auction":
        raise HTTPException(status_code=400, detail="Item is not in auction")
    now = datetime.utcnow()
    db.items.update_one(
        {"_id": oid},
        {"$set": {"status": "Sold", "sold_price": body.sold_price, "buyer_id": body.buyer_id, "sold_at": now}}
    )
    return {"message": "Bid accepted"}


@app.get("/items/sold")
def get_sold_items(db = Depends(get_database)):
    """Return all items where status = 'Sold'."""
    cursor = db.items.find({"status": "Sold"}).sort("sold_at", -1)
    items = []
    for doc in cursor:
        items.append({
            "id": str(doc["_id"]),
            "image_url": doc.get("image_url"),
            "predicted_cluster": doc.get("predicted_cluster"),
            "aggregator_id": doc.get("aggregator_id"),
            "status": doc.get("status"),
            "sold_price": doc.get("sold_price"),
            "buyer_id": doc.get("buyer_id"),
            "sold_at": doc.get("sold_at"),
            "created_at": doc.get("created_at"),
        })
    return {"items": items}


@app.post("/waste/sell")
def sell_waste(item: WasteItem, current_user: dict = Depends(get_current_user), db = Depends(get_database)):
    price = WASTE_PRICES.get(item.item_type.lower(), 1.0) # Default to 1.0 if unknown
    amount = price * item.quantity
    
    waste_record = {
        "user_id": current_user["id"],
        "item_type": item.item_type,
        "quantity": item.quantity,
        "amount": amount,
        "timestamp": datetime.utcnow()
    }
    
    db.waste.insert_one(waste_record)
    return {"message": "Waste listed successfully", "amount": amount}

@app.get("/waste/stats")
def get_waste_stats(current_user: dict = Depends(get_current_user), db = Depends(get_database)):
    pipeline = [
        {"$match": {"user_id": current_user["id"]}},
        {"$group": {
            "_id": None,
            "total_collected": {"$sum": "$quantity"},
            "total_earned": {"$sum": "$amount"}
        }}
    ]
    
    result = list(db.waste.aggregate(pipeline))
    
    if result:
        stats = result[0]
        return {
            "collected_waste": stats["total_collected"],
            "sold_waste": stats["total_collected"], # Assuming listed = sold
            "economy_generated": stats["total_earned"]
        }
    else:
        return {
            "collected_waste": 0,
            "sold_waste": 0,
            "economy_generated": 0.0
        }

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
