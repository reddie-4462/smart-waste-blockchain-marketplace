import os
import io
from PIL import Image, ImageDraw
from dotenv import load_dotenv

load_dotenv()
GENAI_API_KEY = os.getenv("GEMINI_API_KEY")

img = Image.new("RGB", (300, 300), color=(100, 150, 200))
draw = ImageDraw.Draw(img)
draw.rectangle([50, 50, 250, 250], fill=(70, 120, 170), outline=(255,255,255), width=3)

from google import genai
client = genai.Client(api_key=GENAI_API_KEY)

for model_name in ["gemini-2.0-flash", "gemini-2.5-flash", "gemini-1.5-flash"]:
    try:
        print(f"\nTrying {model_name}...")
        response = client.models.generate_content(
            model=model_name,
            contents=["What do you see in this image? One sentence.", img]
        )
        print(f"  SUCCESS: {response.text[:120]}")
        break
    except Exception as e:
        print(f"  FAILED: {type(e).__name__}: {str(e)[:100]}")
