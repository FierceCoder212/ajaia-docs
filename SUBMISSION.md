# Submission: Ajaia Full Stack Product Engineer

**Candidate:** Abdullah Farooq · dev.abdullahfarooq@gmail.com

## Links

- **Live app:** https://ajaia-docs-tau-five.vercel.app
- **Source:** https://github.com/FierceCoder212/ajaia-docs (also included in this folder)
- **Walkthrough video:** https://www.loom.com/share/fe36819e23db469da6f47cb0b8c1007c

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
| Automated tests | `backend/docs/tests/` (17 API tests), `e2e/smoke.mjs` (15-check browser test) |
| Sample file for import | `docs/sample-import.md` |

## Status

**Working end to end:** sign-in with seeded users · create / rename / edit / delete · rich text (bold, italic, underline, strike, H1–H3, bulleted/numbered lists, quotes, undo/redo) · autosave with status and `Ctrl+S` · import of .txt / .md / .docx as new documents · sharing as Can edit / Can view, changing roles, removing access · owned vs shared sections · read-only viewer mode · Postgres persistence · server-side HTML sanitizing · dashboard search, sort and previews.

**Stretch included:**
- Real-time collaboration indicators: live presence avatars, editing vs viewing, plus in-place updates when others save
- Role-based sharing permissions (Can edit / Can view)
- Export to Markdown and PDF
- A side-by-side conflict resolver (keep mine / use latest / copy mine)

**Not built (deliberately):** character-level co-editing and remote cursors (needs CRDT and websockets), comments, version history, sign-up and password reset, images and tables.

**Next 2–4 hours:** version history with restore, paragraph-level auto-merge on conflict, and httpOnly cookie auth. See ARCHITECTURE.md.
