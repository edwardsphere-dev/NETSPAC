import { useEffect, useState, useCallback } from 'react'
import { Navigate, Link, useSearchParams } from 'react-router-dom'
import { supabase } from '../lib/supabase.js'
import { useAuth } from '../context/AuthContext.jsx'

// ---------- helpers that do the calculations ----------

function cellState(text, max) {
  if (text === undefined || text === null || String(text).trim() === '') return 'missing'
  const n = Number(text)
  if (isNaN(n) || n < 0 || n > max) return 'bad'
  return 'ok'
}

function calcRow(reg, row) {
  const comps = reg.components
  const totalMax = comps.reduce((sum, c) => sum + Number(c.max), 0)

  let bad = false
  let missing = false
  let sbaRaw = 0
  let sbaAllOk = true

  comps.forEach((c) => {
    const st = cellState(row.scores[c.id], Number(c.max))
    if (st === 'bad') { bad = true; sbaAllOk = false }
    else if (st === 'missing') { missing = true; sbaAllOk = false }
    else sbaRaw += Number(row.scores[c.id])
  })

  const examState = cellState(row.exam, Number(reg.exam_max))
  if (examState === 'bad') bad = true
  else if (examState === 'missing') missing = true

  const sba = sbaAllOk ? (sbaRaw / totalMax) * Number(reg.sba_weight) : null
  const exam = examState === 'ok' ? (Number(row.exam) / Number(reg.exam_max)) * Number(reg.exam_weight) : null
  const final = sba !== null && exam !== null ? sba + exam : null

  return {
    sbaRaw: sbaAllOk ? sbaRaw : null,
    sba,
    exam,
    final,
    status: bad ? 'invalid' : missing ? 'incomplete' : 'complete',
  }
}

function fmt(n) {
  if (n === null || n === undefined) return '-'
  return (Math.round(n * 100) / 100).toFixed(2)
}

function gradeFor(final, bands) {
  if (final === null) return '-'
  const hit = bands.find((b) => Number(b.min_score) <= final)
  return hit ? hit.grade : '-'
}

function buildGrid(learners, marks) {
  const g = {}
  learners.forEach((l) => {
    const m = marks.find((x) => x.learner_id === l.id)
    const scores = {}
    if (m) Object.entries(m.scores || {}).forEach(([k, v]) => { scores[k] = String(v) })
    g[l.id] = { scores, exam: m && m.exam_mark !== null ? String(m.exam_mark) : '' }
  })
  return g
}

// ---------- the page ----------

