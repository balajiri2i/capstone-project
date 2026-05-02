import type { ReactNode } from 'react'

export const metadata = {
  title: 'TeamWiki',
  description: 'Internal knowledge management',
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}
