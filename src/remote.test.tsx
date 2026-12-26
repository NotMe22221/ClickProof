import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { RemoteResults } from './components/RemoteResults'
import { RemoteTester } from './components/RemoteTester'
import type { FounderStudy, TesterStart } from './lib/api-types'
import { studyToCsv } from './lib/csv'
import { scaleFor } from './lib/image'
import { PUBLISHED_KEY } from './lib/published'
import { missingFromStudy } from './lib/ready'
import { appRoot, hasServer, readPage, toPublishRequest } from './lib/server'
import { emptyStudy, loadStudy, parseStudy, saveStudy } from './lib/storage'
import type { Study, StudyType } from './lib/types'

// Test fixtures only (this file is never bundled into the app).
const PNG = 'data:image/png;base64,iVBORw0KGgo='
const PNG_B = 'data:image/png;base64,AAAA'
const picture = (dataUrl = PNG) => ({ dataUrl, width: 400, height: 200, name: 'secret-name.png' })

function study(type: StudyType = 'first-click', extra: Partial<Study> = {}): Study {
  const s = emptyStudy()
  s.type = type
  s.question = type === 'first-click' ? '' : 'What is it for?'
  s.variants.A = { id: 'A', task: 'Find pricing', image: picture(), target: { x: 0.2, y: 0.2, w: 0.1, h: 0.1 } }
  if (type === 'preference') s.variants.B = { id: 'B', task: '', image: picture(PNG_B), target: null }
  return { ...s, ...extra }
}

const start = (extra: Partial<TesterStart> = {}): TesterStart => ({
  session: 's1',
  type: 'first-click',
  prompt: 'Find pricing',
  followUpQuestion: '',
  images: [{ url: 'api/images/i1', width: 400, height: 200 }],
  ...extra,
})

/** Stands in for the server: each call is "METHOD path" and gets the next queued reply. */
type Reply = [status: number, body: unknown] | 'offline'
let replies: Record<string, Reply[]>
let calls: { call: string; body: Record<string, unknown>; headers: Record<string, string> }[]

beforeEach(() => {
  replies = {}
  calls = []
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    const call = `${init.method} ${url.replace(/^.*\/api\//, '')}`
    calls.push({ call, body: init.body ? JSON.parse(String(init.body)) : {}, headers: init.headers as Record<string, string> })
    const queue = replies[call] ?? []
    const reply = queue.length > 1 ? queue.shift()! : queue[0]
    if (!reply) throw new Error(`Unexpected call: ${call}`)
    if (reply === 'offline') throw new TypeError('Failed to fetch')
    return new Response(JSON.stringify(reply[1]), { status: reply[0] })
  })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

async function begin() {
  for (const img of await screen.findAllByRole('img', { hidden: true })) fireEvent.load(img)
  fireEvent.click(screen.getByRole('button', { name: 'Begin' }))
  await waitFor(() => expect(document.querySelector('.run')?.getAttribute('data-timing')).toBe('true'))
}

