import type { PublishedStudy } from '../lib/published'
import { founderLink } from '../lib/server'

interface Props {
  published: PublishedStudy[]
  onForget: (id: string) => void
}

export function PublishedList({ published, onForget }: Props) {
  if (published.length === 0) return null
  const forget = (p: PublishedStudy) => {
    const ok = window.confirm(
      'Remove this study from the list? The study stays online, and without its founder link you can no longer see or delete it. To delete the study itself, open its results.',
    )
    if (ok) onForget(p.id)
  }
  return (
    <section className="card published-list" aria-labelledby="published-title">
      <h2 id="published-title">My shared studies</h2>
      <ul>
        {published.map((p) => (
          <li key={p.id}>
            <span>
              <a href={founderLink(p.id, p.token)}>{p.title || 'Untitled study'}</a>
              <span className="muted small"> · {new Date(p.createdAt).toLocaleDateString()}</span>
            </span>
            <button type="button" className="link quiet" onClick={() => forget(p)} aria-label={`Remove from list: ${p.title}`}>
              Remove from list
            </button>
          </li>
        ))}
      </ul>
      <p className="muted small">Remembered in this browser only. Anyone using this browser can open these results.</p>
    </section>
  )
}
