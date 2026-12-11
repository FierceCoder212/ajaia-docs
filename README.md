# Ajaia Docs: a lightweight collaborative document editor

A small full-stack document editor inspired by Google Docs: rich-text editing with autosave, file import, and owner/editor/viewer sharing, deployed with persistent storage.

> **Live app:** _LIVE_URL_ · **Walkthrough video:** see `VIDEO_URL.txt`

**Demo accounts** (password `demo1234` for all, or one-click buttons on the login screen):

| Account | Seeded role on the "Welcome to Ajaia Docs" document |
|---|---|
| `alice@ajaia.demo` | **Owner** (can edit, rename, share, delete) |
| `bob@ajaia.demo` | **Editor** (can edit and rename) |
| `carol@ajaia.demo` | **Viewer** (read-only) |

Use two browsers (or one normal + one private window) to be two users at once.

![Editor](docs/screenshots/02-editor.png)

## What works

- **Documents:** create, rename (click the title), edit, delete (owner), reopen later. Autosaves 800 ms after typing stops, plus `Ctrl+S`, with a visible save status.
- **Rich text:** bold, italic, underline, strikethrough, headings H1–H3, bulleted and numbered lists, quotes, undo/redo, plus the usual keyboard shortcuts.
- **File import:** `.txt`, `.md` and `.docx` (up to 2 MB) become a **new editable document** that keeps headings, bold/italic and lists. Unsupported or broken files get a clear error. The limits are shown next to the Import button.
- **Sharing:** the owner shares by email as **Can edit** or **Can view**, can change the role, and can remove access. The dashboard separates **My documents** from **Shared with me** (with owner name and role badge). Viewers get a read-only editor with no toolbar.
- **Persistence:** Postgres in production (SQLite locally). Content is stored as sanitized HTML, so formatting survives a reload.
- **Safe concurrent edits:** each save carries the document version. If someone else saved first, the second save is **rejected with a "Reload latest" prompt** instead of silently overwriting their work.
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
cd backend && python manage.py test docs     # 14 API tests: access matrix, conflicts, XSS, import, validation
cd frontend && npm run lint && npm run build  # lint + type-check
```

**End-to-end smoke test** (`e2e/smoke.mjs`, headless Chrome): drives the full reviewer flow (create, format, autosave, reload, share, viewer mode, import, and a two-user conflict) against a running app. Run it with `cd e2e && npm install && node smoke.mjs http://localhost:4173 out`. It needs `out/sample-import.md` (copy it from `docs/`) and a fresh database. GitHub Actions runs the API tests and the frontend lint/build on every push.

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
  lib/useAutosave.ts   debounced autosave + conflict handling
  pages/               Login, Dashboard, Editor
api/index.py        Vercel entry point
e2e/smoke.mjs       browser smoke test
```

More detail: [ARCHITECTURE.md](ARCHITECTURE.md) · [AI_WORKFLOW.md](AI_WORKFLOW.md) · [SUBMISSION.md](SUBMISSION.md)
