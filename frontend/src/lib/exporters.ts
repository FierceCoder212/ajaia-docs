import TurndownService from 'turndown'

function download(filename: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }))
  const a = Object.assign(document.createElement('a'), { href: url, download: filename })
  a.click()
  URL.revokeObjectURL(url)
}

function safeName(title: string) {
  return title.replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'document'
}

export function exportMarkdown(title: string, html: string) {
  const turndown = new TurndownService({ headingStyle: 'atx', bulletListMarker: '-', emDelimiter: '*' })
  turndown.addRule('underline', { filter: ['u'], replacement: (content) => `<u>${content}</u>` })
  turndown.addRule('strike', { filter: ['s'], replacement: (content) => `~~${content}~~` })
  download(`${safeName(title)}.md`, `# ${title}\n\n${turndown.turndown(html)}\n`, 'text/markdown')
}

/** Uses the browser's print dialog ("Save as PDF"); print CSS hides everything but the page. */
export function exportPdf(title: string) {
  const previous = document.title
  document.title = safeName(title)
  window.print()
  document.title = previous
}
