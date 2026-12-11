import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../lib/authContext'

export function AppHeader({ children }: { children?: ReactNode }) {
  const { user, logout } = useAuth()
  return (
    <header className="app-header">
      <Link to="/" className="logo" aria-label="All documents">
        <span className="brand-mark small">A</span>
        <span className="logo-text">Ajaia Docs</span>
      </Link>
      <div className="header-slot">{children}</div>
      {user && (
        <div className="user-menu">
          <span className="avatar" title={user.email}>
            {user.name[0]}
          </span>
          <span className="user-name">{user.name}</span>
          <button className="btn ghost small" onClick={logout}>
            Sign out
          </button>
        </div>
      )}
    </header>
  )
}
