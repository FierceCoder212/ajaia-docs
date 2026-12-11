import { lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './lib/auth'
import { useAuth } from './lib/authContext'
import { ToastProvider } from './lib/toast'
import { DashboardPage } from './pages/DashboardPage'
import { LoginPage } from './pages/LoginPage'

// The editor (Tiptap/ProseMirror) is most of the bundle; load it only when a document opens.
const EditorPage = lazy(() => import('./pages/EditorPage').then((m) => ({ default: m.EditorPage })))

function AppRoutes() {
  const { user, ready } = useAuth()
  if (!ready) return <main className="center-message muted">Loading…</main>
  if (!user) return <LoginPage />
  return (
    <Routes>
      <Route path="/" element={<DashboardPage />} />
      <Route
        path="/d/:id"
        element={
          <Suspense fallback={<main className="center-message muted">Opening document…</main>}>
            <EditorPage />
          </Suspense>
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <ToastProvider>
          <AppRoutes />
        </ToastProvider>
      </AuthProvider>
    </BrowserRouter>
  )
}
