import { useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase.js'

export default function ForgotPassword() {
  const [email, setEmail] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    setMessage('')
    setError('')
    setBusy(true)
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: window.location.origin + '/reset-password',
    })
    setBusy(false)
    if (resetError) {
      setError(resetError.message)
      return
    }
    setMessage('If that email has an account, a reset link has been sent. Please check your inbox and spam folder.')
  }

  return (
    <div className="card page-card">
      <h2>Forgot password</h2>
      <p className="muted">Type your account email. We will send you a link to choose a new password.</p>

      <form onSubmit={handleSubmit} className="form">
        <label>Email
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </label>
        {message && <p className="success">{message}</p>}
        {error && <p className="error">{error}</p>}
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy ? 'Sending...' : 'Send reset link'}
        </button>
        <p className="muted"><Link to="/login">← Back to login</Link></p>
      </form>
    </div>
  )
}