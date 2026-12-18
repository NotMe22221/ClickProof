import { describe, expect, it } from 'vitest'
import { studyToCsv } from './csv'
import { checkFile } from './image'
import { STORAGE_KEY, deleteStudy, emptyStudy, loadStudy, parseStudy, saveStudy } from './storage'
import type { Study } from './types'

function memoryStorage(): Storage {
  const m = new Map<string, string>()
  return {
    get length() {
      return m.size
    },
    clear: () => m.clear(),
    getItem: (k) => m.get(k) ?? null,
    key: (i) => [...m.keys()][i] ?? null,
    removeItem: (k) => void m.delete(k),
    setItem: (k, v) => void m.set(k, String(v)),
  }
}

const PNG = 'data:image/png;base64,iVBORw0KGgo='

// Test fixture only (this file is never bundled into the app).
function realStudyWithOneResponse(): Study {
  const s = emptyStudy()
  s.variants.A = { id: 'A', task: 'Find pricing', image: { dataUrl: PNG, width: 100, height: 50, name: 'a.png' }, target: { x: 0.1, y: 0.1, w: 0.2, h: 0.2 } }
  s.responses = [{ id: 'r1', variant: 'A', kind: 'click', point: { x: 0.15, y: 0.15 }, timeMs: 1200, at: 'now' }]
  return s
}

describe('storage', () => {
  it('saves and loads the real study', () => {
    const storage = memoryStorage()
    const s = realStudyWithOneResponse()
    expect(saveStudy(s, storage)).toEqual({ ok: true })
    expect(loadStudy(storage)).toEqual(s)
  })

  it('the delete button removes everything from storage', () => {
    const storage = memoryStorage()
    saveStudy(realStudyWithOneResponse(), storage)
    expect(storage.getItem(STORAGE_KEY)).not.toBeNull()
    deleteStudy(storage)
    expect(storage.getItem(STORAGE_KEY)).toBeNull()
    expect(loadStudy(storage)).toEqual(emptyStudy())
  })

  it('does not keep an empty study around', () => {
    const storage = memoryStorage()
    saveStudy(emptyStudy(), storage)
    expect(storage.length).toBe(0)
  })

  it('reports a friendly error when storage is full', () => {
    const storage = memoryStorage()
    storage.setItem = () => {
      throw new DOMException('full', 'QuotaExceededError')
    }
    const r = saveStudy(realStudyWithOneResponse(), storage)
    expect(r.ok).toBe(false)
  })

  it('survives broken or tampered storage', () => {
    expect(parseStudy('not json')).toEqual(emptyStudy())
    expect(parseStudy(JSON.stringify({ version: 1, mode: 'demo' }))).toEqual(emptyStudy())
    const tampered = {
      version: 1,
      mode: 'real',
      variants: { A: { task: 'x', image: { dataUrl: 'javascript:alert(1)', width: 1, height: 1 }, target: { x: 0, y: 0, w: 2, h: 2 } } },
      responses: [{ variant: 'A', kind: 'click', point: { x: 5, y: 0.5 }, timeMs: 10, source: 'real' }],
    }
    const s = parseStudy(JSON.stringify(tampered))
    expect(s.variants.A.image).toBeNull()
    expect(s.variants.A.target).toEqual({ x: 0, y: 0, w: 1, h: 1 })
    expect(s.responses).toEqual([])
  })
})

describe('no invented data', () => {
  it('a fresh browser starts with an empty study', () => {
    expect(loadStudy(memoryStorage())).toEqual(emptyStudy())
    expect(emptyStudy().responses).toEqual([])
    expect(emptyStudy().variants.A.image).toBeNull()
  })

  it('drops sample or demo responses left over from older builds', () => {
    const s = realStudyWithOneResponse()
    const raw = JSON.stringify({
      ...s,
      mode: 'real',
      responses: [
        { ...s.responses[0], source: 'real' },
        { ...s.responses[0], id: 'x', source: 'sample' },
        { ...s.responses[0], id: 'y', source: 'demo-try' },
      ],
    })
    expect(parseStudy(raw).responses.map((r) => r.id)).toEqual(['r1'])
  })

  it('ignores a stored study that was marked as demo data', () => {
    const raw = JSON.stringify({ ...realStudyWithOneResponse(), mode: 'demo' })
    expect(parseStudy(raw)).toEqual(emptyStudy())
  })
})

describe('CSV export', () => {
  it('has a header and one row per response', () => {
    const csv = studyToCsv(realStudyWithOneResponse()).split('\n')
    expect(csv[0]).toBe('tester,test,task,result,x,y,time_ms,recorded_at')
    expect(csv[1]).toBe('1,A,Find pricing,hit,0.1500,0.1500,1200,now')
  })

  it('neutralizes spreadsheet formulas in task text', () => {
    const s = realStudyWithOneResponse()
    s.variants.A.task = '=HYPERLINK("x")'
    expect(studyToCsv(s)).toContain(`"'=HYPERLINK(""x"")"`)
  })

  it('an empty study exports just the header', () => {
    expect(studyToCsv(emptyStudy())).toBe('tester,test,task,result,x,y,time_ms,recorded_at')
  })
})

describe('file checks', () => {
  it('accepts screenshots and rejects other files', () => {
    expect(checkFile({ type: 'image/png', size: 1000 })).toBeNull()
    expect(checkFile({ type: 'image/svg+xml', size: 1000 })).toMatch(/PNG/)
    expect(checkFile({ type: 'image/jpeg', size: 20 * 1024 * 1024 })).toMatch(/15 MB/)
  })
})
