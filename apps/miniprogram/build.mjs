import { build } from 'esbuild'
import { mkdirSync, writeFileSync, copyFileSync } from 'node:fs'
import { snapshot } from '../../packages/shared/snapshot.mjs'
const root = 'apps/miniprogram/'
const local = root + 'miniprogram/generated/'
const cloud = root + 'cloudfunctions/'
mkdirSync(local, { recursive: true })
for (const name of ['guide', 'syncData']) mkdirSync(cloud + name, { recursive: true })
// Identical records across modes are stored once. Mode-specific flea prices are stored separately
// so shared item metadata and usage lists stay deduplicated under the 2 MiB mini-program limit.
const { manifest, guides, season } = snapshot('pve')
const pools = { tasks: [], items: [], hideout: [], index: [] }
const refs = {}
for (const mode of Object.keys(manifest.modes)) {
  const db = snapshot(mode)
  refs[mode] = {}
  for (const k of Object.keys(pools)) {
    const pool = pools[k]
    if (k === 'items') {
      const flea = []
      refs[mode].items = db.items.map(({ flea: price, ...base }) => {
        flea.push(price)
        const value = JSON.stringify(base)
        let i = pool.indexOf(value)
        if (i < 0) i = pool.push(value) - 1
        return i
      })
      refs[mode].flea = flea
      continue
    }
    const rows = k === 'index' ? Object.entries(db.index) : db[k]
    refs[mode][k] = rows.map((row) => {
      const value = JSON.stringify(row)
      let i = pool.indexOf(value)
      if (i < 0) i = pool.push(value) - 1
      return i
    })
  }
}
for (const k of Object.keys(pools)) pools[k] = pools[k].map((s) => JSON.parse(s))
const source =
  'const pack=' +
  JSON.stringify({ manifest, guides, season, pools, refs }) +
  '\n' +
  `module.exports=function snapshot(mode) {
  const db={manifest:pack.manifest,guides:pack.guides,season:pack.season}
  const ref=pack.refs[mode]
  for(const k of ['tasks','hideout']) db[k]=ref[k].map(i=>pack.pools[k][i])
  db.items=ref.items.map((i,idx)=>Object.assign({},pack.pools.items[i],{flea:ref.flea[idx]}))
  db.index={}
  for(const i of ref.index) {
    const pair=pack.pools.index[i]
    db.index[pair[0]]=pair[1]
  }
  return db
}
`
writeFileSync(local + 'snapshot.js', source)
copyFileSync(local + 'snapshot.js', cloud + 'syncData/snapshot.js')
await build({
  entryPoints: ['packages/shared/query.js'],
  bundle: true,
  format: 'cjs',
  platform: 'neutral',
  target: 'es2018',
  outfile: local + 'query.js',
})
for (const name of ['query', 'context'])
  copyFileSync('packages/shared/' + name + '.js', cloud + 'guide/' + name + '.js')
console.log('Packed data', Buffer.byteLength(source), 'bytes, version', manifest.version)
