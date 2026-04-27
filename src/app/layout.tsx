import type { Metadata } from 'next'
import { DM_Sans } from 'next/font/google'
import Script from 'next/script'
import './globals.css'

const dmSans = DM_Sans({
  subsets: ['latin'],
  weight: ['300', '400', '500', '600', '700', '800'],
  variable: '--font-dm-sans',
})

export const metadata: Metadata = {
  title: 'G247 Client Portal',
  description: 'Group 24/7 Worldwide — Client Portal',
}

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover' as const,
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${dmSans.variable} h-full`} style={{ fontFamily: 'var(--font-dm-sans), DM Sans, sans-serif' }}>
      <body className="h-full">
        {children}
        <Script src="https://server.fillout.com/embed/v1/" strategy="afterInteractive" />
      </body>
    </html>
  )
}
