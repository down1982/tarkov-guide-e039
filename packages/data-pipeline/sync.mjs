import { readFile, writeFile, mkdir, rename } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { setTimeout as wait } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { normalize, normalizeSeason } from './normalize.mjs'
import { validate, readGuides, buildLinks } from './validate.mjs'

process.chdir(fileURLToPath(new URL('../../', import.meta.url)))
const sources = { pve: 'pve', pvp: 'regular', pvps: 'pvp-season' }
const base = 'https://json.tarkov.dev/'
const modes = Object.keys(sources)
const offline = process.argv.includes('--offline')
await mkdir('.cache', { recursive: true })
await mkdir('data/generated', { recursive: true })

async function load(mode, key) {
  const endpoint = sources[mode]
  const path = '.cache/' + endpoint + '-' + key
  if (offline) return JSON.parse(await readFile(path, 'utf8')).data
  for (let attempt = 0; ; attempt++) {
    try {
      const response = await fetch(base + endpoint + '/' + key, { signal: AbortSignal.timeout(60000) })
      if (!response.ok) throw Error(key + ' HTTP ' + response.status)
      const body = await response.text()
      const { data } = JSON.parse(body)
      if (!data) throw Error('Empty data ' + path)
      await writeFile(path, body)
      return data
    } catch (err) {
      if (attempt >= 3) throw err
      await wait(1000 * 2 ** attempt)
    }
  }
}
const guides = await readGuides()
const files = {
  tasks: {},
  hideout: {},
  items: {},
  maps: {},
  ammo: {},
  traders: {},
  prestige: {},
  crafts: {},
  barters: {},
  'search-index': {},
  guides,
}
const stats = {}
const permanent = new Set()
let seasonModifiers = null
for (const mode of modes) {
  const raw = {}
  for (const kind of ['tasks', 'traders', 'items', 'hideout', 'maps']) {
    const keys = [kind, kind + '_zh']
    await Promise.all(
      keys.map(async (k) => {
        raw[k] = await load(mode, k)
      })
    )
  }
  await Promise.all([
    load(mode, 'crafts').then((d) => {
      raw.crafts = d
    }),
    load(mode, 'barters').then((d) => {
      raw.barters = d
    }),
  ])
  if (mode === 'pvps') {
    const [seasonRaw, seasonZh, seasonEn] = await Promise.all([
      load('pvps', 'season'),
      load('pvps', 'season_zh'),
      load('pvps', 'season_en'),
    ])
    seasonModifiers = normalizeSeason(seasonRaw, seasonZh, seasonEn)
  }
  if (mode !== 'pvps') for (const id of Object.keys(raw.tasks.tasks)) permanent.add(id)
  const { tasks, items, hideout, maps, ammo, traders, prestige, crafts, barters, index } = normalize(
    mode,
    raw,
    permanent
  )
  files.tasks[mode] = tasks
  files.items[mode] = items
  files.hideout[mode] = hideout
  files.maps[mode] = maps
  files.ammo[mode] = ammo
  files.traders[mode] = traders
  files.prestige[mode] = prestige
  files.crafts[mode] = crafts
  files.barters[mode] = barters
  files['search-index'][mode] = index
  stats[mode] = {
    tasks: tasks.length,
    upstream: Object.keys(raw.tasks.tasks).length,
    kappa: tasks.filter((t) => t.kappa).length,
    season: tasks.filter((t) => t.season).length,
    items: items.length,
    hideout: hideout.length,
    maps: maps.length,
    ammo: ammo.length,
    traders: traders.length,
    prestige: prestige.length,
    crafts: crafts.length,
    barters: barters.length,
  }
  console.log(mode, stats[mode])
}
files['season-modifiers'] = seasonModifiers
const conflictPairs = new Set()
for (const p of seasonModifiers.personal) {
  for (const ex of p.exclusive) conflictPairs.add([p.id, ex].sort().join('|'))
}
const digest = (data) => createHash('sha256').update(JSON.stringify(data)).digest('hex').slice(0, 16)
const manifest = {
  project: 'tarkov-guide-e039',
  uuid: 'e039b329-6dad-4a2f-bf70-2613209245f2',
  schema: 1,
  gameVersion: '1.4',
  source: base,
  sources,
  modes: stats,
  season: {
    id: seasonModifiers.id,
    name: seasonModifiers.name,
    global: seasonModifiers.global.length,
    personal: seasonModifiers.personal.length,
    positive: seasonModifiers.personal.filter((p) => p.type === 'positive').length,
    negative: seasonModifiers.personal.filter((p) => p.type === 'negative').length,
    conflictPairs: conflictPairs.size,
  },
  guides: guides.map(({ sections, ...g }) => ({ ...g, versionHash: digest({ sections, ...g }) })),
}
const version = digest({ files, manifest })
const dir = 'data/generated/'
const previous = await readFile(dir + 'manifest.json', 'utf8').then(JSON.parse, (e) => {
  if (e.code !== 'ENOENT') throw e
})
manifest.version = version
manifest.syncedAt = previous?.version === version ? previous.syncedAt : new Date().toISOString()
validate({ ...files, manifest })
const outputs = Object.entries(files).map(([name, value]) => [
  dir + name + '.json',
  JSON.stringify(value) + '\n',
])
outputs.push(
  ['data/llms.txt', buildLinks(manifest)],
  [dir + 'manifest.json', JSON.stringify(manifest, null, 2) + '\n']
)
for (const [path, body] of outputs) {
  if ((await readFile(path, 'utf8').catch(() => null)) === body) continue
  await writeFile(path + '.tmp', body)
  await rename(path + '.tmp', path)
}
console.log(version, manifest.syncedAt)
