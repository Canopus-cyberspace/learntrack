import { Navigate, Route, Routes } from 'react-router-dom'
import { lazy, Suspense, useEffect, useState } from 'react'
import LandingPage from './pages/LandingPage'
import LoginPage from './pages/LoginPage'
import { fetchMe } from './services/api'
import { brand } from './brand'
import { LogoMark } from './components/Logo'
import PointerAura from './components/ui/PointerAura'

const AppLayout = lazy(() => import('./pages/app/AppLayout'))
const DashboardPage = lazy(() => import('./pages/app/DashboardPage'))
const OverviewPage = lazy(() => import('./pages/app/OverviewPage'))
const CourseHubPage = lazy(() => import('./pages/app/CourseHubPage'))
const CourseLayout = lazy(() => import('./pages/app/CourseLayout'))
const ChatPage = lazy(() => import('./pages/app/ChatPage'))
const ProfilePage = lazy(() => import('./pages/app/ProfilePage'))
const ResourcesPage = lazy(() => import('./pages/app/ResourcesPage'))
const PathPage = lazy(() => import('./pages/app/PathPage'))
const TutorPage = lazy(() => import('./pages/app/TutorPage'))
const VideoStudioPage = lazy(() => import('./pages/app/VideoStudioPage'))
const EvaluationPage = lazy(() => import('./pages/app/EvaluationPage'))
const KnowledgePage = lazy(() => import('./pages/app/KnowledgePage'))
const EvidencePage = lazy(() => import('./pages/app/EvidencePage'))
const DocsExportPage = lazy(() => import('./pages/app/DocsExportPage'))
const MotionLabPage = lazy(() => import('./pages/MotionLabPage'))

function ProtectedRoute({ children, authed }) {
  if (!authed) return <Navigate to="/login" replace />
  return children
}

function AppRouteFallback() {
  return (
    <div className="obsidian-theme flex min-h-screen items-center justify-center">
      <div className="text-center">
        <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-brand-100 border-t-brand-500" />
        <p className="mt-3 text-xs font-semibold text-slate-400">正在打开学习空间…</p>
      </div>
    </div>
  )
}

export default function App() {
  const [profileTick, setProfileTick] = useState(0)
  const [authed, setAuthed] = useState(false)
  const [user, setUser] = useState(null)
  const [checking, setChecking] = useState(true)

  useEffect(() => {
    const token = localStorage.getItem('token')
    if (!token) {
      setChecking(false)
      return
    }
    fetchMe()
      .then((data) => {
        setUser(data)
        setAuthed(true)
      })
      .catch(() => {
        localStorage.removeItem('token')
        localStorage.removeItem('sessionId')
      })
      .finally(() => setChecking(false))
  }, [])

  const handleLogin = (data) => {
    localStorage.removeItem('sessionId')
    localStorage.setItem('token', data.token)
    localStorage.setItem('studentId', data.student_id)
    setUser({ student_id: data.student_id, username: data.username })
    setAuthed(true)
  }

  const handleLogout = () => {
    localStorage.removeItem('token')
    localStorage.removeItem('studentId')
    localStorage.removeItem('sessionId')
    setAuthed(false)
    setUser(null)
  }

  if (checking) {
    return (
      <div className="obsidian-theme flex min-h-screen items-center justify-center bg-workspace">
        <div className="text-center">
          <LogoMark size={48} className="mx-auto" />
          <div className="mt-5 h-7 w-7 mx-auto animate-spin rounded-full border-2 border-brand-100 border-t-brand-500" />
          <p className="mt-3 text-sm text-slate-500">{brand.nameCn} 加载中...</p>
        </div>
      </div>
    )
  }

  return (
    <Suspense fallback={<AppRouteFallback />}>
      <PointerAura />
      <Routes>
      <Route path="/" element={<LandingPage authed={authed} />} />
      <Route path="/lab" element={<Navigate to="/app/lab" replace />} />
      <Route
        path="/login"
        element={authed ? <Navigate to="/app" replace /> : <LoginPage onLogin={handleLogin} />}
      />
      <Route
        path="/app"
        element={
          <ProtectedRoute authed={authed}>
            <AppLayout user={user} onLogout={handleLogout} />
          </ProtectedRoute>
        }
      >
        <Route index element={<DashboardPage />} />
        <Route path="overview" element={<OverviewPage />} />
        <Route path="courses" element={<CourseHubPage />} />
        <Route path="lab" element={<MotionLabPage />} />
        <Route path="c/:courseId" element={<CourseLayout />}>
          <Route path="chat" element={<ChatPage onProfileUpdated={() => setProfileTick((n) => n + 1)} />} />
          <Route path="tutor" element={<TutorPage />} />
          <Route path="video" element={<VideoStudioPage />} />
          <Route path="profile" element={<ProfilePage refreshKey={profileTick} />} />
          <Route path="resources" element={<ResourcesPage />} />
          <Route path="path" element={<PathPage />} />
          <Route path="evaluation" element={<EvaluationPage />} />
          <Route path="evidence" element={<EvidencePage />} />
          <Route path="docs" element={<DocsExportPage />} />
        </Route>
        <Route path="chat" element={<ChatPage onProfileUpdated={() => setProfileTick((n) => n + 1)} />} />
        <Route path="profile" element={<ProfilePage refreshKey={profileTick} />} />
        <Route path="resources" element={<ResourcesPage />} />
        <Route path="path" element={<PathPage />} />
        <Route path="tutor" element={<TutorPage />} />
        <Route path="video" element={<VideoStudioPage />} />
        <Route path="evaluation" element={<EvaluationPage />} />
        <Route path="knowledge" element={<KnowledgePage />} />
        <Route path="evidence" element={<EvidencePage />} />
        <Route path="docs" element={<DocsExportPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  )
}
