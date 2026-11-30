import { useEffect, useState, useCallback } from 'react'
import { Navigate, Link } from 'react-router-dom'
import { supabase } from '../lib/supabase.js'
import { useAuth } from '../context/AuthContext.jsx'
import { loadClassReport, fmt2 } from '../lib/reportData.js'

function niceDate(d) {
  if (!d) return ''
  return new Date(d).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })
}

// Standard competition ranking inside one subject: 1, 2, 2, 4
function subjectPosition(rows, subjectId, final) {
  if (final === null || final === undefined) return '-'
  const better = rows.filter((o) => {
    const c = o.cells[subjectId]
    return c && c.final !== null && Math.round(c.final * 100) > Math.round(final * 100)
  }).length
  return 1 + better
}

function Fill({ children, wide }) {
  return <span className={wide ? 'fill fill-wide' : 'fill'}>{children}</span>
}

export default function ReportCards() {
  const { user, school, isOwner, loading } = useAuth()

  const [classes, setClasses] = useState([])
  const [myClassIds, setMyClassIds] = useState([])
  const [classId, setClassId] = useState('')
  const [learnerId, setLearnerId] = useState('all')
  const [data, setData] = useState(null)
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
  }, [school, user])

  const loadReport = useCallback(async () => {
    if (!school || !classId) {
      setData(null)
      return
    }
    setBusy(true)
    setError('')
    const result = await loadClassReport(school.id, classId)
    if (result.problem) {
      setBusy(false)
      setError(result.problem)
      setData(null)
      return
    }

    const att = await supabase
      .from('attendance_records').select('*')
      .eq('class_id', classId).eq('term_id', result.term.id)
    const rem = await supabase
      .from('learner_remarks').select('*')
      .eq('class_id', classId).eq('term_id', result.term.id)
    const ext = await supabase
      .from('report_extras').select('*')
      .eq('class_id', classId).eq('term_id', result.term.id)
    const ct = await supabase
      .from('class_teacher_assignments').select('profiles(full_name)')
      .eq('class_id', classId).eq('status', 'active')
      .maybeSingle()

    setBusy(false)
    setData({
      ...result,
      att: att.data || [],
      rem: rem.data || [],
      ext: ext.data || [],
      classTeacherName: ct.data?.profiles?.full_name || '',
    })
  }, [school, classId])

  useEffect(() => { loadBase() }, [loadBase])

  useEffect(() => {
    if (!classId && myClassIds.length > 0) setClassId(myClassIds[0])
  }, [myClassIds, classId])

  useEffect(() => { setLearnerId('all') }, [classId])

  useEffect(() => { loadReport() }, [loadReport])

  if (loading) return <p>Loading...</p>
  if (!user) return <Navigate to="/login" replace />
  if (!school) return <Navigate to="/dashboard" replace />

  const allowedClasses = isOwner ? classes : classes.filter((c) => myClassIds.includes(c.id))
  const className = classes.find((c) => c.id === classId)?.name || ''

  if (!isOwner && myClassIds.length === 0) {
    return (
      <div className="card page-card">
        <h2>Report Cards</h2>
        <p className="muted">
          Report cards are available to the headmaster and to each class’s class teacher.
        </p>
        <Link to="/dashboard">← Back to dashboard</Link>
      </div>
    )
  }

  const logoUrl = school.logo_path
    ? supabase.storage.from('school-logos').getPublicUrl(school.logo_path).data.publicUrl
    : ''

  // Class number = place in the alphabetical class list
  const alphabetical = data
    ? [...data.rows].sort((a, b) => a.learner.full_name.localeCompare(b.learner.full_name))
    : []

  const sortedRows = data
    ? [...data.rows].sort((a, b) => {
        if (data.ready) return a.position - b.position || a.learner.full_name.localeCompare(b.learner.full_name)
        return a.learner.full_name.localeCompare(b.learner.full_name)
      })
    : []

  const cards = learnerId === 'all' ? sortedRows : sortedRows.filter((r) => r.learner.id === learnerId)

  const firstReg = data ? data.subjects.find((s) => s.reg)?.reg : null
  const sbaWeight = firstReg ? firstReg.sba_weight : 50
  const examWeight = firstReg ? firstReg.exam_weight : 50

  function remarkFor(grade) {
    if (!grade || !data) return ''
    const band = data.bands.find((b) => b.grade === grade)
    return band?.remark || ''
  }

  return (
    <div>
      <div className="no-print">
        <p><Link to="/dashboard">← Back to dashboard</Link></p>

        <div className="card">
          <h2>Report Cards</h2>
          <p className="muted">{school.name}</p>

          <div className="term-grid">
            <label>Class
              <select value={classId} onChange={(e) => setClassId(e.target.value)}>
                <option value="">-- Choose a class --</option>
                {allowedClasses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
            <label>Learner
              <select value={learnerId} onChange={(e) => setLearnerId(e.target.value)} disabled={!data}>
                <option value="all">All learners (one card per page)</option>
                {sortedRows.map((r) => (
                  <option key={r.learner.id} value={r.learner.id}>{r.learner.full_name}</option>
                ))}
              </select>
            </label>
          </div>

          {busy && <p className="muted">Loading...</p>}
          {error && <p className="error">{error}</p>}
        </div>

        {data && !data.ready && (
          <div className="card" style={{ marginTop: 16 }}>
            <p className="error">
              Positions are not final yet. {data.subjects.length === 0
                ? 'No teacher has chosen a subject for this class yet.'
                : data.notSubmitted.length > 0
                  ? 'Waiting for these subjects to be submitted: ' + data.notSubmitted.map((s) => s.name).join(', ') + '.'
                  : 'Some learners have no result in one or more subjects.'}
            </p>
            <p className="muted">
              You can preview the cards, but they should not be given out until every subject is submitted.
            </p>
          </div>
        )}

        {data && cards.length > 0 && (
          <div className="term-buttons" style={{ margin: '16px 0' }}>
            <button className="btn btn-primary" onClick={() => window.print()}>Print / Save as PDF</button>
          </div>
        )}
      </div>

      {data && cards.length === 0 && <p className="muted">This class has no active learners yet.</p>}

      {data && cards.map((r) => {
        const a = data.att.find((x) => x.learner_id === r.learner.id)
        const m = data.rem.find((x) => x.learner_id === r.learner.id)
        const e = data.ext.find((x) => x.learner_id === r.learner.id)
        const days = a && a.days_present !== null ? a.days_present : null
        const totalDays = data.term.total_school_days
        const classNo = alphabetical.findIndex((x) => x.learner.id === r.learner.id) + 1

        return (
          <div key={r.learner.id} className="report-card rc2">
            {logoUrl && <img src={logoUrl} alt="" className="rc-watermark" />}

            <div className="rc2-body">
              <div className="rc2-head">
                <div className="rc2-logo">
                  {logoUrl && <img src={logoUrl} alt="School logo" />}
                </div>
                <div className="rc2-title">
                  {school.header_top && <div className="rc2-line">{school.header_top}</div>}
                  <div className="rc2-line">{school.name}</div>
                  {school.header_bottom && <div className="rc2-line">{school.header_bottom}</div>}
                  <div className="rc2-address">{school.location}</div>
                  {school.contact_email && <div className="rc2-address">Email: {school.contact_email}</div>}
                  {school.contact_phone && <div className="rc2-address">Tel: {school.contact_phone}</div>}
                </div>
                <div className="rc2-passport">Passport</div>
              </div>

              <div className="rc2-bar">TERMINAL REPORT SHEET</div>

              <div className="rc2-fields">
                <div className="rc2-row">
                  <span className="grow">NAME: <Fill wide>{r.learner.full_name}</Fill></span>
                  <span>CLASS: <strong>{className.toUpperCase()}</strong></span>
                </div>
                <div className="rc2-row">
                  <span>ACADEMIC YEAR: <strong>{data.term.academic_years?.name}</strong></span>
                  <span>TERM: <strong>{data.term.name.toUpperCase()}</strong></span>
                  <span>CLASS NO.: <strong>{classNo}</strong> OF <strong>{data.rows.length}</strong></span>
                </div>
                <div className="rc2-row">
                  <span className="grow">CLASS TEACHER: <Fill wide>{data.classTeacherName}</Fill></span>
                  <span>POSITION: <strong>{data.ready ? r.position : 'Pending'}</strong></span>
                </div>
                <div className="rc2-row">
                  <span className="grow">REOPENING DATE: <Fill wide>{niceDate(data.term.next_term_begins)}</Fill></span>
                </div>
              </div>

              <table className="rc2-table">
                <thead>
                  <tr>
                    <th>SUBJECTS</th>
                    <th>Class Score<br />{sbaWeight}%</th>
                    <th>Exams Score<br />{examWeight}%</th>
                    <th>Total Score<br />100%</th>
                    <th>Position</th>
                    <th>Remarks</th>
                  </tr>
                </thead>
                <tbody>
                  {data.subjects.map((s) => {
                    const cell = r.cells[s.id]
                    return (
                      <tr key={s.id}>
                        <td className="left">{s.name}</td>
                        <td>{cell ? fmt2(cell.sba) : ''}</td>
                        <td>{cell ? fmt2(cell.exam) : ''}</td>
                        <td><strong>{cell ? fmt2(cell.final) : ''}</strong></td>
                        <td>{cell ? subjectPosition(data.rows, s.id, cell.final) : ''}</td>
                        <td>{cell ? [cell.grade, remarkFor(cell.grade)].filter(Boolean).join(' - ') : ''}</td>
                      </tr>
                    )
                  })}
                  <tr className="rc2-total">
                    <td className="left" colSpan="3"><strong>OVERALL TOTAL</strong></td>
                    <td><strong>{r.total !== null ? fmt2(r.total) : ''}</strong></td>
                    <td colSpan="2"></td>
                  </tr>
                </tbody>
              </table>

              <div className="rc2-lines">
                <div>
                  ATTENDANCE: <Fill>{days !== null ? days : ''}</Fill>
                  {' '}OUT OF: <Fill>{totalDays || ''}</Fill>
                  {' '}PROMOTED TO: <Fill wide>{e?.promotion}</Fill>
                </div>
                <div>CONDUCT: <Fill wide>{m?.conduct}</Fill></div>
                <div>ATTITUDE: <Fill wide>{m?.attitude}</Fill></div>
                <div>INTEREST: <Fill wide>{m?.interest}</Fill></div>
                <div>CLASS TEACHER’S REMARKS: <Fill wide>{m?.class_teacher_remark}</Fill></div>
                <div>HEADTEACHER’S REMARKS: <Fill wide>{e?.headteacher_remark}</Fill></div>
              </div>

              <div className="sign-row">
                <div>Class teacher’s signature: ____________________</div>
                <div>Headteacher’s signature: ____________________</div>
              </div>
            </div>
          </div>
        )
      })}
    </div>
  )
}