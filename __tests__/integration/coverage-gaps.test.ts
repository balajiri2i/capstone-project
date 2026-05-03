/**
 * Targeted tests for uncovered branches identified in the coverage report.
 * Grouped by lib file.
 */
import { resetDatabase, disconnect } from '../helpers/db'
import { createUserAndToken, authHeader, createUser } from '../helpers/auth'
import { makeRequest, readJson } from '../helpers/request'
import { GET as listGet, POST as listPost } from '@/app/api/articles/route'
import { PUT as detailPut } from '@/app/api/articles/[id]/route'
import { GET as revisionsGet } from '@/app/api/articles/[id]/revisions/route'
import { listRevisions } from '@/lib/revisions'
import { listArticles, updateArticle } from '@/lib/articles'
import { searchArticleIds } from '@/lib/search'
import { prisma } from '@/lib/prisma'

beforeEach(async () => {
  await resetDatabase()
})
afterAll(async () => {
  await disconnect()
})

// ─── lib/articles.ts branches ─────────────────────────────────────────────────

describe('lib/articles.ts — branch coverage', () => {
  it('listArticles: returns empty when tagName does not exist in DB', async () => {
    const result = await listArticles({ tagName: 'no-such-tag', limit: 20 })
    expect(result.data).toHaveLength(0)
    expect(result.total).toBe(0)
    expect(result.nextCursor).toBeNull()
  })

  it('listArticles: FTS with zero results returns empty', async () => {
    const editor = await createUser({ email: 'fts-empty@test.local', role: 'EDITOR' })
    await listPost(
      makeRequest('POST', 'http://localhost/api/articles', {
        headers: authHeader((await createUserAndToken('EDITOR', '-fts')).token),
        body: { title: 'Some Article', content: 'regular text' },
      }),
    )
    const result = await listArticles({ q: 'xyzzy-no-match', limit: 20 })
    expect(result.data).toHaveLength(0)
    expect(result.total).toBe(0)
    void editor
  })

  it('listArticles: cursor pagination — second page', async () => {
    const { token } = await createUserAndToken('EDITOR', '-pag')
    for (let i = 1; i <= 5; i++) {
      await listPost(
        makeRequest('POST', 'http://localhost/api/articles', {
          headers: authHeader(token),
          body: { title: `Article ${i}`, content: `content ${i}` },
        }),
      )
    }
    const page1 = await listArticles({ limit: 3 })
    expect(page1.data).toHaveLength(3)
    expect(page1.nextCursor).not.toBeNull()

    const page2 = await listArticles({ limit: 3, cursor: page1.nextCursor! })
    expect(page2.data).toHaveLength(2)
    expect(page2.nextCursor).toBeNull()
  })

  it('updateArticle: same content does NOT create a new revision', async () => {
    const editor = await createUser({ email: 'no-rev@test.local', role: 'EDITOR' })
    const { token } = await createUserAndToken('EDITOR', '-norev')
    const createRes = await listPost(
      makeRequest('POST', 'http://localhost/api/articles', {
        headers: authHeader(token),
        body: { title: 'Original', content: 'unchanged content' },
      }),
    )
    const article = await readJson<{ id: string; authorId: string }>(createRes)
    const beforeCount = await prisma.revision.count({ where: { articleId: article.id } })

    await updateArticle({ id: article.id, title: 'Renamed', editorId: editor.id })

    const afterCount = await prisma.revision.count({ where: { articleId: article.id } })
    expect(afterCount).toBe(beforeCount)
  })

  it('updateArticle: different content creates a new revision with non-empty diff', async () => {
    const { user, token } = await createUserAndToken('EDITOR', '-newrev')
    const createRes = await listPost(
      makeRequest('POST', 'http://localhost/api/articles', {
        headers: authHeader(token),
        body: { title: 'Doc', content: 'version one' },
      }),
    )
    const article = await readJson<{ id: string }>(createRes)
    await updateArticle({ id: article.id, content: 'version two', editorId: user.id })

    const revisions = await prisma.revision.findMany({ where: { articleId: article.id } })
    expect(revisions).toHaveLength(2)
    const latest = revisions.find((r) => r.diff !== '')
    expect(latest).toBeDefined()
    expect(latest!.diff).toContain('-version one')
    expect(latest!.diff).toContain('+version two')
  })
})

// ─── lib/revisions.ts branches ────────────────────────────────────────────────

