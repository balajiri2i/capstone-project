'use client'

import dynamic from 'next/dynamic'
import '@uiw/react-md-editor/markdown-editor.css'

const MDEditor = dynamic(() => import('@uiw/react-md-editor').then((m) => m.default), {
  ssr: false,
  loading: () => (
    <div className="h-[400px] rounded-md border border-gray-200 bg-gray-50 p-4 text-sm text-gray-500">
      Loading editor…
    </div>
  ),
})

export function MarkdownEditor({
  value,
  onChange,
}: {
  value: string
  onChange: (next: string) => void
}) {
  return (
    <div data-color-mode="light">
      <MDEditor
        value={value}
        onChange={(v) => onChange(v ?? '')}
        height={400}
        preview="live"
      />
    </div>
  )
}
