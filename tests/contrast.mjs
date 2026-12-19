// Checks WCAG contrast for the palette against the worst-case backdrop under each glass surface.
// axe-core cannot resolve text on translucent, blurred surfaces, so this is the source of truth.
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const palette = readFileSync('src/palette.css', 'utf8')
const theme = readFileSync('src/theme.css', 'utf8')

function block(source, selector) {
  const start = source.indexOf(selector + ' {')
  assert(start >= 0, 'Missing block ' + selector)
  return source.slice(start, source.indexOf('\n}', start))
}
function tokens(text) {
  const out = {}
  for (const [, name, value] of text.matchAll(/(--[\w-]+):\s*([^;]+);/g)) out[name] = value.trim()
  return out
}
const light = tokens(block(palette, ':root'))
const dark = { ...light, ...tokens(block(palette, ":root[data-theme='dark']")) }
const aside = tokens(
  [...theme.matchAll(/^aside,\r?\n\.bottomNav \{\r?\n([\s\S]*?)\r?\n\}/gm)]
    .map((m) => m[1])
    .find((b) => b.includes('--ink:')),
)

function parse(hex) {
  let h = hex.replace('#', '')
  if (h.length <= 4) h = [...h].map((c) => c + c).join('')
  const n = (i) => parseInt(h.slice(i, i + 2), 16)
  return { r: n(0), g: n(2), b: n(4), a: h.length === 8 ? n(6) / 255 : 1 }
}
const over = (top, base) => ({
  r: top.r * top.a + base.r * (1 - top.a),
  g: top.g * top.a + base.g * (1 - top.a),
  b: top.b * top.a + base.b * (1 - top.a),
  a: 1,
})
const lum = ({ r, g, b }) => {
  const f = (v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
}
const ratio = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p)
  return (x + 0.05) / (y + 0.05)
}
const hexes = (value) => [...value.matchAll(/#[0-9a-fA-F]{3,8}\b/g)].map((m) => parse(m[0]))
function resolve(map, name) {
  let value = map[name]
  while (value && /^var\(/.test(value)) value = map[value.slice(4, -1)]
  return value
}
const color = (map, name) => parse(resolve(map, name))

let failures = 0
function check(label, fg, backgrounds, min = 4.5) {
  const worst = Math.min(...backgrounds.map((bg) => ratio(over(fg, bg), bg)))
  const ok = worst >= min
  if (!ok) failures++
  console.log((ok ? 'pass ' : 'FAIL ') + worst.toFixed(2).padStart(5) + ' (min ' + min + ') ' + label)
}

for (const [name, map] of [
  ['light', light],
  ['dark', dark],
]) {
  const t = (n) => color(map, n)
  // Every backdrop the glass can sit on: each page glow at full strength over each gradient end.
  const bg = hexes(map['--page-bg'])
  const ends = bg.slice(-2)
  const glows = bg.slice(0, -2)
  const page = [...ends, ...glows.flatMap((g) => ends.map((e) => over(g, e)))]
  const cards = hexes(map['--glass-card']).flatMap((g) => page.map((b) => over(g, b)))
  const bars = hexes(map['--glass-bar']).flatMap((g) => page.map((b) => over(g, b)))
  const pops = hexes(map['--glass-pop']).flatMap((g) => page.map((b) => over(g, b)))
  const solidCard = [t('--glass-card-solid')]

  for (const [surface, list] of [
    ['page', page],
    ['card', cards],
    ['card (solid fallback)', solidCard],
    ['bar', bars],
    ['popover', pops],
  ]) {
    for (const n of ['--ink', '--text', '--muted', '--caption'])
      check(`${name} ${n} on ${surface}`, t(n), list)
  }
  check(`${name} --action on card`, t('--action'), cards)
  check(`${name} --coral text on card`, t('--coral'), cards)
  check(`${name} --placeholder on input`, t('--placeholder'), [t('--input')])
  check(`${name} --axis on card`, t('--axis'), cards)
  check(`${name} nav label on bar`, t('--nav-text'), bars)
  check(`${name} nav icon on bar (UI)`, t('--nav-icon'), bars, 3)
  check(`${name} focus ring on card (UI)`, t('--focus'), cards, 3)
  check(`${name} --on-brand on primary button`, t('--on-brand'), hexes(map['--brand-fill']))
  for (const [bgName, fgName] of [
    ['--new-bg', '--new-fg'],
    ['--qualified-bg', '--qualified-fg'],
    ['--contact-bg', '--contact-fg'],
    ['--won-bg', '--won-fg'],
    ['--lost-bg', '--lost-fg'],
    ['--proposal-bg', '--proposal-fg'],
    ['--green-soft', '--green-ink'],
    ['--blue-soft', '--blue-ink'],
    ['--gold-soft', '--gold-ink'],
    ['--orange-soft', '--orange-ink'],
    ['--pink-soft', '--pink-ink'],
    ['--indigo-soft', '--indigo-ink'],
    ['--good-soft', '--good-ink'],
    ['--error-soft', '--error-ink'],
    ['--dusk', '--action'],
  ])
    check(`${name} ${fgName} on ${bgName}`, t(fgName), [t(bgName)])

  // Mocha drawer and mobile bottom bar: scoped tokens over their glass gradients on every backdrop.
  const wash = [
    ...hexes(map['--glass-aside']),
    ...hexes(map['--glass-aside-open']),
    ...hexes(map['--glass-bottom']),
  ]
  const drawer = wash.flatMap((w) => page.map((b) => over(w, b)))
  for (const n of ['--ink', '--text', '--muted', '--caption', '--nav-text', '--action'])
    check(`${name} drawer/bottomNav ${n}`, parse(aside[n]), drawer)
  check(`${name} drawer/bottomNav nav icon (UI)`, parse(aside['--nav-icon']), drawer, 3)
  check(`${name} drawer/bottomNav focus (UI)`, parse(aside['--focus']), drawer, 3)
  check(
    `${name} drawer badge`,
    parse(aside['--action']),
    drawer.map((d) => over(parse(aside['--dusk']), d)),
  )
  check(`${name} active nav`, parse('#2c1d13'), [parse('#f7e8cb'), parse('#e5ca9b'), parse('#d9b880')])
  // Toast and hero metric card use fixed mocha surfaces in both themes.
  const toast = page.map((b) => over(t('--toast-bg'), b))
  check(`${name} toast text`, t('--toast-ink'), toast)
  check(`${name} toast accent (UI)`, t('--toast-accent'), toast, 3)
  check(`${name} toast error icon (UI)`, t('--toast-error'), toast, 3)
}

const hero = ['#7a5640', '#583b2c', '#3d2820'].map(parse)
for (const [label, fg] of [
  ['hero value/label', '#fff8f2'],
  ['hero change text', '#f2e8de'],
  ['hero up chip', '#d6f4de'],
  ['hero down chip', '#ffd6da'],
])
  check(label, parse(fg), hero)

assert.equal(failures, 0, failures + ' contrast checks failed')
console.log('All contrast checks passed')
