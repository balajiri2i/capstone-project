import Link from 'next/link'
import { TagBadge } from '@/components/wiki/tag-badge'
import type { Article } from '@/lib/api-client'

function formatDate(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function ArticleHeader({ article }: { article: Article }) {
  return (
    <header className="border-b border-gray-200 pb-4 mb-6">
      <h1 className="text-3xl font-bold text-gray-900">{article.title}</h1>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {article.tags.map((tag) => (
          <TagBadge key={tag.id} tag={tag} asLink />
        ))}
      </div>
      <p className="mt-3 text-sm text-gray-500">
        By {article.author.email} · Created {formatDate(article.createdAt)} · Updated{' '}
        {formatDate(article.updatedAt)}
      </p>
      <div className="mt-3">
        <Link
          href={`/articles/${article.id}/revisions`}
          className="text-sm text-blue-600 hover:underline"
        >
          View revision history
        </Link>
      </div>
    </header>
  )
}
