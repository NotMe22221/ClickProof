import { useEffect, useRef, useState } from 'react'
import type { KeyboardEvent, MouseEvent, ReactNode } from 'react'
import { afterPaint } from '../lib/afterPaint'
import { clamp01, pct, toNormalized } from '../lib/geometry'
import { FIVE_SECONDS_MS, MAX_ANSWER_LENGTH } from '../lib/limits'
import type { NormPoint, ResponseKind, Screenshot, StudyType } from '../lib/types'
import { ScreenshotFrame } from './ScreenshotFrame'

/** Everything the tester's screens need. It has no target, so it can't leak one. */
export interface RunSpec {
  type: StudyType
  /** The task (first-click) or the question (five-second, preference). */
  prompt: string
  /** One screenshot, or two in a preference test, in the order to show them. */
  images: Screenshot[]
}

export interface RunResult {
  kind: ResponseKind
  point: NormPoint | null
  timeMs: number
  /** Five-second test: what they wrote. */
  answer?: string
  /** Preference test: which of the two images shown, 0 or 1. */
  choice?: number
}

interface Props {
  spec: RunSpec
  onDone: (result: RunResult) => void
  loadFailedMessage?: string
  /** Injected for tests; defaults to performance.now(). */
  now?: () => number
}

type Finish = (result: Omit<RunResult, 'timeMs' | 'point'> & { point?: NormPoint }) => void

/**
 * One tester, one answer.
 * 1. The screenshots load while hidden; "Begin" stays disabled until they have loaded.
 * 2. After Begin, the screen is shown and the timer starts on the next painted frame.
 * 3. The first answer ends the run.
 */
export function TesterRun({
  spec,
  onDone,
  loadFailedMessage = 'The screenshot did not load. Please hand the device back to the person running the test.',
  now = () => performance.now(),
}: Props) {
  const [loadedCount, setLoadedCount] = useState(0)
  const [failed, setFailed] = useState(false)
  const [begun, setBegun] = useState(false)
  const [timing, setTiming] = useState(false)
  const startRef = useRef<number | null>(null)
  const doneRef = useRef(false)
  const loadedRef = useRef(new Set<number>())
  const stageRef = useRef<HTMLDivElement>(null)

  const markLoaded = (index: number) => {
    loadedRef.current.add(index)
    setLoadedCount(loadedRef.current.size)
  }

  // If the browser already had an image cached, onLoad may have fired before React attached it.
  useEffect(() => {
    stageRef.current?.querySelectorAll('img').forEach((img, i) => {
      if (img.complete && img.naturalWidth > 0) markLoaded(i)
    })
  }, [])

  const loaded = loadedCount >= spec.images.length

  const startTimer = () => {
    startRef.current = now()
    setTiming(true)
  }

  const begin = () => {
    if (!loaded || begun) return
    setBegun(true)
    afterPaint(startTimer)
  }

  const finish: Finish = (result) => {
    if (doneRef.current || startRef.current === null) return
    doneRef.current = true
    onDone({ point: null, ...result, timeMs: Math.max(0, now() - startRef.current) })
  }

  if (spec.images.length === 0) return <p className="error">This test has no screenshot.</p>

  const stage = {
    spec,
    begun,
    timing,
    finish,
    startTimer,
    onLoad: markLoaded,
    onError: () => setFailed(true),
  }

  return (
    <div className="run" data-timing={timing ? 'true' : 'false'}>
      {!begun && (
        <div className="intro card">
          <Instructions spec={spec} />
          {failed ? (
            <p className="error" role="alert">
              {loadFailedMessage}
            </p>
          ) : (
            <button type="button" className="primary big" disabled={!loaded} onClick={begin}>
              {loaded ? 'Begin' : 'Loading…'}
            </button>
          )}
        </div>
      )}
      <div ref={stageRef} className="run-stage" hidden={!begun}>
        {spec.type === 'first-click' && <FirstClick {...stage} />}
        {spec.type === 'five-second' && <FiveSecond {...stage} />}
        {spec.type === 'preference' && <Preference {...stage} />}
      </div>
    </div>
  )
}

