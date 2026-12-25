import type { ReactNode } from 'react'
import { pct } from '../lib/geometry'
import { classify, formatSeconds, headline, summarize } from '../lib/stats'
import type { Study, StudyType, TesterResponse, TestVariant } from '../lib/types'
import { VARIANT_IDS } from '../lib/types'
import { ScreenshotFrame } from './ScreenshotFrame'

interface Props {
  study: Study
  onDownloadCsv: () => void
  /** Leads to setup when there is nothing to show. */
  onSetup?: () => void
  /** Shown while nobody has answered. */
  emptyHint?: string
  /** Shared studies: lets the founder drop a test run or spam. */
  onRemove?: (response: TesterResponse) => void
}

interface Numbered {
  n: number
  r: TesterResponse
}

export function Results({ study, onDownloadCsv, onSetup, onRemove, emptyHint = 'Run a session to collect answers.' }: Props) {
  const shown = VARIANT_IDS.map((id) => study.variants[id]).filter((v) => v.image)
  const total = study.responses.length

  // Testers are numbered within their version, or overall in a preference test, where everyone sees both.
  const numbered = (v: TestVariant): Numbered[] =>
    study.type === 'preference'
      ? study.responses.map((r, i) => ({ n: i + 1, r })).filter(({ r }) => r.variant === v.id)
      : study.responses.filter((r) => r.variant === v.id).map((r, i) => ({ n: i + 1, r }))

  return (
    <section className="results">
      <h2>Results</h2>
      <Caveat type={study.type} />

      {shown.length === 0 ? (
        <div className="card empty-state" data-testid="results-empty">
          <p>No tests yet. Load a screenshot of your own page and run a few testers to see results here.</p>
          <button type="button" className="primary" onClick={onSetup}>
            Set up my test
          </button>
        </div>
      ) : (
        <div className={`result-grid ${shown.length > 1 ? 'two' : ''}`}>
          {shown.map((v) => {
            const common = { study, variant: v, responses: numbered(v), emptyHint, onRemove }
            if (study.type === 'five-second') return <FiveSecondResults key={v.id} {...common} />
            if (study.type === 'preference') return <PreferenceResults key={v.id} {...common} />
            return <FirstClickResults key={v.id} {...common} />
          })}
        </div>
      )}

      {shown.length > 0 && (
        <div className="actions">
          <button type="button" onClick={onDownloadCsv} disabled={total === 0}>
            Download responses (CSV)
          </button>
        </div>
      )}
    </section>
  )
}

function Caveat({ type }: { type: StudyType }) {
  const fewTesters = 'With five or so testers, treat the numbers as clues for what to fix, not as proof.'
  return (
    <div className="notice" role="note">
      {type === 'first-click' && (
        <>
          <strong>Clicks are not sales.</strong> A first click on the target shows that a tester found where to start the
          task on a screenshot. It does not predict signups, purchases or revenue. {fewTesters}
        </>
      )}
      {type === 'five-second' && (
        <>
          <strong>First impressions, not opinions.</strong> These answers show what stuck after five seconds. Look for
          words that come up more than once, and for answers that miss the point of the page.
        </>
      )}
      {type === 'preference' && (
        <>
          <strong>Liking is not using.</strong> A preference shows which version people picked, not which one works
          better. {fewTesters}
        </>
      )}
    </div>
  )
}

interface VariantProps {
  study: Study
  variant: TestVariant
  responses: Numbered[]
  emptyHint: string
  onRemove?: (response: TesterResponse) => void
}

function Empty({ id, hint }: { id: string; hint: string }) {
  return (
    <p className="empty" data-testid={`empty-${id}`}>
      No responses yet. {hint}
    </p>
  )
}

function FirstClickResults({ study, variant, responses, emptyHint, onRemove }: VariantProps) {
  const s = summarize(responses.map(({ r }) => r), variant.target)
  const line = headline(s)

  return (
    <article className="card variant-result" aria-labelledby={`r-${variant.id}`}>
      <h3 id={`r-${variant.id}`}>Test {variant.id}</h3>
      <p className="muted">Task: “{variant.task || '(no task written)'}”</p>

      {line === null ? (
        <Empty id={variant.id} hint={emptyHint} />
      ) : (
        <p className="headline" data-testid={`headline-${variant.id}`}>
          {line}
        </p>
      )}

      <dl className="stats" data-testid={`stats-${variant.id}`}>
        <div>
          <dt>Hits</dt>
          <dd>
            {s.hits} of {s.attempts}
          </dd>
        </div>
        <div>
          <dt>Gave up</dt>
          <dd>{s.giveUps}</dd>
        </div>
        <div>
          <dt>Missed</dt>
          <dd>{s.misses}</dd>
        </div>
        <div>
          <dt>Median time to click</dt>
          <dd>{formatSeconds(s.medianClickMs)}</dd>
        </div>
      </dl>
      <p className="muted small">
        Hits = clicks inside the target. Attempts = every tester, including those who gave up. Median time counts all
        clicks, hits and misses{s.medianHitMs !== null ? ` (hits only: ${formatSeconds(s.medianHitMs)})` : ''}.
      </p>

      {variant.image && (
        <ScreenshotFrame image={variant.image} alt={`Screenshot for Test ${variant.id} with tester clicks`}>
          {variant.target && (
            <div
              className="target-box result"
              style={{
                left: pct(variant.target.x),
                top: pct(variant.target.y),
                width: pct(variant.target.w),
                height: pct(variant.target.h),
              }}
            />
          )}
          {responses.map(({ n, r }) => {
            // Numbered like the table below, so a dot can be matched to its row.
            if (r.kind !== 'click' || !r.point) return null
            const c = classify(r, variant.target)
            const label = `Tester ${n}: ${c === 'hit' ? 'hit' : 'miss'}, ${formatSeconds(r.timeMs)}`
            return (
              <span
                key={r.id}
                className={`dot ${c}`}
                data-testid="click-dot"
                title={label}
                style={{ left: pct(r.point.x), top: pct(r.point.y) }}
              >
                <span className="sr-only">{label}</span>
              </span>
            )
          })}
        </ScreenshotFrame>
      )}
      <ul className="legend" aria-label="Legend">
        <li>
          <span className="dot hit static" /> Hit
        </li>
        <li>
          <span className="dot miss static" /> Miss
        </li>
        <li>
          <span className="swatch" /> Target (hidden from testers)
        </li>
      </ul>

      <ResponseTable
        study={study}
        responses={responses}
        onRemove={onRemove}
        columns={[
          {
            title: 'Result',
            cell: (r) => {
              const c = classify(r, variant.target)
              return c === 'hit' ? 'Hit' : c === 'miss' ? 'Miss' : "Couldn't find it"
            },
          },
          { title: 'Time', cell: (r) => formatSeconds(r.timeMs) },
        ]}
      />
    </article>
  )
}

