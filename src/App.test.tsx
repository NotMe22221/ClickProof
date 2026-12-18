import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { STORAGE_KEY, emptyStudy, loadStudy, saveStudy } from './lib/storage'

// Test fixtures only (this file is never bundled into the app).
const PNG = 'data:image/png;base64,iVBORw0KGgo='

function readyStudy() {
  const s = emptyStudy()
  s.variants.A = {
    id: 'A',
    task: 'Start your first free project',
    image: { dataUrl: PNG, width: 400, height: 200, name: 'mine.png' },
    target: { x: 0.2, y: 0.2, w: 0.1, h: 0.1 },
  }
  return s
}

let clock = 1000
beforeEach(() => {
  clock = 1000
  vi.spyOn(performance, 'now').mockImplementation(() => clock)
})
afterEach(() => vi.restoreAllMocks())

function setImageBox(img: HTMLElement, width: number, height: number) {
  img.getBoundingClientRect = () => ({ left: 0, top: 0, width, height, right: width, bottom: height, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect
}

async function startTester() {
  fireEvent.click(screen.getByRole('button', { name: /I'm the tester/ }))
  const begin = screen.getByRole('button', { name: /Loading/ })
  expect(begin).toBeDisabled() // timer cannot start before the screenshot loads
  const img = screen.getByAltText(/Web page to test/)
  fireEvent.load(img)
  fireEvent.click(screen.getByRole('button', { name: 'Begin' }))
  await waitFor(() => expect(document.querySelector('.run')?.getAttribute('data-timing')).toBe('true'))
  return img
}

describe('ClickProof app', () => {
  it('shows a clean empty state when there are no responses', () => {
    saveStudy(readyStudy(), localStorage)
    render(<App storage={localStorage} />)
    fireEvent.click(screen.getByRole('button', { name: 'See my results' }))
    expect(screen.getByTestId('empty-A')).toHaveTextContent('No responses yet')
    expect(within(screen.getByTestId('stats-A')).getByText('0 of 0')).toBeTruthy()
    expect(screen.getByText('Clicks are not sales.')).toBeTruthy()
    expect(screen.getByRole('button', { name: /Download responses/ })).toBeDisabled()
  })

  it('runs a full tester session: hidden target, one click, one give-up, results at the end', async () => {
    saveStudy(readyStudy(), localStorage)
    render(<App storage={localStorage} />)
    fireEvent.click(screen.getByRole('button', { name: 'Continue my test' }))
    fireEvent.click(screen.getByRole('button', { name: 'Start testers on Test A' }))

    // Tester mode: no founder navigation, no target, no results.
    expect(screen.queryByRole('navigation', { name: 'Founder' })).toBeNull()
    expect(screen.queryByTestId('target-box')).toBeNull()
    expect(screen.queryByText(/Hits/)).toBeNull()

    // Tester 1 clicks inside the target. The image is shown at 400x200 on screen.
    let img = await startTester()
    expect(screen.queryByTestId('target-box')).toBeNull()
    setImageBox(img, 400, 200)
    clock += 2500
    fireEvent.click(img, { clientX: 100, clientY: 50 }) // (0.25, 0.25) -> inside target
    // A second click from the same tester is ignored.
    fireEvent.click(img, { clientX: 1, clientY: 1 })

    // Neutral handoff: no hint about how they did.
    const handoff = screen.getByTestId('handoff')
    expect(handoff).toHaveTextContent('Thank you, your answer was saved.')
    expect(handoff).not.toHaveTextContent(/hit|miss|correct|wrong/i)

    // Tester 2 gives up.
    img = await startTester()
    clock += 9000
    fireEvent.click(screen.getByRole('button', { name: "I can't find it" }))

    // Tester 3 clicks on the very bottom-right edge of a smaller, resized image.
    img = await startTester()
    setImageBox(img, 200, 100)
    clock += 4000
    fireEvent.click(img, { clientX: 200, clientY: 100 })

    const saved = loadStudy(localStorage)
    expect(saved.responses.map((r) => r.kind)).toEqual(['click', 'giveup', 'click'])
    expect(saved.responses[0].point).toEqual({ x: 0.25, y: 0.25 })
    expect(saved.responses[0].timeMs).toBe(2500)
    expect(saved.responses[2].point).toEqual({ x: 1, y: 1 })

    // End the session (two-step, so a tester can't do it by accident).
    fireEvent.click(screen.getByRole('button', { name: /End session/ }))
    fireEvent.click(screen.getByRole('button', { name: /I'm the founder/ }))

    const stats = screen.getByTestId('stats-A')
    expect(stats).toHaveTextContent('1 of 3')
    expect(within(stats).getByText('Gave up').nextSibling).toHaveTextContent('1')
    expect(within(stats).getByText('Missed').nextSibling).toHaveTextContent('1')
    expect(within(stats).getByText('Median time to click').nextSibling).toHaveTextContent('3.3 s') // (2.5 + 4.0) / 2
    expect(screen.getAllByTestId('click-dot')).toHaveLength(2)
    expect(screen.getByTestId('headline-A')).toHaveTextContent(
      '1 of 3 testers clicked the target first. 1 clicked somewhere else. 1 gave up.',
    )
    // Dots are numbered like the table rows; tester 2 gave up, so the dots are testers 1 and 3.
    expect(screen.getAllByTestId('click-dot').map((d) => d.getAttribute('title')?.split(':')[0])).toEqual([
      'Tester 1',
      'Tester 3',
    ])
  })

  it('ignores clicks before Begin', async () => {
    saveStudy(readyStudy(), localStorage)
    render(<App storage={localStorage} />)
    fireEvent.click(screen.getByRole('button', { name: 'Continue my test' }))
    fireEvent.click(screen.getByRole('button', { name: 'Start testers on Test A' }))
    fireEvent.click(screen.getByRole('button', { name: /I'm the tester/ }))
    const img = screen.getByAltText(/Web page to test/)
    fireEvent.load(img)
    setImageBox(img, 400, 200)
    fireEvent.click(img, { clientX: 100, clientY: 50 })
    expect(loadStudy(localStorage).responses).toHaveLength(0)
  })

  it('a fresh browser shows a clean empty state that leads to setup', () => {
    render(<App storage={localStorage} />)
    expect(screen.getByTestId('home-empty')).toHaveTextContent('Nothing here yet')
    expect(screen.queryByText(/demo|sample/i)).toBeNull()
    expect(screen.queryByRole('button', { name: /See my results/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /Delete all/ })).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Results' }))
    expect(screen.getByTestId('results-empty')).toHaveTextContent('No tests yet')
    fireEvent.click(within(screen.getByTestId('results-empty')).getByRole('button', { name: 'Set up my test' }))

    expect(screen.getAllByText('No screenshot loaded yet.')).toHaveLength(2)
    expect(screen.getByRole('button', { name: 'Start testers on Test A' })).toBeDisabled()
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull() // nothing is saved until the founder adds something
  })

  it('typing a task saves it, and nothing else is invented', () => {
    render(<App storage={localStorage} />)
    fireEvent.click(screen.getByRole('button', { name: 'Set up my test' }))
    fireEvent.change(screen.getAllByPlaceholderText(/Start your first free project/)[0], { target: { value: 'Find pricing' } })
    const saved = loadStudy(localStorage)
    expect(saved.variants.A.task).toBe('Find pricing')
    expect(saved.variants.A.image).toBeNull()
    expect(saved.responses).toEqual([])
  })

  it('delete button wipes the real study from this browser', () => {
    saveStudy(readyStudy(), localStorage)
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    render(<App storage={localStorage} />)
    fireEvent.click(screen.getByRole('button', { name: 'Delete all my ClickProof data' }))
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
    expect(screen.getByRole('button', { name: 'Set up my test' })).toBeTruthy()
  })

  it('founder can draw a target by dragging, in either direction', () => {
    const s = readyStudy()
    s.variants.A.target = null
    saveStudy(s, localStorage)
    render(<App storage={localStorage} />)
    fireEvent.click(screen.getByRole('button', { name: 'Continue my test' }))
    const layer = screen.getAllByTestId('draw-layer')[0]
    setImageBox(layer, 400, 200)
    // Drag from bottom-right to top-left.
    fireEvent.pointerDown(layer, { clientX: 200, clientY: 120, button: 0, pointerId: 1 })
    fireEvent.pointerMove(layer, { clientX: 120, clientY: 60, pointerId: 1 })
    fireEvent.pointerUp(layer, { clientX: 100, clientY: 40, pointerId: 1 })
    const t = loadStudy(localStorage).variants.A.target!
    expect(t.x).toBeCloseTo(0.25)
    expect(t.y).toBeCloseTo(0.2)
    expect(t.w).toBeCloseTo(0.25)
    expect(t.h).toBeCloseTo(0.4)
    expect(screen.getByRole('button', { name: 'Start testers on Test A' })).toBeEnabled()
  })
})
