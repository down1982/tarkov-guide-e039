import { build } from 'esbuild'
import { mkdirSync, writeFileSync, copyFileSync } from 'node:fs'
import { snapshot } from '../../packages/shared/snapshot.mjs'
const root = 'apps/miniprogram/'
const local = root + 'miniprogram/generated/'
const cloud = root + 'cloudfunctions/'
mkdirSync(local, { recursive: true })
for (const name of ['guide', 'syncData']) mkdirSync(cloud + name, { recursive: true })
// Identical records across modes are stored once, mode-specific flea prices are separated,
// repetitive recipe tuples are compacted, search-index tokens are deduplicated against record fields,
// and repeated strings are interned — keeping the full game dataset well under the 2 MiB limit.
const { manifest, guides, season } = snapshot('pve')
const poolKeys = ['tasks', 'items', 'hideout', 'maps', 'ammo', 'traders', 'prestige', 'crafts', 'barters']
const pools = Object.fromEntries(poolKeys.map((k) => [k, []]))
const refs = {}
const indexPool = []
for (const mode of Object.keys(manifest.modes)) {
  const db = snapshot(mode)
  refs[mode] = {}
  for (const k of poolKeys) {
    const pool = pools[k]
    if (k === 'items' || k === 'ammo') {
      const flea = []
      refs[mode][k] = db[k].map(({ flea: price, ...base }) => {
        flea.push(price)
        const value = JSON.stringify(base)
        let i = pool.indexOf(value)
        if (i < 0) i = pool.push(value) - 1
        return i
      })
      refs[mode][k + 'Flea'] = flea
      continue
    }
    const rows =
      k === 'crafts'
        ? db.crafts.map((c) => [
            c.id,
            c.station,
            c.level,
            c.sec,
            [c.out.id, c.out.name, c.out.count],
            c.in.map((r) => [r.id, r.name, r.count]),
          ])
        : k === 'barters'
          ? db.barters.map((b) => [
              b.id,
              b.trader,
              b.level,
              b.task || '',
              [b.out.id, b.out.name, b.out.count],
              b.in.map((r) => [r.id, r.name, r.count]),
            ])
          : db[k]
    refs[mode][k] = rows.map((row) => {
      const value = JSON.stringify(row)
      let i = pool.indexOf(value)
      if (i < 0) i = pool.push(value) - 1
      return i
    })
  }
  // Store index entries as [id, prefix-stripped extra] by stripping the leading "name short slug" prefix
  // or full string when it differs.
  const baseText = new Map()
  for (const r of db.tasks) baseText.set(r.id, [r.name, r.slug].filter(Boolean).join(' ').toLowerCase())
  for (const r of db.hideout) baseText.set(r.id, [r.name, r.slug].filter(Boolean).join(' ').toLowerCase())
  for (const r of db.items)
    baseText.set(r.id, [r.name, r.short, r.slug].filter(Boolean).join(' ').toLowerCase())
  refs[mode].index = Object.entries(db.index).map(([id, text]) => {
    const pre = baseText.get(id)
    const entry =
      pre && (text === pre || text.startsWith(pre + ' ')) ? [id, 1, text.slice(pre.length)] : [id, 0, text]
    const value = JSON.stringify(entry)
    let i = indexPool.indexOf(value)
    if (i < 0) i = indexPool.push(value) - 1
    return i
  })
}
for (const k of poolKeys) pools[k] = pools[k].map((s) => JSON.parse(s))
pools.index = indexPool.map((s) => JSON.parse(s))

// Intern repeated strings (IDs, names, slugs) with length >= 6 using '\u0001' + base36 index marker.
const freq = new Map()
function countStrings(v) {
  if (typeof v === 'string') {
    if (v.length >= 6 && v.charCodeAt(0) !== 1) freq.set(v, (freq.get(v) || 0) + 1)
    return
  }
  if (Array.isArray(v)) {
    for (const item of v) countStrings(item)
    return
  }
  if (v && typeof v === 'object') {
    for (const val of Object.values(v)) countStrings(val)
  }
}
countStrings(pools)
const dict = [...freq.entries()]
  .filter(([s, c]) => c >= 2 && s.length * (c - 1) > 8)
  .sort((a, b) => b[1] * b[0].length - a[1] * a[0].length)
  .map(([s]) => s)
const dictIdx = new Map(dict.map((s, i) => [s, '\u0001' + i.toString(36)]))
function encodeStrings(v) {
  if (typeof v === 'string') return dictIdx.get(v) ?? v
  if (Array.isArray(v)) return v.map(encodeStrings)
  if (v && typeof v === 'object') {
    const out = {}
    for (const [k, val] of Object.entries(v)) out[k] = encodeStrings(val)
    return out
  }
  return v
}
const encodedPools = encodeStrings(pools)

const source =
  'const pack=' +
  JSON.stringify({ manifest, guides, season, dict, pools: encodedPools, refs }) +
  '\n' +
  `let decoded
function dec(v) {
  if (typeof v === 'string') return v.charCodeAt(0) === 1 ? pack.dict[parseInt(v.slice(1), 36)] : v
  if (Array.isArray(v)) return v.map(dec)
  if (v && typeof v === 'object') {
    const o = {}
    for (const k in v) o[k] = dec(v[k])
    return o
  }
  return v
}
function itemRef(t) { return { id: t[0], name: t[1], count: t[2] } }
module.exports=function snapshot(mode) {
  if (!decoded) {
    decoded = dec(pack.pools)
    decoded.crafts = decoded.crafts.map(c => ({ id: c[0], station: c[1], level: c[2], sec: c[3], out: itemRef(c[4]), in: c[5].map(itemRef) }))
    decoded.barters = decoded.barters.map(b => {
      const o = { id: b[0], trader: b[1], level: b[2], out: itemRef(b[4]), in: b[5].map(itemRef) }
      if (b[3]) o.task = b[3]
      return o
    })
  }
  const db={manifest:pack.manifest,guides:pack.guides,season:pack.season}
  const ref=pack.refs[mode]
  for(const k of ['tasks','hideout','maps','traders','prestige','crafts','barters']) db[k]=ref[k].map(i=>decoded[k][i])
  db.items=ref.items.map((i,idx)=>Object.assign({},decoded.items[i],{flea:ref.itemsFlea[idx]}))
  db.ammo=ref.ammo.map((i,idx)=>Object.assign({},decoded.ammo[i],{flea:ref.ammoFlea[idx]}))
  const pre={}
  for(const r of db.tasks) pre[r.id]=[r.name,r.slug].filter(Boolean).join(' ').toLowerCase()
  for(const r of db.hideout) pre[r.id]=[r.name,r.slug].filter(Boolean).join(' ').toLowerCase()
  for(const r of db.items) pre[r.id]=[r.name,r.short,r.slug].filter(Boolean).join(' ').toLowerCase()
  db.index={}
  for(const i of ref.index) {
    const e=decoded.index[i]
    db.index[e[0]]=e[1]?(pre[e[0]]+e[2]):e[2]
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
