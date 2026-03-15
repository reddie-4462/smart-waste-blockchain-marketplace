# Smart Waste Blockchain Marketplace

AI-powered waste management system with blockchain marketplace — classify waste (plastic, metal, glass, paper, cardboard) and get disposal guidance.

## Features

- **AI waste classification** — Image/video classification using deep learning (InceptionV3)
- **Real-time processing** — Upload images or use camera for instant waste category prediction
- **Disposal guidance** — Recommended bin and disposal method per category
- **Blockchain marketplace** — (Expand as you build)

## Tech

- Frontend: React/Node
- Backend: Python (Streamlit / API)
- Model: InceptionV3 for waste classification

## Quick start

```bash
# Backend / API
cd server && pip install -r requirements.txt && python app.py

# Frontend
cd client && npm install && npm start
```

## License

MIT — see [LICENSE](LICENSE).
