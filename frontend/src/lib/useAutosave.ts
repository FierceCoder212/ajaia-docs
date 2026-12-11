import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError, api, type DocumentDetail } from '../api/client'

export type SaveStatus = 'saved' | 'unsaved' | 'saving' | 'error' | 'conflict'

const DEBOUNCE_MS = 800

/**
 * Debounced autosave with optimistic concurrency.
 *
 * - Edits schedule a save 800 ms after typing stops; Ctrl+S saves immediately.
 * - Only one request is in flight; edits made meanwhile trigger one follow-up save.
 * - Each save sends the version this tab last saw. A 409 means someone else saved
 *   first: autosave pauses and keeps this tab's text (`conflictHtml`) so the user
 *   can choose whose version wins. Nothing is ever silently overwritten or lost.
 */
export function useAutosave(doc: DocumentDetail, getContent: () => string | null) {
  // The editor component is remounted whenever a fresh copy of the document is
  // loaded, so these start from the loaded version and are never reset from props
  // (a rename or share change must not rewind the version we last saved).
  const [status, setStatus] = useState<SaveStatus>('saved')
  const [message, setMessage] = useState<string | null>(null)
  const [savedAt, setSavedAt] = useState<string>(doc.updated_at)
  const [savedByMe, setSavedByMe] = useState(false)
  const [conflictHtml, setConflictHtml] = useState<string | null>(null)
  const docId = doc.id
  const version = useRef(doc.version)
  const [currentVersion, setCurrentVersion] = useState(doc.version) // render-safe mirror of `version`
  const inFlight = useRef(false)
  const dirtyAgain = useRef(false)
  const stopped = useRef(false)
  const timer = useRef<number | undefined>(undefined)
  const statusRef = useRef<SaveStatus>('saved')
  const saveRef = useRef<() => Promise<void>>(async () => {})

  const update = (next: SaveStatus) => {
    statusRef.current = next
    setStatus(next)
  }

  const save = useCallback(async () => {
    window.clearTimeout(timer.current)
    if (stopped.current) return
    if (inFlight.current) {
      dirtyAgain.current = true
      return
    }
    const content = getContent()
    if (content === null) return

    inFlight.current = true
    dirtyAgain.current = false
    update('saving')
    try {
      const saved = await api.saveContent(docId, content, version.current)
      version.current = saved.version
      setCurrentVersion(saved.version)
      setSavedAt(saved.updated_at)
      setSavedByMe(true)
      update(dirtyAgain.current ? 'unsaved' : 'saved')
    } catch (err) {
      const e = err as ApiError
      if (e.status === 409) {
        stopped.current = true
        setConflictHtml(getContent() ?? content)
        update('conflict')
      } else {
        update('error')
      }
      setMessage(e.message)
    } finally {
      inFlight.current = false
      // Edits made while this request was in flight get one follow-up save.
      if (dirtyAgain.current && !stopped.current) void saveRef.current()
    }
  }, [docId, getContent])

  useEffect(() => {
    saveRef.current = save
  }, [save])

  const markDirty = useCallback(() => {
    if (stopped.current) return
    update('unsaved')
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(save, DEBOUNCE_MS)
  }, [save])

  /** Adopt a newer server version that was pulled into the editor (no local edits pending). */
  const syncTo = useCallback((nextVersion: number, nextSavedAt: string) => {
    version.current = nextVersion
    setCurrentVersion(nextVersion)
    setSavedAt(nextSavedAt)
    setSavedByMe(false)
  }, [])

  /** Explicitly overwrite the latest server version with `content` (user chose "keep mine"). */
  const overwrite = useCallback(
    async (content: string) => {
      const latest = await api.getDocument(docId)
      const saved = await api.saveContent(docId, content, latest.version)
      version.current = saved.version
      setCurrentVersion(saved.version)
      stopped.current = false
      setConflictHtml(null)
      setMessage(null)
      setSavedAt(saved.updated_at)
      setSavedByMe(true)
      update('saved')
      return saved
    },
    [docId],
  )

  const isDirty = useCallback(() => statusRef.current !== 'saved', [])

  // Warn before leaving with unsaved edits; flush on unmount (e.g. navigating back).
  useEffect(() => {
    const beforeUnload = (e: BeforeUnloadEvent) => {
      if (statusRef.current === 'unsaved' || statusRef.current === 'saving') e.preventDefault()
    }
    window.addEventListener('beforeunload', beforeUnload)
    return () => {
      window.removeEventListener('beforeunload', beforeUnload)
      if (statusRef.current === 'unsaved') void save()
    }
  }, [save])

  return {
    status,
    message,
    savedAt,
    savedByMe,
    conflictHtml,
    version: currentVersion,
    markDirty,
    saveNow: save,
    syncTo,
    overwrite,
    isDirty,
  }
}
