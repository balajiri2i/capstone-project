import { NextResponse } from 'next/server'
import { requireAuth } from '@/lib/auth'
import { listArticles, createArticle } from '@/lib/articles'
import { ArticleListQuerySchema, CreateArticleSchema } from '@/types/article'
import { handleApiError } from '@/lib/api-errors'

export async function GET(req: Request) {
  try {
    await requireAuth(req)
    const url = new URL(req.url)
    const query = ArticleListQuerySchema.parse(Object.fromEntries(url.searchParams))
    const result = await listArticles({
      q: query.q,
      tagName: query.tag,
      limit: query.limit,
      cursor: query.cursor,
    })
    return NextResponse.json(result, { status: 200 })
  } catch (err) {
    return handleApiError(err)
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireAuth(req, 'EDITOR')
    const body = CreateArticleSchema.parse(await req.json())
    const article = await createArticle({
      title: body.title,
      content: body.content,
      tagIds: body.tagIds,
      authorId: user.sub,
    })
    return NextResponse.json(article, { status: 201 })
  } catch (err) {
    return handleApiError(err)
  }
}
