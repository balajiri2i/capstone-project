import { prisma } from '@/lib/prisma'
import { NotFoundError } from '@/lib/api-errors'
import { createRevision } from '@/lib/revisions'
import { findOrCreateTagsByName } from '@/lib/tags'
import { searchArticleIds } from '@/lib/search'

const ARTICLE_INCLUDE = {
  author: { select: { id: true, email: true, role: true } },
  tags: { orderBy: { name: 'asc' } },
} as const

const ARTICLE_SUMMARY_SELECT = {
  id: true,
  title: true,
  authorId: true,
  createdAt: true,
  updatedAt: true,
  author: { select: { id: true, email: true } },
  tags: { orderBy: { name: 'asc' } as const },
} as const

export async function getArticleById(id: string) {
  const article = await prisma.article.findUnique({
    where: { id },
    include: ARTICLE_INCLUDE,
  })
  if (!article) throw new NotFoundError('Article not found')
  return article
}

export async function listArticles(options: {
  q?: string
  tagName?: string
  limit: number
  cursor?: string
}) {
  let tagId: string | undefined
  if (options.tagName) {
    const tag = await prisma.tag.findFirst({
      where: { name: { equals: options.tagName, mode: 'insensitive' } },
      select: { id: true },
    })
    if (!tag) {
      return { data: [], nextCursor: null, total: 0 }
    }
    tagId = tag.id
  }

  if (options.q && options.q.trim().length > 0) {
    const { ids, total } = await searchArticleIds(options.q, {
      tagId,
      limit: options.limit,
      cursor: options.cursor,
    })
    if (ids.length === 0) return { data: [], nextCursor: null, total }
    const articles = await prisma.article.findMany({
      where: { id: { in: ids } },
      select: ARTICLE_SUMMARY_SELECT,
    })
    const order = new Map(ids.map((id, i) => [id, i]))
    const sorted = articles.sort(
      (a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0),
    )
    const hasMore = sorted.length > options.limit
    const data = hasMore ? sorted.slice(0, options.limit) : sorted
    const nextCursor = hasMore ? data[data.length - 1]!.id : null
    return { data, nextCursor, total }
  }

  const where = tagId ? { tags: { some: { id: tagId } } } : {}
  const rows = await prisma.article.findMany({
    where,
    select: ARTICLE_SUMMARY_SELECT,
    orderBy: { id: 'desc' },
    take: options.limit + 1,
    ...(options.cursor && { cursor: { id: options.cursor }, skip: 1 }),
  })
  const total = await prisma.article.count({ where })
  const hasMore = rows.length > options.limit
  const data = hasMore ? rows.slice(0, options.limit) : rows
  const nextCursor = hasMore ? data[data.length - 1]!.id : null
  return { data, nextCursor, total }
}

export async function createArticle(input: {
  title: string
  content: string
  tagIds?: string[]
  authorId: string
}) {
  if (!input.title.trim()) throw new Error('Title is required')
  const article = await prisma.article.create({
    data: {
      title: input.title,
      content: input.content,
      authorId: input.authorId,
      tags: input.tagIds?.length
        ? { connect: input.tagIds.map((id) => ({ id })) }
        : undefined,
    },
    include: ARTICLE_INCLUDE,
  })

  await prisma.revision.create({
    data: {
      articleId: article.id,
      content: article.content,
      diff: '',
      createdById: input.authorId,
    },
  })

  return article
}

export async function updateArticle(input: {
  id: string
  title?: string
  content?: string
  tagIds?: string[]
  editorId: string
}) {
  const previous = await prisma.article.findUnique({
    where: { id: input.id },
    select: { id: true, content: true, authorId: true },
  })
  if (!previous) throw new NotFoundError('Article not found')

  const updated = await prisma.article.update({
    where: { id: input.id },
    data: {
      ...(input.title !== undefined && { title: input.title }),
      ...(input.content !== undefined && { content: input.content }),
      ...(input.tagIds !== undefined && {
        tags: { set: input.tagIds.map((id) => ({ id })) },
      }),
    },
    include: ARTICLE_INCLUDE,
  })

  if (input.content !== undefined && input.content !== previous.content) {
    await createRevision({
      articleId: updated.id,
      previousContent: previous.content,
      newContent: updated.content,
      createdById: input.editorId,
    })
  }

  return updated
}

export async function deleteArticle(id: string): Promise<void> {
  const existing = await prisma.article.findUnique({
    where: { id },
    select: { id: true },
  })
  if (!existing) throw new NotFoundError('Article not found')
  await prisma.article.delete({ where: { id } })
}

export async function bulkImport(input: {
  articles: Array<{ title: string; content: string; tagNames?: string[] }>
  authorId: string
}) {
  let imported = 0
  const failed: Array<{ index: number; error: string }> = []

  for (let i = 0; i < input.articles.length; i++) {
    const item = input.articles[i]!
    try {
      const tagIds = item.tagNames?.length
        ? (await findOrCreateTagsByName(item.tagNames)).map((t) => t.id)
        : undefined
      await createArticle({
        title: item.title,
        content: item.content,
        tagIds,
        authorId: input.authorId,
      })
      imported++
    } catch (err) {
      failed.push({
        index: i,
        error: err instanceof Error ? err.message : 'Unknown error',
      })
    }
  }

  return { imported, failed }
}
