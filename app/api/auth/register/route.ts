import { NextResponse } from 'next/server'
import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { hashPassword, signToken } from '@/lib/auth'
import { RegisterSchema } from '@/types/auth'
import { ConflictError, handleApiError } from '@/lib/api-errors'

export async function POST(req: Request) {
  try {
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
    return NextResponse.json({ token, user }, { status: 201 })
  } catch (err) {
    return handleApiError(err)
  }
}
