# AI use log: ClickProof

Tool: Claude (Anthropic), in Claude Code. Date: Dec 17, 2026 (during the Syntax Hacks submission period).

## What Claude did

- Read the Syntax Hacks rules and schedule pages and confirmed the build window (see `docs/PLAN.md`).
- Scaffolded the project with the official `create-vite` React + TypeScript template, then replaced the template
  content.
- Wrote all application code in `src/`: coordinate math, stats, storage, image loading, CSV export, and the setup,
  tester, handoff and results screens, plus CSS.
- Wrote the 42 automated tests and ran `npm test`, `npm run build` and `npm run lint` (all passing on Dec 17, 2026).
- Checked the app by hand in the built-in browser: a tester flow at desktop and phone width, a PNG upload
  (downscaled from 2000×1000 to 1600×800), drawing a target by dragging, a give-up, persistence after a reload, the
  delete button, and the production build via `vite preview`.
- Wrote `README.md` (setup, coordinate math, deployment steps, credits, Devpost draft, 90-second script) and this log.

### Later the same day (Dec 17, 2026): demo removal and pre-submission review

- At the user's request, removed demo mode entirely: the fictional "Brightbarn" page, the 16 SAMPLE responses and the
  "Try the demo" button. The app now starts with an empty state that leads to "Set up my test". Small made-up
  fixtures remain only inside `*.test.*` files, which are not part of the built app.
- Re-ran tests (43 passing), build, lint and `npm audit`, and walked through the main flow with cleared storage,
  using a plain generated test image (kept outside the project, not shipped).
- Fixed two bugs found in that run: the timer could fail to start in a background tab (`src/lib/afterPaint.ts`), and
  tester screens opened scrolled down (`src/lib/scroll.ts`).
- Checked for secrets, copied assets, misleading data and unsupported claims (removed a "works offline" claim).
- Wrote `docs/SUBMISSION_CHECKLIST.md` and `docs/KEY_FUNCTIONS.md` (with a 3-question quiz).

### Git and GitHub (Dec 17, 2026, at the user's request)

- Initialized git with the user's GitHub noreply email (repo-local config only), committed, and created the
  **public** repo <https://github.com/NotMe22221/ClickProof> with the user's logged-in GitHub CLI, then pushed.
  The user chose public.

### Vercel (Dec 17, 2026, at the user's request)

- After the user confirmed, deployed to Vercel production with the user's logged-in Vercel CLI (via `npx`, no global
  install) as project `clickproof` on the team "Karthik's projects": <https://clickproof-seven.vercel.app>.
  Linking also connected the GitHub repo, so pushes to `main` redeploy. Checked the live site with one tester run.

### Open-source, self-hosted version (Dec 25, 2026, at the user's request)

On the branch `opensource/shareable-tests` only. `main` and the live Vercel site were not touched.

- Claude chose the design and wrote all of it: the server in `server/` (API, SQLite storage, upload checks, rate
  limits), the tester link and founder results pages, publishing, the five-second and preference tests, the follow-up
  question, keyboard and touch support, and their tests.
- Claude wrote the Dockerfile, `docker-compose.yml`, CI workflow, issue templates, `README.md` (rewritten),
  `CONTRIBUTING.md`, `SECURITY.md`, `docs/SELF_HOSTING.md` and `docs/HOW_IT_MEASURES.md`. It moved the hackathon text
  from the README to `docs/HACKATHON.md`, and `PLAN.md` into `docs/`. The MIT license was requested by the user.
- Claude ran the automated tests (100 passing), lint and build, and used a scripted Chromium browser against the real
  server and the Docker container: publish, answer from a simulated phone by touch and from a desktop by keyboard, check
  that both clicks sit in the right place, close, and delete. The screenshots used were generated pictures, not shipped.
- No real people have tested this version, and it was not tried in Safari, in Firefox or on a real phone.
- `vercel.json` was added only to stop Vercel from deploying this branch.

## What Claude did NOT do

- Did not create accounts, submit to Devpost or spend money.

## What you (the student) must do yourself

- **Read and understand the code** well enough to explain it to judges. Start with `docs/KEY_FUNCTIONS.md` and
  try the quiz without looking at the answers.
- **Test with real people:** run a session with about five testers on your own screenshot. Automated tests can't
  tell you whether the instructions are clear.
- **Check other browsers/devices:** not yet tested in Safari, Firefox, or on real touchscreens.
- **Write in your own voice:** the Devpost description, "How we used it" (your real results only), "What we
  learned", and the video narration.
- **Record the demo video**, then submit before Jan 17, 2027, 4:00 PM CST.
- Keep the AI credit in the README and Devpost description (the rules ask you to name tools you didn't make).
- Add any changes you make yourself to this log so it stays accurate.
