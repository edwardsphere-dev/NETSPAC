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
    header_top: school?.header_top || '',
    header_bottom: school?.header_bottom || '',
  })
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)

  if (loading) return <p>Loading...</p>
  if (!user) return <Navigate to="/login" replace />
  if (!isOwner) return <Navigate to="/dashboard" replace />

  const logoUrl = school?.logo_path
    ? supabase.storage.from('school-logos').getPublicUrl(school.logo_path).data.publicUrl
    : ''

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
        header_top: form.header_top.trim() || null,
        header_bottom: form.header_bottom.trim() || null,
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

  async function uploadLogo(event) {
    const file = event.target.files[0]
    event.target.value = ''
    if (!file) return
    setMessage('')
    setError('')

    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setError('Please choose a PNG, JPG or WebP picture.')
      return
    }
    if (file.size > 2 * 1024 * 1024) {
      setError('The picture is too big. Please use one under 2 MB.')
      return
    }

    const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg'
    const path = school.id + '/logo-' + Date.now() + '.' + ext

    setUploading(true)
    const { error: uploadError } = await supabase.storage
      .from('school-logos')
      .upload(path, file, { contentType: file.type })

    if (uploadError) {
      setUploading(false)
      setError(uploadError.message)
      return
    }

    const { error: updateError } = await supabase
      .from('schools').update({ logo_path: path }).eq('id', school.id)

    if (updateError) {
      setUploading(false)
      setError(updateError.message)
      return
    }

    if (school.logo_path) {
      await supabase.storage.from('school-logos').remove([school.logo_path])
    }

    setUploading(false)
    await refresh()
    setMessage('Logo uploaded. It will appear on report cards.')
  }

  async function removeLogo() {
    if (!window.confirm('Remove the school logo?')) return
    setMessage('')
    setError('')
    const { error: updateError } = await supabase
      .from('schools').update({ logo_path: null }).eq('id', school.id)
    if (updateError) {
      setError(updateError.message)
      return
    }
    await supabase.storage.from('school-logos').remove([school.logo_path])
    await refresh()
    setMessage('Logo removed.')
  }

  return (
    <div>
      <p><Link to="/dashboard">← Back to dashboard</Link></p>

      <div className="card page-card" style={{ margin: '0 auto' }}>
        <h2>School Details</h2>

        <h3 className="form-section">School logo</h3>
        {logoUrl ? (
          <div>
            <img src={logoUrl} alt="School logo" style={{ maxWidth: 120, maxHeight: 120, display: 'block', marginBottom: 10 }} />
            <button type="button" className="btn btn-light" onClick={removeLogo}>Remove logo</button>
          </div>
        ) : (
          <p className="muted">No logo yet. Use a clear square picture with a plain or transparent background.</p>
        )}
        <label className="form-label">
          {logoUrl ? 'Replace logo' : 'Upload logo'} (PNG, JPG or WebP, under 2 MB)
          <input type="file" accept="image/png,image/jpeg,image/webp" onChange={uploadLogo} disabled={uploading} />
        </label>
        {uploading && <p className="muted">Uploading...</p>}

        <form onSubmit={handleSubmit} className="form">
          <h3 className="form-section">School information</h3>

          <label>School name
            <input name="name" value={form.name} onChange={update} required />
          </label>

          <label>School location / address
            <input name="location" value={form.location} onChange={update} placeholder="e.g. P. O. Box 50, Akrokerri Adansi" required />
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

          <h3 className="form-section">Report card heading</h3>
          <p className="muted" style={{ margin: 0 }}>
            These lines are printed above and below the school name. Type exactly what
            your school uses, or leave them empty.
          </p>

          <label>Line above the school name
            <input name="header_top" value={form.header_top} onChange={update} placeholder="e.g. GHANA EDUCATION SERVICE" />
          </label>

          <label>Line below the school name
            <input name="header_bottom" value={form.header_bottom} onChange={update} placeholder="e.g. JUNIOR HIGH SCHOOL" />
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