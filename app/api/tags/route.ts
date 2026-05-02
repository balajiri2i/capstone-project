import { NextResponse } from 'next/server'
import { requireAuth } from '@/lib/auth'
import { listTags, createOrGetTag } from '@/lib/tags'
import { CreateTagSchema } from '@/types/tag'
import { handleApiError } from '@/lib/api-errors'

export async function GET(req: Request) {
  try {
    await requireAuth(req)
    const tags = await listTags()
    return NextResponse.json({ data: tags }, { status: 200 })
  } catch (err) {
    return handleApiError(err)
  }
}

export async function POST(req: Request) {
  try {
    await requireAuth(req, 'EDITOR')
    const body = CreateTagSchema.parse(await req.json())
    const { tag, created } = await createOrGetTag(body.name)
    return NextResponse.json(tag, { status: created ? 201 : 200 })
  } catch (err) {
    return handleApiError(err)
  }
}
