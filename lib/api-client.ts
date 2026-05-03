'use client'

const TOKEN_KEY = 'teamwiki_token'

export type ApiUser = { id: string; email: string; role: 'ADMIN' | 'EDITOR' | 'VIEWER' }
export type Tag = { id: string; name: string }
export type ArticleSummary = {
  id: string
  title: string
  authorId: string
  author: { id: string; email: string }
  tags: Tag[]
  createdAt: string
  updatedAt: string
}
export type Article = ArticleSummary & {
  content: string
  author: { id: string; email: string; role: ApiUser['role'] }
}
export type Revision = {
  id: string
  articleId: string
  content: string
  diff: string
  createdById: string
  createdAt: string
  createdBy: { id: string; email: string }
}
export type Paginated<T> = { data: T[]; nextCursor: string | null; total: number }

export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly details?: unknown

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.details = details
  }
}

export function getToken(): string | null {
  if (typeof window === 'undefined') return null
  return window.localStorage.getItem(TOKEN_KEY)
}

export function setToken(token: string): void {
  if (typeof window === 'undefined') return
  window.localStorage.setItem(TOKEN_KEY, token)
}

export function clearToken(): void {
  if (typeof window === 'undefined') return
  window.localStorage.removeItem(TOKEN_KEY)
}

async function request<T>(
  method: string,
  path: string,
  body?: unknown,
  init: { skipAuth?: boolean } = {},
): Promise<T> {
  const headers: Record<string, string> = {}
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (!init.skipAuth) {
    const token = getToken()
    if (token) headers['Authorization'] = `Bearer ${token}`
  }
  const res = await fetch(path, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })

  if (res.status === 204) return undefined as T

  const text = await res.text()
  const json = text ? JSON.parse(text) : null

  if (!res.ok) {
    const errBody = (json ?? {}) as { error?: string; message?: string; details?: unknown }
    throw new ApiError(
      res.status,
      errBody.error ?? 'UNKNOWN',
      errBody.message ?? `Request failed: ${res.status}`,
      errBody.details,
    )
  }

  return json as T
}

export const api = {
  // auth
  register: (input: { email: string; password: string }) =>
    request<{ token: string; user: ApiUser }>('POST', '/api/auth/register', input, {
      skipAuth: true,
    }),
  login: (input: { email: string; password: string }) =>
    request<{ token: string; user: ApiUser }>('POST', '/api/auth/login', input, {
      skipAuth: true,
    }),

  // articles
  listArticles: (params: { q?: string; tag?: string; cursor?: string; limit?: number }) => {
    const qs = new URLSearchParams()
    if (params.q) qs.set('q', params.q)
    if (params.tag) qs.set('tag', params.tag)
    if (params.cursor) qs.set('cursor', params.cursor)
    if (params.limit) qs.set('limit', String(params.limit))
    return request<Paginated<ArticleSummary>>('GET', `/api/articles?${qs.toString()}`)
  },
  getArticle: (id: string) => request<Article>('GET', `/api/articles/${id}`),
  createArticle: (input: { title: string; content: string; tagIds?: string[] }) =>
    request<Article>('POST', '/api/articles', input),
  updateArticle: (
    id: string,
    input: { title?: string; content?: string; tagIds?: string[] },
  ) => request<Article>('PUT', `/api/articles/${id}`, input),
  deleteArticle: (id: string) => request<void>('DELETE', `/api/articles/${id}`),
  listRevisions: (articleId: string, params: { cursor?: string; limit?: number } = {}) => {
    const qs = new URLSearchParams()
    if (params.cursor) qs.set('cursor', params.cursor)
    if (params.limit) qs.set('limit', String(params.limit))
    return request<Paginated<Revision>>(
      'GET',
      `/api/articles/${articleId}/revisions?${qs.toString()}`,
    )
  },
  bulkImport: (
    articles: Array<{ title: string; content: string; tagNames?: string[] }>,
  ) =>
    request<{ imported: number; failed: Array<{ index: number; error: string }> }>(
      'POST',
      '/api/articles/bulk',
      { articles },
    ),

  // tags
  listTags: () => request<{ data: Tag[] }>('GET', '/api/tags'),
  createTag: (name: string) => request<Tag>('POST', '/api/tags', { name }),
  deleteTag: (id: string) => request<void>('DELETE', `/api/tags/${id}`),
}
