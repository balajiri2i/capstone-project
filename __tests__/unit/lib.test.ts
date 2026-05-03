// Unit tests for pure lib/ functions — no DB, no network

// ─── diff ────────────────────────────────────────────────────────────────────
import { createRevisionDiff } from '@/lib/diff'

describe('createRevisionDiff', () => {
  it('returns empty string when prev === next (identical content)', () => {
    const content = '# Hello\n\nSame text.'
    expect(createRevisionDiff(content, content)).toBe('')
  })

  it('returns a unified diff string for different content', () => {
    const prev = 'line one\nline two\n'
    const next = 'line one\nline TWO\n'
    const diff = createRevisionDiff(prev, next)
    expect(diff).toContain('-line two')
    expect(diff).toContain('+line TWO')
    expect(diff.startsWith('Index:')).toBe(true)
  })

  it('handles empty prev (first revision scenario)', () => {
    const diff = createRevisionDiff('', 'new content')
    expect(diff).toContain('+new content')
  })

  it('handles empty next (clearing content)', () => {
    const diff = createRevisionDiff('old content', '')
    expect(diff).toContain('-old content')
  })
})

// ─── auth ────────────────────────────────────────────────────────────────────
import { hashPassword, verifyPassword, signToken, verifyToken, AuthError } from '@/lib/auth'

describe('auth utilities', () => {
  describe('hashPassword / verifyPassword', () => {
    it('hashes password and verifies correctly', async () => {
      const hash = await hashPassword('my-secret-pass')
      expect(hash).not.toBe('my-secret-pass')
      await expect(verifyPassword('my-secret-pass', hash)).resolves.toBe(true)
    })

    it('returns false for wrong password', async () => {
      const hash = await hashPassword('correct')
      await expect(verifyPassword('wrong', hash)).resolves.toBe(false)
    })
  })

  describe('signToken / verifyToken', () => {
    it('round-trips payload correctly', async () => {
      const payload = { sub: 'user-123', email: 'test@test.local', role: 'EDITOR' as const }
      const token = await signToken(payload)
      const decoded = await verifyToken(token)
      expect(decoded.sub).toBe('user-123')
      expect(decoded.email).toBe('test@test.local')
      expect(decoded.role).toBe('EDITOR')
    })

    it('throws AuthError for a tampered token', async () => {
      const token = await signToken({ sub: 'u1', email: 'a@b.com', role: 'VIEWER' })
      const tampered = token.slice(0, -4) + 'XXXX'
      await expect(verifyToken(tampered)).rejects.toThrow(AuthError)
    })

    it('throws AuthError for a garbage string', async () => {
      await expect(verifyToken('not.a.jwt')).rejects.toThrow(AuthError)
    })

    it('throws AuthError for an expired token', async () => {
      const { SignJWT } = await import('jose')
      const secret = new TextEncoder().encode(process.env.JWT_SECRET ?? '')
      const expired = await new SignJWT({ email: 'a@b.com', role: 'VIEWER' })
        .setProtectedHeader({ alg: 'HS256' })
        .setSubject('u1')
        .setExpirationTime(Math.floor(Date.now() / 1000) - 60)
        .sign(secret)
      await expect(verifyToken(expired)).rejects.toThrow(AuthError)
    })
  })

  describe('BCRYPT_COST env var', () => {
    it('defaults to 12 when BCRYPT_COST is not set', async () => {
      const prev = process.env.BCRYPT_COST
      delete process.env.BCRYPT_COST
      const hash = await hashPassword('test')
      expect(hash).toMatch(/^\$2[ab]\$12\$/)
      if (prev !== undefined) process.env.BCRYPT_COST = prev
    })

    it('uses BCRYPT_COST=4 from env when set', async () => {
      const prev = process.env.BCRYPT_COST
      process.env.BCRYPT_COST = '4'
      const hash = await hashPassword('test')
      expect(hash).toMatch(/^\$2[ab]\$04\$/)
      if (prev !== undefined) process.env.BCRYPT_COST = prev
      else delete process.env.BCRYPT_COST
    })

    it('falls back to cost 12 for non-numeric BCRYPT_COST', async () => {
      process.env.BCRYPT_COST = 'banana'
      const hash = await hashPassword('test')
      expect(hash).toMatch(/^\$2[ab]\$12\$/)
      delete process.env.BCRYPT_COST
    })
  })

  describe('requireAuth', () => {
    it('throws UNAUTHENTICATED when Authorization header is absent', async () => {
      const { requireAuth } = await import('@/lib/auth')
      const req = new Request('http://localhost/api/test')
      await expect(requireAuth(req)).rejects.toMatchObject({ code: 'UNAUTHENTICATED' })
    })

    it('throws FORBIDDEN when role is insufficient', async () => {
      const { requireAuth } = await import('@/lib/auth')
      const token = await signToken({ sub: 'u1', email: 'a@b.com', role: 'VIEWER' })
      const req = new Request('http://localhost/api/test', {
        headers: { Authorization: `Bearer ${token}` },
      })
      await expect(requireAuth(req, 'EDITOR')).rejects.toMatchObject({ code: 'FORBIDDEN' })
    })

    it('passes when role meets minRole', async () => {
      const { requireAuth } = await import('@/lib/auth')
      const token = await signToken({ sub: 'u1', email: 'a@b.com', role: 'ADMIN' })
      const req = new Request('http://localhost/api/test', {
        headers: { Authorization: `Bearer ${token}` },
      })
      await expect(requireAuth(req, 'EDITOR')).resolves.toMatchObject({ role: 'ADMIN' })
    })
  })
})

