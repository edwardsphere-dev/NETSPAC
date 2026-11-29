import { useEffect, useState, useCallback } from 'react'
import { Navigate, Link } from 'react-router-dom'
import { supabase } from '../lib/supabase.js'
import { useAuth } from '../context/AuthContext.jsx'

// One card for one term
function TermCard({ term, onChanged, setMessage, setError }) {
  const [form, setForm] = useState({
    start_date: term.start_date || '',
    end_date: term.end_date || '',
    next_term_begins: term.next_term_begins || '',
    total_school_days: term.total_school_days ?? '',
  })
  const [busy, setBusy] = useState(false)

  function update(event) {
    setForm({ ...form, [event.target.name]: event.target.value })
  }

  async function save() {
    setMessage('')
    setError('')

    if (form.start_date && form.end_date && form.end_date < form.start_date) {
      setError(term.name + ': the end date cannot be before the start date.')
      return
    }
    const days = form.total_school_days === '' ? null : Number(form.total_school_days)
    if (days !== null && (!Number.isInteger(days) || days <= 0)) {
      setError(term.name + ': school days must be a whole number above zero.')
      return
    }

    setBusy(true)
    const { error } = await supabase
      .from('terms')
      .update({
        start_date: form.start_date || null,
        end_date: form.end_date || null,
        next_term_begins: form.next_term_begins || null,
        total_school_days: days,
      })
      .eq('id', term.id)
    setBusy(false)

    if (error) {
      setError(error.message)
      return
    }
    setMessage(term.name + ' saved.')
    onChanged()
  }

  async function makeCurrent() {
    setMessage('')
    setError('')
    setBusy(true)
    const { error } = await supabase.rpc('set_current_term', { p_term_id: term.id })
    setBusy(false)
    if (error) {
      setError(error.message)
      return
    }
    setMessage(term.name + ' is now the current term.')
    onChanged()
  }

  async function toggleStatus() {
    const closing = term.status === 'open'
    const question = closing
      ? 'Close ' + term.name + '? Teachers will no longer be able to change marks for it.'
      : 'Re-open ' + term.name + '? Teachers will be able to change marks again.'
    if (!window.confirm(question)) return

    setMessage('')
    setError('')
    setBusy(true)
    const { error } = await supabase
      .from('terms')
      .update({ status: closing ? 'closed' : 'open' })
      .eq('id', term.id)
    setBusy(false)
    if (error) {
      setError(error.message)
      return
    }
    setMessage(term.name + (closing ? ' closed.' : ' re-opened.'))
    onChanged()
  }

  return (
    <div className="term-card">
      <div className="term-head">
        <strong>{term.name}</strong>
        <span>
          {term.is_current && <span className="badge">Current</span>}{' '}
          <span className={term.status === 'open' ? 'badge' : 'badge badge-closed'}>
            {term.status === 'open' ? 'Open' : 'Closed'}
          </span>
        </span>
      </div>

      <div className="term-grid">
        <label>Term starts
          <input type="date" name="start_date" value={form.start_date} onChange={update} />
        </label>
        <label>Term ends
          <input type="date" name="end_date" value={form.end_date} onChange={update} />
        </label>
        <label>Next term begins
          <input type="date" name="next_term_begins" value={form.next_term_begins} onChange={update} />
        </label>
        <label>Total school days
          <input
            type="number"
            min="1"
            name="total_school_days"
            value={form.total_school_days}
            onChange={update}
            placeholder="e.g. 60"
          />
        </label>
      </div>

      <div className="term-buttons">
        <button className="btn btn-primary" disabled={busy} onClick={save}>Save dates</button>
        {!term.is_current && (
          <button className="btn btn-light" disabled={busy} onClick={makeCurrent}>
            Make current term
          </button>
        )}
        <button className="btn btn-light" disabled={busy} onClick={toggleStatus}>
          {term.status === 'open' ? 'Close term' : 'Re-open term'}
        </button>
      </div>
    </div>
  )
}

export default function AcademicCalendar() {
  const { user, school, isOwner, loading } = useAuth()

  const [years, setYears] = useState([])
  const [newYear, setNewYear] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const loadYears = useCallback(async () => {
    if (!school) return
    const { data, error: loadError } = await supabase
      .from('academic_years')
      .select('*, terms(*)')
      .eq('school_id', school.id)
      .order('name', { ascending: false })

    if (loadError) {
      setError(loadError.message)
      return
    }
    const sorted = data.map((y) => ({
      ...y,
      terms: [...y.terms].sort((a, b) => a.term_number - b.term_number),
    }))
    setYears(sorted)
  }, [school])

  useEffect(() => {
    loadYears()
  }, [loadYears])

  if (loading) return <p>Loading...</p>
  if (!user) return <Navigate to="/login" replace />
  if (!isOwner) return <Navigate to="/dashboard" replace />

  async function addYear(event) {
    event.preventDefault()
    setMessage('')
    setError('')

    const name = newYear.trim()
    const match = /^(\d{4})\/(\d{4})$/.exec(name)
    if (!match || Number(match[2]) !== Number(match[1]) + 1) {
      setError('Write the academic year like 2026/2027.')
      return
    }

    setBusy(true)

    const { data: year, error: yearError } = await supabase
      .from('academic_years')
      .insert({ school_id: school.id, name })
      .select()
      .single()

    if (yearError) {
      setBusy(false)
      setError(yearError.code === '23505' ? 'That academic year already exists.' : yearError.message)
      return
    }

    const { error: termsError } = await supabase.from('terms').insert([
      { school_id: school.id, academic_year_id: year.id, term_number: 1, name: 'Term 1' },
      { school_id: school.id, academic_year_id: year.id, term_number: 2, name: 'Term 2' },
      { school_id: school.id, academic_year_id: year.id, term_number: 3, name: 'Term 3' },
    ])
    setBusy(false)

    if (termsError) {
      setError(termsError.message)
      return
    }

    setNewYear('')
    setMessage(name + ' added with three terms. Now set the dates for each term.')
    loadYears()
  }

  return (
    <div>
      <p><Link to="/dashboard">← Back to dashboard</Link></p>

      <div className="card">
        <h2>Academic Calendar</h2>
        <p className="muted">{school.name}</p>

        {message && <p className="success">{message}</p>}
        {error && <p className="error">{error}</p>}

        <form onSubmit={addYear} className="inline-form">
          <input
            value={newYear}
            onChange={(e) => setNewYear(e.target.value)}
            placeholder="New academic year, e.g. 2026/2027"
          />
          <button type="submit" className="btn btn-primary" disabled={busy}>Add academic year</button>
        </form>

        <p className="muted">
          Each year gets Term 1, Term 2 and Term 3. Choose one term as the
          <strong> current term</strong>. Marks and reports will use it.
        </p>
      </div>

      {years.length === 0 && (
        <div className="card" style={{ marginTop: 16 }}>
          <p className="muted">No academic year yet. Add one above.</p>
        </div>
      )}

      {years.map((year) => (
        <div className="card" style={{ marginTop: 16 }} key={year.id}>
          <h3>
            {year.name} {year.is_current && <span className="badge">Current year</span>}
          </h3>
          {year.terms.map((term) => (
            <TermCard
              key={term.id + term.status + term.is_current}
              term={term}
              onChanged={loadYears}
              setMessage={setMessage}
              setError={setError}
            />
          ))}
        </div>
      ))}
    </div>
  )
}