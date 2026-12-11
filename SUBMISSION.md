# Submission: Ajaia Full Stack Product Engineer

**Candidate:** Abdullah Farooq · dev.abdullahfarooq@gmail.com

## Links

- **Live app:** _LIVE_URL_
- **Source:** _REPO_URL_ (also included in this folder)
- **Walkthrough video:** see `VIDEO_URL.txt`

## Test accounts

Password `demo1234` for all (or use the one-click buttons on the login screen):

- `alice@ajaia.demo`: owner of "Welcome to Ajaia Docs"
- `bob@ajaia.demo`: can edit it
- `carol@ajaia.demo`: can view it (read-only)

Tip: use a normal window and a private window to act as two users at once (e.g. try a simultaneous edit).

## What's included

| Item | Location |
|---|---|
| Source code | `backend/` (Django API), `frontend/` (React app), `api/` (Vercel entry) |
| Setup and run instructions | `README.md` |
| Architecture note | `ARCHITECTURE.md` |
| AI workflow note | `AI_WORKFLOW.md` |
| This file | `SUBMISSION.md` |
| Walkthrough video URL | `VIDEO_URL.txt` |
| Screenshots | `docs/screenshots/` |
| Automated tests | `backend/docs/tests/` (14 API tests), `e2e/smoke.mjs` (browser smoke test) |
| Sample file for import | `docs/sample-import.md` |

## Status

**Working end to end:** sign-in with seeded users · create / rename / edit / delete · rich text (bold, italic, underline, strike, H1–H3, bulleted/numbered lists, quotes, undo/redo) · autosave with status and `Ctrl+S` · import of .txt / .md / .docx as new documents · sharing as Can edit / Can view, changing roles, removing access · owned vs shared sections · read-only viewer mode · Postgres persistence · conflict detection for simultaneous edits · server-side HTML sanitizing.

**Stretch included:** role-based sharing permissions (editor vs viewer).

**Not built (deliberately):** real-time co-editing and presence, comments, version history, export, sign-up and password reset, images and tables.

**Next 2–4 hours:** version history with restore, presence ("Bob is viewing"), Markdown/PDF export, and a merge view on conflict. See ARCHITECTURE.md.
