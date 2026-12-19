"""
FastAPI backend for the AI Study Buddy chat app.

Run:
    uvicorn main:app --reload --port 8000

Then open http://localhost:8000/docs to try every endpoint in the browser.
"""

import os
import uuid
from datetime import datetime, timezone

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from langchain_core.messages import AIMessage, HumanMessage, SystemMessage
from langchain_ollama import ChatOllama
from pydantic import BaseModel, Field

load_dotenv()

# ---------------------------------------------------------------- model settings
# Free and local: Ollama must be running, with the model pulled (`ollama pull llama3.2`).
CHAT_MODEL = os.getenv("CHAT_MODEL", "llama3.2")
FRONTEND_URL = os.getenv("FRONTEND_URL", "http://localhost:5173")

SYSTEM_PROMPT = (
    "You are Study Buddy, a friendly tutor for students of a Python and Generative AI "
    "bootcamp in Pakistan. Explain simply, use short examples, and keep answers under "
    "150 words unless the student asks for more."
)


llm = ChatOllama(model=CHAT_MODEL, temperature=0.3)

# ---------------------------------------------------------------- the app
app = FastAPI(
    title="Study Buddy API",
    description="A chat API built with FastAPI and LangChain, used by a React frontend.",
    version="1.0.0",
)

# CORS: the browser blocks calls from http://localhost:5173 (React) to
# http://localhost:8000 (FastAPI) unless the API says that origin is allowed.
app.add_middleware(
    CORSMiddleware,
    allow_origins=[FRONTEND_URL],
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["X-Session-Id"],     # let the browser read our custom header
)


# ---------------------------------------------------------------- data models (Pydantic)
class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=2000, examples=["What is a Python list?"])
    session_id: str | None = Field(default=None, description="Leave empty to start a new chat")


class ChatResponse(BaseModel):
    session_id: str
    reply: str
    model: str


class Message(BaseModel):
    role: str                      # "user" or "assistant"
    content: str
    time: datetime


# In-memory storage: one list of messages per session.
# Fine for learning; a real app uses a database (Postgres, Redis...).
sessions: dict[str, list[Message]] = {}


def to_langchain(history: list[Message]):
    """Convert our stored messages to LangChain messages, newest 10 only."""
    msgs = [SystemMessage(SYSTEM_PROMPT)]
    for m in history[-10:]:
        msgs.append(HumanMessage(m.content) if m.role == "user" else AIMessage(m.content))
    return msgs


def save(session_id: str, role: str, content: str):
    sessions.setdefault(session_id, []).append(
        Message(role=role, content=content, time=datetime.now(timezone.utc)))


# ---------------------------------------------------------------- endpoints
@app.get("/api/health")
def health():
    """Quick check that the backend is running."""
    return {"status": "ok", "provider": "ollama", "model": CHAT_MODEL}


@app.post("/api/chat", response_model=ChatResponse)
def chat(req: ChatRequest):
    """Send a message, get the whole reply at once."""
    session_id = req.session_id or str(uuid.uuid4())
    save(session_id, "user", req.message)
    try:
        reply = llm.invoke(to_langchain(sessions[session_id])).content
    except Exception as e:
        sessions[session_id].pop()                      # undo the unanswered message
        raise HTTPException(status_code=502, detail=f"The AI model failed: {e}")
    save(session_id, "assistant", reply)
    return ChatResponse(session_id=session_id, reply=reply, model=CHAT_MODEL)


@app.post("/api/chat/stream")
def chat_stream(req: ChatRequest):
    """Send a message, get the reply word by word as plain text (like ChatGPT)."""
    session_id = req.session_id or str(uuid.uuid4())
    save(session_id, "user", req.message)
    history = to_langchain(sessions[session_id])

    def generate():
        parts = []
        try:
            for chunk in llm.stream(history):
                if chunk.content:
                    parts.append(chunk.content)
                    yield chunk.content
        except Exception as e:
            yield f"\n\n[Error from the AI model: {e}]"
        save(session_id, "assistant", "".join(parts))

    # The session id travels in a header, because the body is the streamed text
    return StreamingResponse(generate(), media_type="text/plain; charset=utf-8",
                             headers={"X-Session-Id": session_id})


@app.get("/api/history/{session_id}", response_model=list[Message])
def get_history(session_id: str):
    """All messages of one chat session."""
    if session_id not in sessions:
        raise HTTPException(status_code=404, detail="Session not found")
    return sessions[session_id]


@app.delete("/api/history/{session_id}")
def clear_history(session_id: str):
    """Start over: forget one chat session."""
    sessions.pop(session_id, None)
    return {"cleared": session_id}
