import { NextResponse } from 'next/server'
import { requireAuth } from '@/lib/auth'
import { bulkImport } from '@/lib/articles'
import { BulkImportSchema } from '@/types/article'
import { handleApiError } from '@/lib/api-errors'

export async function POST(req: Request) {
  try {
    const user = await requireAuth(req, 'EDITOR')
    const body = BulkImportSchema.parse(await req.json())
    const result = await bulkImport({ articles: body.articles, authorId: user.sub })
    return NextResponse.json(result, { status: 200 })
  } catch (err) {
    return handleApiError(err)
  }
}
