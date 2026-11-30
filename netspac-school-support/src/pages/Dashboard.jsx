import { useEffect, useState, useCallback } from 'react'
import { Navigate, useLocation, Link } from 'react-router-dom'
import { supabase } from '../lib/supabase.js'
import { useAuth } from '../context/AuthContext.jsx'

export default function Dashboard() {
  const { user, profile, school, isOwner, loading } = useAuth()
  const location = useLocation()
  const newCode = location.state?.newCode

  const [myAssignments, setMyAssignments] = useState([])
  const [currentTerm, setCurrentTerm] = useState(null)
  const [classTeachers, setClassTeachers] = useState([])

  const load = useCallback(async () => {
    if (!school || !user) return

    const { data } = await supabase
      .from('teacher_assignments')
      .select('id, classes(name, sort_order), subjects(name)')
      .eq('school_id', school.id)
      .eq('user_id', user.id)
    setMyAssignments(data || [])

    const { data: term } = await supabase
      .from('terms')
      .select('name, academic_years(name)')
      .eq('school_id', school.id)
      .eq('is_current', true)
      .maybeSingle()
    setCurrentTerm(term)

    const { data: ct } = await supabase
      .from('class_teacher_assignments')
      .select('id, user_id, classes(name, sort_order), profiles(full_name)')
      .eq('school_id', school.id)
      .eq('status', 'active')
    setClassTeachers(ct || [])
  }, [school, user])

  useEffect(() => { load() }, [load])

  if (loading) return <p>Loading...</p>
  if (!user) return <Navigate to="/login" replace />

  if (!school) {
    return (
      <div className="card page-card">
        <h2>Welcome, {profile?.full_name || 'teacher'}</h2>
        <p>You are not part of a school yet.</p>
        <Link to="/join-school" className="btn btn-primary">Join a School</Link>
      </div>
    )
  }

  const grouped = {}
  myAssignments.forEach((a) => {
    const name = a.classes?.name || 'Class'
    if (!grouped[name]) grouped[name] = { order: a.classes?.sort_order ?? 0, subjects: [] }
    grouped[name].subjects.push(a.subjects?.name || 'Subject')
  })
  const groupList = Object.entries(grouped).sort((a, b) => a[1].order - b[1].order)

  const myRoles = classTeachers.filter((r) => r.user_id === user.id)
  const sortedClassTeachers = [...classTeachers].sort(
    (a, b) => (a.classes?.sort_order ?? 0) - (b.classes?.sort_order ?? 0)
  )

  return (
    <div>
      <div className="card">
        <h2>Welcome, {profile?.full_name}</h2>
        <p className="muted">{school.name} · {school.location}</p>
        <span className="badge">{isOwner ? 'Headmaster' : 'Teacher'}</span>{' '}
        {myRoles.length > 0 && <span className="badge badge-info">Class Teacher</span>}{' '}
        {currentTerm && (
          <span className="badge badge-info">
            {currentTerm.academic_years?.name} · {currentTerm.name}
          </span>
        )}
        <p className="muted" style={{ marginBottom: 0 }}>
          Tap <strong>☰ Menu</strong> at the top right to open any feature.
        </p>
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <h3>My Subjects</h3>
        {groupList.length === 0 ? (
          <p className="muted">You have not chosen the classes and subjects you teach yet.</p>
        ) : (
          groupList.map(([className, info]) => (
            <div key={className} className="assign-group">
              <strong>{className}</strong>
              <div className="chip-row">
                {info.subjects.sort().map((s) => (
                  <span key={s} className="chip">{s}</span>
                ))}
              </div>
            </div>
          ))
        )}
        <Link to="/my-subjects" className="btn btn-primary" style={{ marginTop: 8 }}>
          {groupList.length === 0 ? 'Choose my classes and subjects' : 'Change my classes and subjects'}
        </Link>
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <h3>Class Teachers</h3>
        {sortedClassTeachers.length === 0 ? (
          <p className="muted">No class teachers have been registered yet.</p>
        ) : (
          <ul className="item-list">
            {sortedClassTeachers.map((r) => (
              <li key={r.id} className="item">
                <span><strong>{r.classes?.name}</strong></span>
                <span>{r.profiles?.full_name}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {isOwner && (
        <div className="card" style={{ marginTop: 16 }}>
          <h3>School joining code</h3>
          {newCode && <p className="success">Your school was created successfully.</p>}
          <p className="code-box">{school.joining_code}</p>
          <p className="muted">
            Share this code with your teachers on WhatsApp. They use it on the
            "Join a School" page.
            {!school.joining_code_active && ' (Code is currently disabled.)'}
          </p>
        </div>
      )}
    </div>
  )
}