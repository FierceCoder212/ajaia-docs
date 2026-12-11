import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api, type DocumentSummary } from '../api/client'
import { AppHeader } from '../components/AppHeader'
import { IMPORT_ACCEPT, IMPORT_HINT, ROLE_LABEL, timeAgo } from '../lib/format'

export function DashboardPage() {
  const navigate = useNavigate()
  const [docs, setDocs] = useState<{ owned: DocumentSummary[]; shared: DocumentSummary[] } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<'create' | 'import' | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)

  const load = useCallback(() => {
    api
      .listDocuments()
      .then(setDocs)
      .catch((e) => setError(e.message))
  }, [])

  useEffect(load, [load])

  const create = async () => {
    setBusy('create')
    setError(null)
    try {
      const doc = await api.createDocument()
      navigate(`/d/${doc.id}`, { state: { focusTitle: true } })
    } catch (e) {
      setError((e as Error).message)
      setBusy(null)
    }
  }

  const importFile = async (file: File | undefined) => {
    if (!file) return
    setBusy('import')
    setError(null)
    try {
      const doc = await api.importFile(file)
      navigate(`/d/${doc.id}`)
    } catch (e) {
      setError((e as Error).message)
      setBusy(null)
    } finally {
      if (fileInput.current) fileInput.current.value = ''
    }
  }

  const remove = async (doc: DocumentSummary) => {
    if (!window.confirm(`Delete “${doc.title}”? People it's shared with will lose access too.`)) return
    try {
      await api.deleteDocument(doc.id)
      load()
    } catch (e) {
      setError((e as Error).message)
    }
  }

  return (
    <>
      <AppHeader />
      <main className="dashboard">
        <div className="dashboard-actions">
          <button className="btn primary" onClick={create} disabled={busy !== null}>
            {busy === 'create' ? 'Creating…' : '+ New document'}
          </button>
          <button className="btn" onClick={() => fileInput.current?.click()} disabled={busy !== null}>
            {busy === 'import' ? 'Importing…' : 'Import file'}
          </button>
          <input
            ref={fileInput}
            type="file"
            accept={IMPORT_ACCEPT}
            hidden
            onChange={(e) => importFile(e.target.files?.[0])}
          />
          <span className="muted small">{IMPORT_HINT}. Imported files become new editable documents.</span>
        </div>

        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}

        {!docs ? (
          !error && <p className="muted">Loading documents…</p>
        ) : (
          <>
            <DocSection
              title="My documents"
              docs={docs.owned}
              empty="No documents yet. Create one or import a file."
              onDelete={remove}
            />
            <DocSection title="Shared with me" docs={docs.shared} empty="Nothing has been shared with you yet." />
          </>
        )}
      </main>
    </>
  )
}

function DocSection({
  title,
  docs,
  empty,
  onDelete,
}: {
  title: string
  docs: DocumentSummary[]
  empty: string
  onDelete?: (doc: DocumentSummary) => void
}) {
  return (
    <section className="doc-section">
      <h2>
        {title} <span className="count">{docs.length}</span>
      </h2>
      {docs.length === 0 ? (
        <p className="empty">{empty}</p>
      ) : (
        <ul className="doc-list">
          {docs.map((doc) => (
            <li key={doc.id}>
              <Link to={`/d/${doc.id}`} className="doc-row">
                <span className="doc-icon" aria-hidden>
                  ▤
                </span>
                <span className="doc-title">{doc.title}</span>
                {doc.role !== 'owner' && (
                  <>
                    <span className="muted small">by {doc.owner.name}</span>
                    <span className={`badge ${doc.role}`}>{ROLE_LABEL[doc.role]}</span>
                  </>
                )}
                <span className="muted small updated">Edited {timeAgo(doc.updated_at)}</span>
              </Link>
              {onDelete && (
                <button
                  className="icon-btn"
                  onClick={() => onDelete(doc)}
                  aria-label={`Delete ${doc.title}`}
                  title="Delete"
                >
                  ✕
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
