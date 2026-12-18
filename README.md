# ClickProof

**Try it now: <https://clickproof-seven.vercel.app>** · Code: <https://github.com/NotMe22221/ClickProof> · Video: _add after you upload it_

**A first-click test for startup founders, on one laptop.** Load a screenshot of your own page, write one task
(for example *"Start your first free project"*), draw a box over the right place to click, then hand the laptop to
five people. ClickProof shows where each person clicked first, how many found the target, who gave up and how long
they took.

![ClickProof home screen: "Can people find where to start?" with a Set up my test button](docs/img/home.png)

**Try it in 2 minutes:** open the live link, press **Set up my test**, load any screenshot of your own page, type a
task, drag a box over the right spot, press **Start testers on Test A** and play the tester yourself. Then press
**End session** → **I'm the founder, show results**.

- No accounts, no API keys, no backend. Screenshots are read by your browser and stay in it.
- Testers never see the target, the founder controls or anyone else's answers.
- The app ships with **no sample or made-up data**. It starts empty and only ever shows what your own testers did.
- **Clicks are not sales.** A first click on the target shows that someone found where to start a task on a
  screenshot. It does not predict signups, purchases or revenue.

Built for [Syntax Hacks 2026](https://syntax-hacks-2026.devpost.com/) (submission period: Dec 13, 2026 11:00 PM CST
to Jan 17, 2027 4:00 PM CST).

---

## Try it locally

