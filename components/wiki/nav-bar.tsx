'use client'

import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { useAuth } from '@/components/auth-provider'

export function NavBar() {
  const { user, logout, isLoading } = useAuth()
  return (
    <nav className="border-b border-gray-200 bg-white">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
        <Link href="/articles" className="text-lg font-bold text-gray-900">
          TeamWiki
        </Link>
        <div className="flex items-center gap-3">
          {isLoading ? null : user ? (
            <>
              <Link href="/articles" className="text-sm text-gray-600 hover:text-gray-900">
                Articles
              </Link>
              {(user.role === 'EDITOR' || user.role === 'ADMIN') && (
                <Link
                  href="/articles/new"
                  className="text-sm text-gray-600 hover:text-gray-900"
                >
                  New
                </Link>
              )}
              <span className="text-sm text-gray-500">{user.email}</span>
              <Badge variant="secondary">{user.role}</Badge>
              <Button variant="outline" size="sm" onClick={logout}>
                Logout
              </Button>
            </>
          ) : (
            <>
              <Link href="/login" className="text-sm text-gray-600 hover:text-gray-900">
                Sign in
              </Link>
              <Link href="/register">
                <Button size="sm">Register</Button>
              </Link>
            </>
          )}
        </div>
      </div>
    </nav>
  )
}
