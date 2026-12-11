/** Typed wrapper around the Django API. All errors surface as ApiError with a readable message. */

export type Role = 'owner' | 'editor' | 'viewer'
export type ShareRole = Exclude<Role, 'owner'>

export interface User {
  id: number
  name: string
  email: string
}

export interface DocumentSummary {
  id: string
  title: string
  owner: User
  role: Role
  preview: string
  share_count: number
  updated_at: string
}

export interface PresenceInfo {
  others: (User & { editing: boolean })[]
  version: number
  updated_at: string
  updated_by: User | null
}

export interface Share {
  user: User
  role: ShareRole
  created_at: string
}

export interface DocumentDetail {
  id: string
  title: string
  content: string
  version: number
  role: Role
  owner: User
  updated_at: string
  updated_by: User | null
  shares?: Share[] // owner only
}

export class ApiError extends Error {
  readonly status: number
  readonly body: Record<string, unknown>

  constructor(status: number, message: string, body: Record<string, unknown> = {}) {
    super(message)
    this.status = status
    this.body = body
  }
}

const TOKEN_KEY = 'ajaia-docs-token'

export const tokenStore = {
  get: (): string | null => {
    try {
      return localStorage.getItem(TOKEN_KEY)
    } catch {
      return null
    }
  },
  set: (token: string | null) => {
    try {
      if (token) localStorage.setItem(TOKEN_KEY, token)
      else localStorage.removeItem(TOKEN_KEY)
    } catch {
      /* storage unavailable (private mode); session lasts until reload */
    }
  },
}

/** Called when the server rejects our token, so the app can return to the login screen. */
let onUnauthorized: () => void = () => {}
export function setUnauthorizedHandler(handler: () => void) {
  onUnauthorized = handler
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers)
  const token = tokenStore.get()
  if (token) headers.set('Authorization', `Token ${token}`)
  if (init.body && !(init.body instanceof FormData)) headers.set('Content-Type', 'application/json')

  let response: Response
  try {
    response = await fetch(`/api${path}`, { ...init, headers })
  } catch {
    throw new ApiError(0, 'Network error. Check your connection and try again.')
  }
  if (response.status === 204) return undefined as T

  const body = await response.json().catch(() => ({}))
  if (!response.ok) {
    if (response.status === 401) onUnauthorized()
    throw new ApiError(response.status, body.detail ?? `Request failed (${response.status})`, body)
  }
  return body as T
}

const json = (method: string, data: unknown): RequestInit => ({ method, body: JSON.stringify(data) })

export const api = {
  demoUsers: () => request<{ users: User[]; password: string }>('/auth/demo-users'),
  login: (email: string, password: string) =>
    request<{ token: string; user: User }>('/auth/login', json('POST', { email, password })),
  me: () => request<{ user: User }>('/auth/me'),

  listDocuments: () => request<{ owned: DocumentSummary[]; shared: DocumentSummary[] }>('/documents'),
  createDocument: (title = '') => request<DocumentDetail>('/documents', json('POST', { title })),
  getDocument: (id: string) => request<DocumentDetail>(`/documents/${id}`),
  renameDocument: (id: string, title: string) => request<DocumentDetail>(`/documents/${id}`, json('PATCH', { title })),
  saveContent: (id: string, content: string, version: number) =>
    request<DocumentDetail>(`/documents/${id}`, json('PATCH', { content, version })),
  deleteDocument: (id: string) => request<void>(`/documents/${id}`, { method: 'DELETE' }),
  importFile: (file: File) => {
    const form = new FormData()
    form.append('file', file)
    return request<DocumentDetail>('/documents/import', { method: 'POST', body: form })
  },

  presence: (id: string, body: { editing?: boolean; leaving?: boolean }) =>
    request<PresenceInfo>(`/documents/${id}/presence`, { ...json('POST', body), keepalive: Boolean(body.leaving) }),

  share: (id: string, email: string, role: ShareRole) =>
    request<Share>(`/documents/${id}/shares`, json('POST', { email, role })),
  unshare: (id: string, userId: number) => request<void>(`/documents/${id}/shares/${userId}`, { method: 'DELETE' }),
}
