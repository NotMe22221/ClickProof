import { describe, expect, it } from 'vitest'
import { formatSeconds, headline, median, summarize } from './stats'
import type { TesterResponse } from './types'

const target = { x: 0.4, y: 0.4, w: 0.2, h: 0.2 }

function click(x: number, y: number, timeMs: number): TesterResponse {
  return { id: `${x}-${y}-${timeMs}`, variant: 'A', kind: 'click', point: { x, y }, timeMs, at: '' }
}
function giveUp(timeMs: number): TesterResponse {
  return { id: `g-${timeMs}`, variant: 'A', kind: 'giveup', point: null, timeMs, at: '' }
}

describe('median', () => {
  it('is null for no values', () => expect(median([])).toBeNull())
  it('takes the middle value for an odd count', () => expect(median([5, 1, 3])).toBe(3))
  it('averages the two middle values for an even count', () => expect(median([4, 1, 3, 2])).toBe(2.5))
  it('ignores non-numbers', () => expect(median([Number.NaN, 2, Number.POSITIVE_INFINITY])).toBe(2))
})

describe('summarize', () => {
  it('handles empty results without crashing or inventing numbers', () => {
    const s = summarize([], target)
    expect(s).toEqual({ attempts: 0, clicks: 0, hits: 0, misses: 0, giveUps: 0, medianClickMs: null, medianHitMs: null })
    expect(formatSeconds(s.medianClickMs)).toBe('—')
  })

  it('counts give-ups as attempts but not as clicks', () => {
    const s = summarize([giveUp(20000), giveUp(9000)], target)
    expect(s.attempts).toBe(2)
    expect(s.giveUps).toBe(2)
    expect(s.clicks).toBe(0)
    expect(s.hits).toBe(0)
    expect(s.medianClickMs).toBeNull() // give-up time is not a click time
  })

  it('reports hits out of attempts, misses, give-ups and median time to click', () => {
    const s = summarize(
      [click(0.5, 0.5, 2000), click(0.4, 0.4, 4000), click(0.9, 0.1, 1000), giveUp(30000), click(0.6, 0.6, 3000)],
      target,
    )
    expect(s.attempts).toBe(5)
    expect(s.hits).toBe(3) // includes the two exactly on the corners
    expect(s.misses).toBe(1)
    expect(s.giveUps).toBe(1)
    expect(s.medianClickMs).toBe(2500) // clicks: 1000, 2000, 3000, 4000
    expect(s.medianHitMs).toBe(3000) // hits: 2000, 3000, 4000
  })

  it('treats every click as a miss when no target is set', () => {
    const s = summarize([click(0.5, 0.5, 1000)], null)
    expect(s.hits).toBe(0)
    expect(s.misses).toBe(1)
  })

  it('formats seconds with one decimal', () => {
    expect(formatSeconds(2450)).toBe('2.5 s')
  })
})

describe('headline', () => {
  it('says nothing when nobody has answered', () => {
    expect(headline(summarize([], target))).toBeNull()
  })
  it('sums up hits, misses and give-ups in plain words', () => {
    const s = summarize([click(0.5, 0.5, 1000), click(0.5, 0.5, 2000), click(0.9, 0.9, 1500), giveUp(9000)], target)
    expect(headline(s)).toBe('2 of 4 testers clicked the target first. 1 clicked somewhere else. 1 gave up.')
  })
  it('uses the singular for one tester and skips zero counts', () => {
    expect(headline(summarize([click(0.5, 0.5, 1000)], target))).toBe('1 of 1 tester clicked the target first.')
  })
})
