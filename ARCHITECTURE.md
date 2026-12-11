# Architecture note

## What I prioritized and why

The brief rewards depth in a few areas over shallow coverage, so I picked the parts that make a shared editor **trustworthy** rather than feature-rich:

1. **An editing loop that never loses work.** Autosave with a visible status, `Ctrl+S`, a warning before closing with unsaved changes, and **optimistic concurrency**: every save sends the version it was based on, and the server rejects stale saves with `409`. Without real-time sync, two people editing at once is the most likely way to lose data, so I made it impossible to overwrite someone silently.
2. **Access rules that are easy to verify.** One module (`backend/docs/access.py`) decides owner/editor/viewer. Every endpoint goes through it, and the tests check the full role matrix. Documents you can't access return 404, not 403, so their existence isn't leaked.
3. **Safe shared content.** Content is HTML, and every write is sanitized server-side with an allow-list (`nh3`). Since documents are shared between users, a stored-XSS hole would be the most serious bug this app could have.
4. **Import that produces a real document.** `.txt`, `.md` and `.docx` are converted on the server into the same sanitized HTML the editor uses, so an imported file is immediately a normal, editable, shareable document.

## Stack

| Layer | Choice | Reason |
|---|---|---|
| Editor | **Tiptap 3** (ProseMirror) | Mature, schema-based rich text. Bold/italic/underline/headings/lists come from StarterKit, so effort went into the product, not the editor engine. |
| Frontend | React 19 + TypeScript + Vite | Typed API client; the editor page is lazy-loaded (the login and dashboard don't download the editor bundle). |
| API | Django 5 + DRF | Auth, ORM, migrations and validation are built in, which kept the backend small and well tested. |
| Storage | Postgres (Neon) in prod, SQLite locally | Same ORM code for both; `DATABASE_URL` switches between them. |
| Hosting | Vercel (static frontend + Python serverless function) | Free, no card, one domain for app + API, deploys on every push. |

## Data model

```
User (Django)            Document                          DocumentShare
  id, email, name   <-- owner_id                    +--  document_id
                         title, content (HTML)      |    user_id  (unique per document)
                         version  (optimistic lock) |    role: editor | viewer
                         updated_at, updated_by  ---+
```

Ownership is a column, not a share row, so a document always has exactly one owner and the owner can't be removed.

## Key decisions and tradeoffs

- **HTML, not ProseMirror JSON, as the stored format.** HTML is what imports produce and what Tiptap reads and writes natively. It's also readable in the database and can be sanitized with a standard library. The cost is that the schema isn't enforced server-side beyond the allow-list; Tiptap normalizes anything it doesn't understand on load.
- **Conflict detection instead of real-time collaboration.** CRDT/OT sync (e.g. Yjs plus a websocket server) is the "real" answer, but it doesn't fit a 4–6 hour timebox or serverless hosting. Optimistic locking gives the guarantee that matters most, no silent data loss, in about 20 lines.
- **Token auth with seeded users.** The brief allows simulated users. Real email/password checks and a DRF token give working, testable access control without building sign-up, email verification or password reset.
- **Migrate and seed on cold start.** This makes the deployment self-provisioning for reviewers. With concurrent cold starts on a brand-new database, the migration could race; that's acceptable for a demo and would be a release step in production.
- **Uploads aren't stored as files.** They're converted in memory and only the document is persisted. That avoids blob storage and fits "import into a new document". Attachments would need object storage (S3/Vercel Blob).

## Deliberately deprioritized

- Real-time co-editing, presence and cursors
- Comments and suggestion mode, version history, export
- Sign-up, password reset, organizations, link sharing
- Images, tables and file attachments inside documents
- Pagination and search on the dashboard (fine at demo scale)

## What I'd build next (2–4 hours)

1. **Version history:** store a snapshot per N saves, list them, and restore one. Cheap with the existing `version` column, and the most useful safety net after conflict detection.
2. **Presence:** show who else has the document open (polling a heartbeat endpoint), so conflicts are rare instead of just safe.
3. **Export to Markdown/PDF** and a "merge my changes" view on conflict instead of reload-only.
4. Move auth to httpOnly cookies, add rate limiting on login, and add Playwright tests to CI.