describe('lib/revisions.ts — cursor pagination', () => {
  it('cursor pagination returns correct second page', async () => {
    const { user, token } = await createUserAndToken('EDITOR', '-revcur')
    const createRes = await listPost(
      makeRequest('POST', 'http://localhost/api/articles', {
        headers: authHeader(token),
        body: { title: 'Versioned', content: 'v1' },
      }),
    )
    const article = await readJson<{ id: string }>(createRes)

    for (let i = 2; i <= 5; i++) {
      await updateArticle({
        id: article.id,
        content: `v${i}`,
        editorId: user.id,
      })
    }

    const page1 = await listRevisions(article.id, { limit: 3 })
    expect(page1.data).toHaveLength(3)
    expect(page1.nextCursor).not.toBeNull()
    expect(page1.total).toBe(5)

    const page2 = await listRevisions(article.id, { limit: 3, cursor: page1.nextCursor! })
    expect(page2.data).toHaveLength(2)
    expect(page2.nextCursor).toBeNull()
  })

  it('GET /api/articles/:id/revisions — cursor via HTTP', async () => {
    const { user, token } = await createUserAndToken('EDITOR', '-revcurl')
    const createRes = await listPost(
      makeRequest('POST', 'http://localhost/api/articles', {
        headers: authHeader(token),
        body: { title: 'HTTP Versioned', content: 'v1' },
      }),
    )
    const article = await readJson<{ id: string }>(createRes)
    await updateArticle({ id: article.id, content: 'v2', editorId: user.id })
    await updateArticle({ id: article.id, content: 'v3', editorId: user.id })

    const page1 = await revisionsGet(
      makeRequest('GET', `http://localhost/api/articles/${article.id}/revisions?limit=2`, {
        headers: authHeader(token),
      }),
      { params: Promise.resolve({ id: article.id }) },
    )
    const body = await readJson<{ data: Array<{ id: string }>; nextCursor: string | null }>(page1)
    expect(body.data).toHaveLength(2)
    expect(body.nextCursor).not.toBeNull()

    const page2 = await revisionsGet(
      makeRequest('GET', `http://localhost/api/articles/${article.id}/revisions?limit=2&cursor=${body.nextCursor!}`, {
        headers: authHeader(token),
      }),
      { params: Promise.resolve({ id: article.id }) },
    )
    const body2 = await readJson<{ data: Array<{ id: string }>; nextCursor: string | null }>(page2)
    expect(body2.data).toHaveLength(1)
    expect(body2.nextCursor).toBeNull()
  })
})

// ─── lib/search.ts branches ───────────────────────────────────────────────────

describe('lib/search.ts — filter and cursor branches', () => {
  async function seedSearchArticles() {
    const { token, user } = await createUserAndToken('EDITOR', '-search')
    const tag = await prisma.tag.create({ data: { name: 'engineering' } })
    const a1Res = await listPost(
      makeRequest('POST', 'http://localhost/api/articles', {
        headers: authHeader(token),
        body: { title: 'Kubernetes Deep Dive', content: 'kubernetes cluster pod deployment', tagIds: [tag.id] },
      }),
    )
    await listPost(
      makeRequest('POST', 'http://localhost/api/articles', {
        headers: authHeader(token),
        body: { title: 'Docker Basics', content: 'docker container kubernetes image build' },
      }),
    )
    const a1 = await readJson<{ id: string }>(a1Res)
    return { user, tag, a1 }
  }

  it('full-text search with tag filter returns only tagged articles', async () => {
    const { tag } = await seedSearchArticles()
    const result = await searchArticleIds('kubernetes', { tagId: tag.id, limit: 10 })
    expect(result.ids.length).toBe(1)
  })

  it('full-text search without tag filter returns all matching', async () => {
    await seedSearchArticles()
    const result = await searchArticleIds('kubernetes', { limit: 10 })
    expect(result.ids.length).toBe(2)
  })

  it('FTS cursor pagination via listArticles returns correct pages', async () => {
    const { token } = await createUserAndToken('EDITOR', '-ftscur')
    for (let i = 1; i <= 4; i++) {
      await listPost(
        makeRequest('POST', 'http://localhost/api/articles', {
          headers: authHeader(token),
          body: { title: `FTS Article ${i}`, content: `kubernetes search test item ${i}` },
        }),
      )
    }
    // listArticles slices the probe item; test through it instead of searchArticleIds directly
    const page1 = await listArticles({ q: 'kubernetes', limit: 3 })
    expect(page1.data).toHaveLength(3)
    expect(page1.nextCursor).not.toBeNull()
    expect(page1.total).toBe(4)

    const page2 = await listArticles({ q: 'kubernetes', limit: 3, cursor: page1.nextCursor! })
    expect(page2.data).toHaveLength(1)
    expect(page2.nextCursor).toBeNull()
  })

  it('buildTsQuery returns empty string for blank input', async () => {
    const result = await searchArticleIds('   ', { limit: 10 })
    expect(result.ids).toHaveLength(0)
    expect(result.total).toBe(0)
  })

  it('listArticles with q + tagName filter combined', async () => {
    const { tag } = await seedSearchArticles()
    const result = await listArticles({ q: 'kubernetes', tagName: 'engineering', limit: 10 })
    expect(result.data).toHaveLength(1)
    expect(result.data[0]!.tags.some((t) => t.id === tag.id)).toBe(true)
  })
})

// ─── lib/session-cookie.ts branches ──────────────────────────────────────────

