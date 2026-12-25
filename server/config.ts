import path from 'node:path'

export interface Config {
  port: number
  host: string
  /** Holds the database and the uploaded screenshots. Back this folder up. */
  dataDir: string
  /** The built website. */
  distDir: string
  /** If set, publishing a study needs this code. Leave empty to let anyone who can open the site publish. */
  publishCode: string
  /** How many reverse proxies you run in front of the server (0 = none). */
  trustProxy: number
  maxImageBytes: number
  /** Publishing stops once stored screenshots reach this size. */
  maxStorageBytes: number
  maxResponsesPerStudy: number
}

const MB = 1024 * 1024
const root = path.resolve(import.meta.dirname, '..')

function wholeNumber(name: string, raw: string | undefined, fallback: number, min: number, max: number): number {
  if (raw === undefined || raw.trim() === '') return fallback
  const n = Number(raw)
  if (!Number.isInteger(n) || n < min || n > max) throw new Error(`${name} must be a whole number from ${min} to ${max}.`)
  return n
}

export function readConfig(env: Record<string, string | undefined> = process.env): Config {
  return {
    port: wholeNumber('PORT', env.PORT, 3000, 0, 65535),
    host: env.HOST || '0.0.0.0',
    dataDir: path.resolve(env.DATA_DIR || path.join(root, 'data')),
    distDir: path.join(root, 'dist'),
    publishCode: env.PUBLISH_CODE ?? '',
    trustProxy: wholeNumber('TRUST_PROXY', env.TRUST_PROXY, 0, 0, 10),
    maxImageBytes: wholeNumber('MAX_IMAGE_MB', env.MAX_IMAGE_MB, 8, 1, 50) * MB,
    maxStorageBytes: wholeNumber('MAX_STORAGE_MB', env.MAX_STORAGE_MB, 2000, 1, 1_000_000) * MB,
    maxResponsesPerStudy: wholeNumber('MAX_RESPONSES', env.MAX_RESPONSES, 2000, 1, 1_000_000),
  }
}
