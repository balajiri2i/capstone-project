'use client'

import { useEffect, useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { api, type Tag } from '@/lib/api-client'
import { cn } from '@/lib/cn'

export function TagSelector({
  selectedTagIds,
  onChange,
}: {
  selectedTagIds: string[]
  onChange: (tagIds: string[]) => void
}) {
  const [tags, setTags] = useState<Tag[]>([])

  useEffect(() => {
    api.listTags().then((res) => setTags(res.data)).catch(() => {})
  }, [])

  const toggle = (id: string) => {
    if (selectedTagIds.includes(id)) {
      onChange(selectedTagIds.filter((t) => t !== id))
    } else {
      onChange([...selectedTagIds, id])
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <label className="text-sm font-medium text-gray-700">Tags</label>
      <div className="flex flex-wrap gap-2">
        {tags.length === 0 && (
          <span className="text-sm text-gray-500">No tags yet.</span>
        )}
        {tags.map((tag) => {
          const active = selectedTagIds.includes(tag.id)
          return (
            <button key={tag.id} type="button" onClick={() => toggle(tag.id)}>
              <Badge
                variant={active ? 'default' : 'secondary'}
                className={cn('cursor-pointer', active && 'ring-2 ring-blue-300')}
              >
                {tag.name}
              </Badge>
            </button>
          )
        })}
      </div>
    </div>
  )
}
