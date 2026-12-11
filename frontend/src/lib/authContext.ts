import { createContext, useContext } from 'react'
import type { User } from '../api/client'

export interface AuthState {
  user: User | null
  ready: boolean // initial session check finished
  login: (email: string, password: string) => Promise<void>
  logout: () => void
}

export const AuthContext = createContext<AuthState | null>(null)

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}
