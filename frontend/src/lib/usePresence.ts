import { useEffect, useRef, useState } from 'react'
import { api, type PresenceInfo } from '../api/client'

const HEARTBEAT_MS = 5000

/**
 * Heartbeat while a document is open. Returns who else is in it and the server's
 * latest version, which the editor uses to pull in other people's saves while idle
 * and to warn before a save would conflict.
 */
export function usePresence(docId: string, isEditing: () => boolean) {
  const [info, setInfo] = useState<PresenceInfo | null>(null)
  const editing = useRef(isEditing)

  useEffect(() => {
    editing.current = isEditing
  }, [isEditing])

  useEffect(() => {
    let cancelled = false
    const beat = () => {
      if (document.visibilityState === 'hidden') return
      api
        .presence(docId, { editing: editing.current() })
        .then((r) => !cancelled && setInfo(r))
        .catch(() => {
          /* presence is best-effort; editing keeps working without it */
        })
    }
    beat()
    const timer = window.setInterval(beat, HEARTBEAT_MS)
    document.addEventListener('visibilitychange', beat)
    return () => {
      cancelled = true
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', beat)
      api.presence(docId, { leaving: true }).catch(() => {})
    }
  }, [docId])

  return info
}
