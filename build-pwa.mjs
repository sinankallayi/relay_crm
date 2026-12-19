import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync, readdirSync } from 'node:fs'
import { join, relative, resolve, sep } from 'node:path'

const output = resolve('out')
const template = readFileSync('worker.js', 'utf8')
const files = readdirSync(output, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile())
  .map((entry) => relative(output, join(entry.parentPath, entry.name)).split(sep).join('/'))
  // Static hosts may serve error documents with a 404, which would abort cache installation.
  .filter((file) => !/^(sw\.js$|404(\.html$|\/)|_not-found\/)|\.map$/.test(file))
  .sort()

if (!files.includes('index.html'))
  throw new Error('Build the Next.js static export before generating sw.js')

// Include worker changes and renamed files in the build fingerprint.
const hash = createHash('sha256').update(template).update(JSON.stringify(files))
const assets = files.map((file) => {
  hash.update(readFileSync(join(output, file)))
  const path = '/' + file.split('/').map(encodeURIComponent).join('/')
  return path.replace(/\/index\.html$/, '/')
})

writeFileSync(
  join(output, 'sw.js'),
  template
    .replace('BUILD_ID', hash.digest('hex').slice(0, 16))
    .replace('ASSETS', () => JSON.stringify(assets)),
)
