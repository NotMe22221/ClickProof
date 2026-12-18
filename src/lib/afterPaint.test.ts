import { afterEach, describe, expect, it, vi } from 'vitest'
import { FRAME_FALLBACK_MS, afterPaint } from './afterPaint'

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('afterPaint (when the timer starts)', () => {
  it('still starts when the browser pauses animation frames (hidden tab)', () => {
    vi.useFakeTimers()
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation(() => 0) // frames never come
    const cb = vi.fn()
    afterPaint(cb)
    expect(cb).not.toHaveBeenCalled()
    vi.advanceTimersByTime(FRAME_FALLBACK_MS)
    expect(cb).toHaveBeenCalledTimes(1)
  })

  it('runs only once when both the frames and the backup fire', () => {
    vi.useFakeTimers()
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((f) => {
      f(0)
      return 0
    })
    const cb = vi.fn()
    afterPaint(cb)
    expect(cb).toHaveBeenCalledTimes(1) // frames came first
    vi.advanceTimersByTime(FRAME_FALLBACK_MS * 2)
    expect(cb).toHaveBeenCalledTimes(1)
  })
})
