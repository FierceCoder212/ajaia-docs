import { EditorContent, useEditor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { ApiError, api, type DocumentDetail } from '../api/client'
import { AppHeader } from '../components/AppHeader'
import { ShareDialog } from '../components/ShareDialog'
import { Toolbar } from '../components/Toolbar'
import { ROLE_LABEL, timeAgo } from '../lib/format'
import { useAutosave, type SaveStatus } from '../lib/useAutosave'

export function EditorPage() {
  const { id = '' } = useParams()
  const location = useLocation()
  const [doc, setDoc] = useState<DocumentDetail | null>(null)
  const [loadError, setLoadError] = useState<ApiError | null>(null)

  const load = useCallback(() => {
    api
      .getDocument(id)
      .then(setDoc)
      .catch((e) => setLoadError(e))
  }, [id])

  useEffect(load, [load])

  if (loadError) {
    return (
      <>
        <AppHeader />
        <main className="center-message">
          <h1>{loadError.status === 404 ? 'Document not found' : 'Could not open document'}</h1>
          <p className="muted">
            {loadError.status === 404
              ? "It may have been deleted, or it hasn't been shared with you."
              : loadError.message}
          </p>
          <Link to="/" className="btn">
            Back to documents
          </Link>
        </main>
      </>
    )
  }
  if (!doc) {
    return (
      <>
        <AppHeader />
        <main className="center-message muted">Opening document…</main>
      </>
    )
  }
  return (
    <DocumentEditor
      key={`${doc.id}:${doc.version}:${doc.updated_at}`}
      doc={doc}
      setDoc={setDoc}
      reload={load}
      focusTitle={Boolean((location.state as { focusTitle?: boolean } | null)?.focusTitle)}
    />
  )
}

function DocumentEditor({
  doc,
  setDoc,
  reload,
  focusTitle,
}: {
  doc: DocumentDetail
  setDoc: (doc: DocumentDetail) => void
  reload: () => void
  focusTitle: boolean
}) {
  const canEdit = doc.role !== 'viewer'
  const [sharing, setSharing] = useState(false)
  // Latest HTML, captured on every edit, so a final save on unmount doesn't need the editor.
  const latestHtml = useRef<string | null>(null)
  const getContent = useCallback(() => latestHtml.current, [])
  const autosave = useAutosave(doc, getContent)
  const markDirty = useRef(autosave.markDirty)
  useEffect(() => {
    markDirty.current = autosave.markDirty
  }, [autosave.markDirty])

  const editor = useEditor({
    extensions: [StarterKit.configure({ heading: { levels: [1, 2, 3] }, link: { openOnClick: false } })],
    content: doc.content,
    editable: canEdit,
    onUpdate: ({ editor: e }) => {
      latestHtml.current = e.getHTML()
      markDirty.current()
    },
  })

  const onKeyDown = (e: KeyboardEvent) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault()
      void autosave.saveNow()
    }
  }

  return (
    <div className="editor-page" onKeyDown={onKeyDown}>
      <AppHeader>
        <TitleField
          doc={doc}
          canEdit={canEdit}
          autoFocus={focusTitle}
          onRenamed={(t) => setDoc({ ...doc, title: t })}
        />
        <SaveIndicator status={canEdit ? autosave.status : null} />
        {doc.role === 'owner' ? (
          <button className="btn primary small" onClick={() => setSharing(true)}>
            Share{doc.shares?.length ? ` · ${doc.shares.length}` : ''}
          </button>
        ) : (
          <span className={`badge ${doc.role}`} title={`Owned by ${doc.owner.name}`}>
            {ROLE_LABEL[doc.role]}
          </span>
        )}
      </AppHeader>

      {doc.role === 'viewer' && (
        <div className="banner info">
          You have view-only access. Ask {doc.owner.name} for edit access if you need to make changes.
        </div>
      )}
      {doc.role === 'editor' && <div className="banner subtle">Shared with you by {doc.owner.name}. You can edit.</div>}
      {autosave.status === 'conflict' && (
        <div className="banner warn" role="alert">
          {autosave.message} Your latest edits in this tab were not saved.
          <button className="btn small" onClick={reload}>
            Reload latest
          </button>
        </div>
      )}
      {autosave.status === 'error' && (
        <div className="banner warn" role="alert">
          Couldn't save: {autosave.message}
          <button className="btn small" onClick={() => void autosave.saveNow()}>
            Retry
          </button>
        </div>
      )}

      {editor && canEdit && <Toolbar editor={editor} />}
      <main className="paper-wrap">
        <article className="paper">
          <EditorContent editor={editor} className="prose" />
        </article>
        <p className="doc-meta muted small">
          Owner: {doc.owner.name}
          {(autosave.savedByMe || doc.updated_by) &&
            ` · Last edited by ${autosave.savedByMe ? 'you' : doc.updated_by!.name} ${timeAgo(autosave.savedAt)}`}
        </p>
      </main>

      {sharing && (
        <ShareDialog doc={doc} onClose={() => setSharing(false)} onChange={(shares) => setDoc({ ...doc, shares })} />
      )}
    </div>
  )
}

function TitleField({
  doc,
  canEdit,
  autoFocus,
  onRenamed,
}: {
  doc: DocumentDetail
  canEdit: boolean
  autoFocus: boolean
  onRenamed: (title: string) => void
}) {
  const [value, setValue] = useState(doc.title)
  const [error, setError] = useState<string | null>(null)
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (autoFocus) input.current?.select()
  }, [autoFocus])

  if (!canEdit) return <h1 className="doc-title-static">{doc.title}</h1>

  const commit = async () => {
    const title = value.trim()
    if (!title) {
      setValue(doc.title)
      return
    }
    if (title === doc.title) return
    try {
      await api.renameDocument(doc.id, title)
      setError(null)
      onRenamed(title)
    } catch (e) {
      setError((e as Error).message)
      setValue(doc.title)
    }
  }

  return (
    <span className="title-field">
      <input
        ref={input}
        value={value}
        maxLength={200}
        onChange={(e) => setValue(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur()
          if (e.key === 'Escape') {
            setValue(doc.title)
            e.currentTarget.blur()
          }
        }}
        aria-label="Document title"
      />
      {error && <small className="error">{error}</small>}
    </span>
  )
}

const STATUS_TEXT: Record<SaveStatus, string> = {
  saved: 'All changes saved',
  unsaved: 'Unsaved changes',
  saving: 'Saving…',
  error: 'Save failed',
  conflict: 'Not saved (conflict)',
}

function SaveIndicator({ status }: { status: SaveStatus | null }) {
  if (!status) return null
  return (
    <span className={`save-status ${status}`} aria-live="polite">
      {STATUS_TEXT[status]}
    </span>
  )
}
