import { clampRect, isUsableRect } from './geometry'
import { MAX_ANSWER_LENGTH, MAX_TASK_LENGTH } from './limits'
import type {
  NormPoint,
  NormRect,
  Screenshot,
  Study,
  StudyType,
  TesterResponse,
  TestVariant,
  VariantId,
} from './types'
import { STUDY_TYPES } from './types'

/** The founder's study is saved in this browser under this one key. */
export const STORAGE_KEY = 'clickproof.study.v1'

export function emptyVariant(id: VariantId): TestVariant {
  return { id, task: '', image: null, target: null }
}

export function emptyStudy(): Study {
  return {
    version: 1,
    type: 'first-click',
    question: '',
    followUpQuestion: '',
    variants: { A: emptyVariant('A'), B: emptyVariant('B') },
    responses: [],
  }
}

export function isStudyEmpty(s: Study): boolean {
  return (
    s.responses.length === 0 &&
    !s.followUpQuestion.trim() &&
    (['A', 'B'] as const).every((id) => !s.variants[id].image && !s.variants[id].task.trim() && !s.variants[id].target)
  )
}

export function newId(): string {
  const c = globalThis.crypto
  if (c && typeof c.randomUUID === 'function') return c.randomUUID()
  return `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

// ---------- validation of whatever we find in storage ----------

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const readText = (v: unknown, max: number): string => (typeof v === 'string' ? v.slice(0, max) : '')
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null

function readPoint(v: unknown): NormPoint | null {
  if (!isObj(v) || !isNum(v.x) || !isNum(v.y)) return null
  if (v.x < 0 || v.x > 1 || v.y < 0 || v.y > 1) return null
  return { x: v.x, y: v.y }
}

function readRect(v: unknown): NormRect | null {
  if (!isObj(v) || !isNum(v.x) || !isNum(v.y) || !isNum(v.w) || !isNum(v.h)) return null
  const r = clampRect({ x: v.x, y: v.y, w: v.w, h: v.h })
  return isUsableRect(r) ? r : null
}

function readScreenshot(v: unknown): Screenshot | null {
  if (!isObj(v) || typeof v.dataUrl !== 'string' || !v.dataUrl.startsWith('data:image/')) return null
  if (!isNum(v.width) || !isNum(v.height) || v.width <= 0 || v.height <= 0) return null
  return { dataUrl: v.dataUrl, width: v.width, height: v.height, name: typeof v.name === 'string' ? v.name : 'screenshot' }
}

function readVariant(v: unknown, id: VariantId): TestVariant {
  if (!isObj(v)) return emptyVariant(id)
  return {
    id,
    task: readText(v.task, MAX_TASK_LENGTH),
    image: readScreenshot(v.image),
    target: readRect(v.target),
  }
}

function readResponse(v: unknown): TesterResponse | null {
  if (!isObj(v)) return null
  // Older builds tagged responses with a source; anything not from a real tester is dropped.
  if (v.source !== undefined && v.source !== 'real') return null
  if (v.variant !== 'A' && v.variant !== 'B') return null
  if (!isNum(v.timeMs) || v.timeMs < 0) return null
  const followUp = readText(v.followUp, MAX_ANSWER_LENGTH)
  const base = {
    id: String(v.id ?? newId()),
    variant: v.variant as VariantId,
    point: null,
    timeMs: v.timeMs,
    at: String(v.at ?? ''),
    ...(followUp && { followUp }),
  }
  if (v.kind === 'click') {
    const point = readPoint(v.point)
    return point ? { ...base, kind: 'click', point } : null
  }
  if (v.kind === 'answer') {
    const answer = readText(v.answer, MAX_ANSWER_LENGTH)
    return answer ? { ...base, kind: 'answer', answer } : null
  }
  if (v.kind === 'giveup' || v.kind === 'choice') return { ...base, kind: v.kind }
  return null
}

/** Parse stored JSON defensively. Anything unexpected is dropped, never trusted. */
export function parseStudy(raw: string | null): Study {
  if (!raw) return emptyStudy()
  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch {
    return emptyStudy()
  }
  if (!isObj(data) || data.version !== 1) return emptyStudy()
  if (data.mode !== undefined && data.mode !== 'real') return emptyStudy()
  const variants = isObj(data.variants) ? data.variants : {}
  const responses = Array.isArray(data.responses) ? data.responses : []
  return {
    version: 1,
    // Studies saved before there were other kinds of test have no type: they are first-click tests.
    type: STUDY_TYPES.includes(data.type as StudyType) ? (data.type as StudyType) : 'first-click',
    question: readText(data.question, MAX_TASK_LENGTH),
    followUpQuestion: readText(data.followUpQuestion, MAX_TASK_LENGTH),
    variants: { A: readVariant(variants.A, 'A'), B: readVariant(variants.B, 'B') },
    responses: responses.map(readResponse).filter((r): r is TesterResponse => r !== null),
  }
}

export function safeLocalStorage(): Storage | null {
  try {
    return globalThis.localStorage ?? null
  } catch {
    return null
  }
}

export function loadStudy(storage: Storage | null = safeLocalStorage()): Study {
  if (!storage) return emptyStudy()
  try {
    return parseStudy(storage.getItem(STORAGE_KEY))
  } catch {
    return emptyStudy()
  }
}

export type SaveResult = { ok: true } | { ok: false; error: string }

/** Save the founder's study. An empty study removes the saved copy instead. */
export function saveStudy(study: Study, storage: Storage | null = safeLocalStorage()): SaveResult {
  if (!storage) return { ok: false, error: 'This browser has no local storage. Keep this tab open until you are done.' }
  try {
    if (isStudyEmpty(study)) {
      storage.removeItem(STORAGE_KEY)
      return { ok: true }
    }
    storage.setItem(STORAGE_KEY, JSON.stringify(study))
    return { ok: true }
  } catch {
    return {
      ok: false,
      error:
        "Couldn't save to this browser's storage (the screenshots may be too large). Your work is still on screen; keep this tab open, or use smaller screenshots.",
    }
  }
}

export function deleteStudy(storage: Storage | null = safeLocalStorage()): void {
  try {
    storage?.removeItem(STORAGE_KEY)
  } catch {
    // Nothing else to do: if storage is unavailable, nothing was saved there.
  }
}
