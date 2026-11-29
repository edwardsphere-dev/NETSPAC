import { useEffect, useState } from 'react'
import { Navigate, Link, useSearchParams } from 'react-router-dom'
import { supabase } from '../lib/supabase.js'
import { useAuth } from '../context/AuthContext.jsx'

function fmt(n) {
  if (n === null || n === undefined) return ''
  return (Math.round(n * 100) / 100).toFixed(2)
}

function gradeFor(final, bands) {
  if (final === null) return ''
  const hit = bands.find((b) => Number(b.min_score) <= final)
  return hit ? hit.grade : ''
}

function csvCell(value) {
  const text = String(value ?? '')
  return '"' + text.replace(/"/g, '""') + '"'
}

export default function MarksPrint() {
  const { user, school, loading } = useAuth()
  const [params] = useSearchParams()
  const id = params.get('r')

  const [reg, setReg] = useState(null)
  const [rows, setRows] = useState([])
  const [bands, setBands] = useState([])
  const [error, setError] = useState('')
  const [ready, setReady] = useState(false)

  useEffect(() => {
    async function load() {
      if (!id || !school || !user) return

      const r = await supabase
        .from('mark_registers')
        .select('*, classes(name), subjects(name), terms(name, academic_years(name)), profiles(full_name)')
        .eq('id', id)
        .maybeSingle()
      if (r.error || !r.data) {
        setError(r.error ? r.error.message : 'That register was not found.')
        setReady(true)
        return
      }
      const register = r.data

      const l = await supabase
        .from('learners').select('*')
        .eq('class_id', register.class_id).eq('status', 'active')
        .order('full_name')
      const m = await supabase.from('learner_marks').select('*').eq('register_id', register.id)
      const b = await supabase
        .from('grade_bands').select('*')
        .eq('profile_id', register.profile_id)
        .order('min_score', { ascending: false })

      const bandRows = b.error ? [] : b.data
      const comps = register.components
      const totalMax = comps.reduce((sum, c) => sum + Number(c.max), 0)

      const built = (l.data || []).map((learner) => {
        const mark = (m.data || []).find((x) => x.learner_id === learner.id)
        const scores = mark?.scores || {}
        const allCats = comps.every((c) => scores[c.id] !== undefined && scores[c.id] !== null)
        const sbaRaw = allCats ? comps.reduce((sum, c) => sum + Number(scores[c.id]), 0) : null
        const sba = sbaRaw !== null ? (sbaRaw / totalMax) * Number(register.sba_weight) : null
        const examMark = mark && mark.exam_mark !== null ? Number(mark.exam_mark) : null
        const exam = examMark !== null ? (examMark / Number(register.exam_max)) * Number(register.exam_weight) : null
        const final = sba !== null && exam !== null ? sba + exam : null
        return { learner, scores, sbaRaw, sba, examMark, exam, final }
      })

      // Standard competition ranking: 1, 2, 2, 4
      built.forEach((row) => {
        row.position = row.final === null ? null : 1 + built.filter((o) => o.final !== null && o.final > row.final).length
      })

      setReg(register)
      setRows(built)
      setBands(bandRows)
      setReady(true)
    }
    load()
  }, [id, school, user])

  if (loading) return <p>Loading...</p>
  if (!user) return <Navigate to="/login" replace />
  if (!school) return <Navigate to="/dashboard" replace />
  if (!id) return <Navigate to="/marks" replace />
  if (!ready) return <p>Loading...</p>

  if (error || !reg) {
    return (
      <div className="card">
        <p className="error">{error || 'Register not found.'}</p>
        <Link to="/marks">← Back to Marks Registers</Link>
      </div>
    )
  }

  if (reg.status !== 'submitted') {
    return (
      <div className="card">
        <p className="muted">Printing is available after the register has been submitted.</p>
        <Link to={'/marks?r=' + reg.id}>← Back to the register</Link>
      </div>
    )
  }

  const comps = reg.components

  function downloadCsv() {
    const head = ['No.', 'Learner', ...comps.map((c) => c.name + ' (/' + c.max + ')'),
      'SBA total', 'SBA /' + reg.sba_weight, 'Exam (/' + reg.exam_max + ')', 'Exam /' + reg.exam_weight,
      'Final /100', 'Grade', 'Position']
    const lines = [head.map(csvCell).join(',')]
    rows.forEach((r, i) => {
      lines.push([
        i + 1,
        r.learner.full_name,
        ...comps.map((c) => (r.scores[c.id] ?? '')),
        r.sbaRaw ?? '',
        fmt(r.sba),
        r.examMark ?? '',
        fmt(r.exam),
        fmt(r.final),
        gradeFor(r.final, bands),
        r.position ?? '',
      ].map(csvCell).join(','))
    })
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    const name = (reg.classes?.name + '_' + reg.subjects?.name + '_' + reg.terms?.name)
      .replace(/[^a-zA-Z0-9]+/g, '_')
    link.href = url
    link.download = name + '.csv'
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }

  return (
    <div>
      <div className="no-print" style={{ marginBottom: 16 }}>
        <p><Link to={'/marks?r=' + reg.id}>← Back to the register</Link></p>
        <div className="term-buttons">
          <button className="btn btn-primary" onClick={() => window.print()}>Print / Save as PDF</button>
          <button className="btn btn-light" onClick={downloadCsv}>Download for Excel (CSV)</button>
        </div>
        <p className="muted">
          To make a PDF, click Print and choose “Save as PDF” as the printer. Choose
          “Landscape” if the table is wide.
        </p>
      </div>

      <div className="print-sheet">
        <h2 style={{ marginBottom: 4 }}>{school.name}</h2>
        <p className="muted" style={{ marginTop: 0 }}>{school.location}</p>
        <h3>
          {reg.classes?.name} · {reg.subjects?.name} · Marks Register
        </h3>
        <p>
          Academic year: <strong>{reg.terms?.academic_years?.name}</strong> ·
          Term: <strong>{reg.terms?.name}</strong> ·
          Subject teacher: <strong>{reg.profiles?.full_name}</strong>
          <br />
          Submitted: {reg.submitted_at ? new Date(reg.submitted_at).toLocaleString() : ''} ·
          SBA {reg.sba_weight}% + Examination {reg.exam_weight}%
        </p>

        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>No.</th>
                <th>Learner</th>
                {comps.map((c) => <th key={c.id}>{c.name}<small>/{c.max}</small></th>)}
                <th>SBA total</th>
                <th>SBA /{reg.sba_weight}</th>
                <th>Exam<small>/{reg.exam_max}</small></th>
                <th>Exam /{reg.exam_weight}</th>
                <th>Final /100</th>
                <th>Grade</th>
                <th>Position</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={r.learner.id}>
                  <td>{i + 1}</td>
                  <td>{r.learner.full_name}</td>
                  {comps.map((c) => <td key={c.id}>{r.scores[c.id] ?? ''}</td>)}
                  <td>{r.sbaRaw ?? ''}</td>
                  <td>{fmt(r.sba)}</td>
                  <td>{r.examMark ?? ''}</td>
                  <td>{fmt(r.exam)}</td>
                  <td><strong>{fmt(r.final)}</strong></td>
                  <td>{gradeFor(r.final, bands)}</td>
                  <td>{r.position ?? ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="sign-row">
          <div>Subject teacher’s signature: ______________________</div>
          <div>Headteacher’s signature: ______________________</div>
        </div>
      </div>
    </div>
  )
}