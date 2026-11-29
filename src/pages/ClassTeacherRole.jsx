import { useEffect, useState, useCallback } from 'react'
import { Navigate, Link } from 'react-router-dom'
import { supabase } from '../lib/supabase.js'
import { useAuth } from '../context/AuthContext.jsx'

export default function ClassTeacherRole() {
  const { user, school, loading } = useAuth()

  const [classes, setClasses] = useState([])
  const [active, setActive] = useState([])
  const [answer, setAnswer] = useState('') // '', 'yes' or 'no'
  const [classId, setClassId] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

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

    if (c.error) setError(c.error.message); else setClasses(c.data)
    if (a.error) setError(a.error.message); else setActive(a.data)
  }, [school])

  useEffect(() => {
    loadAll()
  }, [loadAll])

  if (loading) return <p>Loading...</p>
  if (!user) return <Navigate to="/login" replace />
  if (!school) return <Navigate to="/dashboard" replace />

  const teacherOf = (id) => active.find((a) => a.class_id === id)
  const myRoles = active.filter((a) => a.user_id === user.id)
  const className = (id) => classes.find((c) => c.id === id)?.name || 'Class'

  const chosen = classId ? teacherOf(classId) : null
  const takenByOther = chosen && chosen.user_id !== user.id
  const takenByMe = chosen && chosen.user_id === user.id

  async function claim() {
    setMessage('')
    setError('')
    if (!classId) {
      setError('Please choose a class.')
      return
    }
    if (!window.confirm('Register as class teacher of ' + className(classId) + '?')) return

    setBusy(true)
    const { error: rpcError } = await supabase.rpc('claim_class_teacher', { p_class_id: classId })
    setBusy(false)

    if (rpcError) {
      setError(rpcError.message)
      loadAll()
      return
    }
    setMessage('You are now the class teacher of ' + className(classId) + '.')
    setClassId('')
    loadAll()
  }

  return (
    <div>
      <p><Link to="/dashboard">← Back to dashboard</Link></p>

      <div className="card">
        <h2>Class Teacher Role</h2>

        {myRoles.length > 0 && (
          <div className="success" style={{ marginBottom: 12 }}>
            You are class teacher of: {myRoles.map((r) => className(r.class_id)).join(', ')}
          </div>
        )}

        <h3>Are you a class teacher?</h3>
        <div className="term-buttons">
          <button
            className={answer === 'yes' ? 'btn btn-primary' : 'btn btn-light'}
            onClick={() => setAnswer('yes')}
          >
            Yes
          </button>
          <button
            className={answer === 'no' ? 'btn btn-primary' : 'btn btn-light'}
            onClick={() => setAnswer('no')}
          >
            No
          </button>
        </div>

        {answer === 'no' && (
          <p className="muted" style={{ marginTop: 12 }}>
            No problem. You continue as a subject teacher.{' '}
            <Link to="/dashboard">Return to the dashboard</Link>
          </p>
        )}

        {answer === 'yes' && (
          <div style={{ marginTop: 12 }}>
            {classes.length === 0 ? (
              <p className="error">The headmaster has not added classes yet.</p>
            ) : (
              <>
                <label className="form-label">Which class are you responsible for?
                  <select
                    className="select-full"
                    value={classId}
                    onChange={(e) => { setClassId(e.target.value); setMessage(''); setError('') }}
                  >
                    <option value="">-- Choose a class --</option>
                    {classes.map((c) => {
                      const t = teacherOf(c.id)
                      return (
                        <option key={c.id} value={c.id}>
                          {c.name}{t ? ' (class teacher: ' + (t.profiles?.full_name || 'assigned') + ')' : ''}
                        </option>
                      )
                    })}
                  </select>
                </label>

                {takenByOther && (
                  <div className="error">
                    <strong>{className(classId)} already has a class teacher.</strong><br />
                    Current class teacher: {chosen.profiles?.full_name}.<br />
                    Please consult the current class teacher or the headmaster.
                  </div>
                )}

                {takenByMe && <p className="success">You are already the class teacher of this class.</p>}

                {classId && !chosen && (
                  <button className="btn btn-primary" disabled={busy} onClick={claim}>
                    {busy ? 'Saving...' : 'Register as class teacher of ' + className(classId)}
                  </button>
                )}
              </>
            )}
          </div>
        )}

        {message && <p className="success" style={{ marginTop: 12 }}>{message}</p>}
        {error && <p className="error" style={{ marginTop: 12 }}>{error}</p>}

        <p className="muted" style={{ marginTop: 16 }}>
          Only the headmaster can change or remove a class teacher once a class has one.
        </p>
      </div>
    </div>
  )
}