import type { Role } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { hashPassword, signToken } from '@/lib/auth'

export async function createUser(input: {
  email: string
  password?: string
  role: Role
}) {
  const passwordHash = await hashPassword(input.password ?? 'password123')
  return prisma.user.create({
    data: {
      email: input.email,
      passwordHash,
      role: input.role,
    },
  })
}

export async function createUserAndToken(role: Role, suffix = ''): Promise<{
  user: Awaited<ReturnType<typeof createUser>>
  token: string
}> {
  const email = `${role.toLowerCase()}${suffix}@test.local`
  const user = await createUser({ email, role })
  const token = await signToken({ sub: user.id, email, role })
  return { user, token }
}

export function authHeader(token: string): { Authorization: string } {
  return { Authorization: `Bearer ${token}` }
}
