import { redirect, notFound } from 'next/navigation'
import { ArticleHeader } from '@/components/wiki/article-header'
import { MarkdownRenderer } from '@/components/wiki/markdown-renderer'
import { ArticleActions } from '@/components/wiki/article-actions'
import { getServerSession } from '@/lib/server-session'
import { getArticleById } from '@/lib/articles'
import { NotFoundError } from '@/lib/api-errors'
import type { Article } from '@/lib/api-client'

export default async function ArticleDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const session = await getServerSession()
  if (!session) redirect('/login')

  const { id } = await params
  let raw
  try {
    raw = await getArticleById(id)
  } catch (err) {
    if (err instanceof NotFoundError) notFound()
    throw err
  }

  const article: Article = {
    id: raw.id,
    title: raw.title,
    content: raw.content,
    authorId: raw.authorId,
    author: raw.author,
    tags: raw.tags.map((t) => ({ id: t.id, name: t.name })),
    createdAt: raw.createdAt.toISOString(),
    updatedAt: raw.updatedAt.toISOString(),
  }

  return (
    <article>
      <ArticleHeader article={article} />
      <MarkdownRenderer content={article.content} />
      <div className="mt-6">
        <ArticleActions articleId={article.id} authorId={article.authorId} />
      </div>
    </article>
  )
}
