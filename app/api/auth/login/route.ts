import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { signToken, verifyPassword, AuthError } from '@/lib/auth'
import { LoginSchema } from '@/types/auth'
import { handleApiError } from '@/lib/api-errors'

export async function POST(req: Request) {
  try {
    const body = LoginSchema.parse(await req.json())
    const user = await prisma.user.findUnique({
      where: { email: body.email },
      select: { id: true, email: true, role: true, passwordHash: true },
    })
    if (!user || !(await verifyPassword(body.password, user.passwordHash))) {
      throw new AuthError('UNAUTHENTICATED', 'Invalid credentials')
    }
    const token = await signToken({ sub: user.id, email: user.email, role: user.role })
    return NextResponse.json(
      { token, user: { id: user.id, email: user.email, role: user.role } },
      { status: 200 },
    )
  } catch (err) {
    return handleApiError(err)
  }
}
