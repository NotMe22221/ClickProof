# ClickProof at Syntax Hacks 2026

ClickProof started as an entry for [Syntax Hacks 2026](https://syntax-hacks-2026.devpost.com/) (submission period:
Dec 13, 2026 11:00 PM CST to Jan 17, 2027 4:00 PM CST). This page keeps the hackathon material that used to be in the
README. It describes the original one-laptop version, live at <https://clickproof-seven.vercel.app>.

See also [PLAN.md](PLAN.md), [JUDGING_REVIEW.md](JUDGING_REVIEW.md), [SUBMISSION_CHECKLIST.md](SUBMISSION_CHECKLIST.md)
and [KEY_FUNCTIONS.md](KEY_FUNCTIONS.md).

![The original home screen](img/home.png)

## Devpost description (draft)

> Edit this into your own words before submitting. Judges score clarity, and the rules ask you to name what you
> didn't make yourself. Replace every _italic placeholder_ with your own real results; don't invent numbers.

**Inspiration.** Founders ship landing pages and then wonder why nobody signs up. Often people simply can't find
where to start. Proper usability tools need accounts, panels and budgets. A founder at a meetup has a laptop and five
friends.

**What it does.** ClickProof runs a first-click test on one device. The founder loads a screenshot of their own page,
writes a task like "Start your first free project" and draws the target. Each tester presses Begin, clicks once (or
says they can't find it) and hands the laptop on. Results overlay every first click on the screenshot and show hits
out of attempts, give-ups and median time to click, for version A and version B separately. It is honest about its
limits: clicks are not sales, and five testers are clues, not proof.

**How we used it.** _Describe your own test: whose page, what task, how many testers, what you saw and what you
changed. Use only results you actually collected._

**How we built it.** React, TypeScript and Vite, with no backend. Clicks are stored as fractions of the image's
width and height, so they line up at any screen size. Data stays in the browser's local storage, with a delete
button. The app ships empty: no sample data, only what your testers do.

**Challenges.** Making the timer fair (it starts only after the screenshot has loaded and the tester presses Begin,
even in a background tab), keeping the handoff screen neutral, and measuring clicks on the image itself so they
survive resizing and scrolling.

**Accomplishments.** It needs no accounts or backend, and 46 automated tests cover edge clicks, resizing, empty
states, give-ups and the timer.

**What we learned.** _(write your own)_

**What's next.** Shuffling A/B automatically between testers, multiple tasks per session, and an optional
"why did you click there?" follow-up question.

**Built with:** react, typescript, vite, vitest, testing-library, claude-code.

## 90-second walkthrough (video script)

Before recording: pick a real page of yours, take a screenshot, and run a real session with real testers (with
their permission to appear on video, or film only the screen). Use their actual results.

| Time | On screen | Say |
| --- | --- | --- |
| 0:00–0:10 | Empty first screen | "Founders often lose signups because people can't find where to start. ClickProof checks that with one laptop and a few people." |
| 0:10–0:30 | Set up: load **your own** screenshot, type the task, drag the target box | "I load a screenshot of my own page, write the task, and draw a box over the right button. Testers never see this box." |
| 0:30–0:55 | Start testers → handoff → task → Begin → a **real tester** clicks | "Each tester sees the task and presses Begin; the timer starts only once the page is showing. One click, or 'I can't find it'. Then a neutral screen says to hand the laptop on, so nobody learns how the last person did." |
| 0:55–1:15 | End session (two steps) → Results from **your real session** | "When everyone's done, I end the session. Here's every first click on my page: hits out of attempts, give-ups and median time to click." Say one real thing you learned. |
| 1:15–1:25 | Point at the "Clicks are not sales" note; resize the window | "It's honest: clicks aren't sales. And because clicks are stored as fractions of the image, they line up at any screen size." |
| 1:25–1:30 | Delete button | "No accounts, nothing uploaded, and one button deletes it all. That's ClickProof." |

## Deploy as a static site

`npm run build` produces a plain static site in `dist/` (HTML, one JS file, one CSS file, a favicon). It uses
relative paths (`base: './'` in `vite.config.ts`), so it works at a domain root or in a sub-folder. There are no
environment variables and no secrets. Pick any static host, for example:

**Netlify (drag and drop)**
1. `npm run build`
2. Sign in at netlify.com, open *Sites*, and drag the `dist` folder onto the deploy area.

**Vercel**
1. Push the repository to GitHub.
2. In Vercel, *Add New → Project*, import the repo. It detects Vite: build command `npm run build`, output `dist`.
   Or, from the project folder: `npm i -g vercel` then `vercel` (preview) and `vercel --prod`.

**GitHub Pages**
1. Push the repository to GitHub.
2. Add a workflow that runs `npm ci && npm run build` and publishes `dist/` with `actions/upload-pages-artifact`
   and `actions/deploy-pages`, then set *Settings → Pages → Source* to *GitHub Actions*. Because paths are
   relative, the `/<repo-name>/` sub-path needs no extra config.

**Cloudflare Pages:** connect the repo, build command `npm run build`, output directory `dist`.

Live at <https://clickproof-seven.vercel.app> (Vercel, production). The project is connected to the GitHub repo, so every push to `main` redeploys it. Code: <https://github.com/NotMe22221/ClickProof>.
