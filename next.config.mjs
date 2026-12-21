import { fileURLToPath } from 'node:url'

const apiBase = (process.env.RELAY_API_BASE_URL || process.env.NEXT_PUBLIC_API_BASE_URL || '').replace(
  /\/$/,
  '',
)

/** @type {import('next').NextConfig} */
const config = {
  trailingSlash: true,
  skipTrailingSlashRedirect: true,
  images: { unoptimized: true },
  devIndicators: false,
  turbopack: { root: fileURLToPath(new URL('.', import.meta.url)) },
  async rewrites() {
    if (!apiBase) return []
    return [
      {
        source: '/api/v1/:path*',
        destination: `${apiBase}/:path*`,
      },
    ]
  },
}

export default config
