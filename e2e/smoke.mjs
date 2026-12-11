// End-to-end smoke test of the reviewer flows against a running app.
// Usage: node smoke.mjs [baseUrl] [outDir]   (CHROME_PATH=/path/to/chrome if not default)
// Needs a fresh database (only the seeded data), plus sample-import.md in outDir.
import puppeteer from 'puppeteer-core'
const BASE = process.argv[2] || 'http://localhost:4173'
const OUT = process.argv[3] || 'out'
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
})
const errors = []
async function newPage(ctx) {
  const page = await (ctx ?? browser).newPage()
  await page.setViewport({ width: 1366, height: 860 })
  page.on('pageerror', (e) => errors.push(String(e)))
  page.on('console', (m) => {
    const t = m.text()
    if (m.type() === 'error' && !t.includes('409') && !t.includes('400')) errors.push(t)
  })
  page.on('dialog', (d) => d.accept())
  return page
}
async function loginAs(page, name) {
  await page.goto(BASE, { waitUntil: 'networkidle2' })
  await page.waitForSelector('.demo-user')
  for (const b of await page.$$('.demo-user')) {
    if ((await b.evaluate((e) => e.textContent)).includes(name)) {
      await b.click()
      break
    }
  }
  await page.waitForSelector('.doc-section')
}
async function clickByTitle(page, title) {
  for (const b of await page.$$('.toolbar button')) {
    if ((await b.evaluate((e) => e.title)) === title) return b.click()
  }
  throw new Error(`no toolbar button ${title}`)
}
const savedText = () => document.querySelector('.save-status')?.textContent.trim() === 'Saved'
const check = (label, ok) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}`)
  if (!ok) process.exitCode = 1
}

// 1. Login + dashboard (Alice)
const alice = await newPage()
await alice.goto(BASE, { waitUntil: 'networkidle2' })
await alice.waitForSelector('.demo-user')
await alice.screenshot({ path: `${OUT}/01-login.png` })
await loginAs(alice, 'Alice')
check('Alice sees welcome doc under My documents', (await alice.$eval('.doc-section', (e) => e.textContent)).includes('Welcome to Ajaia Docs'))

// 2. Create, rename, format, autosave
await alice.click('.hero-actions .btn.primary')
await alice.waitForSelector('.ProseMirror')
const title = await alice.$('.title-field input')
await title.click()
await alice.keyboard.down('Control')
await alice.keyboard.press('KeyA')
await alice.keyboard.up('Control')
await title.type('Q3 launch plan')
await alice.keyboard.press('Enter')
await alice.click('.ProseMirror')
await alice.select('.toolbar select', 'h1')
await alice.keyboard.type('Launch plan')
await alice.keyboard.press('Enter')
await alice.keyboard.type('Goal: ship the ')
await clickByTitle(alice, 'Bold (Ctrl+B)')
await alice.keyboard.type('collaborative editor')
await clickByTitle(alice, 'Bold (Ctrl+B)')
await alice.keyboard.type(' this quarter.')
await alice.keyboard.press('Enter')
await clickByTitle(alice, 'Bulleted list')
await alice.keyboard.type('Rich-text editing')
await alice.keyboard.press('Enter')
await alice.keyboard.type('Sharing with roles')
await alice.waitForFunction(savedText, { timeout: 10000 })
check('Autosave reached "Saved"', true)
await alice.screenshot({ path: `${OUT}/02-editor.png` })
const docUrl = alice.url()

// 3. Persistence after reload
await alice.reload({ waitUntil: 'networkidle2' })
await alice.waitForSelector('.ProseMirror h1')
const html = await alice.$eval('.ProseMirror', (e) => e.innerHTML)
check(
  'Reload keeps heading, bold and list',
  html.includes('<h1>Launch plan</h1>') && html.includes('<strong>collaborative editor</strong>') && html.includes('<ul>'),
)
check('Reload keeps renamed title', (await alice.$eval('.title-field input', (e) => e.value)) === 'Q3 launch plan')

// 4. Share with Carol (view) and Bob (edit)
await alice.click('.app-header .btn.primary')
await alice.waitForSelector('.share-dialog[open]')
await alice.type('.share-form input', 'carol@ajaia.demo')
await alice.select('.share-form select', 'viewer')
await alice.click('.share-form .btn.primary')
await alice.waitForFunction(() => document.querySelectorAll('.share-list li').length === 2)
await alice.type('.share-form input', 'bob@ajaia.demo')
await alice.select('.share-form select', 'editor')
await alice.click('.share-form .btn.primary')
await alice.waitForFunction(() => document.querySelectorAll('.share-list li').length === 3)
await alice.type('.share-form input', 'nobody@example.com')
await alice.click('.share-form .btn.primary')
await alice.waitForSelector('.share-dialog .error')
check('Unknown email shows a clear error', (await alice.$eval('.share-dialog .error', (e) => e.textContent)).includes('No user with that email'))
await alice.screenshot({ path: `${OUT}/03-share.png` })
await alice.click('.dialog-actions .btn')

// 5. Carol: shared, view-only
const carolCtx = await browser.createBrowserContext()
const carol = await newPage(carolCtx)
await loginAs(carol, 'Carol')
const shared = await carol.$$eval('.doc-section', (s) => s[1].textContent)
check('Carol sees the doc under Shared with me as Can view', shared.includes('Q3 launch plan') && shared.includes('Can view'))
await carol.screenshot({ path: `${OUT}/04-dashboard-shared.png` })
await carol.goto(docUrl, { waitUntil: 'networkidle2' })
await carol.waitForSelector('.ProseMirror')
const editable = await carol.$eval('.ProseMirror', (e) => e.getAttribute('contenteditable'))
check('Viewer: no toolbar, read-only editor, banner shown', !(await carol.$('.toolbar')) && editable === 'false' && !!(await carol.$('.banner.info')))
await carol.screenshot({ path: `${OUT}/05-viewer.png` })

// 6. Import a markdown file as Carol, then a bad file
await carol.goto(BASE, { waitUntil: 'networkidle2' })
await carol.waitForSelector('.doc-section')
await (await carol.$('input[type=file]')).uploadFile(`${OUT}/sample-import.md`)
await carol.waitForSelector('.ProseMirror h1')
const imported = await carol.$eval('.ProseMirror', (e) => e.innerHTML)
check(
  'Imported .md keeps heading, bold, bullets and numbering',
  imported.includes('<h1>Sprint retro</h1>') && imported.includes('<strong>wins</strong>') && imported.includes('<ol>'),
)
check('Imported doc is named after the file', (await carol.$eval('.title-field input', (e) => e.value)) === 'sample-import')
await carol.goto(BASE, { waitUntil: 'networkidle2' })
await carol.waitForSelector('.dashboard')
await (await carol.$('input[type=file]')).uploadFile(`${OUT}/01-login.png`)
await carol.waitForSelector('.dashboard .error')
check('Unsupported file type is rejected with a message', (await carol.$eval('.dashboard .error', (e) => e.textContent)).includes('Unsupported file type'))

// 7. Presence, live updates and conflict resolution
const bobCtx = await browser.createBrowserContext()
const bob = await newPage(bobCtx)
await loginAs(bob, 'Bob')
await bob.goto(docUrl, { waitUntil: 'networkidle2' })
await bob.waitForSelector('.ProseMirror')
await alice.goto(docUrl, { waitUntil: 'networkidle2' })
await alice.waitForSelector('.ProseMirror')
await alice.waitForSelector('.presence', { timeout: 12000 })
check('Presence: Alice sees Bob in the document', (await alice.$eval('.presence', (e) => e.getAttribute('aria-label'))).includes('Bob'))
await alice.screenshot({ path: `${OUT}/06-presence.png` })

// Alice edits while Bob is idle -> Bob's page updates in place, no reload.
await alice.click('.ProseMirror p')
await alice.keyboard.press('End')
await alice.keyboard.type(' (Alice edit)')
await alice.waitForFunction(savedText, { timeout: 10000 })
await bob.waitForFunction(() => document.querySelector('.ProseMirror')?.textContent.includes('(Alice edit)'), { timeout: 15000 })
check('Live update: idle collaborator receives the change without reloading', true)

// Both type at once -> the later save opens the resolver with both versions.
await bob.click('.ProseMirror p')
await bob.keyboard.press('End')
await alice.click('.ProseMirror p')
await alice.keyboard.press('End')
await alice.keyboard.type(' (Alice again)')
await alice.waitForFunction(savedText, { timeout: 10000 })
await bob.keyboard.type(' (Bob edit)')
await bob.waitForSelector('.conflict-dialog[open]', { timeout: 15000 })
await bob.waitForFunction(() => document.querySelectorAll('.compare-body')[0]?.textContent.includes('(Alice again)'), { timeout: 10000 })
const compare = await bob.$$eval('.compare-body', (els) => els.map((e) => e.textContent))
check('Conflict resolver shows both versions', compare[0].includes('(Alice again)') && compare[1].includes('(Bob edit)'))
await bob.screenshot({ path: `${OUT}/07-conflict.png` })
for (const b of await bob.$$('.conflict-dialog footer button')) {
  if ((await b.evaluate((e) => e.textContent)).includes('Keep my version')) {
    await b.click()
    break
  }
}
await bob.waitForFunction(() => !document.querySelector('.conflict-dialog[open]'), { timeout: 10000 })
await alice.waitForFunction(() => document.querySelector('.ProseMirror')?.textContent.includes('(Bob edit)'), { timeout: 15000 })
check("Keep my version saves Bob's text and Alice receives it live", true)

// Dashboard search
await carol.goto(BASE, { waitUntil: 'networkidle2' })
await carol.waitForSelector('.doc-section')
await carol.type('.search input', 'sprint')
const visible = await carol.$$eval('.doc-card .doc-title', (els) => els.map((e) => e.textContent))
check('Search filters by content', visible.length === 1 && visible[0] === 'sample-import')
await carol.screenshot({ path: `${OUT}/08-search.png` })

// 8. Mobile layout
const mobile = await newPage(carolCtx)
await mobile.setViewport({ width: 390, height: 844, isMobile: true })
await mobile.goto(docUrl, { waitUntil: 'networkidle2' })
await mobile.waitForSelector('.ProseMirror')
await mobile.screenshot({ path: `${OUT}/09-mobile.png` })

console.log('console/page errors:', errors)
await browser.close()
