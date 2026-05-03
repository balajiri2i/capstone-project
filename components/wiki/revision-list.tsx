import { Card, CardContent } from '@/components/ui/card'
import { RevisionDiff } from '@/components/wiki/revision-diff'
import type { Revision } from '@/lib/api-client'

function formatDate(iso: string): string {
  return new Date(iso).toLocaleString()
}

export function RevisionList({ revisions }: { revisions: Revision[] }) {
  if (revisions.length === 0) {
    return <p className="text-gray-500">No revisions yet.</p>
  }
  return (
    <div className="flex flex-col gap-3">
      {revisions.map((revision, i) => (
        <Card key={revision.id}>
          <CardContent className="pt-6">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-medium">
                Revision #{revisions.length - i}
              </span>
              <span className="text-xs text-gray-500">
                {revision.createdBy.email} · {formatDate(revision.createdAt)}
              </span>
            </div>
            <RevisionDiff diff={revision.diff} />
          </CardContent>
        </Card>
      ))}
    </div>
  )
}
