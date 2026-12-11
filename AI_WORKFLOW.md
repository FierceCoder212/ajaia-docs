# AI workflow note

## Tools used

- **Claude Code** (Anthropic's agentic coding CLI, Claude Opus) as the main pair-programmer: it scaffolded the project, wrote most of the backend, frontend and tests, ran them, and drove a headless browser for end-to-end checks.
- No other code assistants. Library documentation (Tiptap, DRF, Vercel) was checked when behaviour was in doubt.

## Where AI materially sped things up

- **Scaffolding and boilerplate:** the Django/DRF setup, serializers, typed API client, CSS and Vercel configuration took minutes instead of hours.
- **Test writing:** the role-matrix tests, the XSS test and a minimal valid `.docx` generated in-test (so the import test needs no binary fixture).
- **Verification at speed:** a scripted end-to-end run (`e2e/smoke.mjs`) that signs in as three users, formats text, reloads, shares, imports a file and produces a real edit conflict. It took seconds per run, so it was re-run after every fix.

## AI output I changed or rejected

These are real examples from this build:

- **Autosave version bug (caught in review before running).** The first draft of `useAutosave` reset its stored version whenever the document object changed, and renaming or re-sharing a document changes that object. After a rename, the next save would have sent an out-of-date version and been wrongly rejected as a conflict. Fixed by initialising from the loaded document only (the editor remounts on every fresh load).
- **Toolbar stole focus (caught by the E2E test).** Characters typed right after clicking Bold went missing ("collaborative" was saved as "orative"), because the button took focus away from the editor. The fix keeps focus in the document (`preventDefault` on toolbar mousedown), which also preserves the selected text.
- **Own-save race in live updates (caught in review).** The first version of "someone else saved a newer version" compared only version numbers. A heartbeat landing while this tab's own save was still in flight would have shown a false warning about *yourself*. Fixed by ignoring versions saved by the current user.
- **First conflict UX was rejected as not good enough.** The original conflict banner only offered "Reload latest", which discarded the second person's edits. It was replaced with a side-by-side resolver that keeps both versions until the user decides.
- **Rejected Vercel's suggested "multi-service" config.** On import, Vercel proposed splitting the repo into three services with internal bindings. That's unnecessary for one API plus static files, so I kept a single `vercel.json` with a Python function and SPA rewrites.
- **Error messages:** the generated error handler prefixed field names ("email: No user with that email…"). It read like a stack trace, so it was changed to show the message only.
- **Test speed:** the first test run took 29 s because of password hashing. A fast hasher in tests brought it to about 1 s.
- **Storage format:** storing ProseMirror JSON was considered and rejected in favour of sanitized HTML (see ARCHITECTURE.md), because imports, sanitizing and debugging are all simpler with HTML.

## How correctness, UX and reliability were verified

- **17 API tests** (`backend/docs/tests`): owner/editor/viewer/stranger matrix, revoked access becomes 404, concurrent save becomes 409 with the original content kept, script and `javascript:` stripping, `.md`/`.txt`/`.docx` import, invalid file types, presence and previews, validation messages.
- **End-to-end browser run** with three simultaneous users (15 checks, including presence, live updates and resolving a real conflict), plus a 390 px mobile check. All checks pass with zero console errors. Screenshots are in `docs/screenshots/`.
- **Manual review** of every diff, with particular attention to the access checks in `views.py`/`access.py` and the autosave state machine, which are the two places where a subtle bug costs the most.
- **Production check** after deploying: the same flows against the live URL with the Postgres database.

The rule I followed: AI drafts, but nothing merges until a test or a direct observation shows it works, and the parts with security or data-loss consequences get a line-by-line read.
