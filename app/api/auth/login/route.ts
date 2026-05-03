import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { signToken, verifyPassword, AuthError } from '@/lib/auth'
import { LoginSchema } from '@/types/auth'
import { handleApiError, errorResponse } from '@/lib/api-errors'
import { attachSessionCookie } from '@/lib/session-cookie'
import { checkRateLimit, getRequestIp } from '@/lib/rate-limit'

export async function POST(req: Request) {
  try {
    const ip = getRequestIp(req)
    const limit = checkRateLimit(`login:${ip}`, { limit: 10, windowMs: 15 * 60 * 1000 })
    if (!limit.allowed) {
      const res = errorResponse(429, {
        error: 'RATE_LIMITED',
        message: 'Too many login attempts. Try again later.',
      })
      res.headers.set('Retry-After', String(limit.retryAfterSeconds))
      return res
    }
    const body = LoginSchema.parse(await req.json())
    const user = await prisma.user.findUnique({
      where: { email: body.email },
      select: { id: true, email: true, role: true, passwordHash: true },
    })
    if (!user || !(await verifyPassword(body.password, user.passwordHash))) {
      throw new AuthError('UNAUTHENTICATED', 'Invalid credentials')
    }
    const token = await signToken({ sub: user.id, email: user.email, role: user.role })
    const response = NextResponse.json(
      { token, user: { id: user.id, email: user.email, role: user.role } },
      { status: 200 },
    )
    return attachSessionCookie(response, token)
  } catch (err) {
    return handleApiError(err)
  }
}
