import { describe, expect, it } from 'vitest'
import { inspectImage } from './images.ts'
import { jpegHeader, png, webpHeader } from './test/pictures.ts'

describe('checking uploads by their bytes', () => {
  it('reads the type and size of PNG, JPEG and WebP', () => {
    expect(inspectImage(png(40, 20))).toMatchObject({ mime: 'image/png', width: 40, height: 20 })
    expect(inspectImage(jpegHeader(1600, 9000))).toMatchObject({ mime: 'image/jpeg', width: 1600, height: 9000 })
    expect(inspectImage(webpHeader(800, 600))).toMatchObject({ mime: 'image/webp', width: 800, height: 600 })
  })

  it.each([
    ['nothing', ''],
    ['an SVG', '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'],
    ['a web page', '<!doctype html><script>alert(1)</script>'.padEnd(100)],
    ['a GIF', 'GIF89a'.padEnd(100)],
    ['a PDF', '%PDF-1.7'.padEnd(100)],
  ])('refuses %s', (_name, content) => {
    expect(inspectImage(Buffer.from(content))).toBeNull()
  })

  it('refuses cut-off pictures', () => {
    const whole = png(40, 20)
    expect(inspectImage(whole.subarray(0, whole.length - 15))).toBeNull()
    expect(inspectImage(webpHeader(8, 8).subarray(0, 25))).toBeNull()
    expect(inspectImage(Buffer.from([0xff, 0xd8, 0xff, 0xe0]))).toBeNull()
  })

  it('refuses empty and gigantic pictures', () => {
    expect(inspectImage(jpegHeader(0, 100))).toBeNull()
    expect(inspectImage(jpegHeader(60000, 10))).toBeNull()
    expect(inspectImage(webpHeader(20000, 20000))).toBeNull()
  })

  it('finds where a PNG really ends, so left-over data after it can be dropped', () => {
    const whole = png(40, 20)
    expect(inspectImage(Buffer.concat([whole, Buffer.from('old pixels')]))?.length).toBe(whole.length)
  })
})
