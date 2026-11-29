import { useEffect, useState, useCallback } from 'react'
import { Navigate, Link } from 'react-router-dom'
import { supabase } from '../lib/supabase.js'
import { useAuth } from '../context/AuthContext.jsx'

// One row for one class
function ClassRow({ cls, current, teachers, onDone, setMessage, setError }) {
  const [open, setOpen] = useState(false)
  const [newUserId, setNewUserId] = useState('')
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)

  const currentName = current?.profiles?.full_name
  const options = teachers.filter((t) => t.id !== current?.user_id)

  async function assign() {
    setMessage('')
    setError('')
    if (!newUserId) {
      setError('Please choose a teacher.')
      return
    }
    const newName = teachers.find((t) => t.id === newUserId)?.full_name
    const question = current
      ? 'Change the class teacher of ' + cls.name + ' from ' + currentName + ' to ' + newName + '?'
      : 'Make ' + newName + ' the class teacher of ' + cls.name + '?'
    if (!window.confirm(question)) return

    setBusy(true)
    const { error: rpcError } = await supabase.rpc('change_class_teacher', {
      p_class_id: cls.id,
      p_new_user_id: newUserId,
      p_reason: reason,
    })
    setBusy(false)

    if (rpcError) {
      setError(rpcError.message)
      return
    }
    setMessage(newName + ' is now the class teacher of ' + cls.name + '.')
    setOpen(false)
    setNewUserId('')
    setReason('')
    onDone()
  }

  async function remove() {
    setMessage('')
    setError('')
    if (!window.confirm('Remove ' + currentName + ' as class teacher of ' + cls.name + '?')) return

    setBusy(true)
    const { error: rpcError } = await supabase.rpc('remove_class_teacher', {
      p_class_id: cls.id,
      p_reason: reason,
    })
    setBusy(false)

    if (rpcError) {
      setError(rpcError.message)
      return
    }
    setMessage('Class teacher removed from ' + cls.name + '.')
    setOpen(false)
    setReason('')
    onDone()
  }

  return (
    <div className="term-card">
      <div className="term-head">
        <strong>{cls.name}</strong>
        {current ? (
          <span className="badge">{currentName}</span>
        ) : (
          <span className="badge badge-closed">No class teacher</span>
        )}
      </div>

      {!open ? (
        <button className="btn btn-light" onClick={() => setOpen(true)}>
          {current ? 'Change or remove' : 'Assign a class teacher'}
        </button>
      ) : (
        <div className="form" style={{ marginTop: 0 }}>
          <label>{current ? 'New class teacher' : 'Class teacher'}
            <select value={newUserId} onChange={(e) => setNewUserId(e.target.value)}>
              <option value="">-- Choose a teacher --</option>
              {options.map((t) => (
                <option key={t.id} value={t.id}>{t.full_name || 'Unnamed teacher'}</option>
              ))}
            </select>
          </label>

          <label>Reason (optional, but recommended)
            <input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Teacher transferred, or assigned by mistake"
            />
          </label>

          <div className="term-buttons">
            <button className="btn btn-primary" disabled={busy} onClick={assign}>
              {current ? 'Change class teacher' : 'Assign'}
            </button>
            {current && (
              <button className="btn btn-light" disabled={busy} onClick={remove}>
                Remove class teacher
              </button>
            )}
            <button className="btn btn-light" disabled={busy} onClick={() => setOpen(false)}>
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

function describe(log) {
  const d = log.details || {}
  const why = d.reason ? ' (Reason: ' + d.reason + ')' : ''
  if (log.action === 'class_teacher_claimed') {
    return d.teacher + ' registered as class teacher of ' + d.class + '.'
  }
  if (log.action === 'class_teacher_changed') {
    return d.class + ': class teacher changed from ' + (d.from || 'nobody') + ' to ' + d.to + '.' + why
  }
  if (log.action === 'class_teacher_removed') {
    return d.class + ': ' + d.from + ' was removed as class teacher.' + why
  }
  return log.action
}

export default function ClassTeacherAssignments() {
  const { user, school, isOwner, loading } = useAuth()

  const [classes, setClasses] = useState([])
  const [active, setActive] = useState([])
  const [teachers, setTeachers] = useState([])
  const [logs, setLogs] = useState([])
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  const loadAll = useCallback(async () => {
    if (!school) return

    const c = await supabase
      .from('classes').select('*')
      .eq('school_id', school.id).eq('is_active', true)
      .order('sort_order').order('name')

    const a = await supabase
      .from('class_teacher_assignments')
      .select('*, profiles(full_name)')
      .eq('school_id', school.id).eq('status', 'active')

    const m = await supabase
      .from('school_memberships')
      .select('user_id')
      .eq('school_id', school.id).eq('status', 'active')

    const l = await supabase
      .from('activity_logs').select('*')
      .eq('school_id', school.id)
      .order('created_at', { ascending: false })
      .limit(15)

    if (c.error) setError(c.error.message); else setClasses(c.data)
    if (a.error) setError(a.error.message); else setActive(a.data)
    if (l.error) setError(l.error.message); else setLogs(l.data)

    if (m.error) {
      setError(m.error.message)
    } else {
      const ids = m.data.map((row) => row.user_id)
      const p = await supabase.from('profiles').select('id, full_name').in('id', ids)
      if (p.error) setError(p.error.message)
      else setTeachers([...p.data].sort((x, y) => (x.full_name || '').localeCompare(y.full_name || '')))
    }
  }, [school])

  useEffect(() => {
    loadAll()
  }, [loadAll])

  if (loading) return <p>Loading...</p>
  if (!user) return <Navigate to="/login" replace />
  if (!isOwner) return <Navigate to="/dashboard" replace />

  return (
    <div>
      <p><Link to="/dashboard">← Back to dashboard</Link></p>

      <div className="card">
        <h2>Class Teacher Assignments</h2>
        <p className="muted">
          {school.name}. Change a class teacher when a teacher is transferred or
          was assigned by mistake. Marks and reports already entered are never deleted.
        </p>

        {message && <p className="success">{message}</p>}
        {error && <p className="error">{error}</p>}

        {classes.length === 0 && <p className="muted">No classes yet. Add them in Classes &amp; Subjects.</p>}

        {classes.map((cls) => (
          <ClassRow
            key={cls.id + (active.find((a) => a.class_id === cls.id)?.id || 'none')}
            cls={cls}
            current={active.find((a) => a.class_id === cls.id)}
            teachers={teachers}
            onDone={loadAll}
            setMessage={setMessage}
            setError={setError}
          />
        ))}
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <h3>Recent activity</h3>
        {logs.length === 0 && <p className="muted">No changes recorded yet.</p>}
        <ul className="item-list">
          {logs.map((log) => (
            <li key={log.id} className="item">
              <span>
                {describe(log)}
                <br />
                <small className="muted">{new Date(log.created_at).toLocaleString()}</small>
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}