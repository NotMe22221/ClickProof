import { classify } from './stats'
import type { Study } from './types'

function cell(v: string | number): string {
  const s = String(v)
  // Quote everything that could break a CSV row, and neutralize spreadsheet formulas.
  const safe = /^[=+\-@]/.test(s) ? `'${s}` : s
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe
}

export function studyToCsv(study: Study): string {
  const header = ['tester', 'test', 'task', 'result', 'x', 'y', 'time_ms', 'recorded_at']
  const counters = { A: 0, B: 0 }
  const rows = study.responses.map((r) => {
    counters[r.variant]++
    const v = study.variants[r.variant]
    return [
      counters[r.variant],
      r.variant,
      v.task,
      classify(r, v.target),
      r.point ? r.point.x.toFixed(4) : '',
      r.point ? r.point.y.toFixed(4) : '',
      Math.round(r.timeMs),
      r.at,
    ]
      .map(cell)
      .join(',')
  })
  return [header.join(','), ...rows].join('\n')
}
