import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase.js'
import { useAuth } from '../context/AuthContext.jsx'

export default function ResetPassword() {
  const { user, loading } = useAuth()
  const navigate = useNavigate()
  const [pw1, setPw1] = useState('')
  const [pw2, setPw2] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  if (loading) return <p>Loading...</p>

  if (!user) {
    return (
      <div className="card page-card">
        <h2>Reset password</h2>
        <p className="error">This reset link is invalid or has expired.</p>
        <Link to="/forgot-password" className="btn btn-primary">Send a new link</Link>
      </div>
    )
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    if (pw1.length < 8) {
      setError('The new password must be at least 8 characters.')
      return
    }
    if (pw1 !== pw2) {
      setError('The two passwords do not match.')
      return
    }
    setBusy(true)
    const { error: pwErr } = await supabase.auth.updateUser({ password: pw1 })
    setBusy(false)
    if (pwErr) {
      setError(pwErr.message)
      return
    }
    navigate('/dashboard')
  }

  return (
    <div className="card page-card">
      <h2>Choose a new password</h2>
      <form onSubmit={handleSubmit} className="form">
        <label>New password (at least 8 characters)
          <input type="password" value={pw1} onChange={(e) => setPw1(e.target.value)} required />
        </label>
        <label>Type it again
          <input type="password" value={pw2} onChange={(e) => setPw2(e.target.value)} required />
        </label>
        {error && <p className="error">{error}</p>}
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy ? 'Saving...' : 'Save new password'}
        </button>
      </form>
    </div>
  )
}