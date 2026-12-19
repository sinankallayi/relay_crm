import { fileURLToPath } from 'node:url'

/** @type {import('next').NextConfig} */
const config = {
  output: 'export',
  trailingSlash: true,
  images: { unoptimized: true },
  devIndicators: false,
  turbopack: { root: fileURLToPath(new URL('.', import.meta.url)) },
}

export default config
