import { pct } from '../lib/geometry'
import { classify, formatSeconds, headline, summarize } from '../lib/stats'
import type { Study, TesterResponse, TestVariant } from '../lib/types'
import { VARIANT_IDS } from '../lib/types'
import { ScreenshotFrame } from './ScreenshotFrame'

interface Props {
  study: Study
  onDownloadCsv: () => void
  onSetup: () => void
}

export function Results({ study, onDownloadCsv, onSetup }: Props) {
  const shown = VARIANT_IDS.map((id) => study.variants[id]).filter((v) => v.image)
  const total = study.responses.length

  return (
    <section className="results">
      <h2>Results</h2>
      <div className="notice" role="note">
        <strong>Clicks are not sales.</strong> A first click on the target shows that a tester found where to start
        the task on a screenshot. It does not predict signups, purchases or revenue. With five or so testers, treat
        the numbers as clues for what to fix, not as proof.
      </div>

      {shown.length === 0 ? (
        <div className="card empty-state" data-testid="results-empty">
          <p>No tests yet. Load a screenshot of your own page and run a few testers to see results here.</p>
          <button type="button" className="primary" onClick={onSetup}>
            Set up my test
          </button>
        </div>
      ) : (
        <div className={`result-grid ${shown.length > 1 ? 'two' : ''}`}>
          {shown.map((v) => (
            <VariantResults key={v.id} variant={v} responses={study.responses.filter((r) => r.variant === v.id)} />
          ))}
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

function VariantResults({ variant, responses }: { variant: TestVariant; responses: TesterResponse[] }) {
  const s = summarize(responses, variant.target)
  const line = headline(s)

  return (
    <article className="card variant-result" aria-labelledby={`r-${variant.id}`}>
      <h3 id={`r-${variant.id}`}>Test {variant.id}</h3>
      <p className="muted">Task: “{variant.task || '(no task written)'}”</p>

      {line === null ? (
        <p className="empty" data-testid={`empty-${variant.id}`}>
          No responses yet. Run a session to collect first clicks.
        </p>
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
          {responses.map((r, i) => {
            // Numbered like the table below, so a dot can be matched to its row.
            if (r.kind !== 'click' || !r.point) return null
            const c = classify(r, variant.target)
            const label = `Tester ${i + 1}: ${c === 'hit' ? 'hit' : 'miss'}, ${formatSeconds(r.timeMs)}`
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

      {responses.length > 0 && (
        <table className="responses">
          <thead>
            <tr>
              <th>Tester</th>
              <th>Result</th>
              <th>Time</th>
            </tr>
          </thead>
          <tbody>
            {responses.map((r, i) => {
              const c = classify(r, variant.target)
              return (
                <tr key={r.id}>
                  <td>{i + 1}</td>
                  <td>{c === 'hit' ? 'Hit' : c === 'miss' ? 'Miss' : "Couldn't find it"}</td>
                  <td>{formatSeconds(r.timeMs)}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}
    </article>
  )
}
