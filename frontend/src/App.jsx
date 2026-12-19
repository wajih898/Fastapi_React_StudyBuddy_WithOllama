import { useEffect, useRef, useState } from 'react'
import { checkHealth, clearHistory, streamMessage } from './api.js'

// Show **bold** and `code` from the AI's Markdown, safely (no raw HTML)
function formatText(text) {
  return text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) return <strong key={i}>{part.slice(2, -2)}</strong>
    if (part.startsWith('`') && part.endsWith('`')) return <code key={i}>{part.slice(1, -1)}</code>
    return part
  })
}

const STARTERS = [
  'What is a Python list?',
  'Explain FastAPI in simple words',
  'How does React talk to a backend?',
]

export default function App() {
  const [messages, setMessages] = useState([])        // [{ role, content }]
  const [input, setInput] = useState('')
  const [sessionId, setSessionId] = useState(null)
  const [loading, setLoading] = useState(false)
  const [backend, setBackend] = useState(null)        // health info, or null
  const [error, setError] = useState('')
  const bottomRef = useRef(null)

  // Runs once when the page loads: is the backend up?
  useEffect(() => {
    checkHealth().then(setBackend).catch(() => setError('Cannot reach the backend on port 8000. Is uvicorn running?'))
  }, [])

  // Scroll to the newest message
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  async function send(text) {
    const message = text.trim()
    if (!message || loading) return
    setInput('')
    setError('')
    setLoading(true)
    // Show the user's message and an empty assistant message that fills in as text streams
    setMessages(prev => [...prev, { role: 'user', content: message }, { role: 'assistant', content: '' }])
    try {
      const id = await streamMessage(message, sessionId, chunk => {
        setMessages(prev => {
          const last = prev[prev.length - 1]
          return [...prev.slice(0, -1), { ...last, content: last.content + chunk }]
        })
      })
      setSessionId(id)
    } catch (e) {
      setError(e.message)
      setMessages(prev => prev.slice(0, -1))           // drop the empty assistant bubble
    } finally {
      setLoading(false)
    }
  }

  async function newChat() {
    await clearHistory(sessionId)
    setSessionId(null)
    setMessages([])
  }

  return (
    <div className="app">
      <header>
        <div>
          <h1>Study Buddy</h1>
          <p className="status">
            {backend ? <><span className="dot ok" /> Connected to FastAPI · {backend.model}</>
                     : <><span className="dot" /> Connecting...</>}
          </p>
        </div>
        <button className="ghost" onClick={newChat} disabled={loading}>New chat</button>
      </header>

      <main>
        {messages.length === 0 && (
          <div className="empty">
            <p>Ask me anything about Python, AI or web development.</p>
            <div className="starters">
              {STARTERS.map(s => <button key={s} onClick={() => send(s)}>{s}</button>)}
            </div>
          </div>
        )}
        {messages.map((m, i) => (
          <div key={i} className={`bubble ${m.role}`}>
            {m.content ? formatText(m.content) : <span className="typing">thinking...</span>}
          </div>
        ))}
        <div ref={bottomRef} />
      </main>

      {error && <div className="error">{error}</div>}

      <form onSubmit={e => { e.preventDefault(); send(input) }}>
        <input value={input} onChange={e => setInput(e.target.value)}
               placeholder="Type your question..." disabled={loading} />
        <button type="submit" disabled={loading || !input.trim()}>
          {loading ? 'Sending...' : 'Send'}
        </button>
      </form>
    </div>
  )
}
