import { useEffect, useState, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase.js'
import { useAuth } from '../context/AuthContext.jsx'

const time = (t) => new Date(t).getTime()

export default function NotificationBell() {
  const { user, school } = useAuth()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [chats, setChats] = useState([])
  const [notes, setNotes] = useState([])

  const load = useCallback(async () => {
    if (!user || !school) return

    const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString()
    const m = await supabase
      .from('chat_messages').select('id, class_id, created_at')
      .eq('school_id', school.id).neq('sender_id', user.id).gt('created_at', since)
      .order('created_at', { ascending: false }).limit(300)
    const r = await supabase
      .from('chat_reads').select('channel_key, last_read_at')
      .eq('school_id', school.id).eq('user_id', user.id)
    const c = await supabase.from('classes').select('id, name').eq('school_id', school.id)
    const n = await supabase
      .from('notifications').select('*')
      .eq('user_id', user.id).eq('is_read', false)
      .order('created_at', { ascending: false }).limit(10)

    const reads = {}
    ;(r.data || []).forEach((x) => { reads[x.channel_key] = time(x.last_read_at) })
    const names = {}
    ;(c.data || []).forEach((x) => { names[x.id] = x.name })

    const found = {}
    ;(m.data || []).forEach((msg) => {
      const key = msg.class_id || 'staff'
      const t = time(msg.created_at)
      if (reads[key] === undefined || t > reads[key]) {
        if (!found[key]) found[key] = { count: 0, latest: msg.created_at }
        found[key].count += 1
        if (t > time(found[key].latest)) found[key].latest = msg.created_at
      }
    })

    setChats(Object.entries(found).map(([key, v]) => ({
      key, count: v.count, latest: v.latest,
      name: key === 'staff' ? 'Staff Room' : (names[key] || 'Class chat'),
    })))
    setNotes(n.data || [])
  }, [user, school])

  useEffect(() => { load() }, [load])

  useEffect(() => {
    if (!school) return
    const live = supabase
      .channel('bell-' + school.id)
      .on('postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'chat_messages', filter: 'school_id=eq.' + school.id },
        () => load())
      .subscribe()
    const timer = setInterval(load, 20000)
    window.addEventListener('chat-read', load)
    return () => {
      supabase.removeChannel(live)
      clearInterval(timer)
      window.removeEventListener('chat-read', load)
    }
  }, [school, load])

  async function dismiss(id) {
    await supabase.from('notifications').update({ is_read: true }).eq('id', id)
    load()
  }

  async function markAllRead() {
    if (chats.length > 0) {
      await supabase.from('chat_reads').upsert(
        chats.map((c) => ({
          user_id: user.id, school_id: school.id, channel_key: c.key, last_read_at: c.latest,
        })),
        { onConflict: 'user_id,school_id,channel_key' }
      )
    }
    if (notes.length > 0) {
      await supabase.from('notifications').update({ is_read: true })
        .eq('user_id', user.id).eq('is_read', false)
    }
    load()
  }

  function openChat(key) {
    setOpen(false)
    navigate('/chat?c=' + key)
  }

  const total = chats.reduce((s, c) => s + c.count, 0) + notes.length

  return (
    <div className="bell-wrap">
      <button className="bell-btn" onClick={() => setOpen(!open)} aria-label="Notifications">
        🔔{total > 0 && <span className="bell-badge">{total > 99 ? '99+' : total}</span>}
      </button>

      {open && (
        <>
          <div className="menu-backdrop" onClick={() => setOpen(false)} />
          <div className="bell-panel">
            <strong>Notifications</strong>
            {total === 0 && <p className="muted">You are all caught up.</p>}

            {chats.map((c) => (
              <button key={c.key} className="bell-item" onClick={() => openChat(c.key)}>
                <span>New messages in <strong>{c.name}</strong></span>
                <span className="tag tag-ok">{c.count}</span>
              </button>
            ))}

            {notes.map((n) => (
              <div key={n.id} className="bell-note">
                <div>
                  <strong>{n.title}</strong>
                  {n.body && <div className="muted">{n.body}</div>}
                </div>
                <button className="btn-small" onClick={() => dismiss(n.id)}>Dismiss</button>
              </div>
            ))}

            {total > 0 && (
              <button className="btn btn-light" style={{ width: '100%', marginTop: 10 }} onClick={markAllRead}>
                Mark all as read
              </button>
            )}
          </div>
        </>
      )}
    </div>
  )
}