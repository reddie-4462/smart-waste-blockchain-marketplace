import google.generativeai as genai
import os
from PIL import Image
from dotenv import load_dotenv

load_dotenv()
GENAI_API_KEY = os.environ.get("GEMINI_API_KEY")

genai.configure(api_key=GENAI_API_KEY)
model = genai.GenerativeModel('gemini-1.5-flash')

img = Image.new("RGB", (300, 300), color=(150, 200, 50))

try:
    print(f"Trying OLD SDK with gemini-1.5-flash...")
    response = model.generate_content(["What color is this?", img])
    print(f"  SUCCESS: {response.text}")
except Exception as e:
    print(f"  FAILED: {e}")
    
    try:
        print(f"\nTrying OLD SDK with gemini-pro-vision...") # legacy name
        model2 = genai.GenerativeModel('gemini-pro-vision')
        response2 = model2.generate_content(["What color is this?", img])
        print(f"  SUCCESS: {response2.text}")
    except Exception as e2:
        print(f"  FAILED: {e2}")

        try:
             # Look for available models in OLD SDK
             print("\nAvailable models in OLD SDK:")
             for m in genai.list_models():
                 if 'generateContent' in m.supported_generation_methods:
                     print(f"  {m.name}")
        except Exception as e3:
             print(f"  List models FAILED: {e3}")
