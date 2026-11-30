import { useEffect, useState, useCallback, useRef } from 'react'
import { Navigate, Link } from 'react-router-dom'
import { supabase } from '../lib/supabase.js'
import { useAuth } from '../context/AuthContext.jsx'

function timeText(t) {
  return new Date(t).toLocaleString(undefined, {
    day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
  })
}

export default function Chat() {
  const { user, school, isOwner, loading } = useAuth()

  const [channels, setChannels] = useState([{ key: 'staff', name: 'Staff Room' }])
  const [channelKey, setChannelKey] = useState('staff')
  const [messages, setMessages] = useState([])
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const bottomRef = useRef(null)

  const loadChannels = useCallback(async () => {
    if (!school || !user) return

    const c = await supabase
      .from('classes').select('id, name')
      .eq('school_id', school.id).eq('is_active', true)
      .order('sort_order').order('name')
    if (c.error) return

    let allowed = c.data
    if (!isOwner) {
      const ta = await supabase
        .from('teacher_assignments').select('class_id')
        .eq('school_id', school.id).eq('user_id', user.id)
      const ct = await supabase
        .from('class_teacher_assignments').select('class_id')
        .eq('school_id', school.id).eq('user_id', user.id).eq('status', 'active')
      const ids = new Set([
        ...(ta.data || []).map((x) => x.class_id),
        ...(ct.data || []).map((x) => x.class_id),
      ])
      allowed = c.data.filter((x) => ids.has(x.id))
    }

    setChannels([
      { key: 'staff', name: 'Staff Room' },
      ...allowed.map((x) => ({ key: x.id, name: x.name })),
    ])
  }, [school, user, isOwner])

  const loadMessages = useCallback(async () => {
    if (!school) return
    let query = supabase
      .from('chat_messages')
      .select('id, body, created_at, sender_id, profiles(full_name, avatar_path)')
      .eq('school_id', school.id)
      .order('created_at', { ascending: false })
      .limit(100)
    query = channelKey === 'staff' ? query.is('class_id', null) : query.eq('class_id', channelKey)

    const { data, error: loadError } = await query
    if (loadError) {
      setError(loadError.message)
      return
    }
    setMessages([...data].reverse())
  }, [school, channelKey])

  useEffect(() => { loadChannels() }, [loadChannels])
  useEffect(() => { loadMessages() }, [loadMessages])

  // Live updates
  useEffect(() => {
    if (!school) return
    const live = supabase
      .channel('chat-' + school.id)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'chat_messages', filter: 'school_id=eq.' + school.id },
        () => loadMessages()
      )
      .subscribe()
    return () => { supabase.removeChannel(live) }
  }, [school, loadMessages])

  // Fallback refresh every 20 seconds
  useEffect(() => {
    const timer = setInterval(loadMessages, 20000)
    return () => clearInterval(timer)
  }, [loadMessages])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  if (loading) return <p>Loading...</p>
  if (!user) return <Navigate to="/login" replace />
  if (!school) return <Navigate to="/dashboard" replace />

  async function send(event) {
    event.preventDefault()
    setError('')
    const body = text.trim()
    if (!body) return
    if (body.length > 1000) {
      setError('Please keep a message under 1,000 characters.')
      return
    }

    setBusy(true)
    const { error: insertError } = await supabase.from('chat_messages').insert({
      school_id: school.id,
      class_id: channelKey === 'staff' ? null : channelKey,
      sender_id: user.id,
      body,
    })
    setBusy(false)

    if (insertError) {
      setError(insertError.message)
      return
    }
    setText('')
    loadMessages()
  }

  async function remove(id) {
    if (!window.confirm('Delete this message?')) return
    const { error: deleteError } = await supabase.from('chat_messages').delete().eq('id', id)
    if (deleteError) {
      setError(deleteError.message)
      return
    }
    loadMessages()
  }

  const current = channels.find((c) => c.key === channelKey)

  return (
    <div>
      <p><Link to="/dashboard">← Back to dashboard</Link></p>

      <div className="card">
        <h2>School Chat</h2>
        <p className="muted">
          {school.name}. Messages stay inside this app. Please keep them professional
          and do not share learners’ private details.
        </p>

        <div className="chat-tabs">
          {channels.map((c) => (
            <button
              key={c.key}
              className={c.key === channelKey ? 'chat-tab on' : 'chat-tab'}
              onClick={() => { setChannelKey(c.key); setError('') }}
            >
              {c.name}
            </button>
          ))}
        </div>
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <h3>{current ? current.name : 'Chat'}</h3>

        <div className="chat-box">
          {messages.length === 0 && <p className="muted">No messages yet. Say hello.</p>}
          {messages.map((m) => {
            const mine = m.sender_id === user.id
            const avatar = m.profiles?.avatar_path
              ? supabase.storage.from('avatars').getPublicUrl(m.profiles.avatar_path).data.publicUrl
              : ''
            const initial = (m.profiles?.full_name || '?').charAt(0).toUpperCase()
            return (
              <div key={m.id} className={mine ? 'msg mine' : 'msg'}>
                {avatar ? (
                  <img src={avatar} alt="" className="avatar-small" />
                ) : (
                  <span className="avatar-small avatar-letter">{initial}</span>
                )}
                <div className="msg-bubble">
                  <div className="msg-meta">
                    <strong>{m.profiles?.full_name || 'Teacher'}</strong>
                    <small>{timeText(m.created_at)}</small>
                  </div>
                  <div className="msg-text">{m.body}</div>
                  {(mine || isOwner) && (
                    <button className="msg-del" onClick={() => remove(m.id)}>Delete</button>
                  )}
                </div>
              </div>
            )
          })}
          <div ref={bottomRef} />
        </div>

        {error && <p className="error" style={{ marginTop: 10 }}>{error}</p>}

        <form onSubmit={send} className="chat-form">
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Type a message"
            maxLength={1000}
          />
          <button type="submit" className="btn btn-primary" disabled={busy}>Send</button>
        </form>
      </div>
    </div>
  )
}