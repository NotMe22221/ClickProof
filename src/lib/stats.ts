import { isHit, isUsableRect } from './geometry.ts'
import type { NormRect, TesterResponse } from './types'

export interface Summary {
  /** Every saved response: clicks plus give-ups. */
  attempts: number
  clicks: number
  hits: number
  misses: number
  giveUps: number
  /** Median time to the first click, over all clicks (hits and misses). Null when there are no clicks. */
  medianClickMs: number | null
  /** Median time over hits only. Null when there are no hits. */
  medianHitMs: number | null
}

export function median(values: number[]): number | null {
  const nums = values.filter((v) => Number.isFinite(v)).sort((a, b) => a - b)
  if (nums.length === 0) return null
  const mid = Math.floor(nums.length / 2)
  return nums.length % 2 === 1 ? nums[mid] : (nums[mid - 1] + nums[mid]) / 2
}

export function classify(r: TesterResponse, target: NormRect | null): 'hit' | 'miss' | 'giveup' {
  if (r.kind === 'giveup' || !r.point) return 'giveup'
  if (r.result) return r.result
  return isUsableRect(target) && isHit(r.point, target) ? 'hit' : 'miss'
}

export function summarize(responses: TesterResponse[], target: NormRect | null): Summary {
  const clickTimes: number[] = []
  const hitTimes: number[] = []
  let hits = 0
  let misses = 0
  let giveUps = 0
  for (const r of responses) {
    const c = classify(r, target)
    if (c === 'giveup') {
      giveUps++
      continue
    }
    clickTimes.push(r.timeMs)
    if (c === 'hit') {
      hits++
      hitTimes.push(r.timeMs)
    } else {
      misses++
    }
  }
  return {
    attempts: responses.length,
    clicks: hits + misses,
    hits,
    misses,
    giveUps,
    medianClickMs: median(clickTimes),
    medianHitMs: median(hitTimes),
  }
}

export function formatSeconds(ms: number | null): string {
  if (ms === null) return '—'
  return `${(ms / 1000).toFixed(1)} s`
}

/**
 * One plain sentence for the top of a test's results, e.g.
 * "2 of 5 testers clicked the target first. 2 clicked somewhere else. 1 gave up."
 * Null when nobody has answered yet, so the screen never shows invented numbers.
 */
export function headline(s: Summary): string | null {
  if (s.attempts === 0) return null
  const parts = [`${s.hits} of ${s.attempts} ${s.attempts === 1 ? 'tester' : 'testers'} clicked the target first.`]
  if (s.misses > 0) parts.push(`${s.misses} clicked somewhere else.`)
  if (s.giveUps > 0) parts.push(`${s.giveUps} gave up.`)
  return parts.join(' ')
}
