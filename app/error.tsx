'use client'

import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  return (
    <div className="flex flex-col gap-3 py-12">
      <Alert variant="error">
        <strong>Something went wrong.</strong>
        <p className="mt-1">{error.message}</p>
      </Alert>
      <div>
        <Button onClick={reset} size="sm">
          Try again
        </Button>
      </div>
    </div>
  )
}
