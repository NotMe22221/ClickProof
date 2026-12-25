import { createHash, timingSafeEqual } from 'node:crypto'
import fs from 'node:fs'
import http from 'node:http'
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Config } from './config.ts'
import { RateLimiter, clientAddress } from './rateLimit.ts'
import type { Limit } from './rateLimit.ts'
import type { Site } from './static.ts'
import type { Store } from './store.ts'
import { HttpError, asObject, checkAnswer, checkFollowUp, checkStudy } from './validate.ts'

const MINUTE = 60 * 1000

// Generous on purpose: a whole class or office can share one internet address.
export const LIMITS = {
  publish: { max: 30, windowMs: 60 * MINUTE },
  founder: { max: 600, windowMs: 10 * MINUTE },
  tester: { max: 600, windowMs: 10 * MINUTE },
  image: { max: 1200, windowMs: 10 * MINUTE },
} satisfies Record<string, Limit>

const SMALL_BODY = 16 * 1024

const SECURITY_HEADERS = {
  'Content-Security-Policy':
    "default-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'X-Robots-Tag': 'noindex',
}

export interface AppOptions {
  config: Pick<Config, 'maxImageBytes' | 'publishCode' | 'trustProxy'>
  store: Store
  /** The built website. Null while developing with Vite, or in tests. */
  site: Site | null
  limiter?: RateLimiter
  /** Must never be given a URL, header or body: those can hold secrets or answers. */
  logError?: (message: string, error: unknown) => void
}

interface Context {
  req: IncomingMessage
  res: ServerResponse
  /** The parts of the path captured by the route. */
  ids: string[]
}

export function createApp({ config, store, site, limiter = new RateLimiter(), logError = console.error }: AppOptions): http.Server {
  const limit = (req: IncomingMessage, bucket: keyof typeof LIMITS) => {
    const forwarded = req.headers['x-forwarded-for']
    const address = clientAddress(req.socket.remoteAddress, Array.isArray(forwarded) ? forwarded.join(',') : forwarded, config.trustProxy)
    const wait = limiter.check(bucket, address, LIMITS[bucket])
    if (wait > 0) throw new RateLimited(wait)
  }

  /** The founder's token arrives in a header, never in the URL, so it can't end up in a log. */
  const founder = ({ req, ids }: Context): string => {
    limit(req, 'founder')
    const token = /^Bearer ([\w-]{20,100})$/.exec(req.headers.authorization ?? '')?.[1]
    if (!token) throw new HttpError(401, 'no_token', 'Open this page with your full founder link.')
    store.authorize(ids[0], token)
    return ids[0]
  }

  const routes: [method: string, path: RegExp, run: (c: Context) => Promise<void> | void][] = [
    ['GET', /^\/api\/health$/, ({ res }) => json(res, 200, { ok: true })],

    // ---------- founder ----------
    ['POST', /^\/api\/studies$/, async ({ req, res }) => {
      limit(req, 'publish')
      if (config.publishCode && !sameSecret(String(req.headers['x-publish-code'] ?? ''), encodeURIComponent(config.publishCode))) {
        throw new HttpError(401, 'publish_code', 'This server needs a publish code. Ask the person who runs it.')
      }
      // Two pictures as base64 (a third bigger than the files), plus room for the text.
      const body = await readJson(req, Math.ceil((config.maxImageBytes * 2 * 4) / 3) + 64 * 1024)
      json(res, 201, store.create(checkStudy(body, config.maxImageBytes)))
    }],
    ['GET', /^\/api\/studies\/([\w-]{1,64})$/, (c) => json(c.res, 200, store.founderView(founder(c)))],
    ['PATCH', /^\/api\/studies\/([\w-]{1,64})$/, async (c) => {
      const id = founder(c)
      const { status } = asObject(await readJson(c.req, SMALL_BODY))
      if (status !== 'open' && status !== 'closed') throw new HttpError(400, 'invalid', 'A study can be open or closed.')
      store.setStatus(id, status)
      json(c.res, 200, { ok: true })
    }],
    ['DELETE', /^\/api\/studies\/([\w-]{1,64})$/, (c) => {
      store.deleteStudy(founder(c))
      json(c.res, 200, { ok: true })
    }],
    ['DELETE', /^\/api\/studies\/([\w-]{1,64})\/responses\/([\w-]{1,64})$/, (c) => {
      store.deleteResponse(founder(c), c.ids[1])
      json(c.res, 200, { ok: true })
    }],

    // ---------- testers ----------
    ['POST', /^\/api\/tester\/([\w-]{1,64})\/start$/, async ({ req, res, ids }) => {
      limit(req, 'tester')
      const { session } = asObject(await readJson(req, SMALL_BODY))
      json(res, 200, store.start(ids[0], typeof session === 'string' ? session : undefined))
    }],
    ['POST', /^\/api\/tester\/([\w-]{1,64})\/answer$/, async ({ req, res, ids }) => {
      limit(req, 'tester')
      const body = asObject(await readJson(req, SMALL_BODY))
      store.answer(ids[0], String(body.session ?? ''), (type) => checkAnswer(body, type))
      json(res, 200, { ok: true })
    }],
    ['POST', /^\/api\/tester\/([\w-]{1,64})\/follow-up$/, async ({ req, res, ids }) => {
      limit(req, 'tester')
      const body = asObject(await readJson(req, SMALL_BODY))
      store.followUp(ids[0], String(body.session ?? ''), checkFollowUp(body))
      json(res, 200, { ok: true })
    }],

    ['GET', /^\/api\/images\/([\w-]{1,64})$/, async ({ req, res, ids }) => {
      limit(req, 'image')
      const image = store.image(ids[0])
      if (!image) throw new HttpError(404, 'not_found', 'No such image.')
      const bytes = await fs.promises.readFile(image.file)
      res.writeHead(200, {
        ...SECURITY_HEADERS,
        'Content-Security-Policy': "default-src 'none'; sandbox",
        'Content-Type': image.mime,
        'Content-Length': bytes.length,
        'Cache-Control': 'private, max-age=300',
      })
      res.end(bytes)
    }],
  ]

  const handle = async (req: IncomingMessage, res: ServerResponse) => {
    const pathname = (req.url ?? '/').split('?')[0]
    const method = req.method === 'HEAD' ? 'GET' : req.method
    if (pathname.startsWith('/api/')) {
      let known = false
      for (const [routeMethod, pattern, run] of routes) {
        const match = pattern.exec(pathname)
        if (!match) continue
        known = true
        if (routeMethod === method) return run({ req, res, ids: match.slice(1) })
      }
      throw known ? new HttpError(405, 'method', 'That is not allowed here.') : new HttpError(404, 'not_found', 'Not found.')
    }
    const file = method === 'GET' ? site?.find(pathname) : null
    if (!file) throw new HttpError(404, 'not_found', 'Not found.')
    const zipped = file.gzip && /\bgzip\b/.test(String(req.headers['accept-encoding'] ?? ''))
    const body = zipped ? file.gzip! : file.body
    res.writeHead(200, {
      ...SECURITY_HEADERS,
      'Content-Type': file.type,
      'Content-Length': body.length,
      'Cache-Control': file.cache,
      Vary: 'Accept-Encoding',
      ...(zipped && { 'Content-Encoding': 'gzip' }),
    })
    res.end(body)
  }

  return http.createServer((req, res) => {
    handle(req, res).catch((e: unknown) => {
      if (res.headersSent) return void res.destroy()
      // Whatever is left of a refused upload won't be read, so don't reuse this connection.
      if (!req.complete) res.setHeader('Connection', 'close')
      if (e instanceof RateLimited) res.setHeader('Retry-After', e.wait)
      if (e instanceof HttpError) return json(res, e.status, { error: e.code, message: e.message })
      logError('Request failed:', e)
      json(res, 500, { error: 'server', message: 'Something went wrong on the server. Please try again.' })
    })
  })
}

