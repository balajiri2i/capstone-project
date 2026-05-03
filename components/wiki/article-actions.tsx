'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Modal } from '@/components/ui/modal'
import { Alert } from '@/components/ui/alert'
import { useAuth } from '@/components/auth-provider'
import { api } from '@/lib/api-client'

export function ArticleActions({
  articleId,
  authorId,
}: {
  articleId: string
  authorId: string
}) {
  const { user } = useAuth()
  const router = useRouter()
  const [showConfirm, setShowConfirm] = useState(false)
  const [isDeleting, setIsDeleting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (!user) return null

  const canEdit =
    user.role === 'ADMIN' || (user.role === 'EDITOR' && user.id === authorId)
  const canDelete = user.role === 'ADMIN'

  if (!canEdit && !canDelete) return null

  const handleDelete = async () => {
    setIsDeleting(true)
    setError(null)
    try {
      await api.deleteArticle(articleId)
      router.push('/articles')
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed')
      setIsDeleting(false)
    }
  }

  return (
    <div className="flex gap-2">
      {canEdit && (
        <Link href={`/articles/${articleId}/edit`}>
          <Button variant="outline" size="sm">
            Edit
          </Button>
        </Link>
      )}
      {canDelete && (
        <Button
          variant="destructive"
          size="sm"
          onClick={() => setShowConfirm(true)}
        >
          Delete
        </Button>
      )}
      <Modal open={showConfirm} onClose={() => setShowConfirm(false)}>
        <h2 className="text-lg font-semibold">Delete article?</h2>
        <p className="mt-2 text-sm text-gray-600">
          This will permanently remove the article and all its revisions.
        </p>
        {error && (
          <Alert variant="error" className="mt-3">
            {error}
          </Alert>
        )}
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="outline" onClick={() => setShowConfirm(false)}>
            Cancel
          </Button>
          <Button variant="destructive" onClick={handleDelete} disabled={isDeleting}>
            {isDeleting ? 'Deleting…' : 'Delete'}
          </Button>
        </div>
      </Modal>
    </div>
  )
}
