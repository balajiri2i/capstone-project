'use client'

import { useRouter, useSearchParams } from 'next/navigation'
import { Button } from '@/components/ui/button'

export function Pagination({ nextCursor }: { nextCursor: string | null }) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const hasCursor = Boolean(searchParams.get('cursor'))

  const setCursor = (cursor: string | null) => {
    const params = new URLSearchParams(searchParams.toString())
    if (cursor) params.set('cursor', cursor)
    else params.delete('cursor')
    router.replace(`/articles?${params.toString()}`, { scroll: true })
  }

  if (!nextCursor && !hasCursor) return null

  return (
    <div className="flex items-center justify-between">
      <Button
        variant="outline"
        size="sm"
        onClick={() => setCursor(null)}
        disabled={!hasCursor}
      >
        First page
      </Button>
      <Button
        variant="outline"
        size="sm"
        onClick={() => nextCursor && setCursor(nextCursor)}
        disabled={!nextCursor}
      >
        Next →
      </Button>
    </div>
  )
}
