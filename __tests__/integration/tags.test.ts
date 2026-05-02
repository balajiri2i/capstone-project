import { GET as listGet, POST as listPost } from '@/app/api/tags/route'
import { DELETE as detailDelete } from '@/app/api/tags/[id]/route'
import { resetDatabase, disconnect } from '../helpers/db'
import { createUserAndToken, authHeader } from '../helpers/auth'
import { makeRequest, readJson } from '../helpers/request'
import { prisma } from '@/lib/prisma'

beforeEach(async () => {
  await resetDatabase()
})
afterAll(async () => {
  await disconnect()
})

describe('GET /api/tags', () => {
  it('requires auth', async () => {
    const res = await listGet(makeRequest('GET', 'http://localhost/api/tags'))
    expect(res.status).toBe(401)
  })

  it('lists all tags', async () => {
    const viewer = await createUserAndToken('VIEWER')
    await prisma.tag.createMany({ data: [{ name: 'a' }, { name: 'b' }] })
    const res = await listGet(
      makeRequest('GET', 'http://localhost/api/tags', { headers: authHeader(viewer.token) }),
    )
    expect(res.status).toBe(200)
    const body = await readJson<{ data: Array<{ name: string }> }>(res)
    expect(body.data.length).toBe(2)
  })
})

describe('POST /api/tags', () => {
  it('VIEWER cannot create (403)', async () => {
    const viewer = await createUserAndToken('VIEWER')
    const res = await listPost(
      makeRequest('POST', 'http://localhost/api/tags', {
        headers: authHeader(viewer.token),
        body: { name: 'new-tag' },
      }),
    )
    expect(res.status).toBe(403)
  })

  it('EDITOR creates a new tag (201)', async () => {
    const editor = await createUserAndToken('EDITOR')
    const res = await listPost(
      makeRequest('POST', 'http://localhost/api/tags', {
        headers: authHeader(editor.token),
        body: { name: 'new-tag' },
      }),
    )
    expect(res.status).toBe(201)
  })

  it('returns existing tag on duplicate (200, idempotent)', async () => {
    const editor = await createUserAndToken('EDITOR')
    await prisma.tag.create({ data: { name: 'docs' } })
    const res = await listPost(
      makeRequest('POST', 'http://localhost/api/tags', {
        headers: authHeader(editor.token),
        body: { name: 'docs' },
      }),
    )
    expect(res.status).toBe(200)
    const count = await prisma.tag.count()
    expect(count).toBe(1)
  })

  it('returns existing tag on case-insensitive duplicate', async () => {
    const editor = await createUserAndToken('EDITOR')
    await prisma.tag.create({ data: { name: 'docs' } })
    const res = await listPost(
      makeRequest('POST', 'http://localhost/api/tags', {
        headers: authHeader(editor.token),
        body: { name: 'DOCS' },
      }),
    )
    expect(res.status).toBe(200)
    const count = await prisma.tag.count()
    expect(count).toBe(1)
  })
})

describe('DELETE /api/tags/:id', () => {
  it('non-ADMIN gets 403', async () => {
    const editor = await createUserAndToken('EDITOR')
    const tag = await prisma.tag.create({ data: { name: 'doomed' } })
    const res = await detailDelete(
      makeRequest('DELETE', `http://localhost/api/tags/${tag.id}`, {
        headers: authHeader(editor.token),
      }),
      { params: Promise.resolve({ id: tag.id }) },
    )
    expect(res.status).toBe(403)
  })

  it('ADMIN deletes tag (204)', async () => {
    const admin = await createUserAndToken('ADMIN')
    const tag = await prisma.tag.create({ data: { name: 'doomed' } })
    const res = await detailDelete(
      makeRequest('DELETE', `http://localhost/api/tags/${tag.id}`, {
        headers: authHeader(admin.token),
      }),
      { params: Promise.resolve({ id: tag.id }) },
    )
    expect(res.status).toBe(204)
    const count = await prisma.tag.count()
    expect(count).toBe(0)
  })

  it('returns 404 for unknown id', async () => {
    const admin = await createUserAndToken('ADMIN')
    const res = await detailDelete(
      makeRequest('DELETE', 'http://localhost/api/tags/zzz', {
        headers: authHeader(admin.token),
      }),
      { params: Promise.resolve({ id: 'zzz-not-real' }) },
    )
    expect(res.status).toBe(404)
  })
})
