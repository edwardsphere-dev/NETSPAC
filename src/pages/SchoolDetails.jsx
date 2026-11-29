import { useState } from 'react'
import { Navigate, Link } from 'react-router-dom'
import { supabase } from '../lib/supabase.js'
import { useAuth } from '../context/AuthContext.jsx'

export default function SchoolDetails() {
  const { user, school, isOwner, loading, refresh } = useAuth()

  const [form, setForm] = useState({
    name: school?.name || '',
    location: school?.location || '',
    level: school?.level || 'primary',
    contact_phone: school?.contact_phone || '',
    contact_email: school?.contact_email || '',
  })
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  if (loading) return <p>Loading...</p>
  if (!user) return <Navigate to="/login" replace />
  if (!isOwner) return <Navigate to="/dashboard" replace />

  function update(event) {
    setForm({ ...form, [event.target.name]: event.target.value })
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setMessage('')
    setError('')

    if (!form.name.trim() || !form.location.trim()) {
      setError('School name and location are required.')
      return
    }

    setSaving(true)
    const { error: updateError } = await supabase
      .from('schools')
      .update({
        name: form.name.trim(),
        location: form.location.trim(),
        level: form.level,
        contact_phone: form.contact_phone.trim() || null,
        contact_email: form.contact_email.trim() || null,
      })
      .eq('id', school.id)
    setSaving(false)

    if (updateError) {
      setError(updateError.message)
      return
    }

    await refresh()
    setMessage('School details saved.')
  }

  return (
    <div>
      <p><Link to="/dashboard">← Back to dashboard</Link></p>

      <div className="card page-card" style={{ margin: '0 auto' }}>
        <h2>School Details</h2>

        <form onSubmit={handleSubmit} className="form">
          <label>School name
            <input name="name" value={form.name} onChange={update} required />
          </label>

          <label>School location
            <input name="location" value={form.location} onChange={update} required />
          </label>

          <label>School level
            <select name="level" value={form.level} onChange={update}>
              <option value="primary">Primary</option>
              <option value="jhs">JHS</option>
              <option value="both">Primary and JHS</option>
            </select>
          </label>
          <p className="muted" style={{ margin: 0 }}>
            Changing the level does not delete existing classes. Deactivate
            unwanted classes in School Setup.
          </p>

          <label>School phone
            <input name="contact_phone" value={form.contact_phone} onChange={update} />
          </label>

          <label>School email
            <input type="email" name="contact_email" value={form.contact_email} onChange={update} />
          </label>

          {message && <p className="success">{message}</p>}
          {error && <p className="error">{error}</p>}

          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? 'Saving...' : 'Save changes'}
          </button>
        </form>
      </div>
    </div>
  )
}