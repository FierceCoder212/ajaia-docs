import { EditorContent, useEditor, useEditorState } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CloudOff,
  Download,
  Eye,
  FileText,
  Loader2,
  Pencil,
  Printer,
  Share2,
} from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { ApiError, api, type DocumentDetail, type PresenceInfo, type User } from '../api/client'
import { AppHeader } from '../components/AppHeader'
import { ConflictDialog } from '../components/ConflictDialog'
import { ShareDialog } from '../components/ShareDialog'
import { Toolbar } from '../components/Toolbar'
import { useAuth } from '../lib/authContext'
import { exportMarkdown, exportPdf } from '../lib/exporters'
import { ROLE_LABEL, timeAgo } from '../lib/format'
import { useToast } from '../lib/toastContext'
import { useAutosave, type SaveStatus } from '../lib/useAutosave'
import { usePresence } from '../lib/usePresence'

export function EditorPage() {
  const { id = '' } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  // "Focus the title" is a one-shot hint from New document; drop it so a reload doesn't repeat it.
  const [focusTitle] = useState(() => Boolean((location.state as { focusTitle?: boolean } | null)?.focusTitle))
  useEffect(() => {
    if (location.state) navigate(location.pathname, { replace: true, state: null })
  }, [location.state, location.pathname, navigate])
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
      focusTitle={focusTitle}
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
  const notify = useToast()
  const { user } = useAuth()
  const canEdit = doc.role !== 'viewer'
  const [sharing, setSharing] = useState(false)
  const [lastEditor, setLastEditor] = useState<User | null>(doc.updated_by)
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
  const words = useEditorState({
    editor,
    selector: ({ editor: e }) => (e ? e.getText().split(/\s+/).filter(Boolean).length : 0),
  })

  const presence = usePresence(doc.id, autosave.isDirty)
  // A newer version saved by someone else (our own in-flight save can briefly look "newer").
  const remoteNewer = Boolean(presence && presence.version > autosave.version && presence.updated_by?.id !== user?.id)

  // Someone else saved. If this tab has nothing pending, pull their version in place;
  // otherwise leave the user's text alone and warn that the next save will need a decision.
  const pulling = useRef(false)
  useEffect(() => {
    if (!editor || !presence || !remoteNewer || autosave.isDirty() || pulling.current) return
    pulling.current = true
    api
      .getDocument(doc.id)
      .then((latest) => {
        if (autosave.isDirty()) return
        editor.commands.setContent(latest.content, { emitUpdate: false })
        latestHtml.current = null
        autosave.syncTo(latest.version, latest.updated_at)
        setLastEditor(latest.updated_by)
        if (latest.title !== doc.title) setDoc({ ...doc, title: latest.title })
        notify(
          latest.updated_by ? `Updated with ${latest.updated_by.name}'s changes` : 'Updated to the latest version',
          'info',
        )
      })
      .catch(() => {})
      .finally(() => {
        pulling.current = false
      })
  }, [editor, presence, remoteNewer, autosave, doc, setDoc, notify])
  // (re-checked on every heartbeat; guarded so at most one pull is in flight)

  const onKeyDown = (e: KeyboardEvent) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault()
      void autosave.saveNow()
    }
  }

  const editedBy = autosave.savedByMe ? 'you' : lastEditor?.name

  return (
    <div className="editor-page" onKeyDown={onKeyDown}>
      <AppHeader>
        <Link to="/" className="icon-link" aria-label="Back to documents" title="All documents">
          <ArrowLeft size={18} />
        </Link>
        <TitleField
          doc={doc}
          canEdit={canEdit}
          autoFocus={focusTitle}
          onRenamed={(t) => {
            setDoc({ ...doc, title: t })
            notify('Renamed')
          }}
        />
        {canEdit && <SaveIndicator status={autosave.status} />}
        <span className="header-spacer" />
        <PresenceAvatars presence={presence} />
        <ExportMenu
          onMarkdown={() => editor && exportMarkdown(doc.title, editor.getHTML())}
          onPdf={() => exportPdf(doc.title)}
        />
        {doc.role === 'owner' ? (
          <button className="btn primary small" onClick={() => setSharing(true)}>
            <Share2 size={15} aria-hidden /> Share{doc.shares?.length ? ` · ${doc.shares.length}` : ''}
          </button>
        ) : (
          <span className={`badge ${doc.role}`} title={`Owned by ${doc.owner.name}`}>
            {doc.role === 'viewer' ? <Eye size={13} aria-hidden /> : <Pencil size={13} aria-hidden />}
            {ROLE_LABEL[doc.role]}
          </span>
        )}
      </AppHeader>

      {doc.role === 'viewer' && (
        <div className="banner info">
          <Eye size={16} aria-hidden /> You have view-only access. Ask {doc.owner.name} for edit access if you need to
          make changes.
        </div>
      )}
      {doc.role === 'editor' && <div className="banner subtle">Shared with you by {doc.owner.name}. You can edit.</div>}
      {remoteNewer && autosave.isDirty() && autosave.status !== 'conflict' && (
        <div className="banner warn" role="status">
          <AlertTriangle size={16} aria-hidden />
          {presence?.updated_by?.name ?? 'Someone'} saved a newer version while you were typing. When your changes save
          you'll choose which version to keep.
        </div>
      )}
      {autosave.status === 'error' && (
        <div className="banner warn" role="alert">
          <CloudOff size={16} aria-hidden /> Couldn't save: {autosave.message}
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
          <span>
            {words.toLocaleString()} {words === 1 ? 'word' : 'words'}
          </span>
          <span>
            Owner: {doc.owner.name}
            {editedBy && ` · Last edited by ${editedBy} ${timeAgo(autosave.savedAt)}`}
          </span>
        </p>
      </main>

      {sharing && (
        <ShareDialog
          doc={doc}
          onClose={() => setSharing(false)}
          onChange={(shares, message) => {
            setDoc({ ...doc, shares })
            notify(message)
          }}
        />
      )}
      {autosave.status === 'conflict' && autosave.conflictHtml !== null && (
        <ConflictDialog
          docId={doc.id}
          mine={autosave.conflictHtml}
          onUseTheirs={reload}
          onCopied={() => notify('Your version was copied to the clipboard')}
          onKeepMine={async () => {
            await autosave.overwrite(autosave.conflictHtml!)
            notify('Kept your version')
          }}
        />
      )}
    </div>
  )
}

function PresenceAvatars({ presence }: { presence: PresenceInfo | null }) {
  const others = presence?.others ?? []
  if (others.length === 0) return null
  const label = others.map((o) => `${o.name} (${o.editing ? 'editing' : 'viewing'})`).join(', ')
  return (
    <div className="presence" aria-label={`Also here: ${label}`} title={`Also here: ${label}`}>
      {others.slice(0, 4).map((o) => (
        <span key={o.id} className={`avatar presence-avatar${o.editing ? ' editing' : ''}`}>
          {o.name[0]}
        </span>
      ))}
      <span className="presence-label">
        {others.length === 1
          ? `${others[0].name.split(' ')[0]} is ${others[0].editing ? 'editing' : 'here'}`
          : `${others.length} others here`}
      </span>
    </div>
  )
}

function ExportMenu({ onMarkdown, onPdf }: { onMarkdown: () => void; onPdf: () => void }) {
  const menu = useRef<HTMLDetailsElement>(null)
  const pick = (fn: () => void) => () => {
    menu.current?.removeAttribute('open')
    fn()
  }
  return (
    <details className="menu" ref={menu}>
      <summary className="btn small" aria-label="Export">
        <Download size={15} aria-hidden /> <span className="hide-sm">Export</span>
      </summary>
      <div className="menu-items" role="menu">
        <button role="menuitem" onClick={pick(onMarkdown)}>
          <FileText size={15} aria-hidden /> Markdown (.md)
        </button>
        <button role="menuitem" onClick={pick(onPdf)}>
          <Printer size={15} aria-hidden /> PDF (print)
        </button>
      </div>
    </details>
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

const STATUS: Record<SaveStatus, { text: string; Icon: typeof Check }> = {
  saved: { text: 'Saved', Icon: Check },
  unsaved: { text: 'Editing…', Icon: Pencil },
  saving: { text: 'Saving…', Icon: Loader2 },
  error: { text: 'Save failed', Icon: CloudOff },
  conflict: { text: 'Needs your decision', Icon: AlertTriangle },
}

function SaveIndicator({ status }: { status: SaveStatus }) {
  const { text, Icon } = STATUS[status]
  return (
    <span className={`save-status ${status}`} aria-live="polite">
      <Icon size={14} className={status === 'saving' ? 'spin' : undefined} aria-hidden /> {text}
    </span>
  )
}
