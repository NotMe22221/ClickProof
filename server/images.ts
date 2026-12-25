// Work out what an upload really is from its bytes. File names and claimed types are never trusted.

export interface ImageInfo {
  mime: 'image/png' | 'image/jpeg' | 'image/webp'
  width: number
  height: number
  /** How many bytes the picture itself takes. Some crop tools leave old, cropped-out data after it. */
  length: number
}

/** Very large pictures can crash a phone when it unpacks them, whatever their file size. */
export const MAX_SIDE = 30_000
export const MAX_PIXELS = 60_000_000

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])

function readPng(b: Buffer): ImageInfo | null {
  if (b.length < 45 || !b.subarray(0, 8).equals(PNG_SIGNATURE)) return null
  if (b.readUInt32BE(8) !== 13 || b.toString('latin1', 12, 16) !== 'IHDR') return null
  // Walk the chunks to the end marker. A cut-off upload never gets there.
  let i = 8
  while (i + 12 <= b.length) {
    const next = i + 12 + b.readUInt32BE(i)
    if (b.toString('latin1', i + 4, i + 8) === 'IEND') {
      return next > b.length ? null : { mime: 'image/png', width: b.readUInt32BE(16), height: b.readUInt32BE(20), length: next }
    }
    i = next
  }
  return null
}

function readJpeg(b: Buffer): ImageInfo | null {
  if (b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8 || b[2] !== 0xff) return null
  let i = 2
  while (i + 4 <= b.length) {
    if (b[i] !== 0xff) return null
    const marker = b[i + 1]
    if (marker === 0xff) {
      i++ // padding between segments
      continue
    }
    if (marker === 0xd9 || marker === 0xda) return null // picture data or the end, and still no size
    const length = b.readUInt16BE(i + 2)
    if (length < 2) return null
    const isFrameHeader = marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc
    if (isFrameHeader) {
      if (i + 9 > b.length) return null
      return { mime: 'image/jpeg', height: b.readUInt16BE(i + 5), width: b.readUInt16BE(i + 7), length: b.length }
    }
    i += 2 + length
  }
  return null
}

function readWebp(b: Buffer): ImageInfo | null {
  if (b.length < 30 || b.toString('latin1', 0, 4) !== 'RIFF' || b.toString('latin1', 8, 12) !== 'WEBP') return null
  if (b.readUInt32LE(4) + 8 > b.length) return null // cut off
  const file = { mime: 'image/webp' as const, length: b.readUInt32LE(4) + 8 }
  switch (b.toString('latin1', 12, 16)) {
    case 'VP8 ':
      if (b[23] !== 0x9d || b[24] !== 0x01 || b[25] !== 0x2a) return null
      return { ...file, width: b.readUInt16LE(26) & 0x3fff, height: b.readUInt16LE(28) & 0x3fff }
    case 'VP8L': {
      if (b[20] !== 0x2f) return null
      const bits = b.readUInt32LE(21)
      return { ...file, width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 }
    }
    case 'VP8X':
      return { ...file, width: b.readUIntLE(24, 3) + 1, height: b.readUIntLE(27, 3) + 1 }
    default:
      return null
  }
}

/** Null unless the bytes are a PNG, JPEG or WebP of a sensible size. */
export function inspectImage(bytes: Buffer): ImageInfo | null {
  const info = readPng(bytes) ?? readJpeg(bytes) ?? readWebp(bytes)
  if (!info || info.width < 1 || info.height < 1) return null
  if (info.width > MAX_SIDE || info.height > MAX_SIDE || info.width * info.height > MAX_PIXELS) return null
  return info
}
