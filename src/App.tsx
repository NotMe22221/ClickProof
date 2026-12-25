import { useEffect, useRef, useState } from 'react'
import { PublishedList } from './components/PublishedList'
import { Results } from './components/Results'
import { Setup } from './components/Setup'
import { TesterSession } from './components/TesterSession'
import type { RunResult } from './components/TesterRun'
import { downloadCsv } from './lib/csv'
import { forgetPublished, loadPublished, rememberPublished } from './lib/published'
import type { PublishedStudy } from './lib/published'
import { scrollToTop } from './lib/scroll'
import { hasServer } from './lib/server'
import { deleteStudy, emptyStudy, isStudyEmpty, loadStudy, newId, safeLocalStorage, saveStudy } from './lib/storage'
import type { Study, VariantId } from './lib/types'

type View = { name: 'home' } | { name: 'setup' } | { name: 'session'; variant: VariantId } | { name: 'results' }

interface AppProps {
  /** Injected in tests. Defaults to the browser's localStorage. */
  storage?: Storage | null
  /** Is there a ClickProof server to publish to? Without one, everything stays on this device. */
  server?: boolean
}

export default function App({ storage, server = hasServer() }: AppProps) {
  const store = storage === undefined ? safeLocalStorage() : storage
  const [view, setView] = useState<View>({ name: 'home' })
  const [study, setStudy] = useState<Study>(() => loadStudy(store))
  const [saveError, setSaveError] = useState<string | null>(null)
  const [published, setPublished] = useState<PublishedStudy[]>(() => (server ? loadPublished(store) : []))
  // Latest study, so several updates in one event build on each other.
  const studyRef = useRef(study)

  useEffect(() => {
    scrollToTop()
  }, [view.name])

  // Every change goes through here: update the screen, then save to this browser.
  const update = (fn: (s: Study) => Study) => {
    const next = fn(studyRef.current)
    studyRef.current = next
    setStudy(next)
    const result = saveStudy(next, store)
    setSaveError(result.ok ? null : result.error)
  }

  const deleteEverything = () => {
    if (!window.confirm('Delete all ClickProof screenshots, tasks, targets and responses from this browser? This cannot be undone.' + (published.length > 0 ? ' Studies you shared stay online: delete those from their results pages.' : ''))) return
    deleteStudy(store)
    studyRef.current = emptyStudy()
    setStudy(studyRef.current)
    setSaveError(null)
    setView({ name: 'home' })
  }

  const recordResponse = (variant: VariantId, r: RunResult): string => {
    const id = newId()
    update((s) => ({
      ...s,
      responses: [
        ...s.responses,
        {
          id,
          variant,
          kind: r.kind,
          point: r.point,
          timeMs: Math.round(r.timeMs),
          at: new Date().toISOString(),
          ...(r.answer && { answer: r.answer }),
        },
      ],
    }))
    return id
  }

  const recordFollowUp = (responseId: string, followUp: string) => {
    update((s) => ({ ...s, responses: s.responses.map((r) => (r.id === responseId ? { ...r, followUp } : r)) }))
  }

  // Tester mode: full screen, no header, no admin controls.
  if (view.name === 'session') {
    return (
      <TesterSession
        study={study}
        variant={view.variant}
        onResponse={recordResponse}
        onFollowUp={recordFollowUp}
        onEnd={() => setView({ name: 'results' })}
      />
    )
  }

  const hasData = !isStudyEmpty(study)

  return (
    <div className="app">
      <header className="topbar">
        <button type="button" className="brand" onClick={() => setView({ name: 'home' })}>
          <span className="logo" aria-hidden="true" />
          ClickProof
        </button>
        <nav aria-label="Founder">
          <button type="button" aria-current={view.name === 'setup'} onClick={() => setView({ name: 'setup' })}>
            Set up
          </button>
          <button type="button" aria-current={view.name === 'results'} onClick={() => setView({ name: 'results' })}>
            Results
          </button>
        </nav>
      </header>

      {saveError && (
        <p className="error banner" role="alert">
          {saveError}
        </p>
      )}

      <main>
        {view.name === 'home' && (
          <Home
            hasData={hasData}
            server={server}
            published={published}
            onForget={(id) => setPublished(forgetPublished(id, store))}
            onSetup={() => setView({ name: 'setup' })}
            onResults={() => setView({ name: 'results' })}
            onDelete={deleteEverything}
          />
        )}
        {view.name === 'setup' && (
          <Setup
            study={study}
            onChange={update}
            onRun={(variant) => setView({ name: 'session', variant })}
            onResults={() => setView({ name: 'results' })}
            onPublished={server ? (p) => setPublished(rememberPublished(p, store)) : undefined}
          />
        )}
        {view.name === 'results' && (
          <Results study={study} onDownloadCsv={() => downloadCsv(study)} onSetup={() => setView({ name: 'setup' })} />
        )}
      </main>

      {view.name !== 'home' && hasData && (
        <footer className="footer">
          <button type="button" className="danger" onClick={deleteEverything}>
            Delete all my ClickProof data
          </button>
          <span className="muted small">
            {server
              ? 'Deletes what is in this browser. Studies you shared are deleted from their own results pages.'
              : 'Screenshots and responses are stored only in this browser.'}
          </span>
        </footer>
      )}
    </div>
  )
}

