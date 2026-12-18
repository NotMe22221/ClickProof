import { useEffect, useRef, useState } from 'react'
import { Results } from './components/Results'
import { Setup } from './components/Setup'
import { TesterSession } from './components/TesterSession'
import type { RunResult } from './components/TesterRun'
import { studyToCsv } from './lib/csv'
import { scrollToTop } from './lib/scroll'
import { deleteStudy, emptyStudy, isStudyEmpty, loadStudy, newId, saveStudy } from './lib/storage'
import type { Study, VariantId } from './lib/types'

type View = { name: 'home' } | { name: 'setup' } | { name: 'session'; variant: VariantId } | { name: 'results' }

interface AppProps {
  /** Injected in tests. Defaults to the browser's localStorage. */
  storage?: Storage | null
}

export default function App({ storage }: AppProps) {
  const store = storage === undefined ? safeLocalStorage() : storage
  const [view, setView] = useState<View>({ name: 'home' })
  const [study, setStudy] = useState<Study>(() => loadStudy(store))
  const [saveError, setSaveError] = useState<string | null>(null)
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
    if (!window.confirm('Delete all ClickProof screenshots, tasks, targets and responses from this browser? This cannot be undone.')) return
    deleteStudy(store)
    studyRef.current = emptyStudy()
    setStudy(studyRef.current)
    setSaveError(null)
    setView({ name: 'home' })
  }

  const recordResponse = (variant: VariantId, r: RunResult) => {
    update((s) => ({
      ...s,
      responses: [
        ...s.responses,
        {
          id: newId(),
          variant,
          kind: r.kind,
          point: r.point,
          timeMs: Math.round(r.timeMs),
          at: new Date().toISOString(),
        },
      ],
    }))
  }

  const downloadCsv = () => {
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

  // Tester mode: full screen, no header, no admin controls.
  if (view.name === 'session') {
    return (
      <TesterSession
        variant={study.variants[view.variant]}
        onResponse={(r) => recordResponse(view.variant, r)}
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
          />
        )}
        {view.name === 'results' && (
          <Results study={study} onDownloadCsv={downloadCsv} onSetup={() => setView({ name: 'setup' })} />
        )}
      </main>

      {view.name !== 'home' && hasData && (
        <footer className="footer">
          <button type="button" className="danger" onClick={deleteEverything}>
            Delete all my ClickProof data
          </button>
          <span className="muted small">Screenshots and responses are stored only in this browser.</span>
        </footer>
      )}
    </div>
  )
}

function Home(props: { hasData: boolean; onSetup: () => void; onResults: () => void; onDelete: () => void }) {
  return (
    <section className="home">
      <h1>Can people find where to start?</h1>
      <p className="lede">
        ClickProof is a first-click test for founders. Load a screenshot of your own page, write a task, mark the
        right spot, and hand your laptop to a few people. You see where they clicked first, how many found it, who
        gave up and how long it took.
      </p>
      <div className="actions">
        <button type="button" className="primary big" onClick={props.onSetup}>
          {props.hasData ? 'Continue my test' : 'Set up my test'}
        </button>
        {props.hasData && (
          <button type="button" onClick={props.onResults}>
            See my results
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
      <ol className="steps" aria-label="How it works">
        <li>
          <strong>Set up.</strong> Load your screenshot, write the task and drag a box over the right spot.
        </li>
        <li>
          <strong>Hand over.</strong> Each tester reads the task, presses Begin and clicks once, or says they can't
          find it.
        </li>
        <li>
          <strong>See it.</strong> Every first click lands on your screenshot, next to hits, give-ups and median time.
        </li>
      </ol>
      <ul className="facts">
        <li>No accounts, no API keys, no server. Screenshots stay in this browser.</li>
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

function safeLocalStorage(): Storage | null {
  try {
    return window.localStorage
  } catch {
    return null
  }
}