export default function MarksRegister() {
  const { user, school, isOwner, loading } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const registerId = searchParams.get('r')

  const [assignments, setAssignments] = useState([])
  const [list, setList] = useState([])
  const [pickClass, setPickClass] = useState('')
  const [pickSubject, setPickSubject] = useState('')

  const [reg, setReg] = useState(null)
  const [learners, setLearners] = useState([])
  const [grid, setGrid] = useState({})
  const [bands, setBands] = useState([])
  const [canView, setCanView] = useState(false)
  const [search, setSearch] = useState('')

  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const loadLists = useCallback(async () => {
    if (!school || !user) return

    const a = await supabase
      .from('teacher_assignments')
      .select('class_id, subject_id, classes(name, sort_order), subjects(name)')
      .eq('school_id', school.id).eq('user_id', user.id)
    if (!a.error) setAssignments(a.data)

    let query = supabase
      .from('mark_registers')
      .select('id, status, updated_at, classes(name), subjects(name), terms(name, academic_years(name)), profiles(full_name)')
      .eq('school_id', school.id)
      .order('updated_at', { ascending: false })
      .limit(40)
    if (!isOwner) query = query.eq('teacher_id', user.id)
    const r = await query
    if (!r.error) setList(r.data)
  }, [school, user, isOwner])

  const loadRegister = useCallback(async (id) => {
    if (!school || !user) return
    setError('')

    const r = await supabase
      .from('mark_registers')
      .select('*, classes(name), subjects(name), terms(name, status, academic_years(name)), profiles(full_name)')
      .eq('id', id)
      .maybeSingle()

    if (r.error || !r.data) {
      setReg(null)
      setError(r.error ? r.error.message : 'That register was not found.')
      return
    }
    const register = r.data

    const ct = await supabase
      .from('class_teacher_assignments').select('id')
      .eq('class_id', register.class_id).eq('user_id', user.id).eq('status', 'active')
      .limit(1)
    const iAmClassTeacher = !ct.error && (ct.data || []).length > 0
    const allowed = isOwner || register.teacher_id === user.id || iAmClassTeacher

    const l = await supabase
      .from('learners').select('*')
      .eq('class_id', register.class_id).eq('status', 'active')
      .order('full_name')
    const learnerRows = l.error ? [] : l.data

    let marks = []
    if (allowed) {
      const m = await supabase.from('learner_marks').select('*').eq('register_id', register.id)
      if (!m.error) marks = m.data
    }

    const b = await supabase
      .from('grade_bands').select('*')
      .eq('profile_id', register.profile_id)
      .order('min_score', { ascending: false })

    setReg(register)
    setCanView(allowed)
    setLearners(learnerRows)
    setGrid(buildGrid(learnerRows, marks))
    setBands(b.error ? [] : b.data)
  }, [school, user, isOwner])

  useEffect(() => { loadLists() }, [loadLists])

  useEffect(() => {
    if (registerId) loadRegister(registerId)
    else setReg(null)
  }, [registerId, loadRegister])

  if (loading) return <p>Loading...</p>
  if (!user) return <Navigate to="/login" replace />
  if (!school) return <Navigate to="/dashboard" replace />

  function clearMessages() {
    setMessage('')
    setError('')
  }

  // ----- picker -----
  const classOptions = []
  assignments.forEach((a) => {
    if (!classOptions.find((c) => c.id === a.class_id)) {
      classOptions.push({ id: a.class_id, name: a.classes?.name || 'Class', order: a.classes?.sort_order ?? 0 })
    }
  })
  classOptions.sort((x, y) => x.order - y.order)
  const subjectOptions = assignments.filter((a) => a.class_id === pickClass)

  async function openRegister() {
    clearMessages()
    if (!pickClass || !pickSubject) {
      setError('Please choose a class and a subject.')
      return
    }
    setBusy(true)
    const { data, error: rpcError } = await supabase.rpc('open_register', {
      p_class_id: pickClass,
      p_subject_id: pickSubject,
    })
    setBusy(false)
    if (rpcError) {
      setError(rpcError.message)
      return
    }
    setSearchParams({ r: data })
    loadLists()
  }

  function closeRegister() {
    clearMessages()
    setSearch('')
    setSearchParams({})
    loadLists()
  }

  // ----- editing -----
  const editable =
    reg && reg.status === 'draft' && reg.teacher_id === user.id && reg.terms?.status !== 'closed'

  function setScore(learnerId, compId, value) {
    setGrid((g) => ({
      ...g,
      [learnerId]: { ...g[learnerId], scores: { ...g[learnerId].scores, [compId]: value } },
    }))
  }

  function setExam(learnerId, value) {
    setGrid((g) => ({ ...g, [learnerId]: { ...g[learnerId], exam: value } }))
  }

  const blankRow = { scores: {}, exam: '' }
  const results = reg
    ? learners.map((l) => ({ learner: l, calc: calcRow(reg, grid[l.id] || blankRow) }))
    : []
  const completeCount = results.filter((r) => r.calc.status === 'complete').length

  async function save(submit) {
    clearMessages()

    const invalid = results.filter((r) => r.calc.status === 'invalid')
    if (invalid.length > 0) {
      setError('Please fix the red marks first. Check: ' + invalid.map((r) => r.learner.full_name).join(', ') + '.')
      return
    }

    if (submit) {
      if (learners.length === 0) {
        setError('This class has no active learners yet.')
        return
      }
      const incomplete = results.filter((r) => r.calc.status !== 'complete')
      if (incomplete.length > 0) {
        setError('Cannot submit yet. Missing marks for: ' + incomplete.map((r) => r.learner.full_name).join(', ') + '.')
        return
      }
      if (!window.confirm('Submit these marks? After submitting, you cannot change them. Only the headmaster can re-open the register.')) {
        return
      }
    }

    const rows = learners.map((l) => {
      const row = grid[l.id] || blankRow
      const scores = {}
      reg.components.forEach((c) => {
        const text = row.scores[c.id]
        scores[c.id] = text === undefined || String(text).trim() === '' ? null : Number(text)
      })
      return {
        learner_id: l.id,
        scores,
        exam: String(row.exam).trim() === '' ? null : Number(row.exam),
      }
    })

    setBusy(true)
    const { error: rpcError } = await supabase.rpc('save_marks', {
      p_register_id: reg.id,
      p_rows: rows,
      p_submit: submit,
    })
    setBusy(false)

    if (rpcError) {
      setError(rpcError.message)
      return
    }
    setMessage(submit ? 'Marks submitted successfully.' : 'Draft saved.')
    loadRegister(reg.id)
    loadLists()
  }

  async function reopen() {
    clearMessages()
    const reason = window.prompt('Why are you re-opening this register? (optional)')
    if (reason === null) return
    setBusy(true)
    const { error: rpcError } = await supabase.rpc('reopen_register', {
      p_register_id: reg.id,
      p_reason: reason,
    })
    setBusy(false)
    if (rpcError) {
      setError(rpcError.message)
      return
    }
    setMessage('Register re-opened. The teacher has been notified.')
    loadRegister(reg.id)
    loadLists()
  }

  const q = search.trim().toLowerCase()
  const shown = results.filter((r) => !q || r.learner.full_name.toLowerCase().includes(q))

  return (
    <div>
      <p><Link to="/dashboard">← Back to dashboard</Link></p>

      {!reg && (
        <>
          <div className="card">
            <h2>Marks Registers</h2>
            <p className="muted">Choose a class and subject you teach, then open its register.</p>

            {assignments.length === 0 ? (
              <p className="error">
                You have not chosen your classes and subjects yet.{' '}
                <Link to="/my-subjects">Choose them here</Link>.
              </p>
            ) : (
              <div className="term-grid">
                <label>Class
                  <select value={pickClass} onChange={(e) => { setPickClass(e.target.value); setPickSubject('') }}>
                    <option value="">-- Choose a class --</option>
                    {classOptions.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </label>
                <label>Subject
                  <select value={pickSubject} onChange={(e) => setPickSubject(e.target.value)} disabled={!pickClass}>
                    <option value="">-- Choose a subject --</option>
                    {subjectOptions.map((a) => <option key={a.subject_id} value={a.subject_id}>{a.subjects?.name}</option>)}
                  </select>
                </label>
                <div style={{ display: 'flex', alignItems: 'flex-end' }}>
                  <button className="btn btn-primary" disabled={busy} onClick={openRegister}>
                    {busy ? 'Opening...' : 'Open Marks Register'}
                  </button>
                </div>
              </div>
            )}

            {message && <p className="success" style={{ marginTop: 12 }}>{message}</p>}
            {error && <p className="error" style={{ marginTop: 12 }}>{error}</p>}
          </div>

          <div className="card" style={{ marginTop: 16 }}>
            <h3>{isOwner ? 'All registers in the school' : 'My registers (drafts and submitted)'}</h3>
            {list.length === 0 ? (
              <p className="muted">No registers yet.</p>
            ) : (
              <ul className="item-list">
                {list.map((r) => (
                  <li key={r.id} className="item">
                    <span>
                      <strong>{r.classes?.name} · {r.subjects?.name}</strong>
                      <br />
                      <small className="muted">
                        {r.terms?.academic_years?.name} · {r.terms?.name} · {r.profiles?.full_name}
                      </small>
                    </span>
                    <span>
                      <span className={r.status === 'submitted' ? 'tag tag-ok' : 'tag tag-warn'}>
                        {r.status === 'submitted' ? 'Submitted' : 'Draft'}
                      </span>{' '}
                      <button className="btn-small" onClick={() => setSearchParams({ r: r.id })}>Open</button>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}

      {reg && (
        <>
          <div className="card">
            <button className="btn-small" onClick={closeRegister}>← All registers</button>
            <h2 style={{ marginTop: 12 }}>
              {reg.classes?.name} {reg.subjects?.name} — {reg.terms?.name}
            </h2>
            <p className="muted">
              {school.name} · {reg.terms?.academic_years?.name} · Teacher: {reg.profiles?.full_name}
            </p>
            <span className={reg.status === 'submitted' ? 'tag tag-ok' : 'tag tag-warn'}>
              {reg.status === 'submitted' ? 'Submitted' : 'Draft'}
            </span>{' '}
            {reg.terms?.status === 'closed' && <span className="tag tag-bad">Term closed</span>}

            {reg.teacher_id !== user.id && (
              <p className="muted" style={{ marginTop: 10 }}>
                This register was opened by <strong>{reg.profiles?.full_name}</strong>.
                You cannot change another teacher’s marks.
              </p>
            )}
            {reg.status === 'submitted' && reg.teacher_id === user.id && (
              <p className="muted" style={{ marginTop: 10 }}>
                Submitted on {new Date(reg.submitted_at).toLocaleString()}. It is locked.
              </p>
            )}
            {reg.status === 'submitted' && isOwner && (
              <div style={{ marginTop: 10 }}>
                <button className="btn btn-light" disabled={busy} onClick={reopen}>
                  Re-open for corrections
                </button>
              </div>
            )}

            {message && <p className="success" style={{ marginTop: 12 }}>{message}</p>}
            {error && <p className="error" style={{ marginTop: 12 }}>{error}</p>}
          </div>

          {!canView && (
            <div className="card" style={{ marginTop: 16 }}>
              <p className="muted">
                The marks in this register can only be seen by the teacher who owns it,
                the class teacher and the headmaster.
              </p>
            </div>
          )}

          {canView && (
            <div className="card" style={{ marginTop: 16 }}>
              <div className="toolbar" style={{ marginTop: 0 }}>
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search learner"
                />
                <span className="badge">{completeCount} of {learners.length} complete</span>
              </div>

              <p className="muted">
                SBA is converted to {reg.sba_weight} and the examination (out of {reg.exam_max}) to{' '}
                {reg.exam_weight}. A blank box means “not entered yet”, not zero.
              </p>

              {learners.length === 0 ? (
                <p className="error">This class has no active learners yet. The class teacher must add them first.</p>
              ) : (
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th className="sticky-col">Learner</th>
                        {reg.components.map((c) => (
                          <th key={c.id}>{c.name}<small>out of {c.max}</small></th>
                        ))}
                        <th>SBA total</th>
                        <th>SBA /{reg.sba_weight}</th>
                        <th>Exam<small>out of {reg.exam_max}</small></th>
                        <th>Exam /{reg.exam_weight}</th>
                        <th>Final /100</th>
                        <th>Grade</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {shown.map(({ learner, calc }) => {
                        const row = grid[learner.id] || blankRow
                        return (
                          <tr key={learner.id}>
                            <td className="sticky-col">{learner.full_name}</td>
                            {reg.components.map((c) => {
                              const st = cellState(row.scores[c.id], Number(c.max))
                              return (
                                <td key={c.id}>
                                  <input
                                    className={st === 'bad' ? 'mark-input cell-bad' : 'mark-input'}
                                    inputMode="decimal"
                                    value={row.scores[c.id] ?? ''}
                                    disabled={!editable}
                                    onChange={(e) => setScore(learner.id, c.id, e.target.value)}
                                  />
                                </td>
                              )
                            })}
                            <td>{calc.sbaRaw === null ? '-' : Math.round(calc.sbaRaw * 100) / 100}</td>
                            <td>{fmt(calc.sba)}</td>
                            <td>
                              <input
                                className={cellState(row.exam, Number(reg.exam_max)) === 'bad' ? 'mark-input cell-bad' : 'mark-input'}
                                inputMode="decimal"
                                value={row.exam}
                                disabled={!editable}
                                onChange={(e) => setExam(learner.id, e.target.value)}
                              />
                            </td>
                            <td>{fmt(calc.exam)}</td>
                            <td><strong>{fmt(calc.final)}</strong></td>
                            <td>{gradeFor(calc.final, bands)}</td>
                            <td>
                              {calc.status === 'complete' && <span className="tag tag-ok">Complete</span>}
                              {calc.status === 'incomplete' && <span className="tag tag-warn">Incomplete</span>}
                              {calc.status === 'invalid' && <span className="tag tag-bad">Invalid</span>}
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              {editable && learners.length > 0 && (
                <div className="term-buttons">
                  <button className="btn btn-light" disabled={busy} onClick={() => save(false)}>
                    {busy ? 'Saving...' : 'Save Draft'}
                  </button>
                  <button className="btn btn-primary" disabled={busy} onClick={() => save(true)}>
                    Submit Marks
                  </button>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  )
}