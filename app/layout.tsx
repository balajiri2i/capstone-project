import type { ReactNode } from 'react'
import './globals.css'
import { AuthProvider } from '@/components/auth-provider'
import { NavBar } from '@/components/wiki/nav-bar'

export const metadata = {
  title: 'TeamWiki',
  description: 'Internal knowledge management',
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <AuthProvider>
          <NavBar />
          <main className="mx-auto max-w-6xl px-4 py-8">{children}</main>
        </AuthProvider>
      </body>
    </html>
  )
}
