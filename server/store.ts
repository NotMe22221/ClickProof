import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import type { FounderStudy, StudyStatus, TesterStart } from '../src/lib/api-types.ts'
import { isHit } from '../src/lib/geometry.ts'
import type { NormRect, ResponseKind, Study, StudyType, TesterResponse, VariantId } from '../src/lib/types.ts'
import { HttpError } from './validate.ts'
import type { CheckedAnswer, CheckedStudy } from './validate.ts'

const SCHEMA = `
CREATE TABLE IF NOT EXISTS studies (
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL,
  type TEXT NOT NULL,
  question TEXT NOT NULL,
  follow_up_question TEXT NOT NULL,
  status TEXT NOT NULL,
  created_at INTEGER NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS variants (
  study_id TEXT NOT NULL REFERENCES studies(id) ON DELETE CASCADE,
  label TEXT NOT NULL,
  task TEXT NOT NULL,
  image_id TEXT NOT NULL UNIQUE,
  mime TEXT NOT NULL,
  width INTEGER NOT NULL,
  height INTEGER NOT NULL,
  bytes INTEGER NOT NULL,
  target_x REAL, target_y REAL, target_w REAL, target_h REAL,
  PRIMARY KEY (study_id, label)
) STRICT;
CREATE TABLE IF NOT EXISTS responses (
  id TEXT PRIMARY KEY,
  study_id TEXT NOT NULL REFERENCES studies(id) ON DELETE CASCADE,
  label TEXT NOT NULL,
  kind TEXT NOT NULL,
  x REAL, y REAL,
  hit INTEGER,
  answer TEXT,
  follow_up TEXT,
  time_ms INTEGER NOT NULL,
  created_at INTEGER NOT NULL
) STRICT;
CREATE INDEX IF NOT EXISTS responses_by_study ON responses(study_id, created_at);
-- One row per opened tester page: which version they got, and whether they answered. Kept for a day.
CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  study_id TEXT NOT NULL REFERENCES studies(id) ON DELETE CASCADE,
  label TEXT NOT NULL,
  response_id TEXT REFERENCES responses(id) ON DELETE SET NULL,
  answered INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
) STRICT;
CREATE INDEX IF NOT EXISTS sessions_by_study ON sessions(study_id, answered, created_at);
`

const SESSION_LIFE_MS = 24 * 60 * 60 * 1000
/** An opened but unanswered page holds its place in the A/B balance for this long. */
const ACTIVE_MS = 10 * 60 * 1000

interface StudyRow {
  id: string
  token_hash: string
  type: StudyType
  question: string
  follow_up_question: string
  status: StudyStatus
  created_at: number
}
interface VariantRow {
  label: VariantId
  task: string
  image_id: string
  mime: string
  width: number
  height: number
  target_x: number | null
  target_y: number | null
  target_w: number | null
  target_h: number | null
}
interface ResponseRow {
  id: string
  label: VariantId
  kind: ResponseKind
  x: number | null
  y: number | null
  hit: number | null
  answer: string | null
  follow_up: string | null
  time_ms: number
  created_at: number
}
interface SessionRow {
  id: string
  study_id: string
  label: VariantId
  response_id: string | null
  answered: number
  created_at: number
}

const newId = (bytes = 16) => randomBytes(bytes).toString('base64url')
const hash = (token: string) => createHash('sha256').update(token).digest('hex')
const notFound = () => new HttpError(404, 'not_found', 'This study does not exist. It may have been deleted.')
const closed = () => new HttpError(410, 'closed', 'This study is closed.')

export interface StoreOptions {
  maxStorageBytes: number
  maxResponsesPerStudy: number
  now?: () => number
}

/** The SQLite database plus a folder of screenshots. The only code that touches either. */
export class Store {
  private readonly db: DatabaseSync
  private readonly imagesDir: string
  private readonly options: StoreOptions
  private readonly now: () => number