class RateLimited extends HttpError {
  readonly wait: number
  constructor(wait: number) {
    super(429, 'slow_down', 'Too many requests from your network. Please wait a few minutes and try again.')
    this.wait = wait
  }
}

function json(res: ServerResponse, status: number, value: unknown): void {
  const body = Buffer.from(JSON.stringify(value))
  res.writeHead(status, {
    ...SECURITY_HEADERS,
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': body.length,
    'Cache-Control': 'no-store',
  })
  res.end(body)
}

function sameSecret(a: string, b: string): boolean {
  const digest = (s: string) => createHash('sha256').update(s).digest()
  return timingSafeEqual(digest(a), digest(b))
}

async function readJson(req: IncomingMessage, maxBytes: number): Promise<unknown> {
  // Browsers can't send this type from another website without permission, which we never give.
  if (!/^application\/json\b/i.test(req.headers['content-type'] ?? '')) {
    throw new HttpError(415, 'not_json', 'Send JSON.')
  }
  const tooBig = () => new HttpError(413, 'too_big', 'That is too much data. Try a smaller screenshot.')
  if (Number(req.headers['content-length'] ?? 0) > maxBytes) throw tooBig()
  const chunks: Buffer[] = []
  let size = 0
  try {
    for await (const chunk of req.iterator({ destroyOnReturn: false }) as AsyncIterable<Buffer>) {
      size += chunk.length
      if (size > maxBytes) throw tooBig()
      chunks.push(chunk)
    }
  } catch (e) {
    if (e instanceof HttpError) throw e
    throw new HttpError(400, 'cut_off', 'The upload was cut off. Please try again.')
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch {
    throw new HttpError(400, 'invalid', 'That is not valid JSON.')
  }
}
