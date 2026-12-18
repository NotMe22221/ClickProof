import { isUsableRect } from './geometry'
import type { TestVariant } from './types'

/** A test can start once it has a screenshot, a task and a usable target. */
export function isVariantReady(v: TestVariant): boolean {
  return !!v.image && v.task.trim().length > 0 && isUsableRect(v.target)
}
