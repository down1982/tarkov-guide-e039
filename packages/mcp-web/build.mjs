import { build } from 'esbuild'
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { snapshot } from '../shared/snapshot.mjs'
const root = 'packages/mcp-web/'
const out = root + 'dist/'
mkdirSync(out + 'db', { recursive: true })
cpSync('data', out + 'data', { recursive: true })
for (const mode of ['pve', 'pvp', 'pvps'])
  writeFileSync(out + 'db/' + mode + '.json', JSON.stringify(snapshot(mode)))
for (const file of ['index.html', 'style.css', '_headers', 'icon.svg', 'apple-touch-icon.png']) {
  if (existsSync(root + 'web/' + file)) cpSync(root + 'web/' + file, out + file)
}
writeFileSync(
  out + 'llms.txt',
  readFileSync('data/llms.txt', 'utf8').replaceAll(
    'https://raw.githubusercontent.com/down1982/tarkov-guide-e039/main/data/',
    '/data/'
  )
)
await build({ entryPoints: [root + 'web/app.js'], bundle: true, minify: true, outfile: out + 'app.js' })
await build({
  entryPoints: [root + 'src/edgeone.mjs'],
  bundle: true,
  format: 'esm',
  platform: 'neutral',
  loader: { '.json': 'text' },
  minify: true,
  charset: 'utf8',
  outfile: root + 'build/edgeone.mjs',
})
