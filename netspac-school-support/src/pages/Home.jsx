import { Link, Navigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'
import ReportPreview from '../components/ReportPreview.jsx'
import PeopleIllustration from '../components/PeopleIllustration.jsx'

export default function Home() {
  const { user, loading } = useAuth()

  if (loading) return <p>Loading...</p>
  if (user) return <Navigate to="/dashboard" replace />

  return (
    <div>
      <section className="hero">
        <h1>Terminal reports, without the stress.</h1>
        <p>
          Netspac School Support helps Ghanaian Primary and JHS teachers enter
          SBA and examination marks, calculate scores automatically, and
          prepare accurate report cards.
        </p>
        <div className="hero-buttons">
          <Link to="/register-school" className="btn btn-primary">Register Your School</Link>
          <Link to="/join-school" className="btn btn-light">I'm a Teacher: Join a School</Link>
          <Link to="/login" className="btn btn-light">Login</Link>
        </div>
      </section>

      <section className="home-visuals">
        <figure className="visual-card">
          <ReportPreview />
          <figcaption>Your school’s own report card, printed in one click</figcaption>
        </figure>
        <figure className="visual-card">
          <PeopleIllustration />
          <figcaption>Teachers and learners, working together</figcaption>
        </figure>
      </section>

      <section className="cards">
        <div className="card">
          <h3>Teachers enter marks</h3>
          <p>Choose a class and subject, type the marks, and the system does the calculations.</p>
        </div>
        <div className="card">
          <h3>Class teachers stay in control</h3>
          <p>Manage your own learners, track submissions, and prepare reports.</p>
        </div>
        <div className="card">
          <h3>Headmasters manage the school</h3>
          <p>Share one joining code, set up classes, and manage assignments.</p>
        </div>
      </section>
    </div>
  )
}