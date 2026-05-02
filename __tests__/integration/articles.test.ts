import { GET as listGet, POST as listPost } from '@/app/api/articles/route'
import { GET as detailGet, PUT as detailPut, DELETE as detailDelete } from '@/app/api/articles/[id]/route'
import { GET as revisionsGet } from '@/app/api/articles/[id]/revisions/route'
import { POST as bulkPost } from '@/app/api/articles/bulk/route'
import { resetDatabase, disconnect } from '../helpers/db'
import { createUserAndToken, authHeader } from '../helpers/auth'
import { makeRequest, readJson } from '../helpers/request'
import { prisma } from '@/lib/prisma'

type ArticleResponse = {
  id: string
  title: string
  content: string
  authorId: string
  tags: Array<{ id: string; name: string }>
}

type Paginated<T> = { data: T[]; nextCursor: string | null; total: number }

beforeEach(async () => {
  await resetDatabase()
})
afterAll(async () => {
  await disconnect()
})

async function ctxWithSeedArticle() {
  const editor = await createUserAndToken('EDITOR')
  const admin = await createUserAndToken('ADMIN')
  const viewer = await createUserAndToken('VIEWER')
  const tag = await prisma.tag.create({ data: { name: 'runbook' } })
  const created = await listPost(
    makeRequest('POST', 'http://localhost/api/articles', {
      headers: authHeader(editor.token),
      body: { title: 'Test Article', content: 'kubernetes is complex', tagIds: [tag.id] },
    }),
  )
  const article = await readJson<ArticleResponse>(created)
  return { editor, admin, viewer, tag, article }
}

describe('GET /api/articles', () => {
  it('requires auth', async () => {
    const res = await listGet(makeRequest('GET', 'http://localhost/api/articles'))
    expect(res.status).toBe(401)
  })

  it('lists articles', async () => {
    const { viewer } = await ctxWithSeedArticle()
    const res = await listGet(
      makeRequest('GET', 'http://localhost/api/articles', { headers: authHeader(viewer.token) }),
    )
    expect(res.status).toBe(200)
    const body = await readJson<Paginated<ArticleResponse>>(res)
    expect(body.data.length).toBe(1)
    expect(body.total).toBe(1)
  })

  it('full-text searches by ?q=', async () => {
    const { viewer } = await ctxWithSeedArticle()
    const hit = await listGet(
      makeRequest('GET', 'http://localhost/api/articles?q=kubernetes', {
        headers: authHeader(viewer.token),
      }),
    )
    const hitBody = await readJson<Paginated<ArticleResponse>>(hit)
    expect(hitBody.data.length).toBe(1)

    const miss = await listGet(
      makeRequest('GET', 'http://localhost/api/articles?q=zzzznomatch', {
        headers: authHeader(viewer.token),
      }),
    )
    const missBody = await readJson<Paginated<ArticleResponse>>(miss)
    expect(missBody.data.length).toBe(0)
  })

  it('filters by tag name', async () => {
    const { viewer, tag } = await ctxWithSeedArticle()
    const res = await listGet(
      makeRequest('GET', `http://localhost/api/articles?tag=${tag.name}`, {
        headers: authHeader(viewer.token),
      }),
    )
    const body = await readJson<Paginated<ArticleResponse>>(res)
    expect(body.data.length).toBe(1)
  })
})

describe('POST /api/articles', () => {
  it('VIEWER cannot create (403)', async () => {
    const { viewer } = await ctxWithSeedArticle()
    const res = await listPost(
      makeRequest('POST', 'http://localhost/api/articles', {
        headers: authHeader(viewer.token),
        body: { title: 'X', content: 'Y' },
      }),
    )
    expect(res.status).toBe(403)
  })

  it('EDITOR creates article + initial revision', async () => {
    const editor = await createUserAndToken('EDITOR')
    const res = await listPost(
      makeRequest('POST', 'http://localhost/api/articles', {
        headers: authHeader(editor.token),
        body: { title: 'New', content: 'first content' },
      }),
    )
    expect(res.status).toBe(201)
    const article = await readJson<ArticleResponse>(res)
    const revs = await prisma.revision.count({ where: { articleId: article.id } })
    expect(revs).toBe(1)
  })

  it('returns 422 on missing title', async () => {
    const editor = await createUserAndToken('EDITOR')
    const res = await listPost(
      makeRequest('POST', 'http://localhost/api/articles', {
        headers: authHeader(editor.token),
        body: { content: 'no title' },
      }),
    )
    expect(res.status).toBe(422)
  })
})

describe('GET /api/articles/:id', () => {
  it('returns the article', async () => {
    const { viewer, article } = await ctxWithSeedArticle()
    const res = await detailGet(
      makeRequest('GET', `http://localhost/api/articles/${article.id}`, {
        headers: authHeader(viewer.token),
      }),
      { params: Promise.resolve({ id: article.id }) },
    )
    expect(res.status).toBe(200)
    const body = await readJson<ArticleResponse>(res)
    expect(body.id).toBe(article.id)
  })

  it('returns 404 for unknown id', async () => {
    const { viewer } = await ctxWithSeedArticle()
    const res = await detailGet(
      makeRequest('GET', 'http://localhost/api/articles/zzz', {
        headers: authHeader(viewer.token),
      }),
      { params: Promise.resolve({ id: 'zzz-does-not-exist' }) },
    )
    expect(res.status).toBe(404)
  })
})

