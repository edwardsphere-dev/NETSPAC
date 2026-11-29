import { useEffect, useState, useCallback } from 'react'
import { Navigate, Link } from 'react-router-dom'
import { supabase } from '../lib/supabase.js'
import { useAuth } from '../context/AuthContext.jsx'

const EMPTY_FORM = { full_name: '', admission_number: '', gender: '' }

export default function Learners() {
  const { user, school, isOwner, loading } = useAuth()

  const [classes, setClasses] = useState([])
  const [myClassIds, setMyClassIds] = useState([])
  const [classId, setClassId] = useState('')
  const [learners, setLearners] = useState([])
  const [search, setSearch] = useState('')
  const [showInactive, setShowInactive] = useState(false)
  const [form, setForm] = useState(EMPTY_FORM)
  const [editing, setEditing] = useState(null)
  const [editForm, setEditForm] = useState({ ...EMPTY_FORM, class_id: '' })
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const loadClasses = useCallback(async () => {
    if (!school || !user) return

    const c = await supabase
      .from('classes').select('*')
      .eq('school_id', school.id).eq('is_active', true)
      .order('sort_order').order('name')

    const mine = await supabase
      .from('class_teacher_assignments').select('class_id')
      .eq('school_id', school.id).eq('user_id', user.id).eq('status', 'active')

    if (c.error) setError(c.error.message); else setClasses(c.data)
    if (!mine.error) setMyClassIds(mine.data.map((r) => r.class_id))
  }, [school, user])

  const loadLearners = useCallback(async () => {
    if (!school || !classId) {
      setLearners([])
      return
    }
    const { data, error: loadError } = await supabase
      .from('learners').select('*')
      .eq('school_id', school.id).eq('class_id', classId)
      .order('full_name')

    if (loadError) setError(loadError.message)
    else setLearners(data)
  }, [school, classId])

  useEffect(() => { loadClasses() }, [loadClasses])

  // A class teacher opens straight into their own class
  useEffect(() => {
    if (myClassIds.length > 0) setClassId(myClassIds[0])
  }, [myClassIds])

  useEffect(() => { loadLearners() }, [loadLearners])

  if (loading) return <p>Loading...</p>
  if (!user) return <Navigate to="/login" replace />
  if (!school) return <Navigate to="/dashboard" replace />

  const canManage = isOwner || myClassIds.includes(classId)
  const canAdd = myClassIds.includes(classId)
  const className = (id) => classes.find((c) => c.id === id)?.name || 'Class'

  const activeLearners = learners.filter((l) => l.status === 'active')
  const visible = learners
    .filter((l) => showInactive || l.status === 'active')
    .filter((l) => {
      const q = search.trim().toLowerCase()
      if (!q) return true
      return (
        l.full_name.toLowerCase().includes(q) ||
        (l.admission_number || '').toLowerCase().includes(q)
      )
    })

  function clearMessages() {
    setMessage('')
    setError('')
  }

  function friendlyError(err) {
    if (err.code === '23505') return 'That admission number is already used by another learner.'
    return err.message
  }

  async function addLearner(event) {
    event.preventDefault()
    clearMessages()

    const name = form.full_name.trim()
    if (!name) {
      setError('Please type the learner’s full name.')
      return
    }

    const sameName = learners.some((l) => l.full_name.toLowerCase() === name.toLowerCase())
    if (sameName && !window.confirm('A learner called "' + name + '" is already in this class. Add another one?')) {
      return
    }

    setBusy(true)
    const { error: insertError } = await supabase.from('learners').insert({
      school_id: school.id,
      class_id: classId,
      full_name: name,
      admission_number: form.admission_number.trim() || null,
      gender: form.gender || null,
    })
    setBusy(false)

    if (insertError) {
      setError(friendlyError(insertError))
      return
    }
    setForm(EMPTY_FORM)
    setMessage(name + ' added to ' + className(classId) + '.')
    loadLearners()
  }

  async function addSamples() {
    clearMessages()
    if (!window.confirm('Add 5 SAMPLE learners to ' + className(classId) + '? Use this for testing only.')) return

    const start = learners.filter((l) => l.full_name.startsWith('Sample Learner')).length
    const rows = [1, 2, 3, 4, 5].map((n) => ({
      school_id: school.id,
      class_id: classId,
      full_name: 'Sample Learner ' + (start + n),
      gender: n % 2 === 0 ? 'male' : 'female',
    }))

    setBusy(true)
    const { error: insertError } = await supabase.from('learners').insert(rows)
    setBusy(false)

    if (insertError) {
      setError(friendlyError(insertError))
      return
    }
    setMessage('5 sample learners added.')
    loadLearners()
  }

  function startEdit(learner) {
    clearMessages()
    setEditing(learner)
    setEditForm({
      full_name: learner.full_name,
      admission_number: learner.admission_number || '',
      gender: learner.gender || '',
      class_id: learner.class_id,
    })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  async function saveEdit(event) {
    event.preventDefault()
    clearMessages()

    const name = editForm.full_name.trim()
    if (!name) {
      setError('The learner’s name cannot be empty.')
      return
    }

    const moving = editForm.class_id !== editing.class_id
    if (moving && !window.confirm(
      'Move ' + name + ' from ' + className(editing.class_id) + ' to ' + className(editForm.class_id) + '?'
    )) return

    const changes = {
      full_name: name,
      admission_number: editForm.admission_number.trim() || null,
      gender: editForm.gender || null,
    }
    if (moving) changes.class_id = editForm.class_id

    setBusy(true)
    const { error: updateError } = await supabase.from('learners').update(changes).eq('id', editing.id)
    setBusy(false)

    if (updateError) {
      setError(friendlyError(updateError))
      return
    }
    setMessage(moving ? name + ' moved to ' + className(editForm.class_id) + '.' : 'Changes saved.')
    setEditing(null)
    loadLearners()
  }

  async function toggleStatus(learner) {
    clearMessages()
    const deactivating = learner.status === 'active'
    if (deactivating && !window.confirm(
      'Deactivate ' + learner.full_name + '? Their marks and records are kept, but they leave the active class list.'
    )) return

    const { error: updateError } = await supabase
      .from('learners')
      .update({ status: deactivating ? 'inactive' : 'active' })
      .eq('id', learner.id)

    if (updateError) {
      setError(updateError.message)
      return
    }
    loadLearners()
  }

  return (
    <div>
      <p><Link to="/dashboard">← Back to dashboard</Link></p>

      <div className="card">
        <h2>Learner Register</h2>
        <p className="muted">
          {school.name}. Use sample names only until the system is fully tested.
        </p>

        {classes.length === 0 ? (
          <p className="error">The headmaster has not added classes yet.</p>
        ) : (
          <label className="form-label">Class
            <select
              className="select-full"
              value={classId}
              onChange={(e) => { setClassId(e.target.value); setEditing(null); clearMessages() }}
            >
              <option value="">-- Choose a class --</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </label>
        )}

        {message && <p className="success">{message}</p>}
        {error && <p className="error">{error}</p>}
      </div>

      {classId && editing && (
        <div className="card" style={{ marginTop: 16 }}>
          <h3>Edit learner</h3>
          <form onSubmit={saveEdit} className="form" style={{ marginTop: 0 }}>
            <label>Full name
              <input
                value={editForm.full_name}
                onChange={(e) => setEditForm({ ...editForm, full_name: e.target.value })}
                required
              />
            </label>
            <label>Admission number (optional)
              <input
                value={editForm.admission_number}
                onChange={(e) => setEditForm({ ...editForm, admission_number: e.target.value })}
              />
            </label>
            <label>Gender (optional)
              <select
                value={editForm.gender}
                onChange={(e) => setEditForm({ ...editForm, gender: e.target.value })}
              >
                <option value="">Not stated</option>
                <option value="female">Female</option>
                <option value="male">Male</option>
              </select>
            </label>
            {isOwner && (
              <label>Class (change it to move the learner)
                <select
                  value={editForm.class_id}
                  onChange={(e) => setEditForm({ ...editForm, class_id: e.target.value })}
                >
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </label>
            )}
            <div className="term-buttons">
              <button type="submit" className="btn btn-primary" disabled={busy}>Save changes</button>
              <button type="button" className="btn btn-light" onClick={() => setEditing(null)}>Cancel</button>
            </div>
          </form>
        </div>
      )}

      {classId && (
        <div className="card" style={{ marginTop: 16 }}>
          <h3>
            {className(classId)} <span className="badge">{activeLearners.length} on roll</span>
          </h3>

          {!canManage && (
            <p className="muted">
              You can view this class. Only the headmaster or this class’s class teacher can change learners.
            </p>
          )}

          {canAdd && (
            <>
              <form onSubmit={addLearner} className="inline-form">
                <input
                  value={form.full_name}
                  onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                  placeholder="Learner’s full name"
                />
                <input
                  value={form.admission_number}
                  onChange={(e) => setForm({ ...form, admission_number: e.target.value })}
                  placeholder="Admission no. (optional)"
                />
                <select value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value })}>
                  <option value="">Gender (optional)</option>
                  <option value="female">Female</option>
                  <option value="male">Male</option>
                </select>
                <button type="submit" className="btn btn-primary" disabled={busy}>Add learner</button>
              </form>

              <button className="btn btn-light" disabled={busy} onClick={addSamples}>
                Add 5 sample learners (for testing)
              </button>
            </>
          )}

          {isOwner && !canAdd && (
            <p className="muted">
              Learners are added by each class’s own class teacher. As headmaster you
              can edit, move or deactivate learners here.
            </p>
          )}

          <div className="toolbar">
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by name or admission number"
            />
            <label className="check-inline">
              <input
                type="checkbox"
                checked={showInactive}
                onChange={(e) => setShowInactive(e.target.checked)}
              />
              Show inactive
            </label>
          </div>

          {visible.length === 0 ? (
            <p className="muted">
              {learners.length === 0 ? 'No learners in this class yet.' : 'No learners match your search.'}
            </p>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Name</th>
                    <th>Admission no.</th>
                    <th>Gender</th>
                    <th>Status</th>
                    {canManage && <th>Actions</th>}
                  </tr>
                </thead>
                <tbody>
                  {visible.map((l, index) => (
                    <tr key={l.id} className={l.status === 'active' ? '' : 'row-off'}>
                      <td>{index + 1}</td>
                      <td>{l.full_name}</td>
                      <td>{l.admission_number || '-'}</td>
                      <td>{l.gender ? (l.gender === 'female' ? 'Female' : 'Male') : '-'}</td>
                      <td>{l.status === 'active' ? 'Active' : 'Inactive'}</td>
                      {canManage && (
                        <td>
                          <button className="btn-small" onClick={() => startEdit(l)}>Edit</button>{' '}
                          <button className="btn-small" onClick={() => toggleStatus(l)}>
                            {l.status === 'active' ? 'Deactivate' : 'Activate'}
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  )
}