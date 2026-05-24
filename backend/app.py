# ── Imports ─────────────────────────────────────────────
import fitz          # reads PDFs (pymupdf)
import numpy as np
import faiss
import tempfile
import os
import google.generativeai as genai

from flask import Flask, request, jsonify
from flask_cors import CORS
from sentence_transformers import SentenceTransformer
from dotenv import load_dotenv

# ── Load API key from .env ───────────────────────────────
load_dotenv()
genai.configure(api_key=os.getenv("GOOGLE_API_KEY"))

# ── Create Flask app ─────────────────────────────────────
app = Flask(__name__)
CORS(app)   # let React talk to Flask across different ports

# ── Load embedding model once at startup ─────────────────
# (this downloads ~90MB on first run — only once)
print("Loading embedding model...")
embed_model = SentenceTransformer("all-MiniLM-L6-v2")
print("Model ready.")

# ── In-memory storage (resets when server restarts) ──────
stored_index  = None   # FAISS vector index
stored_chunks = None   # raw text chunks


# ── Helper: extract text from PDF ────────────────────────
def extract_text(pdf_path):
    doc  = fitz.open(pdf_path)
    text = ""
    for page in doc:
        text += page.get_text()
    return text


# ── Helper: split text into overlapping chunks ───────────
def chunk_text(text, size=500, overlap=100):
    chunks = []
    start  = 0
    while start < len(text):
        chunks.append(text[start : start + size])
        start += size - overlap   # slide forward with overlap
    return chunks


# ══ ROUTE 1: Upload a PDF ════════════════════════════════
# React sends the PDF file here as a POST request
@app.route("/upload", methods=["POST"])
def upload_pdf():
    global stored_index, stored_chunks

    # Check a file was actually sent
    if "file" not in request.files:
        return jsonify({"error": "No file sent"}), 400

    file = request.files["file"]

    # Save to a temporary location on disk so we can open it
    with tempfile.NamedTemporaryFile(delete=False, suffix=".pdf") as tmp:
        file.save(tmp.name)
        tmp_path = tmp.name

    # Step 1: Extract text
    text   = extract_text(tmp_path)
    chunks = chunk_text(text)

    # Step 2: Embed every chunk → float32 vectors
    embeddings = embed_model.encode(chunks, show_progress_bar=True)
    embeddings = np.array(embeddings).astype("float32")

    # Step 3: Build FAISS index
    index = faiss.IndexFlatL2(embeddings.shape[1])
    index.add(embeddings)

    # Store in memory for later questions
    stored_index  = index
    stored_chunks = chunks

    os.unlink(tmp_path)   # delete the temp file

    return jsonify({
        "message": "PDF processed successfully",
        "chunks" : len(chunks)
    })


# ══ ROUTE 2: Ask a question ══════════════════════════════
# React sends {"question": "..."} here
@app.route("/ask", methods=["POST"])
def ask_question():
    global stored_index, stored_chunks

    if stored_index is None:
        return jsonify({"error": "Please upload a PDF first"}), 400

    data     = request.json
    question = data.get("question", "")

    # Step 1: Embed the question
    q_vec = np.array(embed_model.encode([question])).astype("float32")

    # Step 2: Find top 3 most similar chunks
    distances, indices = stored_index.search(q_vec, 3)
    top_chunks = [stored_chunks[i] for i in indices[0]]

    # Step 3: Build prompt with context
    context = "\n\n---\n\n".join(top_chunks)
    prompt  = f"""Answer the question using ONLY the context below.
If the answer is not in the context, say "I don't know based on this document."

CONTEXT:
{context}

QUESTION: {question}

ANSWER:"""

    # Step 4: Ask Gemini
    llm      = genai.GenerativeModel("gemini-3.5-flash")
    response = llm.generate_content(prompt)

    return jsonify({
        "answer" : response.text,
        "sources": top_chunks   # send back so React can show them
    })


# ── Start the server ─────────────────────────────────────
if __name__ == "__main__":
    app.run(debug=True, port=5000)