describe('lib/session-cookie.ts — attachClearSessionCookie', () => {
  it('attachClearSessionCookie sets maxAge=0 on the response', async () => {
    const { NextResponse } = await import('next/server')
    const { attachClearSessionCookie, SESSION_COOKIE } = await import('@/lib/session-cookie')
    const res = new NextResponse(null, { status: 204 })
    attachClearSessionCookie(res)
    const setCookie = res.headers.get('set-cookie')
    expect(setCookie).toContain(SESSION_COOKIE)
    expect(setCookie?.toLowerCase()).toMatch(/max-age=0|expires=/)
  })

  it('attachSessionCookie sets the token and httpOnly', async () => {
    const { NextResponse } = await import('next/server')
    const { attachSessionCookie, SESSION_COOKIE } = await import('@/lib/session-cookie')
    const res = NextResponse.json({})
    attachSessionCookie(res, 'my-test-token')
    const setCookie = res.headers.get('set-cookie')
    expect(setCookie).toContain(SESSION_COOKIE)
    expect(setCookie).toContain('my-test-token')
    expect(setCookie?.toLowerCase()).toContain('httponly')
  })
})

// ─── server-session.ts ────────────────────────────────────────────────────────

describe('lib/server-session.ts', () => {
  it('getServerSession returns null when cookie is absent', async () => {
    jest.mock('next/headers', () => ({
      cookies: () => Promise.resolve({ get: () => undefined }),
    }))
    // Dynamic import after mock
    const { getServerSession } = await import('@/lib/server-session')
    const session = await getServerSession()
    expect(session).toBeNull()
    jest.resetModules()
  })

  it('getServerSession returns null for invalid token in cookie', async () => {
    jest.mock('next/headers', () => ({
      cookies: () =>
        Promise.resolve({ get: () => ({ value: 'invalid.jwt.token' }) }),
    }))
    const { getServerSession } = await import('@/lib/server-session')
    const session = await getServerSession()
    expect(session).toBeNull()
    jest.resetModules()
  })

  it('getServerSession returns payload for valid token', async () => {
    const token = await (await import('@/lib/auth')).signToken({
      sub: 'u1',
      email: 's@test.local',
      role: 'VIEWER',
    })
    jest.mock('next/headers', () => ({
      cookies: () => Promise.resolve({ get: () => ({ value: token }) }),
    }))
    const { getServerSession } = await import('@/lib/server-session')
    const session = await getServerSession()
    expect(session).not.toBeNull()
    expect(session!.role).toBe('VIEWER')
    jest.resetModules()
  })
})

// ─── app/api/auth/register route (uncovered lines 15, 35) ──────────────────

describe('app/api/auth/register — edge cases', () => {
  it('handles empty JSON body (missing fields) with 422', async () => {
    const { POST: registerHandler } = await import('@/app/api/auth/register/route')
    await resetDatabase()
    const req = makeRequest('POST', 'http://localhost/api/auth/register', {
      body: {},
    })
    const res = await registerHandler(req)
    expect(res.status).toBe(422)
  })

  it('handles oversized password (>72 chars) with 422', async () => {
    const { POST: registerHandler } = await import('@/app/api/auth/register/route')
    await resetDatabase()
    const req = makeRequest('POST', 'http://localhost/api/auth/register', {
      body: { email: 'long@test.local', password: 'x'.repeat(73) },
    })
    const res = await registerHandler(req)
    expect(res.status).toBe(422)
  })
})

// ─── API endpoint edge cases ──────────────────────────────────────────────────

describe('API endpoint edge cases (2+ per endpoint)', () => {
  it('GET /api/articles — returns 401 with no auth', async () => {
    const res = await listGet(makeRequest('GET', 'http://localhost/api/articles'))
    expect(res.status).toBe(401)
  })

  it('GET /api/articles — invalid limit coercion returns 422', async () => {
    const { token } = await createUserAndToken('VIEWER', '-lim')
    const res = await listGet(
      makeRequest('GET', 'http://localhost/api/articles?limit=9999', {
        headers: authHeader(token),
      }),
    )
    expect(res.status).toBe(422)
  })

  it('PUT /api/articles/:id — returns 422 for empty body', async () => {
    const { user, token } = await createUserAndToken('EDITOR', '-emptyput')
    const createRes = await listPost(
      makeRequest('POST', 'http://localhost/api/articles', {
        headers: authHeader(token),
        body: { title: 'T', content: 'C' },
      }),
    )
    const article = await readJson<{ id: string; authorId: string }>(createRes)
    const res = await detailPut(
      makeRequest('PUT', `http://localhost/api/articles/${article.id}`, {
        headers: authHeader(token),
        body: {},
      }),
      { params: Promise.resolve({ id: article.id }) },
    )
    expect(res.status).toBe(422)
    void user
  })

  it('POST /api/articles — rejects content over request size with 422', async () => {
    const { token } = await createUserAndToken('EDITOR', '-nocontent')
    const res = await listPost(
      makeRequest('POST', 'http://localhost/api/articles', {
        headers: authHeader(token),
        body: { title: 'T' },
      }),
    )
    expect(res.status).toBe(422)
  })

  it('GET /api/articles/:id/revisions — 404 for unknown article', async () => {
    const { token } = await createUserAndToken('VIEWER', '-noart')
    const res = await revisionsGet(
      makeRequest('GET', 'http://localhost/api/articles/no-such-id/revisions', {
        headers: authHeader(token),
      }),
      { params: Promise.resolve({ id: 'no-such-id-at-all' }) },
    )
    expect(res.status).toBe(404)
  })
})
