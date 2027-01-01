import { build } from 'esbuild'
import { mkdirSync, writeFileSync, copyFileSync } from 'node:fs'
import { snapshot } from '../../packages/shared/snapshot.mjs'

const root = 'apps/miniprogram/'
const local = root + 'miniprogram/generated/'
const subGen = root + 'miniprogram/sub/generated/'
const cloud = root + 'cloudfunctions/'
mkdirSync(local, { recursive: true })
mkdirSync(subGen, { recursive: true })
for (const name of ['guide', 'syncData']) mkdirSync(cloud + name, { recursive: true })

// Lossless multi-tier compaction for WeChat Mini Program package limits:
// 1. Cross-mode record pooling + mode-specific flea price arrays
// 2. Tuple packing for repetitive nested arrays (items.uses, tasks.objectives, crafts, barters)
// 3. Prefix-stripped search-index tokens
// 4. '\u0001' + base36 string interning per bundle
// Main package gets core datasets (< 1.1 MiB); subpackage 'sub/' gets crafts & barters (< 350 KiB);
// CloudBase syncData & EdgeOne get the unified full snapshot.

const { manifest, guides, season } = snapshot('pve')
const modes = Object.keys(manifest.modes)

function internPack(pools) {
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
  return { dict, pools: encodeStrings(pools) }
}

function packUse(u) {
  const t = [u.usage, u.id, u.name]
  if (u.usage === 'hideout') {
    t.push(u.level, u.count, u.fir ? 1 : 0)
  } else if (u.usage === 'key') {
    if (u.fir) t.push(1)
  } else {
    t.push(
      u.type,
      u.index ?? -1,
      'count' in u ? u.count : -1,
      u.fir ? 1 : 0,
      u.choices || 0,
      u.optional ? 1 : 0
    )
    while (t.length > 7 && !t[t.length - 1]) t.pop()
  }
  return t
}

function packObj(o) {
  const t = [
    o.type,
    o.text,
    'count' in o ? o.count : -1,
    o.fir ? 1 : 0,
    o.optional ? 1 : 0,
    o.items || 0,
    o.questItem || 0,
    o.dogTagLevel || 0,
    o.minDurability || 0,
  ]
  while (t.length > 3 && !t[t.length - 1]) t.pop()
  return t
}

function packTask(t) {
  return { ...t, objectives: t.objectives.map(packObj) }
}

function packItemBase(base) {
  return { ...base, uses: base.uses.map(packUse) }
}

function packCraft(c) {
  return [
    c.id,
    c.station,
    c.level,
    c.sec,
    [c.out.id, c.out.name, c.out.count],
    c.in.map((r) => [r.id, r.name, r.count]),
  ]
}

function packBarter(b) {
  return [
    b.id,
    b.trader,
    b.level,
    b.task || '',
    [b.out.id, b.out.name, b.out.count],
    b.in.map((r) => [r.id, r.name, r.count]),
  ]
}

function buildSection(keys) {
  const pools = Object.fromEntries(keys.map((k) => [k, []]))
  const refs = {}
  const indexPool = []
  const hasIndex = keys.includes('tasks')
  for (const mode of modes) {
    const db = snapshot(mode)
    refs[mode] = {}
    for (const k of keys) {
      const pool = pools[k]
      if (k === 'items' || k === 'ammo') {
        const flea = []
        refs[mode][k] = db[k].map(({ flea: price, ...base }) => {
          flea.push(price)
          const value = JSON.stringify(k === 'items' ? packItemBase(base) : base)
          let i = pool.indexOf(value)
          if (i < 0) i = pool.push(value) - 1
          return i
        })
        refs[mode][k + 'Flea'] = flea
        continue
      }
      const rows =
        k === 'tasks'
          ? db.tasks.map(packTask)
          : k === 'crafts'
            ? db.crafts.map(packCraft)
            : k === 'barters'
              ? db.barters.map(packBarter)
              : db[k]
      refs[mode][k] = rows.map((row) => {
        const value = JSON.stringify(row)
        let i = pool.indexOf(value)
        if (i < 0) i = pool.push(value) - 1
        return i
      })
    }
    if (hasIndex) {
      const baseText = new Map()
      for (const r of db.tasks) baseText.set(r.id, [r.name, r.slug].filter(Boolean).join(' ').toLowerCase())
      for (const r of db.hideout) baseText.set(r.id, [r.name, r.slug].filter(Boolean).join(' ').toLowerCase())
      for (const r of db.items)
        baseText.set(r.id, [r.name, r.short, r.slug].filter(Boolean).join(' ').toLowerCase())
      refs[mode].index = Object.entries(db.index).map(([id, text]) => {
        const pre = baseText.get(id)
        const entry =
          pre && (text === pre || text.startsWith(pre + ' '))
            ? [id, 1, text.slice(pre.length)]
            : [id, 0, text]
        const value = JSON.stringify(entry)
        let i = indexPool.indexOf(value)
        if (i < 0) i = indexPool.push(value) - 1
        return i
      })
    }
  }
  for (const k of keys) pools[k] = pools[k].map((s) => JSON.parse(s))
  if (hasIndex) pools.index = indexPool.map((s) => JSON.parse(s))
  return { ...internPack(pools), refs }
}

const decodeCommon = `function dec(v, d) {
  if (typeof v === 'string') return v.charCodeAt(0) === 1 ? d[parseInt(v.slice(1), 36)] : v
  if (Array.isArray(v)) return v.map(x => dec(x, d))
  if (v && typeof v === 'object') {
    const o = {}
    for (const k in v) o[k] = dec(v[k], d)
    return o
  }
  return v
}
`

