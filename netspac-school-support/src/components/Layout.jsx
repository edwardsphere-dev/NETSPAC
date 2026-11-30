import { useState, useEffect } from 'react'
import { NavLink, Outlet, Link, useNavigate, useLocation } from 'react-router-dom'
import { supabase } from '../lib/supabase.js'
import { useAuth } from '../context/AuthContext.jsx'
import NotificationBell from './NotificationBell.jsx'

function Item({ to, children }) {
  return <Link to={to} className="menu-item">{children}</Link>
}

export default function Layout() {
  const [menuOpen, setMenuOpen] = useState(false)
  const [navOpen, setNavOpen] = useState(false)
  const { user, profile, school, isOwner, signOut } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()

  useEffect(() => {
    setMenuOpen(false)
    setNavOpen(false)
  }, [location.pathname])

  const avatarUrl = profile?.avatar_path
    ? supabase.storage.from('avatars').getPublicUrl(profile.avatar_path).data.publicUrl
    : ''
  const initial = (profile?.full_name || '?').charAt(0).toUpperCase()

  async function handleLogout() {
    setMenuOpen(false)
    await signOut()
    navigate('/')
  }

  return (
    <div className="app">
      <header className="header">
        <div className="header-inner">
          <Link to={user ? '/dashboard' : '/'} className="brand">
            <span className="logo">N</span>
            <span className="brand-text">
              <strong>Netspac School Support</strong>
              <small>SBA &amp; Report Assistant</small>
            </span>
          </Link>

          {user ? (
            <div className="header-right">
              {school && <NotificationBell />}
              <button className="menu-toggle" onClick={() => setMenuOpen(!menuOpen)}>
                {avatarUrl ? (
                  <img src={avatarUrl} alt="" className="avatar-small" />
                ) : (
                  <span className="avatar-small avatar-letter">{initial}</span>
                )}
                ☰ Menu
              </button>
            </div>
          ) : (
            <>
              <button className="menu-button" onClick={() => setNavOpen(!navOpen)} aria-label="Toggle menu">☰</button>
              <nav className={navOpen ? 'nav open' : 'nav'}>
                <NavLink to="/" end>Home</NavLink>
                <NavLink to="/login">Login</NavLink>
                <NavLink to="/join-school">Join a School</NavLink>
                <NavLink to="/register-school" className="nav-cta">Register School</NavLink>
              </nav>
            </>
          )}
        </div>
      </header>

      {user && menuOpen && (
        <>
          <div className="menu-backdrop" onClick={() => setMenuOpen(false)} />
          <div className="menu-panel">
            <Item to="/dashboard">🏠 Dashboard</Item>
            <Item to="/profile">👤 My Profile</Item>

            {school && (
              <>
                <Item to="/chat">💬 School Chat</Item>

                <div className="menu-title">Teaching</div>
                <Item to="/my-subjects">My Classes and Subjects</Item>
                <Item to="/marks">Marks Registers</Item>

                <div className="menu-title">Class teacher</div>
                <Item to="/class-teacher">Class Teacher Role</Item>
                <Item to="/learners">Learner Register</Item>
                <Item to="/class-workspace">Class Workspace</Item>
                <Item to="/broadsheet">Class Broadsheet</Item>
                <Item to="/report-cards">Report Cards</Item>

                {isOwner && (
                  <>
                    <div className="menu-title">School management</div>
                    <Item to="/school-setup">Classes and Subjects</Item>
                    <Item to="/academic-calendar">Academic Calendar</Item>
                    <Item to="/class-teacher-assignments">Class Teacher Assignments</Item>
                    <Item to="/assessment-setup">Assessment Setup</Item>
                    <Item to="/headteacher-remarks">Headteacher Remarks</Item>
                    <Item to="/school-details">School Details</Item>
                  </>
                )}
              </>
            )}

            <button className="menu-logout" onClick={handleLogout}>Logout</button>
          </div>
        </>
      )}

      <main className="main">
        <Outlet />
      </main>

      <footer className="footer">
        © {new Date().getFullYear()} Netspac School Support · SBA &amp; Report Assistant
      </footer>
    </div>
  )
}