import { useEffect, useState, useCallback } from 'react'
import { Navigate, Link } from 'react-router-dom'
import { supabase } from '../lib/supabase.js'
import { useAuth } from '../context/AuthContext.jsx'

const BLANK = { remark: '', promotion: '' }

export default function HeadteacherRemarks() {
  const { user, school, isOwner, loading } = useAuth()

  const [classes, setClasses] = useState([])
  const [classId, setClassId] = useState('')
  const [term, setTerm] = useState(null)
  const [learners, setLearners] = useState([])
  const [grid, setGrid] = useState({})
  const [search, setSearch] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const loadBase = useCallback(async () => {
    if (!school) return
    const c = await supabase
      .from('classes').select('*')
      .eq('school_id', school.id).eq('is_active', true)
      .order('sort_order').order('name')
    if (!c.error) setClasses(c.data)

    const t = await supabase
      .from('terms').select('*, academic_years(name)')
      .eq('school_id', school.id).eq('is_current', true)
      .maybeSingle()
    if (!t.error) setTerm(t.data)
  }, [school])

  const loadClass = useCallback(async () => {
    if (!school || !classId || !term) {
      setLearners([])
      return
    }
    const l = await supabase
      .from('learners').select('*')
      .eq('class_id', classId).eq('status', 'active')
      .order('full_name')
    const rows = l.error ? [] : l.data

    const ex = await supabase
      .from('report_extras').select('*')
      .eq('class_id', classId).eq('term_id', term.id)

    const g = {}
    rows.forEach((lr) => {
      const e = (ex.data || []).find((x) => x.learner_id === lr.id)
      g[lr.id] = { remark: e?.headteacher_remark || '', promotion: e?.promotion || '' }
    })
    setLearners(rows)
    setGrid(g)
  }, [school, classId, term])

  useEffect(() => { loadBase() }, [loadBase])
  useEffect(() => { loadClass() }, [loadClass])

  if (loading) return <p>Loading...</p>
  if (!user) return <Navigate to="/login" replace />
  if (!isOwner) return <Navigate to="/dashboard" replace />

  const canEdit = term && term.status === 'open'

  function setField(id, field, value) {
    setGrid((g) => ({ ...g, [id]: { ...(g[id] || BLANK), [field]: value } }))
  }

  async function save() {
    setMessage('')
    setError('')
    const rows = learners.map((l) => ({
      learner_id: l.id,
      remark: (grid[l.id] || BLANK).remark,
      promotion: (grid[l.id] || BLANK).promotion,
    }))

    setBusy(true)
    const { error: rpcError } = await supabase.rpc('save_report_extras', {
      p_class_id: classId,
      p_rows: rows,
    })
    setBusy(false)

    if (rpcError) {
      setError(rpcError.message)
      return
    }
    setMessage('Headteacher remarks saved.')
    loadClass()
  }

  const q = search.trim().toLowerCase()
  const shown = learners.filter((l) => !q || l.full_name.toLowerCase().includes(q))

  return (
    <div>
      <p><Link to="/dashboard">← Back to dashboard</Link></p>

      <div className="card">
        <h2>Headteacher Remarks and Promotion</h2>
        <p className="muted">
          {school.name}
          {term ? ' · ' + term.academic_years?.name + ' · ' + term.name : ''}
        </p>

        {!term && <p className="error">Set a current term in the Academic Calendar first.</p>}
        {term && term.status === 'closed' && <p className="error">This term is closed. Remarks are read-only.</p>}

        <label className="form-label">Class
          <select className="select-full" value={classId} onChange={(e) => { setClassId(e.target.value); setMessage(''); setError('') }}>
            <option value="">-- Choose a class --</option>
            {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>

        {message && <p className="success">{message}</p>}
        {error && <p className="error">{error}</p>}
      </div>

      {classId && term && (
        <div className="card" style={{ marginTop: 16 }}>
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
                    <th>Headteacher’s remark</th>
                    <th>Promoted to / next class</th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((l) => {
                    const r = grid[l.id] || BLANK
                    return (
                      <tr key={l.id}>
                        <td className="sticky-col">{l.full_name}</td>
                        <td>
                          <input className="text-input wide" maxLength={300} value={r.remark} disabled={!canEdit}
                            onChange={(e) => setField(l.id, 'remark', e.target.value)} />
                        </td>
                        <td>
                          <input className="text-input" maxLength={100} value={r.promotion} disabled={!canEdit}
                            placeholder="e.g. Primary 6" onChange={(e) => setField(l.id, 'promotion', e.target.value)} />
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
                {busy ? 'Saving...' : 'Save remarks'}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}