You need [Node.js](https://nodejs.org/) 22 or newer.

```powershell
npm install
npm run dev
```

Open the address it prints (usually <http://localhost:5173>). The first screen is empty: press **Set up my test**.

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the app with live reload |
| `npm test` | Run the automated tests once (Vitest) |
| `npm run build` | Type-check and build the static site into `dist/` |
| `npm run preview` | Serve the built `dist/` folder locally |
| `npm run lint` | Lint with oxlint |

## How to use it

You need: a screenshot of your own page (PNG, JPEG or WebP) and a few people willing to try it.

1. **Set up (founder).** Press *Set up my test*. For Test A: write the task, load your screenshot, and drag on it to
   draw the target. Fine-tune the box with the percent fields if you need to.
2. **Optional Test B.** Load a second version of the page as Test B. A and B are separate tests with separate
   results; run them as separate sessions (or swap halfway through your testers).
3. **Run a session.** Press *Start testers on Test A*. The app switches to tester mode: no menus, no target.
4. **Each tester:** presses *I'm the tester*, reads the task, presses *Begin* (enabled only once the screenshot has
   loaded), then clicks once or presses *I can't find it*. A neutral "hand the device to the next person" screen
   follows, the same for everyone.
5. **End the session.** On the handoff screen, *End session (for the founder)* asks again before showing results,
   so a tester can't open them by accident.
6. **Results.** Each test shows your screenshot with every click on top (green circles = hits, orange diamonds =
   misses, dashed box = target), hits out of attempts, give-ups, misses and median time to click. You can download
   a CSV.
7. **Delete.** *Delete Test A/B* or *Delete all my ClickProof data* removes screenshots and responses from this
   browser.

## The coordinate math, in simple words

Screens are different sizes, and the same screenshot can be shown 1200 pixels wide on a laptop and 340 pixels wide
on a phone. So ClickProof never stores "pixel 600". It stores **"how far across the picture"**, as a fraction:

- `x = (where you clicked − left edge of the picture) ÷ width of the picture`
- `y = (where you clicked − top edge of the picture) ÷ height of the picture`

So `x = 0` is the left edge, `x = 1` is the right edge and `x = 0.5` is exactly halfway, whatever size the picture
is on screen. Clicking the middle of a button on a big screen and on a small screen gives the same numbers.

- The edges are measured on the **picture itself**, not the page or the window, so scrolling, margins and the task
  bar above it don't change anything.
- A click a fraction of a pixel past the edge is pulled back to 0 or 1 ("clamped"), so nothing lands outside.
- The target box is stored the same way: left, top, width and height as fractions of the picture.
- **Hit or miss:** a click is a hit when its `x` is between the box's left and right sides and its `y` is between
  the top and bottom. Exactly on the border counts as a hit.
- **Drawing it back:** to put a dot on the results screen we do the reverse, `left = x × 100%` and `top = y × 100%`
  of the picture. Because the dots use percentages, they stay on the right spot when you resize the window.
- Big screenshots (wider than 1600 pixels) are scaled down before saving so they fit in browser storage. They keep
  the same shape, so the fractions still match.

The code is in [`src/lib/geometry.ts`](src/lib/geometry.ts) and tested in
[`src/lib/geometry.test.ts`](src/lib/geometry.test.ts). [`docs/KEY_FUNCTIONS.md`](docs/KEY_FUNCTIONS.md) walks
through the three most important functions.

### What the numbers mean

- **Attempts** = every tester, including those who gave up.
- **Hits** = clicks inside the target. Shown as "hits of attempts".
- **Gave up** = testers who pressed *I can't find it*.
- **Median time to click** = the middle time over all clicks (hits and misses), from the moment the screenshot
  appeared after *Begin*. Give-ups are not included. The hits-only median is shown underneath.
- With five testers these are clues about what to fix, not statistics. ClickProof does not declare an A/B "winner".

## Privacy and data

- Screenshots are read with the browser's FileReader. Nothing is uploaded; the app makes no network requests with
  your data.
- Your study is saved in this browser's `localStorage` under one key (`clickproof.study.v1`), so a refresh doesn't
  lose answers. Clearing site data or pressing *Delete all my ClickProof data* removes it.
- Testers are not asked for names or any personal details.
- There is no built-in sample data. The automated tests use small made-up fixtures, which live only in `*.test.*`
  files and are never included in the built app.

## Tests

`npm test` runs 46 tests (Vitest + Testing Library + jsdom):

- **Clicks at edges:** corners give exactly 0 and 1, sub-pixel overshoot is clamped, border clicks are hits, a target
  touching the image edge still catches a corner click.
- **Resizing:** the same spot on a full-size and a quarter-size copy gives the same numbers; a tester clicking the
  corner of a smaller rendered image is recorded as (1, 1).
- **Empty states:** a fresh browser shows "Nothing here yet" and leads to setup; a test with no responses shows "No
  responses yet", `0 of 0`, a dash for the median, and disables CSV; nothing is saved until you add something.
- **Give-ups:** counted as attempts, not as clicks, and left out of the median time.
- **No invented data:** leftover sample or demo data from older builds is dropped when loading.
- **Timer:** Begin stays disabled until the screenshot loads; clicks before Begin are ignored; the timer still
  starts if the browser pauses animation frames (hidden tab).
- Also: a second click from the same tester is ignored, the handoff screen reveals nothing, dragging a target works
  in either direction, delete wipes storage, tampered storage is ignored, CSV export neutralizes spreadsheet
  formulas.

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

## Credits

**Libraries** (all open source):
- [React](https://react.dev/) 19 and React DOM: user interface.
- [Vite](https://vite.dev/) 8 with [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react): dev server
  and build. Project started from the official `create-vite` `react-ts` template (template content replaced; the
  lint config `.oxlintrc.json` and the `tsconfig` files come from the template).
- [TypeScript](https://www.typescriptlang.org/): types.
- [Vitest](https://vitest.dev/), [jsdom](https://github.com/jsdom/jsdom),
  [Testing Library](https://testing-library.com/) (`@testing-library/react`, `@testing-library/dom`,
  `@testing-library/jest-dom`): tests.
- [oxlint](https://oxc.rs/): linting.

**AI:** Built with help from Claude (Anthropic) in Claude Code. Claude wrote the first version of the code, tests and
this README; see [`AI_USE_LOG.md`](AI_USE_LOG.md) for what was AI-written and what the team must write, check and
test themselves.

**Assets:** the favicon is a simple target drawn in SVG for this project. No images, fonts or icons were copied from
elsewhere; the app uses the device's system font.

---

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

## Known limits (not yet verified)

- Tested in automated tests (jsdom) and by hand in a Chromium-based browser on Windows, at desktop and phone width.
  **Not yet checked:** Safari, Firefox, real touchscreens and tablets, and very tall full-page screenshots.
- The CSV download is covered by tests but was not clicked through by hand.
- Storage space depends on the browser (often about 5 MB). Two large screenshots can exceed it; the app then shows
  a warning and keeps working in the open tab.
- One study per browser. Each new screenshot for a test clears that test's old responses (it asks first).
