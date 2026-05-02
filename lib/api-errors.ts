import { NextResponse } from 'next/server'
import { ZodError } from 'zod'
import { AuthError } from '@/lib/auth'

type ErrorCode =
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'VALIDATION'
  | 'RATE_LIMITED'
  | 'INTERNAL'

type ErrorBody = {
  error: ErrorCode
  message: string
  details?: unknown
}

export function errorResponse(
  status: number,
  body: ErrorBody,
): NextResponse<ErrorBody> {
  return NextResponse.json(body, { status })
}

export function handleApiError(err: unknown): NextResponse<ErrorBody> {
  if (err instanceof AuthError) {
    if (err.code === 'UNAUTHENTICATED') {
      return errorResponse(401, { error: 'UNAUTHORIZED', message: err.message })
    }
    return errorResponse(403, { error: 'FORBIDDEN', message: err.message })
  }
  if (err instanceof ZodError) {
    return errorResponse(422, {
      error: 'VALIDATION',
      message: 'Invalid request',
      details: err.issues,
    })
  }
  if (err instanceof NotFoundError) {
    return errorResponse(404, { error: 'NOT_FOUND', message: err.message })
  }
  if (err instanceof ConflictError) {
    return errorResponse(409, { error: 'CONFLICT', message: err.message })
  }
  console.error('Unhandled API error:', err)
  return errorResponse(500, {
    error: 'INTERNAL',
    message: 'Internal server error',
  })
}

export class NotFoundError extends Error {
  constructor(message = 'Resource not found') {
    super(message)
    this.name = 'NotFoundError'
  }
}

export class ConflictError extends Error {
  constructor(message = 'Conflict') {
    super(message)
    this.name = 'ConflictError'
  }
}
