# Vercel Frontend Deployment Configuration

## 1. Vercel Project Settings
- **Framework Preset:** Vite
- **Root Directory:** `frontend`
- **Build Command:** `npm run build`
- **Output Directory:** `dist`

## 2. Vercel Environment Variables (Frontend-Safe Only)
Set these in Vercel Project Settings -> Environment Variables:
- `VITE_API_BASE_URL=/api/v1`
- `VITE_ENABLE_DEMO_MODE=false`

Never add `MONGO_URI`, `JWT_SECRET`, `INTERNAL_API_KEY`, `GEMINI_API_KEY`, or ML artifact URLs/hashes to Vercel frontend variables.

## 3. Same-Origin API Rewrite (`frontend/vercel.json`)
`frontend/vercel.json` proxies `/api/v1` and `/api/v1/:path*` to the Render Express backend while serving the React SPA for all other routes. Because Vercel static `vercel.json` rewrites do not interpolate environment variables, replace `https://phishguard-backend.example.onrender.com` in `frontend/vercel.json` with your deployed Render Express URL before deploying.

Using a same-origin `/api/v1` rewrite preserves `HttpOnly; SameSite=Lax; Secure` authentication cookies (`withCredentials: true`) without weakening backend CORS or `OriginGuard`. On Render Express, set `CORS_ORIGIN` to your exact Vercel origin (for example, `https://your-app.vercel.app`).
