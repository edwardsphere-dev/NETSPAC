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
  const [notes, setNotes] = useState([])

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

    const { data: n } = await supabase
      .from('notifications')
      .select('*')
      .eq('user_id', user.id)
      .eq('is_read', false)
      .order('created_at', { ascending: false })
      .limit(10)
    setNotes(n || [])
  }, [school, user])

  useEffect(() => {
    load()
  }, [load])

  async function dismiss(id) {
    await supabase.from('notifications').update({ is_read: true }).eq('id', id)
    load()
  }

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
      {notes.map((n) => (
        <div key={n.id} className="note">
          <div>
            <strong>{n.title}</strong>
            {n.body && <div className="muted">{n.body}</div>}
          </div>
          <button className="btn-small" onClick={() => dismiss(n.id)}>Dismiss</button>
        </div>
      ))}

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

      <div className="cards">
        <div className="card">
          <h3>My Class Teacher Role</h3>
          {myRoles.length > 0 ? (
            <p>You are class teacher of <strong>{myRoles.map((r) => r.classes?.name).join(', ')}</strong>.</p>
          ) : (
            <p className="muted">You are not a class teacher.</p>
          )}
          <Link to="/class-teacher" className="btn btn-light">
            {myRoles.length > 0 ? 'View role' : 'Register as class teacher'}
          </Link>
        </div>
        <div className="card">
          <h3>Marks Registers</h3>
          <p className="muted">Open a register, enter marks, save drafts, submit, then print.</p>
          <Link to="/marks" className="btn btn-primary">Open Marks Registers</Link>
        </div>
        <div className="card">
          <h3>Class Teacher Workspace</h3>
          <p className="muted">Attendance, remarks and subject submission progress.</p>
          <Link to="/class-workspace" className="btn btn-primary">Open Workspace</Link>
        </div>
        <div className="card">
          <h3>Class Broadsheet</h3>
          <p className="muted">All subject results, totals and positions for a class.</p>
          <Link to="/broadsheet" className="btn btn-primary">Open Broadsheet</Link>
        </div>
        <div className="card">
          <h3>Report Cards</h3>
          <p className="muted">Preview and print terminal reports for a class.</p>
          <Link to="/report-cards" className="btn btn-primary">Open Report Cards</Link>
        </div>
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <h3>Learner Register</h3>
        <p className="muted">
          Class teachers add and manage the learners of their own class.
          Everyone can view learners.
        </p>
        <Link to="/learners" className="btn btn-primary">Open Learner Register</Link>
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

      {isOwner && (
        <div className="card" style={{ marginTop: 16 }}>
          <h3>School management</h3>
          <p className="muted">Set up your school before teachers start entering marks.</p>
          <div className="term-buttons">
            <Link to="/school-setup" className="btn btn-primary">Classes &amp; Subjects</Link>
            <Link to="/academic-calendar" className="btn btn-primary">Academic Calendar</Link>
            <Link to="/class-teacher-assignments" className="btn btn-primary">Class Teacher Assignments</Link>
            <Link to="/assessment-setup" className="btn btn-primary">Assessment Setup</Link>
            <Link to="/headteacher-remarks" className="btn btn-primary">Headteacher Remarks</Link>
            <Link to="/school-details" className="btn btn-light">School Details</Link>
          </div>
        </div>
      )}
    </div>
  )
}