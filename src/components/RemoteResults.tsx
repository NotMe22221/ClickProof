import { useCallback, useEffect, useState } from 'react'
import type { FounderStudy } from '../lib/api-types'
import { downloadCsv } from '../lib/csv'
import { forgetPublished } from '../lib/published'
import {
  ServerError,
  appRoot,
  deleteAnswer,
  deletePublished,
  founderLink,
  getResults,
  setStudyStatus,
  testerLink,
} from '../lib/server'
import { safeLocalStorage } from '../lib/storage'
import type { TesterResponse } from '../lib/types'
import { CopyLink } from './CopyLink'
import { Results } from './Results'

const REFRESH_MS = 10_000

/** The page behind a founder link: live results, and the controls to close or delete the study. */
export function RemoteResults({ id, token }: { id: string; token: string }) {
  const [data, setData] = useState<FounderStudy | null>(null)
  const [error, setError] = useState<ServerError | null>(null)
  const [deleted, setDeleted] = useState(false)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try {
      setData(await getResults(id, token))
      setError(null)
    } catch (e) {
      setError(e instanceof ServerError ? e : new ServerError('unknown', 'Something went wrong. Please try again.'))
    }
  }, [id, token])

  // New answers appear by themselves while the page is open and visible.
  useEffect(() => {
    document.title = 'Results: ClickProof'
    if (deleted) return
    const refresh = () => {
      if (!document.hidden) void load()
    }
    refresh()
    const timer = window.setInterval(refresh, REFRESH_MS)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [load, deleted])

  const act = async (action: () => Promise<unknown>) => {
    setBusy(true)
    try {
      await action()
      return true
    } catch (e) {
      window.alert(e instanceof Error ? e.message : 'That did not work. Please try again.')
      return false
    } finally {
      setBusy(false)
    }
  }

  const toggle = async (open: boolean) => {
    if (await act(() => setStudyStatus(id, token, open ? 'open' : 'closed'))) await load()
  }

  const remove = async (r: TesterResponse) => {
    if (!window.confirm('Remove this answer for good? This cannot be undone.')) return
    if (await act(() => deleteAnswer(id, token, r.id))) await load()
  }

  const deleteAll = async () => {
    if (!window.confirm('Delete this study, its screenshots and every answer from the server? This cannot be undone.')) return
    if (!(await act(() => deletePublished(id, token)))) return
    forgetPublished(id, safeLocalStorage())
    setDeleted(true)
    setData(null)
    // Take the now useless secret out of the address bar.
    window.history.replaceState(null, '', window.location.pathname)
  }

  return (
    <div className="app">
      <header className="topbar">
        <a className="brand" href={appRoot()}>
          <span className="logo" aria-hidden="true" />
          ClickProof
        </a>
      </header>
      <main>
        {deleted && (
          <div className="card empty-state" role="status">
            <h2>Study deleted</h2>
            <p>The screenshots and all answers are gone from the server.</p>
            <a href={appRoot()}>Back to ClickProof</a>
          </div>
        )}
        {!data && !deleted && !error && <p role="status">Loading results…</p>}
        {error && (
          <div className="card error-card" role="alert">
            <p className="error">
              {error.code === 'not_found'
                ? 'These results could not be opened. The founder link may be incomplete, or the study was deleted.'
                : error.message}
              {data && ' The results below may be out of date.'}
            </p>
            {error.code !== 'not_found' && (
              <button type="button" onClick={() => void load()}>
                Try again
              </button>
            )}
          </div>
        )}
        {data && (
          <>
            <section className="card study-controls" aria-label="This study">
              <p>
                <span className={`status ${data.status}`}>{data.status === 'open' ? 'Open' : 'Closed'}</span>{' '}
                {data.status === 'open'
                  ? 'Testers can answer. New answers show up here by themselves.'
                  : 'The tester link no longer takes answers.'}
              </p>
              {data.status === 'open' && (
                <CopyLink label="Tester link" url={testerLink(id)} hint="Send this one to people, never the founder link." />
              )}
              <CopyLink
                label="Founder link"
                url={founderLink(id, token)}
                hint="Secret. Save it somewhere safe: it is the only way back to these results."
              />
              <div className="actions">
                <button type="button" disabled={busy} onClick={() => void toggle(data.status !== 'open')}>
                  {data.status === 'open' ? 'Close study' : 'Reopen study'}
                </button>
                <button type="button" className="danger" disabled={busy} onClick={() => void deleteAll()}>
                  Delete study for good
                </button>
              </div>
            </section>
            <Results
              study={data.study}
              emptyHint={data.status === 'open' ? 'Send the tester link to a few people.' : 'This study is closed.'}
              onDownloadCsv={() => downloadCsv(data.study)}
              onRemove={(r) => void remove(r)}
            />
          </>
        )}
      </main>
    </div>
  )
}
