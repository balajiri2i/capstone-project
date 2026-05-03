import { NextResponse, type NextRequest } from 'next/server'
import { jwtVerify } from 'jose'

const SESSION_COOKIE = 'teamwiki_session'

function getSecret(): Uint8Array {
  const secret = process.env.JWT_SECRET
  if (!secret) throw new Error('JWT_SECRET is not set')
  return new TextEncoder().encode(secret)
}

function unauthorized(message: string): NextResponse {
  return NextResponse.json(
    { error: 'UNAUTHORIZED', message },
    { status: 401 },
  )
}

export async function middleware(req: NextRequest) {
  const headerToken = (() => {
    const header = req.headers.get('authorization') ?? ''
    const match = /^Bearer\s+(.+)$/i.exec(header)
    return match?.[1] ?? null
  })()
  const cookieToken = req.cookies.get(SESSION_COOKIE)?.value ?? null
  const token = headerToken ?? cookieToken

  if (!token) return unauthorized('Missing bearer token or session cookie')

  try {
    await jwtVerify(token, getSecret(), { algorithms: ['HS256'] })
    if (!headerToken && cookieToken) {
      const requestHeaders = new Headers(req.headers)
      requestHeaders.set('authorization', `Bearer ${cookieToken}`)
      return NextResponse.next({ request: { headers: requestHeaders } })
    }
    return NextResponse.next()
  } catch {
    return unauthorized('Invalid or expired token')
  }
}

export const config = {
  matcher: [
    '/api/articles/:path*',
    '/api/tags/:path*',
    '/api/auth/logout',
  ],
}
