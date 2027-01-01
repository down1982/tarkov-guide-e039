// Pure CommonJS so one implementation can run in WeChat, browsers and Workers.
const modes = ['pve', 'pvp', 'pvps']
const mapAliases = {
  customs: '海关',
  woods: '森林',
  shoreline: '海岸线',
  interchange: '立交桥',
  reserve: '储备站',
  thelab: '实验室',
  lab: '实验室',
  labs: '实验室',
  lighthouse: '灯塔',
  streetsoftarkov: '塔科夫街区',
  streets: '塔科夫街区',
  街区: '塔科夫街区',
  groundzero: '中心区',
  gz: '中心区',
  新手村: '中心区',
  factory: '工厂',
  nightfactory: '夜间工厂',
  thelabyrinth: '迷宫',
  labyrinth: '迷宫',
  icebreaker: '破冰船',
  endoftheline: '末路',
  eol: '末路',
  暗堡: '末路',
  地下暗堡: '末路',
  terminal: '码头',
  商场: '立交桥',
  军基: '储备站',
  军事基地: '储备站',
  疗养院: '海岸线',
  水厂: '灯塔',
}

function normalize(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[\s_·×\-—]/g, (c) => (c === '×' ? 'x' : ''))
}

function resolveMapFilter(input) {
  const key = normalize(input)
  if (!key) return ''
  return normalize(mapAliases[key] || input)
}

function matchesMap(maps, filter) {
  if (!filter) return true
  if (!Array.isArray(maps) || !maps.length) return false
  return maps.some((m) => {
    const nm = normalize(m)
    return nm === filter || nm.includes(filter) || filter.includes(nm)
  })
}

function page(rows, args) {
  const offset = args.offset || 0
  const limit = args.limit || 20
  return { total: rows.length, offset, results: rows.slice(offset, offset + limit) }
}

function keepAdvice(item) {
  const slots = Math.max(1, item.slots || 1)
  const uses = item.uses || []
  const hasCollector = uses.some((u) => u.usage === 'collector')
  const hasTaskFir = uses.some((u) => u.usage === 'task' && u.fir)
  const hasHideoutFir = uses.some((u) => u.usage === 'hideout' && u.fir)
  const hasTask = uses.some((u) => u.usage === 'task')
  const hasHideout = uses.some((u) => u.usage === 'hideout')

  let verdict = '按需留'
  let priority = 'medium'
  if (hasCollector) {
    verdict = '必留 · 收藏家 FIR'
    priority = 'critical'
  } else if (hasTaskFir) {
    verdict = '建议留 · 任务 FIR'
    priority = 'high'
  } else if (hasHideoutFir) {
    verdict = '建议留 · 藏身处 FIR'
    priority = 'high'
  } else if (hasTask && hasHideout) {
    verdict = '按需留 · 任务/藏身处'
  } else if (hasTask) {
    verdict = '按需留 · 任务'
  } else if (hasHideout) {
    verdict = '按需留 · 藏身处'
  }

  const flea = typeof item.flea === 'number' && item.flea > 0 ? item.flea : null
  const fleaPerSlot = flea ? Math.round(flea / slots) : null
  const traderPrice = item.trader?.price > 0 ? item.trader.price : null
  const traderPerSlot = traderPrice ? Math.round(traderPrice / slots) : null

  let sellChannel = 'unknown'
  let sellNote = '暂无本模式参考价'
  if (flea && (!traderPrice || flea > traderPrice)) {
    sellChannel = 'flea'
    sellNote =
      '余量优先跳蚤（约 ' +
      flea.toLocaleString('en-US') +
      ' ₽，' +
      fleaPerSlot.toLocaleString('en-US') +
      ' ₽/格）'
  } else if (traderPrice) {
    sellChannel = 'trader'
    const prefix = item.noFlea ? '禁跳蚤，' : flea === null ? '本模式暂无跳蚤价，' : ''
    sellNote =
      prefix +
      '余量卖给 ' +
      item.trader.name +
      '（' +
      traderPrice.toLocaleString('en-US') +
      ' ₽，' +
      traderPerSlot.toLocaleString('en-US') +
      ' ₽/格）'
  }

  return {
    verdict,
    priority,
    slots,
    flea,
    fleaPerSlot,
    noFlea: !!item.noFlea,
    trader: item.trader || null,
    traderPerSlot,
    sellChannel,
    sellNote,
  }
}