function layOut(img: HTMLElement) {
  img.getBoundingClientRect = () => ({ left: 0, top: 0, width: 400, height: 200, right: 400, bottom: 200, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect
}

describe('tester link', () => {
  it('sends one click, then the follow-up, and remembers that this device answered', async () => {
    replies['POST tester/abc/start'] = [[200, start({ followUpQuestion: 'Why there?' })]]
    replies['POST tester/abc/answer'] = [[200, { ok: true }]]
    replies['POST tester/abc/follow-up'] = [[200, { ok: true }]]
    const view = render(<RemoteTester id="abc" />)
    await begin()
    const img = screen.getByAltText(/Web page to test/)
    layOut(img)
    fireEvent.click(img, { clientX: 100, clientY: 50 })
    fireEvent.click(img, { clientX: 1, clientY: 1 })

    fireEvent.change(await screen.findByLabelText('Why there?'), { target: { value: ' It was big ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send' }))
    await screen.findByTestId('done')
    const answers = calls.filter((c) => c.call.endsWith('/answer'))
    expect(answers).toHaveLength(1)
    expect(answers[0].body).toMatchObject({ session: 's1', kind: 'click', point: { x: 0.25, y: 0.25 } })
    expect(calls.at(-1)?.body).toEqual({ session: 's1', answer: 'It was big' })

    view.unmount()
    calls.length = 0
    render(<RemoteTester id="abc" />)
    await screen.findByTestId('done')
    expect(calls).toHaveLength(0)
    fireEvent.click(screen.getByRole('button', { name: /Someone else/ }))
    await screen.findByRole('button', { name: 'Loading…' })
    expect(calls[0].body).toEqual({}) // a fresh turn, not the old session
  })

  it('works with the keyboard alone', async () => {
    replies['POST tester/abc/start'] = [[200, start()]]
    replies['POST tester/abc/answer'] = [[200, { ok: true }]]
    render(<RemoteTester id="abc" />)
    await begin()
    layOut(screen.getByAltText(/Web page to test/))
    const area = screen.getByRole('application')
    expect(area).toHaveFocus()
    fireEvent.keyDown(area, { key: 'Enter' }) // no marker yet: nothing to choose
    expect(calls).toHaveLength(1)
    fireEvent.keyDown(area, { key: 'ArrowRight' }) // the marker appears in the middle
    fireEvent.keyDown(area, { key: 'ArrowRight', shiftKey: true })
    fireEvent.keyDown(area, { key: 'ArrowUp' })
    fireEvent.keyDown(area, { key: 'Enter' })
    await screen.findByTestId('done')
    const { point } = calls.at(-1)!.body as { point: { x: number; y: number } }
    expect(point.x).toBeCloseTo(0.5 + 72 / 400)
    expect(point.y).toBeCloseTo(0.5 - 12 / 200)
  })

  it('keeps the answer when the connection drops, and does not count it twice', async () => {
    replies['POST tester/abc/start'] = [[200, start()]]
    replies['POST tester/abc/answer'] = ['offline', [409, { error: 'already_answered', message: '' }]]
    render(<RemoteTester id="abc" />)
    await begin()
    fireEvent.click(screen.getByRole('button', { name: "I can't find it" }))
    fireEvent.click(await screen.findByRole('button', { name: 'Send again' }))
    await screen.findByTestId('done')
    const sent = calls.filter((c) => c.call.endsWith('/answer'))
    expect(sent[1].body).toEqual(sent[0].body)
  })

  it('offers a fresh start when the page was open too long to save the answer', async () => {
    replies['POST tester/abc/start'] = [[200, start()]]
    replies['POST tester/abc/answer'] = [[404, { error: 'session_gone', message: '' }]]
    render(<RemoteTester id="abc" />)
    await begin()
    fireEvent.click(screen.getByRole('button', { name: "I can't find it" }))
    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }))
    await screen.findByRole('button', { name: 'Loading…' })
    expect(calls.at(-1)).toMatchObject({ call: 'POST tester/abc/start', body: {} })
  })

  it.each([
    [410, 'closed', 'This test has ended'],
    [404, 'not_found', 'This test is no longer available'],
  ])('says so kindly when a study is gone (%s)', async (status, error, title) => {
    replies['POST tester/abc/start'] = [[status, { error, message: 'x' }]]
    render(<RemoteTester id="abc" />)
    expect(await screen.findByRole('heading', { name: title })).toBeTruthy()
  })

  it('five-second test: hides the page after five seconds, then asks', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    replies['POST tester/abc/start'] = [[200, start({ type: 'five-second', prompt: 'What was it?' })]]
    replies['POST tester/abc/answer'] = [[200, { ok: true }]]
    render(<RemoteTester id="abc" />)
    await screen.findByText('Look at a page for five seconds')
    expect(screen.queryByText('What was it?')).toBeNull() // knowing the question first would spoil it
    await begin()
    await act(() => vi.advanceTimersByTimeAsync(4500))
    expect(screen.getByAltText('Web page to remember')).toBeVisible()
    await act(() => vi.advanceTimersByTimeAsync(600))
    expect(screen.queryByAltText('Web page to remember')).toBeNull()
    fireEvent.change(screen.getByLabelText('What was it?'), { target: { value: 'A shop' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send my answer' }))
    await screen.findByTestId('done')
    expect(calls.at(-1)?.body).toMatchObject({ kind: 'answer', answer: 'A shop' })
  })

  it('preference test: waits for both pictures and sends which one was picked', async () => {
    const images = ['i1', 'i2'].map((i) => ({ url: `api/images/${i}`, width: 4, height: 2 }))
    replies['POST tester/abc/start'] = [[200, start({ type: 'preference', prompt: 'Which?', images })]]
    replies['POST tester/abc/answer'] = [[200, { ok: true }]]
    render(<RemoteTester id="abc" />)
    const [first] = await screen.findAllByRole('img', { hidden: true })
    fireEvent.load(first)
    expect(screen.getByRole('button', { name: 'Loading…' })).toBeDisabled()
    await begin()
    fireEvent.click(screen.getByRole('button', { name: 'I prefer version 2' }))
    await screen.findByTestId('done')
    expect(calls.at(-1)?.body).toMatchObject({ kind: 'choice', choice: 1 })
  })
})

describe('publishing', () => {
  it('without a server, offers no sharing and asks nothing', () => {
    saveStudy(study(), localStorage)
    render(<App storage={localStorage} />)
    fireEvent.click(screen.getByRole('button', { name: 'Continue my test' }))
    expect(screen.queryByText('Share with a link')).toBeNull()
    expect(hasServer()).toBe(false)
    expect(calls).toHaveLength(0)
  })

  it('gives two links, asks for a code when needed, and remembers the study', async () => {
    saveStudy(study(), localStorage)
    replies['POST studies'] = [[401, { error: 'publish_code', message: 'Needs a code.' }], [201, { id: 'abc', founderToken: 'tok' }]]
    render(<App storage={localStorage} server />)
    fireEvent.click(screen.getByRole('button', { name: 'Continue my test' }))
    fireEvent.click(screen.getByRole('button', { name: 'Publish and get my links' }))
    fireEvent.change(await screen.findByLabelText('Publish code'), { target: { value: 'let me in' } })
    fireEvent.click(screen.getByRole('button', { name: 'Publish and get my links' }))
    const links = await screen.findByTestId('published')
    expect(within(links).getByLabelText('Tester link')).toHaveValue(`${appRoot()}t/abc`)
    expect(within(links).getByLabelText('Founder link')).toHaveValue(`${appRoot()}r/abc#tok`)
    expect(calls[1].headers['X-Publish-Code']).toBe('let%20me%20in')
    expect(JSON.stringify(calls[1].body)).not.toContain('secret-name')
    fireEvent.click(screen.getByRole('button', { name: 'ClickProof' }))
    expect(screen.getByRole('link', { name: 'Find pricing' })).toHaveAttribute('href', `${appRoot()}r/abc#tok`)
  })

  it('blocks a half-finished study and says what is missing', () => {
    expect(missingFromStudy(study())).toEqual([])
    const half = study()
    half.variants.B.task = 'Find pricing'
    expect(missingFromStudy(half)).toEqual(['load a screenshot for Test B', 'draw a target for Test B'])
    expect(missingFromStudy(emptyStudy())).toHaveLength(3)
    const p = study('preference')
    p.variants.B.image = null
    expect(missingFromStudy(p)).toEqual(['load a screenshot for Test B'])
    expect(toPublishRequest(study()).variants.A?.image).toBe('iVBORw0KGgo=')
  })
})

describe('founder link', () => {
  const founderStudy = (s: Study): FounderStudy => ({ id: 'abc', status: 'open', createdAt: '2026-01-01T00:00:00Z', study: s })
  const click = { id: 'r1', variant: 'A', kind: 'click', point: { x: 0.9, y: 0.9 }, timeMs: 2000, at: '', followUp: 'It stood out' } as const

  it('shows the score the server decided, and can remove, close and delete', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    localStorage.setItem(PUBLISHED_KEY, JSON.stringify([{ id: 'abc', token: 'tok', title: 'x', createdAt: '' }]))
    const s = study('first-click', { followUpQuestion: 'Why?', responses: [{ ...click, result: 'hit' }] })
    replies['GET studies/abc'] = [[200, founderStudy(s)]]
    for (const c of ['DELETE studies/abc/responses/r1', 'PATCH studies/abc', 'DELETE studies/abc']) replies[c] = [[200, { ok: true }]]
    render(<RemoteResults id="abc" token="tok" />)
    expect(await screen.findByTestId('headline-A')).toHaveTextContent('1 of 1 tester clicked the target first.')
    expect(screen.getByText('It stood out')).toBeTruthy()
    expect(calls[0].headers.Authorization).toBe('Bearer tok')

    fireEvent.click(screen.getByRole('button', { name: 'Remove the answer from tester 1' }))
    await waitFor(() => expect(calls.map((c) => c.call)).toContain('DELETE studies/abc/responses/r1'))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Close study' })).toBeEnabled())
    fireEvent.click(screen.getByRole('button', { name: 'Close study' }))
    await waitFor(() => expect(calls.find((c) => c.call === 'PATCH studies/abc')?.body).toEqual({ status: 'closed' }))
    await waitFor(() => expect(screen.getByRole('button', { name: /Delete study/ })).toBeEnabled())
    fireEvent.click(screen.getByRole('button', { name: /Delete study/ }))
    await screen.findByText('Study deleted')
    expect(localStorage.getItem(PUBLISHED_KEY)).toBeNull()
  })

  it('explains a wrong link', async () => {
    replies['GET studies/abc'] = [[404, { error: 'not_found', message: '' }]]
    render(<RemoteResults id="abc" token="bad" />)
    expect(await screen.findByRole('alert')).toHaveTextContent('could not be opened')
  })
})

