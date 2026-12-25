import { classify } from './stats'
import type { Study, TesterResponse } from './types'

function cell(v: string | number): string {
  const s = String(v)
  // Quote everything that could break a CSV row, and neutralize spreadsheet formulas.
  const safe = /^\s*[=+\-@]/.test(s) ? `'${s}` : s
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe
}

export function studyToCsv(study: Study): string {
  const header = ['tester', 'test', 'task', 'result', 'x', 'y', 'time_ms', 'recorded_at']
  const hasAnswers = study.type === 'five-second'
  const hasFollowUps = !!study.followUpQuestion.trim() || study.responses.some((r) => r.followUp)
  if (hasAnswers) header.push('answer')
  if (hasFollowUps) header.push('follow_up')

  const counters = { A: 0, B: 0 }
  const rows = study.responses.map((r, i) => {
    counters[r.variant]++
    const v = study.variants[r.variant]
    const row = [
      study.type === 'preference' ? i + 1 : counters[r.variant],
      r.variant,
      study.type === 'first-click' ? v.task : study.question,
      resultName(study, r),
      r.point ? r.point.x.toFixed(4) : '',
      r.point ? r.point.y.toFixed(4) : '',
      Math.round(r.timeMs),
      r.at,
    ]
    if (hasAnswers) row.push(r.answer ?? '')
    if (hasFollowUps) row.push(r.followUp ?? '')
    return row.map(cell).join(',')
  })
  return [header.join(','), ...rows].join('\n')
}

function resultName(study: Study, r: TesterResponse): string {
  if (r.kind === 'choice') return 'preferred'
  if (r.kind === 'answer') return 'answered'
  return classify(r, study.variants[r.variant].target)
}

export function downloadCsv(study: Study): void {
  const blob = new Blob([studyToCsv(study)], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = 'clickproof-responses.csv'
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
