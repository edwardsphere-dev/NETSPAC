import { useEffect, useState } from 'react'
import { Navigate, Link } from 'react-router-dom'
import { supabase } from '../lib/supabase.js'
import { useAuth } from '../context/AuthContext.jsx'

export default function MyClass() {
  const { user, school, loading } = useAuth()
  const [state, setState] = useState('checking') // 'checking', 'yes' or 'no'

  useEffect(() => {
    async function check() {
      if (!user || !school) return
      const { data, error } = await supabase
        .from('class_teacher_assignments')
        .select('id')
        .eq('school_id', school.id)
        .eq('user_id', user.id)
        .eq('status', 'active')
        .limit(1)
      if (error) {
        setState('no')
        return
      }
      setState((data || []).length > 0 ? 'yes' : 'no')
    }
    check()
  }, [user, school])

  if (loading) return <p>Loading...</p>
  if (!user) return <Navigate to="/login" replace />
  if (!school) return <Navigate to="/dashboard" replace />
  if (state === 'checking') return <p>Loading...</p>
  if (state === 'yes') return <Navigate to="/learners" replace />

  return (
    <div className="card page-card">
      <h2>My Class Learners</h2>
      <p>
        You are not a class teacher yet. Learners are added and managed by the
        class teacher of each class.
      </p>
      <p className="muted">
        Register as the class teacher of your class first. Then this button will
        open your class so you can add your learners.
      </p>
      <Link to="/class-teacher" className="btn btn-primary">Register as class teacher</Link>
    </div>
  )
}