import { NextResponse } from 'next/server'
import { requireAuth } from '@/lib/auth'
import { getArticleById } from '@/lib/articles'
import { listRevisions } from '@/lib/revisions'
import { RevisionListQuerySchema } from '@/types/article'
import { handleApiError } from '@/lib/api-errors'

type Ctx = { params: Promise<{ id: string }> }

export async function GET(req: Request, ctx: Ctx) {
  try {
    await requireAuth(req)
    const { id } = await ctx.params
    await getArticleById(id)
    const url = new URL(req.url)
    const query = RevisionListQuerySchema.parse(Object.fromEntries(url.searchParams))
    const result = await listRevisions(id, { limit: query.limit, cursor: query.cursor })
    return NextResponse.json(result, { status: 200 })
  } catch (err) {
    return handleApiError(err)
  }
}