function Instructions({ spec }: { spec: RunSpec }) {
  const noWrongAnswers = 'There are no wrong answers: we are testing the page, not you.'
  if (spec.type === 'five-second') {
    return (
      <>
        <p className="eyebrow">Five-second test</p>
        <p className="task-big">Look at a page for five seconds</p>
        <p>
          When you press <strong>Begin</strong>, a web page appears for <strong>five seconds</strong>. Then it
          disappears and you get one question about it. {noWrongAnswers}
        </p>
      </>
    )
  }
  if (spec.type === 'preference') {
    return (
      <>
        <p className="eyebrow">Your question</p>
        <p className="task-big">{spec.prompt}</p>
        <p>
          When you press <strong>Begin</strong>, two versions appear. Look at both, then pick one. {noWrongAnswers}
        </p>
      </>
    )
  }
  return (
    <>
      <p className="eyebrow">Your task</p>
      <p className="task-big">{spec.prompt}</p>
      <p>
        When you press <strong>Begin</strong>, a web page appears. Click or tap <strong>once</strong> where you would go
        first to do this task. If you can't find it, press <strong>I can't find it</strong>. {noWrongAnswers}
      </p>
      <p className="muted small keyboard-hint">
        Using a keyboard? Move the marker with the arrow keys (hold Shift for bigger steps) and press Enter.
      </p>
    </>
  )
}

interface StageProps {
  spec: RunSpec
  begun: boolean
  timing: boolean
  finish: Finish
  startTimer: () => void
  onLoad: (index: number) => void
  onError: () => void
}

// ---------- first click ----------

const STEP_PX = 12
const BIG_STEP_PX = 72
const ARROWS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
}

function FirstClick({ spec, begun, timing, finish, onLoad, onError }: StageProps) {
  const imgRef = useRef<HTMLImageElement>(null)
  const areaRef = useRef<HTMLDivElement>(null)
  const markerRef = useRef<HTMLSpanElement>(null)
  const [marker, setMarker] = useState<NormPoint | null>(null)

  // Begin disappears when pressed. Move the keyboard to the page, so arrow keys work right away.
  useEffect(() => {
    if (begun) areaRef.current?.focus({ preventScroll: true })
  }, [begun])

  useEffect(() => {
    markerRef.current?.scrollIntoView?.({ block: 'nearest' })
  }, [marker])

  const onImageClick = (e: MouseEvent<HTMLImageElement>) => {
    const point = toNormalized(e.clientX, e.clientY, e.currentTarget.getBoundingClientRect())
    if (point) finish({ kind: 'click', point })
  }

  const onKeyDown = (e: KeyboardEvent) => {
    const img = imgRef.current
    if (!timing || !img || e.ctrlKey || e.metaKey || e.altKey) return
    if (e.key === 'Enter' && marker && !e.repeat) {
      e.preventDefault()
      finish({ kind: 'click', point: marker })
      return
    }
    const arrow = ARROWS[e.key]
    if (!arrow) return
    e.preventDefault()
    const box = img.getBoundingClientRect()
    if (!marker) {
      // Start in the middle of the part they can see, not the middle of a very tall page.
      const top = Math.max(box.top, 0)
      const bottom = Math.min(box.top + box.height, window.innerHeight)
      setMarker(toNormalized(box.left + box.width / 2, (top + bottom) / 2, box))
      return
    }
    const step = e.shiftKey ? BIG_STEP_PX : STEP_PX
    setMarker({ x: clamp01(marker.x + (arrow[0] * step) / box.width), y: clamp01(marker.y + (arrow[1] * step) / box.height) })
  }

  return (
    <>
      <div className="taskbar">
        <span>
          <span className="muted">Task:</span> <strong>{spec.prompt}</strong>
        </span>
        <button type="button" disabled={!timing} onClick={() => finish({ kind: 'giveup' })}>
          I can't find it
        </button>
      </div>
      <div
        ref={areaRef}
        className="click-area"
        tabIndex={0}
        role="application"
        aria-label="The page to test. Move the marker with the arrow keys and press Enter to choose."
        onKeyDown={onKeyDown}
      >
        <ScreenshotFrame
          image={spec.images[0]}
          alt="Web page to test. Click where you would go first."
          imgRef={imgRef}
          onLoad={() => onLoad(0)}
          onError={onError}
          onImageClick={onImageClick}
          className="clickable"
        >
          {marker && (
            <span ref={markerRef} className="marker" data-testid="marker" style={{ left: pct(marker.x), top: pct(marker.y) }} />
          )}
        </ScreenshotFrame>
      </div>
    </>
  )
}

