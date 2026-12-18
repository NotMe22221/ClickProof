import { describe, expect, it } from 'vitest'
import { clampRect, isHit, isUsableRect, pct, rectFromPoints, toNormalized, toPixels } from './geometry'

const box = { left: 100, top: 50, width: 800, height: 400 }

describe('toNormalized: clicks at the edges', () => {
  it('top-left corner is (0, 0)', () => {
    expect(toNormalized(100, 50, box)).toEqual({ x: 0, y: 0 })
  })
  it('bottom-right corner is (1, 1)', () => {
    expect(toNormalized(900, 450, box)).toEqual({ x: 1, y: 1 })
  })
  it('centre is (0.5, 0.5)', () => {
    expect(toNormalized(500, 250, box)).toEqual({ x: 0.5, y: 0.5 })
  })
  it('clamps sub-pixel overshoot just outside the image to the edge', () => {
    expect(toNormalized(99.6, 450.4, box)).toEqual({ x: 0, y: 1 })
    expect(toNormalized(-5000, 5000, box)).toEqual({ x: 0, y: 1 })
  })
  it('returns null for an image with no size yet', () => {
    expect(toNormalized(10, 10, { left: 0, top: 0, width: 0, height: 300 })).toBeNull()
    expect(toNormalized(10, 10, { left: 0, top: 0, width: 300, height: Number.NaN })).toBeNull()
  })
})

describe('resizing keeps the same spot', () => {
  it('the same place on a big and a small copy of the image gives the same numbers', () => {
    const big = { left: 0, top: 0, width: 1200, height: 760 }
    const small = { left: 30, top: 200, width: 300, height: 190 } // same 1200:760 shape, quarter size, moved
    const onBig = toNormalized(600, 442, big)!
    const onSmall = toNormalized(30 + 600 / 4, 200 + 442 / 4, small)!
    expect(onSmall.x).toBeCloseTo(onBig.x, 10)
    expect(onSmall.y).toBeCloseTo(onBig.y, 10)
  })
  it('a stored point maps back to the right pixel at any size', () => {
    const p = { x: 0.25, y: 0.75 }
    expect(toPixels(p, { width: 800, height: 400 })).toEqual({ x: 200, y: 300 })
    expect(toPixels(p, { width: 400, height: 200 })).toEqual({ x: 100, y: 150 })
  })
  it('overlays use percentages so they stretch with the image', () => {
    expect(pct(0.5)).toBe('50%')
    expect(pct(1 / 3)).toBe('33.3333%')
    expect(pct(0)).toBe('0%')
  })
})

describe('rectangles and hits', () => {
  it('builds the same rectangle whichever way you drag', () => {
    const a = { x: 0.2, y: 0.3 }
    const b = { x: 0.6, y: 0.5 }
    const r1 = rectFromPoints(a, b)
    const r2 = rectFromPoints(b, a)
    expect(r1).toEqual(r2)
    expect(r1.x).toBeCloseTo(0.2)
    expect(r1.w).toBeCloseTo(0.4)
    expect(r1.h).toBeCloseTo(0.2)
  })
  it('rejects tiny accidental rectangles', () => {
    expect(isUsableRect(rectFromPoints({ x: 0.5, y: 0.5 }, { x: 0.503, y: 0.6 }))).toBe(false)
    expect(isUsableRect({ x: 0, y: 0, w: 0.02, h: 0.02 })).toBe(true)
    expect(isUsableRect(null)).toBe(false)
  })
  it('keeps a rectangle inside the image', () => {
    expect(clampRect({ x: 0.9, y: -0.1, w: 0.5, h: 0.3 })).toEqual({ x: 0.9, y: 0, w: 0.09999999999999998, h: 0.3 })
  })
  it('counts clicks exactly on the target border as hits', () => {
    const r = { x: 0.1, y: 0.2, w: 0.2, h: 0.1 }
    expect(isHit({ x: 0.1, y: 0.2 }, r)).toBe(true) // top-left corner
    expect(isHit({ x: 0.1 + 0.2, y: 0.2 + 0.1 }, r)).toBe(true) // bottom-right corner (float sum)
    expect(isHit({ x: 0.2, y: 0.25 }, r)).toBe(true)
    expect(isHit({ x: 0.0999, y: 0.25 }, r)).toBe(false)
    expect(isHit({ x: 0.2, y: 0.3001 }, r)).toBe(false)
  })
  it('handles a target that touches the image edges', () => {
    const r = { x: 0.9, y: 0.9, w: 0.1, h: 0.1 }
    const corner = toNormalized(900, 450, box)! // click on the very bottom-right pixel edge
    expect(isHit(corner, r)).toBe(true)
  })
})