interface HomeProps {
  hasData: boolean
  server: boolean
  published: PublishedStudy[]
  onSetup: () => void
  onResults: () => void
  onDelete: () => void
  onForget: (id: string) => void
}

function Home(props: HomeProps) {
  return (
    <section className="home">
      <h1>Can people find where to start?</h1>
      <p className="lede">
        {props.server
          ? 'Load a screenshot of your own page, write a task, mark the right spot and send a link. You see where people clicked first, how many found it, who gave up and how long it took.'
          : 'ClickProof is a first-click test for founders. Load a screenshot of your own page, write a task, mark the right spot, and hand your laptop to a few people. You see where they clicked first, how many found it, who gave up and how long it took.'}
      </p>
      <div className="actions">
        <button type="button" className="primary big" onClick={props.onSetup}>
          {props.hasData ? 'Continue my test' : 'Set up my test'}
        </button>
        {props.hasData && (
          <button type="button" onClick={props.onResults}>
            {props.server ? 'See results from this device' : 'See my results'}
          </button>
        )}
      </div>
      {!props.hasData && (
        <div className="card empty-state" data-testid="home-empty">
          <p>
            <strong>Nothing here yet.</strong> You'll need a screenshot of your own page (PNG, JPEG or WebP) and one
            task for testers, like “Start your first free project”.
          </p>
        </div>
      )}
      {props.server && <PublishedList published={props.published} onForget={props.onForget} />}
      <ol className="steps" aria-label="How it works">
        <li>
          <strong>Set up.</strong> Load your screenshot, write the task and drag a box over the right spot.
        </li>
        <li>
          <strong>{props.server ? 'Send a link.' : 'Hand over.'}</strong>{' '}
          {props.server && 'People open it on their own phone or computer, or you hand this device around. '}
          Each tester reads the task, presses Begin and clicks once, or says they can't find it.
        </li>
        <li>
          <strong>See it.</strong> Every first click lands on your screenshot, next to hits, give-ups and median time.
        </li>
      </ol>
      <ul className="facts">
        <li>
          {props.server
            ? 'No accounts. Screenshots stay in this browser until you publish a study.'
            : 'No accounts, no API keys, no server. Screenshots stay in this browser.'}
        </li>
        <li>Also here: five-second tests and preference tests.</li>
        <li>Testers never see the target, the controls or anyone else's answers.</li>
        <li>Clicks are not sales: this checks findability, not demand.</li>
      </ul>
      {props.hasData && (
        <p>
          <button type="button" className="danger" onClick={props.onDelete}>
            Delete all my ClickProof data
          </button>
        </p>
      )}
    </section>
  )
}
