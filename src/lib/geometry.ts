import type { NormPoint, NormRect } from './types.ts'

/** The parts of a DOMRect we need. Kept separate so tests can pass plain objects. */
export interface BoxLike {
  left: number
  top: number
  width: number
  height: number
}

/** Smallest target side we accept: 1% of the screenshot's width or height. */
export const MIN_TARGET_SIZE = 0.01

/** Tiny tolerance so a click exactly on the target's edge never misses due to float rounding. */
const EDGE_EPSILON = 1e-9

export function clamp01(n: number): number {
  if (!Number.isFinite(n)) return 0
  return Math.min(1, Math.max(0, n))
}

/**
 * Turn a screen position into a position on the screenshot.
 *
 * In plain words: how far across the image did the pointer land, as a fraction
 * of the image's current width? Same for height. A click halfway across a 400px
 * wide image and halfway across an 800px wide copy both give x = 0.5.
 *
 * Returns null if the image has no size yet (not laid out or not loaded).
 */
export function toNormalized(clientX: number, clientY: number, box: BoxLike): NormPoint | null {
  if (!(box.width > 0) || !(box.height > 0)) return null
  return {
    x: clamp01((clientX - box.left) / box.width),
    y: clamp01((clientY - box.top) / box.height),
  }
}

/** The reverse: where on the screen (relative to the image's corner) a stored point sits now. */
export function toPixels(point: NormPoint, box: Pick<BoxLike, 'width' | 'height'>): { x: number; y: number } {
  return { x: point.x * box.width, y: point.y * box.height }
}

/** Build a rectangle from two corners of a drag, whichever direction the drag went. */
export function rectFromPoints(a: NormPoint, b: NormPoint): NormRect {
  const ax = clamp01(a.x)
  const ay = clamp01(a.y)
  const bx = clamp01(b.x)
  const by = clamp01(b.y)
  return {
    x: Math.min(ax, bx),
    y: Math.min(ay, by),
    w: Math.abs(ax - bx),
    h: Math.abs(ay - by),
  }
}

/** Keep a rectangle fully inside the image. */
export function clampRect(r: NormRect): NormRect {
  const x = clamp01(r.x)
  const y = clamp01(r.y)
  return {
    x,
    y,
    w: Math.min(Math.max(0, Number.isFinite(r.w) ? r.w : 0), 1 - x),
    h: Math.min(Math.max(0, Number.isFinite(r.h) ? r.h : 0), 1 - y),
  }
}

export function isUsableRect(r: NormRect | null | undefined): r is NormRect {
  return !!r && r.w >= MIN_TARGET_SIZE && r.h >= MIN_TARGET_SIZE
}

/** A click counts as a hit if it lands inside the target or exactly on its border. */
export function isHit(p: NormPoint, r: NormRect): boolean {
  return (
    p.x >= r.x - EDGE_EPSILON &&
    p.x <= r.x + r.w + EDGE_EPSILON &&
    p.y >= r.y - EDGE_EPSILON &&
    p.y <= r.y + r.h + EDGE_EPSILON
  )
}

/** CSS percentage for absolutely positioned overlays, so they stretch with the image. */
export function pct(n: number): string {
  return `${+(n * 100).toFixed(4)}%`
}
