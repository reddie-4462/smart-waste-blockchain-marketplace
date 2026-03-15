import os
import io
from PIL import Image, ImageDraw
from dotenv import load_dotenv

load_dotenv()

GENAI_API_KEY = os.getenv("GEMINI_API_KEY")
print(f"API Key found: {'YES - ' + GENAI_API_KEY[:8] + '...' if GENAI_API_KEY else 'NO'}")

# Create a simple test image
img = Image.new("RGB", (300, 300), color=(100, 150, 200))
draw = ImageDraw.Draw(img)
draw.rectangle([50, 50, 250, 250], fill=(70, 120, 170), outline=(255,255,255), width=3)

try:
    from google import genai
    client = genai.Client(api_key=GENAI_API_KEY)
    
    prompt = "What do you see in this image? Describe it in one sentence."
    response = client.models.generate_content(
        model='gemini-1.5-flash',
        contents=[prompt, img]
    )
    print(f"\nGemini response: {response.text}")
except Exception as e:
    print(f"\nGemini ERROR: {type(e).__name__}: {e}")
    
    # Try alternate approach - send as bytes
    try:
        print("\nTrying bytes approach...")
        buf = io.BytesIO()
        img.save(buf, format="JPEG")
        buf.seek(0)
        
        import google.generativeai as genai2
        genai2.configure(api_key=GENAI_API_KEY)
        model = genai2.GenerativeModel('gemini-1.5-flash')
        
        from google.generativeai.types import HarmCategory, HarmBlockThreshold
        import PIL.Image
        response2 = model.generate_content([prompt, img])
        print(f"Alt Gemini response: {response2.text}")
    except Exception as e2:
        print(f"Alt Gemini ERROR: {type(e2).__name__}: {e2}")
