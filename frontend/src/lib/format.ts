const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' })
const dateFmt = new Intl.DateTimeFormat(undefined, {
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
})

/** "2 minutes ago" for recent times, a short date otherwise. */
export function timeAgo(iso: string, now = Date.now()): string {
  const seconds = Math.round((new Date(iso).getTime() - now) / 1000)
  const abs = Math.abs(seconds)
  if (abs < 45) return 'just now'
  if (abs < 3600) return rtf.format(Math.round(seconds / 60), 'minute')
  if (abs < 86400) return rtf.format(Math.round(seconds / 3600), 'hour')
  return dateFmt.format(new Date(iso))
}

export const ROLE_LABEL = { owner: 'Owner', editor: 'Can edit', viewer: 'Can view' } as const

export const IMPORT_ACCEPT = '.txt,.md,.docx'
export const IMPORT_HINT = 'Supports .txt, .md and .docx up to 2 MB'
