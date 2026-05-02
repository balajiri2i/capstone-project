import bcrypt from 'bcryptjs'
import { SignJWT, jwtVerify } from 'jose'
import type { Role } from '@prisma/client'
import type { JwtPayload } from '@/types/auth'

const ROLE_RANK: Record<Role, number> = {
  VIEWER: 0,
  EDITOR: 1,
  ADMIN: 2,
}

export class AuthError extends Error {
  readonly code: 'UNAUTHENTICATED' | 'FORBIDDEN'

  constructor(code: 'UNAUTHENTICATED' | 'FORBIDDEN', message: string) {
    super(message)
    this.name = 'AuthError'
    this.code = code
  }
}

function getJwtSecret(): Uint8Array {
  const secret = process.env.JWT_SECRET
  if (!secret) {
    throw new Error('JWT_SECRET is not set')
  }
  return new TextEncoder().encode(secret)
}

function getBcryptCost(): number {
  const raw = process.env.BCRYPT_COST
  if (!raw) return 12
  const parsed = Number.parseInt(raw, 10)
  return Number.isFinite(parsed) ? parsed : 12
}

export async function hashPassword(plaintext: string): Promise<string> {
  return bcrypt.hash(plaintext, getBcryptCost())
}

export async function verifyPassword(
  plaintext: string,
  hash: string,
): Promise<boolean> {
  return bcrypt.compare(plaintext, hash)
}

export async function signToken(
  payload: Pick<JwtPayload, 'sub' | 'email' | 'role'>,
): Promise<string> {
  return new SignJWT({ email: payload.email, role: payload.role })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(payload.sub)
    .setIssuedAt()
    .setExpirationTime('7d')
    .sign(getJwtSecret())
}

export async function verifyToken(token: string): Promise<JwtPayload> {
  try {
    const { payload } = await jwtVerify(token, getJwtSecret(), {
      algorithms: ['HS256'],
    })
    if (
      typeof payload.sub !== 'string' ||
      typeof payload.email !== 'string' ||
      typeof payload.role !== 'string' ||
      typeof payload.iat !== 'number' ||
      typeof payload.exp !== 'number'
    ) {
      throw new AuthError('UNAUTHENTICATED', 'Malformed token')
    }
    return {
      sub: payload.sub,
      email: payload.email,
      role: payload.role as Role,
      iat: payload.iat,
      exp: payload.exp,
    }
  } catch (err) {
    if (err instanceof AuthError) throw err
    throw new AuthError('UNAUTHENTICATED', 'Invalid or expired token')
  }
}

export async function requireAuth(
  req: Request,
  minRole?: Role,
): Promise<JwtPayload> {
  const header = req.headers.get('authorization') ?? ''
  const match = /^Bearer\s+(.+)$/i.exec(header)
  if (!match || !match[1]) {
    throw new AuthError('UNAUTHENTICATED', 'Missing bearer token')
  }
  const payload = await verifyToken(match[1])
  if (minRole && ROLE_RANK[payload.role] < ROLE_RANK[minRole]) {
    throw new AuthError('FORBIDDEN', `${minRole} role required`)
  }
  return payload
}

export function assertOwnerOrAdmin(
  userId: string,
  authorId: string,
  role: Role,
): void {
  if (role === 'ADMIN') return
  if (userId === authorId) return
  throw new AuthError('FORBIDDEN', 'Only the author or an ADMIN can modify')
}
