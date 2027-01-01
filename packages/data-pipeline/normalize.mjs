import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { supplement } from './season.mjs'

const sorted = (rows) => rows.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
const aliasFile = fileURLToPath(new URL('../../data/aliases_zh.json', import.meta.url))
const aliasTable = JSON.parse(readFileSync(aliasFile, 'utf8'))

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

export function normalize(mode, raw, permanent) {
  const { tasks_zh: tz, items_zh: iz, hideout_zh: hz, traders_zh: rz, maps_zh: mz = {} } = raw
  const mapsById = raw.maps?.maps || {}
  const trader = (id) => rz[raw.traders[id].name] || raw.traders[id].normalizedName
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

  const tasks = Object.values(raw.tasks.tasks).map((t) => {
    const mapIds = new Set()
    if (t.map) mapIds.add(t.map)
    for (const o of t.objectives || []) {
      for (const mid of o.maps || []) mapIds.add(mid)
      for (const z of o.zones || []) if (z.map) mapIds.add(z.map)
    }
    const keyNames = new Set()
    for (const nk of t.neededKeys || []) {
      if (nk.map) mapIds.add(nk.map)
      for (const kid of nk.keys || []) {
        const ki = raw.items.items[kid]
        const name = ki && iz[ki.name]?.trim()
        if (name) keyNames.add(name)
      }
    }
    const maps = [...new Set([...mapIds].map((id) => mapInfo(id)?.name).filter(Boolean))].sort()
    const keys = [...keyNames].sort()
    return {
      id: t.id,
      name: tz[t.name]?.trim(),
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
  const byId = new Map()
  function use(id, usage) {
    const item = raw.items.items[id]
    assert(item, 'Unknown item ' + id)
    if (!byId.has(id)) {
      const noFlea = Array.isArray(item.types) && item.types.includes('noFlea')
      const fleaRaw = noFlea ? null : item.avg24hPrice || item.lastLowPrice || null
      const flea = typeof fleaRaw === 'number' && fleaRaw > 0 ? Math.round(fleaRaw) : null
      byId.set(id, {
        id,
        name: iz[item.name],
        short: iz[item.shortName],
        slug: item.normalizedName,
        slots: Math.max(1, (item.width || 1) * (item.height || 1)),
        flea,
        noFlea: noFlea || undefined,
        trader: bestTrader(item, raw, trader),
        fir: false,
        uses: [],
      })
    }
    const row = byId.get(id)
    row.fir ||= usage.fir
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
  const items = sorted([...byId.values()])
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
  return { tasks, items, hideout, index }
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
