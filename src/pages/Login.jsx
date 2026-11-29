import { useState } from 'react'
import { useNavigate, Link, Navigate } from 'react-router-dom'
import { supabase } from '../lib/supabase.js'
import { useAuth } from '../context/AuthContext.jsx'

export default function Login() {
  const navigate = useNavigate()
  const { user, loading } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  // Already logged in? Go straight to the dashboard.
  if (!loading && user) return <Navigate to="/dashboard" replace />

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setSaving(true)

    const { error: loginError } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    })

    if (loginError) {
      setError('Wrong email or password. Please try again.')
      setSaving(false)
      return
    }

    navigate('/dashboard')
  }

  return (
    <div className="card page-card">
      <h2>Login</h2>
      <p className="muted">Welcome back to Netspac School Support.</p>

      <form onSubmit={handleSubmit} className="form">
        <label>Email
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </label>

        <label>Password
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        </label>

        {error && <p className="error">{error}</p>}

        <button type="submit" className="btn btn-primary" disabled={saving}>
          {saving ? 'Logging in...' : 'Login'}
        </button>

        <p className="muted">
          Teacher without a school? <Link to="/join-school">Join a school</Link><br />
          New school? <Link to="/register-school">Register your school</Link>
        </p>
      </form>
    </div>
  )
}