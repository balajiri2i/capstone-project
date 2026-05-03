'use client'

import { useEffect, useState, use } from 'react'
import { ArticleHeader } from '@/components/wiki/article-header'
import { MarkdownRenderer } from '@/components/wiki/markdown-renderer'
import { ArticleActions } from '@/components/wiki/article-actions'
import { Spinner } from '@/components/ui/spinner'
import { Alert } from '@/components/ui/alert'
import { api, type Article } from '@/lib/api-client'

export default function ArticleDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const [article, setArticle] = useState<Article | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    api
      .getArticle(id)
      .then((a) => {
        if (!cancelled) setArticle(a)
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Failed to load article')
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [id])

  if (isLoading) {
    return (
      <div className="flex justify-center py-12">
        <Spinner size="lg" />
      </div>
    )
  }

  if (error || !article) {
    return <Alert variant="error">{error ?? 'Article not found'}</Alert>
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
