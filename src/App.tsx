import { BrowserRouter as Router, Routes, Route } from 'react-router-dom'
import LoginPage from './pages/LoginPage'
import RegisterPage from './pages/RegisterPage'
import DashboardPage from './pages/DashboardPage'
import ProjectsPage from './pages/ProjectsPage'
import InvitationsPage from './pages/InvitationsPage'
import TeamPage from './pages/TeamPage'
import ProjectDetailsPage from './pages/ProjectDetailsPage'
import VerifyEmailPage from './pages/VerifyEmailPage'
import ProfilePage from './pages/ProfilePage'
import MyTasksPage from './pages/MyTasksPage'
import TimelinePage from './pages/TimelinePage'

function App() {
  return (
    <Router>
      <Routes>
        <Route path="/" element={<DashboardPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/verify-email" element={<VerifyEmailPage />} />
        <Route path="/projects" element={<ProjectsPage />} />
        <Route path="/projects/:projectId" element={<ProjectDetailsPage />} />
        <Route path="/invitations" element={<InvitationsPage />} />
        <Route path="/team" element={<TeamPage />} />
        <Route path="/profile" element={<ProfilePage />} />
        <Route path="/my-tasks" element={<MyTasksPage />} />
        <Route path="/timeline" element={<TimelinePage />} />
      </Routes>
    </Router>
  )
}

export default App
