# AI-Based Waste Management System

A full-stack waste marketplace where **aggregators** list materials for auction, **buyers** place bids, and payments are verified on **Algorand Testnet** via Pera Wallet. Includes AI-driven waste segregation and pickup scheduling.

---

## Features

- **Marketplace & Bidding** – Aggregators list waste (plastic, glass, metal, paper, e-waste, organic). Buyers place bids; aggregators accept or reject.
- **Prepaid payment (Pera Wallet)** – After a bid is accepted, buyers pay in ALGO via QR code; paste transaction ID to verify. Payments go to the aggregator wallet on Algorand Testnet.
- **Pickup requests** – Users submit garbage alerts with location (geolocation + reverse geocode). Aggregators accept/reject, schedule, and update status (EnRoute → Arrived → Collected → Completed).
- **Segregation AI** – Streamlit app for waste classification (e.g. garbage-classification model), embedded in the aggregator dashboard.
- **Item lifecycle** – AI-predicted items stored in MongoDB; endpoints for listing by cluster, start-auction, accept-bid, sold items.
- **Roles** – Buyer and Aggregator dashboards with auth (JWT + optional Google).

---

## Tech Stack

| Layer      | Stack |
|-----------|--------|
| Backend   | FastAPI, MongoDB, PyAlgorand SDK (Testnet indexer) |
| Frontend  | React (Vite), React Router, qrcode.react |
| AI / Data | Streamlit, TensorFlow/classification model (see Data_2_0) |

---

## Quick Start

### 1. Backend (API)

```bash
cd server
python -m venv venv
venv\Scripts\activate   # Windows
# source venv/bin/activate  # macOS/Linux
pip install -r requirements.txt
```

Set environment variables (e.g. `.env`):

- `MONGODB_URI` – MongoDB connection string  
- `JWT_SECRET` – Secret for JWT auth  
- Optional: Google OAuth, SMTP, Gemini/GenAI keys

Run:

```bash
uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

### 2. Frontend (Client)

```bash
cd client
npm install
npm run dev
```

Default API URL is `http://localhost:8000`. Set `VITE_API_URL` if different. Streamlit (Segregation AI) defaults to `http://localhost:8501` (`VITE_STREAMLIT_URL`).

### 3. Segregation AI (Streamlit)

See `Data_2_0` (and any garbage-classification-model app) for the Streamlit segregation app. Run it and point the frontend config to its URL.

---

## Payment (Algorand Testnet)

- Aggregator wallet is configured in backend (`algorand_verify.py`) and frontend (QR code).
- Buyer scans QR in Pera Wallet (Testnet), sends ALGO, then pastes the **transaction ID** in the app to verify.
- Backend uses Testnet indexer: `https://testnet-idx.algonode.cloud`.

---

## Repository setup (GitHub)

If this is the first time connecting to GitHub:

```bash
git init
git add README.md
git add .
git commit -m "first commit"
git branch -M main
git remote add origin https://github.com/reddie-4462/AI-Based-Waste-Management-System.git
git push -u origin main
```

If you already have a local repo and want to add this remote:

```bash
git remote add origin https://github.com/reddie-4462/AI-Based-Waste-Management-System.git
git branch -M main
git push -u origin main
```

---

## Project structure (high level)

```
dynamo/
├── client/          # React (Vite) frontend
├── server/          # FastAPI backend, algorand_verify, MongoDB
├── Data_2_0/        # Streamlit / garbage classification model
├── README.md
└── .gitignore
```

---

## License

Add a LICENSE file to the repo if you want to share under a specific license (e.g. MIT).
