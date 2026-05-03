'use client'

import { useRouter } from 'next/navigation'
import { ArticleEditor, type ArticleFormData } from '@/components/wiki/article-editor'
import { useAuth } from '@/components/auth-provider'
import { api } from '@/lib/api-client'
import { Alert } from '@/components/ui/alert'

export default function NewArticlePage() {
  const router = useRouter()
  const { user } = useAuth()

  if (!user) return null

  if (user.role === 'VIEWER') {
    return (
      <Alert variant="error">
        You don&apos;t have permission to create articles. EDITOR role required.
      </Alert>
    )
  }

  const handleSubmit = async (data: ArticleFormData) => {
    const article = await api.createArticle({
      title: data.title,
      content: data.content,
      tagIds: data.tagIds.length ? data.tagIds : undefined,
    })
    router.push(`/articles/${article.id}`)
    router.refresh()
  }

  return (
    <div>
      <h1 className="mb-6 text-3xl font-bold text-gray-900">New article</h1>
      <ArticleEditor onSubmit={handleSubmit} submitLabel="Create article" />
    </div>
  )
}
