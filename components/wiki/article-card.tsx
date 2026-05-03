import Link from 'next/link'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { TagBadge } from '@/components/wiki/tag-badge'
import type { ArticleSummary } from '@/lib/api-client'

function formatDate(iso: string): string {
  const date = new Date(iso)
  return date.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })
}

export function ArticleCard({ article }: { article: ArticleSummary }) {
  return (
    <Card className="hover:shadow-md transition-shadow">
      <CardHeader>
        <Link href={`/articles/${article.id}`}>
          <CardTitle className="hover:text-blue-600 cursor-pointer">{article.title}</CardTitle>
        </Link>
      </CardHeader>
      <CardContent>
        <div className="flex flex-wrap gap-1.5 mb-2">
          {article.tags.map((tag) => (
            <TagBadge key={tag.id} tag={tag} asLink />
          ))}
        </div>
        <p className="text-xs text-gray-500">
          By {article.author.email} · Updated {formatDate(article.updatedAt)}
        </p>
      </CardContent>
    </Card>
  )
}
