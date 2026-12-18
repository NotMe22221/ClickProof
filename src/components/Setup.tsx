import { useState } from 'react'
import { isUsableRect } from '../lib/geometry'
import { readScreenshot } from '../lib/image'
import { isVariantReady } from '../lib/ready'
import { emptyVariant } from '../lib/storage'
import type { Screenshot, Study, TestVariant, VariantId } from '../lib/types'
import { VARIANT_IDS } from '../lib/types'
import { TargetDrawer } from './TargetDrawer'

interface Props {
  study: Study
  onChange: (update: (s: Study) => Study) => void
  onRun: (variant: VariantId) => void
  onResults: () => void
}

export function Setup({ study, onChange, onRun, onResults }: Props) {
  const counts = { A: 0, B: 0 }
  for (const r of study.responses) counts[r.variant]++

  const updateVariant = (id: VariantId, patch: Partial<TestVariant>) =>
    onChange((s) => ({ ...s, variants: { ...s.variants, [id]: { ...s.variants[id], ...patch } } }))

  // A new screenshot invalidates the old target and the old clicks for that test.
  const replaceImage = (id: VariantId, image: Screenshot) =>
    onChange((s) => ({
      ...s,
      variants: { ...s.variants, [id]: { ...s.variants[id], image, target: null } },
      responses: s.responses.filter((r) => r.variant !== id),
    }))

  const clearVariant = (id: VariantId) =>
    onChange((s) => ({
      ...s,
      variants: { ...s.variants, [id]: emptyVariant(id) },
      responses: s.responses.filter((r) => r.variant !== id),
    }))

  return (
    <section className="setup">
      <h2>Set up your test</h2>
      <p className="lede">
        Load a screenshot of your own site, write one task, and drag a box over the right place to click.
        Testers never see the box. Test B is optional: use it for a second version of the page.
      </p>
      <div className="variants">
        {VARIANT_IDS.map((id) => (
          <VariantEditor
            key={id}
            variant={study.variants[id]}
            responseCount={counts[id]}
            onPatch={(patch) => updateVariant(id, patch)}
            onReplaceImage={(image) => replaceImage(id, image)}
            onClear={() => clearVariant(id)}
            onRun={() => onRun(id)}
          />
        ))}
      </div>
      <div className="actions">
        <button type="button" onClick={onResults}>
          See results
        </button>
      </div>
    </section>
  )
}

interface EditorProps {
  variant: TestVariant
  responseCount: number
  onPatch: (patch: Partial<TestVariant>) => void
  onReplaceImage: (image: Screenshot) => void
  onClear: () => void
  onRun: () => void
}

function VariantEditor({ variant, responseCount, onPatch, onReplaceImage, onClear, onRun }: EditorProps) {
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const ready = isVariantReady(variant)
  const inputId = `file-${variant.id}`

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
        <h3 id={`h-${variant.id}`}>Test {variant.id}</h3>
        <span className="muted">{responseCount} response(s) saved</span>
      </header>

      <label className="field">
        Task for testers
        <input
          type="text"
          value={variant.task}
          maxLength={300}
          placeholder='e.g. "Start your first free project"'
          onChange={(e) => onPatch({ task: e.target.value })}
        />
      </label>

      <div className="field">
        <label htmlFor={inputId}>Screenshot (PNG, JPEG or WebP; stays on this device)</label>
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

      {variant.image ? (
        <>
          <p className="hint">
            Drag on the screenshot to draw the target. {responseCount > 0 && 'Moving the target re-scores saved clicks.'}
          </p>
          <TargetDrawer image={variant.image} target={variant.target} onChange={(target) => onPatch({ target })} />
        </>
      ) : (
        <p className="empty">No screenshot loaded yet.</p>
      )}

      <div className="actions">
        <button type="button" className="primary" disabled={!ready} onClick={onRun}>
          Start testers on Test {variant.id}
        </button>
        <button
          type="button"
          className="danger"
          onClick={onDelete}
          disabled={!variant.image && !variant.task && !variant.target && responseCount === 0}
        >
          Delete Test {variant.id}
        </button>
      </div>
      {!ready && (
        <p className="muted small">
          To start: {[!variant.task.trim() && 'write a task', !variant.image && 'load a screenshot', !isUsableRect(variant.target) && 'draw a target']
            .filter(Boolean)
            .join(', ')}
          .
        </p>
      )}
    </article>
  )
}
