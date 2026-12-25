// Shared data shapes for ClickProof.
// Every position is "normalized": 0 means the left/top edge of the screenshot,
// 1 means the right/bottom edge. That keeps clicks correct at any screen size.

export type VariantId = 'A' | 'B'
export const VARIANT_IDS: VariantId[] = ['A', 'B']

export interface NormPoint {
  x: number
  y: number
}

export interface NormRect {
  x: number
  y: number
  w: number
  h: number
}

/**
 * first-click: where do people click first for a task?
 * five-second: show the page for five seconds, then ask what they remember.
 * preference: show both versions and ask which one they prefer.
 */
export type StudyType = 'first-click' | 'five-second' | 'preference'
export const STUDY_TYPES: StudyType[] = ['first-click', 'five-second', 'preference']

export interface Screenshot {
  /** Where the image comes from: a data URL in one-laptop mode, or an image URL on the server. */
  dataUrl: string
  /** Pixel size of the stored image (after any downscaling). Used only for the aspect ratio. */
  width: number
  height: number
  name: string
}

export interface TestVariant {
  id: VariantId
  task: string
  image: Screenshot | null
  target: NormRect | null
}

/**
 * click: a first click. giveup: "I can't find it" or "I don't remember".
 * answer: a written answer (five-second test). choice: picked a version (preference test).
 */
export type ResponseKind = 'click' | 'giveup' | 'answer' | 'choice'

export interface TesterResponse {
  id: string
  /** The version this tester saw. In a preference test, the version they picked. */
  variant: VariantId
  kind: ResponseKind
  /** Only clicks have a point. */
  point: NormPoint | null
  /** Milliseconds from the moment the screenshot (or question) was shown to the answer. */
  timeMs: number
  at: string
  /** What the tester wrote in a five-second test. */
  answer?: string
  /** Their reply to the optional follow-up question. */
  followUp?: string
  /** Set by the server, which decides hits itself. Missing in one-laptop mode. */
  result?: 'hit' | 'miss'
}

export interface Study {
  version: 1
  type: StudyType
  /** Asked in five-second and preference tests. First-click tests use each version's task instead. */
  question: string
  /** Optional extra question after the main answer. Empty means none. */
  followUpQuestion: string
  variants: Record<VariantId, TestVariant>
  responses: TesterResponse[]
}
