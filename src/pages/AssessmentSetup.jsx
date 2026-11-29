import { useEffect, useState, useCallback } from 'react'
import { Navigate, Link } from 'react-router-dom'
import { supabase } from '../lib/supabase.js'
import { useAuth } from '../context/AuthContext.jsx'

// One SBA component (for example CAT 1)
function ComponentRow({ comp, onDone, setMessage, setError }) {
  const [name, setName] = useState(comp.name)
  const [maxMark, setMaxMark] = useState(comp.max_mark)
  const [busy, setBusy] = useState(false)

  async function save() {
    setMessage('')
    setError('')
    const max = Number(maxMark)
    if (!name.trim()) {
      setError('The component name cannot be empty.')
      return
    }
    if (!(max > 0)) {
      setError(name + ': the maximum mark must be above zero.')
      return
    }
    setBusy(true)
    const { error } = await supabase
      .from('assessment_components')
      .update({ name: name.trim(), max_mark: max })
      .eq('id', comp.id)
    setBusy(false)
    if (error) {
      setError(error.code === '23505' ? 'Another component already has that name.' : error.message)
      return
    }
    setMessage(name.trim() + ' saved.')
    onDone()
  }

  async function toggle() {
    setMessage('')
    setError('')
    setBusy(true)
    const { error } = await supabase
      .from('assessment_components')
      .update({ is_active: !comp.is_active })
      .eq('id', comp.id)
    setBusy(false)
    if (error) {
      setError(error.message)
      return
    }
    onDone()
  }

  return (
    <div className={comp.is_active ? 'item' : 'item item-off'} style={{ flexWrap: 'wrap' }}>
      <div className="inline-form" style={{ margin: 0, flex: 1 }}>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Name" />
        <input
          type="number"
          min="1"
          value={maxMark}
          onChange={(e) => setMaxMark(e.target.value)}
          placeholder="Maximum mark"
          style={{ maxWidth: 140 }}
        />
      </div>
      <div>
        <button className="btn-small" disabled={busy} onClick={save}>Save</button>{' '}
        <button className="btn-small" disabled={busy} onClick={toggle}>
          {comp.is_active ? 'Deactivate' : 'Activate'}
        </button>
      </div>
    </div>
  )
}

