import { NextResponse } from 'next/server'
import { requireAuth, assertOwnerOrAdmin } from '@/lib/auth'
import { getArticleById, updateArticle, deleteArticle } from '@/lib/articles'
import { UpdateArticleSchema } from '@/types/article'
import { handleApiError } from '@/lib/api-errors'

type Ctx = { params: Promise<{ id: string }> }

export async function GET(req: Request, ctx: Ctx) {
  try {
    await requireAuth(req)
    const { id } = await ctx.params
    const article = await getArticleById(id)
    return NextResponse.json(article, { status: 200 })
  } catch (err) {
    return handleApiError(err)
  }
}

export async function PUT(req: Request, ctx: Ctx) {
  try {
    const user = await requireAuth(req, 'EDITOR')
    const { id } = await ctx.params
    const body = UpdateArticleSchema.parse(await req.json())
    const existing = await getArticleById(id)
    assertOwnerOrAdmin(user.sub, existing.authorId, user.role)
    const updated = await updateArticle({
      id,
      title: body.title,
      content: body.content,
      tagIds: body.tagIds,
      editorId: user.sub,
    })
    return NextResponse.json(updated, { status: 200 })
  } catch (err) {
    return handleApiError(err)
  }
}

export async function DELETE(req: Request, ctx: Ctx) {
  try {
    await requireAuth(req, 'ADMIN')
    const { id } = await ctx.params
    await deleteArticle(id)
    return new NextResponse(null, { status: 204 })
  } catch (err) {
    return handleApiError(err)
  }
}