  constructor(dataDir: string, options: StoreOptions) {
    this.options = options
    this.now = options.now ?? Date.now
    this.imagesDir = path.join(dataDir, 'images')
    fs.mkdirSync(this.imagesDir, { recursive: true, mode: 0o700 })
    this.db = new DatabaseSync(path.join(dataDir, 'clickproof.db'))
    // secure_delete overwrites deleted rows, so a deleted study is really gone from the file.
    this.db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA secure_delete = ON; PRAGMA busy_timeout = 5000;')
    this.db.exec(SCHEMA)
    this.removeStrayImages()
  }

  close(): void {
    this.db.close()
  }

  private transaction<T>(fn: () => T): T {
    this.db.exec('BEGIN IMMEDIATE')
    try {
      const result = fn()
      this.db.exec('COMMIT')
      return result
    } catch (e) {
      this.db.exec('ROLLBACK')
      throw e
    }
  }

  private study(id: string): StudyRow {
    const row = this.db.prepare('SELECT * FROM studies WHERE id = ?').get(id) as unknown as StudyRow | undefined
    if (!row) throw notFound()
    return row
  }

  private variants(studyId: string): VariantRow[] {
    return this.db.prepare('SELECT * FROM variants WHERE study_id = ? ORDER BY label').all(studyId) as unknown as VariantRow[]
  }

  // ---------- founder ----------

