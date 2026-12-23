import type { Metadata, Viewport } from 'next'
import type { ReactNode } from 'react'
import localFont from 'next/font/local'
import Workspace from '../main'
import { AppearanceProvider } from '../appearance'
import { bootstrapTheme } from '../theme-config'
import '../palette.css'
import '../styles.css'
import '../responsive.css'
import '../theme.css'

const sans = localFont({
  src: '../../node_modules/@fontsource-variable/dm-sans/files/dm-sans-latin-wght-normal.woff2',
  weight: '100 900',
  display: 'swap',
  variable: '--font-body',
})
const display = localFont({
  src: '../../node_modules/@fontsource-variable/space-grotesk/files/space-grotesk-latin-wght-normal.woff2',
  weight: '300 700',
  display: 'swap',
  variable: '--font-display',
})

export const metadata: Metadata = {
  title: { default: 'Relay CRM', template: '%s · Relay CRM' },
  description: 'Manage your leads, team and follow-ups in Relay.',
  applicationName: 'Relay CRM',
  manifest: '/manifest.webmanifest',
  icons: {
    icon: [
      { url: '/relay.svg', type: 'image/svg+xml' },
      { url: '/icon-192.png', sizes: '192x192', type: 'image/png' },
    ],
    apple: [{ url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
  appleWebApp: {
    capable: true,
    title: 'Relay',
    statusBarStyle: 'default',
    startupImage: ['/apple-splash.png'],
  },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="en-IN"
      className={sans.variable + ' ' + display.variable}
      data-theme="light"
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: bootstrapTheme }} />
      </head>
      <body>
        <AppearanceProvider>
          <Workspace>{children}</Workspace>
        </AppearanceProvider>
      </body>
    </html>
  )
}