function search(db, kind, args = {}) {
  const terms = (args.query || '').trim().split(/\s+/).map(normalize).filter(Boolean)
  const mapFilter = kind === 'tasks' ? resolveMapFilter(args.map) : ''
  const matches = []
  for (const row of db[kind]) {
    if (kind === 'tasks') {
      if ((args.kappa_only && !row.kappa) || (args.season_only && !row.season)) continue
      if (args.trader && normalize(row.trader) !== normalize(args.trader)) continue
      if (mapFilter && !matchesMap(row.maps, mapFilter)) continue
      if (typeof args.max_level === 'number' && row.level !== null && row.level > args.max_level) continue
    }
    if (
      kind === 'items' &&
      !row.uses.some(
        (u) =>
          (!args.fir_only || u.fir) &&
          (!args.usage || args.usage === u.usage || (args.usage === 'task' && u.usage === 'collector'))
      )
    )
      continue
    const title = normalize(row.name || row.title)
    const haystack = normalize(
      kind === 'guides'
        ? [row.title, ...row.tags, ...row.sections.map((s) => s.heading + s.text)].join(' ')
        : db.index[row.id] + ' ' + row.id
    )
    if (kind === 'guides' && args.tag && !row.tags.some((t) => normalize(t) === normalize(args.tag))) continue
    const body = kind === 'tasks' ? row.objectives.map((o) => normalize(o.text)).join(' ') : ''
    if (!terms.every((t) => haystack.includes(t) || body.includes(t))) continue
    const score = terms.reduce(
      (n, t) =>
        n +
        (title === t || normalize(row.slug) === t || row.id === t
          ? 100
          : title.startsWith(t)
            ? 30
            : title.includes(t)
              ? 20
              : haystack.includes(t)
                ? 10
                : 1),
      0
    )
    matches.push({ row, score })
  }
  return matches.sort((a, b) => b.score - a.score).map((m) => m.row)
}

function summary(t) {
  const out = {
    id: t.id,
    name: t.name,
    level: t.level,
    trader: t.trader,
    kappa: t.kappa,
    season: t.season,
    source: t.source,
  }
  if (t.maps?.length) out.maps = t.maps
  if (t.keys?.length) out.keys = t.keys
  return out
}

function detail(db, key) {
  const exact = db.tasks.filter((t) => [t.id, t.slug, t.name].some((s) => normalize(s) === normalize(key)))
  const options = exact.length ? exact : search(db, 'tasks', { query: key })
  if (options.length !== 1)
    return {
      error: options.length ? '同名或多条匹配，请用 ID 查询' : '未找到任务',
      candidates: options.slice(0, 10).map(summary),
    }
  const task = options[0]
  const byId = new Map(db.tasks.map((t) => [t.id, t]))
  const seen = new Set([task.id])
  const chain = []
  function visit(t) {
    for (const edge of t.requires) {
      const parent = byId.get(edge.task)
      if (!parent || seen.has(parent.id)) continue
      seen.add(parent.id)
      visit(parent)
      chain.push({ ...summary(parent), requires: parent.requires })
    }
  }
  visit(task)
  const unlocks = db.tasks
    .filter((t) => t.requires.some((r) => r.task === task.id))
    .map((t) => ({
      ...summary(t),
      status: t.requires.find((r) => r.task === task.id).status,
    }))
  const ids = new Set(task.objectives.flatMap((o) => o.items || []))
  const items = db.items.filter((i) => ids.has(i.id)).map((i) => ({ id: i.id, name: i.name }))
  return { ...task, chain, unlocks, items }
}