// ---------- five seconds ----------

function FiveSecond({ spec, timing, finish, startTimer, onLoad, onError }: StageProps) {
  const [over, setOver] = useState(false)
  const startAnswering = useRef(startTimer)

  // The five seconds start once the page is really on screen, not when Begin is pressed.
  useEffect(() => {
    if (!timing) return
    const timer = window.setTimeout(() => {
      setOver(true)
      startAnswering.current() // from here on, time how long the answer takes
    }, FIVE_SECONDS_MS)
    return () => window.clearTimeout(timer)
  }, [timing])

  if (!over) {
    return (
      <>
        <div className="taskbar">
          <span>Take a look. The page disappears after five seconds.</span>
          <span className="countdown" aria-hidden="true">
            <span className={timing ? 'running' : ''} />
          </span>
        </div>
        <ScreenshotFrame image={spec.images[0]} alt="Web page to remember" onLoad={() => onLoad(0)} onError={onError} />
      </>
    )
  }
  return (
    <WrittenAnswer
      eyebrow="Your question"
      question={spec.prompt}
      submitLabel="Send my answer"
      skipLabel="I don't remember"
      onSubmit={(answer) => finish({ kind: 'answer', answer })}
      onSkip={() => finish({ kind: 'giveup' })}
    />
  )
}

// ---------- preference ----------

function Preference({ spec, begun, timing, finish, onLoad, onError }: StageProps) {
  const headingRef = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (begun) headingRef.current?.focus({ preventScroll: true })
  }, [begun])

  return (
    <>
      <h2 ref={headingRef} tabIndex={-1} className="preference-question">
        {spec.prompt}
      </h2>
      <div className="options">
        {spec.images.map((image, i) => (
          <section key={image.dataUrl} className="option card" aria-label={`Version ${i + 1}`}>
            <div className="option-head">
              <h3>Version {i + 1}</h3>
              <button type="button" className="primary" disabled={!timing} onClick={() => finish({ kind: 'choice', choice: i })}>
                I prefer version {i + 1}
              </button>
            </div>
            {/* Tall pages scroll inside their own box, so both versions stay easy to compare. */}
            <div className="option-view" tabIndex={0} role="group" aria-label={`Version ${i + 1}, scroll to see all of it`}>
              <ScreenshotFrame image={image} alt={`Version ${i + 1} of the page`} onLoad={() => onLoad(i)} onError={onError} />
            </div>
          </section>
        ))}
      </div>
    </>
  )
}

// ---------- written answers (five-second test and follow-up question) ----------

interface WrittenAnswerProps {
  eyebrow: ReactNode
  question: string
  submitLabel: string
  skipLabel: string
  busy?: boolean
  error?: string | null
  onSubmit: (answer: string) => void
  onSkip: () => void
}

export function WrittenAnswer({ eyebrow, question, submitLabel, skipLabel, busy, error, onSubmit, onSkip }: WrittenAnswerProps) {
  const [text, setText] = useState('')
  const inputRef = useRef<HTMLTextAreaElement>(null)
  useEffect(() => inputRef.current?.focus(), [])
  return (
    <form
      className="intro card"
      onSubmit={(e) => {
        e.preventDefault()
        if (text.trim() && !busy) onSubmit(text.trim())
      }}
    >
      <p className="eyebrow">{eyebrow}</p>
      <label className="task-big" htmlFor="written-answer">
        {question}
      </label>
      <textarea
        id="written-answer"
        ref={inputRef}
        rows={4}
        maxLength={MAX_ANSWER_LENGTH}
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <div className="actions">
        <button type="submit" className="primary big" disabled={!text.trim() || busy}>
          {submitLabel}
        </button>
        <button type="button" disabled={busy} onClick={onSkip}>
          {skipLabel}
        </button>
      </div>
    </form>
  )
}
