import { useState } from 'react'
import { missingFromStudy } from '../lib/ready'
import { ServerError, founderLink, publishStudy, testerLink } from '../lib/server'
import type { PublishedStudy } from '../lib/published'
import type { Study } from '../lib/types'
import { CopyLink } from './CopyLink'

interface Props {
  study: Study
  onPublished: (p: PublishedStudy) => void
}

/** Founder-only: put the study on the server and get the two links. Shown only when there is a server. */
export function SharePanel({ study, onPublished }: Props) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [needsCode, setNeedsCode] = useState(false)
  const [code, setCode] = useState('')
  const [published, setPublished] = useState<PublishedStudy | null>(null)
  const missing = missingFromStudy(study)

  const publish = async () => {
    setBusy(true)
    setError(null)
    try {
      const { id, founderToken } = await publishStudy(study, code)
      const p = { id, token: founderToken, title: studyTitle(study), createdAt: new Date().toISOString() }
      setPublished(p)
      onPublished(p)
    } catch (e) {
      if (e instanceof ServerError && e.code === 'publish_code') setNeedsCode(true)
      setError(e instanceof Error ? e.message : 'Could not publish. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="card share" aria-labelledby="share-title">
      <h3 id="share-title">Share with a link</h3>
      <p>
        Testers open the link on their own phone or computer. No account needed. Publishing uploads your screenshots and
        questions to this server. You can delete them at any time.
      </p>
      {study.type !== 'preference' && study.variants.A.image && study.variants.B.image && (
        <p className="muted small">Each tester sees either Test A or Test B, split evenly.</p>
      )}

      {published && (
        <div className="published" data-testid="published">
          <p>
            <strong>Your study is live.</strong> Changes you make above don't affect it: publish again for a new link.
          </p>
          <CopyLink label="Tester link" url={testerLink(published.id)} hint="Send this one to people." />
          <CopyLink
            label="Founder link"
            url={founderLink(published.id, published.token)}
            hint="Keep this one secret. It opens your results, and it can't be recovered if you lose it."
          />
          <a className="button primary" href={founderLink(published.id, published.token)}>
            Open my results
          </a>
        </div>
      )}

      {needsCode && (
        <label className="field">
          Publish code
          <input type="password" autoComplete="off" value={code} onChange={(e) => setCode(e.target.value)} />
        </label>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <div className="actions">
        <button
          type="button"
          className={published ? '' : 'primary'}
          disabled={busy || missing.length > 0 || (needsCode && !code)}
          onClick={() => void publish()}
        >
          {busy ? 'Publishing…' : published ? 'Publish again as a new study' : 'Publish and get my links'}
        </button>
      </div>
      {missing.length > 0 && <p className="muted small">To publish: {missing.join(', ')}.</p>}
    </section>
  )
}

function studyTitle(study: Study): string {
  if (study.type !== 'first-click') return study.question.trim()
  return (study.variants.A.image ? study.variants.A : study.variants.B).task.trim()
}
