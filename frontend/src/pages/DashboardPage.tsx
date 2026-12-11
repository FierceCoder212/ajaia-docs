import { Eye, FilePlus2, FileText, Pencil, Search, Trash2, Upload, Users } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api, type DocumentSummary } from '../api/client'
import { AppHeader } from '../components/AppHeader'
import { useAuth } from '../lib/authContext'
import { IMPORT_ACCEPT, IMPORT_HINT, ROLE_LABEL, timeAgo } from '../lib/format'
import { useToast } from '../lib/toastContext'

type Sort = 'recent' | 'title'

export function DashboardPage() {
  const navigate = useNavigate()
  const notify = useToast()
  const { user } = useAuth()
  const [docs, setDocs] = useState<{ owned: DocumentSummary[]; shared: DocumentSummary[] } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<'create' | 'import' | null>(null)
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<Sort>('recent')
  const fileInput = useRef<HTMLInputElement>(null)

  const load = useCallback(() => {
    api
      .listDocuments()
      .then(setDocs)
      .catch((e) => setError(e.message))
  }, [])

  useEffect(load, [load])

  const view = useMemo(() => {
    if (!docs) return null
    const q = query.trim().toLowerCase()
    const pick = (list: DocumentSummary[]) =>
      list
        .filter((d) => !q || d.title.toLowerCase().includes(q) || d.preview.toLowerCase().includes(q))
        .sort((a, b) => (sort === 'title' ? a.title.localeCompare(b.title) : b.updated_at.localeCompare(a.updated_at)))
    return { owned: pick(docs.owned), shared: pick(docs.shared) }
  }, [docs, query, sort])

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
      notify(`Imported “${doc.title}”`)
      navigate(`/d/${doc.id}`)
    } catch (e) {
      setError((e as Error).message)
      setBusy(null)
    } finally {
      if (fileInput.current) fileInput.current.value = ''
    }
  }

  const remove = async (doc: DocumentSummary) => {
    const warning = doc.share_count ? ` It's shared with ${doc.share_count} people, who will lose access.` : ''
    if (!window.confirm(`Delete “${doc.title}”?${warning}`)) return
    try {
      await api.deleteDocument(doc.id)
      notify(`Deleted “${doc.title}”`)
      load()
    } catch (e) {
      setError((e as Error).message)
    }
  }

  return (
    <>
      <AppHeader />
      <main className="dashboard">
        <section className="hero">
          <div>
            <h1>Good to see you, {user?.name.split(' ')[0]}</h1>
            <p className="muted">Create a document, import one, or pick up where you left off.</p>
          </div>
          <div className="hero-actions">
            <button className="btn primary" onClick={create} disabled={busy !== null}>
              <FilePlus2 size={17} aria-hidden /> {busy === 'create' ? 'Creating…' : 'New document'}
            </button>
            <button
              className="btn"
              onClick={() => fileInput.current?.click()}
              disabled={busy !== null}
              title={IMPORT_HINT}
            >
              <Upload size={17} aria-hidden /> {busy === 'import' ? 'Importing…' : 'Import file'}
            </button>
            <input
              ref={fileInput}
              type="file"
              accept={IMPORT_ACCEPT}
              hidden
              onChange={(e) => importFile(e.target.files?.[0])}
            />
          </div>
          <p className="muted small hero-hint">{IMPORT_HINT}; each file becomes a new editable document.</p>
        </section>

        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}

        <div className="list-controls">
          <label className="search">
            <Search size={16} aria-hidden />
            <input
              type="search"
              placeholder="Search titles and content"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Search documents"
            />
          </label>
          <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="Sort documents">
            <option value="recent">Last edited</option>
            <option value="title">Title A–Z</option>
          </select>
        </div>

        {!view ? (
          !error && <SkeletonGrid />
        ) : (
          <>
            <DocSection
              title="My documents"
              docs={view.owned}
              empty={query ? 'No matching documents.' : 'No documents yet. Create one or import a file.'}
              onDelete={remove}
            />
            <DocSection
              title="Shared with me"
              docs={view.shared}
              empty={query ? 'No matching documents.' : 'Nothing has been shared with you yet.'}
            />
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
        <ul className="doc-grid">
          {docs.map((doc) => (
            <li key={doc.id} className="doc-card">
              <Link to={`/d/${doc.id}`} className="doc-card-link">
                <div className="doc-thumb" aria-hidden>
                  {doc.preview ? <p>{doc.preview}</p> : <FileText size={28} className="thumb-icon" />}
                </div>
                <div className="doc-card-body">
                  <strong className="doc-title">{doc.title}</strong>
                  <div className="doc-card-meta">
                    {doc.role === 'owner' ? (
                      doc.share_count > 0 ? (
                        <span className="chip" title="Shared">
                          <Users size={12} aria-hidden /> Shared · {doc.share_count}
                        </span>
                      ) : (
                        <span className="chip muted-chip">Private</span>
                      )
                    ) : (
                      <span className={`badge ${doc.role}`}>
                        {doc.role === 'viewer' ? <Eye size={12} aria-hidden /> : <Pencil size={12} aria-hidden />}
                        {ROLE_LABEL[doc.role]}
                      </span>
                    )}
                    <span className="muted small">
                      {doc.role !== 'owner' && `${doc.owner.name.split(' ')[0]} · `}
                      {timeAgo(doc.updated_at)}
                    </span>
                  </div>
                </div>
              </Link>
              {onDelete && (
                <button
                  className="icon-btn card-delete"
                  onClick={() => onDelete(doc)}
                  aria-label={`Delete ${doc.title}`}
                  title="Delete"
                >
                  <Trash2 size={15} />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function SkeletonGrid() {
  return (
    <ul className="doc-grid" aria-label="Loading documents">
      {[0, 1, 2].map((i) => (
        <li key={i} className="doc-card skeleton" />
      ))}
    </ul>
  )
}
