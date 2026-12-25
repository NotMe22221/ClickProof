# The three most important functions in ClickProof

If a judge asks "how does it work?", these three answers cover it.

These describe the original one-laptop mode, and all three still run in both modes. With a server, `isHit` runs on
the server instead (`server/store.ts`), so a tester's page never knows the target. `TesterRun` now also shows the
five-second and preference tests; steps 1 to 4 below are the first-click test.

---

## 1. `toNormalized(clientX, clientY, box)` in `src/lib/geometry.ts`

**Job:** turn "where the mouse was on the screen" into "where on the screenshot the person clicked".

**Inputs:**
- `clientX`, `clientY`: the click position in screen pixels (from the click event).
- `box`: where the screenshot image is on the screen right now: its `left`, `top`, `width` and `height` (from
  `getBoundingClientRect()` on the `<img>`).

**What it does, step by step:**
1. If the image has no width or height yet (not laid out), it gives up and returns `null`.
2. It subtracts the image's left edge from the click's x. That's "how many pixels from the left side of the picture".
3. It divides by the image's width. Now it's a fraction: 0 = left edge, 1 = right edge, 0.5 = middle.
4. Same for y with the top edge and the height.
5. It "clamps" both numbers to stay between 0 and 1, so a click a hair past the edge still counts as on the edge.

**Why it matters:** the same spot on the picture gives the same numbers on a big laptop screen or a small phone,
so clicks and the target always line up. Everything else (hit testing, the results overlay, the CSV) uses these
fractions.

**Example:** the picture is 800 px wide starting at x = 100. A click at x = 500 gives (500 − 100) ÷ 800 = 0.5.

---

## 2. `summarize(responses, target)` in `src/lib/stats.ts`

**Job:** turn a list of tester answers into the numbers on the results page.

**Inputs:**
- `responses`: every saved answer for one test. Each is a click (with a point) or a give-up.
- `target`: the rectangle the founder drew, also in fractions (`x`, `y`, `w`, `h`).

**What it does:**
1. Goes through each answer and sorts it into one of three piles using `classify`:
   - **give-up** if the tester pressed "I can't find it";
   - **hit** if the click point is inside the target (`isHit`: x between left and right, y between top and bottom,
     edges included);
   - **miss** otherwise.
2. Counts the piles: `hits`, `misses`, `giveUps`, and `attempts` (everything).
3. Collects the times of all clicks (hits and misses) and finds the **median**: sort them and take the middle one
   (or the average of the two middle ones). Give-ups are left out, because "gave up after 20 seconds" isn't a time
   to click. It also works out the median for hits only.
4. If there are no clicks, the median is `null`, which the page shows as "—" instead of a made-up 0.

**Why median, not average?** One tester who wandered off for a minute would drag an average way up. The median is
the middle person's time, so one outlier can't distort it.

---

## 3. `TesterRun` (its `begin` and `finish` steps) in `src/components/TesterRun.tsx`

**Job:** run one tester's turn fairly: one answer, timed from the moment they can actually see the page.

**What happens:**
1. The screenshot starts loading while still hidden. The **Begin** button says "Loading…" and is disabled until the
   image's `onLoad` fires, so a slow image can't eat into someone's time.
2. **`begin`**: when the tester presses Begin, the screenshot is shown. The start time is recorded with
   `afterPaint`, which waits for the browser to actually draw the page (two animation frames). Browsers pause
   animation frames in background tabs, so a 100 ms backup timer makes sure the clock always starts.
3. Until the clock has started, clicks on the image are ignored.
4. **`finish`**: the first click on the image (measured with `toNormalized` on the image itself) or a press of
   "I can't find it" saves one answer: the kind, the point (or none) and `now − start` in milliseconds. A
   `doneRef` flag makes sure a double-click can't save two answers.
5. The parent (`TesterSession`) then shows the same neutral handoff screen for everyone.

**Why it matters:** this is what makes the numbers trustworthy: the timer is fair, there's exactly one answer per
person, and the next tester can't see how the last one did.

---

## Quiz

1. A screenshot is shown 400 px wide, starting 50 px from the left of the window. A tester clicks at x = 150.
   What `x` does ClickProof store?
2. Three testers clicked after 2 s, 3 s and 40 s, and a fourth gave up after 60 s. What median time to click is
   shown, and why isn't the 60 s included?
3. Why does the Begin button stay disabled until the screenshot has loaded?

---

### Answers

1. **0.25.** (150 − 50) ÷ 400 = 100 ÷ 400 = 0.25: a quarter of the way across the picture, whatever its size on
   screen.
2. **3.0 s.** The click times sorted are 2, 3, 40; the middle one is 3. The give-up is not a click, so it's counted
   under "Gave up" and left out of time to click. (The 40 s outlier doesn't drag it up, which is why we use the
   median.)
3. So the timer measures how long the person took to find the target, not how long the image took to load. If
   Begin worked early, a slow load would be counted as the tester being slow.
