// Regenerates the PWA icons from the brand mark. Run with: npm run icons
import sharp from 'sharp'

// Full-bleed mocha square so the 512 icon survives a maskable crop; the mark sits in the safe zone.
const svg = (
  size,
) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 100 100">
<defs>
<linearGradient id="m" x1="50" y1="0" x2="50" y2="100" gradientUnits="userSpaceOnUse"><stop stop-color="#855C44"/><stop offset="1" stop-color="#4A2F20"/></linearGradient>
<radialGradient id="g" cx="22" cy="14" r="70" gradientUnits="userSpaceOnUse"><stop stop-color="#F2DEC0" stop-opacity=".34"/><stop offset="1" stop-color="#F2DEC0" stop-opacity="0"/></radialGradient>
</defs>
<rect width="100" height="100" fill="url(#m)"/>
<rect width="100" height="100" fill="url(#g)"/>
<g transform="translate(26 26) scale(.48)" fill="#F3E0C0">
<path d="M9 3h18.4C35 3 39 7 37.3 13.4c-1.3 5.4-5.4 9.2-11 10.3L34 37H22.2L12 17.3h12.5c2.1 0 3.7-1.3 4-3.2.3-1.9-1.1-3-3-3H3L9 3Z"/>
<path d="m7.2 17.3 6.4 12.6L11 37H.8l6.4-19.7Z"/>
</g>
</svg>`

for (const size of [192, 512]) {
  await sharp(Buffer.from(svg(size)))
    .png({ compressionLevel: 9 })
    .toFile(`public/icon-${size}.png`)
  console.log('public/icon-' + size + '.png')
}
