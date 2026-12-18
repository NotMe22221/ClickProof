/**
 * Run `cb` once the screenshot has had a chance to paint.
 * Normally that is two animation frames. Browsers pause animation frames in hidden or
 * background tabs, so a short timeout is a backup: whichever comes first wins, and the
 * tester is never left with a page that ignores their click.
 */
export const FRAME_FALLBACK_MS = 100

export function afterPaint(cb: () => void): void {
  let fired = false
  const once = () => {
    if (fired) return
    fired = true
    cb()
  }
  if (typeof window.requestAnimationFrame === 'function') {
    window.requestAnimationFrame(() => window.requestAnimationFrame(once))
  }
  window.setTimeout(once, FRAME_FALLBACK_MS)
}