// ─── rate-limit ───────────────────────────────────────────────────────────────
import { checkRateLimit, getRequestIp, __resetRateLimitForTests } from '@/lib/rate-limit'

describe('rate-limit', () => {
  beforeEach(() => __resetRateLimitForTests())

  it('allows first request', () => {
    const result = checkRateLimit('test:1.2.3.4', { limit: 5, windowMs: 60_000 })
    expect(result.allowed).toBe(true)
  })

  it('blocks after limit is reached', () => {
    for (let i = 0; i < 5; i++) {
      checkRateLimit('test:1.2.3.4', { limit: 5, windowMs: 60_000 })
    }
    const result = checkRateLimit('test:1.2.3.4', { limit: 5, windowMs: 60_000 })
    expect(result.allowed).toBe(false)
    expect(result.retryAfterSeconds).toBeGreaterThan(0)
  })

  it('resets after the window expires', () => {
    const realNow = Date.now
    const start = realNow()
    Date.now = () => start

    for (let i = 0; i < 5; i++) {
      checkRateLimit('test:reset-mock', { limit: 5, windowMs: 60_000 })
    }
    expect(checkRateLimit('test:reset-mock', { limit: 5, windowMs: 60_000 }).allowed).toBe(false)

    Date.now = () => start + 61_000
    expect(checkRateLimit('test:reset-mock', { limit: 5, windowMs: 60_000 }).allowed).toBe(true)

    Date.now = realNow
  })

  it('uses different buckets for different keys', () => {
    for (let i = 0; i < 5; i++) checkRateLimit('a', { limit: 5, windowMs: 60_000 })
    expect(checkRateLimit('a', { limit: 5, windowMs: 60_000 }).allowed).toBe(false)
    expect(checkRateLimit('b', { limit: 5, windowMs: 60_000 }).allowed).toBe(true)
  })

  describe('getRequestIp', () => {
    it('reads x-forwarded-for', () => {
      const req = new Request('http://localhost', {
        headers: { 'x-forwarded-for': '10.0.0.1, 10.0.0.2' },
      })
      expect(getRequestIp(req)).toBe('10.0.0.1')
    })

    it('falls back to x-real-ip', () => {
      const req = new Request('http://localhost', {
        headers: { 'x-real-ip': '10.0.0.3' },
      })
      expect(getRequestIp(req)).toBe('10.0.0.3')
    })

    it('returns "unknown" when no IP header present', () => {
      const req = new Request('http://localhost')
      expect(getRequestIp(req)).toBe('unknown')
    })
  })
})

// ─── api-errors ───────────────────────────────────────────────────────────────
import { handleApiError, NotFoundError, ConflictError } from '@/lib/api-errors'

describe('handleApiError', () => {
  it('maps NotFoundError → 404', async () => {
    const res = handleApiError(new NotFoundError('not there'))
    expect(res.status).toBe(404)
    const body = await res.json()
    expect(body.error).toBe('NOT_FOUND')
  })

  it('maps ConflictError → 409', async () => {
    const res = handleApiError(new ConflictError('duplicate'))
    expect(res.status).toBe(409)
  })

  it('maps unknown error → 500', async () => {
    const res = handleApiError(new Error('oops'))
    expect(res.status).toBe(500)
  })

  it('maps ZodError → 422 with details', async () => {
    const { z } = await import('zod')
    const schema = z.object({ name: z.string().min(1) })
    const result = schema.safeParse({ name: '' })
    if (result.success) throw new Error('expected failure')
    const res = handleApiError(result.error)
    expect(res.status).toBe(422)
    const body = await res.json()
    expect(body.details).toBeDefined()
  })
})
