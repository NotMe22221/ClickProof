/** Jump to the top of the page, so each new screen starts where the person is looking. */
export function scrollToTop(): void {
  try {
    window.scrollTo({ top: 0, left: 0 })
  } catch {
    // Some environments (old browsers, test DOMs) don't support this; it's only a convenience.
  }
}
