import { useEffect, useState, useCallback } from 'react'
import { Navigate, Link } from 'react-router-dom'
import { supabase } from '../lib/supabase.js'
import { useAuth } from '../context/AuthContext.jsx'

export default function SchoolSetup() {
  const { user, school, isOwner, loading } = useAuth()

  const [tab, setTab] = useState('classes')
  const [classes, setClasses] = useState([])
  const [subjects, setSubjects] = useState([])
  const [newClass, setNewClass] = useState('')
  const [newClassLevel, setNewClassLevel] = useState('primary')
  const [newSubject, setNewSubject] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  // Load classes and subjects from the database
  const loadAll = useCallback(async () => {
    if (!school) return

    const classResult = await supabase
      .from('classes')
      .select('*')
      .eq('school_id', school.id)
      .order('sort_order')
      .order('name')

    const subjectResult = await supabase
      .from('subjects')
      .select('*')
      .eq('school_id', school.id)
      .order('name')

    if (classResult.error) setError(classResult.error.message)
    else setClasses(classResult.data)

    if (subjectResult.error) setError(subjectResult.error.message)
    else setSubjects(subjectResult.data)
  }, [school])

  useEffect(() => {
    loadAll()
  }, [loadAll])

  // Make the school's level decide which class levels can be added
  useEffect(() => {
    if (school?.level === 'jhs') setNewClassLevel('jhs')
    if (school?.level === 'primary') setNewClassLevel('primary')
  }, [school])

  if (loading) return <p>Loading...</p>
  if (!user) return <Navigate to="/login" replace />
  if (!isOwner) return <Navigate to="/dashboard" replace />

  function friendlyError(err) {
    if (err.code === '23505') return 'That name already exists.'
    return err.message
  }

  function clearMessages() {
    setMessage('')
    setError('')
  }

  async function addClass(event) {
    event.preventDefault()
    clearMessages()
    const name = newClass.trim()
    if (!name) return

    setBusy(true)
    const sameLevelCount = classes.filter((c) => c.level === newClassLevel).length
    const { error: insertError } = await supabase.from('classes').insert({
      school_id: school.id,
      name,
      level: newClassLevel,
      sort_order: (newClassLevel === 'jhs' ? 100 : 0) + sameLevelCount + 1,
    })
    setBusy(false)

    if (insertError) {
      setError(friendlyError(insertError))
      return
    }
    setNewClass('')
    setMessage('Class added.')
    loadAll()
  }

  async function addSubject(event) {
    event.preventDefault()
    clearMessages()
    const name = newSubject.trim()
    if (!name) return

    setBusy(true)
    const { error: insertError } = await supabase.from('subjects').insert({
      school_id: school.id,
      name,
    })
    setBusy(false)

    if (insertError) {
      setError(friendlyError(insertError))
      return
    }
    setNewSubject('')
    setMessage('Subject added.')
    loadAll()
  }

  async function toggleActive(table, row) {
    clearMessages()
    const { error: updateError } = await supabase
      .from(table)
      .update({ is_active: !row.is_active })
      .eq('id', row.id)

    if (updateError) {
      setError(updateError.message)
      return
    }
    loadAll()
  }

  async function addSuggested(functionName, doneMessage) {
    clearMessages()
    setBusy(true)
    const { error: rpcError } = await supabase.rpc(functionName, { p_school_id: school.id })
    setBusy(false)

    if (rpcError) {
      setError(rpcError.message)
      return
    }
    setMessage(doneMessage)
    loadAll()
  }

  function renderList(rows, table, emptyText) {
    if (rows.length === 0) return <p className="muted">{emptyText}</p>
    return (
      <ul className="item-list">
        {rows.map((row) => (
          <li key={row.id} className={row.is_active ? 'item' : 'item item-off'}>
            <span>
              {row.name}
              {table === 'classes' && (
                <small className="muted"> · {row.level === 'jhs' ? 'JHS' : 'Primary'}</small>
              )}
              {!row.is_active && <small className="muted"> · inactive</small>}
            </span>
            <button className="btn-small" onClick={() => toggleActive(table, row)}>
              {row.is_active ? 'Deactivate' : 'Activate'}
            </button>
          </li>
        ))}
      </ul>
    )
  }

  return (
    <div>
      <p><Link to="/dashboard">← Back to dashboard</Link></p>

      <div className="card">
        <h2>School Setup</h2>
        <p className="muted">{school.name}</p>

        <div className="tabs">
          <button className={tab === 'classes' ? 'tab active' : 'tab'} onClick={() => setTab('classes')}>
            Classes
          </button>
          <button className={tab === 'subjects' ? 'tab active' : 'tab'} onClick={() => setTab('subjects')}>
            Subjects
          </button>
        </div>

        {message && <p className="success">{message}</p>}
        {error && <p className="error">{error}</p>}

        {tab === 'classes' && (
          <div>
            <button
              className="btn btn-light"
              disabled={busy}
              onClick={() => addSuggested('seed_default_classes', 'Suggested classes added.')}
            >
              Add suggested classes (Primary 1–6 / JHS 1–3)
            </button>

            <form onSubmit={addClass} className="inline-form">
              <input
                value={newClass}
                onChange={(e) => setNewClass(e.target.value)}
                placeholder="New class name, e.g. Primary 4"
              />
              {school.level === 'both' && (
                <select value={newClassLevel} onChange={(e) => setNewClassLevel(e.target.value)}>
                  <option value="primary">Primary</option>
                  <option value="jhs">JHS</option>
                </select>
              )}
              <button type="submit" className="btn btn-primary" disabled={busy}>Add class</button>
            </form>

            {renderList(classes, 'classes', 'No classes yet. Click "Add suggested classes" or type one above.')}
          </div>
        )}

        {tab === 'subjects' && (
          <div>
            <button
              className="btn btn-light"
              disabled={busy}
              onClick={() => addSuggested('seed_default_subjects', 'Suggested subjects added.')}
            >
              Add suggested subjects
            </button>
            <p className="muted">
              This list is only a starting point. Please check it against your
              school's approved curriculum, then add or deactivate subjects as needed.
            </p>

            <form onSubmit={addSubject} className="inline-form">
              <input
                value={newSubject}
                onChange={(e) => setNewSubject(e.target.value)}
                placeholder="New subject name"
              />
              <button type="submit" className="btn btn-primary" disabled={busy}>Add subject</button>
            </form>

            {renderList(subjects, 'subjects', 'No subjects yet. Click "Add suggested subjects" or type one above.')}
          </div>
        )}
      </div>
    </div>
  )
}