import { useEffect, useRef, useState, type FormEvent } from 'react'
import { api, type DocumentDetail, type Share, type ShareRole } from '../api/client'

interface Props {
  doc: DocumentDetail
  onClose: () => void
  onChange: (shares: Share[], message: string) => void
}

export function ShareDialog({ doc, onClose, onChange }: Props) {
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<ShareRole>('editor')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const shares = doc.shares ?? []
  const dialog = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    dialog.current?.showModal()
  }, [])

  const add = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const share = await api.share(doc.id, email.trim(), role)
      onChange(
        [...shares.filter((s) => s.user.id !== share.user.id), share],
        `Shared with ${share.user.name} (${share.role === 'editor' ? 'can edit' : 'can view'})`,
      )
      setEmail('')
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const changeRole = async (share: Share, next: ShareRole) => {
    try {
      const updated = await api.share(doc.id, share.user.email, next)
      onChange(
        shares.map((s) => (s.user.id === updated.user.id ? updated : s)),
        `${updated.user.name} can now ${updated.role === 'editor' ? 'edit' : 'only view'}`,
      )
    } catch (err) {
      setError((err as Error).message)
    }
  }

  const remove = async (share: Share) => {
    try {
      await api.unshare(doc.id, share.user.id)
      onChange(
        shares.filter((s) => s.user.id !== share.user.id),
        `Removed ${share.user.name}'s access`,
      )
    } catch (err) {
      setError((err as Error).message)
    }
  }

  return (
    <dialog ref={dialog} className="share-dialog" onClose={onClose} aria-labelledby="share-title">
      <h2 id="share-title">Share “{doc.title}”</h2>
      <form onSubmit={add} className="share-form">
        <input
          type="email"
          placeholder="Email, e.g. bob@ajaia.demo"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          autoFocus
          list="demo-emails"
        />
        <datalist id="demo-emails">
          <option value="alice@ajaia.demo" />
          <option value="bob@ajaia.demo" />
          <option value="carol@ajaia.demo" />
        </datalist>
        <select value={role} onChange={(e) => setRole(e.target.value as ShareRole)} aria-label="Access level">
          <option value="editor">Can edit</option>
          <option value="viewer">Can view</option>
        </select>
        <button className="btn primary" disabled={busy}>
          Share
        </button>
      </form>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      <h3>People with access</h3>
      <ul className="share-list">
        <li>
          <span className="avatar">{doc.owner.name[0]}</span>
          <span className="share-who">
            <strong>{doc.owner.name}</strong>
            <small>{doc.owner.email}</small>
          </span>
          <span className="muted small">Owner</span>
        </li>
        {shares.map((s) => (
          <li key={s.user.id}>
            <span className="avatar">{s.user.name[0]}</span>
            <span className="share-who">
              <strong>{s.user.name}</strong>
              <small>{s.user.email}</small>
            </span>
            <select
              value={s.role}
              onChange={(e) => changeRole(s, e.target.value as ShareRole)}
              aria-label={`Access for ${s.user.name}`}
            >
              <option value="editor">Can edit</option>
              <option value="viewer">Can view</option>
            </select>
            <button className="icon-btn" onClick={() => remove(s)} aria-label={`Remove ${s.user.name}`} title="Remove">
              ✕
            </button>
          </li>
        ))}
      </ul>

      <div className="dialog-actions">
        <button className="btn" onClick={() => dialog.current?.close()}>
          Done
        </button>
      </div>
    </dialog>
  )
}
