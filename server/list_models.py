from google import genai
import os
from dotenv import load_dotenv

load_dotenv()

GENAI_API_KEY = os.getenv("GEMINI_API_KEY")
if not GENAI_API_KEY:
    print("⚠️ GEMINI_API_KEY not found in environment variables.")

client = genai.Client(api_key=GENAI_API_KEY)

try:
    print("Listing available models...")
    for model in client.models.list():
        print(f"Model: {model.name}, Supported Actions: {model.supported_actions}")
except Exception as e:
    print(f"Error listing models: {e}")
