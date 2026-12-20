import { Analytics } from '@vercel/analytics/next'
import { SpeedInsights } from '@vercel/speed-insights/next'
import type { Metadata, Viewport } from 'next'
import { Caveat, Cherry_Bomb_One, DM_Sans, Lora, Space_Mono, VT323 } from 'next/font/google'
import { AppProviders } from '@/components/app-providers'
import './globals.css'

const dmSans = DM_Sans({ subsets: ['latin'], variable: '--font-dm-sans' })
const cherry = Cherry_Bomb_One({ subsets: ['latin'], weight: '400', variable: '--font-cherry' })
const spaceMono = Space_Mono({ subsets: ['latin'], weight: ['400', '700'], variable: '--font-space-mono' })
const lora = Lora({ subsets: ['latin'], variable: '--font-lora' })
const vt323 = VT323({ subsets: ['latin'], weight: '400', variable: '--font-vt323' })
const caveat = Caveat({ subsets: ['latin'], variable: '--font-caveat' })

export const metadata: Metadata = {
  title: 'Poke Me! — build a profile, poke your people',
  description:
    'A cozy social space to build your own customizable Poke Site and poke people who share your interests. Poke back to unlock chat.',
  icons: {
    icon: [
      { url: '/icon-light-32x32.png?v=2', media: '(prefers-color-scheme: light)' },
      { url: '/icon-dark-32x32.png?v=2', media: '(prefers-color-scheme: dark)' },
      { url: '/icon.svg?v=2', type: 'image/svg+xml' },
    ],
    apple: '/apple-icon.png?v=2',
  },
}

export const viewport: Viewport = {
  colorScheme: 'light',
  themeColor: '#fceef2',
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      className={`bg-background ${dmSans.variable} ${cherry.variable} ${spaceMono.variable} ${lora.variable} ${vt323.variable} ${caveat.variable}`}
    >
      <body className="antialiased">
        <AppProviders>{children}</AppProviders>
        {process.env.NODE_ENV === 'production' && <Analytics />}
        {process.env.NODE_ENV === 'production' && <SpeedInsights />}
      </body>
    </html>
  )
}
