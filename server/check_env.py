import os
from dotenv import load_dotenv

# Before loading .env
print(f"ENV GEMINI: {os.environ.get('GEMINI_API_KEY')[:10] if os.environ.get('GEMINI_API_KEY') else 'None'}")
print(f"ENV GOOGLE: {os.environ.get('GOOGLE_API_KEY')[:10] if os.environ.get('GOOGLE_API_KEY') else 'None'}")

if os.path.exists('.env'):
    load_dotenv()
    print(f"\nAFTER .env loading:")
    print(f"GEMINI: {os.environ.get('GEMINI_API_KEY')[:10] if os.environ.get('GEMINI_API_KEY') else 'None'}")
    print(f"GOOGLE: {os.environ.get('GOOGLE_API_KEY')[:10] if os.environ.get('GOOGLE_API_KEY') else 'None'}")
