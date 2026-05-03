import { verifyToken, AuthError } from '@/lib/auth'
import { getSessionToken } from '@/lib/session-cookie'
import type { JwtPayload } from '@/types/auth'
import type { Role } from '@prisma/client'

const ROLE_RANK: Record<Role, number> = {
  VIEWER: 0,
  EDITOR: 1,
  ADMIN: 2,
}

export async function getServerSession(): Promise<JwtPayload | null> {
  const token = await getSessionToken()
  if (!token) return null
  try {
    return await verifyToken(token)
  } catch {
    return null
  }
}

export async function requireServerSession(minRole?: Role): Promise<JwtPayload> {
  const session = await getServerSession()
  if (!session) {
    throw new AuthError('UNAUTHENTICATED', 'No active session')
  }
  if (minRole && ROLE_RANK[session.role] < ROLE_RANK[minRole]) {
    throw new AuthError('FORBIDDEN', `${minRole} role required`)
  }
  return session
}
