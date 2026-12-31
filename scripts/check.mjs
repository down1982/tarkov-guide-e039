import { readdirSync, readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
function check(dir) {
  for (const f of readdirSync(dir, { withFileTypes: true })) {
    if (f.name.startsWith('.') || ['dist', 'node_modules', 'build'].includes(f.name)) continue
    const path = join(dir, f.name)
    if (f.isDirectory()) check(path)
    else if (/\.[cm]?js$/.test(path)) execFileSync(process.execPath, ['--check', path])
    else if (path.endsWith('.json')) JSON.parse(readFileSync(path, 'utf8'))
  }
}
check('.')
const manifest = JSON.parse(readFileSync('data/generated/manifest.json', 'utf8'))
if (manifest.uuid !== 'e039b329-6dad-4a2f-bf70-2613209245f2') throw Error('Unexpected project UUID')
console.log('JavaScript syntax and JSON OK')
