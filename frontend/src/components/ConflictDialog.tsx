import { Copy, GitCompareArrows } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { api, type DocumentDetail } from '../api/client'
import { timeAgo } from '../lib/format'

interface Props {
  docId: string
  mine: string
  onUseTheirs: () => void
  onKeepMine: () => Promise<void>
  onCopied: () => void
}

/**
 * Shown when someone else saved first. Both versions are shown side by side and
 * the user decides; their own text is never discarded without a choice.
 */
export function ConflictDialog({ docId, mine, onUseTheirs, onKeepMine, onCopied }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [theirs, setTheirs] = useState<DocumentDetail | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    dialog.current?.showModal()
    api
      .getDocument(docId)
      .then(setTheirs)
      .catch((e) => setError(e.message))
  }, [docId])

  const copyMine = async () => {
    const plain = new DOMParser().parseFromString(mine, 'text/html').body.innerText
    try {
      await navigator.clipboard.write([
        new ClipboardItem({
          'text/html': new Blob([mine], { type: 'text/html' }),
          'text/plain': new Blob([plain], { type: 'text/plain' }),
        }),
      ])
    } catch {
      await navigator.clipboard.writeText(plain)
    }
    onCopied()
  }

  const keepMine = async () => {
    setBusy(true)
    try {
      await onKeepMine()
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }

  return (
    <dialog
      ref={dialog}
      className="conflict-dialog"
      onCancel={(e) => e.preventDefault()}
      aria-labelledby="conflict-title"
    >
      <header>
        <GitCompareArrows size={22} aria-hidden />
        <div>
          <h2 id="conflict-title">Someone else saved while you were editing</h2>
          <p className="muted small">
            {theirs?.updated_by
              ? `${theirs.updated_by.name} saved ${timeAgo(theirs.updated_at)}.`
              : 'A newer version exists.'}{' '}
            Choose which version to keep. Nothing is lost until you decide.
          </p>
        </div>
      </header>

      <div className="compare">
        <section>
          <h3>
            Latest saved version {theirs?.updated_by && <span className="muted">· {theirs.updated_by.name}</span>}
          </h3>
          <div
            className="compare-body prose"
            dangerouslySetInnerHTML={{ __html: theirs?.content ?? '<p>Loading…</p>' }}
          />
        </section>
        <section>
          <h3>Your version</h3>
          <div className="compare-body prose" dangerouslySetInnerHTML={{ __html: mine }} />
        </section>
      </div>

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      <footer>
        <button className="btn ghost" onClick={copyMine}>
          <Copy size={15} aria-hidden /> Copy my text
        </button>
        <span className="spacer" />
        <button className="btn" onClick={onUseTheirs} disabled={busy}>
          Use latest version
        </button>
        <button className="btn primary" onClick={keepMine} disabled={busy || !theirs}>
          {busy ? 'Saving…' : 'Keep my version'}
        </button>
      </footer>
    </dialog>
  )
}
