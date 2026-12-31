import assert from 'node:assert/strict'
import { supplement } from './season.mjs'

const sorted = (rows) => rows.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
const aliases = {
  prapor: '俄商 大叔',
  therapist: '医生 大妈',
  peacekeeper: '美商',
  skier: '滑雪者',
  mechanic: '机械师',
  ragman: '服装商',
  jaeger: '森林商 耶格',
  fence: '黑商 围栏',
  collector: '卡帕 3x4 Kappa 收藏品',
  medstation: '医疗站 医疗台',
  lavatory: '厕所 卫生间',
  'graphics-card': '显卡 GPU',
  'ledx-skin-transilluminator': '大灯 LEDX',
  'salewa-first-aid-kit': '大包 萨勒瓦 萨莱瓦',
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

export function normalize(mode, raw, permanent) {
  const { tasks_zh: tz, items_zh: iz, hideout_zh: hz, traders_zh: rz } = raw
  const trader = (id) => rz[raw.traders[id].name] || raw.traders[id].normalizedName
  const tasks = Object.values(raw.tasks.tasks).map((t) => ({
    id: t.id,
    name: tz[t.name]?.trim(),
    slug: t.normalizedName,
    trader: trader(t.trader),
    level: t.minPlayerLevel,
    kappa: !!t.kappaRequired,
    season: mode === 'pvps' && !permanent.has(t.id),
    requires: t.taskRequirements,
    traders: t.traderRequirements.map((r) => ({
      trader: trader(r.trader),
      type: r.requirementType,
      op: r.compareMethod,
      value: r.value,
    })),
    objectives: t.objectives.map((o) => objective(o, tz)),
  }))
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
    if (!byId.has(id))
      byId.set(id, {
        id,
        name: iz[item.name],
        short: iz[item.shortName],
        slug: item.normalizedName,
        fir: false,
        uses: [],
      })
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
  for (const row of [...tasks, ...hideout, ...items]) {
    index[row.id] = [
      row.name,
      row.short,
      row.slug,
      aliases[row.slug],
      row.trader,
      aliases[row.trader?.toLowerCase()],
      row.source === 'supplement' ? 'UNTAR 蓝盔' : null,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase()
  }
  return { tasks, items, hideout, index }
}
