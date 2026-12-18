import { useEffect, useState } from 'react'
import { scrollToTop } from '../lib/scroll'
import type { TestVariant } from '../lib/types'
import { TesterRun } from './TesterRun'
import type { RunResult } from './TesterRun'

interface Props {
  variant: TestVariant
  onResponse: (result: RunResult) => void
  onEnd: () => void
}

type Phase = 'handoff' | 'run' | 'confirm-end'

/**
 * Full-screen tester mode. No navigation, no target, no counts, no results.
 * Between people it always shows the same neutral handoff screen, so nobody
 * learns how the previous person did.
 */
export function TesterSession({ variant, onResponse, onEnd }: Props) {
  const [phase, setPhase] = useState<Phase>('handoff')
  const [runKey, setRunKey] = useState(0)

  // Every screen in the session starts at the top: the setup page or a tall screenshot may have been scrolled.
  useEffect(() => {
    scrollToTop()
  }, [phase, runKey])

  return (
    <main className="session">
      {phase === 'handoff' && (
        <div className="handoff card" data-testid="handoff">
          {runKey > 0 && <p className="thanks">Thank you, your answer was saved.</p>}
          <h2>Ready for the next person</h2>
          <p>Please hand this device to the next tester. When you have it, press the button below.</p>
          <button
            type="button"
            className="primary big"
            onClick={() => {
              setRunKey((k) => k + 1)
              setPhase('run')
            }}
          >
            I'm the tester, show my task
          </button>
          <button type="button" className="link quiet" onClick={() => setPhase('confirm-end')}>
            End session (for the founder)
          </button>
        </div>
      )}

      {phase === 'confirm-end' && (
        <div className="handoff card" role="dialog" aria-modal="true" aria-labelledby="end-title">
          <h2 id="end-title">End the session?</h2>
          <p>
            This shows everyone's answers. <strong>Testers: please press "Go back"</strong> and hand the device to the
            person running the test.
          </p>
          <div className="actions">
            <button type="button" className="primary" autoFocus onClick={() => setPhase('handoff')}>
              Go back
            </button>
            <button type="button" onClick={onEnd}>
              I'm the founder, show results
            </button>
          </div>
        </div>
      )}

      {phase === 'run' && (
        <TesterRun
          key={runKey}
          variant={variant}
          onDone={(result) => {
            onResponse(result)
            setPhase('handoff')
          }}
        />
      )}
    </main>
  )
}
