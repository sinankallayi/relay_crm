// Regenerates the Android (any + maskable), iOS (apple-touch-icon), and PWA launch splash assets.
// Run with: npm run icons
import sharp from 'sharp'

const R_MAIN =
  'M9 3h18.4C35 3 39 7 37.3 13.4c-1.3 5.4-5.4 9.2-11 10.3L34 37H22.2L12 17.3h12.5c2.1 0 3.7-1.3 4-3.2.3-1.9-1.1-3-3-3H3L9 3Z'
const R_LEG = 'm7.2 17.3 6.4 12.6L11 37H.8l6.4-19.7Z'

// Visual bounding-box center of the combined R paths is (19.225, 20.0).
function markTransform(cx, cy, scale) {
  const tx = (cx - 19.225 * scale).toFixed(3)
  const ty = (cy - 20.0 * scale).toFixed(3)
  return `translate(${tx} ${ty}) scale(${scale})`
}

function sharedDefs() {
  return `
    <linearGradient id="goldMark" x1="0" y1="3" x2="36" y2="38" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#FFFDF8"/>
      <stop offset="38%" stop-color="#F6E3C0"/>
      <stop offset="78%" stop-color="#E0BC84"/>
      <stop offset="100%" stop-color="#C69757"/>
    </linearGradient>
    <linearGradient id="rimGold" x1="12" y1="10" x2="88" y2="90" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#F9E8CA" stop-opacity="0.62"/>
      <stop offset="45%" stop-color="#DFB97E" stop-opacity="0.22"/>
      <stop offset="100%" stop-color="#FFF6E6" stop-opacity="0.08"/>
    </linearGradient>
    <filter id="markShadow" x="-25%" y="-25%" width="150%" height="160%">
      <feDropShadow dx="0" dy="2.2" stdDeviation="2.4" flood-color="#0B0604" flood-opacity="0.52"/>
    </filter>
  `
}

function contourWaves(opacity = 0.1) {
  return `
    <g fill="none" stroke="#F4DFB8" stroke-opacity="${opacity}" stroke-width="0.65">
      <path d="M-8 74 C 22 58, 46 84, 108 46"/>
      <path d="M-8 80 C 25 63, 50 88, 108 52"/>
      <path d="M-8 86 C 28 68, 54 92, 108 58"/>
      <path d="M-8 92 C 31 73, 58 96, 108 64"/>
    </g>
  `
}

// 1. Sculpted rounded-squircle emblem on transparent canvas ("purpose": "any" & Android 12+ splash icon)
function anyEmblemSvg(size) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 100 100">
    <defs>
      ${sharedDefs()}
      <linearGradient id="tileBg" x1="22" y1="10" x2="80" y2="90" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#6B4835"/>
        <stop offset="48%" stop-color="#382319"/>
        <stop offset="100%" stop-color="#1B100C"/>
      </linearGradient>
      <radialGradient id="tileGlow" cx="28" cy="18" r="64" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#F6E2BE" stop-opacity="0.34"/>
        <stop offset="55%" stop-color="#D8AC6E" stop-opacity="0.08"/>
        <stop offset="100%" stop-color="#F6E2BE" stop-opacity="0"/>
      </radialGradient>
      <clipPath id="tileClip">
        <rect x="12" y="12" width="76" height="76" rx="20"/>
      </clipPath>
      <filter id="tileShadow" x="-20%" y="-20%" width="140%" height="145%">
        <feDropShadow dx="0" dy="3.5" stdDeviation="4" flood-color="#070403" flood-opacity="0.55"/>
      </filter>
    </defs>
    <g filter="url(#tileShadow)">
      <rect x="12" y="12" width="76" height="76" rx="20" fill="url(#tileBg)"/>
    </g>
    <g clip-path="url(#tileClip)">
      <rect x="12" y="12" width="76" height="76" fill="url(#tileGlow)"/>
      ${contourWaves(0.11)}
    </g>
    <rect x="12.6" y="12.6" width="74.8" height="74.8" rx="19.4" fill="none" stroke="url(#rimGold)" stroke-width="1.2"/>
    <g transform="${markTransform(50, 50, 1.08)}" fill="url(#goldMark)" filter="url(#markShadow)">
      <path d="${R_MAIN}"/>
      <path d="${R_LEG}"/>
    </g>
  </svg>`
}

// 2. Full-bleed Android Adaptive / Maskable icon ("purpose": "maskable", centered in inner 66% safe zone)
function maskableSvg(size) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 100 100">
    <defs>
      ${sharedDefs()}
      <linearGradient id="maskBg" x1="18" y1="0" x2="82" y2="100" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#5B3C2B"/>
        <stop offset="52%" stop-color="#2B1B13"/>
        <stop offset="100%" stop-color="#150D09"/>
      </linearGradient>
      <radialGradient id="maskGlow" cx="32" cy="22" r="68" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#F5E1BD" stop-opacity="0.30"/>
        <stop offset="55%" stop-color="#D7AA6B" stop-opacity="0.07"/>
        <stop offset="100%" stop-color="#F5E1BD" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <rect width="100" height="100" fill="url(#maskBg)"/>
    <rect width="100" height="100" fill="url(#maskGlow)"/>
    ${contourWaves(0.11)}
    <g transform="${markTransform(50, 50, 1.08)}" fill="url(#goldMark)" filter="url(#markShadow)">
      <path d="${R_MAIN}"/>
      <path d="${R_LEG}"/>
    </g>
  </svg>`
}

