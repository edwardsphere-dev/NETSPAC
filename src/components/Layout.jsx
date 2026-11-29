import { useState } from 'react'
import { NavLink, Outlet, Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'

export default function Layout() {
  const [menuOpen, setMenuOpen] = useState(false)
  const closeMenu = () => setMenuOpen(false)
  const { user, signOut } = useAuth()
  const navigate = useNavigate()

  async function handleLogout() {
    closeMenu()
    await signOut()
    navigate('/')
  }

  return (
    <div className="app">
      <header className="header">
        <div className="header-inner">
          <Link to={user ? '/dashboard' : '/'} className="brand" onClick={closeMenu}>
            <span className="logo">N</span>
            <span className="brand-text">
              <strong>Netspac School Support</strong>
              <small>SBA &amp; Report Assistant</small>
            </span>
          </Link>

          <button
            className="menu-button"
            onClick={() => setMenuOpen(!menuOpen)}
            aria-label="Toggle menu"
          >
            ☰
          </button>

          <nav className={menuOpen ? 'nav open' : 'nav'}>
            {user ? (
              <>
                <NavLink to="/dashboard" onClick={closeMenu}>Dashboard</NavLink>
                <button className="nav-logout" onClick={handleLogout}>Logout</button>
              </>
            ) : (
              <>
                <NavLink to="/" end onClick={closeMenu}>Home</NavLink>
                <NavLink to="/login" onClick={closeMenu}>Login</NavLink>
                <NavLink to="/join-school" onClick={closeMenu}>Join a School</NavLink>
                <NavLink to="/register-school" className="nav-cta" onClick={closeMenu}>
                  Register School
                </NavLink>
              </>
            )}
          </nav>
        </div>
      </header>

      <main className="main">
        <Outlet />
      </main>

      <footer className="footer">
        © {new Date().getFullYear()} Netspac School Support · SBA &amp; Report Assistant
      </footer>
    </div>
  )
}
