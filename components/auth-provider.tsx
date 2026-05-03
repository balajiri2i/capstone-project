'use client'

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { api, getToken, setToken, clearToken, type ApiUser } from '@/lib/api-client'

type AuthState = {
  user: ApiUser | null
  token: string | null
  isLoading: boolean
}

type AuthContextValue = AuthState & {
  login: (email: string, password: string) => Promise<void>
  register: (email: string, password: string) => Promise<void>
  logout: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

const USER_KEY = 'teamwiki_user'

function decodeJwtPayload(token: string): { exp?: number } | null {
  try {
    const parts = token.split('.')
    if (parts.length !== 3 || !parts[1]) return null
    const padded = parts[1].replace(/-/g, '+').replace(/_/g, '/')
    const json = atob(padded + '='.repeat((4 - (padded.length % 4)) % 4))
    return JSON.parse(json) as { exp?: number }
  } catch {
    return null
  }
}

function isTokenValid(token: string): boolean {
  const payload = decodeJwtPayload(token)
  if (!payload?.exp) return false
  return payload.exp * 1000 > Date.now()
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const router = useRouter()
  const [state, setState] = useState<AuthState>({
    user: null,
    token: null,
    isLoading: true,
  })

  useEffect(() => {
    const token = getToken()
    const userJson = typeof window !== 'undefined' ? window.localStorage.getItem(USER_KEY) : null
    if (token && isTokenValid(token) && userJson) {
      try {
        const user = JSON.parse(userJson) as ApiUser
        setState({ user, token, isLoading: false })
        return
      } catch {
        clearToken()
      }
    }
    if (token) clearToken()
    if (typeof window !== 'undefined') window.localStorage.removeItem(USER_KEY)
    setState({ user: null, token: null, isLoading: false })
  }, [])

  const persist = useCallback((token: string, user: ApiUser) => {
    setToken(token)
    window.localStorage.setItem(USER_KEY, JSON.stringify(user))
    setState({ user, token, isLoading: false })
  }, [])

  const login = useCallback(
    async (email: string, password: string) => {
      const { token, user } = await api.login({ email, password })
      persist(token, user)
      router.push('/articles')
      router.refresh()
    },
    [persist, router],
  )

  const register = useCallback(
    async (email: string, password: string) => {
      const { token, user } = await api.register({ email, password })
      persist(token, user)
      router.push('/articles')
      router.refresh()
    },
    [persist, router],
  )

  const logout = useCallback(async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST' })
    } catch {
      // best-effort cookie clear; localStorage cleanup still happens
    }
    clearToken()
    if (typeof window !== 'undefined') window.localStorage.removeItem(USER_KEY)
    setState({ user: null, token: null, isLoading: false })
    router.push('/login')
    router.refresh()
  }, [router])

  return (
    <AuthContext.Provider value={{ ...state, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
