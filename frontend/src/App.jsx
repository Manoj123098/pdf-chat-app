import { useState, useRef, useEffect } from "react";
import axios from "axios";
import "./App.css";

// The one and only component — our entire app
export default function App() {

  // ── State variables ──────────────────────────────────
  // useState stores values that change; React re-renders when they do
  const [messages,  setMessages]  = useState([]);        // chat history
  const [question,  setQuestion]  = useState("");         // input box text
  const [pdfName,   setPdfName]   = useState(null);       // uploaded file name
  const [uploading, setUploading] = useState(false);      // upload spinner
  const [loading,   setLoading]   = useState(false);      // answer spinner
  const bottomRef = useRef(null);                         // for auto-scroll

  // Auto-scroll to the newest message every time messages changes
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);


  // ── Upload handler ────────────────────────────────────
  const handleUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    setUploading(true);

    // FormData is how you send a file over HTTP
    const formData = new FormData();
    formData.append("file", file);

    try {
      // POST the file to Flask's /upload route
      const res = await axios.post("http://localhost:5000/upload", formData);

      setPdfName(file.name);
      setMessages([{
        role: "assistant",
        text: `✓ "${file.name}" is ready! Processed ${res.data.chunks} chunks.\nAsk me anything about it.`
      }]);
    } catch (err) {
      alert("Upload failed. Is the backend running? Check terminal 1.");
      console.error(err);
    } finally {
      setUploading(false);
    }
  };


  // ── Ask handler ───────────────────────────────────────
  const handleAsk = async () => {
    if (!question.trim() || loading) return;

    // Add user message to chat immediately
    const userMsg = { role: "user", text: question };
    setMessages(prev => [...prev, userMsg]);
    setQuestion("");   // clear the input box
    setLoading(true);

    try {
      // POST the question to Flask's /ask route
      const res = await axios.post("http://localhost:5000/ask", { question });

      setMessages(prev => [...prev, {
        role:    "assistant",
        text:    res.data.answer,
        sources: res.data.sources   // chunks used to answer
      }]);
    } catch {
      setMessages(prev => [...prev, {
        role: "assistant",
        text: "Something went wrong. Please try again."
      }]);
    } finally {
      setLoading(false);
    }
  };


  // ── Render ────────────────────────────────────────────
  return (
    <div className="app">

      {/* ── LEFT SIDEBAR ── */}
      <div className="sidebar">
        <div className="sidebar-top">
          <h1 className="logo">PDF Chat</h1>
          <p className="tagline">Ask anything about your document</p>

          {/* Upload button — clicking it triggers the hidden file input */}
          <label className={`upload-btn ${uploading ? "uploading" : ""}`}>
            <input
              type="file"
              accept=".pdf"
              onChange={handleUpload}
              style={{ display: "none" }}
            />
            {uploading ? "⏳ Processing PDF..." : "📄 Upload PDF"}
          </label>

          {/* Show the filename once uploaded */}
          {pdfName && (
            <div className="pdf-badge">
              <span className="pdf-icon">📄</span>
              <span className="pdf-name">{pdfName}</span>
            </div>
          )}
        </div>

        {/* Suggested questions at bottom of sidebar */}
        <div className="suggestions">
          <p className="sugg-label">Try asking:</p>
          {[
            "What is the main topic?",
            "Summarize the key points",
            "What conclusions are drawn?"
          ].map(q => (
            <button
              key={q}
              className="sugg-btn"
              onClick={() => { setQuestion(q); }}
              disabled={!pdfName}
            >
              {q}
            </button>
          ))}
        </div>
      </div>


      {/* ── RIGHT: CHAT PANEL ── */}
      <div className="chat-panel">

        {/* Message list */}
        <div className="messages">
          {messages.length === 0 && (
            <div className="empty-state">
              <p>👈 Upload a PDF to get started</p>
              <p className="empty-sub">Your questions will appear here</p>
            </div>
          )}

          {messages.map((msg, i) => (
            <div key={i} className={`msg-row ${msg.role}`}>
              <div className="bubble">{msg.text}</div>

              {/* Expandable source chunks */}
              {msg.sources && (
                <details className="sources">
                  <summary>View source passages used</summary>
                  {msg.sources.map((src, j) => (
                    <p key={j} className="source-chunk">
                      {src.slice(0, 220)}...
                    </p>
                  ))}
                </details>
              )}
            </div>
          ))}

          {/* Thinking indicator */}
          {loading && (
            <div className="msg-row assistant">
              <div className="bubble thinking">Thinking...</div>
            </div>
          )}

          <div ref={bottomRef} />
        </div>


        {/* Input bar at the bottom */}
        <div className="input-bar">
          <input
            type="text"
            value={question}
            onChange={e => setQuestion(e.target.value)}
            onKeyDown={e => e.key === "Enter" && handleAsk()}
            placeholder={pdfName ? "Ask a question about the PDF..." : "Upload a PDF first"}
            disabled={!pdfName || loading}
          />
          <button
            className="send-btn"
            onClick={handleAsk}
            disabled={!pdfName || loading || !question.trim()}
          >
            Send
          </button>
        </div>

      </div>
    </div>
  );
}