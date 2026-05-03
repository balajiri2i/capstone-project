import { NextResponse } from 'next/server'

export const SESSION_COOKIE = 'teamwiki_session'
const MAX_AGE_SECONDS = 7 * 24 * 60 * 60

const cookieOptions = (maxAge: number) => ({
  httpOnly: true,
  sameSite: 'lax' as const,
  secure: process.env.NODE_ENV === 'production',
  path: '/',
  maxAge,
})

export function attachSessionCookie<T>(
  res: NextResponse<T>,
  token: string,
): NextResponse<T> {
  res.cookies.set({
    name: SESSION_COOKIE,
    value: token,
    ...cookieOptions(MAX_AGE_SECONDS),
  })
  return res
}

export function attachClearSessionCookie<T>(res: NextResponse<T>): NextResponse<T> {
  res.cookies.set({
    name: SESSION_COOKIE,
    value: '',
    ...cookieOptions(0),
  })
  return res
}

export async function getSessionToken(): Promise<string | null> {
  const { cookies } = await import('next/headers')
  const store = await cookies()
  return store.get(SESSION_COOKIE)?.value ?? null
}
