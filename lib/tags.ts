import { prisma } from '@/lib/prisma'
import { NotFoundError } from '@/lib/api-errors'

export async function listTags() {
  return prisma.tag.findMany({ orderBy: { name: 'asc' } })
}

export async function createOrGetTag(name: string) {
  const trimmed = name.trim()
  const existing = await prisma.tag.findFirst({
    where: { name: { equals: trimmed, mode: 'insensitive' } },
  })
  if (existing) return { tag: existing, created: false }
  const created = await prisma.tag.create({ data: { name: trimmed } })
  return { tag: created, created: true }
}

export async function deleteTag(id: string): Promise<void> {
  const existing = await prisma.tag.findUnique({ where: { id } })
  if (!existing) throw new NotFoundError('Tag not found')
  await prisma.tag.delete({ where: { id } })
}

export async function findOrCreateTagsByName(names: string[]) {
  const results = await Promise.all(names.map((n) => createOrGetTag(n)))
  return results.map((r) => r.tag)
}
