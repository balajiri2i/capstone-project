import { POST as registerHandler } from '@/app/api/auth/register/route'
import { POST as loginHandler } from '@/app/api/auth/login/route'
import { POST as logoutHandler } from '@/app/api/auth/logout/route'
import { GET as listArticlesHandler } from '@/app/api/articles/route'
import { resetDatabase, disconnect } from '../helpers/db'
import { makeRequest, readJson } from '../helpers/request'
import { __resetRateLimitForTests } from '@/lib/rate-limit'
import { signToken } from '@/lib/auth'
import { SignJWT } from 'jose'
import { prisma } from '@/lib/prisma'

beforeEach(async () => {
  await resetDatabase()
  __resetRateLimitForTests()
})
afterAll(async () => {
  await disconnect()
})

function getSetCookie(res: Response): string | null {
  return res.headers.get('set-cookie')
}

describe('cookie-based session', () => {
  it('login sets httpOnly session cookie', async () => {
    await registerHandler(
      makeRequest('POST', 'http://localhost/api/auth/register', {
        body: { email: 'cookie@test.local', password: 'password123' },
      }),
    )
    const res = await loginHandler(
      makeRequest('POST', 'http://localhost/api/auth/login', {
        body: { email: 'cookie@test.local', password: 'password123' },
      }),
    )
    expect(res.status).toBe(200)
    const cookieHeader = getSetCookie(res)
    expect(cookieHeader).toMatch(/teamwiki_session=/)
    expect(cookieHeader?.toLowerCase()).toContain('httponly')
    expect(cookieHeader?.toLowerCase()).toContain('samesite=lax')
  })

  it('logout clears the session cookie', async () => {
    const res = await logoutHandler()
    expect(res.status).toBe(204)
    const cookieHeader = getSetCookie(res)
    expect(cookieHeader).toMatch(/teamwiki_session=/)
    expect(cookieHeader?.toLowerCase()).toMatch(/max-age=0|expires=/)
  })

  it('register sets the session cookie', async () => {
    const res = await registerHandler(
      makeRequest('POST', 'http://localhost/api/auth/register', {
        body: { email: 'reg@test.local', password: 'password123' },
      }),
    )
    expect(res.status).toBe(201)
    expect(getSetCookie(res)).toMatch(/teamwiki_session=/)
  })
})

describe('rate limiting', () => {
  it('returns 429 after 10 login attempts in the same window', async () => {
    await registerHandler(
      makeRequest('POST', 'http://localhost/api/auth/register', {
        body: { email: 'rl@test.local', password: 'password123' },
      }),
    )
    __resetRateLimitForTests()

    const headers = { 'x-forwarded-for': '203.0.113.42' }
    let lastStatus = 0
    for (let i = 0; i < 11; i++) {
      const res = await loginHandler(
        makeRequest('POST', 'http://localhost/api/auth/login', {
          headers,
          body: { email: 'rl@test.local', password: 'wrong-on-purpose' },
        }),
      )
      lastStatus = res.status
    }
    expect(lastStatus).toBe(429)
  })

  it('different IPs have independent rate limit buckets', async () => {
    await registerHandler(
      makeRequest('POST', 'http://localhost/api/auth/register', {
        body: { email: 'rl2@test.local', password: 'password123' },
      }),
    )
    __resetRateLimitForTests()

    for (let i = 0; i < 10; i++) {
      await loginHandler(
        makeRequest('POST', 'http://localhost/api/auth/login', {
          headers: { 'x-forwarded-for': '198.51.100.1' },
          body: { email: 'rl2@test.local', password: 'wrong' },
        }),
      )
    }
    const otherIp = await loginHandler(
      makeRequest('POST', 'http://localhost/api/auth/login', {
        headers: { 'x-forwarded-for': '198.51.100.2' },
        body: { email: 'rl2@test.local', password: 'password123' },
      }),
    )
    expect(otherIp.status).toBe(200)
  })
})

describe('token validation edge cases (via list articles handler)', () => {
  async function makeExpiredToken(userId: string): Promise<string> {
    const secret = new TextEncoder().encode(process.env.JWT_SECRET ?? '')
    return new SignJWT({ email: 'e@test.local', role: 'VIEWER' })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(userId)
      .setIssuedAt(Math.floor(Date.now() / 1000) - 7 * 24 * 60 * 60)
      .setExpirationTime(Math.floor(Date.now() / 1000) - 60)
      .sign(secret)
  }

  it('expired token → 401', async () => {
    const user = await prisma.user.create({
      data: { email: 'exp@test.local', passwordHash: 'x', role: 'VIEWER' },
    })
    const token = await makeExpiredToken(user.id)
    const res = await listArticlesHandler(
      makeRequest('GET', 'http://localhost/api/articles', {
        headers: { Authorization: `Bearer ${token}` },
      }),
    )
    expect(res.status).toBe(401)
  })

  it('malformed bearer → 401', async () => {
    const res = await listArticlesHandler(
      makeRequest('GET', 'http://localhost/api/articles', {
        headers: { Authorization: 'NotBearer abcdef' },
      }),
    )
    expect(res.status).toBe(401)
  })

  it('garbage token → 401', async () => {
    const res = await listArticlesHandler(
      makeRequest('GET', 'http://localhost/api/articles', {
        headers: { Authorization: 'Bearer not.a.real.jwt' },
      }),
    )
    expect(res.status).toBe(401)
  })

  it('valid signed token → 200', async () => {
    const user = await prisma.user.create({
      data: { email: 'ok@test.local', passwordHash: 'x', role: 'VIEWER' },
    })
    const token = await signToken({
      sub: user.id,
      email: user.email,
      role: 'VIEWER',
    })
    const res = await listArticlesHandler(
      makeRequest('GET', 'http://localhost/api/articles', {
        headers: { Authorization: `Bearer ${token}` },
      }),
    )
    expect(res.status).toBe(200)
  })
})
