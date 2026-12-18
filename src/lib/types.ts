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

export interface Screenshot {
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

export type ResponseKind = 'click' | 'giveup'

export interface TesterResponse {
  id: string
  variant: VariantId
  kind: ResponseKind
  /** Null for a give-up. */
  point: NormPoint | null
  /** Milliseconds from the moment the screenshot was shown to the click or give-up. */
  timeMs: number
  at: string
}

export interface Study {
  version: 1
  variants: Record<VariantId, TestVariant>
  responses: TesterResponse[]
}
