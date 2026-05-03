'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/cn'

function classifyLine(line: string): 'add' | 'remove' | 'context' | 'header' {
  if (line.startsWith('+++') || line.startsWith('---')) return 'header'
  if (line.startsWith('@@')) return 'header'
  if (line.startsWith('Index: ') || line.startsWith('====')) return 'header'
  if (line.startsWith('+')) return 'add'
  if (line.startsWith('-')) return 'remove'
  return 'context'
}

export function RevisionDiff({ diff }: { diff: string }) {
  const [expanded, setExpanded] = useState(false)

  if (diff === '') {
    return <p className="text-sm text-gray-500 italic">Initial revision (no diff)</p>
  }

  const lines = diff.split('\n')

  return (
    <div>
      <Button variant="ghost" size="sm" onClick={() => setExpanded((v) => !v)}>
        {expanded ? 'Collapse diff' : 'Expand diff'}
      </Button>
      {expanded && (
        <pre className="mt-2 overflow-x-auto rounded-md border border-gray-200 bg-white p-3 text-xs leading-relaxed">
          {lines.map((line, i) => {
            const kind = classifyLine(line)
            return (
              <div
                key={i}
                className={cn(
                  'whitespace-pre-wrap font-mono',
                  kind === 'add' && 'bg-green-50 text-green-900',
                  kind === 'remove' && 'bg-red-50 text-red-900',
                  kind === 'header' && 'text-gray-500',
                )}
              >
                {line || ' '}
              </div>
            )
          })}
        </pre>
      )}
    </div>
  )
}