function planRoute(db, args = {}) {
  const byId = new Map(db.tasks.map((t) => [t.id, t]))
  const itemById = new Map(db.items.map((i) => [i.id, i.name]))
  const mapFilter = resolveMapFilter(args.map)
  const limit = Math.min(30, Math.max(1, args.limit || 15))
  const unresolved = []
  let selected = []

  if (Array.isArray(args.task_ids_or_names) && args.task_ids_or_names.length) {
    const picked = new Map()
    for (const rawKey of args.task_ids_or_names.slice(0, 12)) {
      const exact = db.tasks.filter((t) =>
        [t.id, t.slug, t.name].some((s) => normalize(s) === normalize(rawKey))
      )
      const hit = exact[0] || search(db, 'tasks', { query: rawKey })[0]
      if (!hit) {
        unresolved.push(rawKey)
        continue
      }
      if (mapFilter && !matchesMap(hit.maps, mapFilter)) continue
      picked.set(hit.id, hit)
    }
    selected = [...picked.values()]
  } else {
    selected = search(db, 'tasks', {
      map: args.map,
      trader: args.trader,
      kappa_only: args.kappa_only,
      season_only: args.season_only,
      max_level: args.max_level,
    })
  }

  const totalMatched = selected.length
  const capped = selected.slice(0, limit)
  const groups = new Map()

  function addToGroup(mapName, task) {
    if (!groups.has(mapName)) groups.set(mapName, [])
    groups.get(mapName).push(task)
  }

  for (const task of capped) {
    const targets = task.maps?.length
      ? mapFilter
        ? task.maps.filter((m) => matchesMap([m], mapFilter))
        : task.maps
      : ['全图 / 未指定地图']
    for (const mapName of targets.length ? targets : ['全图 / 未指定地图']) {
      addToGroup(mapName, task)
    }
  }

  const routes = [...groups.entries()]
    .map(([mapName, list]) => {
      const keySet = new Set()
      const bringSet = new Set()
      let kappaCount = 0
      let seasonCount = 0
      const taskSummaries = list.map((t) => {
        if (t.kappa) kappaCount++
        if (t.season) seasonCount++
        for (const k of t.keys || []) keySet.add(k)
        for (const o of t.objectives || []) {
          if (['plantItem', 'mark', 'useItem'].includes(o.type)) {
            for (const id of o.items || []) {
              const name = itemById.get(id)
              if (name) bringSet.add(name)
            }
          }
        }
        return {
          id: t.id,
          name: t.name,
          trader: t.trader,
          level: t.level,
          kappa: t.kappa,
          season: t.season,
          keys: t.keys || [],
          prereqs: (t.requires || []).map((r) => byId.get(r.task)?.name).filter(Boolean),
          objectives: (t.objectives || []).slice(0, 6).map((o) => o.text),
        }
      })
      return {
        map: mapName,
        taskCount: list.length,
        kappaCount,
        seasonCount,
        requiredKeys: [...keySet].sort(),
        bringItems: [...bringSet].sort(),
        tasks: taskSummaries,
      }
    })
    .sort((a, b) => {
      if (a.map === '全图 / 未指定地图') return 1
      if (b.map === '全图 / 未指定地图') return -1
      return b.taskCount - a.taskCount || a.map.localeCompare(b.map, 'zh-CN')
    })

  return {
    totalMatched,
    included: capped.length,
    unresolved,
    routes,
  }
}

function query(db, name, args = {}) {
  switch (name) {
    case 'get_meta_manifest':
      return db.manifest
    case 'search_tasks':
      return page(search(db, 'tasks', args).map(summary), args)
    case 'get_task_detail':
      return detail(db, args.task_id_or_name)
    case 'search_items': {
      const res = page(search(db, 'items', args), args)
      return { ...res, results: res.results.map((item) => ({ ...item, advice: keepAdvice(item) })) }
    }
    case 'get_hideout_requirements': {
      const rows = search(db, 'hideout', { query: args.station })
      return page(
        rows
          .map((s) => ({ ...s, levels: s.levels.filter((l) => !args.level || l.level === args.level) }))
          .filter((s) => s.levels.length),
        args
      )
    }
    case 'search_guides':
      return page(search(db, 'guides', args), args)
    case 'plan_map_route':
      return planRoute(db, args)
    default:
      throw Error('Unknown tool')
  }
}

module.exports = { modes, normalize, query, search, detail, keepAdvice, planRoute }