describe('the new tests on one device', () => {
  async function runOne(s: Study, button: RegExp) {
    saveStudy(s, localStorage)
    render(<App storage={localStorage} />)
    fireEvent.click(screen.getByRole('button', { name: 'Continue my test' }))
    fireEvent.click(screen.getByRole('button', { name: button }))
    fireEvent.click(screen.getByRole('button', { name: /I'm the tester/ }))
    await begin()
  }

  it.each([
    [0.1, 'A'], // A shown first
    [0.9, 'B'], // B shown first
  ])('preference: picking the first version credits the right one (%s)', async (random, picked) => {
    vi.spyOn(Math, 'random').mockReturnValue(random)
    await runOne(study('preference', { followUpQuestion: 'Why?' }), /Start testers on this device/)
    fireEvent.click(screen.getByRole('button', { name: 'I prefer version 1' }))
    fireEvent.change(screen.getByLabelText('Why?'), { target: { value: 'Calmer' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send' }))
    expect(screen.getByTestId('handoff')).toHaveTextContent('Thank you')
    expect(loadStudy(localStorage).responses).toMatchObject([{ kind: 'choice', variant: picked, followUp: 'Calmer' }])
    fireEvent.click(screen.getByRole('button', { name: /End session/ }))
    fireEvent.click(screen.getByRole('button', { name: /I'm the founder/ }))
    expect(screen.getByTestId(`headline-${picked}`)).toHaveTextContent('1 of 1 tester picked this version.')
  })

  it('changing the kind of test asks first when there are answers', () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
    saveStudy(study('first-click', { responses: [{ id: 'r', variant: 'A', kind: 'giveup', point: null, timeMs: 1, at: '' }] }), localStorage)
    render(<App storage={localStorage} />)
    fireEvent.click(screen.getByRole('button', { name: 'Continue my test' }))
    fireEvent.click(screen.getByLabelText(/Five seconds/))
    expect(loadStudy(localStorage)).toMatchObject({ type: 'first-click', responses: [{ id: 'r' }] })
    confirm.mockReturnValue(true)
    fireEvent.click(screen.getByLabelText(/Five seconds/))
    expect(loadStudy(localStorage)).toMatchObject({ type: 'five-second', question: 'What do you think this page is for?', responses: [] })
  })

  it('studies saved by older versions still open as first-click tests', () => {
    const old = JSON.parse(JSON.stringify(study())) as Partial<Study>
    delete old.type
    delete old.question
    delete old.followUpQuestion
    expect(parseStudy(JSON.stringify(old))).toEqual(study())
  })
})

describe('small parts', () => {
  it('reads tester and founder links, also in a sub-folder', () => {
    expect(readPage({ pathname: '/t/ab-c_1', hash: '' })).toEqual({ name: 'tester', id: 'ab-c_1' })
    expect(readPage({ pathname: '/tools/r/abc', hash: '#tok' })).toEqual({ name: 'results', id: 'abc', token: 'tok' })
    expect(readPage({ pathname: '/', hash: '' })).toEqual({ name: 'app' })
  })

  it('shrinks very tall screenshots enough for phones, and small ones not at all', () => {
    expect(scaleFor(1200, 800)).toBe(1)
    expect(scaleFor(3200, 1000)).toBe(0.5)
    const s = scaleFor(1600, 40000)
    expect(1600 * s * 40000 * s).toBeLessThanOrEqual(16_000_001)
  })

  it('CSV: adds written answers and stops spreadsheet formulas in them', () => {
    const s = study('five-second', { followUpQuestion: 'Why?' })
    s.responses = [{ id: 'r', variant: 'A', kind: 'answer', point: null, timeMs: 5, at: 'now', answer: '=1+1', followUp: ' @x' }]
    expect(studyToCsv(s).split('\n')[1]).toBe("1,A,What is it for?,answered,,,5,now,'=1+1,' @x")
  })
})
