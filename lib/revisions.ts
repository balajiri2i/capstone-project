import { prisma } from '@/lib/prisma'
import { createRevisionDiff } from '@/lib/diff'

export async function createRevision(input: {
  articleId: string
  previousContent: string
  newContent: string
  createdById: string
}) {
  const diff = createRevisionDiff(input.previousContent, input.newContent)
  return prisma.revision.create({
    data: {
      articleId: input.articleId,
      content: input.newContent,
      diff,
      createdById: input.createdById,
    },
  })
}

export async function listRevisions(
  articleId: string,
  options: { limit: number; cursor?: string },
) {
  const rows = await prisma.revision.findMany({
    where: { articleId },
    orderBy: { createdAt: 'desc' },
    take: options.limit + 1,
    ...(options.cursor && {
      cursor: { id: options.cursor },
      skip: 1,
    }),
    include: { createdBy: { select: { id: true, email: true } } },
  })

  const total = await prisma.revision.count({ where: { articleId } })
  const hasMore = rows.length > options.limit
  const data = hasMore ? rows.slice(0, options.limit) : rows
  const nextCursor = hasMore ? data[data.length - 1]!.id : null
  return { data, nextCursor, total }
}
