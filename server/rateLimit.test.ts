import { describe, expect, it } from 'vitest'
import { RateLimiter, clientAddress, network } from './rateLimit.ts'

describe('rate limiter', () => {
  it('counts each visitor and each kind of request separately, then resets', () => {
    let now = 0
    const r = new RateLimiter(() => now)
    const limit = { max: 2, windowMs: 1000 }
    expect(r.check('a', '1.1.1.1', limit)).toBe(0)
    expect(r.check('a', '1.1.1.1', limit)).toBe(0)
    expect(r.check('a', '1.1.1.1', limit)).toBe(1)
    expect(r.check('b', '1.1.1.1', limit)).toBe(0)
    expect(r.check('a', '2.2.2.2', limit)).toBe(0)
    now = 1000
    expect(r.check('a', '1.1.1.1', limit)).toBe(0)
  })

  it('forgets old visitors and never holds a readable address', () => {
    let now = 0
    const r = new RateLimiter(() => now)
    r.check('a', '203.0.113.9', { max: 1, windowMs: 10 })
    expect(JSON.stringify([...(r as unknown as { hits: Map<string, unknown> }).hits])).not.toContain('203.0.113.9')
    now = 11
    r.sweep()
    expect(r.size).toBe(0)
  })
})

describe('visitor addresses', () => {
  it('treats one IPv6 network as one visitor', () => {
    expect(network('2001:db8:1:2:aaaa::1')).toBe(network('2001:db8:1:2::9'))
    expect(network('2001:db8:1:2::1')).not.toBe(network('2001:db8:1:3::1'))
    expect(network('::ffff:10.0.0.1')).toBe('10.0.0.1')
  })

  it('ignores X-Forwarded-For unless told about a proxy, and then reads only what that proxy added', () => {
    expect(clientAddress('10.0.0.1', '6.6.6.6', 0)).toBe('10.0.0.1')
    expect(clientAddress('10.0.0.1', 'faked, 7.7.7.7', 1)).toBe('7.7.7.7')
    expect(clientAddress('10.0.0.1', 'faked, 7.7.7.7, 10.0.0.2', 2)).toBe('7.7.7.7')
    expect(clientAddress('10.0.0.1', undefined, 1)).toBe('10.0.0.1')
  })
})
