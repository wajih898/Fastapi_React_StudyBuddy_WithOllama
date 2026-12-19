# Study Buddy: FastAPI backend + React frontend

A full-stack AI chat app for the Python & Generative AI Bootcamp.

- **backend/** — Python, FastAPI and LangChain. Talks to a free, local AI model through Ollama.
- **frontend/** — React (Vite). The chat page in the browser; calls the backend with `fetch`.

```
Browser (React, port 5173)  --fetch JSON-->  FastAPI (port 8000)  --LangChain-->  Ollama (port 11434)
```

## 1. Run the backend (terminal 1)

Install Ollama (https://ollama.com), make sure it is running, then run `ollama pull llama3.2`.

```bash
cd backend
python -m venv .venv
.venv\Scripts\activate            # Windows
source .venv/bin/activate         # Mac / Linux
pip install -r requirements.txt
cp .env.example .env              # Windows: copy .env.example .env
uvicorn main:app --reload --port 8000
```

Open http://localhost:8000/docs to test every endpoint in the browser (Swagger UI).

To use another Ollama model, pull it and set `CHAT_MODEL` in `.env`.

## 2. Run the frontend (terminal 2)

Needs Node.js 20.19+ or 22.12+ (https://nodejs.org).

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:5173 and start chatting.

## API endpoints

| Method | Path | What it does |
|--------|------|--------------|
| GET | `/api/health` | Is the backend running? Which model? |
| POST | `/api/chat` | Send `{message, session_id}`, get the whole reply as JSON |
| POST | `/api/chat/stream` | Same, but the reply streams as plain text; session id in the `X-Session-Id` header |
| GET | `/api/history/{session_id}` | All messages of a chat |
| DELETE | `/api/history/{session_id}` | Forget a chat |

## Files to read first

1. `backend/main.py` — the whole API in one file, with comments
2. `frontend/src/api.js` — every call from React to FastAPI
3. `frontend/src/App.jsx` — the chat page: state, effects, streaming

## Common problems

| Problem | Fix |
|---------|-----|
| Page says "Cannot reach the backend on port 8000" | Start uvicorn in terminal 1 |
| Browser console shows a CORS error | `FRONTEND_URL` in `backend/.env` must match the page's address exactly, e.g. `http://localhost:5173` |
| `502` and "The AI model failed" | Check that Ollama is running and the model is pulled (`ollama list`) |
| `npm` not found | Install Node.js LTS from nodejs.org |
