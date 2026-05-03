import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { bulkImport } from '@/lib/articles'
import { resetDatabase, disconnect } from '../helpers/db'
import { createUser } from '../helpers/auth'
import { prisma } from '@/lib/prisma'

const SAMPLE_DIR = join(process.cwd(), 'docs/sample-import')

function parseFrontmatter(content: string): {
  title?: string
  tags?: string[]
  body: string
} {
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/m)
  if (!match || !match[1] || !match[2]) return { body: content }

  const raw = match[1]
  const body = match[2].trim()
  const titleMatch = raw.match(/^title:\s*(.+)$/m)
  const tagsMatch = raw.match(/^tags:\s*\[([^\]]*)\]/m)

  const title = titleMatch?.[1]?.trim()
  const tags = tagsMatch?.[1]
    ?.split(',')
    .map((t) => t.trim().replace(/^['"]|['"]$/g, ''))
    .filter(Boolean)

  return { title, tags, body }
}

function filenameToTitle(filename: string): string {
  return filename
    .replace(/\.md$/, '')
    .split('-')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ')
}

function loadSampleDocs() {
  const files = ['deployment-guide.md', 'api-conventions.md', 'incident-runbook.md', 'onboarding-checklist.md']
  return files.map((filename) => {
    const raw = readFileSync(join(SAMPLE_DIR, filename), 'utf-8')
    const { title, tags, body } = parseFrontmatter(raw)
    return {
      title: title ?? filenameToTitle(filename),
      content: body,
      tagNames: tags,
    }
  })
}

beforeEach(async () => {
  await resetDatabase()
})
afterAll(async () => {
  await disconnect()
})

describe('MCP bulk import workflow', () => {
  it('imports all 4 sample docs with correct titles and tags', async () => {
    const editor = await createUser({ email: 'mcp-editor@test.local', role: 'EDITOR' })
    const docs = loadSampleDocs()

    const result = await bulkImport({ articles: docs, authorId: editor.id })

    expect(result.imported).toBe(4)
    expect(result.failed).toHaveLength(0)

    const articles = await prisma.article.findMany({ include: { tags: true } })
    expect(articles).toHaveLength(4)

    const titles = articles.map((a) => a.title)
    expect(titles).toContain('Deployment Guide')
    expect(titles).toContain('API Conventions')
    expect(titles).toContain('Incident Response Runbook')
    expect(titles).toContain('Onboarding Checklist')
  })

  it('creates tags by name and deduplicates shared tags', async () => {
    const editor = await createUser({ email: 'mcp-tag@test.local', role: 'EDITOR' })
    const docs = loadSampleDocs()

    await bulkImport({ articles: docs, authorId: editor.id })

    const tags = await prisma.tag.findMany({ orderBy: { name: 'asc' } })
    const tagNames = tags.map((t) => t.name)
    expect(tagNames).toContain('infrastructure')
    expect(tagNames).toContain('runbook')
    expect(tagNames).toContain('onboarding')
    expect(tagNames).toContain('security')
    expect(tagNames).toContain('postmortem')

    const tagCount = tagNames.length
    const unique = new Set(tagNames).size
    expect(tagCount).toBe(unique)
  })

  it('creates one initial revision per imported article', async () => {
    const editor = await createUser({ email: 'mcp-rev@test.local', role: 'EDITOR' })
    const docs = loadSampleDocs()

    await bulkImport({ articles: docs, authorId: editor.id })

    const revCount = await prisma.revision.count()
    expect(revCount).toBe(4)
  })

  it('partial success: reports failed items without aborting the batch', async () => {
    const editor = await createUser({ email: 'mcp-fail@test.local', role: 'EDITOR' })
    const validDoc = { title: 'Valid Doc', content: 'Hello world', tagNames: ['test'] }
    const invalidDoc = { title: '', content: 'no title' }

    const result = await bulkImport({
      articles: [validDoc, invalidDoc],
      authorId: editor.id,
    })

    expect(result.imported).toBe(1)
    expect(result.failed).toHaveLength(1)
    expect(result.failed[0]!.index).toBe(1)
  })

  it('FTS index populated — can find imported articles by keyword', async () => {
    const editor = await createUser({ email: 'mcp-fts@test.local', role: 'EDITOR' })
    const docs = loadSampleDocs()
    await bulkImport({ articles: docs, authorId: editor.id })

    const rows = await prisma.$queryRaw<Array<{ title: string }>>`
      SELECT title FROM "Article"
      WHERE "searchVector" @@ to_tsquery('english', 'kubernetes')
    `
    expect(rows.length).toBeGreaterThanOrEqual(1)
    expect(rows.some((r) => r.title.includes('Onboarding'))).toBe(true)
  })
})
