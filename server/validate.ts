import type { PublishRequest, TesterAnswer } from '../src/lib/api-types.ts'
import { clampRect, isUsableRect } from '../src/lib/geometry.ts'
import { MAX_ANSWER_LENGTH, MAX_TASK_LENGTH, MAX_TIME_MS } from '../src/lib/limits.ts'
import { STUDY_TYPES, VARIANT_IDS } from '../src/lib/types.ts'
import type { NormPoint, NormRect, StudyType, VariantId } from '../src/lib/types.ts'
import { inspectImage } from './images.ts'
import type { ImageInfo } from './images.ts'

/** A problem the person can fix. Its message is safe to show. */
export class HttpError extends Error {
  readonly status: number
  readonly code: string
  constructor(status: number, code: string, message: string) {
    super(message)
    this.status = status
    this.code = code
  }
}

const bad = (message: string) => new HttpError(400, 'invalid', message)
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const isFraction = (v: unknown): v is number => typeof v === 'number' && v >= 0 && v <= 1

export function asObject(v: unknown): Record<string, unknown> {
  if (!isObj(v)) throw bad('Expected a JSON object.')
  return v
}

function text(v: unknown, what: string, max: number, required: boolean): string {
  if (v === undefined || v === null) v = ''
  if (typeof v !== 'string') throw bad(`${what} must be text.`)
  const s = v.trim()
  if (required && !s) throw bad(`${what} is missing.`)
  if (s.length > max) throw bad(`${what} is too long (at most ${max} characters).`)
  return s
}

function point(v: unknown): NormPoint {
  if (!isObj(v) || !isFraction(v.x) || !isFraction(v.y)) throw bad('The click position is not valid.')
  return { x: v.x, y: v.y }
}

function rect(v: unknown, label: VariantId): NormRect {
  if (isObj(v) && [v.x, v.y, v.w, v.h].every(isFraction)) {
    const r = clampRect(v as unknown as NormRect)
    if (isUsableRect(r)) return r
  }
  throw bad(`Draw a target for Test ${label}.`)
}

export interface CheckedVariant {
  label: VariantId
  task: string
  target: NormRect | null
  bytes: Buffer
  info: ImageInfo
}

export interface CheckedStudy {
  type: StudyType
  question: string
  followUpQuestion: string
  variants: CheckedVariant[]
}

export function checkStudy(body: unknown, maxImageBytes: number): CheckedStudy {
  const b = asObject(body) as Partial<Record<keyof PublishRequest, unknown>>
  if (!STUDY_TYPES.includes(b.type as StudyType)) throw bad('Unknown kind of test.')
  const type = b.type as StudyType
  const given = asObject(b.variants)

  const variants: CheckedVariant[] = []
  for (const label of VARIANT_IDS) {
    if (given[label] === undefined || given[label] === null) continue
    const v = asObject(given[label])
    if (typeof v.image !== 'string' || !v.image) throw bad(`Test ${label} has no screenshot.`)
    // Check the length first, so an oversized picture is never decoded.
    if (v.image.length > Math.ceil(maxImageBytes / 3) * 4) throw tooBig(maxImageBytes)
    const bytes = Buffer.from(v.image, 'base64')
    if (bytes.length > maxImageBytes) throw tooBig(maxImageBytes)
    const info = inspectImage(bytes)
    if (!info) throw new HttpError(415, 'bad_image', `The screenshot for Test ${label} is not a PNG, JPEG or WebP picture we can use.`)
    variants.push({
      label,
      bytes: bytes.subarray(0, info.length),
      info,
      task: type === 'first-click' ? text(v.task, `The task for Test ${label}`, MAX_TASK_LENGTH, true) : '',
      target: type === 'first-click' ? rect(v.target, label) : null,
    })
  }
  if (variants.length === 0) throw bad('Add a screenshot first.')
  if (type === 'preference' && variants.length !== 2) throw bad('A preference test needs two screenshots, A and B.')

  return {
    type,
    question: type === 'first-click' ? '' : text(b.question, 'The question', MAX_TASK_LENGTH, true),
    followUpQuestion: text(b.followUpQuestion, 'The follow-up question', MAX_TASK_LENGTH, false),
    variants,
  }
}

const tooBig = (max: number) =>
  new HttpError(413, 'too_big', `That screenshot is too big. The limit is ${Math.floor(max / 1024 / 1024)} MB each.`)

export interface CheckedAnswer {
  kind: TesterAnswer['kind']
  point: NormPoint | null
  choice: number | null
  answer: string | null
  timeMs: number
}

/** Each kind of test accepts only its own kinds of answer. Extra fields are ignored, never stored. */
export function checkAnswer(body: Record<string, unknown>, type: StudyType): CheckedAnswer {
  const { kind, timeMs } = body
  if (typeof timeMs !== 'number' || !(timeMs >= 0 && timeMs <= MAX_TIME_MS)) throw bad('The answer time is not valid.')
  const base = { point: null, choice: null, answer: null, timeMs: Math.round(timeMs) }
  if (kind === 'giveup' && type !== 'preference') return { ...base, kind }
  if (kind === 'click' && type === 'first-click') return { ...base, kind, point: point(body.point) }
  if (kind === 'answer' && type === 'five-second') {
    return { ...base, kind, answer: text(body.answer, 'Your answer', MAX_ANSWER_LENGTH, true) }
  }
  if (kind === 'choice' && type === 'preference') {
    if (body.choice !== 0 && body.choice !== 1) throw bad('Pick one of the two versions.')
    return { ...base, kind, choice: body.choice }
  }
  throw bad('That answer does not fit this test.')
}

export function checkFollowUp(body: Record<string, unknown>): string {
  return text(body.answer, 'Your answer', MAX_ANSWER_LENGTH, true)
}
