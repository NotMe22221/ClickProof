/** Studies this browser published, so a founder can find their results again. Founder links are secret. */
export interface PublishedStudy {
  id: string
  token: string
  title: string
  createdAt: string
}

export const PUBLISHED_KEY = 'clickproof.published.v1'

export function loadPublished(storage: Storage | null): PublishedStudy[] {
  try {
    const list: unknown = JSON.parse(storage?.getItem(PUBLISHED_KEY) ?? '[]')
    if (!Array.isArray(list)) return []
    return list.filter(
      (p): p is PublishedStudy => !!p && ['id', 'token', 'title', 'createdAt'].every((k) => typeof p[k] === 'string'),
    )
  } catch {
    return []
  }
}

function save(list: PublishedStudy[], storage: Storage | null): void {
  try {
    if (list.length === 0) storage?.removeItem(PUBLISHED_KEY)
    else storage?.setItem(PUBLISHED_KEY, JSON.stringify(list))
  } catch {
    // Storage is full or blocked. The founder still sees the link on screen and is told to save it.
  }
}

export function rememberPublished(p: PublishedStudy, storage: Storage | null): PublishedStudy[] {
  const list = [p, ...loadPublished(storage).filter((o) => o.id !== p.id)]
  save(list, storage)
  return loadPublished(storage)
}

export function forgetPublished(id: string, storage: Storage | null): PublishedStudy[] {
  save(loadPublished(storage).filter((p) => p.id !== id), storage)
  return loadPublished(storage)
}
