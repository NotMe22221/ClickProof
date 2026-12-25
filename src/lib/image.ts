import type { Screenshot } from './types'

export const ACCEPTED_TYPES = ['image/png', 'image/jpeg', 'image/webp']
export const MAX_FILE_BYTES = 15 * 1024 * 1024
/** Wider screenshots are scaled down so they fit in the browser's local storage. */
export const MAX_STORED_WIDTH = 1600
/** iPhones refuse to redraw pictures with more pixels than this, so very tall ones are scaled down too. */
export const MAX_REDRAW_PIXELS = 16_000_000

/** How much to shrink a picture (1 = not at all). Width and height always shrink together. */
export function scaleFor(width: number, height: number): number {
  return Math.min(1, MAX_STORED_WIDTH / width, Math.sqrt(MAX_REDRAW_PIXELS / (width * height)))
}

export function checkFile(file: { type: string; size: number }): string | null {
  if (!ACCEPTED_TYPES.includes(file.type)) return 'Please choose a PNG, JPEG or WebP screenshot.'
  if (file.size > MAX_FILE_BYTES) return 'That file is over 15 MB. Please use a smaller screenshot.'
  return null
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error('Could not read that file.'))
    reader.readAsDataURL(file)
  })
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('That file did not open as an image.'))
    img.src = src
  })
}

/**
 * Read a screenshot from the founder's own computer. This does not upload anything:
 * the file is read by the browser and kept as a data URL in this tab and in localStorage.
 * It leaves the browser only if the founder later publishes the study to a ClickProof server.
 */
export async function readScreenshot(file: File): Promise<Screenshot> {
  const problem = checkFile(file)
  if (problem) throw new Error(problem)
  const original = await readAsDataUrl(file)
  const img = await loadImage(original)
  const w = img.naturalWidth
  const h = img.naturalHeight
  if (!w || !h) throw new Error('That image has no size.')
  const scale = scaleFor(w, h)
  // Small PNGs are kept exactly as they are. Everything else is redrawn, which also drops hidden
  // camera data such as the place a photo was taken.
  if (scale === 1 && file.type === 'image/png' && file.size < 1.5 * 1024 * 1024) {
    return { dataUrl: original, width: w, height: h, name: file.name }
  }
  // Scale down, keeping the same shape (aspect ratio), so normalized coordinates still match.
  const cw = Math.round(w * scale)
  const ch = Math.round(h * scale)
  const canvas = document.createElement('canvas')
  canvas.width = cw
  canvas.height = ch
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('This browser could not prepare that screenshot. Try a smaller one.')
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, cw, ch)
  ctx.drawImage(img, 0, 0, cw, ch)
  const dataUrl = canvas.toDataURL('image/jpeg', 0.88)
  if (!dataUrl.startsWith('data:image/jpeg')) throw new Error('That screenshot is too large for this browser. Try a smaller one.')
  return { dataUrl, width: cw, height: ch, name: file.name }
}
