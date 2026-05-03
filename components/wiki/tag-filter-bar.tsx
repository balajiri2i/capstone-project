'use client'

import { useEffect, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { Badge } from '@/components/ui/badge'
import { api, type Tag } from '@/lib/api-client'
import { cn } from '@/lib/cn'

export function TagFilterBar() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const activeTag = searchParams.get('tag') ?? null
  const [tags, setTags] = useState<Tag[]>([])

  useEffect(() => {
    api.listTags().then((res) => setTags(res.data)).catch(() => {})
  }, [])

  const setTag = (name: string | null) => {
    const params = new URLSearchParams(searchParams.toString())
    if (name) params.set('tag', name)
    else params.delete('tag')
    router.replace(`/articles?${params.toString()}`, { scroll: false })
  }

  if (tags.length === 0) return null

  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-sm text-gray-600">Filter:</span>
      <button
        type="button"
        onClick={() => setTag(null)}
        className={cn('text-xs', !activeTag && 'font-bold underline')}
      >
        All
      </button>
      {tags.map((tag) => (
        <button key={tag.id} type="button" onClick={() => setTag(tag.name)}>
          <Badge
            variant={activeTag === tag.name ? 'default' : 'secondary'}
            className={cn(
              'cursor-pointer',
              activeTag === tag.name && 'ring-2 ring-blue-300',
            )}
          >
            {tag.name}
          </Badge>
        </button>
      ))}
    </div>
  )
}
