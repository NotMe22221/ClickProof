import { useState } from 'react'
import { readScreenshot } from '../lib/image'
import { MAX_TASK_LENGTH } from '../lib/limits'
import type { PublishedStudy } from '../lib/published'
import { missingFrom } from '../lib/ready'
import { emptyVariant } from '../lib/storage'
import type { Screenshot, Study, StudyType, TestVariant, VariantId } from '../lib/types'
import { STUDY_TYPES, VARIANT_IDS } from '../lib/types'
import { SharePanel } from './SharePanel'
import { TargetDrawer } from './TargetDrawer'

interface Props {
  study: Study
  onChange: (update: (s: Study) => Study) => void
  onRun: (variant: VariantId) => void
  onResults: () => void
  /** Present only when a ClickProof server is there. */
  onPublished?: (p: PublishedStudy) => void
}

const TYPES: Record<StudyType, { name: string; about: string; intro: string; question: string }> = {
  'first-click': {
    name: 'First click',
    about: 'Where do people click first to do a task?',
    intro:
      'Load a screenshot of your own site, write one task, and drag a box over the right place to click. Testers never see the box. Test B is optional: use it for a second version of the page.',
    question: '',
  },
  'five-second': {
    name: 'Five seconds',
    about: 'What do people remember after a quick look?',
    intro:
      'Load a screenshot of your own site and write one question. Testers see the page for five seconds, then answer from memory. Test B is optional: use it for a second version of the page.',
    question: 'What do you think this page is for?',
  },
  preference: {
    name: 'Preference',
    about: 'Which of two versions do people prefer?',
    intro: 'Load two versions of a page. Testers see both, in a random order, and pick one.',
    question: 'Which version do you prefer?',
  },
}

