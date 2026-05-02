import { z } from 'zod'
import type { Role } from '@prisma/client'

export const RegisterSchema = z.object({
  email: z.string().trim().email().max(255),
  password: z.string().min(8).max(72),
})

export const LoginSchema = z.object({
  email: z.string().trim().email().max(255),
  password: z.string().min(1).max(72),
})

export type RegisterInput = z.infer<typeof RegisterSchema>
export type LoginInput = z.infer<typeof LoginSchema>

export type JwtPayload = {
  sub: string
  email: string
  role: Role
  iat: number
  exp: number
}