describe('PUT /api/articles/:id', () => {
  it('EDITOR can update own article and creates a revision', async () => {
    const { editor, article } = await ctxWithSeedArticle()
    const res = await detailPut(
      makeRequest('PUT', `http://localhost/api/articles/${article.id}`, {
        headers: authHeader(editor.token),
        body: { content: 'kubernetes is much better now' },
      }),
      { params: Promise.resolve({ id: article.id }) },
    )
    expect(res.status).toBe(200)
    const revs = await prisma.revision.count({ where: { articleId: article.id } })
    expect(revs).toBe(2)
  })

  it('EDITOR cannot edit another user’s article (403)', async () => {
    const { article } = await ctxWithSeedArticle()
    const otherEditor = await createUserAndToken('EDITOR', '-2')
    const res = await detailPut(
      makeRequest('PUT', `http://localhost/api/articles/${article.id}`, {
        headers: authHeader(otherEditor.token),
        body: { content: 'mine now' },
      }),
      { params: Promise.resolve({ id: article.id }) },
    )
    expect(res.status).toBe(403)
  })

  it('ADMIN can edit any article', async () => {
    const { admin, article } = await ctxWithSeedArticle()
    const res = await detailPut(
      makeRequest('PUT', `http://localhost/api/articles/${article.id}`, {
        headers: authHeader(admin.token),
        body: { title: 'Renamed by admin' },
      }),
      { params: Promise.resolve({ id: article.id }) },
    )
    expect(res.status).toBe(200)
  })
})

describe('DELETE /api/articles/:id', () => {
  it('non-ADMIN gets 403', async () => {
    const { editor, article } = await ctxWithSeedArticle()
    const res = await detailDelete(
      makeRequest('DELETE', `http://localhost/api/articles/${article.id}`, {
        headers: authHeader(editor.token),
      }),
      { params: Promise.resolve({ id: article.id }) },
    )
    expect(res.status).toBe(403)
  })

  it('ADMIN deletes article and cascades revisions', async () => {
    const { admin, article } = await ctxWithSeedArticle()
    const res = await detailDelete(
      makeRequest('DELETE', `http://localhost/api/articles/${article.id}`, {
        headers: authHeader(admin.token),
      }),
      { params: Promise.resolve({ id: article.id }) },
    )
    expect(res.status).toBe(204)
    const revs = await prisma.revision.count({ where: { articleId: article.id } })
    expect(revs).toBe(0)
  })
})

describe('GET /api/articles/:id/revisions', () => {
  it('returns revisions in desc order', async () => {
    const { editor, article } = await ctxWithSeedArticle()
    await detailPut(
      makeRequest('PUT', `http://localhost/api/articles/${article.id}`, {
        headers: authHeader(editor.token),
        body: { content: 'updated text' },
      }),
      { params: Promise.resolve({ id: article.id }) },
    )
    const res = await revisionsGet(
      makeRequest('GET', `http://localhost/api/articles/${article.id}/revisions`, {
        headers: authHeader(editor.token),
      }),
      { params: Promise.resolve({ id: article.id }) },
    )
    expect(res.status).toBe(200)
    const body = await readJson<Paginated<{ id: string; diff: string }>>(res)
    expect(body.data.length).toBe(2)
    expect(body.data[0]!.diff).not.toBe('')
    expect(body.data[1]!.diff).toBe('')
  })
})

describe('POST /api/articles/bulk', () => {
  it('imports multiple articles, creates tags by name', async () => {
    const editor = await createUserAndToken('EDITOR')
    const res = await bulkPost(
      makeRequest('POST', 'http://localhost/api/articles/bulk', {
        headers: authHeader(editor.token),
        body: {
          articles: [
            { title: 'A', content: 'aa', tagNames: ['imported'] },
            { title: 'B', content: 'bb', tagNames: ['imported', 'docs'] },
          ],
        },
      }),
    )
    expect(res.status).toBe(200)
    const body = await readJson<{ imported: number; failed: unknown[] }>(res)
    expect(body.imported).toBe(2)
    expect(body.failed.length).toBe(0)
    const tagCount = await prisma.tag.count()
    expect(tagCount).toBe(2)
  })

  it('VIEWER cannot bulk import (403)', async () => {
    const viewer = await createUserAndToken('VIEWER')
    const res = await bulkPost(
      makeRequest('POST', 'http://localhost/api/articles/bulk', {
        headers: authHeader(viewer.token),
        body: { articles: [{ title: 'X', content: 'Y' }] },
      }),
    )
    expect(res.status).toBe(403)
  })
})
