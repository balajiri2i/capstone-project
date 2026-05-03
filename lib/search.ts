import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'

const MAX_SEARCH_TOKENS = 10

function buildTsQuery(q: string): string {
  const tokens = q
    .split(/\s+/)
    .map((t) => t.replace(/[^a-zA-Z0-9]/g, ''))
    .filter((t) => t.length > 0)
    .slice(0, MAX_SEARCH_TOKENS)
  if (tokens.length === 0) return ''
  return tokens.map((t) => `${t}:*`).join(' & ')
}

export async function searchArticleIds(
  q: string,
  options: { tagId?: string; limit: number; cursor?: string },
): Promise<{ ids: string[]; total: number }> {
  const tsquery = buildTsQuery(q)
  if (tsquery === '') return { ids: [], total: 0 }

  const tagFilter = options.tagId
    ? Prisma.sql`AND a.id IN (SELECT "A" FROM "_ArticleToTag" WHERE "B" = ${options.tagId})`
    : Prisma.empty
  const cursorFilter = options.cursor
    ? Prisma.sql`AND a.id < ${options.cursor}`
    : Prisma.empty

  const rows = await prisma.$queryRaw<Array<{ id: string }>>(Prisma.sql`
    SELECT a.id
    FROM "Article" a
    WHERE a."searchVector" @@ to_tsquery('english', ${tsquery})
    ${tagFilter}
    ${cursorFilter}
    ORDER BY ts_rank(a."searchVector", to_tsquery('english', ${tsquery})) DESC, a.id DESC
    LIMIT ${options.limit + 1}
  `)

  const totalRows = await prisma.$queryRaw<Array<{ count: bigint }>>(Prisma.sql`
    SELECT COUNT(*)::bigint AS count
    FROM "Article" a
    WHERE a."searchVector" @@ to_tsquery('english', ${tsquery})
    ${tagFilter}
  `)

  return {
    ids: rows.map((r) => r.id),
    total: Number(totalRows[0]?.count ?? 0n),
  }
}

export const _testOnly = { buildTsQuery }