// 3. Full-bleed opaque iOS Home Screen icon (180x180 apple-touch-icon, Apple squircle-proportioned)
function appleIconSvg(size) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 100 100">
    <defs>
      ${sharedDefs()}
      <linearGradient id="iosBg" x1="20" y1="0" x2="80" y2="100" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#684532"/>
        <stop offset="50%" stop-color="#332017"/>
        <stop offset="100%" stop-color="#170E0A"/>
      </linearGradient>
      <radialGradient id="iosGlow" cx="28" cy="16" r="74" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#F7E4C3" stop-opacity="0.34"/>
        <stop offset="52%" stop-color="#D8AC6E" stop-opacity="0.08"/>
        <stop offset="100%" stop-color="#F7E4C3" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <rect width="100" height="100" fill="url(#iosBg)"/>
    <rect width="100" height="100" fill="url(#iosGlow)"/>
    ${contourWaves(0.12)}
    <g transform="${markTransform(50, 50, 1.34)}" fill="url(#goldMark)" filter="url(#markShadow)">
      <path d="${R_MAIN}"/>
      <path d="${R_LEG}"/>
    </g>
  </svg>`
}

// 4. High-DPI iOS standalone startup splash screen (1170x2532 retina portrait)
function appleSplashSvg(width = 1170, height = 2532) {
  const cx = width / 2
  const cy = height * 0.455
  const card = 236
  const x = cx - card / 2
  const y = cy - card / 2
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
    <defs>
      <radialGradient id="ambient" cx="${cx}" cy="${cy - 40}" r="680" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#C89858" stop-opacity="0.20"/>
        <stop offset="52%" stop-color="#5A3B2A" stop-opacity="0.09"/>
        <stop offset="100%" stop-color="#16110F" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="splashTile" x1="${x}" y1="${y}" x2="${x + card}" y2="${y + card}" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#6B4835"/>
        <stop offset="50%" stop-color="#372218"/>
        <stop offset="100%" stop-color="#1B100C"/>
      </linearGradient>
      <linearGradient id="splashRim" x1="${x}" y1="${y}" x2="${x + card}" y2="${y + card}" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#F9E8CA" stop-opacity="0.65"/>
        <stop offset="50%" stop-color="#DFB97E" stop-opacity="0.22"/>
        <stop offset="100%" stop-color="#FFF6E6" stop-opacity="0.08"/>
      </linearGradient>
      <linearGradient id="splashMark" x1="0" y1="3" x2="36" y2="38" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#FFFDF8"/>
        <stop offset="40%" stop-color="#F6E3C0"/>
        <stop offset="100%" stop-color="#CA9B5B"/>
      </linearGradient>
    </defs>
    <rect width="${width}" height="${height}" fill="#16110F"/>
    <rect width="${width}" height="${height}" fill="url(#ambient)"/>
    <circle cx="${cx}" cy="${cy}" r="188" fill="none" stroke="#F3DDB4" stroke-opacity="0.08" stroke-width="1.5"/>
    <rect x="${x}" y="${y}" width="${card}" height="${card}" rx="60" fill="url(#splashTile)"/>
    <rect x="${x + 1.5}" y="${y + 1.5}" width="${card - 3}" height="${card - 3}" rx="58.5" fill="none" stroke="url(#splashRim)" stroke-width="2.5"/>
    <g transform="${markTransform(cx, cy, 3.35)}" fill="url(#splashMark)">
      <path d="${R_MAIN}"/>
      <path d="${R_LEG}"/>
    </g>
  </svg>`
}

for (const size of [192, 512]) {
  await sharp(Buffer.from(anyEmblemSvg(size)))
    .png({ compressionLevel: 9 })
    .toFile(`public/icon-${size}.png`)
  console.log(`public/icon-${size}.png`)

  await sharp(Buffer.from(maskableSvg(size)))
    .png({ compressionLevel: 9 })
    .toFile(`public/icon-maskable-${size}.png`)
  console.log(`public/icon-maskable-${size}.png`)
}

await sharp(Buffer.from(appleIconSvg(180)))
  .png({ compressionLevel: 9 })
  .toFile('public/apple-touch-icon.png')
console.log('public/apple-touch-icon.png')

await sharp(Buffer.from(appleSplashSvg(1170, 2532)))
  .png({ compressionLevel: 9 })
  .toFile('public/apple-splash.png')
console.log('public/apple-splash.png')