export function Setup({ study, onChange, onRun, onResults, onPublished }: Props) {
  const counts = { A: 0, B: 0 }
  for (const r of study.responses) counts[r.variant]++

  const updateVariant = (id: VariantId, patch: Partial<TestVariant>) =>
    onChange((s) => ({ ...s, variants: { ...s.variants, [id]: { ...s.variants[id], ...patch } } }))

  // In a preference test every answer is about both screenshots, so changing one invalidates them all.
  const responsesFor = (id: VariantId) => (study.type === 'preference' ? study.responses.length : counts[id])
  const without = (s: Study, id: VariantId) =>
    s.type === 'preference' ? [] : s.responses.filter((r) => r.variant !== id)

  // A new screenshot invalidates the old target and the old answers for that test.
  const replaceImage = (id: VariantId, image: Screenshot) =>
    onChange((s) => ({
      ...s,
      variants: { ...s.variants, [id]: { ...s.variants[id], image, target: null } },
      responses: without(s, id),
    }))

  const clearVariant = (id: VariantId) =>
    onChange((s) => ({
      ...s,
      variants: { ...s.variants, [id]: emptyVariant(id) },
      responses: without(s, id),
    }))

  const changeType = (type: StudyType) => {
    if (type === study.type) return
    const n = study.responses.length
    if (n > 0 && !window.confirm(`This test already has ${n} response(s). Changing the kind of test deletes them. Continue?`)) return
    onChange((s) => ({
      ...s,
      type,
      responses: [],
      // Suggest a question, but never replace one the founder wrote.
      question: !s.question.trim() || s.question === TYPES[s.type].question ? TYPES[type].question : s.question,
    }))
  }

  const preferenceMissing = VARIANT_IDS.some((id) => !study.variants[id].image)

  return (
    <section className="setup">
      <h2>Set up your test</h2>
      <fieldset className="types">
        <legend>Kind of test</legend>
        {STUDY_TYPES.map((type) => (
          <label key={type} className={`type card ${study.type === type ? 'is-chosen' : ''}`}>
            <input type="radio" name="study-type" checked={study.type === type} onChange={() => changeType(type)} />
            <span>
              <strong>{TYPES[type].name}</strong>
              <span className="muted small">{TYPES[type].about}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <p className="lede">{TYPES[study.type].intro}</p>

      <div className="card questions">
        {study.type !== 'first-click' && (
          <label className="field">
            Question for testers
            <input
              type="text"
              value={study.question}
              maxLength={MAX_TASK_LENGTH}
              onChange={(e) => onChange((s) => ({ ...s, question: e.target.value }))}
            />
          </label>
        )}
        <label className="field">
          Follow-up question (optional)
          <input
            type="text"
            value={study.followUpQuestion}
            maxLength={MAX_TASK_LENGTH}
            placeholder={study.type === 'first-click' ? 'e.g. "Why did you click there?"' : 'e.g. "Why?"'}
            onChange={(e) => onChange((s) => ({ ...s, followUpQuestion: e.target.value }))}
          />
        </label>
      </div>

      <div className="variants">
        {VARIANT_IDS.map((id) => (
          <VariantEditor
            key={id}
            type={study.type}
            questionMissing={study.type !== 'first-click' && !study.question.trim()}
            variant={study.variants[id]}
            responseCount={responsesFor(id)}
            onPatch={(patch) => updateVariant(id, patch)}
            onReplaceImage={(image) => replaceImage(id, image)}
            onClear={() => clearVariant(id)}
            onRun={() => onRun(id)}
          />
        ))}
      </div>

      {study.type === 'preference' && (
        <section className="card" aria-labelledby="run-here">
          <h3 id="run-here">Use this device</h3>
          <p>Hand this device from person to person. Answers stay in this browser.</p>
          <div className="actions">
            <button
              type="button"
              className={onPublished ? '' : 'primary'}
              disabled={preferenceMissing || !study.question.trim()}
              onClick={() => onRun('A')}
            >
              Start testers on this device
            </button>
          </div>
          {preferenceMissing && <p className="muted small">To start: load a screenshot for both versions.</p>}
        </section>
      )}

      {onPublished && <SharePanel study={study} onPublished={onPublished} />}

      <div className="actions">
        <button type="button" onClick={onResults}>
          {onPublished ? 'See results from this device' : 'See results'}
        </button>
      </div>
    </section>
  )
}

interface EditorProps {
  type: StudyType
  questionMissing: boolean
  variant: TestVariant
  responseCount: number
  onPatch: (patch: Partial<TestVariant>) => void
  onReplaceImage: (image: Screenshot) => void
  onClear: () => void
  onRun: () => void
}

function VariantEditor({ type, questionMissing, variant, responseCount, onPatch, onReplaceImage, onClear, onRun }: EditorProps) {
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const missing = [...(questionMissing ? ['write a question'] : []), ...missingFrom(variant, type)]
  const ready = missing.length === 0
  const inputId = `file-${variant.id}`
  // The same words the results page uses.
  const label = `${type === 'preference' ? 'Version' : 'Test'} ${variant.id}`

  const onFile = async (file: File | undefined) => {
    if (!file) return
    if (
      responseCount > 0 &&
      !window.confirm(
        `Test ${variant.id} already has ${responseCount} response(s) on the old screenshot. Replacing it deletes them. Continue?`,
      )
    ) {
      return
    }
    setBusy(true)
    setError(null)
    try {
      onReplaceImage(await readScreenshot(file))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load that screenshot.')
    } finally {
      setBusy(false)
    }
  }

  const onDelete = () => {
    const what = responseCount > 0 ? `the screenshot, task, target and ${responseCount} response(s)` : 'the screenshot, task and target'
    if (window.confirm(`Delete ${what} for Test ${variant.id} from this browser? This cannot be undone.`)) onClear()
  }

  return (
    <article className="variant card" aria-labelledby={`h-${variant.id}`}>
      <header className="variant-head">
        <h3 id={`h-${variant.id}`}>
          {label}
          {variant.id === 'B' && type !== 'preference' && <span className="muted optional"> (optional)</span>}
        </h3>
        <span className="muted">{type !== 'preference' && `${responseCount} response(s) saved`}</span>
      </header>

      {type === 'first-click' && (
        <label className="field">
          Task for testers
          <input
            type="text"
            value={variant.task}
            maxLength={MAX_TASK_LENGTH}
            placeholder='e.g. "Start your first free project"'
            onChange={(e) => onPatch({ task: e.target.value })}
          />
        </label>
      )}

      <div className="field">
        <label htmlFor={inputId}>Screenshot (PNG, JPEG or WebP; stays on this device unless you publish)</label>
        <input
          id={inputId}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          disabled={busy}
          onChange={(e) => {
            void onFile(e.target.files?.[0])
            e.target.value = ''
          }}
        />
        {busy && <p className="muted">Reading screenshot…</p>}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
      </div>

      {!variant.image && <p className="empty">No screenshot loaded yet.</p>}
      {variant.image && type === 'first-click' && (
        <>
          <p className="hint">
            Drag on the screenshot to draw the target. {responseCount > 0 && 'Moving the target re-scores saved clicks.'}
          </p>
          <TargetDrawer image={variant.image} target={variant.target} onChange={(target) => onPatch({ target })} />
        </>
      )}
      {variant.image && type !== 'first-click' && (
        <div className="preview">
          <img src={variant.image.dataUrl} alt={`Your screenshot for Test ${variant.id}`} />
        </div>
      )}

      <div className="actions">
        {type !== 'preference' && (
          <button type="button" className="primary" disabled={!ready} onClick={onRun}>
            Start testers on Test {variant.id}
          </button>
        )}
        <button
          type="button"
          className="danger"
          onClick={onDelete}
          disabled={!variant.image && !variant.task && !variant.target && responseCount === 0}
        >
          Delete {label}
        </button>
      </div>
      {!ready && type !== 'preference' && <p className="muted small">To start: {missing.join(', ')}.</p>}
    </article>
  )
}
