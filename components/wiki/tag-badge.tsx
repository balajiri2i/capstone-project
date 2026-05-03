import Link from 'next/link'
import { Badge } from '@/components/ui/badge'

export function TagBadge({ tag, asLink = false }: { tag: { id: string; name: string }; asLink?: boolean }) {
  if (asLink) {
    return (
      <Link href={`/articles?tag=${encodeURIComponent(tag.name)}`}>
        <Badge variant="secondary" className="hover:bg-gray-200 cursor-pointer">
          {tag.name}
        </Badge>
      </Link>
    )
  }
  return <Badge variant="secondary">{tag.name}</Badge>
}
