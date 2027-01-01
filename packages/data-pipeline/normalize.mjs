import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { supplement } from './season.mjs'

const sorted = (rows) => rows.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
const aliasFile = fileURLToPath(new URL('../../data/aliases_zh.json', import.meta.url))
const aliasTable = JSON.parse(readFileSync(aliasFile, 'utf8'))

const CORE_ITEM_TYPES = [
  'keys',
  'barter',
  'meds',
  'injectors',
  'provisions',
  'container',
  'armor',
  'armorPlate',
  'helmet',
  'headphones',
  'backpack',
  'rig',
  'grenade',
  'specialSlot',
  'gun',
]

const TYPE_TO_CAT = {
  keys: 'key',
  barter: 'barter',
  meds: 'meds',
  injectors: 'injector',
  provisions: 'food',
  container: 'container',
  armor: 'armor',
  armorPlate: 'plate',
  helmet: 'helmet',
  headphones: 'headset',
  backpack: 'backpack',
  rig: 'rig',
  grenade: 'grenade',
  specialSlot: 'special',
  gun: 'weapon',
}

const CALIBER_NAMES = {
  Caliber1143x23ACP: '.45 ACP',
  Caliber127x33: '.50 AE',
  Caliber127x55: '12.7x55',
  Caliber127x99: '.50 BMG',
  Caliber12g: '12/70',
  Caliber20g: '20/70',
  Caliber20x1mm: '20x1mm',
  Caliber23x75: '23x75mm',
  Caliber26x75: '26x75 信号弹',
  Caliber366TKM: '.366 TKM',
  Caliber40mmRU: '40mm 俄式榴弹',
  Caliber40x46: '40x46 榴弹',
  Caliber46x30: '4.6x30',
  Caliber545x39: '5.45x39',
  Caliber556x45NATO: '5.56x45 NATO',
  Caliber57x28: '5.7x28',
  Caliber58x42: '5.8x42',
  Caliber68x51: '6.8x51',
  Caliber762x25TT: '7.62x25 TT',
  Caliber762x35: '.300 Blackout',
  Caliber762x39: '7.62x39',
  Caliber762x51: '7.62x51',
  Caliber762x54R: '7.62x54R',
  Caliber784x49: '7.84x49',
  Caliber86x70: '.338 Lapua',
  Caliber93x64: '9.3x64',
  Caliber9x18PM: '9x18 PM',
  Caliber9x19PARA: '9x19',
  Caliber9x21: '9x21',
  Caliber9x33R: '.357 Magnum',
  Caliber9x39: '9x39',
}

function objective(o, zh) {
  const text = zh[o.description]?.trim()
  assert(text, 'Missing objective translation ' + o.description)
  // Generic sell objectives accept thousands of items and do not require stockpiling.
  const items = o.type === 'sellItem' ? [] : o.items || o.useAny || [o.item || o.markerItem].filter(Boolean)
  return {
    type: o.type,
    text,
    count: o.count,
    optional: o.optional || undefined,
    items: items.length ? items : undefined,
    fir: o.foundInRaid || undefined,
    questItem: o.questItem,
    dogTagLevel: o.dogTagLevel || undefined,
    minDurability: o.minDurability || undefined,
    maxDurability: o.maxDurability < 100 ? o.maxDurability : undefined,
  }
}

function bestTrader(item, raw, traderName) {
  let best = null
  for (const offer of item.sellToTrader || []) {
    if (!offer || typeof offer.priceRUB !== 'number' || offer.priceRUB <= 0) continue
    if (!best || offer.priceRUB > best.priceRUB) best = offer
  }
  if (!best || !raw.traders[best.trader]) return undefined
  return { name: traderName(best.trader), price: Math.round(best.priceRUB) }
}

function detectCategory(types = []) {
  for (const t of CORE_ITEM_TYPES) if (types.includes(t)) return TYPE_TO_CAT[t]
  return undefined
}

