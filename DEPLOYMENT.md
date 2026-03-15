# Deployment Guide

This project consists of three parts that need to be deployed:
1. **Server (FastAPI)** - Handles authentication, database, and API logic.
2. **Client (React)** - The main user interface.
3. **Streamlit App (Garbage Classification)** - The AI model interface.

## 1. Deploying the Server (FastAPI)

Recommended platforms: **Render**, **Railway**, or **Heroku**.

### Steps for Render.com:
1. Connect your GitHub repository.
2. Create a **New Web Service**.
3. Point to the `server` directory (Root Directory: `server`).
4. **Build Command**: `pip install -r requirements.txt`
5. **Start Command**: `uvicorn main:app --host 0.0.0.0 --port $PORT`
6. **Environment Variables** (Add these in the dashboard):
   - `MONGO_DETAILS`: Your MongoDB connection string (e.g., `mongodb+srv://...`).
   - `ALLOWED_ORIGINS`: Comma-separated list of frontend URLs (e.g., `https://your-frontend.vercel.app`).
   - `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `FROM_EMAIL`: For email notifications (optional).
   - `PYTHON_VERSION`: `3.10.12` (optional, but good to specify).

## 2. Deploying the Streamlit App

Recommended platform: **Streamlit Community Cloud**.

### Steps:
1. Go to [share.streamlit.io](https://share.streamlit.io/).
2. Connect your GitHub repository.
3. Select the repository and branch.
4. **Main file path**: `Data_2_0/garbage-classification-model/app.py`
5. Click **Deploy**.
6. Note down the URL (e.g., `https://your-app.streamlit.app`).

## 3. Deploying the Client (React)

Recommended platform: **Vercel** or **Netlify**.

### Steps for Vercel:
1. Install Vercel CLI or go to the dashboard.
2. Import the project and select the `client` directory as the root.
3. **Build Command**: `npm run build`
4. **Output Directory**: `dist`
5. **Environment Variables**:
   - `VITE_API_URL`: The URL of your deployed Server (e.g., `https://your-backend.onrender.com`).
   - `VITE_STREAMLIT_URL`: The URL of your deployed Streamlit app (e.g., `https://your-app.streamlit.app`).
6. Deploy.

## Post-Deployment
1. Update the **Server** `ALLOWED_ORIGINS` environment variable to include your new **Client** URL.
2. Update the **Client** `VITE_API_URL` to point to the **Server** URL.
3. Update the **Client** `VITE_STREAMLIT_URL` to point to the **Streamlit** URL.
