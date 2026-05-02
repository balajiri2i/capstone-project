import { prisma } from '@/lib/prisma'

export async function resetDatabase(): Promise<void> {
  await prisma.revision.deleteMany()
  await prisma.article.deleteMany()
  await prisma.tag.deleteMany()
  await prisma.user.deleteMany()
}

export async function disconnect(): Promise<void> {
  await prisma.$disconnect()
}
