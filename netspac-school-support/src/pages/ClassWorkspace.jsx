import { useEffect, useState, useCallback } from 'react'
import { Navigate, Link } from 'react-router-dom'
import { supabase } from '../lib/supabase.js'
import { useAuth } from '../context/AuthContext.jsx'

const BLANK = { days: '', conduct: '', attitude: '', interest: '', remark: '' }

export default function ClassWorkspace() {
  const { user, school, isOwner, loading } = useAuth()

  const [classes, setClasses] = useState([])
  const [myClassIds, setMyClassIds] = useState([])
  const [classId, setClassId] = useState('')
  const [term, setTerm] = useState(null)
  const [learners, setLearners] = useState([])
  const [grid, setGrid] = useState({})
  const [progress, setProgress] = useState([])
  const [classTeacherName, setClassTeacherName] = useState('')
  const [search, setSearch] = useState('')

  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const loadBase = useCallback(async () => {
    if (!school || !user) return

    const c = await supabase
      .from('classes').select('*')
      .eq('school_id', school.id).eq('is_active', true)
      .order('sort_order').order('name')
    if (!c.error) setClasses(c.data)

    const mine = await supabase
      .from('class_teacher_assignments').select('class_id')
      .eq('school_id', school.id).eq('user_id', user.id).eq('status', 'active')
    if (!mine.error) setMyClassIds(mine.data.map((r) => r.class_id))

    const t = await supabase
      .from('terms').select('*, academic_years(name)')
      .eq('school_id', school.id).eq('is_current', true)
      .maybeSingle()
    if (!t.error) setTerm(t.data)
  }, [school, user])

  const loadClass = useCallback(async () => {
    if (!school || !classId || !term) {
      setLearners([])
      setProgress([])
      return
    }

    const l = await supabase
      .from('learners').select('*')
      .eq('class_id', classId).eq('status', 'active')
      .order('full_name')
    const learnerRows = l.error ? [] : l.data

    const att = await supabase
      .from('attendance_records').select('*')
      .eq('class_id', classId).eq('term_id', term.id)
    const rem = await supabase
      .from('learner_remarks').select('*')
      .eq('class_id', classId).eq('term_id', term.id)

    const g = {}
    learnerRows.forEach((lr) => {
      const a = (att.data || []).find((x) => x.learner_id === lr.id)
      const r = (rem.data || []).find((x) => x.learner_id === lr.id)
      g[lr.id] = {
        days: a && a.days_present !== null ? String(a.days_present) : '',
        conduct: r?.conduct || '',
        attitude: r?.attitude || '',
        interest: r?.interest || '',
        remark: r?.class_teacher_remark || '',
      }
    })
    setLearners(learnerRows)
    setGrid(g)

    // Subject progress: subjects teachers have chosen for this class
    const ta = await supabase
      .from('teacher_assignments')
      .select('subject_id, user_id, subjects(name)')
      .eq('school_id', school.id).eq('class_id', classId)
    const regs = await supabase
      .from('mark_registers').select('subject_id, status')
      .eq('class_id', classId).eq('term_id', term.id)

    const teacherIds = [...new Set((ta.data || []).map((x) => x.user_id))]
    let names = {}
    if (teacherIds.length > 0) {
      const p = await supabase.from('profiles').select('id, full_name').in('id', teacherIds)
      ;(p.data || []).forEach((x) => { names[x.id] = x.full_name })
    }

    const bySubject = {}
    ;(ta.data || []).forEach((x) => {
      if (!bySubject[x.subject_id]) {
        bySubject[x.subject_id] = { subject: x.subjects?.name || 'Subject', teachers: [] }
      }
      bySubject[x.subject_id].teachers.push(names[x.user_id] || 'Teacher')
    })
    const rows = Object.entries(bySubject).map(([subjectId, info]) => {
      const reg = (regs.data || []).find((r) => r.subject_id === subjectId)
      return { ...info, status: reg ? reg.status : 'none' }
    })
    rows.sort((a, b) => a.subject.localeCompare(b.subject))
    setProgress(rows)

    const ct = await supabase
      .from('class_teacher_assignments')
      .select('profiles(full_name)')
      .eq('class_id', classId).eq('status', 'active')
      .maybeSingle()
    setClassTeacherName(ct.data?.profiles?.full_name || '')
  }, [school, classId, term])

  useEffect(() => { loadBase() }, [loadBase])

  // A class teacher opens straight into their own class
  useEffect(() => {
    if (!classId && myClassIds.length > 0) setClassId(myClassIds[0])
  }, [myClassIds, classId])

  useEffect(() => { loadClass() }, [loadClass])

  if (loading) return <p>Loading...</p>
  if (!user) return <Navigate to="/login" replace />
  if (!school) return <Navigate to="/dashboard" replace />

  const canEdit = myClassIds.includes(classId) && term && term.status === 'open'
  const className = classes.find((c) => c.id === classId)?.name || ''
  const totalDays = term?.total_school_days

  function setField(learnerId, field, value) {
    setGrid((g) => ({ ...g, [learnerId]: { ...(g[learnerId] || BLANK), [field]: value } }))
  }

  function daysState(text) {
    if (String(text).trim() === '') return 'missing'
    const n = Number(text)
    if (isNaN(n) || n < 0 || !Number.isInteger(n)) return 'bad'
    if (totalDays && n > totalDays) return 'bad'
    return 'ok'
  }

  async function save() {
    setMessage('')
    setError('')

    const bad = learners.filter((l) => daysState((grid[l.id] || BLANK).days) === 'bad')
    if (bad.length > 0) {
      setError('Please fix the red attendance boxes: ' + bad.map((l) => l.full_name).join(', ') + '.')
      return
    }
    const anyDays = learners.some((l) => String((grid[l.id] || BLANK).days).trim() !== '')
    if (anyDays && !totalDays) {
      setError('Total school days is not set for this term. Ask the headmaster to set it in the Academic Calendar.')
      return
    }

    const rows = learners.map((l) => {
      const r = grid[l.id] || BLANK
      return {
        learner_id: l.id,
        days_present: String(r.days).trim() === '' ? null : Number(r.days),
        conduct: r.conduct,
        attitude: r.attitude,
        interest: r.interest,
        remark: r.remark,
      }
    })

    setBusy(true)
    const { error: rpcError } = await supabase.rpc('save_class_records', {
      p_class_id: classId,
      p_rows: rows,
    })
    setBusy(false)

    if (rpcError) {
      setError(rpcError.message)
      return
    }
    setMessage('Attendance and remarks saved.')
    loadClass()
  }

  // ----- readiness -----
  const submittedCount = progress.filter((p) => p.status === 'submitted').length
  const marksDone = progress.length > 0 && submittedCount === progress.length
  const attendanceDone = learners.length > 0 &&
    learners.every((l) => String((grid[l.id] || BLANK).days).trim() !== '')
  const remarksDone = learners.length > 0 &&
    learners.every((l) => String((grid[l.id] || BLANK).remark).trim() !== '')
  const ready = marksDone && attendanceDone && remarksDone

  const q = search.trim().toLowerCase()
  const shown = learners.filter((l) => !q || l.full_name.toLowerCase().includes(q))

  const tick = (ok) => (ok ? <span className="tag tag-ok">Done</span> : <span className="tag tag-warn">Pending</span>)

  return (
    <div>
      <p><Link to="/dashboard">← Back to dashboard</Link></p>

      <div className="card">
        <h2>Class Teacher Workspace</h2>
        <p className="muted">
          {school.name}
          {term ? ' · ' + term.academic_years?.name + ' · ' + term.name : ''}
        </p>

        {!term && <p className="error">The headmaster has not set a current term yet.</p>}
        {term && term.status === 'closed' && <p className="error">This term is closed. Records are read-only.</p>}

        {classes.length > 0 && (
          <label className="form-label">Class
            <select
              className="select-full"
              value={classId}
              onChange={(e) => { setClassId(e.target.value); setMessage(''); setError('') }}
            >
              <option value="">-- Choose a class --</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}{myClassIds.includes(c.id) ? ' (my class)' : ''}
                </option>
              ))}
            </select>
          </label>
        )}

        {myClassIds.length === 0 && (
          <p className="muted">
            You are not a class teacher yet, so you can only view classes.{' '}
            <Link to="/class-teacher">Register as class teacher</Link>
          </p>
        )}

        {message && <p className="success">{message}</p>}
        {error && <p className="error">{error}</p>}
      </div>

      {classId && term && (
        <>
          <div className="card" style={{ marginTop: 16 }}>
            <h3>{className}</h3>
            <p className="muted">
              Class teacher: <strong>{classTeacherName || 'none yet'}</strong> ·{' '}
              Learners: <strong>{learners.length}</strong> ·{' '}
              Total school days: <strong>{totalDays || 'not set'}</strong>
            </p>

            <h3>Subject submission progress</h3>
            {progress.length === 0 ? (
              <p className="muted">
                No teacher has chosen a subject for this class yet. Teachers do this in
                My Classes and Subjects.
              </p>
            ) : (
              <ul className="item-list">
                {progress.map((p) => (
                  <li key={p.subject} className="item">
                    <span>
                      <strong>{p.subject}</strong>
                      <br />
                      <small className="muted">{p.teachers.join(', ')}</small>
                    </span>
                    {p.status === 'submitted' && <span className="tag tag-ok">Submitted</span>}
                    {p.status === 'draft' && <span className="tag tag-warn">Draft</span>}
                    {p.status === 'none' && <span className="tag tag-bad">Not started</span>}
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="card" style={{ marginTop: 16 }}>
            <h3>Report preparation status</h3>
            <ul className="item-list">
              <li className="item"><span>All subject marks submitted ({submittedCount} of {progress.length})</span>{tick(marksDone)}</li>
              <li className="item"><span>Attendance entered for every learner</span>{tick(attendanceDone)}</li>
              <li className="item"><span>Class teacher remark for every learner</span>{tick(remarksDone)}</li>
            </ul>
            <p className={ready ? 'success' : 'muted'} style={{ marginTop: 12 }}>
              {ready
                ? 'Everything is complete. This class is ready for report cards (Phase 10).'
                : 'Report cards and class positions are finalised only when all three are done.'}
            </p>
          </div>

          <div className="card" style={{ marginTop: 16 }}>
            <h3>Attendance and remarks</h3>
            {!canEdit && (
              <p className="muted">
                You can view this class. Only its class teacher can enter attendance and remarks
                {term.status === 'closed' ? ', and this term is closed.' : '.'}
              </p>
            )}
            <p className="muted">
              A blank attendance box means “not entered yet”, not zero.
            </p>

            <div className="toolbar" style={{ marginTop: 0 }}>
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search learner" />
            </div>

            {learners.length === 0 ? (
              <p className="muted">No active learners in this class yet.</p>
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th className="sticky-col">Learner</th>
                      <th>Days present<small>out of {totalDays || '?'}</small></th>
                      <th>Conduct</th>
                      <th>Attitude</th>
                      <th>Interest and talents</th>
                      <th>Class teacher’s remark</th>
                    </tr>
                  </thead>
                  <tbody>
                    {shown.map((l) => {
                      const r = grid[l.id] || BLANK
                      return (
                        <tr key={l.id}>
                          <td className="sticky-col">{l.full_name}</td>
                          <td>
                            <input
                              className={daysState(r.days) === 'bad' ? 'mark-input cell-bad' : 'mark-input'}
                              inputMode="numeric"
                              value={r.days}
                              disabled={!canEdit}
                              onChange={(e) => setField(l.id, 'days', e.target.value)}
                            />
                          </td>
                          <td>
                            <input className="text-input" maxLength={100} value={r.conduct} disabled={!canEdit}
                              onChange={(e) => setField(l.id, 'conduct', e.target.value)} />
                          </td>
                          <td>
                            <input className="text-input" maxLength={100} value={r.attitude} disabled={!canEdit}
                              onChange={(e) => setField(l.id, 'attitude', e.target.value)} />
                          </td>
                          <td>
                            <input className="text-input" maxLength={100} value={r.interest} disabled={!canEdit}
                              onChange={(e) => setField(l.id, 'interest', e.target.value)} />
                          </td>
                          <td>
                            <input className="text-input wide" maxLength={300} value={r.remark} disabled={!canEdit}
                              onChange={(e) => setField(l.id, 'remark', e.target.value)} />
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {canEdit && learners.length > 0 && (
              <div className="term-buttons">
                <button className="btn btn-primary" disabled={busy} onClick={save}>
                  {busy ? 'Saving...' : 'Save attendance and remarks'}
                </button>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  )
}