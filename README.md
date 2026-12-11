# Ajaia Docs: a lightweight collaborative document editor

A small full-stack document editor inspired by Google Docs: rich-text editing with autosave, file import, and owner/editor/viewer sharing, deployed with persistent storage.

> **Live app:** https://ajaia-docs-tau-five.vercel.app · **Walkthrough video:** https://www.loom.com/share/fe36819e23db469da6f47cb0b8c1007c

**Demo accounts** (password `demo1234` for all, or one-click buttons on the login screen):

| Account | Seeded role on the "Welcome to Ajaia Docs" document |
|---|---|
| `alice@ajaia.demo` | **Owner** (can edit, rename, share, delete) |
| `bob@ajaia.demo` | **Editor** (can edit and rename) |
| `carol@ajaia.demo` | **Viewer** (read-only) |

Use two browsers (or one normal + one private window) to be two users at once.

![Editor with live presence](docs/screenshots/06-presence.png)

## What works

- **Documents:** create, rename (click the title), edit, delete (owner), reopen later. Autosaves 800 ms after typing stops, plus `Ctrl+S`, with a visible save status.
- **Rich text:** bold, italic, underline, strikethrough, headings H1–H3, bulleted and numbered lists, quotes, dividers, clear formatting, undo/redo, keyboard shortcuts and a live word count.
- **File import:** `.txt`, `.md` and `.docx` (up to 2 MB) become a **new editable document** that keeps headings, bold/italic and lists. Unsupported or broken files get a clear error. The limits are shown next to the Import button.
- **Sharing:** the owner shares by email as **Can edit** or **Can view**, can change the role, and can remove access. The dashboard separates **My documents** from **Shared with me** (with owner name and role badge). Viewers get a read-only editor with no toolbar.
- **Persistence:** Postgres in production (SQLite locally). Content is stored as sanitized HTML, so formatting survives a reload.
- **Live collaboration (without websockets):** a 5-second heartbeat shows **who else is in the document** (avatars, with a green dot for editing vs viewing). If someone saves while you're idle, **their changes appear in place**, with no reload.
- **Conflict resolver:** if two people edit at once, the later save opens a **side-by-side view of both versions**. You can *Keep my version*, *Use latest version* or *Copy my text*, so nobody's work is silently overwritten or lost. A warning appears as soon as someone else saves while you're typing.
- **Dashboard:** document cards with content previews, search across titles and content, sort by last edited or title, "Shared · N" and "Private" chips, skeleton loading and confirmation toasts.
- **Export:** Markdown (`.md`) download, and PDF via a print-optimised layout.
- **Security basics:** token auth on every API call; documents you can't access return 404 (their existence isn't leaked); all HTML is sanitized server-side (no scripts or event handlers can be shared).

## Run locally

Requirements: Python 3.12+, Node 20+.

```bash
# 1. API on http://127.0.0.1:8000 (SQLite, auto-seeded demo users)
cd backend
python -m venv .venv
.venv\Scripts\activate            # macOS/Linux: source .venv/bin/activate
pip install -r ../requirements.txt
python manage.py migrate
python manage.py seed_demo
python manage.py runserver

# 2. Web app on http://localhost:5173 (proxies /api to :8000)
cd frontend
npm install
npm run dev
```

Set `DATABASE_URL=postgres://…` to use Postgres instead of SQLite.

## Tests

```bash
cd backend && python manage.py test docs     # 17 API tests: access matrix, conflicts, XSS, import, presence, validation
cd frontend && npm run lint && npm run build  # lint + type-check
```

**End-to-end smoke test** (`e2e/smoke.mjs`, headless Chrome): drives the full reviewer flow with three users against a running app: create, format, autosave, reload, share, viewer mode, import, presence, live updates, resolving a conflict, and search (15 checks). Run it with `cd e2e && npm install && node smoke.mjs http://localhost:4173 out`. It needs `out/sample-import.md` (copy it from `docs/`) and a fresh database. GitHub Actions runs the API tests and the frontend lint/build on every push.

## Deployment (Vercel + Neon Postgres, both free)

`vercel.json` builds the React app as static files and runs Django as a Python serverless function (`api/index.py`) on the same domain. On a cold start the function applies migrations and seeds the demo accounts, so a fresh database needs no manual steps.

1. Import the GitHub repo in Vercel (Framework preset: **Other**).
2. In the project, open **Storage → Create → Neon (Postgres)** and connect it. This sets `DATABASE_URL` / `POSTGRES_URL`.
3. Optional: set `DJANGO_SECRET_KEY`. Then redeploy.

## Project layout

```
backend/            Django + DRF API
  docs/access.py    the one place that decides owner/editor/viewer permissions
  docs/content.py   HTML sanitizing + .txt/.md/.docx import
  docs/views.py     auth, documents, import, sharing endpoints
  docs/tests/       API tests
frontend/src/       React + TypeScript + Tiptap
  lib/useAutosave.ts   debounced autosave + optimistic concurrency
  lib/usePresence.ts   heartbeat: who's here + latest version for live updates
  components/ConflictDialog.tsx   side-by-side conflict resolver
  pages/               Login, Dashboard, Editor
api/index.py        Vercel entry point
e2e/smoke.mjs       browser smoke test
```

More detail: [ARCHITECTURE.md](ARCHITECTURE.md) · [AI_WORKFLOW.md](AI_WORKFLOW.md) · [SUBMISSION.md](SUBMISSION.md)
