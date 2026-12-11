import { useEffect, useState, type FormEvent } from 'react'
import { api, type User } from '../api/client'
import { useAuth } from '../lib/authContext'

const ROLE_HINT: Record<string, string> = {
  'alice@ajaia.demo': 'Owns the welcome doc',
  'bob@ajaia.demo': 'Can edit it',
  'carol@ajaia.demo': 'Can view it',
}

export function LoginPage() {
  const { login } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [demo, setDemo] = useState<{ users: User[]; password: string } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    api
      .demoUsers()
      .then(setDemo)
      .catch(() => setDemo(null))
  }, [])

  const signIn = async (e: string, p: string) => {
    setBusy(true)
    setError(null)
    try {
      await login(e, p)
    } catch (err) {
      setError((err as Error).message)
      setBusy(false)
    }
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    signIn(email, password)
  }

  return (
    <main className="login">
      <div className="login-card">
        <div className="brand-mark">A</div>
        <h1>Ajaia Docs</h1>
        <p className="muted">Lightweight shared documents for your team.</p>

        {demo && demo.users.length > 0 && (
          <section className="demo-accounts" aria-label="Demo accounts">
            <h2>Sign in as a demo user</h2>
            {demo.users.map((u) => (
              <button key={u.id} className="demo-user" disabled={busy} onClick={() => signIn(u.email, demo.password)}>
                <span className="avatar">{u.name[0]}</span>
                <span>
                  <strong>{u.name}</strong>
                  <small>
                    {u.email} · {ROLE_HINT[u.email] ?? ''}
                  </small>
                </span>
              </button>
            ))}
            <p className="muted small">
              Password for all demo accounts: <code>{demo.password}</code>
            </p>
          </section>
        )}

        <form onSubmit={submit} className="login-form">
          <label>
            Email
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="username"
            />
          </label>
          <label>
            Password
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              autoComplete="current-password"
            />
          </label>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <button className="btn primary" disabled={busy}>
            {busy ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
      </div>
    </main>
  )
}
