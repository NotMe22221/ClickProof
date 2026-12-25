import { useEffect, useState } from 'react'
import { scrollToTop } from '../lib/scroll'
import type { Study, VariantId } from '../lib/types'
import { TesterRun, WrittenAnswer } from './TesterRun'
import type { RunResult } from './TesterRun'

interface Props {
  study: Study
  /** The version to test. Ignored in a preference test, which shows both. */
  variant: VariantId
  /** Saves the answer and returns its id, so a follow-up reply can be added to it. */
  onResponse: (variant: VariantId, result: RunResult) => string
  onFollowUp: (responseId: string, answer: string) => void
  onEnd: () => void
}

type Phase = 'handoff' | 'run' | 'follow-up' | 'confirm-end'

/**
 * Full-screen tester mode on one device. No navigation, no target, no counts, no results.
 * Between people it always shows the same neutral handoff screen, so nobody
 * learns how the previous person did.
 */
export function TesterSession({ study, variant, onResponse, onFollowUp, onEnd }: Props) {
  const [phase, setPhase] = useState<Phase>('handoff')
  const [runKey, setRunKey] = useState(0)
  /** The versions this tester sees, in order. Preference tests flip a coin, so being first helps neither. */
  const [shown, setShown] = useState<VariantId[]>([variant])
  const [responseId, setResponseId] = useState('')

  // Every screen in the session starts at the top: the setup page or a tall screenshot may have been scrolled.
  useEffect(() => {
    scrollToTop()
  }, [phase, runKey])

  const images = shown.flatMap((id) => study.variants[id].image ?? [])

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
              if (study.type === 'preference') setShown(Math.random() < 0.5 ? ['A', 'B'] : ['B', 'A'])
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
          spec={{
            type: study.type,
            prompt: study.type === 'first-click' ? study.variants[variant].task : study.question,
            images,
          }}
          onDone={(result) => {
            setResponseId(onResponse(shown[result.choice ?? 0], result))
            setPhase(study.followUpQuestion.trim() ? 'follow-up' : 'handoff')
          }}
        />
      )}

      {phase === 'follow-up' && (
        <WrittenAnswer
          eyebrow="One last question (optional)"
          question={study.followUpQuestion}
          submitLabel="Send"
          skipLabel="Skip"
          onSubmit={(answer) => {
            onFollowUp(responseId, answer)
            setPhase('handoff')
          }}
          onSkip={() => setPhase('handoff')}
        />
      )}
    </main>
  )
}
