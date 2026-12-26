import { useCallback, useEffect, useRef, useState } from 'react'
import type { TesterStart } from '../lib/api-types'
import { scrollToTop } from '../lib/scroll'
import { ServerError, sendAnswer, sendFollowUp, startTest } from '../lib/server'
import { TesterRun, WrittenAnswer } from './TesterRun'
import type { RunResult } from './TesterRun'

type State =
  | { name: 'loading' }
  | { name: 'problem'; code: string; message: string }
  | { name: 'run'; start: TesterStart }
  | { name: 'sending'; start: TesterStart; result: RunResult; error: string | null }
  | { name: 'follow-up'; start: TesterStart }
  | { name: 'done' }

/** The page behind a tester link: one person, on their own device, with no account. */
export function RemoteTester({ id }: { id: string }) {
  const [state, setState] = useState<State>({ name: 'loading' })
  const [busy, setBusy] = useState(false)
  const [followUpError, setFollowUpError] = useState<string | null>(null)
  const startedRef = useRef(false)

  const start = useCallback(async () => {
    setState({ name: 'loading' })
    if (memory.get(doneKey(id))) return setState({ name: 'done' })
    try {
      const data = await startTest(id, memory.get(sessionKey(id)))
      memory.set(sessionKey(id), data.session)
      setState({ name: 'run', start: data })
    } catch (e) {
      const { code, message } = asServerError(e)
      if (code === 'already_answered') setState({ name: 'done' })
      else setState({ name: 'problem', code, message })
    }
  }, [id])

  useEffect(() => {
    document.title = 'Quick page test'
    if (startedRef.current) return
    startedRef.current = true
    void start()
  }, [start])

  useEffect(() => {
    scrollToTop()
  }, [state.name])

  // Keep the answer on screen until the server has it, so a bad connection never loses it.
  const send = async (data: TesterStart, result: RunResult) => {
    setState({ name: 'sending', start: data, result, error: null })
    try {
      await sendAnswer(id, { session: data.session, ...result })
    } catch (e) {
      const error = asServerError(e)
      if (error.code === 'closed' || error.code === 'not_found' || error.code === 'full') {
        return setState({ name: 'problem', ...error })
      }
      // The page sat open for over a day. Sending again can't work, so offer a fresh start instead.
      if (error.code === 'session_gone') {
        memory.remove(sessionKey(id))
        return setState({ name: 'problem', code: error.code, message: 'This page was open too long, so your answer could not be saved. Please try once more.' })
      }
      // "Already answered" after a retry means the first try did arrive.
      if (error.code !== 'already_answered') {
        return setState({ name: 'sending', start: data, result, error: error.message })
      }
    }
    memory.set(doneKey(id), 'yes')
    setState(data.followUpQuestion ? { name: 'follow-up', start: data } : { name: 'done' })
  }

  const reply = async (data: TesterStart, answer: string) => {
    setBusy(true)
    setFollowUpError(null)
    try {
      await sendFollowUp(id, data.session, answer)
      setState({ name: 'done' })
    } catch (e) {
      const error = asServerError(e)
      if (error.code === 'already_answered') setState({ name: 'done' })
      else setFollowUpError(error.message)
    } finally {
      setBusy(false)
    }
  }

  const nextPerson = () => {
    memory.remove(doneKey(id))
    memory.remove(sessionKey(id))
    void start()
  }

  return (
    <main className="session">
      {state.name === 'loading' && (
        <div className="handoff card" role="status">
          <p>Loading…</p>
        </div>
      )}

      {state.name === 'problem' && (
        <div className="handoff card" role="alert">
          <h2>{PROBLEM_TITLES[state.code] ?? 'Something went wrong'}</h2>
          <p>{PROBLEM_TITLES[state.code] ? 'Thank you for offering to help. There is nothing you need to do.' : state.message}</p>
          {!PROBLEM_TITLES[state.code] && (
            <button type="button" className="primary" onClick={() => void start()}>
              Try again
            </button>
          )}
        </div>
      )}

      {state.name === 'run' && (
        <TesterRun
          spec={{
            type: state.start.type,
            prompt: state.start.prompt,
            images: state.start.images.map((i) => ({ dataUrl: i.url, width: i.width, height: i.height, name: '' })),
          }}
          loadFailedMessage="The page to test did not load. Check your connection and reload."
          onDone={(result) => void send(state.start, result)}
        />
      )}

      {state.name === 'sending' && (
        <div className="handoff card" role="status">
          {state.error ? (
            <>
              <h2>Your answer has not been sent yet</h2>
              <p>{state.error}</p>
              <button type="button" className="primary big" onClick={() => void send(state.start, state.result)}>
                Send again
              </button>
            </>
          ) : (
            <p>Sending your answer…</p>
          )}
        </div>
      )}

      {state.name === 'follow-up' && (
        <WrittenAnswer
          eyebrow="One last question (optional)"
          question={state.start.followUpQuestion}
          submitLabel="Send"
          skipLabel="Skip"
          busy={busy}
          error={followUpError}
          onSubmit={(answer) => void reply(state.start, answer)}
          onSkip={() => setState({ name: 'done' })}
        />
      )}

      {state.name === 'done' && (
        <div className="handoff card" data-testid="done">
          <h2>Thank you, your answer was saved</h2>
          <p>That's all. You can close this page.</p>
          <button type="button" className="link quiet" onClick={nextPerson}>
            Someone else wants to answer on this device
          </button>
        </div>
      )}
    </main>
  )
}

const PROBLEM_TITLES: Record<string, string> = {
  closed: 'This test has ended',
  full: 'This test has ended',
  not_found: 'This test is no longer available',
}

function asServerError(e: unknown): { code: string; message: string } {
  if (e instanceof ServerError) return { code: e.code, message: e.message }
  return { code: 'unknown', message: 'Something went wrong. Please try again.' }
}

const sessionKey = (id: string) => `clickproof.session.${id}`
const doneKey = (id: string) => `clickproof.done.${id}`

/** Remembers only "this device has a turn open" and "this device has answered". Works without storage too. */
const memory = {
  get(key: string): string | null {
    try {
      return localStorage.getItem(key)
    } catch {
      return null
    }
  },
  set(key: string, value: string) {
    try {
      localStorage.setItem(key, value)
    } catch {
      // Private browsing can block this. The test still works.
    }
  },
  remove(key: string) {
    try {
      localStorage.removeItem(key)
    } catch {
      // Nothing was saved.
    }
  },
}
