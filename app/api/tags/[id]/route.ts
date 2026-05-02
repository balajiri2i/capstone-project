import { NextResponse } from 'next/server'
import { requireAuth } from '@/lib/auth'
import { deleteTag } from '@/lib/tags'
import { handleApiError } from '@/lib/api-errors'

type Ctx = { params: Promise<{ id: string }> }

export async function DELETE(req: Request, ctx: Ctx) {
  try {
    await requireAuth(req, 'ADMIN')
    const { id } = await ctx.params
    await deleteTag(id)
    return new NextResponse(null, { status: 204 })
  } catch (err) {
    return handleApiError(err)
  }
}
