import { Routes, Route } from 'react-router-dom'
import Layout from './components/Layout.jsx'
import Home from './pages/Home.jsx'
import Login from './pages/Login.jsx'
import RegisterSchool from './pages/RegisterSchool.jsx'
import JoinSchool from './pages/JoinSchool.jsx'
import Dashboard from './pages/Dashboard.jsx'
import SchoolSetup from './pages/SchoolSetup.jsx'
import AcademicCalendar from './pages/AcademicCalendar.jsx'
import SchoolDetails from './pages/SchoolDetails.jsx'
import MySubjects from './pages/MySubjects.jsx'
import ClassTeacherRole from './pages/ClassTeacherRole.jsx'
import ClassTeacherAssignments from './pages/ClassTeacherAssignments.jsx'
import Learners from './pages/Learners.jsx'
import AssessmentSetup from './pages/AssessmentSetup.jsx'
import MarksRegister from './pages/MarksRegister.jsx'
import MarksPrint from './pages/MarksPrint.jsx'
import ClassWorkspace from './pages/ClassWorkspace.jsx'
import Broadsheet from './pages/Broadsheet.jsx'

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<Home />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register-school" element={<RegisterSchool />} />
        <Route path="/join-school" element={<JoinSchool />} />
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/school-setup" element={<SchoolSetup />} />
        <Route path="/academic-calendar" element={<AcademicCalendar />} />
        <Route path="/school-details" element={<SchoolDetails />} />
        <Route path="/my-subjects" element={<MySubjects />} />
        <Route path="/class-teacher" element={<ClassTeacherRole />} />
        <Route path="/class-teacher-assignments" element={<ClassTeacherAssignments />} />
        <Route path="/learners" element={<Learners />} />
        <Route path="/assessment-setup" element={<AssessmentSetup />} />
        <Route path="/marks" element={<MarksRegister />} />
        <Route path="/marks-print" element={<MarksPrint />} />
        <Route path="/class-workspace" element={<ClassWorkspace />} />
        <Route path="/broadsheet" element={<Broadsheet />} />
      </Route>
    </Routes>
  )
}