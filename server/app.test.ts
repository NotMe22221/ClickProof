import fs from 'node:fs'
import type http from 'node:http'
import type { AddressInfo } from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { FounderStudy, PublishReply, TesterStart } from '../src/lib/api-types.ts'
import { LIMITS, createApp } from './app.ts'
import { Site } from './static.ts'
import { Store } from './store.ts'
import { png } from './test/pictures.ts'

// Every test runs the real server on a free port, with a real database in a temporary folder.

let dir: string
let store: Store
let server: http.Server
let base: string
const logError = vi.fn()

async function boot(options: { publishCode?: string; maxStorageBytes?: number; maxResponsesPerStudy?: number; site?: Site } = {}) {
  store = new Store(path.join(dir, 'data'), {
    maxStorageBytes: options.maxStorageBytes ?? 50_000_000,
    maxResponsesPerStudy: options.maxResponsesPerStudy ?? 100,
  })
  server = createApp({
    config: { maxImageBytes: 100_000, publishCode: options.publishCode ?? '', trustProxy: 1 },
    store,
    site: options.site ?? null,
    logError,
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
}

async function shutDown() {
  server.closeAllConnections()
  await new Promise((resolve) => server.close(resolve))
  store.close()
}

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'clickproof-test-'))
  logError.mockReset()
})
afterEach(async () => {
  await shutDown()
  fs.rmSync(dir, { recursive: true, force: true })
})

