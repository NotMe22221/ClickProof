# ClickProof: plan and build-window check

> Written for the original one-laptop version. Since then the README material it mentions (Devpost draft, video script,
> static hosting steps) has moved to [HACKATHON.md](HACKATHON.md).

## Build window (checked Dec 17, 2026)

Source: <https://syntax-hacks-2026.devpost.com/details/dates> and <https://syntax-hacks-2026.devpost.com/rules>

| Period | Begins | Ends |
| --- | --- | --- |
| Submissions | **Dec 13, 2026, 11:00 PM CST** | **Jan 17, 2027, 4:00 PM CST** |
| Judging | Jan 18, 2027, 8:00 AM CST | Jan 30, 2027, 4:00 PM CST |
| Winners announced | | Jan 31, 2027, 8:00 AM CST |

The rules say the project must be made between the start time and the deadline. Brainstorming, learning and setting
up accounts before the start are fine. The period had already started on Dec 17, so building was allowed. All code
in this folder was written on Dec 17, 2026.

Other rules that matter:
- Students aged 13+; solo or teams of up to 4.
- Any language, framework, API or AI tool is allowed. Name everything you didn't make (see README Credits).
- Required: project description, website/live link, public code link with a README. Video optional (max 3 min).
- Judging: real problem, the build, originality, the demo.

## Approach

- React + TypeScript + Vite, static site, no backend, no accounts, no API keys.
- Founder setup → tester mode (no admin controls) → neutral handoff → results only after a two-step "end session".
- Clicks stored as fractions of the image (0–1) so they work at any size.
- Study saved in `localStorage`, with delete buttons. No demo mode and no sample data: the app starts empty.
- Tests for edges, resizing, empty states, give-ups and the timer. Fake data only in test files.

## Still to do (owner: the student)

- [ ] Try it with 5 real people on your own site's screenshot; note what confused them.
- [ ] Work through `SUBMISSION_CHECKLIST.md`.
- [ ] Check in Safari/Firefox and on a touchscreen if you can.
- [ ] Rewrite the Devpost description in your own words; fill in "What we learned".
- [ ] Record the 90-second video (script in README).
- [ ] Create the public repo and deploy (see README). Not done by Claude.
- [ ] Submit on Devpost before **Jan 17, 2027, 4:00 PM CST**.
