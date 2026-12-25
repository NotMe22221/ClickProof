// The JSON that travels between the browser and the ClickProof server.
// Keep the tester shapes small on purpose: they must never carry the target, hit or miss,
// which version is "A", anyone else's answers, or anything about the founder link.

import type { NormPoint, NormRect, ResponseKind, Study, StudyType, VariantId } from './types.ts'

// ---------- founder ----------

export interface PublishVariant {
  task: string
  /** base64 of a PNG, JPEG or WebP file. The server checks the actual bytes. */
  image: string
  target: NormRect | null
}

export interface PublishRequest {
  type: StudyType
  question: string
  followUpQuestion: string
  variants: Partial<Record<VariantId, PublishVariant>>
}

export interface PublishReply {
  id: string
  /** Shown once. The server keeps only a hash of it. */
  founderToken: string
}

export type StudyStatus = 'open' | 'closed'

export interface FounderStudy {
  id: string
  status: StudyStatus
  createdAt: string
  study: Study
}

// ---------- tester ----------

export interface TesterImage {
  url: string
  width: number
  height: number
}

/** Everything a tester's browser is told about a study. */
export interface TesterStart {
  session: string
  type: StudyType
  /** The task or question to show. */
  prompt: string
  followUpQuestion: string
  /** One image, or two in a preference test (in the order this tester should see them). */
  images: TesterImage[]
}

export interface TesterAnswer {
  session: string
  kind: ResponseKind
  point?: NormPoint | null
  /** Preference test: 0 for the first image shown, 1 for the second. */
  choice?: number
  answer?: string
  timeMs: number
}

export interface ApiError {
  error: string
  message: string
}
