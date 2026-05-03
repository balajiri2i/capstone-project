'use client'

import { useEffect, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { SearchBar } from '@/components/wiki/search-bar'
import { TagFilterBar } from '@/components/wiki/tag-filter-bar'
import { ArticleList } from '@/components/wiki/article-list'
import { Pagination } from '@/components/wiki/pagination'
import { Spinner } from '@/components/ui/spinner'
import { Alert } from '@/components/ui/alert'
import { api, type ArticleSummary } from '@/lib/api-client'

export default function ArticlesPage() {
  const searchParams = useSearchParams()
  const q = searchParams.get('q') ?? undefined
  const tag = searchParams.get('tag') ?? undefined
  const cursor = searchParams.get('cursor') ?? undefined

  const [data, setData] = useState<ArticleSummary[] | null>(null)
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [total, setTotal] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    setIsLoading(true)
    setError(null)
    api
      .listArticles({ q, tag, cursor })
      .then((res) => {
        if (cancelled) return
        setData(res.data)
        setNextCursor(res.nextCursor)
        setTotal(res.total)
      })
      .catch((err) => {
        if (cancelled) return
        setError(err instanceof Error ? err.message : 'Failed to load articles')
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [q, tag, cursor])

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-3xl font-bold text-gray-900">Articles</h1>
        <p className="mt-1 text-sm text-gray-500">{total} total</p>
      </div>
      <div className="flex flex-col gap-3">
        <SearchBar />
        <TagFilterBar />
      </div>
      {error && <Alert variant="error">{error}</Alert>}
      {isLoading && !data ? (
        <div className="flex justify-center py-12">
          <Spinner size="lg" />
        </div>
      ) : (
        <>
          <ArticleList articles={data ?? []} />
          <Pagination nextCursor={nextCursor} />
        </>
      )}
    </div>
  )
}
