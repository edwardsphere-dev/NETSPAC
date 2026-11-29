import { useEffect, useState, useCallback } from 'react'
import { Navigate, Link } from 'react-router-dom'
import { supabase } from '../lib/supabase.js'
import { useAuth } from '../context/AuthContext.jsx'
import { loadClassReport, fmt2 } from '../lib/reportData.js'

function csvCell(value) {
  const text = String(value ?? '')
  return '"' + text.replace(/"/g, '""') + '"'
}

export default function Broadsheet() {
  const { user, school, isOwner, loading } = useAuth()

  const [classes, setClasses] = useState([])
  const [myClassIds, setMyClassIds] = useState([])
  const [classId, setClassId] = useState('')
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
    setBusy(false)
    if (result.problem) {
      setError(result.problem)
      setData(null)
      return
    }
    setData(result)
  }, [school, classId])

  useEffect(() => { loadBase() }, [loadBase])

  useEffect(() => {
    if (!classId && myClassIds.length > 0) setClassId(myClassIds[0])
  }, [myClassIds, classId])

  useEffect(() => { loadReport() }, [loadReport])

  if (loading) return <p>Loading...</p>
  if (!user) return <Navigate to="/login" replace />
  if (!school) return <Navigate to="/dashboard" replace />

  const allowedClasses = isOwner ? classes : classes.filter((c) => myClassIds.includes(c.id))
  const className = classes.find((c) => c.id === classId)?.name || ''

  if (!isOwner && myClassIds.length === 0) {
    return (
      <div className="card page-card">
        <h2>Class Broadsheet</h2>
        <p className="muted">
          The broadsheet is available to the headmaster and to each class’s class teacher.
        </p>
        <Link to="/dashboard">← Back to dashboard</Link>
      </div>
    )
  }

  const sortedRows = data
    ? [...data.rows].sort((a, b) => {
        if (data.ready) return a.position - b.position || a.learner.full_name.localeCompare(b.learner.full_name)
        return a.learner.full_name.localeCompare(b.learner.full_name)
      })
    : []

  function downloadCsv() {
    const head = ['No.', 'Learner']
    data.subjects.forEach((s) => { head.push(s.name + ' (/100)'); head.push(s.name + ' grade') })
    head.push('Total', 'Position')

    const lines = [head.map(csvCell).join(',')]
    sortedRows.forEach((r, i) => {
      const line = [i + 1, r.learner.full_name]
      data.subjects.forEach((s) => {
        const cell = r.cells[s.id]
        line.push(cell && cell.final !== null ? fmt2(cell.final) : '')
        line.push(cell ? cell.grade : '')
      })
      line.push(r.total !== null ? fmt2(r.total) : '')
      line.push(r.position ?? '')
      lines.push(line.map(csvCell).join(','))
    })

    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = ('Broadsheet_' + className + '_' + data.term.name).replace(/[^a-zA-Z0-9]+/g, '_') + '.csv'
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }

  return (
    <div>
      <div className="no-print">
        <p><Link to="/dashboard">← Back to dashboard</Link></p>

        <div className="card">
          <h2>Class Broadsheet</h2>
          <p className="muted">{school.name}</p>

          <label className="form-label">Class
            <select className="select-full" value={classId} onChange={(e) => setClassId(e.target.value)}>
              <option value="">-- Choose a class --</option>
              {allowedClasses.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </label>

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
                  : 'Some learners have no result in one or more subjects (for example, a learner added after submission).'}
            </p>
            <p className="muted">
              Subject scores that are already submitted are shown below. Positions appear
              only when all required subjects are submitted.
            </p>
          </div>
        )}

        {data && data.rows.length > 0 && (
          <div className="term-buttons" style={{ margin: '16px 0' }}>
            <button className="btn btn-primary" onClick={() => window.print()}>Print / Save as PDF</button>
            <button className="btn btn-light" onClick={downloadCsv}>Download for Excel (CSV)</button>
          </div>
        )}
      </div>

      {data && (
        <div className="card print-sheet" style={{ marginTop: 16 }}>
          <h2 style={{ marginBottom: 4 }}>{school.name}</h2>
          <p className="muted" style={{ marginTop: 0 }}>{school.location}</p>
          <h3>{className} · Class Broadsheet</h3>
          <p>
            Academic year: <strong>{data.term.academic_years?.name}</strong> ·
            Term: <strong>{data.term.name}</strong> ·
            Number on roll: <strong>{data.rows.length}</strong>
          </p>

          {data.rows.length === 0 ? (
            <p className="muted">This class has no active learners yet.</p>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>No.</th>
                    <th>Learner</th>
                    {data.subjects.map((s) => (
                      <th key={s.id}>
                        {s.name}
                        <small>{s.status === 'submitted' ? 'out of 100' : 'not submitted'}</small>
                      </th>
                    ))}
                    <th>Total</th>
                    <th>Position</th>
                  </tr>
                </thead>
                <tbody>
                  {sortedRows.map((r, i) => (
                    <tr key={r.learner.id}>
                      <td>{i + 1}</td>
                      <td>{r.learner.full_name}</td>
                      {data.subjects.map((s) => {
                        const cell = r.cells[s.id]
                        return (
                          <td key={s.id}>
                            {cell && cell.final !== null ? (
                              <>
                                {fmt2(cell.final)}
                                <span className="cell-sub">{cell.grade}</span>
                              </>
                            ) : '-'}
                          </td>
                        )
                      })}
                      <td><strong>{r.total !== null ? fmt2(r.total) : '-'}</strong></td>
                      <td><strong>{r.position ?? 'Pending'}</strong></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="sign-row">
            <div>Class teacher’s signature: ______________________</div>
            <div>Headteacher’s signature: ______________________</div>
          </div>
        </div>
      )}
    </div>
  )
}