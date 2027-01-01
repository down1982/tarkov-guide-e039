// Pure CommonJS so one implementation can run in WeChat, browsers and Workers.
const modes = ['pve', 'pvp', 'pvps']
function normalize(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[\s_·×\-—]/g, (c) => (c === '×' ? 'x' : ''))
}
function page(rows, args) {
  const offset = args.offset || 0
  const limit = args.limit || 20
  return { total: rows.length, offset, results: rows.slice(offset, offset + limit) }
}
function search(db, kind, args) {
  const terms = (args.query || '').trim().split(/\s+/).map(normalize).filter(Boolean)
  const matches = []
  for (const row of db[kind]) {
    if (kind === 'tasks') {
      if ((args.kappa_only && !row.kappa) || (args.season_only && !row.season)) continue
      if (args.trader && normalize(row.trader) !== normalize(args.trader)) continue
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
  const { id, name, level, trader, kappa, season, source } = t
  return { id, name, level, trader, kappa, season, source }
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
function query(db, name, args = {}) {
  switch (name) {
    case 'get_meta_manifest':
      return db.manifest
    case 'search_tasks':
      return page(search(db, 'tasks', args).map(summary), args)
    case 'get_task_detail':
      return detail(db, args.task_id_or_name)
    case 'search_items':
      return page(search(db, 'items', args), args)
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
    default:
      throw Error('Unknown tool')
  }
}
module.exports = { modes, normalize, query, search, detail }
