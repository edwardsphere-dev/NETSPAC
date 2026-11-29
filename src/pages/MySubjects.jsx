import { useEffect, useState, useCallback } from 'react'
import { Navigate, Link } from 'react-router-dom'
import { supabase } from '../lib/supabase.js'
import { useAuth } from '../context/AuthContext.jsx'

export default function MySubjects() {
  const { user, school, loading } = useAuth()

  const [classes, setClasses] = useState([])
  const [subjects, setSubjects] = useState([])
  const [assignments, setAssignments] = useState([])
  const [classId, setClassId] = useState('')
  const [checked, setChecked] = useState([])
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const loadAll = useCallback(async () => {
    if (!school || !user) return

    const c = await supabase
      .from('classes').select('*')
      .eq('school_id', school.id).eq('is_active', true)
      .order('sort_order').order('name')
    const s = await supabase
      .from('subjects').select('*')
      .eq('school_id', school.id).eq('is_active', true)
      .order('name')
    const a = await supabase
      .from('teacher_assignments').select('*')
      .eq('school_id', school.id).eq('user_id', user.id)

    if (c.error) setError(c.error.message); else setClasses(c.data)
    if (s.error) setError(s.error.message); else setSubjects(s.data)
    if (a.error) setError(a.error.message); else setAssignments(a.data)
  }, [school, user])

  useEffect(() => {
    loadAll()
  }, [loadAll])

  useEffect(() => {
    setChecked(assignments.filter((a) => a.class_id === classId).map((a) => a.subject_id))
  }, [classId, assignments])

  if (loading) return <p>Loading...</p>
  if (!user) return <Navigate to="/login" replace />
  if (!school) return <Navigate to="/dashboard" replace />

  function toggle(subjectId) {
    setChecked(
      checked.includes(subjectId)
        ? checked.filter((id) => id !== subjectId)
        : [...checked, subjectId]
    )
  }

  async function save() {
    setMessage('')
    setError('')
    if (!classId) {
      setError('Please choose a class first.')
      return
    }

    const existing = assignments.filter((a) => a.class_id === classId)
    const existingIds = existing.map((a) => a.subject_id)

    const toAdd = checked.filter((id) => !existingIds.includes(id))
    const toRemove = existing.filter((a) => !checked.includes(a.subject_id))

    if (toAdd.length === 0 && toRemove.length === 0) {
      setMessage('Nothing to change.')
      return
    }

    if (toRemove.length > 0 &&
        !window.confirm('You un-ticked ' + toRemove.length + ' subject(s). Remove them from your list? Marks already entered are not deleted.')) {
      return
    }

    setBusy(true)

    if (toAdd.length > 0) {
      const { error: addError } = await supabase.from('teacher_assignments').insert(
        toAdd.map((subjectId) => ({
          school_id: school.id,
          user_id: user.id,
          class_id: classId,
          subject_id: subjectId,
        }))
      )
      if (addError) {
        setBusy(false)
        setError(addError.message)
        return
      }
    }

    if (toRemove.length > 0) {
      const { error: removeError } = await supabase
        .from('teacher_assignments').delete()
        .in('id', toRemove.map((a) => a.id))
      if (removeError) {
        setBusy(false)
        setError(removeError.message)
        return
      }
    }

    setBusy(false)
    setMessage('Saved.')
    loadAll()
  }

  async function removeOne(assignment) {
    if (!window.confirm('Remove this subject from your list?')) return
    setMessage('')
    setError('')
    const { error: removeError } = await supabase
      .from('teacher_assignments').delete().eq('id', assignment.id)
    if (removeError) {
      setError(removeError.message)
      return
    }
    loadAll()
  }

  const className = (id) => classes.find((c) => c.id === id)?.name || 'Other class'
  const subjectName = (id) => subjects.find((s) => s.id === id)?.name || 'Subject'
  const groups = classes
    .map((c) => ({ cls: c, items: assignments.filter((a) => a.class_id === c.id) }))
    .filter((g) => g.items.length > 0)

  return (
    <div>
      <p><Link to="/dashboard">← Back to dashboard</Link></p>

      <div className="card">
        <h2>My Classes and Subjects</h2>
        <p className="muted">
          Choose a class, tick every subject you teach in that class, then press Save.
          Repeat for each class you teach.
        </p>

        {classes.length === 0 || subjects.length === 0 ? (
          <p className="error">
            The headmaster has not finished adding classes and subjects yet.
            Please ask the headmaster to complete School Setup.
          </p>
        ) : (
          <>
            <label className="form-label">Class
              <select value={classId} onChange={(e) => setClassId(e.target.value)} className="select-full">
                <option value="">-- Choose a class --</option>
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </label>

            {classId && (
              <>
                <p className="muted" style={{ marginBottom: 6 }}>
                  Subjects I teach in <strong>{className(classId)}</strong>:
                </p>
                <div className="check-grid">
                  {subjects.map((s) => (
                    <label key={s.id} className={checked.includes(s.id) ? 'check-item on' : 'check-item'}>
                      <input
                        type="checkbox"
                        checked={checked.includes(s.id)}
                        onChange={() => toggle(s.id)}
                      />
                      {s.name}
                    </label>
                  ))}
                </div>

                <button className="btn btn-primary" disabled={busy} onClick={save}>
                  {busy ? 'Saving...' : 'Save for ' + className(classId)}
                </button>
              </>
            )}
          </>
        )}

        {message && <p className="success" style={{ marginTop: 12 }}>{message}</p>}
        {error && <p className="error" style={{ marginTop: 12 }}>{error}</p>}
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <h3>What I teach now</h3>
        {groups.length === 0 && <p className="muted">You have not chosen any subjects yet.</p>}
        {groups.map((g) => (
          <div key={g.cls.id} className="assign-group">
            <strong>{g.cls.name}</strong>
            <div className="chip-row">
              {g.items.map((a) => (
                <span key={a.id} className="chip">
                  {subjectName(a.subject_id)}
                  <button className="chip-x" onClick={() => removeOne(a)} aria-label="Remove">×</button>
                </span>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}