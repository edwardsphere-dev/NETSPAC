import { useEffect, useState, useCallback, useRef } from 'react'
import { Navigate, Link, useSearchParams } from 'react-router-dom'
import { supabase } from '../lib/supabase.js'
import { useAuth } from '../context/AuthContext.jsx'
import CameraCapture from '../components/CameraCapture.jsx'

const MAX_IMAGE = 5 * 1024 * 1024
const MAX_FILE = 10 * 1024 * 1024
const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp']
const DOC_TYPES = {
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  txt: 'text/plain',
  csv: 'text/csv',
}
const DOC_ACCEPT = Object.keys(DOC_TYPES).map((e) => '.' + e).join(',')

function timeText(t) {
  return new Date(t).toLocaleString(undefined, {
    day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
  })
}

function fileName(ext) {
  return Date.now() + '-' + Math.random().toString(36).slice(2, 8) + '.' + ext
}

export default function Chat() {
  const { user, school, isOwner, loading } = useAuth()
  const [params] = useSearchParams()

  const [channels, setChannels] = useState([{ key: 'staff', name: 'Staff Room' }])
  const [channelKey, setChannelKey] = useState(params.get('c') || 'staff')
  const [messages, setMessages] = useState([])
  const [people, setPeople] = useState({})
  const [reactions, setReactions] = useState([])
  const [options, setOptions] = useState([])
  const [votes, setVotes] = useState([])
  const [urls, setUrls] = useState({})
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const [showPoll, setShowPoll] = useState(false)
  const [pollQ, setPollQ] = useState('')
  const [pollOpts, setPollOpts] = useState(['', ''])

  const [recording, setRecording] = useState(false)
  const [seconds, setSeconds] = useState(0)
  const [clip, setClip] = useState(null)
  const [showCamera, setShowCamera] = useState(false)
  const [lightbox, setLightbox] = useState('')

  const bottomRef = useRef(null)
  const urlCache = useRef({})
  const recorderRef = useRef(null)
  const chunksRef = useRef([])
  const streamRef = useRef(null)
  const timerRef = useRef(null)
  const fallbackCamRef = useRef(null)

  const loadChannels = useCallback(async () => {
    if (!school || !user) return

    const c = await supabase
      .from('classes').select('id, name')
      .eq('school_id', school.id).eq('is_active', true)
      .order('sort_order').order('name')
    if (c.error) { setError(c.error.message); return }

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
      .select('id, body, kind, media_path, file_name, created_at, sender_id')
      .eq('school_id', school.id)
      .order('created_at', { ascending: false })
      .limit(100)
    query = channelKey === 'staff' ? query.is('class_id', null) : query.eq('class_id', channelKey)

    const { data, error: loadError } = await query
    if (loadError) {
      setError('Could not load messages: ' + loadError.message)
      return
    }

    const msgIds = data.map((m) => m.id)
    const senderIds = [...new Set(data.map((m) => m.sender_id))]
    const pollIds = data.filter((m) => m.kind === 'poll').map((m) => m.id)

    if (senderIds.length > 0) {
      const p = await supabase.from('profiles').select('id, full_name, avatar_path').in('id', senderIds)
      if (!p.error) {
        const map = {}
        p.data.forEach((x) => { map[x.id] = x })
        setPeople((old) => ({ ...old, ...map }))
      }
    }

    if (msgIds.length > 0) {
      const r = await supabase.from('chat_reactions').select('message_id, user_id, value').in('message_id', msgIds)
      setReactions(r.error ? [] : r.data)
    } else {
      setReactions([])
    }

    if (pollIds.length > 0) {
      const o = await supabase
        .from('chat_poll_options').select('id, message_id, label, sort_order')
        .in('message_id', pollIds).order('sort_order')
      const v = await supabase.from('chat_poll_votes').select('message_id, user_id, option_id').in('message_id', pollIds)
      setOptions(o.error ? [] : o.data)
      setVotes(v.error ? [] : v.data)
    } else {
      setOptions([])
      setVotes([])
    }

    // Links for pictures and voice notes
    const missing = data
      .filter((m) => m.media_path && m.kind !== 'file' && !urlCache.current[m.media_path])
      .map((m) => m.media_path)
    if (missing.length > 0) {
      const signed = await supabase.storage.from('chat-media').createSignedUrls(missing, 3600)
      if (!signed.error) {
        signed.data.forEach((s) => { if (s.signedUrl) urlCache.current[s.path] = s.signedUrl })
      }
    }

    // Download links for documents
    const files = data.filter((m) => m.kind === 'file' && m.media_path && !urlCache.current['dl:' + m.media_path])
    for (const m of files) {
      const s = await supabase.storage.from('chat-media')
        .createSignedUrl(m.media_path, 3600, { download: m.file_name || true })
      if (!s.error) urlCache.current['dl:' + m.media_path] = s.data.signedUrl
    }

    setUrls({ ...urlCache.current })
    setMessages([...data].reverse())
  }, [school, channelKey])

  const markRead = useCallback(async (list) => {
    if (!school || !user || list.length === 0) return
    const latest = list[list.length - 1].created_at
    const { error: readError } = await supabase.from('chat_reads').upsert(
      { user_id: user.id, school_id: school.id, channel_key: channelKey, last_read_at: latest },
      { onConflict: 'user_id,school_id,channel_key' }
    )
    if (readError) console.error('Could not save read time:', readError.message)
    window.dispatchEvent(new Event('chat-read'))
  }, [school, user, channelKey])

  useEffect(() => { loadChannels() }, [loadChannels])
  useEffect(() => { loadMessages() }, [loadMessages])
  useEffect(() => { markRead(messages) }, [messages, markRead])

  useEffect(() => {
    if (!school) return
    const live = supabase
      .channel('chat-' + school.id)
      .on('postgres_changes',
        { event: '*', schema: 'public', table: 'chat_messages', filter: 'school_id=eq.' + school.id },
        () => loadMessages())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'chat_reactions' }, () => loadMessages())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'chat_poll_votes' }, () => loadMessages())
      .subscribe()
    return () => { supabase.removeChannel(live) }
  }, [school, loadMessages])

  useEffect(() => {
    const timer = setInterval(loadMessages, 15000)
    return () => clearInterval(timer)
  }, [loadMessages])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages.length])

  useEffect(() => {
    if (recording && seconds >= 120) stopRecording()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seconds, recording])

  useEffect(() => {
    return () => {
      clearInterval(timerRef.current)
      if (streamRef.current) streamRef.current.getTracks().forEach((t) => t.stop())
    }
  }, [])

  // Close the big picture with the Escape key
  useEffect(() => {
    if (!lightbox) return
    const onKey = (e) => { if (e.key === 'Escape') setLightbox('') }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [lightbox])

  if (loading) return <p>Loading...</p>
  if (!user) return <Navigate to="/login" replace />
  if (!school) return <Navigate to="/dashboard" replace />

  const classId = channelKey === 'staff' ? null : channelKey

  async function sendText(event) {
    event.preventDefault()
    setError('')
    const body = text.trim()
    if (!body) return

    setBusy(true)
    const { error: insertError } = await supabase.from('chat_messages').insert({
      school_id: school.id, class_id: classId, sender_id: user.id, body, kind: 'text',
    })
    setBusy(false)

    if (insertError) {
      setError('Message not sent: ' + insertError.message)
      return
    }
    setText('')
    loadMessages()
  }

  async function sendMedia(kind, blob, type, ext, name) {
    setError('')
    const limit = kind === 'file' ? MAX_FILE : MAX_IMAGE
    if (blob.size > limit) {
      setError('That file is too big. The limit is ' + (limit / 1024 / 1024) + ' MB.')
      return false
    }
    const path = school.id + '/' + channelKey + '/' + fileName(ext)

    setBusy(true)
    const up = await supabase.storage.from('chat-media').upload(path, blob, { contentType: type })
    if (up.error) {
      setBusy(false)
      setError('Upload failed: ' + up.error.message)
      return false
    }
    const { error: insertError } = await supabase.from('chat_messages').insert({
      school_id: school.id, class_id: classId, sender_id: user.id,
      kind, media_path: path, file_name: name || null,
      body: kind === 'image' ? text.trim().slice(0, 1000) : '',
    })
    setBusy(false)

    if (insertError) {
      setError('Message not sent: ' + insertError.message)
      return false
    }
    if (kind === 'image') setText('')
    loadMessages()
    return true
  }

  async function pickImage(event) {
    const file = event.target.files[0]
    event.target.value = ''
    if (!file) return
    if (!IMAGE_TYPES.includes(file.type)) {
      setError('Please choose a PNG, JPG or WebP picture. For other files, use the 📄 button.')
      return
    }
    const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg'
    await sendMedia('image', file, file.type, ext)
  }

  async function pickDocument(event) {
    const file = event.target.files[0]
    event.target.value = ''
    if (!file) return
    const ext = (file.name.split('.').pop() || '').toLowerCase()
    if (!DOC_TYPES[ext]) {
      setError('That file type is not allowed. You can send PDF, Word, Excel, PowerPoint, TXT or CSV files.')
      return
    }
    await sendMedia('file', file, DOC_TYPES[ext], ext, file.name)
  }

  function openCamera() {
    setError('')
    if (navigator.mediaDevices?.getUserMedia) {
      setShowCamera(true)
    } else if (fallbackCamRef.current) {
      fallbackCamRef.current.click()
    } else {
      setError('This browser cannot open the camera.')
    }
  }

  async function cameraPhoto(blob) {
    setShowCamera(false)
    await sendMedia('image', blob, 'image/jpeg', 'jpg')
  }

  async function startRecording() {
    setError('')
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError('This browser cannot record audio. Try Chrome or Safari on your phone.')
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      streamRef.current = stream
      const mime = ['audio/webm', 'audio/mp4', 'audio/ogg'].find((t) => MediaRecorder.isTypeSupported(t)) || ''
      const rec = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream)
      chunksRef.current = []
      rec.ondataavailable = (e) => { if (e.data.size > 0) chunksRef.current.push(e.data) }
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop())
        const type = (rec.mimeType || mime || 'audio/webm').split(';')[0]
        const blob = new Blob(chunksRef.current, { type })
        setClip({ blob, url: URL.createObjectURL(blob), type })
      }
      rec.start()
      recorderRef.current = rec
      setRecording(true)
      setSeconds(0)
      timerRef.current = setInterval(() => setSeconds((s) => s + 1), 1000)
    } catch (e) {
      setError('Microphone not available. Please allow microphone access in your browser.')
    }
  }

  function stopRecording() {
    clearInterval(timerRef.current)
    if (recorderRef.current && recorderRef.current.state !== 'inactive') recorderRef.current.stop()
    setRecording(false)
  }

  async function sendClip() {
    const ext = clip.type.includes('mp4') ? 'm4a' : clip.type.includes('ogg') ? 'ogg' : 'webm'
    const ok = await sendMedia('audio', clip.blob, clip.type, ext)
    if (ok) {
      URL.revokeObjectURL(clip.url)
      setClip(null)
    }
  }

  function discardClip() {
    URL.revokeObjectURL(clip.url)
    setClip(null)
  }

  async function react(m, value) {
    setError('')
    const mine = reactions.find((r) => r.message_id === m.id && r.user_id === user.id)
    let result
    if (mine && mine.value === value) {
      result = await supabase.from('chat_reactions').delete().eq('message_id', m.id).eq('user_id', user.id)
    } else {
      result = await supabase.from('chat_reactions').upsert(
        { message_id: m.id, user_id: user.id, value },
        { onConflict: 'message_id,user_id' }
      )
    }
    if (result.error) setError(result.error.message)
    loadMessages()
  }

  async function vote(m, optionId) {
    setError('')
    const { error: voteError } = await supabase.from('chat_poll_votes').upsert(
      { message_id: m.id, user_id: user.id, option_id: optionId },
      { onConflict: 'message_id,user_id' }
    )
    if (voteError) setError(voteError.message)
    loadMessages()
  }

  async function createPoll(event) {
    event.preventDefault()
    setError('')
    const clean = pollOpts.map((o) => o.trim()).filter(Boolean)
    if (!pollQ.trim()) { setError('Please type the poll question.'); return }
    if (clean.length < 2) { setError('Please give at least 2 options.'); return }

    setBusy(true)
    const { error: rpcError } = await supabase.rpc('create_poll', {
      p_school_id: school.id, p_class_id: classId, p_question: pollQ, p_options: clean,
    })
    setBusy(false)

    if (rpcError) { setError(rpcError.message); return }
    setPollQ('')
    setPollOpts(['', ''])
    setShowPoll(false)
    loadMessages()
  }

  async function remove(id) {
    if (!window.confirm('Delete this message?')) return
    const { error: deleteError } = await supabase.from('chat_messages').delete().eq('id', id)
    if (deleteError) { setError(deleteError.message); return }
    loadMessages()
  }

  const current = channels.find((c) => c.key === channelKey)
  const mm = String(Math.floor(seconds / 60)).padStart(2, '0')
  const ss = String(seconds % 60).padStart(2, '0')

  return (
    <div>
      <p><Link to="/dashboard">← Back to dashboard</Link></p>

      <div className="card">
        <h2>School Chat</h2>
        <p className="muted">
          {school.name}. Messages stay inside this app. A class chat is seen only by
          the teachers of that class. Please do not share learners’ private details.
        </p>

        <div className="chat-tabs">
          {channels.map((c) => (
            <button
              key={c.key}
              className={c.key === channelKey ? 'chat-tab on' : 'chat-tab'}
              onClick={() => { setChannelKey(c.key); setError(''); setMessages([]); setShowPoll(false) }}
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
            const who = people[m.sender_id]
            const avatar = who?.avatar_path
              ? supabase.storage.from('avatars').getPublicUrl(who.avatar_path).data.publicUrl
              : ''
            const initial = (who?.full_name || '?').charAt(0).toUpperCase()
            const likes = reactions.filter((r) => r.message_id === m.id && r.value === 'like')
            const dislikes = reactions.filter((r) => r.message_id === m.id && r.value === 'dislike')
            const myReaction = reactions.find((r) => r.message_id === m.id && r.user_id === user.id)

            const pollOptions = options.filter((o) => o.message_id === m.id)
            const pollVotes = votes.filter((v) => v.message_id === m.id)
            const myVote = pollVotes.find((v) => v.user_id === user.id)

            return (
              <div key={m.id} className={mine ? 'msg mine' : 'msg'}>
                {avatar ? (
                  <img src={avatar} alt="" className="avatar-small" />
                ) : (
                  <span className="avatar-small avatar-letter">{initial}</span>
                )}
                <div className="msg-bubble">
                  <div className="msg-meta">
                    <strong>{who?.full_name || 'Teacher'}</strong>
                    <small>{timeText(m.created_at)}</small>
                  </div>

                  {m.kind === 'image' && (
                    urls[m.media_path]
                      ? (
                        <img
                          src={urls[m.media_path]}
                          alt="Shared"
                          className="msg-img clickable"
                          title="Tap to open"
                          onClick={() => setLightbox(urls[m.media_path])}
                        />
                      )
                      : <p className="muted">Loading picture...</p>
                  )}
                  {m.kind === 'audio' && (
                    urls[m.media_path]
                      ? <audio controls src={urls[m.media_path]} className="msg-audio" />
                      : <p className="muted">Loading voice note...</p>
                  )}
                  {m.kind === 'file' && (
                    <div className="file-card">
                      <span className="file-icon">📄</span>
                      <span className="file-name">{m.file_name || 'Document'}</span>
                      {urls['dl:' + m.media_path]
                        ? <a className="btn-small" href={urls['dl:' + m.media_path]}>Download</a>
                        : <small className="muted">Preparing...</small>}
                    </div>
                  )}
                  {m.kind === 'poll' && (
                    <div className="poll">
                      <div className="poll-q">📊 {m.body}</div>
                      {pollOptions.map((o) => {
                        const count = pollVotes.filter((v) => v.option_id === o.id).length
                        const pct = pollVotes.length ? Math.round((count / pollVotes.length) * 100) : 0
                        const chosen = myVote && myVote.option_id === o.id
                        return (
                          <button
                            key={o.id}
                            className={chosen ? 'poll-opt chosen' : 'poll-opt'}
                            onClick={() => vote(m, o.id)}
                          >
                            <span className="poll-bar" style={{ width: pct + '%' }} />
                            <span className="poll-label">{chosen ? '✔ ' : ''}{o.label}</span>
                            <span className="poll-count">{count} · {pct}%</span>
                          </button>
                        )
                      })}
                      <small className="muted">
                        {pollVotes.length} vote{pollVotes.length === 1 ? '' : 's'}. Tap another option to change your vote.
                      </small>
                    </div>
                  )}
                  {m.kind !== 'poll' && m.body && <div className="msg-text">{m.body}</div>}

                  <div className="msg-actions">
                    <button
                      className={myReaction?.value === 'like' ? 'react on' : 'react'}
                      onClick={() => react(m, 'like')}
                    >
                      👍 {likes.length > 0 ? likes.length : ''}
                    </button>
                    <button
                      className={myReaction?.value === 'dislike' ? 'react on' : 'react'}
                      onClick={() => react(m, 'dislike')}
                    >
                      👎 {dislikes.length > 0 ? dislikes.length : ''}
                    </button>
                    {(mine || isOwner) && (
                      <button className="msg-del" onClick={() => remove(m.id)}>Delete</button>
                    )}
                  </div>
                </div>
              </div>
            )
          })}
          <div ref={bottomRef} />
        </div>

        {error && <p className="error" style={{ marginTop: 10 }}>{error}</p>}

        {showPoll && (
          <form onSubmit={createPoll} className="poll-form">
            <strong>New poll</strong>
            <input value={pollQ} onChange={(e) => setPollQ(e.target.value)} placeholder="Question" maxLength={300} />
            {pollOpts.map((o, i) => (
              <input
                key={i}
                value={o}
                maxLength={100}
                placeholder={'Option ' + (i + 1)}
                onChange={(e) => setPollOpts(pollOpts.map((x, j) => (j === i ? e.target.value : x)))}
              />
            ))}
            <div className="term-buttons" style={{ marginTop: 0 }}>
              {pollOpts.length < 6 && (
                <button type="button" className="btn btn-light" onClick={() => setPollOpts([...pollOpts, ''])}>
                  Add option
                </button>
              )}
              <button type="submit" className="btn btn-primary" disabled={busy}>Post poll</button>
              <button type="button" className="btn btn-light" onClick={() => setShowPoll(false)}>Cancel</button>
            </div>
          </form>
        )}

        {recording && (
          <div className="rec-bar">
            🔴 Recording {mm}:{ss}
            <button type="button" className="btn btn-primary" onClick={stopRecording}>Stop</button>
          </div>
        )}

        {clip && (
          <div className="rec-bar">
            <audio controls src={clip.url} className="msg-audio" />
            <button type="button" className="btn btn-primary" disabled={busy} onClick={sendClip}>Send voice note</button>
            <button type="button" className="btn btn-light" onClick={discardClip}>Discard</button>
          </div>
        )}

        <form onSubmit={sendText} className="chat-form">
          <label className="icon-btn" title="Send a picture">
            📎
            <input type="file" accept="image/png,image/jpeg,image/webp" onChange={pickImage} hidden />
          </label>
          <label className="icon-btn" title="Send a document (PDF, Word, Excel...)">
            📄
            <input type="file" accept={DOC_ACCEPT} onChange={pickDocument} hidden />
          </label>
          <button type="button" className="icon-btn" title="Take a photo with the camera" onClick={openCamera}>
            📷
          </button>
          <input
            ref={fallbackCamRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={pickImage}
            hidden
          />
          <button
            type="button"
            className="icon-btn"
            title="Record a voice note"
            onClick={startRecording}
            disabled={recording || !!clip}
          >
            🎤
          </button>
          <button type="button" className="icon-btn" title="Create a poll" onClick={() => setShowPoll(!showPoll)}>
            📊
          </button>
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Type a message"
            maxLength={1000}
          />
          <button type="submit" className="btn btn-primary" disabled={busy}>Send</button>
        </form>
      </div>

      {showCamera && <CameraCapture onCapture={cameraPhoto} onClose={() => setShowCamera(false)} />}

      {lightbox && (
        <div className="lightbox" onClick={() => setLightbox('')}>
          <div className="lightbox-bar" onClick={(e) => e.stopPropagation()}>
            <a href={lightbox} target="_blank" rel="noreferrer" className="btn btn-light">Open in new tab</a>
            <button type="button" className="btn btn-primary" onClick={() => setLightbox('')}>Close ✕</button>
          </div>
          <img src={lightbox} alt="Large view" className="lightbox-img" onClick={(e) => e.stopPropagation()} />
        </div>
      )}
    </div>
  )
}