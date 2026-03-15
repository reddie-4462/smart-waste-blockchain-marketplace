# VisionForensics Backend

## Setup

1. Install dependencies:
   ```bash
   pip install -r requirements.txt
   ```

2. Environment Variables:
   Create a `.env` file in the `server/` directory with your Gemini API key:
   ```
   GEMINI_API_KEY=your_api_key_here
   ```

3. Run the server:
   ```bash
   python main.py
   ```

## Features
- **Expired Food Analysis**: Uses Gemini API to analyze food images and provide sustainability suggestions.
- **YOLO Object Detection**: Detects food items locally.
- **OCR**: Extracts text for expiry dates and product names.
