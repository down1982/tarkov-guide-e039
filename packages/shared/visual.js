// Pure CommonJS visual guide renderer for MCP (render_visual_guide + prompts) and Web previews.
const { search, detail, keepAdvice, planRoute, evaluateModifiers, searchAmmo } = require('./query')

const STATUS_ZH = { complete: '完成', active: '进行中', failed: '失败' }
const USE_TYPE_ZH = {
  findItem: '寻找',
  giveItem: '上交',
  plantItem: '放置',
  mark: '标记',
  buildWeapon: '改装',
  useItem: '使用',
  key: '任务必带钥匙',
}

function safeMermaidLabel(text, maxLen = 26) {
  const clean = String(text || '')
    .replace(/["`<>[\]{}|\\]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return clean.length > maxLen ? clean.slice(0, maxLen - 1) + '…' : clean
}

function meterBar(value, max, width = 10) {
  const filled = Math.max(0, Math.min(width, Math.round((Math.max(0, value) / Math.max(1, max)) * width)))
  return '█'.repeat(filled) + '░'.repeat(width - filled)
}

function fmtRub(value) {
  if (!value) return '—'
  return value.toLocaleString('en-US') + ' ₽'
}

function renderRaidBrief(db, args) {
  const mode = (args.mode || 'pve').toUpperCase()
  const targetMap = args.map || args.query || '海关'
  const plan = planRoute(db, {
    map: args.task_ids_or_names?.length ? args.map : targetMap,
    task_ids_or_names: args.task_ids_or_names,
    trader: args.trader,
    max_level: args.max_level,
    kappa_only: args.kappa_only,
    season_only: args.season_only,
    limit: Math.min(12, Math.max(1, args.limit || 10)),
  })
  const route = plan.routes[0]
  if (!route) {
    return { error: `未找到地图「${targetMap}」在 ${mode} 模式的匹配任务，请更换地图名或放宽筛选。` }
  }
  const b = route.mapBrief
  const bosses = b?.bosses || []
  const extracts = b?.pmcExtracts || []
  const transits = b?.transits || []

  const mermaidLines = ['flowchart LR']
  const prepText =
    route.requiredKeys.length || route.bringItems.length
      ? `战前准备<br/>钥匙 ${route.requiredKeys.length} 把 · 道具 ${route.bringItems.length} 件`
      : '战前准备<br/>常规武装即可'
  mermaidLines.push(`  PREP["${safeMermaidLabel(prepText, 36)}"]`)
  const shownTasks = route.tasks.slice(0, 6)
  shownTasks.forEach((t, i) => {
    const id = 'T' + i
    const tag = t.kappa ? ' [Kappa]' : t.season ? ' [赛季]' : ''
    mermaidLines.push(`  ${id}["${safeMermaidLabel(t.name + tag, 28)}"]`)
    mermaidLines.push(`  PREP --> ${id}`)
  })
  if (route.tasks.length > shownTasks.length) {
    mermaidLines.push(`  MORE["另有 ${route.tasks.length - shownTasks.length} 个任务"]`)
    mermaidLines.push('  PREP --> MORE')
  }
  const exLabel = extracts.length
    ? `PMC撤离<br/>${safeMermaidLabel(extracts.slice(0, 3).join(' / '), 34)}`
    : '局内撤离点'
  mermaidLines.push(`  EX["${exLabel}"]`)
  shownTasks.forEach((_, i) => mermaidLines.push(`  T${i} --> EX`))
  if (transits.length) {
    mermaidLines.push(`  TR["转图通道<br/>${safeMermaidLabel(transits.slice(0, 3).join(' / '), 32)}"]`)
    mermaidLines.push('  EX -.-> TR')
  }
  const mermaid = mermaidLines.join('\n')

  const md = [
    `### 🧭 ${route.map} · 进图作战简报（${mode}）`,
    '',
    b
      ? `> 战局 **${b.duration} 分钟** · 玩家 **${b.players} 人** · 本次串联 **${route.taskCount} 个任务**（Kappa ${route.kappaCount}）`
      : `> 本次串联 **${route.taskCount} 个任务**（Kappa ${route.kappaCount}）`,
    '',
    '#### 1. 进图行动路线图',
    '```mermaid',
    mermaid,
    '```',
    '',
    '#### 2. 战前必带清单',
    route.requiredKeys.length
      ? route.requiredKeys.map((k) => `- [ ] 🔑 **钥匙**：${k}`).join('\n')
      : '- [x] 本批任务无强制钥匙要求',
    route.bringItems.length
      ? route.bringItems.map((it) => `- [ ] 📡 **标记/放置道具**：${it}`).join('\n')
      : '- [x] 无需额外带入标记器或干扰器',
    '',
    '#### 3. Boss 与特殊势力威胁',
    bosses.length
      ? bosses
          .slice(0, 6)
          .map((x) => `- **${x.name}**：\`${meterBar(x.chance, 100, 10)}\` **${x.chance}%**`)
          .join('\n')
      : '- 当前模式无固定 Boss 刷新配置',
    '',
    '#### 4. 串联任务明细',
    '| 任务 | 商人 | 等级 | 必带钥匙 | 首要目标 |',
    '| --- | --- | --- | --- | --- |',
    ...route.tasks.map(
      (t) =>
        `| ${t.name}${t.kappa ? ' ★Kappa' : ''} | ${t.trader} | ${t.level ? 'Lv.' + t.level : '—'} | ${t.keys.join('、') || '—'} | ${(t.objectives[0] || '—').replaceAll('|', '/')} |`
    ),
    '',
    extracts.length ? `**PMC / 通用撤离点**：${extracts.join(' · ')}` : '',
    transits.length ? `**转图通道（Transit）**：${transits.join(' · ')}` : '',
  ]
    .filter((line) => line !== undefined)
    .join('\n')
    .trim()

  return {
    topic: 'raid_brief',
    mode,
    title: `${route.map} · 进图作战简报`,
    summary: `${b ? b.duration + ' 分钟 · ' + b.players + ' 人 · ' : ''}${route.taskCount} 个任务 · ${route.requiredKeys.length} 把必带钥匙`,
    metrics: [
      { label: '串联任务', value: String(route.taskCount), tone: 'accent' },
      {
        label: '必带钥匙',
        value: String(route.requiredKeys.length),
        tone: route.requiredKeys.length ? 'accent' : '',
      },
      { label: '战局时长', value: b ? b.duration + 'm' : '—', tone: '' },
      {
        label: '最高 Boss 概率',
        value: bosses[0] ? bosses[0].chance + '%' : '0%',
        tone: bosses[0]?.chance >= 100 ? 'rose' : 'emerald',
      },
    ],
    mermaid,
    checklist: {
      keys: route.requiredKeys,
      bringItems: route.bringItems,
      tasks: route.tasks.map((t) => ({
        id: t.id,
        name: t.name,
        trader: t.trader,
        level: t.level,
        kappa: t.kappa,
      })),
    },
    bosses,
    extracts,
    transits,
    markdown: md,
  }
}

function renderTaskTree(db, args) {
  const mode = (args.mode || 'pve').toUpperCase()
  const key = args.query || args.task_id_or_name || '收藏家'
  const t = detail(db, key)
  if (t.error) return t

  const directReqs = new Map((t.requires || []).map((r) => [r.task, r.status]))
  const chainTail = t.chain.slice(-10)
  const unlocksHead = t.unlocks.slice(0, 6)
  const allNodes = new Map()
  const idMap = new Map()
  let seq = 0
  const nodeId = (taskId) => {
    if (!idMap.has(taskId)) idMap.set(taskId, 'N' + seq++)
    return idMap.get(taskId)
  }

  for (const n of chainTail) allNodes.set(n.id, n)
  allNodes.set(t.id, t)
  for (const n of unlocksHead) allNodes.set(n.id, n)

  const lines = ['flowchart LR']
  for (const n of chainTail) {
    lines.push(`  ${nodeId(n.id)}["${safeMermaidLabel(n.name + ' (' + n.trader + ')', 28)}"]`)
  }
  lines.push(`  ${nodeId(t.id)}(["★ ${safeMermaidLabel(t.name, 26)}"])`)
  for (const n of unlocksHead) {
    lines.push(`  ${nodeId(n.id)}["${safeMermaidLabel(n.name, 26)}"]`)
  }

  const edges = new Set()
  for (const n of chainTail) {
    for (const r of n.requires || []) {
      if (allNodes.has(r.task)) {
        const edge = `  ${nodeId(r.task)} --> ${nodeId(n.id)}`
        if (!edges.has(edge)) {
          edges.add(edge)
          lines.push(edge)
        }
      }
    }
  }
  for (const r of t.requires || []) {
    if (allNodes.has(r.task)) {
      const st = (r.status || []).map((s) => STATUS_ZH[s] || s).join('/')
      const edge = st
        ? `  ${nodeId(r.task)} -->|${st}| ${nodeId(t.id)}`
        : `  ${nodeId(r.task)} --> ${nodeId(t.id)}`
      if (!edges.has(edge)) {
        edges.add(edge)
        lines.push(edge)
      }
    }
  }
  for (const u of unlocksHead) {
    const st = (u.status || []).map((s) => STATUS_ZH[s] || s).join('/')
    const edge = st ? `  ${nodeId(t.id)} -->|${st}| ${nodeId(u.id)}` : `  ${nodeId(t.id)} --> ${nodeId(u.id)}`
    if (!edges.has(edge)) {
      edges.add(edge)
      lines.push(edge)
    }
  }
  const mermaid = lines.join('\n')

  const md = [
    `### 🗂️ ${t.name} · 任务前置链与执行指引（${mode}）`,
    '',
    `> 商人 **${t.trader}** · 等级 **${t.level ? 'Lv.' + t.level : '无要求'}**${t.maps?.length ? ' · 地图 **' + t.maps.join(' / ') + '**' : ''}${t.kappa ? ' · **Kappa 必需**' : ''}`,
    '',
    '#### 1. 前置与解锁拓扑图',
    '```mermaid',
    mermaid,
    '```',
    t.chain.length > chainTail.length
      ? `_注：完整前置共 ${t.chain.length} 个任务，拓扑图展示最靠近目标的 ${chainTail.length} 个节点。_`
      : '',
    '',
    t.keys?.length ? `#### 2. 必带钥匙\n${t.keys.map((k) => `- [ ] 🔑 ${k}`).join('\n')}\n` : '',
    t.traders?.length
      ? `#### 商人门槛\n| 商人 | 要求 |\n| --- | --- |\n${t.traders.map((r) => `| ${r.trader} | ${r.type === 'level' ? 'LL ' : '声望 '}${r.op}${r.value} |`).join('\n')}\n`
      : '',
    `#### 目标清单（共 ${t.objectives.length} 项）`,
    ...t.objectives
      .slice(0, 12)
      .map(
        (o) =>
          `- [ ] ${o.optional ? '（可选）' : ''}${o.text}${o.count ? ' **×' + o.count + '**' : ''}${o.fir ? ' `FIR`' : ''}`
      ),
    t.objectives.length > 12 ? `- _…另有 ${t.objectives.length - 12} 项（如收藏家 44 件藏品）_` : '',
  ]
    .filter(Boolean)
    .join('\n')

  return {
    topic: 'task_tree',
    mode,
    title: `${t.name} · 任务前置拓扑`,
    summary: `${t.trader} · 前置 ${t.chain.length} 项 · 后续 ${t.unlocks.length} 项 · 目标 ${t.objectives.length} 项`,
    metrics: [
      { label: '前置任务', value: String(t.chain.length), tone: '' },
      { label: '后续解锁', value: String(t.unlocks.length), tone: 'emerald' },
      { label: '目标数量', value: String(t.objectives.length), tone: 'accent' },
      {
        label: '必带钥匙',
        value: String((t.keys || []).length),
        tone: (t.keys || []).length ? 'accent' : '',
      },
    ],
    mermaid,
    graph: {
      center: { id: t.id, name: t.name, trader: t.trader, level: t.level, kappa: t.kappa },
      prereqs: chainTail.map((n) => ({
        id: n.id,
        name: n.name,
        trader: n.trader,
        direct: directReqs.has(n.id),
      })),
      unlocks: unlocksHead.map((n) => ({ id: n.id, name: n.name, trader: n.trader })),
    },
    keys: t.keys || [],
    markdown: md,
  }
}

function renderLootCard(db, args) {
  const mode = (args.mode || 'pve').toUpperCase()
  const q = args.query || '大灯'
  const hit = search(db, 'items', { query: q })[0]
  if (!hit) return { error: `未找到物品「${q}」，请尝试中文名、英文名或常见黑话（如 显卡/大灯/红卡/314）。` }
  const adv = keepAdvice(hit)
  const outCrafts = (db.crafts || []).filter((c) => c.out.id === hit.id).slice(0, 4)
  const outBarters = (db.barters || []).filter((b) => b.out.id === hit.id).slice(0, 5)
  const icon =
    adv.priority === 'critical'
      ? '🔴'
      : adv.priority === 'high'
        ? '🟡'
        : adv.priority === 'done' || adv.priority === 'loot'
          ? '🟢'
          : '🔵'

  const md = [
    `### ${icon} ${hit.name} · 留卖决策卡（${mode}）`,
    '',
    `> **结论：${adv.verdict}** · 占格 **${adv.slots} 格**${hit.ac ? ` · **${hit.ac} 级甲**` : ''}${hit.cap ? ` · **${hit.cap} 格容量**` : ''}`,
    `> ${adv.sellNote}`,
    '',
    '#### 1. 价格与单格收益对比',
    '| 渠道 | 参考总价 | 单格价值 | 备注 |',
    '| --- | --- | --- | --- |',
    `| 跳蚤市场 | ${fmtRub(adv.flea)} | ${adv.fleaPerSlot ? fmtRub(adv.fleaPerSlot) + '/格' : '—'} | ${adv.noFlea ? '禁跳蚤' : adv.flea ? '可挂跳蚤' : '本模式暂无价'} |`,
    adv.trader
      ? `| 商人回收 (${adv.trader.name}) | ${fmtRub(adv.trader.price)} | ${fmtRub(adv.traderPerSlot)}/格 | 稳定保底回收 |`
      : '| 商人回收 | — | — | 暂无回收价 |',
    '',
    `#### 2. 任务与藏身处用途（${hit.uses.length} 项）`,
    hit.uses.length
      ? hit.uses
          .slice(0, 10)
          .map(
            (u) =>
              `- [ ] **${u.name}** · ${u.level ? '藏身处 Lv.' + u.level : USE_TYPE_ZH[u.type] || u.type}${u.count ? ' ×' + u.count : ''}${u.fir ? ' `FIR`' : ''}`
          )
          .join('\n')
      : '- 当前模式无任务或藏身处消耗记录，可按需使用或直接变现。',
    outCrafts.length
      ? '\n#### 3. 藏身处 FIR 制造替代方案\n' +
        outCrafts
          .map(
            (c) =>
              `- **${c.station} Lv.${c.level}**（约 ${Math.ceil(c.sec / 60)}m）产出 ×${c.out.count} ← ${c.in.map((r) => `${r.name}×${r.count}`).join(' + ')}`
          )
          .join('\n')
      : '',
    outBarters.length
      ? '\n#### 4. 商人以物易物兑换\n' +
        outBarters
          .map(
            (b) =>
              `- **${b.trader} LL${b.level}**${b.task ? `（需任务：${b.task}）` : ''} ← ${b.in.map((r) => `${r.name}×${r.count}`).join(' + ')}`
          )
          .join('\n')
      : '',
  ]
    .filter(Boolean)
    .join('\n')

  return {
    topic: 'loot_card',
    mode,
    title: `${hit.name} · 留卖决策卡`,
    summary: `${adv.verdict} · ${adv.sellNote}`,
    metrics: [
      { label: '留卖结论', value: adv.verdict, tone: adv.priority === 'critical' ? 'accent' : 'emerald' },
      { label: '跳蚤价', value: fmtRub(adv.flea), tone: '' },
      {
        label: '商人回收',
        value: adv.trader ? `${adv.trader.name} ${fmtRub(adv.trader.price)}` : '—',
        tone: '',
      },
      { label: '用途条目', value: `${hit.uses.length} 项`, tone: '' },
    ],
    item: { id: hit.id, name: hit.name, short: hit.short, slots: adv.slots, ac: hit.ac, cap: hit.cap },
    advice: adv,
    uses: hit.uses.slice(0, 12),
    crafts: outCrafts,
    barters: outBarters,
    markdown: md,
  }
}

function renderAmmoChart(db, args) {
  const mode = (args.mode || 'pve').toUpperCase()
  const cal = args.caliber || args.query || '5.56x45'
  const res = searchAmmo(db, {
    caliber: args.caliber || '',
    query: args.caliber ? args.query || '' : cal,
    min_pen: args.min_pen || 0,
    limit: 12,
  })
  const rows = res.results.length
    ? res.results
    : searchAmmo(db, { caliber: cal, min_pen: args.min_pen || 0, limit: 12 }).results
  if (!rows.length)
    return { error: `未找到弹药「${cal}」，可尝试 5.56x45、5.45x39、7.62x51、9x19 或 12/70。` }

  const craftSet = new Set((db.crafts || []).map((c) => c.out.id))
  const barterSet = new Set((db.barters || []).map((b) => b.out.id))
  const maxPen = Math.max(60, ...rows.map((r) => r.pen))
  const enriched = rows.map((r) => ({
    id: r.id,
    name: r.name,
    short: r.short,
    caliber: r.caliber,
    pen: r.pen,
    dmg: r.dmg,
    pellets: r.pellets || null,
    totalDmg: r.totalDmg,
    armorDmg: r.armorDmg,
    speed: r.speed,
    armorClass: r.armorClass,
    penBar: meterBar(r.pen, maxPen, 10),
    penPct: Math.min(100, Math.round((r.pen / maxPen) * 100)),
    craftable: craftSet.has(r.id),
    barterable: barterSet.has(r.id),
  }))

  const md = [
    `### 🎯 ${enriched[0].caliber} 弹药穿甲可视化天梯（${mode}）`,
    '',
    '| 弹药 | 穿甲刻度 | 穿甲分级 | 肉伤 | 甲伤 | 初速 | 获取渠道 |',
    '| --- | --- | --- | --- | --- | --- | --- |',
    ...enriched.map((r) => {
      const src =
        [r.craftable ? '藏身处FIR' : '', r.barterable ? '商人兑换' : ''].filter(Boolean).join('/') ||
        '局内/直购'
      const dmg = r.pellets ? `${r.dmg}×${r.pellets} (${r.totalDmg})` : String(r.dmg)
      return `| **${r.short || r.name}** | \`${r.penBar}\` **${r.pen}** | ${r.armorClass} | ${dmg} | ${r.armorDmg}% | ${r.speed} m/s | ${src} |`
    }),
  ].join('\n')

  return {
    topic: 'ammo_chart',
    mode,
    title: `${enriched[0].caliber} · 穿甲天梯图`,
    summary: `共对比 ${enriched.length} 种弹药，最高穿甲 ${enriched[0].pen}（${enriched[0].short || enriched[0].name}）`,
    metrics: [
      { label: '口径', value: enriched[0].caliber, tone: '' },
      { label: '最高穿甲', value: `${enriched[0].pen} (${enriched[0].short})`, tone: 'accent' },
      { label: '穿 4 级甲以上', value: `${enriched.filter((r) => r.pen >= 40).length} 种`, tone: 'emerald' },
      { label: '可藏身处制造', value: `${enriched.filter((r) => r.craftable).length} 种`, tone: '' },
    ],
    rows: enriched,
    markdown: md,
  }
}

function renderS2Build(db, args) {
  const picked =
    Array.isArray(args.selected) && args.selected.length ? args.selected : ['Kappa 协议', '无跳蚤市场']
  const ev = evaluateModifiers(db, { selected: picked })
  if (ev.error) return ev
  const v = ev.validation
  const statusIcon = v.valid ? '✅ 配点合法' : v.conflicts.length ? '⛔ 存在互斥冲突' : '⚠️ 点数不足'

  const md = [
    `### 🛡️ 赛季 2（${ev.season.name}）词条配点方案卡`,
    '',
    `> **${statusIcon}** · 余额 **${v.balance > 0 ? '+' + v.balance : v.balance}**（消耗 -${v.spent} / 补偿 +${v.gained}）`,
    '',
    '#### 已选个人词条',
    '| 词条 | 英文 | 类型 | 点数 |',
    '| --- | --- | --- | --- |',
    ...v.selected.map(
      (p) =>
        `| ${p.name} | ${p.en || '—'} | ${p.type === 'positive' ? '正面(耗点)' : '负面(补点)'} | **${p.points > 0 ? '+' + p.points : p.points}** |`
    ),
    v.conflicts.length
      ? '\n#### ⛔ 互斥冲突警报\n' +
        v.conflicts.map((c) => `- **${c.a.name}** ↔ **${c.b.name}**（互斥，无法同时开启）`).join('\n')
      : '\n- ✅ 47 组互斥校验通过，无冲突。',
    v.balance < 0 ? `- ⚠️ 还需补选至少 **+${-v.balance} 点** 负面词条方可创建角色。` : '',
  ]
    .filter(Boolean)
    .join('\n')

  return {
    topic: 's2_build',
    mode: 'PVPS',
    title: `${ev.season.name} · 词条配点卡`,
    summary: `${statusIcon} · 余额 ${v.balance} · 已选 ${v.selected.length} 项`,
    metrics: [
      { label: '校验结果', value: v.valid ? '合法' : '不合法', tone: v.valid ? 'emerald' : 'rose' },
      {
        label: '点数余额',
        value: v.balance > 0 ? '+' + v.balance : String(v.balance),
        tone: v.balance >= 0 ? 'emerald' : 'rose',
      },
      { label: '消耗 / 补偿', value: `-${v.spent} / +${v.gained}`, tone: 'accent' },
      { label: '互斥冲突', value: String(v.conflicts.length), tone: v.conflicts.length ? 'rose' : 'emerald' },
    ],
    validation: v,
    markdown: md,
  }
}

function renderVisualGuide(db, args = {}) {
  switch (args.topic) {
    case 'raid_brief':
      return renderRaidBrief(db, args)
    case 'task_tree':
      return renderTaskTree(db, args)
    case 'loot_card':
      return renderLootCard(db, args)
    case 'ammo_chart':
      return renderAmmoChart(db, args)
    case 's2_build':
      return renderS2Build(db, args)
    default:
      return { error: '未知可视化主题，可选：raid_brief / task_tree / loot_card / ammo_chart / s2_build' }
  }
}

module.exports = { renderVisualGuide, meterBar }