export default function AssessmentSetup() {
  const { user, school, isOwner, loading } = useAuth()

  const [profile, setProfile] = useState(null)
  const [components, setComponents] = useState([])
  const [bands, setBands] = useState([])
  const [loaded, setLoaded] = useState(false)

  const [sbaWeight, setSbaWeight] = useState('50')
  const [examMax, setExamMax] = useState('100')
  const [newName, setNewName] = useState('')
  const [newMax, setNewMax] = useState('')
  const [bandGrade, setBandGrade] = useState('')
  const [bandMin, setBandMin] = useState('')
  const [bandRemark, setBandRemark] = useState('')

  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const loadAll = useCallback(async () => {
    if (!school) return

    const p = await supabase
      .from('assessment_profiles').select('*')
      .eq('school_id', school.id).eq('is_default', true)
      .maybeSingle()

    if (p.error) {
      setError(p.error.message)
      setLoaded(true)
      return
    }
    setProfile(p.data)

    if (p.data) {
      setSbaWeight(String(p.data.sba_weight))
      setExamMax(String(p.data.exam_max))

      const c = await supabase
        .from('assessment_components').select('*')
        .eq('profile_id', p.data.id)
        .order('sort_order').order('created_at')
      const b = await supabase
        .from('grade_bands').select('*')
        .eq('profile_id', p.data.id)
        .order('min_score', { ascending: false })

      if (c.error) setError(c.error.message); else setComponents(c.data)
      if (b.error) setError(b.error.message); else setBands(b.data)
    }
    setLoaded(true)
  }, [school])

  useEffect(() => { loadAll() }, [loadAll])

  if (loading) return <p>Loading...</p>
  if (!user) return <Navigate to="/login" replace />
  if (!isOwner) return <Navigate to="/dashboard" replace />

  function clearMessages() {
    setMessage('')
    setError('')
  }

  async function createStandard() {
    clearMessages()
    setBusy(true)
    const { error: rpcError } = await supabase.rpc('create_default_assessment_profile', {
      p_school_id: school.id,
    })
    setBusy(false)
    if (rpcError) {
      setError(rpcError.message)
      return
    }
    setMessage('Starting setup created. Please check every value and edit it to match your school.')
    loadAll()
  }

  async function saveWeighting(event) {
    event.preventDefault()
    clearMessages()

    const sba = Number(sbaWeight)
    const max = Number(examMax)
    if (sbaWeight === '' || isNaN(sba) || sba < 0 || sba > 100) {
      setError('SBA weighting must be a number from 0 to 100.')
      return
    }
    if (!(max > 0)) {
      setError('The examination maximum must be above zero.')
      return
    }

    setBusy(true)
    const { error: updateError } = await supabase
      .from('assessment_profiles')
      .update({ sba_weight: sba, exam_weight: 100 - sba, exam_max: max })
      .eq('id', profile.id)
    setBusy(false)

    if (updateError) {
      setError(updateError.message)
      return
    }
    setMessage('Weighting saved.')
    loadAll()
  }

  async function addComponent(event) {
    event.preventDefault()
    clearMessages()

    const name = newName.trim()
    const max = Number(newMax)
    if (!name) {
      setError('Please type a name, for example CAT 5 or Project.')
      return
    }
    if (!(max > 0)) {
      setError('The maximum mark must be above zero.')
      return
    }

    setBusy(true)
    const { error: insertError } = await supabase.from('assessment_components').insert({
      school_id: school.id,
      profile_id: profile.id,
      name,
      max_mark: max,
      sort_order: components.length + 1,
    })
    setBusy(false)

    if (insertError) {
      setError(insertError.code === '23505' ? 'A component with that name already exists.' : insertError.message)
      return
    }
    setNewName('')
    setNewMax('')
    setMessage(name + ' added.')
    loadAll()
  }

  async function addSampleBands() {
    clearMessages()
    if (!window.confirm('Add a SAMPLE grading scale (A to F)? You must edit it to match your school’s approved scale.')) return
    setBusy(true)
    const { error: rpcError } = await supabase.rpc('seed_sample_grade_bands', { p_profile_id: profile.id })
    setBusy(false)
    if (rpcError) {
      setError(rpcError.message)
      return
    }
    setMessage('Sample scale added. Please edit it to match your school.')
    loadAll()
  }

  async function addBand(event) {
    event.preventDefault()
    clearMessages()

    const grade = bandGrade.trim()
    const min = Number(bandMin)
    if (!grade) {
      setError('Please type a grade or level name.')
      return
    }
    if (bandMin === '' || isNaN(min) || min < 0 || min > 100) {
      setError('The minimum score must be a number from 0 to 100.')
      return
    }

    setBusy(true)
    const { error: insertError } = await supabase.from('grade_bands').insert({
      school_id: school.id,
      profile_id: profile.id,
      grade,
      min_score: min,
      remark: bandRemark.trim() || null,
    })
    setBusy(false)

    if (insertError) {
      setError(insertError.code === '23505' ? 'Another grade already starts at that score.' : insertError.message)
      return
    }
    setBandGrade('')
    setBandMin('')
    setBandRemark('')
    setMessage('Grade added.')
    loadAll()
  }

  async function deleteBand(band) {
    clearMessages()
    if (!window.confirm('Delete grade ' + band.grade + '?')) return
    const { error: deleteError } = await supabase.from('grade_bands').delete().eq('id', band.id)
    if (deleteError) {
      setError(deleteError.message)
      return
    }
    loadAll()
  }

  function rangeText(index) {
    const min = bands[index].min_score
    if (index === 0) return min + ' and above'
    return min + ' to below ' + bands[index - 1].min_score
  }

  const activeComps = components.filter((c) => c.is_active)
  const sbaTotal = activeComps.reduce((sum, c) => sum + Number(c.max_mark), 0)
  const hasZeroBand = bands.some((b) => Number(b.min_score) === 0)

  const previewSba = profile ? (0.76 * Number(profile.sba_weight)).toFixed(2) : '0'
  const previewExam = profile ? (0.82 * Number(profile.exam_weight)).toFixed(2) : '0'
  const previewTotal = profile
    ? (0.76 * Number(profile.sba_weight) + 0.82 * Number(profile.exam_weight)).toFixed(2)
    : '0'

  return (
    <div>
      <p><Link to="/dashboard">← Back to dashboard</Link></p>

      <div className="card">
        <h2>Assessment Setup</h2>
        <p className="muted">
          {school.name}. Set how SBA and examination marks are combined. Please
          confirm the values below with your school’s approved assessment practice.
        </p>
        {message && <p className="success">{message}</p>}
        {error && <p className="error">{error}</p>}
      </div>

      {loaded && !profile && (
        <div className="card" style={{ marginTop: 16 }}>
          <h3>No assessment setup yet</h3>
          <p className="muted">
            This creates a starting setup: 50% SBA, 50% examination (out of 100),
            and four CATs of 25 marks each. You can change everything afterwards.
          </p>
          <button className="btn btn-primary" disabled={busy} onClick={createStandard}>
            Create starting setup
          </button>
        </div>
      )}

      {profile && (
        <>
          <div className="card" style={{ marginTop: 16 }}>
            <h3>1. Weighting</h3>
            <form onSubmit={saveWeighting} className="term-grid">
              <label>SBA weighting (%)
                <input type="number" min="0" max="100" value={sbaWeight} onChange={(e) => setSbaWeight(e.target.value)} />
              </label>
              <label>Examination weighting (%)
                <input type="number" value={sbaWeight === '' || isNaN(Number(sbaWeight)) ? '' : 100 - Number(sbaWeight)} disabled />
              </label>
              <label>Examination is entered out of
                <input type="number" min="1" value={examMax} onChange={(e) => setExamMax(e.target.value)} />
              </label>
              <div style={{ display: 'flex', alignItems: 'flex-end' }}>
                <button type="submit" className="btn btn-primary" disabled={busy}>Save weighting</button>
              </div>
            </form>
            <p className="muted">
              Example: a learner with 76% of the SBA marks and 82% of the exam marks gets
              {' '}{previewSba} + {previewExam} = <strong>{previewTotal} out of 100</strong>.
            </p>
          </div>

          <div className="card" style={{ marginTop: 16 }}>
            <h3>2. SBA components (CATs and others)</h3>
            <p className="muted">
              Total SBA marks available: <strong>{sbaTotal}</strong>. Teachers enter raw marks for each
              component, and the system converts the total proportionally to {profile.sba_weight}.
              The total does not have to be 100.
            </p>

            {components.length === 0 && <p className="muted">No components yet.</p>}
            {components.map((c) => (
              <ComponentRow
                key={c.id + c.name + c.max_mark + c.is_active}
                comp={c}
                onDone={loadAll}
                setMessage={setMessage}
                setError={setError}
              />
            ))}

            <form onSubmit={addComponent} className="inline-form">
              <input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="New component, e.g. CAT 5" />
              <input type="number" min="1" value={newMax} onChange={(e) => setNewMax(e.target.value)} placeholder="Maximum mark" />
              <button type="submit" className="btn btn-primary" disabled={busy}>Add component</button>
            </form>
            <p className="muted">
              Later, once marks have been entered, changing a maximum mark will be restricted
              so existing marks stay correct. Set these up before teachers start.
            </p>
          </div>

          <div className="card" style={{ marginTop: 16 }}>
            <h3>3. Grading scale / proficiency levels</h3>
            <p className="muted">
              Type the lowest score for each grade. A score gets the highest grade it reaches.
              You can use letters or proficiency names, whichever your school uses.
            </p>

            {bands.length === 0 && (
              <button className="btn btn-light" disabled={busy} onClick={addSampleBands}>
                Add a sample scale (A to F), then edit it
              </button>
            )}

            {bands.length > 0 && (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr><th>Grade</th><th>Score range</th><th>Remark</th><th></th></tr>
                  </thead>
                  <tbody>
                    {bands.map((b, index) => (
                      <tr key={b.id}>
                        <td><strong>{b.grade}</strong></td>
                        <td>{rangeText(index)}</td>
                        <td>{b.remark || '-'}</td>
                        <td><button className="btn-small" onClick={() => deleteBand(b)}>Delete</button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {bands.length > 0 && !hasZeroBand && (
              <p className="error" style={{ marginTop: 12 }}>
                Add a grade that starts at 0, so every score receives a grade.
              </p>
            )}

            <form onSubmit={addBand} className="inline-form">
              <input value={bandGrade} onChange={(e) => setBandGrade(e.target.value)} placeholder="Grade or level" />
              <input type="number" min="0" max="100" step="any" value={bandMin} onChange={(e) => setBandMin(e.target.value)} placeholder="Lowest score" />
              <input value={bandRemark} onChange={(e) => setBandRemark(e.target.value)} placeholder="Remark (optional)" />
              <button type="submit" className="btn btn-primary" disabled={busy}>Add grade</button>
            </form>
            <p className="muted">
              The sample scale is only a starting point. Please check it against your school’s
              approved grading before using it on real report cards.
            </p>
          </div>
        </>
      )}
    </div>
  )
}