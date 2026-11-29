import { useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { supabase } from '../lib/supabase.js'
import { useAuth } from '../context/AuthContext.jsx'

export default function JoinSchool() {
  const navigate = useNavigate()
  const { user, refresh } = useAuth()

  const [form, setForm] = useState({
    code: '',
    fullName: '',
    phone: '',
    email: '',
    password: '',
  })
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  function update(event) {
    setForm({ ...form, [event.target.name]: event.target.value })
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setSaving(true)

    // If the teacher is not logged in yet, create their account first
    if (!user) {
      if (form.password.length < 8) {
        setError('Password must be at least 8 characters.')
        setSaving(false)
        return
      }

      const { data, error: signUpError } = await supabase.auth.signUp({
        email: form.email.trim(),
        password: form.password,
        options: { data: { full_name: form.fullName.trim(), phone: form.phone.trim() } },
      })

      if (signUpError) {
        setError(signUpError.message)
        setSaving(false)
        return
      }

      if (!data.session) {
        setError(
          'Account created, but email confirmation is still turned on in Supabase. Turn it off, then log in.'
        )
        setSaving(false)
        return
      }
    }

    // Join the school with the code
    const { error: joinError } = await supabase.rpc('join_school', { p_code: form.code })

    if (joinError) {
      setError(joinError.message)
      setSaving(false)
      return
    }

    await refresh()
    navigate('/dashboard')
  }

  return (
    <div className="card page-card">
      <h2>Join a School</h2>
      <p className="muted">
        Ask your headmaster for the school joining code (for example NET-4821).
      </p>

      <form onSubmit={handleSubmit} className="form">
        <label>School joining code
          <input name="code" value={form.code} onChange={update} placeholder="NET-0000" required />
        </label>

        {!user && (
          <>
            <h3 className="form-section">Create your teacher account</h3>

            <label>Your full name
              <input name="fullName" value={form.fullName} onChange={update} required />
            </label>

            <label>Your phone number
              <input name="phone" value={form.phone} onChange={update} />
            </label>

            <label>Your email
              <input type="email" name="email" value={form.email} onChange={update} required />
            </label>

            <label>Password (at least 8 characters)
              <input type="password" name="password" value={form.password} onChange={update} required />
            </label>
          </>
        )}

        {user && <p className="muted">You are logged in. Enter the code to join the school.</p>}

        {error && <p className="error">{error}</p>}

        <button type="submit" className="btn btn-primary" disabled={saving}>
          {saving ? 'Joining...' : 'Join School'}
        </button>

        {!user && <p className="muted">Already have an account? <Link to="/login">Log in first</Link></p>}
      </form>
    </div>
  )
}