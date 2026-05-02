import { POST as registerHandler } from '@/app/api/auth/register/route'
import { POST as loginHandler } from '@/app/api/auth/login/route'
import { resetDatabase, disconnect } from '../helpers/db'
import { makeRequest, readJson } from '../helpers/request'
import { prisma } from '@/lib/prisma'

describe('POST /api/auth/register', () => {
  beforeEach(async () => {
    await resetDatabase()
  })
  afterAll(async () => {
    await disconnect()
  })

  it('creates a user with VIEWER role and returns a token', async () => {
    const req = makeRequest('POST', 'http://localhost/api/auth/register', {
      body: { email: 'new@test.local', password: 'password123' },
    })
    const res = await registerHandler(req)
    expect(res.status).toBe(201)
    const body = await readJson<{ token: string; user: { id: string; email: string; role: string } }>(res)
    expect(body.token).toMatch(/.+\..+\..+/)
    expect(body.user.email).toBe('new@test.local')
    expect(body.user.role).toBe('VIEWER')
    expect((body.user as Record<string, unknown>).passwordHash).toBeUndefined()
  })

  it('returns 409 on duplicate email', async () => {
    await prisma.user.create({
      data: { email: 'dup@test.local', passwordHash: 'x', role: 'VIEWER' },
    })
    const req = makeRequest('POST', 'http://localhost/api/auth/register', {
      body: { email: 'dup@test.local', password: 'password123' },
    })
    const res = await registerHandler(req)
    expect(res.status).toBe(409)
  })

  it('returns 422 on short password', async () => {
    const req = makeRequest('POST', 'http://localhost/api/auth/register', {
      body: { email: 'short@test.local', password: 'short' },
    })
    const res = await registerHandler(req)
    expect(res.status).toBe(422)
  })

  it('returns 422 on invalid email', async () => {
    const req = makeRequest('POST', 'http://localhost/api/auth/register', {
      body: { email: 'not-an-email', password: 'password123' },
    })
    const res = await registerHandler(req)
    expect(res.status).toBe(422)
  })
})

describe('POST /api/auth/login', () => {
  beforeEach(async () => {
    await resetDatabase()
  })
  afterAll(async () => {
    await disconnect()
  })

  it('returns 200 + token for valid credentials', async () => {
    const reg = await registerHandler(
      makeRequest('POST', 'http://localhost/api/auth/register', {
        body: { email: 'login@test.local', password: 'password123' },
      }),
    )
    expect(reg.status).toBe(201)

    const res = await loginHandler(
      makeRequest('POST', 'http://localhost/api/auth/login', {
        body: { email: 'login@test.local', password: 'password123' },
      }),
    )
    expect(res.status).toBe(200)
    const body = await readJson<{ token: string }>(res)
    expect(body.token).toMatch(/.+\..+\..+/)
  })

  it('returns 401 for wrong password', async () => {
    await registerHandler(
      makeRequest('POST', 'http://localhost/api/auth/register', {
        body: { email: 'wrong@test.local', password: 'password123' },
      }),
    )
    const res = await loginHandler(
      makeRequest('POST', 'http://localhost/api/auth/login', {
        body: { email: 'wrong@test.local', password: 'NOT-IT' },
      }),
    )
    expect(res.status).toBe(401)
  })

  it('returns 401 for unknown email', async () => {
    const res = await loginHandler(
      makeRequest('POST', 'http://localhost/api/auth/login', {
        body: { email: 'nobody@test.local', password: 'password123' },
      }),
    )
    expect(res.status).toBe(401)
  })
})
