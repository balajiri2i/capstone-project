'use client'

import { useEffect, useState, use } from 'react'
import Link from 'next/link'
import { RevisionList } from '@/components/wiki/revision-list'
import { Spinner } from '@/components/ui/spinner'
import { Alert } from '@/components/ui/alert'
import { api, type Revision } from '@/lib/api-client'

export default function RevisionsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const [revisions, setRevisions] = useState<Revision[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    api
      .listRevisions(id)
      .then((res) => {
        if (!cancelled) setRevisions(res.data)
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Failed to load revisions')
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

  if (error) {
    return <Alert variant="error">{error}</Alert>
  }

  return (
    <div>
      <Link href={`/articles/${id}`} className="text-sm text-blue-600 hover:underline">
        ← Back to article
      </Link>
      <h1 className="mt-2 mb-6 text-3xl font-bold text-gray-900">Revision history</h1>
      <RevisionList revisions={revisions ?? []} />
    </div>
  )
}
