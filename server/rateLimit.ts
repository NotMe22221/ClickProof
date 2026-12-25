import { createHmac, randomBytes } from 'node:crypto'
import { isIPv4, isIPv6 } from 'node:net'

export interface Limit {
  max: number
  windowMs: number
}

/**
 * Counts requests per visitor in memory only. Visitors are keyed by a scrambled address whose
 * secret changes at every start, so no address is ever written down.
 */
export class RateLimiter {
  private readonly secret = randomBytes(32)
  private readonly hits = new Map<string, { count: number; resetAt: number }>()
  private readonly now: () => number

  constructor(now: () => number = Date.now) {
    this.now = now
  }

  /** Returns 0 if allowed, otherwise how many seconds to wait. */
  check(bucket: string, address: string, limit: Limit): number {
    const now = this.now()
    const key = createHmac('sha256', this.secret).update(`${bucket}|${network(address)}`).digest('base64')
    const entry = this.hits.get(key)
    if (!entry || entry.resetAt <= now) {
      this.hits.set(key, { count: 1, resetAt: now + limit.windowMs })
      return 0
    }
    entry.count++
    return entry.count <= limit.max ? 0 : Math.ceil((entry.resetAt - now) / 1000)
  }

  /** Forget visitors whose window is over. */
  sweep(): void {
    const now = this.now()
    for (const [key, entry] of this.hits) if (entry.resetAt <= now) this.hits.delete(key)
  }

  get size(): number {
    return this.hits.size
  }
}

/** One home or phone gets a whole /64 of IPv6 addresses, so those count as one visitor. */
export function network(address: string): string {
  const plain = address.replace(/^::ffff:(?=\d+\.)/i, '').replace(/%.*$/, '')
  if (isIPv4(plain) || !isIPv6(plain)) return plain
  const [head, tail] = plain.toLowerCase().split('::')
  const left = head ? head.split(':') : []
  const right = tail ? tail.split(':') : []
  const full = tail === undefined ? left : [...left, ...Array<string>(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right]
  return full.slice(0, 4).map((part) => part.replace(/^0+(?=.)/, '')).join(':')
}

/**
 * The visitor's address. X-Forwarded-For can be faked, so it is read only when the owner says how many
 * proxies they run, and then only the entry the outermost of those proxies added.
 */
export function clientAddress(socketAddress: string | undefined, forwardedFor: string | undefined, trustProxy: number): string {
  const direct = socketAddress ?? 'unknown'
  if (trustProxy < 1 || !forwardedFor) return direct
  const chain = forwardedFor.split(',').map((s) => s.trim()).filter(Boolean)
  return chain[Math.max(0, chain.length - trustProxy)] ?? direct
}
