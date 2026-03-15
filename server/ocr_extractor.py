import easyocr
import re
from typing import Optional, Dict, List
from datetime import datetime
import numpy as np

class OCRExtractor:
    """
    Extract text information from product images using EasyOCR.
    Focuses on expiry dates, product names, and ingredients.
    """
    
    def __init__(self, languages: List[str] = ['en']):
        """
        Initialize EasyOCR reader.
        
        Args:
            languages: List of language codes (e.g., ['en', 'hi'] for English and Hindi)
        """
        try:
            print(f"🔤 Initializing EasyOCR with languages: {languages}")
            self.reader = easyocr.Reader(languages, gpu=False)  # Set gpu=True if CUDA available
            print("✅ EasyOCR initialized successfully")
        except Exception as e:
            print(f"❌ Error initializing EasyOCR: {e}")
            self.reader = None
    
    def extract_text(self, image_bytes: bytes) -> Optional[Dict]:
        """
        Extract all text from image.
        
        Args:
            image_bytes: Image data as bytes
            
        Returns:
            Dictionary with extracted text and metadata
        """
        if self.reader is None:
            return None
        
        try:
            # Convert bytes to numpy array
            nparr = np.frombuffer(image_bytes, np.uint8)
            import cv2
            img = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
            
            if img is None:
                print("❌ Failed to decode image for OCR")
                return None
            
            # Perform OCR
            results = self.reader.readtext(img)
            
            # Extract text with confidence scores
            extracted_texts = []
            for (bbox, text, confidence) in results:
                if confidence > 0.3:  # Filter low-confidence results
                    extracted_texts.append({
                        "text": text,
                        "confidence": confidence
                    })
            
            # Combine all text
            full_text = " ".join([item["text"] for item in extracted_texts])
            
            print(f"🔤 OCR extracted {len(extracted_texts)} text segments")
            
            return {
                "full_text": full_text,
                "segments": extracted_texts,
                "expiry_date": self._extract_expiry_date(full_text),
                "product_name": self._extract_product_name(extracted_texts)
            }
            
        except Exception as e:
            print(f"❌ Error during OCR extraction: {e}")
            return None
    
    def _extract_expiry_date(self, text: str) -> Optional[str]:
        """
        Extract expiry/best before date from text.
        
        Common formats:
        - EXP: 12/2024
        - Best Before: 30-01-2026
        - Use By: Jan 2026
        - BB: 30.01.26
        """
        # Common date patterns
        patterns = [
            r'(?:EXP|EXPIRY|EXPIRES?|BEST BEFORE|USE BY|BB)[\s:]*(\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4})',
            r'(?:EXP|EXPIRY|EXPIRES?|BEST BEFORE|USE BY|BB)[\s:]*(\d{1,2}[-/.]\d{4})',
            r'(?:EXP|EXPIRY|EXPIRES?|BEST BEFORE|USE BY|BB)[\s:]*([A-Za-z]{3}\s*\d{4})',
            r'(\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4})',  # Generic date
        ]
        
        text_upper = text.upper()
        
        for pattern in patterns:
            match = re.search(pattern, text_upper, re.IGNORECASE)
            if match:
                date_str = match.group(1) if match.lastindex else match.group(0)
                print(f"📅 Found expiry date: {date_str}")
                return date_str
        
        return None
    
    def _extract_product_name(self, segments: List[Dict]) -> Optional[str]:
        """
        Extract likely product name (usually the largest/most prominent text).
        
        Args:
            segments: List of text segments with confidence scores
            
        Returns:
            Most likely product name
        """
        if not segments:
            return None
        
        # Filter out common non-product words
        exclude_words = ['exp', 'expiry', 'best', 'before', 'use', 'by', 'ingredients', 
                        'nutrition', 'facts', 'serving', 'size', 'contains', 'may']
        
        # Find longest text segment that's not a date or excluded word
        candidates = []
        for seg in segments:
            text = seg["text"].strip()
            text_lower = text.lower()
            
            # Skip if it's likely a date or excluded word
            if (len(text) < 3 or 
                any(word in text_lower for word in exclude_words) or
                re.match(r'^\d+[-/.]\d+', text)):
                continue
            
            candidates.append({
                "text": text,
                "score": len(text) * seg["confidence"]  # Longer text with high confidence
            })
        
        if candidates:
            # Return the highest scoring candidate
            best = max(candidates, key=lambda x: x["score"])
            print(f"📦 Identified product name: {best['text']}")
            return best["text"]
        
        return None
    
    def extract_from_both_images(self, front_bytes: bytes, back_bytes: bytes) -> Dict:
        """
        Extract text from both front and back images and combine results.
        
        Args:
            front_bytes: Front image bytes
            back_bytes: Back image bytes
            
        Returns:
            Combined extraction results
        """
        front_data = self.extract_text(front_bytes)
        back_data = self.extract_text(back_bytes)
        
        combined = {
            "front": front_data,
            "back": back_data,
            "product_name": None,
            "expiry_date": None,
            "all_text": ""
        }
        
        # Prioritize front image for product name
        if front_data and front_data.get("product_name"):
            combined["product_name"] = front_data["product_name"]
        elif back_data and back_data.get("product_name"):
            combined["product_name"] = back_data["product_name"]
        
        # Check both images for expiry date
        if back_data and back_data.get("expiry_date"):
            combined["expiry_date"] = back_data["expiry_date"]
        elif front_data and front_data.get("expiry_date"):
            combined["expiry_date"] = front_data["expiry_date"]
        
        # Combine all text
        texts = []
        if front_data:
            texts.append(front_data.get("full_text", ""))
        if back_data:
            texts.append(back_data.get("full_text", ""))
        combined["all_text"] = " | ".join(filter(None, texts))
        
        return combined
