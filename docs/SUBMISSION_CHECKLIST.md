# Syntax Hacks 2026: submission checklist for ClickProof

> Written for the original one-laptop version. Since then the README material it mentions (Devpost draft, video script,
> static hosting steps) has moved to [HACKATHON.md](HACKATHON.md).

Rules read on Dec 17, 2026 from <https://syntax-hacks-2026.devpost.com/rules>, the overview page and
<https://syntax-hacks-2026.devpost.com/details/dates>. Re-check them before submitting in case they change.

Legend: ✅ done and checked · ⬜ you must do it · ⚠️ needs your judgment

## Required by the rules

| # | Requirement (from the rules) | Status | What proves it |
| --- | --- | --- | --- |
| 1 | High school or college student, 13 or older | ⬜ | You confirm this when you register on Devpost. |
| 2 | Solo or a team of up to 4; everyone on one team only; add every teammate to the submission | ⬜ | Devpost submission's team list. |
| 3 | Not in an excluded country/territory (Brazil, Crimea, Cuba, Iran, North Korea, Quebec, Russia) | ⬜ | Your own eligibility. |
| 4 | Built during the hackathon (after Dec 13, 2026 11:00 PM CST); no code, design or content made before the start | ✅ | All files were created Dec 17, 2026 (`PLAN.md`; `AI_USE_LOG.md`; the first GitHub commit is dated Dec 17, 2026). |
| 5 | Name anything you didn't create and what you used it for | ✅ / ⬜ | README "Credits" lists libraries, the Vite template and Claude. ⬜ Copy this into the Devpost description. |
| 6 | Not a reskin of a template or someone else's repo | ✅ | Only the empty Vite starter was used; all app code is new (`src/`). |
| 7 | One project submitted on Devpost before **Jan 17, 2027, 4:00 PM CST** | ⬜ | Devpost "My projects" shows it submitted. |
| 8 | Project description: what it does, who it is for, how to try it | ⚠️ | Draft in README "Devpost description". ⬜ Rewrite in your own words and add your real test results. |
| 9 | Website or live link where judges can open it | ✅ | <https://clickproof-seven.vercel.app> (Vercel production, deployed Dec 17, 2026). Opens without login; a tester run worked there. Pushes to `main` redeploy it. ⬜ Open it in a private window yourself before submitting. |
| 10 | Public GitHub/GitLab/Replit code link with a README that has setup steps | ✅ | <https://github.com/NotMe22221/ClickProof> (public, pushed Dec 17, 2026). README has setup steps. Push again after any changes. |
| 11 | If a private API key is needed, give a test key or recorded path | ✅ | Not applicable: no keys, no accounts. |
| 12 | Respectful conduct; nothing illegal, harmful, or that attacks systems | ✅ | The app only reads files the user picks and stores them locally. |
| 13 | Don't hide who built it | ⬜ | Put your name(s) on the Devpost submission; the README can list them too. |

## Optional but recommended

| Item | Status | Notes |
| --- | --- | --- |
| Video, max 3 minutes ("judges watch this before anything") | ⬜ | 90-second script in README. Use your own screenshot and real testers. |
| Pitch deck (PDF or Slides) | ⬜ | Problem → what you built → how it works. |
| Best Demo Video prize (CleanShot X) | ⬜ | Same video. |

## Judging criteria and what to show

| Criterion | What to show |
| --- | --- |
| Real problem | A real founder page (yours) and real tester results: what they missed and what you'd change. |
| The build | Live link works; 46 tests pass; coordinate math explained (README + `docs/KEY_FUNCTIONS.md`). |
| Originality | Single-device, no-account first-click testing with a neutral handoff and honest "clicks are not sales" framing. |
| The demo | A judge can open the link, press "Set up my test" and understand it from the empty state. |

## Pre-submission review (Dec 17, 2026)

**Checks run**
- `npm test`: 46 tests in 5 files, all passing (was 43 before the judging pass).
- `npm run build`: passes. Output: `index.html`, 1 JS (~240 kB, ~75 kB gzipped), 1 CSS, favicon.
- `npm run lint`: no warnings.
- `npm audit`: 0 vulnerabilities.
- Built bundle scanned for "demo", "sample", "Brightbarn", "fictional": none found.

**Manual run from a clean session** (storage cleared, Chromium-based browser, Windows):
empty first screen → Set up my test → loaded a plain generated test PNG (not shipped) → drew a target by dragging
→ typed a task → started testers → tester 1 hit, tester 2 miss, tester 3 gave up → two-step end session →
results showed 1 of 3, 1 gave up, 1 missed, median 3.4 s, dots in the right places. No console errors from the
final code.

**Issues found and fixed**
1. **Timer could fail to start** (biggest issue). In a hidden or background tab the browser pauses animation frames,
   and the timer waited only on them, so clicks were ignored and "I can't find it" stayed disabled. Fixed with
   `afterPaint` (frames or a 100 ms backup, whichever comes first) plus two tests.
2. **Tester screens opened scrolled down.** Starting a session from the bottom of the setup page left the Begin card
   half off-screen. Each screen change now scrolls to the top.
3. **Demo mode and sample data removed** (user decision): no fictional page, no SAMPLE responses, no demo button.
   Older stored sample/demo data is dropped on load. Test fixtures exist only in `*.test.*` files.

**Audit**
- Secrets: none. No `.env` files, keys, tokens or passwords in the code or docs.
- Network: the app makes no requests with user data; no external URLs in `src/`, `public/` or `index.html`.
- Copied assets: none. The favicon was drawn for this project; system font only. Template config files are credited.
- Misleading data: none shipped. The Devpost draft and video script now tell you to use only results you collected.
- Claims checked: "no accounts / no API keys / no backend" ✅; "screenshots stay in this browser" ✅;
  removed an earlier "works offline" claim (not verified: a reload needs the site to be reachable).

**Not verified**
- Safari, Firefox, iPad/Android touch input, very tall screenshots.
- The CSV download button by hand (logic is unit-tested).
- The live site was checked in one Chromium-based browser only (setup, one tester, results).
- How first-time testers understand the instructions (needs real people).
