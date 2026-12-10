'use client'
import { useState } from 'react'
import { getSupabase } from '../../lib/supabase'
import { validateFounderMessage, MAX_MESSAGE_LENGTH } from '../../lib/founderMessage'

const PROMPTS = ['A feature I wish DasherPro had…', 'Something that confused me…', 'My market is different because…']

/** @param {{ city: string }} props */
export default function FounderLinePanel({ city }) {
  const [message, setMessage] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [sent, setSent] = useState(false)

  const send = async () => {
    const check = validateFounderMessage(message)
    if (!check.ok) { setError(check.error); return }
    setSending(true)
    setError('')
    try {
      const { data: { session } } = await getSupabase().auth.getSession()
      if (!session) throw new Error('Please sign in again.')
      const res = await fetch('/api/founder-message', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({ message: check.message, city }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Could not send your message.')
      setSent(true)
      setMessage('')
    } catch (e) {
      setError(e.message || 'Could not send your message.')
    }
    setSending(false)
  }

  if (sent) {
    return (
      <div className="dash-card" style={{ textAlign: 'center', padding: '36px 24px' }}>
        <div style={{ fontSize: 30, marginBottom: 10 }} aria-hidden="true">✉️</div>
        <h3 style={{ justifyContent: 'center' }}>Message sent</h3>
        <p style={{ fontSize: 13, color: 'var(--gray)', lineHeight: 1.6, marginBottom: 16 }}>
          It went straight to the founder&apos;s inbox. You&apos;ll get a reply at your account email.
        </p>
        <button className="qbtn" onClick={() => setSent(false)}>Send another</button>
      </div>
    )
  }

  const remaining = MAX_MESSAGE_LENGTH - message.length

  return (
    <div className="dash-card">
      <h3>✉️ Direct line to the founder</h3>
      <p style={{ fontSize: 13, color: 'var(--gray)', marginBottom: 14, lineHeight: 1.6 }}>
        As a founding member, your message skips support and goes straight to the person who builds DasherPro.
        Feature ideas, bugs, what works in your market: every message gets read, and replies come to your account email.
      </p>
      <div className="quick-btns">
        {PROMPTS.map(p => (
          <button key={p} className="qbtn" onClick={() => setMessage(m => (m ? m : p.replace('…', ' ')))}>{p}</button>
        ))}
      </div>
      <textarea
        className="founder-textarea"
        rows={7}
        maxLength={MAX_MESSAGE_LENGTH}
        placeholder="Write your message…"
        value={message}
        onChange={e => setMessage(e.target.value)}
      />
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 10, gap: 12 }}>
        <span style={{ fontSize: 11, color: remaining < 100 ? 'var(--amber)' : 'var(--gray)' }}>{remaining} characters left</span>
        <button className="chat-send" onClick={send} disabled={sending || !message.trim()}>
          {sending ? 'Sending…' : 'Send to founder →'}
        </button>
      </div>
      {error && <p style={{ color: 'var(--red)', fontSize: 13, marginTop: 10 }}>{error}</p>}
    </div>
  )
}
