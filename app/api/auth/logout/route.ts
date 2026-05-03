import { NextResponse } from 'next/server'
import { attachClearSessionCookie } from '@/lib/session-cookie'

export async function POST() {
  const response = new NextResponse(null, { status: 204 })
  return attachClearSessionCookie(response)
}
