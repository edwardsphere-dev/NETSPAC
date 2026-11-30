import { useState } from 'react'
import { Navigate, Link } from 'react-router-dom'
import { supabase } from '../lib/supabase.js'
import { useAuth } from '../context/AuthContext.jsx'

export default function Profile() {
  const { user, profile, school, isOwner, loading, refresh } = useAuth()

  const [name, setName] = useState(profile?.full_name || '')
  const [phone, setPhone] = useState(profile?.phone || '')
  const [pw1, setPw1] = useState('')
  const [pw2, setPw2] = useState('')

  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [pwMessage, setPwMessage] = useState('')
  const [pwError, setPwError] = useState('')
  const [busy, setBusy] = useState(false)
  const [uploading, setUploading] = useState(false)

  if (loading) return <p>Loading...</p>
  if (!user) return <Navigate to="/login" replace />

  const avatarUrl = profile?.avatar_path
    ? supabase.storage.from('avatars').getPublicUrl(profile.avatar_path).data.publicUrl
    : ''

  async function saveDetails(event) {
    event.preventDefault()
    setMessage('')
    setError('')
    if (!name.trim()) {
      setError('Please type your full name.')
      return
    }
    setBusy(true)
    const { error: updateError } = await supabase
      .from('profiles')
      .update({ full_name: name.trim(), phone: phone.trim() || null })
      .eq('id', user.id)
    setBusy(false)
    if (updateError) {
      setError(updateError.message)
      return
    }
    await refresh()
    setMessage('Profile saved.')
  }

  async function uploadAvatar(event) {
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
    const path = user.id + '/avatar-' + Date.now() + '.' + ext

    setUploading(true)
    const { error: uploadError } = await supabase.storage
      .from('avatars')
      .upload(path, file, { contentType: file.type })
    if (uploadError) {
      setUploading(false)
      setError(uploadError.message)
      return
    }

    const { error: updateError } = await supabase
      .from('profiles').update({ avatar_path: path }).eq('id', user.id)
    if (updateError) {
      setUploading(false)
      setError(updateError.message)
      return
    }

    if (profile?.avatar_path) {
      await supabase.storage.from('avatars').remove([profile.avatar_path])
    }
    setUploading(false)
    await refresh()
    setMessage('Picture updated.')
  }

  async function removeAvatar() {
    if (!window.confirm('Remove your profile picture?')) return
    setMessage('')
    setError('')
    const { error: updateError } = await supabase
      .from('profiles').update({ avatar_path: null }).eq('id', user.id)
    if (updateError) {
      setError(updateError.message)
      return
    }
    await supabase.storage.from('avatars').remove([profile.avatar_path])
    await refresh()
    setMessage('Picture removed.')
  }

  async function changePassword(event) {
    event.preventDefault()
    setPwMessage('')
    setPwError('')
    if (pw1.length < 8) {
      setPwError('The new password must be at least 8 characters.')
      return
    }
    if (pw1 !== pw2) {
      setPwError('The two passwords do not match.')
      return
    }
    setBusy(true)
    const { error: pwErr } = await supabase.auth.updateUser({ password: pw1 })
    setBusy(false)
    if (pwErr) {
      setPwError(pwErr.message)
      return
    }
    setPw1('')
    setPw2('')
    setPwMessage('Password changed.')
  }

  const initial = (profile?.full_name || '?').charAt(0).toUpperCase()

  return (
    <div>
      <p><Link to="/dashboard">← Back to dashboard</Link></p>

      <div className="card page-card" style={{ margin: '0 auto' }}>
        <h2>My Profile</h2>
        <p className="muted">
          {user.email}
          {school ? ' · ' + school.name + ' · ' + (isOwner ? 'Headmaster' : 'Teacher') : ''}
        </p>

        <div className="avatar-row">
          {avatarUrl ? (
            <img src={avatarUrl} alt="Profile" className="avatar-big" />
          ) : (
            <div className="avatar-big avatar-letter">{initial}</div>
          )}
          <div>
            <label className="btn btn-light file-btn">
              {uploading ? 'Uploading...' : avatarUrl ? 'Change picture' : 'Upload picture'}
              <input type="file" accept="image/png,image/jpeg,image/webp" onChange={uploadAvatar} disabled={uploading} hidden />
            </label>{' '}
            {avatarUrl && <button type="button" className="btn btn-light" onClick={removeAvatar}>Remove</button>}
            <p className="muted" style={{ margin: '6px 0 0' }}>PNG, JPG or WebP, under 2 MB.</p>
          </div>
        </div>

        <form onSubmit={saveDetails} className="form">
          <h3 className="form-section">My details</h3>
          <label>Full name
            <input value={name} onChange={(e) => setName(e.target.value)} required />
          </label>
          <label>Phone number
            <input value={phone} onChange={(e) => setPhone(e.target.value)} />
          </label>
          {message && <p className="success">{message}</p>}
          {error && <p className="error">{error}</p>}
          <button type="submit" className="btn btn-primary" disabled={busy}>Save profile</button>
        </form>

        <form onSubmit={changePassword} className="form">
          <h3 className="form-section">Change password</h3>
          <label>New password (at least 8 characters)
            <input type="password" value={pw1} onChange={(e) => setPw1(e.target.value)} />
          </label>
          <label>Type the new password again
            <input type="password" value={pw2} onChange={(e) => setPw2(e.target.value)} />
          </label>
          {pwMessage && <p className="success">{pwMessage}</p>}
          {pwError && <p className="error">{pwError}</p>}
          <button type="submit" className="btn btn-primary" disabled={busy}>Change password</button>
        </form>
      </div>
    </div>
  )
}