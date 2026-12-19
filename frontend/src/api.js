// All calls to the FastAPI backend live in this one file.
const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000'

// GET /api/health -> { status, provider, model }
export async function checkHealth() {
  const res = await fetch(`${API_URL}/api/health`)
  if (!res.ok) throw new Error('Backend is not responding')
  return res.json()
}

// POST /api/chat -> { session_id, reply, model }   (whole answer at once)
export async function sendMessage(message, sessionId) {
  const res = await fetch(`${API_URL}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message, session_id: sessionId }),
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(err.detail || `Request failed (${res.status})`)
  }
  return res.json()
}

// POST /api/chat/stream -> plain text, arriving piece by piece.
// onChunk is called with each new piece of text as it arrives.
export async function streamMessage(message, sessionId, onChunk) {
  const res = await fetch(`${API_URL}/api/chat/stream`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message, session_id: sessionId }),
  })
  if (!res.ok) throw new Error(`Request failed (${res.status})`)

  const newSessionId = res.headers.get('X-Session-Id')
  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    onChunk(decoder.decode(value, { stream: true }))
  }
  return newSessionId
}

// DELETE /api/history/{id}
export async function clearHistory(sessionId) {
  if (!sessionId) return
  await fetch(`${API_URL}/api/history/${sessionId}`, { method: 'DELETE' })
}
