import { isUsableRect } from './geometry'
import type { Study, StudyType, TestVariant } from './types'
import { VARIANT_IDS } from './types'

/** What a version still needs before testers can see it. Empty when it is ready. */
export function missingFrom(v: TestVariant, type: StudyType = 'first-click'): string[] {
  const missing: string[] = []
  if (type === 'first-click' && !v.task.trim()) missing.push('write a task')
  if (!v.image) missing.push('load a screenshot')
  if (type === 'first-click' && !isUsableRect(v.target)) missing.push('draw a target')
  return missing
}

/** Has the founder put anything into this version yet? */
export function isVariantStarted(v: TestVariant, type: StudyType): boolean {
  return !!v.image || (type === 'first-click' && (!!v.task.trim() || !!v.target))
}

/**
 * What the whole study still needs before it can be shared. Test B is optional, except in a
 * preference test, but a half-finished B must be finished or deleted first.
 */
export function missingFromStudy(study: Study): string[] {
  const missing: string[] = []
  if (study.type !== 'first-click' && !study.question.trim()) missing.push('write a question')
  for (const id of VARIANT_IDS) {
    const v = study.variants[id]
    const needed = id === 'A' ? study.type === 'preference' || !isVariantStarted(study.variants.B, study.type) : study.type === 'preference'
    if (needed || isVariantStarted(v, study.type)) missing.push(...missingFrom(v, study.type).map((m) => `${m} for Test ${id}`))
  }
  return missing
}
