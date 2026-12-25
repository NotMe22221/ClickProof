import type { ApiError, FounderStudy, PublishReply, PublishRequest, StudyStatus, TesterAnswer, TesterStart } from './api-types'
import type { Study } from './types'
import { VARIANT_IDS } from './types'

/** The ClickProof server marks the page it serves. A plain static site has no mark, so nothing is ever requested. */
export function hasServer(): boolean {
  return document.querySelector('meta[name="clickproof-server"]') !== null
}

export type Page = { name: 'app' } | { name: 'tester'; id: string } | { name: 'results'; id: string; token: string }

const SHARED = /\/([tr])\/([\w-]+)$/

/** /t/<id> is a tester link. /r/<id>#<token> is a founder link; browsers never send the part after "#". */
export function readPage(location: { pathname: string; hash: string }): Page {
  const match = SHARED.exec(location.pathname)
  if (!match) return { name: 'app' }
  return match[1] === 't' ? { name: 'tester', id: match[2] } : { name: 'results', id: match[2], token: location.hash.slice(1) }
}

/** The app's own address, also when it lives in a sub-folder. Always ends in "/". */
export function appRoot(): string {
  return new URL(window.location.pathname.replace(SHARED, '/').replace(/[^/]*$/, ''), window.location.origin).href
}

export const testerLink = (id: string) => `${appRoot()}t/${id}`
export const founderLink = (id: string, token: string) => `${appRoot()}r/${id}#${token}`

export class ServerError extends Error {
  /** The server's short code, or "offline" when it could not be reached. */
  readonly code: string
  constructor(code: string, message: string) {
    super(message)
    this.code = code
  }
}

async function request<T>(method: string, path: string, body?: unknown, headers: Record<string, string> = {}): Promise<T> {
  let res: Response
  try {
    res = await fetch(`${appRoot()}api/${path}`, {
      method,
      headers: { ...(body !== undefined && { 'Content-Type': 'application/json' }), ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    throw new ServerError('offline', "Couldn't reach the server. Check your connection and try again.")
  }
  const data: unknown = await res.json().catch(() => null)
  if (!res.ok || data === null) {
    const e = data as Partial<ApiError> | null
    throw new ServerError(e?.error ?? 'server', e?.message ?? 'The server gave an answer we did not understand. Please try again.')
  }
  return data as T
}

const bearer = (token: string) => ({ Authorization: `Bearer ${token}` })

/** Only versions with a screenshot are sent. File names stay in this browser. */
export function toPublishRequest(study: Study): PublishRequest {
  const variants: PublishRequest['variants'] = {}
  for (const id of VARIANT_IDS) {
    const v = study.variants[id]
    if (!v.image) continue
    variants[id] = { task: v.task, target: v.target, image: v.image.dataUrl.slice(v.image.dataUrl.indexOf(',') + 1) }
  }
  return { type: study.type, question: study.question, followUpQuestion: study.followUpQuestion, variants }
}

export function publishStudy(study: Study, publishCode: string): Promise<PublishReply> {
  return request('POST', 'studies', toPublishRequest(study), publishCode ? { 'X-Publish-Code': encodeURIComponent(publishCode) } : {})
}

export async function getResults(id: string, token: string): Promise<FounderStudy> {
  const data = await request<FounderStudy>('GET', `studies/${id}`, undefined, bearer(token))
  for (const v of VARIANT_IDS) {
    const image = data.study.variants[v].image
    if (image) image.dataUrl = appRoot() + image.dataUrl
  }
  return data
}

export const setStudyStatus = (id: string, token: string, status: StudyStatus) =>
  request('PATCH', `studies/${id}`, { status }, bearer(token))
export const deletePublished = (id: string, token: string) => request('DELETE', `studies/${id}`, undefined, bearer(token))
export const deleteAnswer = (id: string, token: string, responseId: string) =>
  request('DELETE', `studies/${id}/responses/${responseId}`, undefined, bearer(token))

export async function startTest(id: string, session: string | null): Promise<TesterStart> {
  const start = await request<TesterStart>('POST', `tester/${id}/start`, session ? { session } : {})
  return { ...start, images: start.images.map((i) => ({ ...i, url: appRoot() + i.url })) }
}
export const sendAnswer = (id: string, answer: TesterAnswer) => request('POST', `tester/${id}/answer`, answer)
export const sendFollowUp = (id: string, session: string, answer: string) => request('POST', `tester/${id}/follow-up`, { session, answer })
