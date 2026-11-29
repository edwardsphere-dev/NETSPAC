import { useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { supabase } from '../lib/supabase.js'
import { useAuth } from '../context/AuthContext.jsx'

export default function RegisterSchool() {
  const navigate = useNavigate()
  const { refresh } = useAuth()

  const [form, setForm] = useState({
    schoolName: '',
    location: '',
    level: 'primary',
    schoolPhone: '',
    schoolEmail: '',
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

    if (form.password.length < 8) {
      setError('Password must be at least 8 characters.')
      return
    }

    setSaving(true)

    // Step 1: create the headmaster's account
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
        'Your account was created, but email confirmation is still turned on in Supabase. Turn it off (Authentication > Sign In / Providers > Email), then log in.'
      )
      setSaving(false)
      return
    }

    // Step 2: create the school (this also makes this person the headmaster)
    const { data: schoolData, error: schoolError } = await supabase.rpc('create_school', {
      p_name: form.schoolName,
      p_location: form.location,
      p_level: form.level,
      p_phone: form.schoolPhone || null,
      p_email: form.schoolEmail || null,
    })

    if (schoolError) {
      setError(schoolError.message)
      setSaving(false)
      return
    }

    await refresh()
    const code = schoolData?.[0]?.joining_code
    navigate('/dashboard', { state: { newCode: code } })
  }

  return (
    <div className="card page-card">
      <h2>Register Your School</h2>
      <p className="muted">
        Create the school account. You will become the headmaster and receive a
        joining code to share with your teachers.
      </p>

      <form onSubmit={handleSubmit} className="form">
        <h3 className="form-section">School details</h3>

        <label>School name
          <input name="schoolName" value={form.schoolName} onChange={update} required />
        </label>

        <label>School location
          <input name="location" value={form.location} onChange={update} placeholder="Town / District" required />
        </label>

        <label>School level
          <select name="level" value={form.level} onChange={update}>
            <option value="primary">Primary</option>
            <option value="jhs">JHS</option>
            <option value="both">Primary and JHS</option>
          </select>
        </label>

        <label>School phone (optional)
          <input name="schoolPhone" value={form.schoolPhone} onChange={update} />
        </label>

        <label>School email (optional)
          <input type="email" name="schoolEmail" value={form.schoolEmail} onChange={update} />
        </label>

        <h3 className="form-section">Headmaster account</h3>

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

        {error && <p className="error">{error}</p>}

        <button type="submit" className="btn btn-primary" disabled={saving}>
          {saving ? 'Creating school...' : 'Create School'}
        </button>

        <p className="muted">Already have an account? <Link to="/login">Log in</Link></p>
      </form>
    </div>
  )
}