# PhishGuard-AI

**PhishGuard-AI** is a modular, AI-powered phishing email detection and cybersecurity threat intelligence platform. It combines deterministic machine learning (`TF-IDF` + `Logistic Regression`), passive URL/domain inspection, email authentication posture checks (`SPF`, `DKIM`, `DMARC`), and Google **Gemini API** threat explanations in a clean three-tier architecture.

---

## Architecture Overview

PhishGuard-AI separates responsibilities across three independent local services:

1. **Frontend (`frontend/`)** — React + Vite + Tailwind CSS + Recharts SaaS dashboard. Communicates **only** with the Express backend and never holds API keys or ML logic.
2. **Backend API Gateway (`backend/`)** — Node.js + Express + MongoDB. Handles JWT authentication, input validation, rate limiting, `.eml` upload constraints, scan history persistence, PDF report generation, and server-side **Gemini API** calls.
3. **ML & Inspection Service (`ml-service/`)** — Python + FastAPI + Scikit-learn. Runs deterministic phishing classification (`TF-IDF` + `Logistic Regression`), extracts suspicious phrase offsets, safely parses `.eml` MIME structures without executing attachments, performs passive URL/domain heuristics, and runs timeout-guarded DNS `SPF`/`DKIM`/`DMARC` checks.

### Core Security Principles
- **ML & LLM Separation:** Phishing verdicts and scores come strictly from the deterministic Scikit-learn pipeline and technical analyzers. Gemini is used solely for human-readable threat explanations and the cybersecurity assistant—never with raw attachments or unnecessary sensitive data.
- **Prompt-Injection Protection (Gemini):** Untrusted email bodies, headers, and extracted URLs passed to Gemini for threat explanations or chatbot context are strictly isolated from system instructions using explicit untrusted-data boundaries, preventing malicious email text from overriding assistant behavior or leaking server prompts/secrets.
- **Zero-Execution Policy:** Uploaded `.eml` files are parsed in memory for headers, text, and attachment hashes/metadata only. Attachments are never executed or written to executable paths, and submitted URLs are never visited or crawled automatically.
- **Honest Auth, Detection & ML Reporting:** `SPF`, `DKIM`, and `DMARC` results clearly distinguish verified checks from missing/unavailable evidence (e.g., raw text scans without email headers). ML models are evaluated with real precision, recall, F1-score, and confusion matrices, and the system must never fabricate detection results, confidence scores, or model evaluation metrics.

---

## Project Structure

```text
PhishGuard-AI/
├── .gitignore
├── .env.example
├── README.md
├── frontend/          # React + Vite + Tailwind CSS + Recharts SPA
├── backend/           # Node.js + Express + MongoDB + Gemini API Gateway
└── ml-service/        # Python + FastAPI + Scikit-learn ML & Inspection Engine
```

---

## Prerequisites (Local Development)

- **Node.js** `>= 20.x` and **npm**
- **Python** `>= 3.11`
- **MongoDB** (local Community Server or MongoDB Atlas connection string)
- **Gemini API Key** (from Google AI Studio, stored only in `backend/.env`)

---

## Local Setup (Preview — Implemented Across Phases 1–5)

1. **Configure Environment Files:**
   - Copy `frontend/.env.example` to `frontend/.env`
   - Copy `backend/.env.example` to `backend/.env` and fill in `MONGO_URI`, `JWT_SECRET`, `INTERNAL_API_KEY`, and `GEMINI_API_KEY`
   - Copy `ml-service/.env.example` to `ml-service/.env` and match `INTERNAL_API_KEY`
2. **ML Service (`ml-service/`):** Create a Python virtual environment, install `requirements.txt`, train the baseline model, and start FastAPI on port `8000`.
3. **Backend (`backend/`):** Install npm packages and start Express on port `5000`.
4. **Frontend (`frontend/`):** Install npm packages and start Vite on port `5173`.

> Note: Docker Compose will be introduced after local multi-service development and testing are verified.
