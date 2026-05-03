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

// ─── In-edge rate limiter (300 req/min per IP for authenticated API routes) ──
type Bucket = { count: number; windowStart: number }
const rateBuckets = new Map<string, Bucket>()
const API_RATE_LIMIT = 300
const API_WINDOW_MS = 60_000

function checkApiRateLimit(ip: string): { allowed: boolean; retryAfter: number } {
  const now = Date.now()
  const key = `api:${ip}`
  const bucket = rateBuckets.get(key)

  if (!bucket || now - bucket.windowStart > API_WINDOW_MS) {
    rateBuckets.set(key, { count: 1, windowStart: now })
    return { allowed: true, retryAfter: 0 }
  }
  if (bucket.count >= API_RATE_LIMIT) {
    const retryAfter = Math.ceil((API_WINDOW_MS - (now - bucket.windowStart)) / 1000)
    return { allowed: false, retryAfter }
  }
  bucket.count++
  return { allowed: true, retryAfter: 0 }
}

function getIp(req: NextRequest): string {
  return (
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ??
    req.headers.get('x-real-ip') ??
    'unknown'
  )
}

export async function middleware(req: NextRequest) {
  const ip = getIp(req)

  // API rate limit check (before JWT so even unauthenticated DoS is throttled)
  const rate = checkApiRateLimit(ip)
  if (!rate.allowed) {
    return new NextResponse(
      JSON.stringify({ error: 'RATE_LIMITED', message: 'Too many requests' }),
      {
        status: 429,
        headers: {
          'Content-Type': 'application/json',
          'Retry-After': String(rate.retryAfter),
        },
      },
    )
  }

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
