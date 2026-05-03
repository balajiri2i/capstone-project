import { NextResponse } from 'next/server'
import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { hashPassword, signToken } from '@/lib/auth'
import { RegisterSchema } from '@/types/auth'
import { ConflictError, handleApiError, errorResponse } from '@/lib/api-errors'
import { attachSessionCookie } from '@/lib/session-cookie'
import { checkRateLimit, getRequestIp } from '@/lib/rate-limit'

export async function POST(req: Request) {
  try {
    const ip = getRequestIp(req)
    const limit = checkRateLimit(`register:${ip}`, { limit: 10, windowMs: 15 * 60 * 1000 })
    if (!limit.allowed) {
      const res = errorResponse(429, {
        error: 'RATE_LIMITED',
        message: 'Too many registration attempts. Try again later.',
      })
      res.headers.set('Retry-After', String(limit.retryAfterSeconds))
      return res
    }
    const body = RegisterSchema.parse(await req.json())
    const passwordHash = await hashPassword(body.password)
    let user
    try {
      user = await prisma.user.create({
        data: { email: body.email, passwordHash, role: 'VIEWER' },
        select: { id: true, email: true, role: true },
      })
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        throw new ConflictError('Email already in use')
      }
      throw err
    }
    const token = await signToken({ sub: user.id, email: user.email, role: user.role })
    const response = NextResponse.json({ token, user }, { status: 201 })
    return attachSessionCookie(response, token)
  } catch (err) {
    return handleApiError(err)
  }
}