async function call<T = Record<string, unknown>>(method: string, url: string, body?: unknown, headers: Record<string, string> = {}) {
  const res = await fetch(base + url, {
    method,
    headers: { ...(body !== undefined && { 'content-type': 'application/json' }), ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const text = await res.text()
  return { status: res.status, headers: res.headers, text, data: (text.startsWith('{') ? JSON.parse(text) : null) as T }
}

const picture = (shade = 200) => png(40, 20, [shade, shade, shade]).toString('base64')
const TARGET = { x: 0.2, y: 0.2, w: 0.1, h: 0.1 }

const firstClick = (extra: object = {}) => ({
  type: 'first-click',
  question: '',
  followUpQuestion: '',
  variants: { A: { task: 'Find pricing', image: picture(), target: TARGET } },
  ...extra,
})

async function publish(study: object = firstClick()) {
  const r = await call<PublishReply>('POST', '/api/studies', study)
  expect(r.status, r.text).toBe(201)
  const { id, founderToken } = r.data
  const auth = { authorization: `Bearer ${founderToken}` }
  return {
    id,
    founderToken,
    auth,
    results: async () => (await call<FounderStudy>('GET', `/api/studies/${id}`, undefined, auth)).data,
    start: (session?: string) => call<TesterStart>('POST', `/api/tester/${id}/start`, { session }),
    answer: (body: object) => call('POST', `/api/tester/${id}/answer`, { timeMs: 1000, ...body }),
    followUp: (body: object) => call('POST', `/api/tester/${id}/follow-up`, body),
  }
}

const allBytesOnDisk = () =>
  fs.readdirSync(path.join(dir, 'data'), { recursive: true, withFileTypes: true })
    .filter((f) => f.isFile())
    .map((f) => fs.readFileSync(path.join(f.parentPath, f.name)).toString('latin1'))
    .join('\n')

describe('first-click studies', () => {
  beforeEach(() => boot())

  it('collects clicks from two testers and scores them on the server', async () => {
    const s = await publish()
    const one = (await s.start()).data
    const two = (await s.start()).data
    expect(one.session).not.toBe(two.session)
    // The edge of the target counts as a hit, the same as in one-laptop mode.
    expect((await s.answer({ session: one.session, kind: 'click', point: { x: 0.3, y: 0.3 }, timeMs: 2500.4 })).data).toEqual({ ok: true })
    expect((await s.answer({ session: two.session, kind: 'click', point: { x: 0.9, y: 0.9 } })).data).toEqual({ ok: true })
    const { study, status } = await s.results()
    expect(status).toBe('open')
    expect(study.variants.A.target).toEqual(TARGET)
    expect(study.responses.map((r) => [r.kind, r.point, r.result, r.timeMs])).toEqual([
      ['click', { x: 0.3, y: 0.3 }, 'hit', 2500],
      ['click', { x: 0.9, y: 0.9 }, 'miss', 1000],
    ])
  })

  it('tells testers nothing about the target, the score, other answers or the founder', async () => {
    const s = await publish(firstClick({
      variants: {
        A: { task: 'Find pricing', image: picture(), target: { x: 0.123, y: 0.234, w: 0.345, h: 0.456 } },
        B: { task: 'Find pricing', image: picture(100), target: { x: 0.123, y: 0.234, w: 0.345, h: 0.456 } },
      },
    }))
    const start = await s.start()
    expect(Object.keys(start.data).sort()).toEqual(['followUpQuestion', 'images', 'prompt', 'session', 'type'])
    expect(start.data.images).toHaveLength(1)
    expect(Object.keys(start.data.images[0]).sort()).toEqual(['height', 'url', 'width'])
    const hit = await s.answer({ session: start.data.session, kind: 'click', point: { x: 0.2, y: 0.3 } })
    const other = await s.start()
    const miss = await s.answer({ session: other.data.session, kind: 'click', point: { x: 0.9, y: 0.9 } })
    expect(hit.text).toBe(miss.text)
    for (const reply of [start, hit, miss, other]) {
      expect(reply.text).not.toMatch(/0\.123|0\.234|0\.345|0\.456|target|hit|miss|token|label|variant/i)
      expect(reply.text).not.toContain(s.founderToken)
    }
  })

  it('takes one answer per session, and a reload keeps the same version', async () => {
    const s = await publish(firstClick({
      variants: {
        A: { task: 'Task for A', image: picture(), target: TARGET },
        B: { task: 'Task for B', image: picture(100), target: TARGET },
      },
    }))
    const first = (await s.start()).data
    for (let i = 0; i < 5; i++) expect((await s.start(first.session)).data).toEqual(first)
    const click = { session: first.session, kind: 'click', point: { x: 0.5, y: 0.5 } }
    expect((await s.answer(click)).status).toBe(200)
    expect((await s.answer(click)).status).toBe(409)
    expect((await s.start(first.session)).status).toBe(409)
    expect((await s.results()).study.responses).toHaveLength(1)
  })

  it('splits testers evenly between A and B', async () => {
    const s = await publish(firstClick({
      variants: {
        A: { task: 'Task for A', image: picture(), target: TARGET },
        B: { task: 'Task for B', image: picture(100), target: TARGET },
      },
    }))
    const prompts: string[] = []
    for (let i = 0; i < 10; i++) prompts.push((await s.start()).data.prompt)
    expect(prompts.filter((p) => p === 'Task for A')).toHaveLength(5)
  })

  it('refuses answers that make no sense', async () => {
    const s = await publish()
    const { session } = (await s.start()).data
    const wrong = [
      { kind: 'click' },
      { kind: 'click', point: { x: 1.5, y: 0 } },
      { kind: 'click', point: { x: '0.5', y: 0 } },
      { kind: 'click', point: { x: 0.5, y: 0.5 }, timeMs: -1 },
      { kind: 'click', point: { x: 0.5, y: 0.5 }, timeMs: '5' },
      { kind: 'answer', answer: 'hi' },
      { kind: 'choice', choice: 0 },
      { kind: 'hit' },
    ]
    for (const w of wrong) expect((await s.answer({ session, ...w })).status, JSON.stringify(w)).toBe(400)
    expect((await s.answer({ session: 'nope', kind: 'giveup' })).status).toBe(404)
    // A session from one study can't answer another.
    const other = await publish()
    expect((await other.answer({ session, kind: 'giveup' })).status).toBe(404)
    // None of that used up the tester's turn.
    expect((await s.answer({ session, kind: 'giveup' })).status).toBe(200)
  })

  it('saves one follow-up reply, after the main answer', async () => {
    const s = await publish(firstClick({ followUpQuestion: 'Why there?' }))
    const { session, followUpQuestion } = (await s.start()).data
    expect(followUpQuestion).toBe('Why there?')
    expect((await s.followUp({ session, answer: 'too early' })).status).toBe(404)
    await s.answer({ session, kind: 'click', point: { x: 0.25, y: 0.25 } })
    expect((await s.followUp({ session, answer: '   ' })).status).toBe(400)
    expect((await s.followUp({ session, answer: 'x'.repeat(1001) })).status).toBe(400)
    expect((await s.followUp({ session, answer: ' It was big. ' })).status).toBe(200)
    expect((await s.followUp({ session, answer: 'again' })).status).toBe(409)
    expect((await s.results()).study.responses[0].followUp).toBe('It was big.')
  })
})

describe('other kinds of test', () => {
  beforeEach(() => boot())

  it('five-second test: stores what people remember', async () => {
    const s = await publish({ type: 'five-second', question: 'What was it about?', followUpQuestion: '', variants: { A: { task: '', image: picture(), target: null } } })
    const one = (await s.start()).data
    expect(one).toMatchObject({ type: 'five-second', prompt: 'What was it about?' })
    expect((await s.answer({ session: one.session, kind: 'answer', answer: '' })).status).toBe(400)
    expect((await s.answer({ session: one.session, kind: 'answer', answer: 'A bakery' })).status).toBe(200)
    const two = (await s.start()).data
    expect((await s.answer({ session: two.session, kind: 'giveup' })).status).toBe(200)
    const [a, b] = (await s.results()).study.responses
    expect(a).toMatchObject({ kind: 'answer', answer: 'A bakery' })
    expect(a.result).toBeUndefined()
    expect(b.kind).toBe('giveup')
  })

  it('preference test: alternates the order and still credits the right version', async () => {
    const s = await publish({
      type: 'preference',
      question: 'Which one?',
      followUpQuestion: '',
      variants: { A: { task: '', image: picture(10), target: null }, B: { task: '', image: picture(250), target: null } },
    })
    const urlOfB = (await s.results()).study.variants.B.image!.dataUrl
    const positions: number[] = []
    for (let i = 0; i < 6; i++) {
      const t = (await s.start()).data
      const choice = t.images.findIndex((img) => img.url === urlOfB)
      positions.push(choice)
      expect((await s.answer({ session: t.session, kind: 'choice', choice })).status).toBe(200)
    }
    expect(positions.filter((p) => p === 0)).toHaveLength(3)
    expect((await s.results()).study.responses.map((r) => r.variant)).toEqual(Array(6).fill('B'))
    const t = (await s.start()).data
    expect((await s.answer({ session: t.session, kind: 'choice', choice: 2 })).status).toBe(400)
    expect((await s.answer({ session: t.session, kind: 'giveup' })).status).toBe(400)
  })
})

describe('publishing', () => {
  it('refuses bad studies and bad files, and keeps nothing from them', async () => {
    await boot()
    const A = { task: 'Find pricing', image: picture(), target: TARGET }
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>').toString('base64')
    const cases: [number, unknown][] = [
      [400, null],
      [400, []],
      [400, firstClick({ type: 'survey' })],
      [400, firstClick({ variants: {} })],
      [400, firstClick({ variants: { A: { ...A, task: ' ' } } })],
      [400, firstClick({ variants: { A: { ...A, task: 'x'.repeat(301) } } })],
      [400, firstClick({ variants: { A: { ...A, target: null } } })],
      [400, firstClick({ variants: { A: { ...A, target: { x: 0, y: 0, w: 0, h: 0 } } } })],
      [400, firstClick({ followUpQuestion: 5 })],
      [415, firstClick({ variants: { A: { ...A, image: svg } } })],
      [413, firstClick({ variants: { A: { ...A, image: 'A'.repeat(140_000) } } })],
      [413, firstClick({ variants: { A: { ...A, image: 'A'.repeat(500_000) } } })],
      [400, { type: 'preference', question: 'Which?', variants: { A } }],
      [400, { type: 'five-second', question: '', variants: { A } }],
    ]
    for (const [status, body] of cases) {
      const r = await call('POST', '/api/studies', body)
      expect(r.status, r.text).toBe(status)
    }
    expect(fs.readdirSync(path.join(dir, 'data', 'images'))).toEqual([])
    const plain = await fetch(`${base}/api/studies`, { method: 'POST', body: JSON.stringify(firstClick()) })
    expect(plain.status).toBe(415)
    expect(logError).not.toHaveBeenCalled()
  })

  it('serves screenshots locked down, whatever was in the file', async () => {
    await boot()
    const s = await publish()
    const url = (await s.start()).data.images[0].url
    const r = await fetch(`${base}/${url}`)
    expect(Buffer.from(await r.arrayBuffer()).equals(png(40, 20, [200, 200, 200]))).toBe(true)
    expect(r.headers.get('content-type')).toBe('image/png')
    expect(r.headers.get('x-content-type-options')).toBe('nosniff')
    expect(r.headers.get('content-security-policy')).toContain('sandbox')
  })

  it('asks for the publish code when one is set', async () => {
    await boot({ publishCode: 'café 1' })
    expect((await call('POST', '/api/studies', firstClick())).data).toMatchObject({ error: 'publish_code' })
    expect((await call('POST', '/api/studies', firstClick(), { 'x-publish-code': 'wrong' })).status).toBe(401)
    expect((await call('POST', '/api/studies', firstClick(), { 'x-publish-code': encodeURIComponent('café 1') })).status).toBe(201)
  })

  it('stops when storage or a study is full', async () => {
    await boot({ maxStorageBytes: 150, maxResponsesPerStudy: 1 })
    const s = await publish()
    expect((await call('POST', '/api/studies', firstClick())).status).toBe(507)
    const [one, two] = [(await s.start()).data, (await s.start()).data]
    expect((await s.answer({ session: one.session, kind: 'giveup' })).status).toBe(200)
    expect((await s.answer({ session: two.session, kind: 'giveup' })).data).toMatchObject({ error: 'full' })
  })
})

describe('founder access', () => {
  beforeEach(() => boot())

  it('needs the exact token; a wrong one looks like a missing study', async () => {
    const s = await publish()
    const other = await publish()
    expect(s.founderToken).toMatch(/^[\w-]{43}$/) // 32 random bytes
    for (const [method, url, body] of [
      ['GET', `/api/studies/${s.id}`],
      ['PATCH', `/api/studies/${s.id}`, { status: 'closed' }],
      ['DELETE', `/api/studies/${s.id}`],
      ['DELETE', `/api/studies/${s.id}/responses/abc`],
    ] as const) {
      expect((await call(method, url, body)).status).toBe(401)
      const wrong = await call(method, url, body, other.auth)
      const missing = await call(method, url.replace(s.id, 'missing'), body, other.auth)
      expect(wrong.status).toBe(404)
      expect(wrong.text).toBe(missing.text)
    }
    expect((await s.results()).status).toBe('open')
  })

  it('stores only a hash of the token and never logs it', async () => {
    const log = vi.spyOn(console, 'log')
    const s = await publish()
    await s.results()
    expect(allBytesOnDisk()).not.toContain(s.founderToken)
    expect(log).not.toHaveBeenCalled()
    expect(logError).not.toHaveBeenCalled()
    log.mockRestore()
  })

  it('can close and reopen a study', async () => {
    const s = await publish()
    const { session } = (await s.start()).data
    expect((await call('PATCH', `/api/studies/${s.id}`, { status: 'gone' }, s.auth)).status).toBe(400)
    await call('PATCH', `/api/studies/${s.id}`, { status: 'closed' }, s.auth)
    expect((await s.start()).data).toMatchObject({ error: 'closed' })
    expect((await s.answer({ session, kind: 'giveup' })).status).toBe(410)
    await call('PATCH', `/api/studies/${s.id}`, { status: 'open' }, s.auth)
    expect((await s.answer({ session, kind: 'giveup' })).status).toBe(200)
  })

  it('can remove one answer', async () => {
    const s = await publish()
    for (let i = 0; i < 2; i++) await s.answer({ session: (await s.start()).data.session, kind: 'giveup' })
    const [first, second] = (await s.results()).study.responses
    const url = `/api/studies/${s.id}/responses/${first.id}`
    expect((await call('DELETE', url, undefined, s.auth)).status).toBe(200)
    expect((await call('DELETE', url, undefined, s.auth)).status).toBe(404)
    expect((await s.results()).study.responses.map((r) => r.id)).toEqual([second.id])
  })

  it('deletes everything: rows, answers and pictures, with nothing left in the files on disk', async () => {
    const s = await publish(firstClick({ followUpQuestion: 'UNIQUE-QUESTION' }))
    const keep = await publish()
    const start = (await s.start()).data
    await s.answer({ session: start.session, kind: 'click', point: { x: 0.5, y: 0.5 } })
    await s.followUp({ session: start.session, answer: 'UNIQUE-REPLY' })
    expect(allBytesOnDisk()).toContain('UNIQUE-REPLY')

    expect((await call('DELETE', `/api/studies/${s.id}`, undefined, s.auth)).status).toBe(200)
    expect((await call('GET', `/api/studies/${s.id}`, undefined, s.auth)).status).toBe(404)
    expect((await s.start()).status).toBe(404)
    expect((await fetch(`${base}/${start.images[0].url}`)).status).toBe(404)
    expect(fs.readdirSync(path.join(dir, 'data', 'images'))).toHaveLength(1)
    const left = allBytesOnDisk()
    for (const gone of ['UNIQUE-QUESTION', 'UNIQUE-REPLY', s.id, start.session]) expect(left).not.toContain(gone)
    expect((await keep.results()).status).toBe('open')
  })
})

describe('the server itself', () => {
  it('keeps studies across a restart and clears out stray files', async () => {
    await boot()
    const s = await publish()
    fs.writeFileSync(path.join(dir, 'data', 'images', 'stray'), 'x')
    await shutDown()
    await boot()
    expect((await s.results()).study.variants.A.task).toBe('Find pricing')
    expect(fs.readdirSync(path.join(dir, 'data', 'images'))).toHaveLength(1)
  })

  it('slows down a visitor who asks too often, but not others, and stores no addresses', async () => {
    await boot()
    const from = (ip: string) => ({ 'x-forwarded-for': ip })
    for (let i = 0; i < LIMITS.publish.max; i++) await call('POST', '/api/studies', {}, from('203.0.113.7'))
    const blocked = await call('POST', '/api/studies', firstClick(), from('203.0.113.7'))
    expect(blocked.status).toBe(429)
    expect(Number(blocked.headers.get('retry-after'))).toBeGreaterThan(0)
    expect((await call('POST', '/api/studies', firstClick(), from('203.0.113.8'))).status).toBe(201)
    expect(allBytesOnDisk()).not.toContain('203.0.113')
  })

  it('answers unknown addresses and methods plainly', async () => {
    await boot()
    expect((await call('GET', '/api/health')).data).toEqual({ ok: true })
    expect((await call('GET', '/api/nothing')).status).toBe(404)
    expect((await call('GET', '/api/studies')).status).toBe(405)
    expect((await call('GET', '/')).status).toBe(404)
  })

  it('serves the website, and only the website', async () => {
    const dist = path.join(dir, 'dist')
    fs.mkdirSync(path.join(dist, 'assets'), { recursive: true })
    fs.writeFileSync(path.join(dir, 'secret.txt'), 'secret')
    fs.writeFileSync(path.join(dist, 'assets', 'app.js'), 'run()')
    fs.writeFileSync(
      path.join(dist, 'index.html'),
      '<html><head><title>ClickProof</title><meta name="description" content="x"><script src="./assets/app.js"></script></head></html>',
    )
    await boot({ site: new Site(dist) })
    const home = await call('GET', '/')
    expect(home.text).toContain('name="clickproof-server"')
    expect(home.headers.get('content-security-policy')).toContain("default-src 'self'")
    expect((await call('GET', '/assets/app.js')).text).toBe('run()')
    const tester = await call('GET', '/t/abc')
    expect(tester.text).toContain('src="../assets/app.js"')
    expect(tester.text).toContain('<title>Can you help test a page?</title>')
    expect((await call('GET', '/r/abc')).status).toBe(200)
    for (const url of ['/..%2fsecret.txt', '/assets/../../secret.txt', '/secret.txt', '/t/a/b']) {
      expect((await call('GET', url)).status, url).toBe(404)
    }
  })
})
