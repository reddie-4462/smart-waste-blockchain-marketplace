import requests
import sys
import os
from PIL import Image, ImageDraw
import io

BASE_URL = "http://127.0.0.1:8000"

# Create a simple test image locally (a coloured rectangle simulating an item)
img = Image.new("RGB", (300, 300), color=(120, 60, 30))
draw = ImageDraw.Draw(img)
draw.rectangle([60, 60, 240, 240], fill=(80, 40, 20), outline=(200, 200, 200), width=3)
draw.text((90, 130), "TEST ITEM", fill=(255, 255, 255))
buf = io.BytesIO()
img.save(buf, format="JPEG")
buf.seek(0)
print(f"Test image size: {len(buf.getvalue())} bytes")

r = requests.post(
    f"{BASE_URL}/analyze-item",
    files={"image": ("test_item.jpg", buf, "image/jpeg")}
)

print(f"Status: {r.status_code}")
if r.status_code == 200:
    data = r.json()
    print(f"Classification: {data.get('classification')}")
    print(f"\nResult:\n{data.get('result')[:800]}")
    print(f"\nMetadata: {data.get('metadata')}")
else:
    print(f"Error: {r.text[:500]}")
