# PDF Chat App

A full-stack AI app that lets you chat with any PDF
using Retrieval-Augmented Generation (RAG).

## How it works
1. Upload a PDF — text is extracted and split into chunks
2. Each chunk is embedded with sentence-transformers (local, free)
3. Embeddings stored in a FAISS vector index
4. Your question is embedded and matched to the top 3 chunks
5. Gemini reads those chunks and generates a grounded answer

## Stack
- **Frontend**: React + Vite
- **Backend**: Python Flask REST API
- **Embeddings**: sentence-transformers (all-MiniLM-L6-v2)
- **Vector store**: FAISS
- **LLM**: Google Gemini 1.5 Flash

## Run locally

### Backend
```bash
cd backend
python -m venv venv && source venv/bin/activate
pip install flask flask-cors pymupdf sentence-transformers \
  faiss-cpu google-generativeai python-dotenv
cp .env.example .env   # add your GOOGLE_API_KEY
python app.py
```

### Frontend
```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:5173