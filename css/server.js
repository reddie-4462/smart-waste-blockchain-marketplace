import express from "express";
import multer from "multer";
import fs from "fs";
import dotenv from "dotenv";
import { GoogleGenAI } from "@google/genai";
import path from "path";
import { fileURLToPath } from "url";

dotenv.config();

const app = express();
const upload = multer({ dest: "tmp/" });

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY
});

// 🔧 REQUIRED for ES modules
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Serve index.html ✅
app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "index.html"));
});

// Convert image to Base64
function toBase64(path) {
  return fs.readFileSync(path).toString("base64");
}

// Analyze route
app.post("/analyze", upload.single("image"), async (req, res) => {
  try {
    const imageBase64 = toBase64(req.file.path);

    const response = await ai.models.generateContent({
      model: "models/gemini-2.5-flash",
      contents: [
        {
          role: "user",
          parts: [
            { text: "The product is expired and unsafe to eat—generate 5–7 bullet points of eco-friendly, non-consumable reuse ideas only, each with a one-line sustainability benefit; avoid repetition and unrealistic suggestions." },
            {
              inlineData: {
                mimeType: req.file.mimetype,
                data: imageBase64
              }
            }
          ]
        }
      ]
    });

    fs.unlinkSync(req.file.path);
    res.send(response.text);

  } catch (err) {
    console.error(err);
    res.status(500).send("Error analyzing image");
  }
});

app.listen(3000, () => {
  console.log("🚀 Server running at http://localhost:3000");
});
