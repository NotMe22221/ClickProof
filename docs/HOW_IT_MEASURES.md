# How ClickProof measures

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

The code is in [`src/lib/geometry.ts`](../src/lib/geometry.ts) and tested in
[`src/lib/geometry.test.ts`](../src/lib/geometry.test.ts). [`docs/KEY_FUNCTIONS.md`](KEY_FUNCTIONS.md) walks
through the three most important functions.

### What the numbers mean

- **Attempts** = every tester, including those who gave up.
- **Hits** = clicks inside the target. Shown as "hits of attempts".
- **Gave up** = testers who pressed *I can't find it*.
- **Median time to click** = the middle time over all clicks (hits and misses), from the moment the screenshot
  appeared after *Begin*. Give-ups are not included. The hits-only median is shown underneath.
- With five testers these are clues about what to fix, not statistics. ClickProof does not declare an A/B "winner".

On a shared study the server does the hit test itself, with the same function, and never tells the tester's page
the result. Testers get Test A or Test B in turn, so the two groups stay about the same size. In a preference test
everyone sees both versions, and which one comes first is balanced too.
