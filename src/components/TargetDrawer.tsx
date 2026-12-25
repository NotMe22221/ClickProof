import { useRef, useState } from 'react'
import type { PointerEvent } from 'react'
import { clampRect, isUsableRect, pct, rectFromPoints, toNormalized } from '../lib/geometry'
import type { NormPoint, NormRect, Screenshot } from '../lib/types'
import { ScreenshotFrame } from './ScreenshotFrame'

interface Props {
  image: Screenshot
  target: NormRect | null
  onChange: (target: NormRect | null) => void
}

const FIELDS: { key: keyof NormRect; label: string }[] = [
  { key: 'x', label: 'Left %' },
  { key: 'y', label: 'Top %' },
  { key: 'w', label: 'Width %' },
  { key: 'h', label: 'Height %' },
]

/** Founder-only: drag on the screenshot to draw the correct target area. */
export function TargetDrawer({ image, target, onChange }: Props) {
  const layerRef = useRef<HTMLDivElement>(null)
  const startRef = useRef<NormPoint | null>(null)
  // On a touchscreen a finger also scrolls, so drawing by touch has to be switched on first.
  const [touchDrawing, setTouchDrawing] = useState(false)
  const [draft, setDraft] = useState<NormRect | null>(null)

  const pointAt = (e: PointerEvent<HTMLDivElement>) => {
    const layer = layerRef.current
    return layer ? toNormalized(e.clientX, e.clientY, layer.getBoundingClientRect()) : null
  }

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || (e.pointerType === 'touch' && !touchDrawing)) return
    const p = pointAt(e)
    if (!p) return
    e.preventDefault()
    e.currentTarget.setPointerCapture?.(e.pointerId)
    startRef.current = p
    setDraft({ x: p.x, y: p.y, w: 0, h: 0 })
  }

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!startRef.current) return
    const p = pointAt(e)
    if (p) setDraft(rectFromPoints(startRef.current, p))
  }

  const onPointerUp = (e: PointerEvent<HTMLDivElement>) => {
    const start = startRef.current
    startRef.current = null
    const p = pointAt(e)
    setDraft(null)
    if (!start || !p) return
    const r = rectFromPoints(start, p)
    // A tiny drag is probably an accidental click: keep the old target.
    if (isUsableRect(r)) {
      onChange(r)
      setTouchDrawing(false)
    }
  }

  const shown = draft ?? target

  const setField = (key: keyof NormRect, percent: number) => {
    const base = target ?? { x: 0.4, y: 0.4, w: 0.2, h: 0.1 }
    if (!Number.isFinite(percent)) return
    onChange(clampRect({ ...base, [key]: percent / 100 }))
  }

  return (
    <div className="drawer">
      <button type="button" className="touch-only" aria-pressed={touchDrawing} onClick={() => setTouchDrawing((on) => !on)}>
        {touchDrawing ? 'Drawing: drag over the right spot' : target ? 'Draw the target again' : 'Draw the target with my finger'}
      </button>
      <ScreenshotFrame image={image} alt="Your screenshot. Drag on it to mark the target.">
        <div
          ref={layerRef}
          className={`draw-layer ${touchDrawing ? 'touch-drawing' : ''}`}
          data-testid="draw-layer"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={() => {
            startRef.current = null
            setDraft(null)
          }}
        />
        {shown && (
          <div
            className={`target-box ${draft ? 'is-draft' : ''}`}
            data-testid="target-box"
            style={{ left: pct(shown.x), top: pct(shown.y), width: pct(shown.w), height: pct(shown.h) }}
          />
        )}
      </ScreenshotFrame>
      <fieldset className="fine-tune">
        <legend>Fine-tune the target (percent of the screenshot)</legend>
        {FIELDS.map(({ key, label }) => (
          <label key={key}>
            {label}
            <input
              type="number"
              min={0}
              max={100}
              step={0.5}
              value={target ? +(target[key] * 100).toFixed(2) : ''}
              placeholder="—"
              onChange={(e) => setField(key, e.target.valueAsNumber)}
            />
          </label>
        ))}
        <button type="button" className="link" onClick={() => onChange(null)} disabled={!target}>
          Clear target
        </button>
      </fieldset>
    </div>
  )
}