function buildItemBase(id, item, iz, raw, trader) {
  const types = Array.isArray(item.types) ? item.types : []
  const noFlea = types.includes('noFlea')
  const fleaRaw = noFlea ? null : item.avg24hPrice || item.lastLowPrice || null
  const flea = typeof fleaRaw === 'number' && fleaRaw > 0 ? Math.round(fleaRaw) : null
  const p = item.properties || {}
  const out = {
    id,
    name: iz[item.name],
    short: iz[item.shortName],
    slug: item.normalizedName,
    cat: detectCategory(types),
    slots: Math.max(1, (item.width || 1) * (item.height || 1)),
    flea,
    noFlea: noFlea || undefined,
    trader: bestTrader(item, raw, trader),
    fir: false,
    uses: [],
  }
  if (Number.isInteger(p.class) && p.class > 0) out.ac = p.class
  if (typeof p.durability === 'number' && p.durability > 0 && out.ac) out.dur = Math.round(p.durability)
  if (Number.isInteger(p.capacity) && p.capacity > 0) out.cap = p.capacity
  if (p.blocksHeadset === true) out.noEar = true
  return out
}

export function normalize(mode, raw, permanent) {
  const { tasks_zh: tz, items_zh: iz, hideout_zh: hz, traders_zh: rz, maps_zh: mz = {} } = raw
  const mapsById = raw.maps?.maps || {}
  const trader = (id) => (raw.traders[id] ? rz[raw.traders[id].name] || raw.traders[id].normalizedName : id)
  const itemName = (id) => {
    const it = raw.items.items[id]
    return (it && iz[it.name]?.trim()) || id
  }
  const mapInfo = (id) => {
    const m = mapsById[id]
    if (!m) return null
    const name = mz[m.name]?.trim() || m.normalizedName
    return { id, slug: m.normalizedName, name }
  }
  const mapSlugsByName = new Map()
  for (const m of Object.values(mapsById)) {
    const name = mz[m.name]?.trim() || m.normalizedName
    if (name && m.normalizedName) mapSlugsByName.set(name, m.normalizedName)
  }

  const taskKeyLinks = []
  const taskNameById = new Map()
  const tasks = Object.values(raw.tasks.tasks).map((t) => {
    const mapIds = new Set()
    if (t.map) mapIds.add(t.map)
    for (const o of t.objectives || []) {
      for (const mid of o.maps || []) mapIds.add(mid)
      for (const z of o.zones || []) if (z.map) mapIds.add(z.map)
    }
    const keyNames = new Set()
    const keyIds = new Set()
    for (const nk of t.neededKeys || []) {
      if (nk.map) mapIds.add(nk.map)
      for (const kid of nk.keys || []) {
        const ki = raw.items.items[kid]
        const name = ki && iz[ki.name]?.trim()
        if (name) {
          keyNames.add(name)
          keyIds.add(kid)
        }
      }
    }
    const taskName = tz[t.name]?.trim()
    taskNameById.set(t.id, taskName)
    for (const kid of keyIds) taskKeyLinks.push({ itemId: kid, taskId: t.id, taskName })
    const maps = [...new Set([...mapIds].map((id) => mapInfo(id)?.name).filter(Boolean))].sort()
    const keys = [...keyNames].sort()
    return {
      id: t.id,
      name: taskName,
      slug: t.normalizedName,
      trader: trader(t.trader),
      level: t.minPlayerLevel,
      kappa: !!t.kappaRequired,
      season: mode === 'pvps' && !permanent.has(t.id),
      maps: maps.length ? maps : undefined,
      keys: keys.length ? keys : undefined,
      requires: t.taskRequirements,
      traders: t.traderRequirements.map((r) => ({
        trader: trader(r.trader),
        type: r.requirementType,
        op: r.compareMethod,
        value: r.value,
      })),
      objectives: t.objectives.map((o) => objective(o, tz)),
    }
  })
  if (mode === 'pvps') supplement(tasks)
  sorted(tasks)

  const hideout = sorted(
    Object.values(raw.hideout).map((s) => ({
      id: s.id,
      name: hz[s.name],
      slug: s.normalizedName,
      levels: s.levels.map((l) => ({
        level: l.level,
        seconds: l.constructionTime,
        stations: l.stationLevelRequirements.map((r) => ({
          id: r.station,
          level: r.level,
          name: hz[raw.hideout[r.station].name],
        })),
        materials: l.itemRequirements.map((r) => ({
          id: r.item,
          name: iz[raw.items.items[r.item].name],
          count: r.count,
          fir: !!r.attributes?.foundInRaid,
        })),
      })),
    }))
  )
  const stationNameById = new Map(hideout.map((s) => [s.id, s.name]))

  const byId = new Map()
  function use(id, usage) {
    const item = raw.items.items[id]
    assert(item, 'Unknown item ' + id)
    if (!byId.has(id)) byId.set(id, buildItemBase(id, item, iz, raw, trader))
    const row = byId.get(id)
    row.fir ||= !!usage.fir
    row.uses.push(usage)
  }
  for (const t of tasks)
    for (const [index, o] of t.objectives.entries()) {
      for (const id of new Set(o.items))
        use(id, {
          usage: t.slug === 'collector' ? 'collector' : 'task',
          id: t.id,
          name: t.name,
          index,
          type: o.type,
          count: o.count,
          fir: !!o.fir,
          optional: o.optional,
          choices: o.items.length > 1 ? o.items.length : undefined,
        })
    }
  for (const s of hideout)
    for (const l of s.levels)
      for (const m of l.materials) {
        use(m.id, { usage: 'hideout', id: s.id, name: s.name, level: l.level, count: m.count, fir: m.fir })
      }
  for (const link of taskKeyLinks) {
    use(link.itemId, { usage: 'key', id: link.taskId, name: link.taskName, fir: false })
  }
  // Include all core combat & lootable categories (keys, barter/valuables, meds, injectors, food,
  // containers, armor, plates, helmets, headsets, backpacks, rigs, grenades, special items, weapons).
  for (const [id, item] of Object.entries(raw.items.items)) {
    if (byId.has(id)) continue
    const types = item.types || []
    if (types.includes('preset') || types.includes('unLootable') || types.includes('questItem')) continue
    if (!iz[item.name]) continue
    if (!CORE_ITEM_TYPES.some((t) => types.includes(t))) continue
    const row = buildItemBase(id, item, iz, raw, trader)
    row.loot = true
    byId.set(id, row)
  }

  const items = sorted([...byId.values()])

  // Normalize compact map metadata (boss spawn rates, extracts, transits).
  const maps = sorted(
    Object.values(mapsById).map((m) => {
      const bossMax = new Map()
      for (const b of m.bosses || []) {
        if (!b.mob || /^(pmcUSEC|pmcBEAR|scavs|sniper|gifter)$/i.test(b.mob)) continue
        const prev = bossMax.get(b.mob) ?? -1
        if (b.spawnChance > prev) bossMax.set(b.mob, b.spawnChance)
      }
      const bosses = [...bossMax.entries()]
        .map(([mob, chance]) => ({
          id: mob,
          name: (mz[mob] || mob).trim(),
          chance: Math.round(chance * 100),
        }))
        .sort((a, b) => b.chance - a.chance || a.id.localeCompare(b.id))

      const extSeen = new Set()
      const extracts = []
      for (const e of m.extracts || []) {
        const name = (mz[e.name] || e.name || '').trim()
        if (!name) continue
        const key = name + '|' + (e.faction || '')
        if (extSeen.has(key)) continue
        extSeen.add(key)
        extracts.push({ name, faction: e.faction || 'shared' })
      }
      extracts.sort((a, b) => a.faction.localeCompare(b.faction) || a.name.localeCompare(b.name, 'zh-CN'))

      const transits = [
        ...new Set((m.transits || []).map((tr) => mapInfo(tr.map)?.name).filter(Boolean)),
      ].sort((a, b) => a.localeCompare(b, 'zh-CN'))

      return {
        id: m.id,
        name: (mz[m.name] || m.normalizedName).trim(),
        slug: m.normalizedName,
        duration: m.raidDuration || null,
        players: m.players || null,
        minLevel: m.minPlayerLevel || undefined,
        maxLevel: m.maxPlayerLevel || undefined,
        bosses,
        extracts,
        transits,
      }
    })
  )

  // Normalize all ammo combat stats (penetration, damage, armor damage, speed, mode-specific flea price).
  const ammo = Object.entries(raw.items.items)
    .filter(([, item]) => (item.types || []).includes('ammo') && item.properties?.damage !== undefined)
    .map(([id, item]) => {
      const p = item.properties
      const noFlea = (item.types || []).includes('noFlea')
      const fleaRaw = noFlea ? null : item.avg24hPrice || item.lastLowPrice || null
      const flea = typeof fleaRaw === 'number' && fleaRaw > 0 ? Math.round(fleaRaw) : null
      return {
        id,
        name: (iz[item.name] || item.normalizedName).trim(),
        short: (iz[item.shortName] || '').trim(),
        slug: item.normalizedName,
        caliber: CALIBER_NAMES[p.caliber] || String(p.caliber || '').replace(/^Caliber/, ''),
        dmg: Math.round(p.damage || 0),
        pellets: p.projectileCount > 1 ? p.projectileCount : undefined,
        pen: Math.round(p.penetrationPower || 0),
        armorDmg: Math.round(p.armorDamage || 0),
        speed: Math.round(p.initialSpeed || 0),
        tracer: p.tracer || undefined,
        flea,
        noFlea: noFlea || undefined,
      }
    })
    .sort(
      (a, b) =>
        a.caliber.localeCompare(b.caliber) || b.pen - a.pen || b.dmg - a.dmg || a.id.localeCompare(b.id)
    )

  // Normalize traders loyalty level requirements.
  const traders = sorted(
    Object.values(raw.traders).map((t) => ({
      id: t.id,
      name: (rz[t.name] || t.normalizedName).trim(),
      slug: t.normalizedName,
      currency: t.currency || 'RUB',
      levels: (t.levels || []).map((l) => ({
        level: l.level,
        playerLevel: l.requiredPlayerLevel || 0,
        rep: l.requiredReputation || 0,
        commerce: l.requiredCommerce || 0,
      })),
    }))
  )

  // Normalize Prestige levels (1-6) conditions from tasks payload.
  const prestigeRaw = Array.isArray(raw.tasks.prestige)
    ? raw.tasks.prestige
    : Object.values(raw.tasks.prestige || {})
  const prestige = prestigeRaw
    .map((p) => ({
      level: p.prestigeLevel,
      name: (tz[p.name] || 'Prestige ' + p.prestigeLevel).trim(),
      conditions: (p.conditions || [])
        .map((c) => (tz[c.description] || c.description || '').trim())
        .filter(Boolean),
    }))
    .sort((a, b) => a.level - b.level)

  // Normalize Hideout Crafts (all outputs are Found in Raid).
  const craftsRaw = Array.isArray(raw.crafts) ? raw.crafts : Object.values(raw.crafts || {})
  const crafts = sorted(
    craftsRaw
      .filter((c) => c?.productItem?.item && stationNameById.has(c.station))
      .map((c) => ({
        id: c.id,
        station: stationNameById.get(c.station),
        level: c.level,
        sec: Math.round(c.duration || 0),
        out: { id: c.productItem.item, name: itemName(c.productItem.item), count: c.productItem.count || 1 },
        in: (c.requiredItems || []).map((r) => ({ id: r.item, name: itemName(r.item), count: r.count || 1 })),
      }))
  )

  // Normalize Trader Barters.
  const bartersRaw = Array.isArray(raw.barters) ? raw.barters : Object.values(raw.barters || {})
  const barters = sorted(
    bartersRaw
      .filter((b) => b?.offeredItem?.item && raw.traders[b.trader])
      .map((b) => ({
        id: b.id,
        trader: trader(b.trader),
        level: b.minTraderLevel || 1,
        task: b.taskUnlock ? taskNameById.get(b.taskUnlock) || undefined : undefined,
        out: { id: b.offeredItem.item, name: itemName(b.offeredItem.item), count: b.offeredItem.count || 1 },
        in: (b.requiredItems || []).map((r) => ({ id: r.item, name: itemName(r.item), count: r.count || 1 })),
      }))
  )

  const index = {}
  for (const row of tasks) {
    const mapAliases = (row.maps || []).flatMap((name) => {
      const slug = mapSlugsByName.get(name)
      return [name, slug, slug ? aliasTable.maps[slug] : null]
    })
    index[row.id] = [
      row.name,
      row.slug,
      aliasTable.tasks[row.slug],
      row.trader,
      aliasTable.traders[row.trader?.toLowerCase()],
      ...mapAliases,
      ...(row.keys || []),
      row.source === 'supplement' ? 'UNTAR 蓝盔 赛季2' : null,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase()
  }
  for (const row of hideout) {
    index[row.id] = [row.name, row.slug, aliasTable.hideout[row.slug]].filter(Boolean).join(' ').toLowerCase()
  }
  for (const row of items) {
    index[row.id] = [row.name, row.short, row.slug, aliasTable.items[row.slug]]
      .filter(Boolean)
      .join(' ')
      .toLowerCase()
  }
  return { tasks, items, hideout, maps, ammo, traders, prestige, crafts, barters, index }
}

export function normalizeSeason(raw, zh = {}, en = {}) {
  assert(raw?.id && raw?.perks?.common && raw?.perks?.personal, 'Missing season perks data')
  const global = raw.perks.common.map((p) => ({
    id: p.id,
    name: (zh[p.name] || en[p.name] || p.id).trim(),
    en: (en[p.name] || '').trim(),
    description: (zh[p.description] || en[p.description] || '').trim(),
  }))
  const personalIds = new Set(raw.perks.personal.map((p) => p.id))
  const exclusiveMap = new Map(raw.perks.personal.map((p) => [p.id, new Set()]))
  // Symmetrize exclusive edges so conflict checks are strictly bidirectional.
  for (const p of raw.perks.personal) {
    for (const ex of p.exclusiveToPerks || []) {
      if (!personalIds.has(ex) || ex === p.id) continue
      exclusiveMap.get(p.id).add(ex)
      exclusiveMap.get(ex).add(p.id)
    }
  }
  const personal = raw.perks.personal
    .map((p) => {
      assert(Number.isInteger(p.points) && p.points !== 0, 'Invalid perk points ' + p.id)
      return {
        id: p.id,
        name: (zh[p.name] || en[p.name] || p.id).trim(),
        en: (en[p.name] || '').trim(),
        description: (zh[p.description] || en[p.description] || '').trim(),
        type: p.points < 0 ? 'positive' : 'negative',
        points: p.points,
        exclusive: [...exclusiveMap.get(p.id)].sort(),
      }
    })
    .sort((a, b) => {
      if (a.type !== b.type) return a.type === 'positive' ? -1 : 1
      if (a.type === 'positive' && a.points !== b.points) return a.points - b.points
      if (a.type === 'negative' && a.points !== b.points) return b.points - a.points
      return a.id < b.id ? -1 : a.id > b.id ? 1 : 0
    })
  return {
    id: raw.id,
    name: (zh[raw.name] || en[raw.name] || 'Season').trim(),
    en: (en[raw.name] || '').trim(),
    start: raw.start ? new Date(raw.start).toISOString() : null,
    end: raw.end ? new Date(raw.end).toISOString() : null,
    global,
    personal,
  }
}
