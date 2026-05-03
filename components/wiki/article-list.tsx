import { ArticleCard } from '@/components/wiki/article-card'
import type { ArticleSummary } from '@/lib/api-client'

export function ArticleList({ articles }: { articles: ArticleSummary[] }) {
  if (articles.length === 0) {
    return (
      <p className="py-12 text-center text-gray-500">No articles found.</p>
    )
  }
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
      {articles.map((article) => (
        <ArticleCard key={article.id} article={article} />
      ))}
    </div>
  )
}
