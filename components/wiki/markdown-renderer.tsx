'use client'

import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import rehypeSanitize from 'rehype-sanitize'

export function MarkdownRenderer({ content }: { content: string }) {
  return (
    <div className="prose prose-sm max-w-none prose-headings:text-gray-900 prose-a:text-blue-600">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[rehypeSanitize]}
        components={{
          h1: (p) => <h1 className="text-2xl font-bold mt-6 mb-3" {...p} />,
          h2: (p) => <h2 className="text-xl font-bold mt-5 mb-2" {...p} />,
          h3: (p) => <h3 className="text-lg font-semibold mt-4 mb-2" {...p} />,
          p: (p) => <p className="my-3 leading-relaxed" {...p} />,
          ul: (p) => <ul className="list-disc pl-6 my-3" {...p} />,
          ol: (p) => <ol className="list-decimal pl-6 my-3" {...p} />,
          code: ({ className, children, ...rest }) => {
            const isInline = !className
            if (isInline) {
              return (
                <code className="rounded bg-gray-100 px-1 py-0.5 text-sm" {...rest}>
                  {children}
                </code>
              )
            }
            return (
              <code className={className} {...rest}>
                {children}
              </code>
            )
          },
          pre: (p) => (
            <pre className="my-3 overflow-x-auto rounded-md bg-gray-900 p-4 text-sm text-gray-100" {...p} />
          ),
          table: (p) => <table className="my-3 border-collapse border border-gray-300" {...p} />,
          th: (p) => <th className="border border-gray-300 bg-gray-50 px-3 py-1 text-left" {...p} />,
          td: (p) => <td className="border border-gray-300 px-3 py-1" {...p} />,
          blockquote: (p) => (
            <blockquote className="my-3 border-l-4 border-gray-300 pl-4 italic text-gray-700" {...p} />
          ),
          a: (p) => <a className="underline" target="_blank" rel="noopener noreferrer" {...p} />,
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  )
}
