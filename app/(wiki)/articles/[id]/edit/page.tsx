'use client'

import { useEffect, useState, use } from 'react'
import { useRouter } from 'next/navigation'
import { ArticleEditor, type ArticleFormData } from '@/components/wiki/article-editor'
import { useAuth } from '@/components/auth-provider'
import { Spinner } from '@/components/ui/spinner'
import { Alert } from '@/components/ui/alert'
import { api, type Article } from '@/lib/api-client'

export default function EditArticlePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const router = useRouter()
  const { user } = useAuth()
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

  if (isLoading || !user) {
    return (
      <div className="flex justify-center py-12">
        <Spinner size="lg" />
      </div>
    )
  }

  if (error || !article) {
    return <Alert variant="error">{error ?? 'Article not found'}</Alert>
  }

  const canEdit =
    user.role === 'ADMIN' || (user.role === 'EDITOR' && user.id === article.authorId)

  if (!canEdit) {
    return (
      <Alert variant="error">
        You don&apos;t have permission to edit this article.
      </Alert>
    )
  }

  const handleSubmit = async (data: ArticleFormData) => {
    await api.updateArticle(id, {
      title: data.title,
      content: data.content,
      tagIds: data.tagIds,
    })
    router.push(`/articles/${id}`)
    router.refresh()
  }

  return (
    <div>
      <h1 className="mb-6 text-3xl font-bold text-gray-900">Edit article</h1>
      <ArticleEditor
        initialTitle={article.title}
        initialContent={article.content}
        initialTagIds={article.tags.map((t) => t.id)}
        submitLabel="Save changes"
        onSubmit={handleSubmit}
      />
    </div>
  )
}