  create(study: CheckedStudy): { id: string; founderToken: string } {
    const used = (this.db.prepare('SELECT COALESCE(SUM(bytes), 0) AS n FROM variants').get() as { n: number }).n
    const adding = study.variants.reduce((n, v) => n + v.bytes.length, 0)
    if (used + adding > this.options.maxStorageBytes) {
      throw new HttpError(507, 'storage_full', 'This server has no room for more screenshots. Delete old studies or ask its owner to raise the limit.')
    }

    const id = newId()
    const founderToken = newId(32)
    const images = study.variants.map((v) => ({ ...v, imageId: newId() }))
    try {
      for (const v of images) fs.writeFileSync(this.imagePath(v.imageId), v.bytes, { flag: 'wx', mode: 0o600 })
      this.transaction(() => {
        this.db
          .prepare('INSERT INTO studies (id, token_hash, type, question, follow_up_question, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
          .run(id, hash(founderToken), study.type, study.question, study.followUpQuestion, 'open', this.now())
        const insert = this.db.prepare(
          `INSERT INTO variants (study_id, label, task, image_id, mime, width, height, bytes, target_x, target_y, target_w, target_h)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        for (const v of images) {
          const t = v.target
          insert.run(id, v.label, v.task, v.imageId, v.info.mime, v.info.width, v.info.height, v.bytes.length, t?.x ?? null, t?.y ?? null, t?.w ?? null, t?.h ?? null)
        }
      })
    } catch (e) {
      for (const v of images) fs.rmSync(this.imagePath(v.imageId), { force: true })
      throw e
    }
    return { id, founderToken }
  }

  /** Throws unless this token opens this study. A wrong token looks the same as a missing study. */
  authorize(id: string, token: string): void {
    const given = Buffer.from(hash(token), 'hex')
    const expected = Buffer.from(this.study(id).token_hash, 'hex')
    if (!timingSafeEqual(given, expected)) throw notFound()
  }

  founderView(id: string): FounderStudy {
    const row = this.study(id)
    const study: Study = {
      version: 1,
      type: row.type,
      question: row.question,
      followUpQuestion: row.follow_up_question,
      variants: {
        A: { id: 'A', task: '', image: null, target: null },
        B: { id: 'B', task: '', image: null, target: null },
      },
      responses: [],
    }
    for (const v of this.variants(id)) {
      study.variants[v.label] = {
        id: v.label,
        task: v.task,
        image: { dataUrl: imageUrl(v), width: v.width, height: v.height, name: `Test ${v.label}` },
        target: target(v),
      }
    }
    const rows = this.db
      .prepare('SELECT * FROM responses WHERE study_id = ? ORDER BY created_at, rowid')
      .all(id) as unknown as ResponseRow[]
    study.responses = rows.map((r): TesterResponse => ({
      id: r.id,
      variant: r.label,
      kind: r.kind,
      point: r.x === null || r.y === null ? null : { x: r.x, y: r.y },
      timeMs: r.time_ms,
      at: new Date(r.created_at).toISOString(),
      ...(r.answer !== null && { answer: r.answer }),
      ...(r.follow_up !== null && { followUp: r.follow_up }),
      ...(r.hit !== null && { result: r.hit ? 'hit' : 'miss' }),
    }))
    return { id, status: row.status, createdAt: new Date(row.created_at).toISOString(), study }
  }

  setStatus(id: string, status: StudyStatus): void {
    this.db.prepare('UPDATE studies SET status = ? WHERE id = ?').run(status, id)
  }

  deleteResponse(id: string, responseId: string): void {
    const { changes } = this.db.prepare('DELETE FROM responses WHERE id = ? AND study_id = ?').run(responseId, id)
    if (!changes) throw new HttpError(404, 'not_found', 'That answer was already removed.')
    this.flush()
  }

  /** Screenshots go first: if one can't be removed, the study stays, so the founder can try again. */
  deleteStudy(id: string): void {
    for (const v of this.variants(id)) fs.rmSync(this.imagePath(v.image_id), { force: true })
    this.db.prepare('DELETE FROM studies WHERE id = ?').run(id)
    this.flush()
  }

  /** Empty the write-ahead log, which could otherwise still hold deleted text. */
  private flush(): void {
    this.db.exec('PRAGMA wal_checkpoint(TRUNCATE)')
  }

  // ---------- testers ----------

  /**
   * Give a tester their version of the study. Coming back with the same session (a page reload)
   * gives the same version again. Never include anything here that a tester shouldn't know.
   */
  start(id: string, previousSession?: string): TesterStart {
    const row = this.study(id)
    if (row.status !== 'open') throw closed()
    const variants = this.variants(id)

    const existing = previousSession ? this.session(id, previousSession) : undefined
    if (existing?.answered) throw alreadyAnswered()
    let session = existing
    if (!session) {
      session = { id: newId(), study_id: id, label: this.nextLabel(id, variants), response_id: null, answered: 0, created_at: this.now() }
      this.db
        .prepare('INSERT INTO sessions (id, study_id, label, created_at) VALUES (?, ?, ?, ?)')
        .run(session.id, id, session.label, session.created_at)
    }

    const first = variants.find((v) => v.label === session.label)!
    const shown = row.type === 'preference' ? [first, ...variants.filter((v) => v !== first)] : [first]
    return {
      session: session.id,
      type: row.type,
      prompt: row.type === 'first-click' ? first.task : row.question,
      followUpQuestion: row.follow_up_question,
      images: shown.map((v) => ({ url: imageUrl(v), width: v.width, height: v.height })),
    }
  }

  private session(studyId: string, sessionId: string): SessionRow | undefined {
    return this.db.prepare('SELECT * FROM sessions WHERE id = ? AND study_id = ?').get(sessionId, studyId) as unknown as SessionRow | undefined
  }

  /**
   * Keep A and B even: pick the version fewer people have been given, or a random one if tied.
   * In a preference test this is the version shown first.
   */
  private nextLabel(studyId: string, variants: VariantRow[]): VariantId {
    const counts = this.db
      .prepare('SELECT label, COUNT(*) AS n FROM sessions WHERE study_id = ? AND (answered = 1 OR created_at > ?) GROUP BY label')
      .all(studyId, this.now() - ACTIVE_MS) as unknown as { label: VariantId; n: number }[]
    const count = (v: VariantRow) => counts.find((c) => c.label === v.label)?.n ?? 0
    const least = Math.min(...variants.map(count))
    const options = variants.filter((v) => count(v) === least)
    return options[Math.floor(Math.random() * options.length)].label
  }

  /** Save one answer per session. The server decides hit or miss and tells the tester nothing. */
  answer(id: string, sessionId: string, check: (type: StudyType) => CheckedAnswer): void {
    this.transaction(() => {
      const row = this.study(id)
      if (row.status !== 'open') throw closed()
      const session = this.session(id, sessionId)
      if (!session) throw sessionGone()
      if (session.answered) throw alreadyAnswered()
      const a = check(row.type)
      const { n } = this.db.prepare('SELECT COUNT(*) AS n FROM responses WHERE study_id = ?').get(id) as { n: number }
      if (n >= this.options.maxResponsesPerStudy) throw new HttpError(409, 'full', 'This study has all the answers it can hold.')

      const variants = this.variants(id)
      let label = session.label
      // A preference answer is "the first" or "the second" one shown; turn that back into A or B.
      if (a.choice === 1) label = variants.find((v) => v.label !== session.label)!.label
      const box = target(variants.find((v) => v.label === label)!)
      const hit = a.point && box ? Number(isHit(a.point, box)) : null

      const responseId = newId()
      this.db
        .prepare('INSERT INTO responses (id, study_id, label, kind, x, y, hit, answer, time_ms, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .run(responseId, id, label, a.kind, a.point?.x ?? null, a.point?.y ?? null, hit, a.answer, a.timeMs, this.now())
      this.db.prepare('UPDATE sessions SET answered = 1, response_id = ? WHERE id = ?').run(responseId, sessionId)
    })
  }

  /** The follow-up is optional, sent after the main answer, and can be given once. */
  followUp(id: string, sessionId: string, answer: string): void {
    const row = this.study(id)
    const session = this.session(id, sessionId)
    if (!session?.response_id) throw sessionGone()
    if (!row.follow_up_question) throw new HttpError(400, 'invalid', 'This study has no follow-up question.')
    const { changes } = this.db
      .prepare('UPDATE responses SET follow_up = ? WHERE id = ? AND follow_up IS NULL')
      .run(answer, session.response_id)
    if (!changes) throw alreadyAnswered()
  }

  // ---------- screenshots ----------

  image(imageId: string): { mime: string; file: string } | null {
    const row = this.db.prepare('SELECT mime FROM variants WHERE image_id = ?').get(imageId) as { mime: string } | undefined
    return row ? { mime: row.mime, file: this.imagePath(imageId) } : null
  }

  private imagePath(imageId: string): string {
    return path.join(this.imagesDir, imageId)
  }

  // ---------- housekeeping ----------

  /** Forget old tester sessions. Their answers stay; only the link between page and answer goes. */
  sweep(): void {
    this.db.prepare('DELETE FROM sessions WHERE created_at < ?').run(this.now() - SESSION_LIFE_MS)
  }

  /** Remove files left behind if the server stopped halfway through saving a study. */
  private removeStrayImages(): void {
    const known = new Set((this.db.prepare('SELECT image_id FROM variants').all() as { image_id: string }[]).map((r) => r.image_id))
    for (const name of fs.readdirSync(this.imagesDir)) {
      if (!known.has(name)) fs.rmSync(path.join(this.imagesDir, name), { force: true })
    }
  }
}

const imageUrl = (v: VariantRow) => `api/images/${v.image_id}`
const alreadyAnswered = () => new HttpError(409, 'already_answered', 'You have already answered. Thank you!')
const sessionGone = () => new HttpError(404, 'session_gone', 'This page has been open too long. Please reload it.')

function target(v: VariantRow): NormRect | null {
  if (v.target_x === null || v.target_y === null || v.target_w === null || v.target_h === null) return null
  return { x: v.target_x, y: v.target_y, w: v.target_w, h: v.target_h }
}
