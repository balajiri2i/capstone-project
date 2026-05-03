'use client'

import { useState, type FormEvent } from 'react'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Alert } from '@/components/ui/alert'
import { Spinner } from '@/components/ui/spinner'
import { MarkdownEditor } from '@/components/wiki/markdown-editor'
import { TagSelector } from '@/components/wiki/tag-selector'

export interface ArticleFormData {
  title: string
  content: string
  tagIds: string[]
}

export interface ArticleEditorProps {
  initialTitle?: string
  initialContent?: string
  initialTagIds?: string[]
  submitLabel?: string
  onSubmit: (data: ArticleFormData) => Promise<void>
}

export function ArticleEditor({
  initialTitle = '',
  initialContent = '',
  initialTagIds = [],
  submitLabel = 'Save',
  onSubmit,
}: ArticleEditorProps) {
  const [title, setTitle] = useState(initialTitle)
  const [content, setContent] = useState(initialContent)
  const [tagIds, setTagIds] = useState<string[]>(initialTagIds)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!title.trim()) {
      setError('Title is required')
      return
    }
    if (!content.trim()) {
      setError('Content is required')
      return
    }
    setIsLoading(true)
    try {
      await onSubmit({ title: title.trim(), content, tagIds })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed')
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <Input
        label="Title"
        name="title"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="Article title"
        required
        maxLength={255}
      />
      <div className="flex flex-col gap-1">
        <label className="text-sm font-medium text-gray-700">Content (Markdown)</label>
        <MarkdownEditor value={content} onChange={setContent} />
      </div>
      <TagSelector selectedTagIds={tagIds} onChange={setTagIds} />
      {error && <Alert variant="error">{error}</Alert>}
      <div className="flex gap-2">
        <Button type="submit" disabled={isLoading}>
          {isLoading ? <Spinner size="sm" className="mr-2 text-white" /> : null}
          {submitLabel}
        </Button>
      </div>
    </form>
  )
}