const unpackCoreHelpers = `function unUse(t) {
  if (t[0] === 'hideout') return { usage: 'hideout', id: t[1], name: t[2], level: t[3], count: t[4], fir: !!t[5] }
  if (t[0] === 'key') return { usage: 'key', id: t[1], name: t[2], fir: !!t[3] }
  const o = { usage: t[0], id: t[1], name: t[2], type: t[3] }
  if (t[4] >= 0) o.index = t[4]
  if (t[5] !== -1) o.count = t[5]
  o.fir = !!t[6]
  if (t[7]) o.choices = t[7]
  if (t[8]) o.optional = true
  return o
}
function unObj(t) {
  const o = { type: t[0], text: t[1] }
  if (t[2] !== -1) o.count = t[2]
  if (t[3]) o.fir = true
  if (t[4]) o.optional = true
  if (t[5]) o.items = t[5]
  if (t[6]) o.questItem = t[6]
  if (t[7]) o.dogTagLevel = t[7]
  if (t[8]) o.minDurability = t[8]
  return o
}
`

const unpackRecipeHelpers = `function itemRef(t) { return { id: t[0], name: t[1], count: t[2] } }
function unCrafts(rows) { return rows.map(c => ({ id: c[0], station: c[1], level: c[2], sec: c[3], out: itemRef(c[4]), in: c[5].map(itemRef) })) }
function unBarters(rows) { return rows.map(b => { const o = { id: b[0], trader: b[1], level: b[2], out: itemRef(b[4]), in: b[5].map(itemRef) }; if (b[3]) o.task = b[3]; return o }) }
`

// 1. Main package core pack (no crafts/barters)
const coreKeys = ['tasks', 'items', 'hideout', 'maps', 'ammo', 'traders', 'prestige']
const coreData = buildSection(coreKeys)
const coreSource =
  'const pack=' +
  JSON.stringify({ manifest, guides, season, ...coreData }) +
  '\n' +
  decodeCommon +
  unpackCoreHelpers +
  `let decoded
module.exports=function snapshot(mode) {
  if (!decoded) {
    decoded = dec(pack.pools, pack.dict)
    decoded.tasks = decoded.tasks.map(t => Object.assign({}, t, { objectives: t.objectives.map(unObj) }))
    decoded.items = decoded.items.map(i => Object.assign({}, i, { uses: i.uses.map(unUse) }))
  }
  const db={manifest:pack.manifest,guides:pack.guides,season:pack.season,crafts:[],barters:[]}
  const ref=pack.refs[mode]
  for(const k of ['tasks','hideout','maps','traders','prestige']) db[k]=ref[k].map(i=>decoded[k][i])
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

// 2. Subpackage 'sub/' recipes pack (crafts + barters)
const recipeData = buildSection(['crafts', 'barters'])
const recipeSource =
  'const pack=' +
  JSON.stringify(recipeData) +
  '\n' +
  decodeCommon +
  unpackRecipeHelpers +
  `let decoded
module.exports=function recipes(mode) {
  if (!decoded) {
    decoded = dec(pack.pools, pack.dict)
    decoded.crafts = unCrafts(decoded.crafts)
    decoded.barters = unBarters(decoded.barters)
  }
  const ref=pack.refs[mode]
  return { crafts: ref.crafts.map(i=>decoded.crafts[i]), barters: ref.barters.map(i=>decoded.barters[i]) }
}
`

// 3. Full unified snapshot for CloudBase syncData & EdgeOne
const fullKeys = ['tasks', 'items', 'hideout', 'maps', 'ammo', 'traders', 'prestige', 'crafts', 'barters']
const fullData = buildSection(fullKeys)
const fullSource =
  'const pack=' +
  JSON.stringify({ manifest, guides, season, ...fullData }) +
  '\n' +
  decodeCommon +
  unpackCoreHelpers +
  unpackRecipeHelpers +
  `let decoded
module.exports=function snapshot(mode) {
  if (!decoded) {
    decoded = dec(pack.pools, pack.dict)
    decoded.tasks = decoded.tasks.map(t => Object.assign({}, t, { objectives: t.objectives.map(unObj) }))
    decoded.items = decoded.items.map(i => Object.assign({}, i, { uses: i.uses.map(unUse) }))
    decoded.crafts = unCrafts(decoded.crafts)
    decoded.barters = unBarters(decoded.barters)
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

writeFileSync(local + 'snapshot.js', coreSource)
writeFileSync(subGen + 'recipes.js', recipeSource)
writeFileSync(cloud + 'syncData/snapshot.js', fullSource)

for (const name of ['query', 'progress']) {
  await build({
    entryPoints: ['packages/shared/' + name + '.js'],
    bundle: true,
    format: 'cjs',
    platform: 'neutral',
    target: 'es2018',
    outfile: local + name + '.js',
  })
}
await build({
  entryPoints: ['packages/shared/planner.js'],
  bundle: true,
  format: 'cjs',
  platform: 'neutral',
  target: 'es2018',
  outfile: subGen + 'planner.js',
})
for (const name of ['query', 'context', 'planner'])
  copyFileSync('packages/shared/' + name + '.js', cloud + 'guide/' + name + '.js')

console.log(
  'Packed Mini Program: core',
  Buffer.byteLength(coreSource),
  'bytes | sub/recipes',
  Buffer.byteLength(recipeSource),
  'bytes | cloud/full',
  Buffer.byteLength(fullSource),
  'bytes | version',
  manifest.version
)
