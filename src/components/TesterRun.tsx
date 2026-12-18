import { useEffect, useRef, useState } from 'react'
import type { MouseEvent } from 'react'
import { afterPaint } from '../lib/afterPaint'
import { toNormalized } from '../lib/geometry'
import type { NormPoint, TestVariant } from '../lib/types'
import { ScreenshotFrame } from './ScreenshotFrame'

export interface RunResult {
  kind: 'click' | 'giveup'
  point: NormPoint | null
  timeMs: number
}

interface Props {
  variant: TestVariant
  onDone: (result: RunResult) => void
  /** Injected for tests; defaults to performance.now(). */
  now?: () => number
}

/**
 * One tester, one answer.
 * 1. The screenshot loads while hidden; "Begin" stays disabled until it has loaded.
 * 2. After Begin, the screenshot is shown and the timer starts on the next painted frame.
 * 3. The first click on the screenshot, or "I can't find it", ends the run.
 */
export function TesterRun({ variant, onDone, now = () => performance.now() }: Props) {
  const [loaded, setLoaded] = useState(false)
  const [failed, setFailed] = useState(false)
  const [begun, setBegun] = useState(false)
  const [timing, setTiming] = useState(false)
  const startRef = useRef<number | null>(null)
  const doneRef = useRef(false)
  const imgRef = useRef<HTMLImageElement>(null)

  // If the browser already had the image cached, onLoad may have fired before React attached it.
  useEffect(() => {
    const img = imgRef.current
    if (img && img.complete && img.naturalWidth > 0) setLoaded(true)
  }, [])

  const begin = () => {
    if (!loaded || begun) return
    setBegun(true)
    afterPaint(() => {
      startRef.current = now()
      setTiming(true)
    })
  }

  const finish = (result: Omit<RunResult, 'timeMs'>) => {
    if (doneRef.current || startRef.current === null) return
    doneRef.current = true
    onDone({ ...result, timeMs: Math.max(0, now() - startRef.current) })
  }

  const onImageClick = (e: MouseEvent<HTMLImageElement>) => {
    if (startRef.current === null) return
    const point = toNormalized(e.clientX, e.clientY, e.currentTarget.getBoundingClientRect())
    if (point) finish({ kind: 'click', point })
  }

  if (!variant.image) return <p className="error">This test has no screenshot.</p>

  return (
    <div className="run" data-timing={timing ? 'true' : 'false'}>
      {!begun && (
        <div className="intro card">
          <p className="eyebrow">Your task</p>
          <p className="task-big">{variant.task}</p>
          <p>
            When you press <strong>Begin</strong>, a web page appears. Click <strong>once</strong> where you would
            go first to do this task. If you can't find it, press <strong>I can't find it</strong>. There are no
            wrong answers: we are testing the page, not you.
          </p>
          {failed ? (
            <p className="error" role="alert">
              The screenshot did not load. Please hand the device back to the person running the test.
            </p>
          ) : (
            <button type="button" className="primary big" disabled={!loaded} onClick={begin}>
              {loaded ? 'Begin' : 'Loading…'}
            </button>
          )}
        </div>
      )}

      <div className="run-stage" hidden={!begun}>
        <div className="taskbar">
          <span>
            <span className="muted">Task:</span> <strong>{variant.task}</strong>
          </span>
          <button type="button" disabled={!timing} onClick={() => finish({ kind: 'giveup', point: null })}>
            I can't find it
          </button>
        </div>
        <ScreenshotFrame
          image={variant.image}
          alt="Web page to test. Click where you would go first."
          imgRef={imgRef}
          onLoad={() => setLoaded(true)}
          onError={() => setFailed(true)}
          onImageClick={onImageClick}
          className="clickable"
        />
      </div>
    </div>
  )
}