function FiveSecondResults({ study, variant, responses, emptyHint, onRemove }: VariantProps) {
  const answered = responses.filter(({ r }) => r.kind === 'answer').length
  return (
    <article className="card variant-result" aria-labelledby={`r-${variant.id}`}>
      <h3 id={`r-${variant.id}`}>Test {variant.id}</h3>
      <p className="muted">Question: “{study.question}”</p>
      {responses.length === 0 ? (
        <Empty id={variant.id} hint={emptyHint} />
      ) : (
        <p className="headline" data-testid={`headline-${variant.id}`}>
          {answered} of {responses.length} {responses.length === 1 ? 'tester' : 'testers'} remembered something.
        </p>
      )}
      <ResponseTable
        study={study}
        responses={responses}
        onRemove={onRemove}
        columns={[{ title: 'What they remember', cell: (r) => r.answer ?? <span className="muted">Didn't remember</span> }]}
      />
      <Preview variant={variant} />
    </article>
  )
}

function PreferenceResults({ study, variant, responses, emptyHint, onRemove }: VariantProps) {
  const total = study.responses.length
  return (
    <article className="card variant-result" aria-labelledby={`r-${variant.id}`}>
      <h3 id={`r-${variant.id}`}>Version {variant.id}</h3>
      <p className="muted">Question: “{study.question}”</p>
      {total === 0 ? (
        <Empty id={variant.id} hint={emptyHint} />
      ) : (
        <>
          <p className="headline" data-testid={`headline-${variant.id}`}>
            {responses.length} of {total} {total === 1 ? 'tester' : 'testers'} picked this version.
          </p>
          <div className="share-bar" aria-hidden="true">
            <span style={{ width: pct(responses.length / total) }} />
          </div>
        </>
      )}
      <ResponseTable
        study={study}
        responses={responses}
        onRemove={onRemove}
        columns={[{ title: 'Time to pick', cell: (r) => formatSeconds(r.timeMs) }]}
      />
      <Preview variant={variant} />
    </article>
  )
}

function Preview({ variant }: { variant: TestVariant }) {
  if (!variant.image) return null
  return (
    <div className="preview" tabIndex={0} role="group" aria-label={`Screenshot ${variant.id}, scroll to see all of it`}>
      <img src={variant.image.dataUrl} alt={`Screenshot for Test ${variant.id}`} />
    </div>
  )
}

interface TableProps {
  study: Study
  responses: Numbered[]
  columns: { title: string; cell: (r: TesterResponse) => ReactNode }[]
  onRemove?: (response: TesterResponse) => void
}

function ResponseTable({ study, responses, columns, onRemove }: TableProps) {
  if (responses.length === 0) return null
  const followUps = !!study.followUpQuestion.trim() || responses.some(({ r }) => r.followUp)
  return (
    <>
      {followUps && study.followUpQuestion.trim() && <p className="muted small">Follow-up: “{study.followUpQuestion}”</p>}
      <table className="responses">
        <thead>
          <tr>
            <th scope="col">Tester</th>
            {columns.map((c) => (
              <th scope="col" key={c.title}>
                {c.title}
              </th>
            ))}
            {followUps && <th scope="col">Follow-up</th>}
            {onRemove && (
              <th scope="col">
                <span className="sr-only">Remove</span>
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {responses.map(({ n, r }) => (
            <tr key={r.id}>
              <td>{n}</td>
              {columns.map((c) => (
                <td key={c.title}>{c.cell(r)}</td>
              ))}
              {followUps && <td>{r.followUp ?? <span className="muted">—</span>}</td>}
              {onRemove && (
                <td className="remove">
                  <button type="button" className="link quiet" aria-label={`Remove the answer from tester ${n}`} onClick={() => onRemove(r)}>
                    Remove
                  </button>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </>
  )
}
