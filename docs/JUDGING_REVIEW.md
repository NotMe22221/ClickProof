# ClickProof: judging review (Syntax Hacks 2026)

> Written for the original one-laptop version. Since then the README material it mentions (Devpost draft, video script,
> static hosting steps) has moved to [HACKATHON.md](HACKATHON.md).

Checked against the Devpost overview and rules on Dec 17, 2026 (read in a browser; Devpost blocks plain fetches).
Scores are an honest guess out of 5, not a prediction.

## What the judges look at

From the overview page:

- **Real problem:** "Someone would actually use this." A clear person, a clear problem, and a demo that shows it helping.
- **The build:** it works; the code, live link and features hold together; the hard parts are real.
- **Originality:** its own idea, or a familiar idea taken somewhere specific.
- **The demo:** a judge who has never seen it can tell what it does, who it is for and how to try it.

Required: description, live link, public code link with a README. The video is optional, but the overview page
says judges "watch this before anything" (3 minutes max).

**Prizes that fit:** the grand prizes, and **Best Demo Video** (20 CleanShot X licences). Best Agent-Powered App,
Best Login or Security and Best Use of Adaption don't fit the brief (no accounts, no AI in the app). Adding them
would mean inventing features, so they are left out on purpose.

## Scores

| Criterion | Now | Strength | Gap | Change that raises it most |
| --- | --- | --- | --- | --- |
| Real problem | 3.5 | Clear person (a founder with a landing page) and a clear question: can people find where to start? | No proof yet that a real founder used it. Every result anyone has seen came from the builder. | **You:** run it with 5 real people on a real page (yours, or a founder friend's with permission) and put one honest sentence about what you changed in the Devpost text. |
| The build | 4 | Works on the live link. 46 tests cover edge clicks, resizing, empty results, give-ups and the hidden-tab timer. Normalized coordinates, data stays in the browser, no demo data. | Checked only in Chromium on Windows. Safari, Firefox and touchscreens are untested. One device only (by design). | **You:** open the live link on a phone and in Safari or Firefox, run one tester, and note the result in the checklist. |
| Originality | 3 | First-click testing exists (paid tools like Optimal Workshop's Chalkmark). ClickProof's angle: a hallway test on **one laptop**, with no signups, a neutral handoff screen, hidden answers, and "clicks are not sales" built in. | A judge may see it as "a smaller Chalkmark". | Lead with the angle in the first line of the description and in the video: "test your landing page with five people in a café, no accounts". (Done in the video script.) |
| The demo | 2.5 → 4 | README now opens with the live link, a screenshot and a 2-minute "try it" path. | No video yet, and judges watch it first. | The narrated walkthrough in `video/` (made in this pass). **You:** upload it and paste the link into Devpost and the README. |

## What changed in this pass

1. **First 10 seconds:** on the home screen the main button now sits right under the intro, with a three-step "how
   it works" list below it. On a 375 px phone the button moved from 726 px to 411 px from the top, inside the first screen.
2. **Results reveal:** each test now opens with one plain sentence, e.g. "2 of 4 testers clicked the target first.
   1 clicked somewhere else. 1 gave up." It shows nothing until there are real answers. Each dot is now labelled
   with its tester number ("Tester 2: miss, 3.4 s"), matching the table rows (hover, or a screen reader).
3. **Accessibility:** checked hits vs misses. They already differ by shape (circle vs diamond) as well as color.
   The dot labels are read by screen readers.
4. **Phone layout:** checked home and results at 375 px wide. No sideways scrolling.
5. **README first screen:** live link first, a real screenshot of the empty home page, and a 2-minute try-it path.
6. Tests: 43 → 46 (headline wording, singular/plural, "no answers → no headline", dot numbering).

## Gaps this pass could not close

1. **No real users yet.** Only you can run real testers. Don't invent or borrow results.
2. **Untested browsers and devices** (Safari, Firefox, iPad and phone touch). Needs your devices.
3. **The video uses example clicks** made while recording, and says so on screen. A version with a real tester
   session (with their permission, or filming only the screen) would be stronger for "Real problem".
