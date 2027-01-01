const {
  search,
  detail,
  keepAdvice,
  planRoute,
  evaluateModifiers,
  randomizeModifiers,
  getMapInfo,
  searchAmmo,
} = require('../../shared/query')
const { normalizeProgress, applyProgress } = require('../../shared/progress')
const { buildPreRaidPlan } = require('../../shared/planner')
const $ = (id) => document.getElementById(id)
const appUrl = (path) => new URL(path, document.baseURI)

let mode = 'pve',
  tab = 'tasks',
  rawDb,
  db,
  rows,
  current,
  chatSession,
  userProgress = null
const selectedModifiers = new Set()
const adhocDoneTasks = new Set()

const labels = {
  tasks: '任务、地图、商人或黑话（如 3x4 / 俄商 / 末路）',
  items: '物品、钥匙、护甲或黑话（如 显卡 / 大灯 / 红卡 / 314）',
  ammo: '弹药名或口径（如 M855A1 / 7N39 / 12/70 / 箭形弹）',
  maps: '地图名、英文名或 Boss 黑话（如 末路 / 三狗 / 导游 / 疗养院）',
  hideout: '设施名称或黑话（如 工作台 / 洗脚圈 / 矿场）',
  guides: '标题、机制或关键词（如 末路 / UNTAR / Kappa）',
}

const types = {
  findItem: '寻找',
  giveItem: '上交',
  plantItem: '放置',
  mark: '标记',
  buildWeapon: '改装',
  useItem: '使用',
  key: '任务必带钥匙',
}

const catLabels = {
  keys: '钥匙/门卡',
  barter: '以物易物',
  meds: '医疗物资',
  injectors: '针剂/兴奋剂',
  provisions: '食品/饮品',
  container: '收纳容器',
  armor: '防弹衣',
  armorPlate: '防弹插板',
  helmet: '头盔',
  headphones: '战术耳机',
  backpack: '背包',
  rig: '战术胸挂',
  grenade: '投掷物',
  specialSlot: '特殊槽位',
  gun: '武器',
}

const statusLabels = { complete: '完成', active: '进行中', failed: '失败' }

const OBJ_SVG = {
  kill: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="7"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/></svg>',
  give: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>',
  find: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
  visit:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21s-6-5.2-6-10a6 6 0 1 1 12 0c0 4.8-6 10-6 10z"/><circle cx="12" cy="11" r="2.2"/></svg>',
  mark: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 21V4"/><path d="M5 5h11l-2 4 2 4H5"/></svg>',
  extract:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>',
  build:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.1-3.1a5.5 5.5 0 0 1-7.4 7.4l-6.6 6.6a2 2 0 1 1-2.8-2.8l6.6-6.6a5.5 5.5 0 0 1 7.4-7.4z"/></svg>',
  level:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="18 15 12 9 6 15"/></svg>',
}

function classifyObjective(text, rawType) {
  if (rawType === 'shoot') return { icon: 'kill', cls: 'is-kill', title: '击杀' }
  if (rawType === 'giveItem' || rawType === 'giveQuestItem' || rawType === 'sellItem')
    return { icon: 'give', cls: 'is-give', title: '上交' }
  if (rawType === 'findItem' || rawType === 'findQuestItem')
    return { icon: 'find', cls: 'is-find', title: '寻找' }
  if (rawType === 'visit') return { icon: 'visit', cls: 'is-find', title: '探索' }
  if (rawType === 'mark' || rawType === 'plantItem' || rawType === 'plantQuestItem' || rawType === 'useItem')
    return { icon: 'mark', cls: 'is-mark', title: '标记/放置' }
  if (rawType === 'extract') return { icon: 'extract', cls: 'is-extract', title: '撤离' }
  if (rawType === 'buildWeapon') return { icon: 'build', cls: 'is-give', title: '改枪' }
  const s = String(text || '')
  if (/消灭|击杀|杀敌|爆头|击中|造成.*伤害|淘汰/.test(s))
    return { icon: 'kill', cls: 'is-kill', title: '击杀' }
  if (/上交|交付|移交|提供|支付/.test(s)) return { icon: 'give', cls: 'is-give', title: '上交' }
  if (/改装|组装|制造|生产/.test(s)) return { icon: 'build', cls: 'is-give', title: '改枪' }
  if (/标记|指示器|MS2000|无线电|摄像头|放置|藏匿|安放|埋藏|留置/.test(s))
    return { icon: 'mark', cls: 'is-mark', title: '标记/放置' }
  if (/撤离|幸存/.test(s)) return { icon: 'extract', cls: 'is-extract', title: '撤离' }
  if (/进入|抵达|前往|侦查|调查|探索/.test(s)) return { icon: 'visit', cls: 'is-find', title: '探索' }
  if (/找到|获取|取得|发现|定位|查看/.test(s)) return { icon: 'find', cls: 'is-find', title: '寻找' }
  return { icon: 'level', cls: '', title: '目标' }
}

function fmtRub(value) {
  if (!value) return '—'
  return value.toLocaleString('en-US') + ' ₽'
}

function fmtShortRub(value) {
  if (!value) return ''
  if (value >= 1000000) return (value / 1000000).toFixed(1) + 'M'
  if (value >= 1000) return Math.round(value / 1000) + 'k'
  return String(value)
}

function add(parent, tag, text, cls) {
  const el = document.createElement(tag)
  if (text) el.textContent = text
  if (cls) el.className = cls
  parent.append(el)
  return el
}

const panel = $('detail')

function makeSection(title, meta) {
  const sec = add(panel, 'section', '', 'detail-section')
  const h = add(sec, 'h2', title)
  if (meta !== undefined) add(h, 'span', String(meta), 'badge')
  return sec
}

function addLine(parent, text, badges = [], objMeta = null) {
  const row = add(parent, 'div', '', 'line')
  const main = add(row, 'div', '', 'line-main')
  if (objMeta) {
    const ico = add(main, 'span', '', 'obj-ico ' + objMeta.cls)
    ico.title = objMeta.title
    ico.setAttribute('aria-hidden', 'true')
    ico.innerHTML = OBJ_SVG[objMeta.icon] || OBJ_SVG.level
  }
  add(main, 'span', text)
  if (badges.length) {
    const wrap = add(row, 'span', '', 'line-badges')
    for (const [label, cls] of badges) add(wrap, 'span', label, 'badge ' + (cls || ''))
  }
  return row
}

function addEyebrows(chips) {
  const row = add(panel, 'div', '', 'eyebrow-row')
  for (const [label, cls] of chips) {
    if (label) add(row, 'span', label, 'eyebrow-chip ' + (cls || ''))
  }
}

function showRouteSummary() {
  const mapName = $('map').value
  if (!db || !mapName) return
  current = null
  for (const el of $('results').children) {
    if (el.dataset.id) el.setAttribute('aria-pressed', 'false')
  }
  panel.replaceChildren()
  panel.classList.remove('guide-article')
  panel.scrollTop = 0

  const plan = planRoute(db, {
    map: mapName,
    trader: $('trader').value,
    kappa_only: $('kappa').checked,
    season_only: mode === 'pvps' && $('season').checked,
    limit: 30,
  })
  const route = plan.routes[0]
  addEyebrows([
    ['多任务路线汇总', 'is-accent'],
    [mode.toUpperCase(), mode === 'pvps' ? 'is-indigo' : mode === 'pve' ? 'is-emerald' : ''],
    [mapName, ''],
  ])
  add(panel, 'h1', mapName + ' · 进图路线与装备准备')

  if (!route) {
    add(panel, 'p', '当前筛选条件下该地图没有匹配任务。', 'detail-note')
    return
  }

  const statSec = makeSection('本图概览', route.taskCount + ' 个任务')
  add(
    statSec,
    'p',
    `当前筛选共命中 ${plan.totalMatched} 个任务（下方汇总前 ${plan.included} 个），含 Kappa 必需 ${route.kappaCount} 个` +
      (route.seasonCount ? `、赛季任务 ${route.seasonCount} 个。` : '。'),
    'detail-note'
  )

  if (route.mapBrief) {
    const b = route.mapBrief
    const briefSec = makeSection('本图基础情报', `${b.duration} 分钟 · ${b.players} 人`)
    if (b.bosses?.length) {
      addLine(
        briefSec,
        'Boss / 特殊势力',
        b.bosses
          .slice(0, 6)
          .map((x) => [x.name + ' ' + x.chance + '%', x.chance >= 100 ? 'badge-rose' : 'badge-count'])
      )
    }
    if (b.pmcExtracts?.length) {
      add(briefSec, 'p', 'PMC / 通用撤离：' + b.pmcExtracts.join(' · '), 'detail-note')
    }
    if (b.transits?.length) {
      add(briefSec, 'p', '可转图（Transit）：' + b.transits.join(' · '), 'detail-note')
    }
  }

  const keySec = makeSection('必带钥匙清单', route.requiredKeys.length)
  if (route.requiredKeys.length) {
    const chips = add(keySec, 'div', '', 'chip-list')
    for (const k of route.requiredKeys) add(chips, 'span', k, 'badge badge-count')
  } else {
    add(keySec, 'p', '当前所列任务无强制钥匙要求', 'detail-note')
  }

  const bringSec = makeSection('进图必带放置/标记道具', route.bringItems.length)
  if (route.bringItems.length) {
    const chips = add(bringSec, 'div', '', 'chip-list')
    for (const item of route.bringItems) add(chips, 'span', item, 'badge badge-fir')
  } else {
    add(bringSec, 'p', '当前所列任务无需额外带入标记器或干扰器', 'detail-note')
  }

  const listSec = makeSection('串联任务列表', route.tasks.length)
  const chips = add(listSec, 'div', '', 'chip-list')
  for (const t of route.tasks) {
    const btn = add(chips, 'button', t.name + ' · ' + t.trader + (t.level ? ' Lv.' + t.level : ''), 'link')
    btn.type = 'button'
    btn.onclick = () => {
      const target = db.tasks.find((x) => x.id === t.id)
      if (target) show(target)
    }
  }
}

function show(row) {
  if (!row) return
  current = row
  for (const el of $('results').children) {
    if (el.dataset.id) el.setAttribute('aria-pressed', el.dataset.id === row.id)
  }
  panel.replaceChildren()
  panel.classList.toggle('guide-article', tab === 'guides')
  panel.scrollTop = 0

  if (tab === 'tasks') {
    const t = detail(db, row.id)
    addEyebrows([
      [row.trader, ''],
      [row.level ? 'Lv.' + row.level : '', ''],
      ...(row.maps || []).slice(0, 3).map((m) => [m, '']),
      [row.kappa ? 'Kappa 必需' : '', 'is-accent'],
      [row.season ? '赛季专属' : '', 'is-indigo'],
    ])
    add(panel, 'h1', row.title || row.name)
    if (t.source) add(panel, 'div', '赛季补充资料，具体条件请以游戏内为准。', 'detail-banner')

    if (t.keys?.length) {
      const keySec = makeSection('必带钥匙', t.keys.length)
      const chips = add(keySec, 'div', '', 'chip-list')
      for (const k of t.keys) add(chips, 'span', k, 'badge badge-count')
    }

    if (t.traders.length) {
      const trSec = makeSection('商人要求', t.traders.length)
      for (const r of t.traders) {
        addLine(trSec, r.trader, [[(r.type === 'level' ? 'LL ' : '声望 ') + r.op + r.value, 'badge-count']])
      }
    }

    const objSec = makeSection('任务目标', t.objectives.length)
    for (const o of t.objectives) {
      const badges = []
      if (o.count) badges.push(['× ' + o.count, 'badge-count'])
      if (o.fir) badges.push(['FIR', 'badge-fir'])
      addLine(objSec, (o.optional ? '（可选）' : '') + o.text, badges, classifyObjective(o.text, o.type))
    }

    for (const [label, list] of [
      ['前置链', t.chain],
      ['后续任务', t.unlocks],
    ]) {
      const relSec = makeSection(label, list.length)
      if (!list.length) {
        add(relSec, 'p', '暂无记录', 'detail-note')
        continue
      }
      const chips = add(relSec, 'div', '', 'chip-list')
      for (const node of list) {
        const edge = t.requires.find((r) => r.task === node.id)?.status || node.status
        const suffix = edge ? ' · ' + edge.map((s) => statusLabels[s] || s).join('/') : ''
        const button = add(chips, 'button', node.name + suffix, 'link')
        button.type = 'button'
        button.onclick = () => {
          $('q').value = node.id
          $('trader').value = ''
          $('map').value = ''
          $('kappa').checked = $('season').checked = false
          render()
        }
      }
    }
  } else if (tab === 'items') {
    const adv = keepAdvice(row)
    addEyebrows([
      [row.short, ''],
      [catLabels[row.cat] || '', ''],
      [adv.slots + ' 格', ''],
      [row.ac ? row.ac + ' 级甲' : '', 'is-accent'],
      [row.dur ? '耐久 ' + row.dur : '', ''],
      [row.cap ? row.cap + ' 格容量' : '', ''],
      [row.noEar ? '阻挡耳机' : '', 'is-indigo'],
      [
        adv.verdict,
        adv.priority === 'critical'
          ? 'is-accent'
          : adv.priority === 'high' || adv.priority === 'done'
            ? 'is-emerald'
            : '',
      ],
      [adv.noFlea ? '禁跳蚤' : '', 'is-indigo'],
    ])
    add(panel, 'h1', row.title || row.name)

    const econSec = makeSection('留卖建议 · ' + mode.toUpperCase(), adv.verdict)
    add(econSec, 'p', adv.sellNote, 'detail-note')
    addLine(
      econSec,
      '跳蚤参考价',
      adv.flea
        ? [
            [fmtRub(adv.flea), 'badge-count'],
            [fmtRub(adv.fleaPerSlot) + '/格', ''],
          ]
        : [[adv.noFlea ? '禁跳蚤' : '当前模式暂无跳蚤价', '']]
    )
    if (adv.trader) {
      addLine(econSec, '最高回收商人 · ' + adv.trader.name, [
        [fmtRub(adv.trader.price), 'badge-fir'],
        [fmtRub(adv.traderPerSlot) + '/格', ''],
      ])
    }

    const sec = makeSection('用途与数量', row.uses.length)
    if (!row.uses.length && row.allNeedsDone) {
      add(
        sec,
        'p',
        `按当前导入的进度，该物品的 ${row.completedUses || 0} 项任务/藏身处需求均已完成，余量可直接变现。`,
        'detail-note'
      )
    } else if (!row.uses.length && row.loot) {
      add(sec, 'p', '当前模式下无任务或藏身处消耗记录，可按需使用或对照上方单格收益直接变现。', 'detail-note')
    } else {
      for (const u of row.uses) {
        const badges = []
        if (u.count) badges.push(['× ' + u.count, 'badge-count'])
        if (u.fir) badges.push(['FIR', 'badge-fir'])
        if (u.usage === 'key') badges.push(['钥匙', 'badge-count'])
        const action = u.level ? 'Lv.' + u.level : types[u.type] || u.type
        const note = (u.choices ? '（可选之一）' : '') + (u.optional ? '（可选）' : '')
        addLine(sec, u.name + ' · ' + action + note, badges)
      }
      if (row.completedUses) {
        add(sec, 'p', `已自动隐藏 ${row.completedUses} 项已完成任务/藏身处用途。`, 'detail-note')
      }
      add(sec, 'p', '同一任务的寻找与上交可能共用一批物品。', 'detail-note')
    }

    const outCrafts = (db.crafts || []).filter((c) => c.out.id === row.id)
    if (outCrafts.length) {
      const cSec = makeSection('藏身处可制造（产出为 FIR）', outCrafts.length)
      for (const c of outCrafts.slice(0, 6)) {
        const mins = Math.ceil((c.sec || 0) / 60)
        const mats = c.in.map((r) => `${r.name} ×${r.count}`).join(' + ') || '无需材料'
        addLine(cSec, `${c.station} Lv.${c.level}：${mats}`, [
          ['产出 ×' + c.out.count, 'badge-fir'],
          [mins > 0 ? mins + 'm' : '瞬时', ''],
        ])
      }
    }

    const outBarters = (db.barters || []).filter((b) => b.out.id === row.id)
    if (outBarters.length) {
      const bSec = makeSection('商人以物易物兑换', outBarters.length)
      for (const b of outBarters.slice(0, 8)) {
        const mats = b.in.map((r) => `${r.name} ×${r.count}`).join(' + ')
        const badges = [[`${b.trader} LL${b.level}`, 'badge-count']]
        if (b.task) badges.push(['需任务：' + b.task, 'badge-season'])
        addLine(bSec, mats + (b.out.count > 1 ? ` → ×${b.out.count}` : ''), badges)
      }
    }
  } else if (tab === 'ammo') {
    addEyebrows([
      [row.caliber, ''],
      [row.armorClass, row.pen >= 50 ? 'is-accent' : row.pen >= 40 ? 'is-emerald' : ''],
      [row.tracer ? '曳光弹' : '', 'is-indigo'],
      [row.noFlea ? '禁跳蚤' : '', ''],
    ])
    add(panel, 'h1', row.name)

    const grid = add(panel, 'div', '', 'stat-grid')
    for (const [label, val, cls] of [
      ['穿甲值', String(row.pen), row.pen >= 50 ? 'is-accent' : row.pen >= 40 ? 'is-emerald' : ''],
      ['肉伤', row.pellets ? `${row.dmg}×${row.pellets} (${row.totalDmg})` : String(row.dmg), ''],
      ['护甲伤害', row.armorDmg + '%', ''],
      ['初速', row.speed + ' m/s', ''],
    ]) {
      const card = add(grid, 'div', '', 'stat-card')
      add(card, 'span', label, 'stat-label')
      add(card, 'span', val, 'stat-value ' + cls)
    }

    const econSec = makeSection('模式参考价 · ' + mode.toUpperCase(), row.armorClass)
    addLine(
      econSec,
      '跳蚤均价 / 流通性',
      row.flea
        ? [[fmtRub(row.flea) + '/发', 'badge-count']]
        : [[row.noFlea ? '禁跳蚤' : '当前模式暂无跳蚤价', '']]
    )

    const outCrafts = (db.crafts || []).filter((c) => c.out.id === row.id)
    if (outCrafts.length) {
      const cSec = makeSection('藏身处可制造（FIR）', outCrafts.length)
      for (const c of outCrafts.slice(0, 6)) {
        const mins = Math.ceil((c.sec || 0) / 60)
        const mats = c.in.map((r) => `${r.name} ×${r.count}`).join(' + ')
        addLine(cSec, `${c.station} Lv.${c.level}：${mats}`, [
          ['产出 ×' + c.out.count, 'badge-fir'],
          [mins + 'm', ''],
        ])
      }
    }

    const outBarters = (db.barters || []).filter((b) => b.out.id === row.id)
    if (outBarters.length) {
      const bSec = makeSection('商人兑换', outBarters.length)
      for (const b of outBarters.slice(0, 6)) {
        const mats = b.in.map((r) => `${r.name} ×${r.count}`).join(' + ')
        const badges = [[`${b.trader} LL${b.level}`, 'badge-count']]
        if (b.task) badges.push(['需任务：' + b.task, 'badge-season'])
        addLine(bSec, `${mats} → ×${b.out.count}`, badges)
      }
    }
  } else if (tab === 'maps') {
    const mapTaskCount = (db.tasks || []).filter((t) => (t.maps || []).includes(row.name)).length
    addEyebrows([
      [mode.toUpperCase(), mode === 'pvps' ? 'is-indigo' : mode === 'pve' ? 'is-emerald' : ''],
      [row.duration + ' 分钟', 'is-accent'],
      [row.players + ' 人', ''],
      [row.maxLevel && row.maxLevel < 99 ? '≤ Lv.' + row.maxLevel : '', ''],
      [row.minLevel ? '≥ Lv.' + row.minLevel : '', 'is-indigo'],
    ])
    add(panel, 'h1', row.name)

    if (mapTaskCount > 0) {
      const actions = add(panel, 'div', '', 'detail-actions')
      const jumpBtn = add(actions, 'button', `查看本图 ${mapTaskCount} 个任务与进图路线 →`, 'action-pill')
      jumpBtn.type = 'button'
      jumpBtn.onclick = () => {
        const taskTab = document.querySelector('[data-tab="tasks"]')
        if (taskTab) select('[data-tab]', taskTab)
        tab = 'tasks'
        $('q').value = ''
        $('map').value = row.name
        render()
        showRouteSummary()
      }
    }

    const bossSec = makeSection('Boss 与特殊势力刷新率 · ' + mode.toUpperCase(), (row.bosses || []).length)
    if (row.bosses?.length) {
      for (const b of row.bosses) {
        const lineEl = addLine(bossSec, b.name, [])
        const meter = add(lineEl, 'div', '', 'meter-row')
        const bar = document.createElement('progress')
        bar.className = 'meter-bar ' + (b.chance >= 100 ? 'is-rose' : b.chance >= 50 ? '' : 'is-emerald')
        bar.max = 100
        bar.value = b.chance
        bar.setAttribute('aria-label', `${b.name} 刷新率 ${b.chance}%`)
        meter.append(bar)
        add(
          meter,
          'span',
          b.chance + '%',
          'badge ' + (b.chance >= 100 ? 'badge-rose' : b.chance >= 50 ? 'badge-count' : '')
        )
      }
    } else {
      add(bossSec, 'p', '当前模式该地图无固定 Boss 刷新配置。', 'detail-note')
    }

    const pmcExtracts = (row.extracts || []).filter((e) => e.faction !== 'scav')
    const pmcSec = makeSection('PMC / 通用撤离点', pmcExtracts.length)
    if (pmcExtracts.length) {
      for (const e of pmcExtracts) {
        addLine(pmcSec, e.name, [
          [e.faction === 'shared' ? '通用' : 'PMC', e.faction === 'shared' ? 'badge-fir' : 'badge-count'],
        ])
      }
    } else {
      add(pmcSec, 'p', '特殊剧情/活动地图或撤离点随任务动态触发。', 'detail-note')
    }

    const scavExtracts = (row.extracts || []).filter((e) => e.faction === 'scav')
    if (scavExtracts.length) {
      const scavSec = makeSection('Scav 撤离点', scavExtracts.length)
      const chips = add(scavSec, 'div', '', 'chip-list')
      for (const e of scavExtracts) add(chips, 'span', e.name, 'badge')
    }

    if (row.transits?.length) {
      const trSec = makeSection('转图通道（Transit）', row.transits.length)
      const chips = add(trSec, 'div', '', 'chip-list')
      for (const dest of row.transits) {
        const targetMap = (db.maps || []).find((m) => m.name === dest)
        if (targetMap) {
          const btn = add(chips, 'button', '前往 ' + dest, 'link')
          btn.type = 'button'
          btn.onclick = () => show(targetMap)
        } else {
          add(chips, 'span', dest, 'badge')
        }
      }
    }
  } else if (tab === 'hideout') {
    addEyebrows([
      [row.slug, ''],
      [row.levels.length + ' 个等级', 'is-accent'],
    ])
    add(panel, 'h1', row.title || row.name)
    for (const l of row.levels) {
      const mins = Math.ceil(l.seconds / 60)
      const sec = makeSection('Lv.' + l.level, mins > 0 ? mins + ' 分钟' : '瞬时')
      if (l.stations.length) {
        add(
          sec,
          'p',
          '前置设施：' + l.stations.map((s) => s.name + ' Lv.' + s.level).join(' · '),
          'detail-note'
        )
      }
      for (const m of l.materials) {
        const badges = [['× ' + m.count, 'badge-count']]
        if (m.fir) badges.push(['FIR', 'badge-fir'])
        addLine(sec, m.name, badges)
      }
      if (!l.materials.length) add(sec, 'p', '无需材料', 'detail-note')
    }
    const stationCrafts = (db.crafts || [])
      .filter((c) => c.station === row.name)
      .sort((a, b) => a.level - b.level || a.out.name.localeCompare(b.out.name, 'zh-CN'))
    if (stationCrafts.length) {
      const cSec = makeSection('本设施可制造 FIR 配方', stationCrafts.length)
      for (const c of stationCrafts.slice(0, 30)) {
        const mats = c.in.map((r) => `${r.name} ×${r.count}`).join(' + ') || '自动产出'
        addLine(cSec, `${c.out.name} ×${c.out.count} ← ${mats}`, [['Lv.' + c.level, 'badge-fir']])
      }
      if (stationCrafts.length > 30) {
        add(
          cSec,
          'p',
          `仅展示前 30 条（共 ${stationCrafts.length} 条），可在「留物」或「弹药」页按具体物品反查完整配方。`,
          'detail-note'
        )
      }
    }
  } else {
    addEyebrows([
      ['机制攻略 · ' + row.version, 'is-accent'],
      ...(row.tags || []).slice(0, 3).map((tag) => [tag, '']),
    ])
    add(panel, 'h1', row.title || row.name)
    for (const section of row.sections) {
      const sec = add(panel, 'section', '', 'detail-section')
      add(sec, 'h2', section.heading)
      add(sec, 'p', section.text, 'detail-note')
    }
  }
}

function populateFilters() {
  if (!db) return
  const traderEl = $('trader')
  if (traderEl) {
    const prev = traderEl.value
    const traders = Array.from(new Set(db.tasks.map((t) => t.trader).filter(Boolean)))
    traderEl.replaceChildren()
    add(traderEl, 'option', '全部商人').value = ''
    for (const name of traders) {
      const opt = add(traderEl, 'option', name)
      opt.value = name
    }
    traderEl.value = traders.includes(prev) ? prev : ''
  }
  const mapEl = $('map')
  if (mapEl) {
    const prevMap = mapEl.value
    const maps = Array.from(new Set(db.tasks.flatMap((t) => t.maps || []))).sort((a, b) =>
      a.localeCompare(b, 'zh-CN')
    )
    mapEl.replaceChildren()
    add(mapEl, 'option', '全部地图').value = ''
    for (const name of maps) {
      const opt = add(mapEl, 'option', name)
      opt.value = name
    }
    mapEl.value = maps.includes(prevMap) ? prevMap : ''
  }
  const calEl = $('caliber')
  if (calEl) {
    const prevCal = calEl.value
    const calibers = Array.from(new Set((db.ammo || []).map((a) => a.caliber).filter(Boolean))).sort((a, b) =>
      a.localeCompare(b, 'en')
    )
    calEl.replaceChildren()
    add(calEl, 'option', '全部口径').value = ''
    for (const c of calibers) {
      const opt = add(calEl, 'option', c)
      opt.value = c
    }
    calEl.value = calibers.includes(prevCal) ? prevCal : ''
  }
  const planMapEl = $('planMap')
  if (planMapEl) {
    const prev = planMapEl.value
    const mNames = (db.maps || []).map((m) => m.name)
    planMapEl.replaceChildren()
    add(planMapEl, 'option', '自动推荐最优地图').value = ''
    for (const name of mNames) add(planMapEl, 'option', name).value = name
    planMapEl.value = mNames.includes(prev) ? prev : ''
  }
  const planTraderEl = $('planTrader')
  if (planTraderEl) {
    const prev = planTraderEl.value
    const tNames = Array.from(new Set(db.tasks.map((t) => t.trader).filter(Boolean)))
    planTraderEl.replaceChildren()
    add(planTraderEl, 'option', '不限商人').value = ''
    for (const name of tNames) add(planTraderEl, 'option', name).value = name
    planTraderEl.value = tNames.includes(prev) ? prev : ''
  }
  const planCalEl = $('planCaliber')
  if (planCalEl) {
    const prev = planCalEl.value
    const cNames = Array.from(new Set((db.ammo || []).map((a) => a.caliber).filter(Boolean))).sort((a, b) =>
      a.localeCompare(b, 'en')
    )
    planCalEl.replaceChildren()
    add(planCalEl, 'option', '自动匹配弹药').value = ''
    for (const c of cNames) add(planCalEl, 'option', c).value = c
    planCalEl.value = cNames.includes(prev) ? prev : ''
  }
  if ($('planLevel') && !$('planLevel').value && db.progress?.playerLevel) {
    $('planLevel').value = String(db.progress.playerLevel)
  }
}

function more(start) {
  for (const row of rows.slice(start, start + 50)) {
    const btn = add($('results'), 'button', '')
    btn.type = 'button'
    btn.dataset.id = row.id
    add(btn, 'span', row.title || row.name, 'row-title')

    const meta = add(btn, 'span', '', 'row-meta')
    if (tab === 'tasks') {
      const mapLabel = row.maps?.length ? ' · ' + row.maps[0] + (row.maps.length > 1 ? '+' : '') : ''
      add(meta, 'span', row.trader + (row.level ? ' · Lv.' + row.level : '') + mapLabel)
      if (row.kappa) add(meta, 'span', 'Kappa', 'badge badge-count')
      if (row.season) add(meta, 'span', '赛季', 'badge badge-season')
    } else if (tab === 'items') {
      const adv = keepAdvice(row)
      const perSlot = adv.fleaPerSlot || adv.traderPerSlot
      add(meta, 'span', (row.short || '') + (perSlot ? ' · ' + fmtShortRub(perSlot) + '/格' : ''))
      if (adv.priority === 'done') add(meta, 'span', '已清可卖', 'badge badge-fir')
      else if (adv.priority === 'critical') add(meta, 'span', '必留', 'badge badge-count')
      else if (adv.priority === 'loot') add(meta, 'span', catLabels[row.cat] || '可卖', 'badge')
      else if (row.fir) add(meta, 'span', 'FIR', 'badge badge-fir')
      else if (row.uses.some((u) => u.usage === 'key')) add(meta, 'span', '任务钥匙', 'badge badge-count')
    } else if (tab === 'ammo') {
      const dmgText = row.pellets ? `${row.dmg}×${row.pellets}` : String(row.dmg)
      add(meta, 'span', `${row.caliber} · 肉伤 ${dmgText} · ${row.speed}m/s`)
      add(
        meta,
        'span',
        '穿 ' + row.pen,
        'badge ' + (row.pen >= 50 ? 'badge-count' : row.pen >= 40 ? 'badge-fir' : '')
      )
    } else if (tab === 'maps') {
      add(meta, 'span', `${row.duration}m · ${row.players} 人`)
      if (row.bosses?.length) {
        const top = row.bosses[0]
        add(
          meta,
          'span',
          `${top.name} ${top.chance}%`,
          'badge ' + (top.chance >= 100 ? 'badge-rose' : 'badge-count')
        )
      }
    } else if (tab === 'hideout') {
      add(meta, 'span', (row.levels?.length || 0) + ' 个等级')
    } else {
      add(meta, 'span', (row.tags || []).slice(0, 3).join(' · '))
    }

    btn.setAttribute('aria-pressed', row.id === current?.id)
    btn.onclick = () => show(row)
  }

  if (rows.length > start + 50) {
    const next = add($('results'), 'button', '加载更多 ↓', 'load-more-btn')
    next.type = 'button'
    next.onclick = () => {
      next.remove()
      more(start + 50)
    }
  }
}

function renderModifiers() {
  if (!db?.season) return
  const body = $('modBody')
  body.replaceChildren()
  const filterType = $('modType').value || 'all'
  const res = evaluateModifiers(db, {
    filter_type: filterType,
    query: $('modQ').value,
    selected: [...selectedModifiers],
  })
  const v = res.validation
  $('modSeasonName').textContent = (res.season.name || 'UNTAR CONTROL') + ' · 47 组互斥校验'
  const bal = $('modBalance')
  bal.textContent = '点数余额 ' + (v.balance > 0 ? '+' + v.balance : v.balance)
  bal.className = 'mod-balance ' + (v.balance >= 0 ? 'is-ok' : 'is-bad')
  $('modStats').textContent =
    '消耗 -' + v.spent + ' · 补偿 +' + v.gained + ' · 已选 ' + v.selected.length + ' 项'
  const st = $('modStatus')
  if (v.conflicts.length) {
    st.textContent = '存在 ' + v.conflicts.length + ' 组冲突'
    st.className = 'badge badge-rose'
  } else if (v.balance < 0) {
    st.textContent = '还差 +' + -v.balance + ' 点'
    st.className = 'badge badge-rose'
  } else {
    st.textContent = '配点合法'
    st.className = 'badge badge-fir'
  }

  if (v.selected.length) {
    const pickedSec = add(body, 'section', '', 'mod-group')
    const head = add(pickedSec, 'div', '', 'mod-group-head')
    add(head, 'h2', '当前已选组合')
    add(head, 'span', v.selected.length + ' 项', 'badge badge-count')
    const chipRow = add(pickedSec, 'div', '', 'chip-list')
    for (const p of v.selected) {
      const btn = add(chipRow, 'button', p.name + ' (' + (p.points > 0 ? '+' : '') + p.points + ') ×', 'link')
      btn.type = 'button'
      btn.onclick = () => {
        selectedModifiers.delete(p.id)
        renderModifiers()
      }
    }
  }

  if (res.personal.length) {
    const sec = add(body, 'section', '', 'mod-group')
    const head = add(sec, 'div', '', 'mod-group-head')
    add(head, 'h2', '个人词条（点击勾选 / 取消，互斥项自动锁定）')
    add(head, 'span', res.personal.length + ' 项', 'badge')
    const grid = add(sec, 'div', '', 'mod-grid')
    for (const p of res.personal) {
      const isSelected = selectedModifiers.has(p.id)
      const blockers = v.blockedBy[p.id] || []
      const isBlocked = !isSelected && blockers.length > 0
      const card = add(
        grid,
        'button',
        '',
        'mod-card' + (isSelected ? ' is-selected' : '') + (isBlocked ? ' is-blocked' : '')
      )
      card.type = 'button'
      card.dataset.modId = p.id
      card.setAttribute('aria-pressed', String(isSelected))
      card.disabled = isBlocked

      const top = add(card, 'div', '', 'mod-card-top')
      const titleWrap = add(top, 'div', '', 'mod-card-names')
      add(titleWrap, 'span', p.name, 'mod-card-title')
      if (p.en) add(titleWrap, 'span', p.en, 'mod-card-en')
      add(
        top,
        'span',
        (p.points > 0 ? '+' : '') + p.points,
        'badge ' + (p.type === 'positive' ? 'badge-count' : 'badge-fir')
      )
      add(card, 'p', p.description, 'mod-card-desc')
      if (isBlocked) {
        add(card, 'div', '已互斥：与 ' + blockers.join('、') + ' 冲突', 'mod-card-conflict')
      } else if (p.exclusiveNames?.length) {
        add(card, 'div', '互斥：' + p.exclusiveNames.join('、'), 'mod-card-excl')
      }
      card.onclick = () => {
        if (selectedModifiers.has(p.id)) selectedModifiers.delete(p.id)
        else if (!isBlocked) selectedModifiers.add(p.id)
        renderModifiers()
      }
    }
  }

  if (res.global.length) {
    const sec = add(body, 'section', '', 'mod-group')
    const head = add(sec, 'div', '', 'mod-group-head')
    add(head, 'h2', '全局生效词条（全员默认开启，不占点数）')
    add(head, 'span', res.global.length + ' 项', 'badge badge-season')
    const grid = add(sec, 'div', '', 'mod-grid')
    for (const g of res.global) {
      const card = add(grid, 'div', '', 'mod-card is-global')
      const top = add(card, 'div', '', 'mod-card-top')
      const titleWrap = add(top, 'div', '', 'mod-card-names')
      add(titleWrap, 'span', g.name, 'mod-card-title')
      if (g.en) add(titleWrap, 'span', g.en, 'mod-card-en')
      add(top, 'span', '全局', 'badge badge-season')
      add(card, 'p', g.description, 'mod-card-desc')
    }
  }

  if (!res.global.length && !res.personal.length) {
    const empty = add(body, 'div', '', 'detail-empty')
    add(empty, 'div', '未找到匹配的词条')
    add(empty, 'small', '换个中英文关键词或切换分类试试')
  }
}

function syncActiveDb() {
  if (!rawDb) {
    db = null
    return
  }
  const activeProg = userProgress && (!userProgress.mode || userProgress.mode === mode) ? userProgress : null
  db = activeProg ? applyProgress(rawDb, activeProg) : rawDb
  const btn = $('progressBtn')
  const clearBtn = $('ttClearBtn')
  if (db.progress) {
    const p = db.progress
    btn.textContent = '进度已过滤 · 隐藏 ' + p.completedTasksCount + ' 任务'
    btn.classList.add('is-active-progress')
    clearBtn.hidden = false
  } else {
    btn.textContent = '进度过滤'
    btn.classList.remove('is-active-progress')
    clearBtn.hidden = !userProgress
  }
}

function renderPlanner() {
  if (!db) return
  const body = $('planBody')
  body.replaceChildren()
  const rawLvl = Number.parseInt($('planLevel').value, 10)
  const playerLevel = Number.isInteger(rawLvl) && rawLvl >= 1 && rawLvl <= 100 ? rawLvl : undefined
  const goal = $('planGoal').value || 'balanced'
  const playstyle = $('planStyle').value || 'solo'
  const mapVal = $('planMap').value || undefined
  const traderVal = $('planTrader').value || undefined
  const caliberVal = $('planCaliber').value || undefined
  const completedIds = [...adhocDoneTasks]

  $('planClearDoneBtn').hidden = completedIds.length === 0

  const plan = buildPreRaidPlan(db, {
    mode,
    player_level: playerLevel,
    goal,
    playstyle,
    map: mapVal,
    focus_trader: traderVal,
    preferred_caliber: caliberVal,
    completed_tasks: completedIds,
    selected_modifiers: [...selectedModifiers],
    limit: 8,
  })

  $('planMdBuf').textContent = plan.markdown
  $('planPromptBuf').textContent = [
    `请调用 tarkov-e039 的 build_pre_raid_plan 为我做下一步战前规划：`,
    `模式 ${mode.toUpperCase()}`,
    playerLevel ? `人物等级 Lv.${playerLevel}` : '',
    `目标「${plan.profile.goalLabel}」`,
    `风格「${plan.profile.playstyleLabel}」`,
    mapVal ? `指定地图「${mapVal}」` : '自动推荐最优出击地图',
    traderVal ? `重点商人 ${traderVal}` : '',
    caliberVal ? `偏好口径 ${caliberVal}` : '',
    completedIds.length ? `已临时排除 ${completedIds.length} 个任务` : '',
  ]
    .filter(Boolean)
    .join('，')

  const hero = add(body, 'section', '', 'agent-card')
  const hTop = add(hero, 'div', '', 'agent-card-head')
  const hLeft = add(hTop, 'div', '', '')
  add(hLeft, 'div', `PRE-RAID TACTICAL PLANNER · ${mode.toUpperCase()}`, 'chat-eyebrow')
  add(
    hLeft,
    'h2',
    `${plan.recommendedMap} · ${plan.autoSelectedMap ? '自动推荐首选出击图' : '指定地图战前方案'}`
  )
  const badges = add(hTop, 'div', '', 'agent-pills')
  add(badges, 'span', plan.profile.goalLabel, 'badge badge-count')
  add(badges, 'span', plan.profile.playstyleLabel, 'badge badge-fir')
  if (plan.profile.playerLevel) add(badges, 'span', 'Lv.' + plan.profile.playerLevel, 'badge')
  if (plan.profile.exactProgressUsed) {
    add(badges, 'span', `已按进度排除 ${plan.profile.completedTasksCount} 任务`, 'badge badge-fir')
  }

  const statGrid = add(hero, 'div', '', 'stat-grid')
  for (const m of plan.metrics) {
    const card = add(statGrid, 'div', '', 'stat-card')
    add(card, 'span', m.label, 'stat-label')
    add(card, 'span', m.value, 'stat-value ' + (m.tone ? 'is-' + m.tone : ''))
  }

  if (plan.alerts.length) {
    const alertBox = add(hero, 'div', '', 'plan-alert')
    alertBox.style.marginTop = '12px'
    alertBox.textContent = plan.alerts.join('\n')
  }

  if (plan.mapRecommendations.length) {
    const mapCard = add(body, 'section', '', 'agent-card')
    const mh = add(mapCard, 'div', '', 'agent-card-head')
    add(mh, 'h2', '推荐优先出击地图（点击任意地图切换主方案）')
    if (mapVal) {
      const resetBtn = add(mh, 'button', '恢复自动推荐', 'copy-btn')
      resetBtn.type = 'button'
      resetBtn.onclick = () => {
        $('planMap').value = ''
        renderPlanner()
      }
    }
    const grid = add(mapCard, 'div', '', 'plan-map-grid')
    for (const [idx, m] of plan.mapRecommendations.slice(0, 4).entries()) {
      const btn = add(
        grid,
        'button',
        '',
        'plan-map-card' + (m.map === plan.recommendedMap ? ' is-active' : '')
      )
      btn.type = 'button'
      const top = add(btn, 'div', '', 'plan-map-top')
      add(top, 'strong', `${idx === 0 ? '#1 ' : '#' + (idx + 1) + ' '}${m.map}`)
      add(top, 'span', m.duration ? m.duration + 'm' : '', 'badge')
      add(btn, 'span', m.reason, 'plan-task-sub')
      const meter = add(btn, 'div', '', 'meter-row')
      const bar = document.createElement('progress')
      bar.className =
        'meter-bar ' + (m.maxBossChance >= 100 ? 'is-rose' : m.maxBossChance >= 50 ? '' : 'is-emerald')
      bar.max = 100
      bar.value = m.maxBossChance
      bar.setAttribute('aria-label', `${m.map} Boss 最高刷新率 ${m.maxBossChance}%`)
      meter.append(bar)
      add(meter, 'span', m.topBoss, 'badge ' + (m.maxBossChance >= 100 ? 'badge-rose' : ''))
      btn.onclick = () => {
        $('planMap').value = m.map
        renderPlanner()
      }
    }
  }

  const execCard = add(body, 'section', '', 'agent-card')
  const eh = add(execCard, 'div', '', 'agent-card-head')
  add(eh, 'h2', `${plan.recommendedMap} · 本局执行拓扑与必带清单`)
  add(eh, 'span', `${plan.tasks.length} 个任务 · ${plan.loadout.keys.length} 把钥匙`, 'badge badge-count')

  const flow = add(execCard, 'div', '', 'vis-flow')
  const col1 = add(flow, 'div', '', 'vis-col')
  add(col1, 'div', '01 · 战前必带钥匙与道具', 'vis-col-title')
  for (const k of plan.loadout.keys) {
    const note = k.barter ? ` · ${k.barter}` : k.flea ? ` · ${fmtRub(k.flea)}` : ''
    add(col1, 'div', `🔑 ${k.name}${note}`, 'vis-node')
  }
  for (const b of plan.loadout.bringItems) {
    add(col1, 'div', `📡 ${b.name} ×${b.count}`, 'vis-node')
  }
  if (!plan.loadout.keys.length && !plan.loadout.bringItems.length) {
    add(col1, 'div', '本局无需强制钥匙或标记道具', 'vis-node')
  }

  const col2 = add(flow, 'div', '', 'vis-col is-center')
  add(col2, 'div', '02 · 本局优先任务', 'vis-col-title')
  for (const t of plan.tasks.slice(0, 6)) {
    add(col2, 'div', `${t.name} · ${t.trader}${t.kappa ? ' ★Kappa' : ''}`, 'vis-node')
  }
  if (!plan.tasks.length) add(col2, 'div', '当前条件下本图无待清任务', 'vis-node')

  const col3 = add(flow, 'div', '', 'vis-col')
  add(col3, 'div', '03 · 撤离点与转图通道', 'vis-col-title')
  for (const ex of (plan.mapIntel.pmcExtracts || []).slice(0, 5)) add(col3, 'div', '🚪 ' + ex, 'vis-node')
  for (const tr of (plan.mapIntel.transits || []).slice(0, 3)) add(col3, 'div', '🔁 转图：' + tr, 'vis-node')

  if (plan.tasks.length) {
    const listSec = add(execCard, 'div', '', 'detail-section')
    add(listSec, 'h2', '串联任务明细（点任务名查详情 · 点右侧临时标为已完成以重算下一步）')
    for (const t of plan.tasks) {
      const row = add(listSec, 'div', '', 'plan-task-row')
      const main = add(row, 'div', '', 'plan-task-main')
      const titleBtn = add(
        main,
        'button',
        `${t.name} · ${t.trader}${t.level ? ' Lv.' + t.level : ''}`,
        'plan-task-title'
      )
      titleBtn.type = 'button'
      titleBtn.onclick = () => {
        const taskTab = document.querySelector('[data-tab="tasks"]')
        if (taskTab) select('[data-tab]', taskTab)
        tab = 'tasks'
        $('q').value = t.id
        $('map').value = ''
        $('trader').value = ''
        $('kappa').checked = $('season').checked = false
        render()
      }
      if (t.objectives.length) add(main, 'span', t.objectives.slice(0, 2).join('；'), 'plan-task-sub')
      const right = add(row, 'div', '', 'ask-actions')
      for (const tag of t.tags.slice(0, 2)) add(right, 'span', tag, 'badge badge-count')
      const doneBtn = add(right, 'button', '✓ 已完成', 'copy-btn')
      doneBtn.type = 'button'
      doneBtn.onclick = () => {
        adhocDoneTasks.add(t.id)
        renderPlanner()
      }
    }
  }

  const grid2 = add(body, 'div', '', 'agent-grid-2')
  const ammoCard = add(grid2, 'section', '', 'agent-card')
  const ah = add(ammoCard, 'div', '', 'agent-card-head')
  add(ah, 'h2', '推荐弹药配装')
  add(ah, 'span', '目标穿甲 ≥ ' + plan.loadout.ammoAdvice.targetPen, 'badge badge-count')
  add(ammoCard, 'p', plan.loadout.ammoAdvice.guidance, 'detail-note')
  for (const a of plan.loadout.ammoAdvice.recommendations) {
    const src = [a.craft ? '制造:' + a.craft : '', a.barter ? '兑换:' + a.barter : '']
      .filter(Boolean)
      .join(' · ')
    const line = addLine(ammoCard, `${a.short || a.name} (${a.caliber})${src ? ' · ' + src : ''}`, [])
    const meter = add(line, 'div', '', 'meter-row')
    const bar = document.createElement('progress')
    bar.className = 'meter-bar ' + (a.pen >= 50 ? '' : a.pen >= 40 ? 'is-emerald' : 'is-indigo')
    bar.max = 70
    bar.value = Math.min(70, a.pen)
    bar.setAttribute('aria-label', `${a.name} 穿甲 ${a.pen}`)
    meter.append(bar)
    add(
      meter,
      'span',
      '穿 ' + a.pen,
      'badge ' + (a.pen >= 50 ? 'badge-count' : a.pen >= 40 ? 'badge-fir' : '')
    )
  }

  const lootCard = add(grid2, 'section', '', 'agent-card')
  const lh = add(lootCard, 'div', '', 'agent-card-head')
  add(lh, 'h2', '局内「顺路留物」FIR 雷达')
  add(lh, 'span', plan.lootRadar.length + ' 件重点关注', 'badge badge-fir')
  if (plan.lootRadar.length) {
    for (const it of plan.lootRadar) {
      const badges = [[it.slots + '格', '']]
      if (it.fir) badges.push(['FIR', 'badge-fir'])
      if (it.craftShortcut) badges.push(['可造:' + it.craftShortcut, 'badge-season'])
      addLine(lootCard, `${it.name} · ${it.reasons.join(' / ')}`, badges)
    }
  } else {
    add(lootCard, 'p', '当前无紧缺 FIR 需求项。', 'detail-note')
  }

  const grid3 = add(body, 'div', '', 'agent-grid-2')
  const nextCard = add(grid3, 'section', '', 'agent-card')
  add(add(nextCard, 'div', '', 'agent-card-head'), 'h2', '下一步即将解锁任务')
  if (plan.upcomingTasks.length) {
    for (const u of plan.upcomingTasks) {
      addLine(nextCard, `${u.name} (${u.trader})`, [[u.blocker, 'badge-count']])
    }
  } else {
    add(nextCard, 'p', '填入人物等级或勾选已完成任务后，将精准展示下一批即将解锁的关键节点。', 'detail-note')
  }

  const traderCard = add(grid3, 'section', '', 'agent-card')
  add(add(traderCard, 'div', '', 'agent-card-head'), 'h2', '商人信任等级（LL）里程碑')
  for (const m of plan.traderMilestones) {
    addLine(traderCard, `${m.trader} · ${m.note}`, [
      ['LL' + m.nextLevel, m.urgent ? 'badge-fir' : 'badge-count'],
    ])
  }
}

function render() {
  $('chat').hidden = tab !== 'chat'
  $('modifiers').hidden = tab !== 'modifiers'
  $('agent').hidden = tab !== 'agent'
  $('planner').hidden = tab !== 'planner'
  $('lookup').hidden = ['chat', 'modifiers', 'agent', 'planner'].includes(tab)
  $('map').hidden = tab !== 'tasks'
  $('trader').hidden = tab !== 'tasks'
  $('kappaLabel').hidden = tab !== 'tasks'
  $('seasonLabel').hidden = tab !== 'tasks' || mode !== 'pvps'
  $('routeBtn').hidden = tab !== 'tasks' || !$('map').value
  $('firLabel').hidden = $('usage').hidden = tab !== 'items'
  $('caliber').hidden = $('minPen').hidden = tab !== 'ammo'
  const showProgressCtrl = ['tasks', 'items', 'hideout'].includes(tab)
  $('progressBtn').hidden = !showProgressCtrl
  if (!showProgressCtrl) {
    $('progressPanel').hidden = true
    $('progressBtn').setAttribute('aria-expanded', 'false')
  }

  if (tab === 'planner') {
    renderPlanner()
    return
  }
  if (tab === 'modifiers') {
    renderModifiers()
    return
  }
  if (tab === 'agent') {
    ensureAgentWorkspace()
    return
  }
  if (tab === 'chat' || !db) return
  $('q').placeholder = '搜索' + labels[tab] + '…'
  if (tab === 'ammo') {
    rows = searchAmmo(db, {
      query: $('q').value,
      caliber: $('caliber').value,
      min_pen: Number($('minPen').value) || 0,
      limit: 300,
    }).results
  } else if (tab === 'maps') {
    const q = $('q').value.trim()
    if (!q) {
      rows = db.maps || []
    } else {
      const byMap = getMapInfo(db, { map: q }).results
      const byBoss = getMapInfo(db, { boss: q }).results
      const seen = new Set()
      rows = []
      for (const m of [...byMap, ...byBoss]) {
        if (!seen.has(m.id)) {
          seen.add(m.id)
          rows.push(m)
        }
      }
      if (!rows.length) {
        const lq = q.toLowerCase()
        rows = (db.maps || []).filter((m) =>
          [m.name, m.slug, ...(m.extracts || []).map((e) => e.name), ...(m.transits || [])]
            .join(' ')
            .toLowerCase()
            .includes(lq)
        )
      }
    }
  } else {
    rows = search(db, tab, {
      query: $('q').value,
      map: tab === 'tasks' ? $('map').value : '',
      trader: tab === 'tasks' ? $('trader').value : '',
      kappa_only: $('kappa').checked,
      season_only: mode === 'pvps' && $('season').checked,
      fir_only: $('fir').checked,
      usage: $('usage').value,
    })
  }
  $('count').textContent = rows.length + ' 条记录'
  $('results').replaceChildren()
  $('results').parentNode.scrollTop = 0

  if (!rows.length) {
    panel.replaceChildren()
    const empty = add(panel, 'div', '', 'detail-empty')
    add(empty, 'div', '未找到匹配项')
    add(empty, 'small', '换个关键词或取消筛选试试')
    return
  }
  more(0)
  show(rows[0])
}

function select(group, button) {
  for (const node of document.querySelectorAll(group)) node.setAttribute('aria-pressed', node === button)
}

async function load(target) {
  mode = target
  rawDb = null
  db = null
  chatSession?.abort()
  $('answer').textContent = $('sources').textContent = $('q').value = ''
  $('answerBox').hidden = true
  $('season').checked = false
  $('results').replaceChildren()
  panel.replaceChildren()
  $('count').textContent = ''
  $('version').textContent = '加载中…'
  try {
    const res = await fetch(appUrl('db/' + mode + '.json'))
    const value = await res.json()
    if (mode !== target) return
    rawDb = { ...value, guides: value.guides.filter((g) => g.modes.includes(mode)) }
    syncActiveDb()
    populateFilters()
    $('version').textContent = 'EFT ' + db.manifest.gameVersion + ' · ' + db.manifest.syncedAt.slice(0, 10)
    render()
  } catch {
    if (mode === target) $('version').textContent = '读取失败，请重试'
  }
}

for (const b of document.querySelectorAll('[data-mode]'))
  b.onclick = () => {
    select('[data-mode]', b)
    load(b.dataset.mode)
  }

for (const b of document.querySelectorAll('[data-tab]'))
  b.onclick = () => {
    select('[data-tab]', b)
    b.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
    tab = b.dataset.tab
    $('q').value = ''
    render()
  }

for (const id of ['q', 'map', 'trader', 'usage', 'fir', 'kappa', 'season', 'caliber', 'minPen'])
  $(id).oninput = render
for (const id of ['planLevel', 'planGoal', 'planStyle', 'planMap', 'planTrader', 'planCaliber'])
  $(id).oninput = renderPlanner
$('planClearDoneBtn').onclick = () => {
  adhocDoneTasks.clear()
  renderPlanner()
}
$('routeBtn').onclick = showRouteSummary
for (const id of ['modQ', 'modType']) $(id).oninput = renderModifiers
$('modClear').onclick = () => {
  selectedModifiers.clear()
  renderModifiers()
}
$('modRandom').onclick = () => {
  if (!db) return
  selectedModifiers.clear()
  for (const id of randomizeModifiers(db)) selectedModifiers.add(id)
  renderModifiers()
}

$('progressBtn').onclick = () => {
  const open = $('progressPanel').hidden
  $('progressPanel').hidden = !open
  $('progressBtn').setAttribute('aria-expanded', String(open))
}
$('progressClose').onclick = () => {
  $('progressPanel').hidden = true
  $('progressBtn').setAttribute('aria-expanded', 'false')
}
$('ttClearBtn').onclick = () => {
  userProgress = null
  $('ttMsg').textContent = '已清除内存中的进度过滤。'
  syncActiveDb()
  populateFilters()
  render()
}
$('ttFetchBtn').onclick = async () => {
  const token = $('ttToken').value.trim()
  $('ttToken').value = ''
  if (!token) {
    $('ttMsg').textContent = '请先粘贴 PVE_ / PVP_ / SZN_ 只读 Token。'
    return
  }
  $('ttFetchBtn').disabled = true
  $('ttMsg').textContent = '正在读取只读进度…'
  try {
    const res = await fetch(appUrl('api/progress'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode, token }),
    })
    const body = await res.json()
    if (!res.ok) {
      $('ttMsg').textContent = body.error || '读取失败'
      return
    }
    userProgress = body
    syncActiveDb()
    populateFilters()
    render()
    const p = db?.progress
    $('ttMsg').textContent = p
      ? `已生效（仅内存）：${p.playerLevel ? 'Lv.' + p.playerLevel + ' · ' : ''}过滤 ${p.completedTasksCount} 个已完成任务、${p.completedHideoutCount} 个已建藏身处等级、清空 ${p.clearedItemsCount} 件留物需求。`
      : '已加载进度。'
  } catch {
    $('ttMsg').textContent = '请求失败，请稍后重试或改用本地 JSON 导入。'
  } finally {
    $('ttFetchBtn').disabled = false
  }
}
$('ttParseBtn').onclick = () => {
  const raw = $('ttJson').value.trim()
  $('ttJson').value = ''
  if (!raw) {
    $('ttMsg').textContent = '请先粘贴 TarkovTracker 进度 JSON。'
    return
  }
  try {
    const parsed = normalizeProgress(JSON.parse(raw), mode)
    if (!parsed) {
      $('ttMsg').textContent = '未识别到 tasksProgress / hideoutModulesProgress 字段。'
      return
    }
    userProgress = parsed
    syncActiveDb()
    populateFilters()
    render()
    const p = db?.progress
    $('ttMsg').textContent = p
      ? `本地解析已生效（未联网）：过滤 ${p.completedTasksCount} 个已完成任务、${p.completedHideoutCount} 个已建藏身处等级、清空 ${p.clearedItemsCount} 件留物需求。`
      : '已加载进度。'
  } catch {
    $('ttMsg').textContent = 'JSON 格式无效，请检查后重试。'
  }
}

for (const chip of document.querySelectorAll('[data-sample]')) {
  chip.onclick = () => {
    $('question').value = chip.dataset.sample
    $('question').focus()
  }
}

const mcpUrl = appUrl('mcp')
const llmsUrl = appUrl('llms.txt')
if ($('mcpPath')) $('mcpPath').textContent = mcpUrl.pathname
if ($('agentEndpointBadge')) $('agentEndpointBadge').textContent = mcpUrl.pathname

// Modern Web Guidance copy-button handler (Invoker Commands + progressive fallback + role="status" live region)
const copyTimers = new WeakMap()
let lastCopyAnnounce = ''
function reportCopy(button, ok) {
  const tip = button.nextElementSibling
  if (!tip) return
  clearTimeout(copyTimers.get(button))
  let msg = ok ? '已复制' : '复制失败'
  if (msg === lastCopyAnnounce) msg += '\u00A0'
  lastCopyAnnounce = msg
  tip.textContent = ''
  requestAnimationFrame(() => {
    tip.textContent = msg
  })
  copyTimers.set(
    button,
    setTimeout(() => {
      tip.textContent = ''
    }, 1800)
  )
}
async function copyFromTarget(button, target) {
  const text = target.matches('input, textarea') ? target.value : target.textContent.trim()
  if (!text) return
  try {
    await navigator.clipboard.writeText(text)
    reportCopy(button, true)
  } catch {
    reportCopy(button, false)
  }
}
if ('CommandEvent' in window) {
  document.addEventListener(
    'command',
    (e) => {
      if (e.command === '--copy') copyFromTarget(e.source, e.target)
    },
    true
  )
} else {
  document.addEventListener('click', (e) => {
    if (e.defaultPrevented) return
    const btn = e.target.closest('button[command="--copy"]')
    if (!btn) return
    const target = document.getElementById(btn.getAttribute('commandfor'))
    if (target) copyFromTarget(btn, target)
  })
}

const copyMcpBtn = $('copyMcpBtn')
if (copyMcpBtn) {
  copyMcpBtn.onclick = async () => {
    const url = mcpUrl.href
    try {
      await navigator.clipboard.writeText(url)
      copyMcpBtn.textContent = '已复制'
      setTimeout(() => {
        copyMcpBtn.textContent = '复制地址'
      }, 1500)
    } catch {
      copyMcpBtn.textContent = url
    }
  }
}

const openAgentBtn = $('openAgentBtn')
if (openAgentBtn) {
  openAgentBtn.onclick = () => {
    const agentTab = document.querySelector('[data-tab="agent"]')
    if (agentTab) select('[data-tab]', agentTab)
    tab = 'agent'
    render()
  }
}

let agentClient = 'codex'
let agentView = 'visual'
let agentInitialized = false
let lastAgentPayload = null
let rpcSeq = 100

function renderClientSnippet() {
  const withToken = $('agentWithToken').checked
  const tokenPrefix = mode === 'pvps' ? 'SZN_' : mode === 'pvp' ? 'PVP_' : 'PVE_'
  const tokenPlaceholder = tokenPrefix + '你的只读Token'
  const url = mcpUrl.href
  $('agentTokenOpt').hidden = agentClient === 'llms'

  let snippet = ''
  let hint = ''
  let note = ''
  if (agentClient === 'codex') {
    hint = '终端运行一行命令（或写入 ~/.codex/config.toml）'
    snippet = withToken
      ? `[mcp_servers.tarkov-e039]\nurl = "${url}"\nhttp_headers = { "X-TarkovTracker-Token" = "${tokenPlaceholder}" }`
      : `codex mcp add tarkov-e039 --url ${url}`
    note = '接入后直接说：「用 tarkov-e039 帮我生成 PvE 海关进图作战简报」或调用 render_visual_guide。'
  } else if (agentClient === 'claude') {
    hint = 'Claude Code CLI 一键注册远程 Streamable HTTP MCP'
    snippet = withToken
      ? `claude mcp add --transport http tarkov-e039 ${url} \\\n  --header "X-TarkovTracker-Token: ${tokenPlaceholder}"`
      : `claude mcp add --transport http tarkov-e039 ${url}`
    note = '支持自动发现 14 个只读工具与 4 套 /mcp 可视化 Prompts 模板。'
  } else if (agentClient === 'cursor') {
    hint = '粘贴到 Cursor / Antigravity MCP 配置文件（mcp.json）'
    const entry = withToken ? { url, headers: { 'X-TarkovTracker-Token': tokenPlaceholder } } : { url }
    snippet = JSON.stringify({ mcpServers: { 'tarkov-guide-e039': entry } }, null, 2)
    note = '保存配置后即可在聊天中让 Agent 自动查留物、排路线并画 Mermaid 任务拓扑图。'
  } else if (agentClient === 'cherry') {
    hint = 'Cherry Studio → 设置 → MCP 服务器 → 添加 Streamable HTTP'
    snippet = [
      `名称：tarkov-guide-e039`,
      `类型：Streamable HTTP`,
      `URL：${url}`,
      withToken
        ? `自定义请求头：X-TarkovTracker-Token: ${tokenPlaceholder}`
        : `鉴权：无需 API Key（公开只读）`,
    ].join('\n')
    note = '开启后在对话工具栏勾选 tarkov-guide-e039，即可调用全部 14 个工具与 4 套可视化 Prompts。'
  } else {
    hint = '无需 MCP 协议的轻量 Agent / 知识库直连入口'
    snippet = [
      `# Agent 标准目录（llms.txt）`,
      llmsUrl.href,
      ``,
      `# 实时版本与模式统计（Manifest JSON）`,
      appUrl('data/generated/manifest.json').href,
      ``,
      `# 三模式全量快照（单次 GET 拉取）`,
      appUrl('db/' + mode + '.json').href,
    ].join('\n')
    note = '适用于支持网页读取、RAG 抓取或自定义脚本接入的任意 Agent 框架。'
  }
  $('agentClientHint').textContent = hint
  $('agentSnippet').textContent = snippet
  $('agentStepNote').textContent = note
}

for (const btn of document.querySelectorAll('[data-client]')) {
  btn.onclick = () => {
    select('[data-client]', btn)
    agentClient = btn.dataset.client
    renderClientSnippet()
  }
}
$('agentWithToken').oninput = renderClientSnippet

const AGENT_ASKS = [
  {
    q: '我现在 18 级，独狼稳健冲 Kappa，帮我用 build_pre_raid_plan 推荐下一步最值出击地图和完整战前准备',
    tag: '自适应选图 + 钥匙/弹药/FIR 雷达',
  },
  {
    q: '用 render_visual_guide 帮我生成 PvE 海关 15 级以内进图作战简报，列出必带钥匙和撤离点',
    tag: '进图路线 + Mermaid 流程图',
  },
  {
    q: '大灯和显卡在当前模式建议留还是卖？藏身处能不能造 FIR 版本？',
    tag: '留卖决策卡 + FIR 制造',
  },
  {
    q: 'PvPS 赛季 2 我想带「Kappa 协议」和「强化安全箱」，有没有互斥？还差多少点数？',
    tag: '47 组互斥校验 + 点数天平',
  },
]

const AGENT_PRESETS = [
  {
    label: '⚡ 18级冲Kappa战前规划',
    tool: 'build_pre_raid_plan',
    args: () => ({ mode, player_level: 18, goal: 'kappa', playstyle: 'solo' }),
  },
  {
    label: '🧭 海关进图简报',
    tool: 'render_visual_guide',
    args: () => ({ topic: 'raid_brief', mode, map: '海关', max_level: 15 }),
  },
  {
    label: '🧭 新图「末路」简报',
    tool: 'render_visual_guide',
    args: () => ({ topic: 'raid_brief', mode, map: '末路' }),
  },
  {
    label: '🗂️ 收藏家前置拓扑',
    tool: 'render_visual_guide',
    args: () => ({ topic: 'task_tree', mode, query: '收藏家' }),
  },
  {
    label: '💰 大灯留卖决策卡',
    tool: 'render_visual_guide',
    args: () => ({ topic: 'loot_card', mode, query: '大灯' }),
  },
  {
    label: '🎯 5.56 穿甲天梯',
    tool: 'render_visual_guide',
    args: () => ({ topic: 'ammo_chart', mode, caliber: '5.56x45' }),
  },
  {
    label: '🛡️ S2 词条冲突校验',
    tool: 'render_visual_guide',
    args: () => ({ topic: 's2_build', selected: ['Kappa 协议', '强化安全箱'] }),
  },
]

const AGENT_PROMPTS = [
  {
    name: 'pre_raid_planner',
    title: '全维度战前与下一步规划',
    desc: '按等级、进度、目标与风格自动选图，输出钥匙兑换、穿甲配装与 FIR 雷达',
    args: () => ({ player_level: '18', goal: 'kappa', playstyle: 'solo', mode }),
  },
  {
    name: 'raid_prep_brief',
    title: '进图作战简报',
    desc: '按地图汇总任务、必带钥匙、Boss 威胁条与 Mermaid 路线图',
    args: () => ({ map: '海关', mode }),
  },
  {
    name: 'loot_keep_or_sell',
    title: '局内留卖决策卡',
    desc: '输出跳蚤 vs 商人单格对比、FIR 用途与制造/兑换替代',
    args: () => ({ item: '大灯', mode }),
  },
  {
    name: 'ammo_ballistics_chart',
    title: '弹药穿甲天梯表',
    desc: '按口径对比穿甲刻度条、护甲分级、肉伤与获取渠道',
    args: () => ({ caliber: '5.56x45', mode }),
  },
  {
    name: 's2_modifier_loadout',
    title: '赛季 2 词条配点卡',
    desc: '实时校验所选词条点数余额与 47 组互斥冲突',
    args: () => ({ selected: 'Kappa 协议,无跳蚤市场' }),
  },
]

const AGENT_TOOLS = [
  {
    name: 'build_pre_raid_plan',
    desc: '全维度自适应战前与下一步规划（自动选图 + 进度 DAG + 钥匙兑换 + 弹药 + FIR 雷达）',
    args: () => ({ mode, player_level: 18, goal: 'kappa', playstyle: 'solo' }),
  },
  {
    name: 'render_visual_guide',
    desc: '输出可视化行动指引（Mermaid 图 + 穿甲条 + 勾选清单）',
    args: () => ({ topic: 'raid_brief', mode, map: '海关', max_level: 15 }),
  },
  {
    name: 'plan_map_route',
    desc: '按地图或任务列表串联规划单局路线、钥匙与地图情报',
    args: () => ({ mode, map: '海关', max_level: 15 }),
  },
  {
    name: 'search_tasks',
    desc: '按关键词、商人、地图、等级与 Kappa/赛季条件查任务',
    args: () => ({ mode, map: '末路' }),
  },
  {
    name: 'get_task_detail',
    desc: '查任务完整前置链、后续解锁、商人门槛与必带钥匙',
    args: () => ({ mode, task_id_or_name: '收藏家' }),
  },
  {
    name: 'search_items',
    desc: '查留物/钥匙/护甲/容器价格、战斗属性与留卖建议',
    args: () => ({ mode, query: '显卡' }),
  },
  {
    name: 'get_map_info',
    desc: '查 18 张地图时长、Boss 刷新率（支持三狗/导游）、撤离点与转图',
    args: () => ({ mode, map: '末路' }),
  },
  {
    name: 'search_ammo',
    desc: '查 201 种弹药穿甲分级、肉伤、弹丸数、甲伤与初速',
    args: () => ({ mode, query: 'M855A1', min_pen: 40 }),
  },
  {
    name: 'search_crafts',
    desc: '查 243 条藏身处 FIR 制造配方（按产出/原料/设施）',
    args: () => ({ mode, query: 'LEDX', role: 'output' }),
  },
  {
    name: 'search_barters',
    desc: '查 850+ 条商人以物易物（含 LL 门槛与解锁任务）',
    args: () => ({ mode, query: 'UNTAR', trader: 'Peacekeeper' }),
  },
  {
    name: 'get_hideout_requirements',
    desc: '查 27 个藏身处设施升级材料与前置设施',
    args: () => ({ mode, station: '工作台', level: 2 }),
  },
  {
    name: 'get_traders_and_prestige',
    desc: '查 16 商人 LL1–LL4 门槛与 Prestige 1–6 晋升条件',
    args: () => ({ mode, trader: 'Prapor' }),
  },
  {
    name: 'get_s2_modifiers',
    desc: '查赛季 2 6 全局 + 56 个人词条并校验 47 组互斥',
    args: () => ({ selected: ['Kappa 协议', '强化安全箱'] }),
  },
  {
    name: 'search_guides',
    desc: '检索 1.4.0 机制、新图末路、Kappa 与 UNTAR 攻略',
    args: () => ({ mode, tag: '末路' }),
  },
  { name: 'get_meta_manifest', desc: '读取同步版本、项目 UUID、三模式规模与攻略清单', args: () => ({}) },
]

function renderVisualSandbox() {
  const vis = $('agentVisualOut')
  const codeBox = $('agentCodeOut')
  const copySrc = $('agentOutCopySrc')
  if (!lastAgentPayload) {
    vis.hidden = false
    codeBox.hidden = true
    vis.replaceChildren()
    add(vis, 'p', '点击上方可视化场景或下方工具即可实时试跑。', 'detail-note')
    copySrc.textContent = ''
    return
  }

  const { kind, label, elapsed, reqBody, resBody } = lastAgentPayload
  const sc = resBody?.result?.structuredContent
  const mdText =
    kind === 'prompt'
      ? resBody?.result?.messages?.[0]?.content?.text || ''
      : sc?.markdown || resBody?.result?.content?.[0]?.text || JSON.stringify(resBody, null, 2)
  const rawJson = JSON.stringify({ request: reqBody, response: resBody }, null, 2)

  copySrc.textContent = agentView === 'json' ? rawJson : mdText
  $('agentRunStatus').textContent = `${label} · HTTP 200 · ${elapsed} ms`

  if (agentView !== 'visual') {
    vis.hidden = true
    codeBox.hidden = false
    copySrc.textContent = agentView === 'markdown' ? mdText : rawJson
    return
  }

  vis.hidden = false
  codeBox.hidden = true
  vis.replaceChildren()

  if (kind === 'prompt') {
    const head = add(vis, 'div', '', 'vis-head')
    add(head, 'h3', '内置 MCP Prompt：' + label)
    add(head, 'span', 'prompts/get', 'badge badge-season')
    add(vis, 'p', resBody?.result?.description || '', 'detail-note')
    const pre = add(vis, 'pre', '', 'sandbox-pre')
    add(pre, 'code', mdText)
    return
  }

  if (!sc || sc.error) {
    add(vis, 'p', sc?.error || '调用返回错误，请切换至原始 JSON 查看详情。', 'detail-note')
    return
  }

  if (!sc.topic && sc.recommendedMap && sc.loadout) {
    const head = add(vis, 'div', '', 'vis-head')
    add(head, 'h3', `战前作战规划 · ${sc.recommendedMap}`)
    add(head, 'span', `${sc.profile.goalLabel} · ${sc.profile.playstyleLabel}`, 'badge badge-count')
    const grid = add(vis, 'div', '', 'stat-grid')
    for (const m of sc.metrics || []) {
      const card = add(grid, 'div', '', 'stat-card')
      add(card, 'span', m.label, 'stat-label')
      add(card, 'span', m.value, 'stat-value ' + (m.tone ? 'is-' + m.tone : ''))
    }
    const flow = add(vis, 'div', '', 'vis-flow')
    const col1 = add(flow, 'div', '', 'vis-col')
    add(col1, 'div', '01 · 战前必带与弹药', 'vis-col-title')
    for (const k of sc.loadout.keys.slice(0, 4)) add(col1, 'div', '🔑 ' + k.name, 'vis-node')
    for (const a of sc.loadout.ammoAdvice.recommendations.slice(0, 3)) {
      add(col1, 'div', `🎯 ${a.caliber.split(' ')[0]} ${a.short || a.name} (穿${a.pen})`, 'vis-node')
    }
    const col2 = add(flow, 'div', '', 'vis-col is-center')
    add(col2, 'div', '02 · 本局优先任务', 'vis-col-title')
    for (const t of sc.tasks.slice(0, 5)) add(col2, 'div', `${t.name} · ${t.trader}`, 'vis-node')
    const col3 = add(flow, 'div', '', 'vis-col')
    add(col3, 'div', '03 · 撤离与局内留物雷达', 'vis-col-title')
    for (const ex of (sc.mapIntel.pmcExtracts || []).slice(0, 3)) add(col3, 'div', '🚪 ' + ex, 'vis-node')
    for (const it of (sc.lootRadar || []).slice(0, 3)) add(col3, 'div', '📦 ' + it.name, 'vis-node')
    return
  }

  if (!sc.topic) {
    const head = add(vis, 'div', '', 'vis-head')
    add(head, 'h3', label + ' · 结构化返回摘要')
    add(head, 'span', mode.toUpperCase(), 'badge badge-fir')
    const pre = add(vis, 'pre', '', 'sandbox-pre')
    add(pre, 'code', JSON.stringify(sc, null, 2))
    return
  }

  const head = add(vis, 'div', '', 'vis-head')
  add(head, 'h3', sc.title || label)
  add(head, 'span', sc.mode || mode.toUpperCase(), 'badge badge-count')
  if (sc.summary) add(vis, 'p', sc.summary, 'detail-note')

  if (Array.isArray(sc.metrics) && sc.metrics.length) {
    const grid = add(vis, 'div', '', 'stat-grid')
    for (const m of sc.metrics) {
      const card = add(grid, 'div', '', 'stat-card')
      add(card, 'span', m.label, 'stat-label')
      add(card, 'span', m.value, 'stat-value ' + (m.tone ? 'is-' + m.tone : ''))
    }
  }

  if (sc.topic === 'raid_brief') {
    const flow = add(vis, 'div', '', 'vis-flow')
    const col1 = add(flow, 'div', '', 'vis-col')
    add(col1, 'div', '01 · 战前必带', 'vis-col-title')
    for (const k of sc.checklist.keys.slice(0, 6)) add(col1, 'div', '🔑 ' + k, 'vis-node')
    for (const b of sc.checklist.bringItems.slice(0, 4)) add(col1, 'div', '📡 ' + b, 'vis-node')
    if (!sc.checklist.keys.length && !sc.checklist.bringItems.length)
      add(col1, 'div', '无需特殊钥匙或标记器', 'vis-node')

    const col2 = add(flow, 'div', '', 'vis-col is-center')
    add(col2, 'div', '02 · 本图串联任务', 'vis-col-title')
    for (const t of sc.checklist.tasks.slice(0, 6)) {
      add(col2, 'div', `${t.name} · ${t.trader}${t.kappa ? ' ★' : ''}`, 'vis-node')
    }

    const col3 = add(flow, 'div', '', 'vis-col')
    add(col3, 'div', '03 · 撤离与转图', 'vis-col-title')
    for (const ex of (sc.extracts || []).slice(0, 5)) add(col3, 'div', '🚪 ' + ex, 'vis-node')
    for (const tr of (sc.transits || []).slice(0, 3)) add(col3, 'div', '🔁 转图：' + tr, 'vis-node')

    if (sc.bosses?.length) {
      const bSec = add(vis, 'div', '', 'detail-section')
      add(bSec, 'h2', 'Boss 威胁概率')
      for (const b of sc.bosses.slice(0, 5)) {
        const line = addLine(bSec, b.name, [])
        const meter = add(line, 'div', '', 'meter-row')
        const bar = document.createElement('progress')
        bar.className = 'meter-bar ' + (b.chance >= 100 ? 'is-rose' : b.chance >= 50 ? '' : 'is-emerald')
        bar.max = 100
        bar.value = b.chance
        bar.setAttribute('aria-label', `${b.name} ${b.chance}%`)
        meter.append(bar)
        add(meter, 'span', b.chance + '%', 'badge ' + (b.chance >= 100 ? 'badge-rose' : 'badge-count'))
      }
    }
  } else if (sc.topic === 'task_tree' && sc.graph) {
    const flow = add(vis, 'div', '', 'vis-flow')
    const col1 = add(flow, 'div', '', 'vis-col')
    add(col1, 'div', '前置依赖节点', 'vis-col-title')
    for (const n of sc.graph.prereqs.slice(-6)) add(col1, 'div', `${n.name} (${n.trader})`, 'vis-node')
    if (!sc.graph.prereqs.length) add(col1, 'div', '无前置任务', 'vis-node')

    const col2 = add(flow, 'div', '', 'vis-col is-center')
    add(col2, 'div', '当前目标任务', 'vis-col-title')
    add(
      col2,
      'div',
      `★ ${sc.graph.center.name} · ${sc.graph.center.trader}${sc.graph.center.level ? ' Lv.' + sc.graph.center.level : ''}`,
      'vis-node'
    )
    for (const k of sc.keys || []) add(col2, 'div', '🔑 必带：' + k, 'vis-node')

    const col3 = add(flow, 'div', '', 'vis-col')
    add(col3, 'div', '后续解锁任务', 'vis-col-title')
    for (const n of sc.graph.unlocks.slice(0, 6)) add(col3, 'div', `${n.name} (${n.trader})`, 'vis-node')
    if (!sc.graph.unlocks.length) add(col3, 'div', '终局/无后续解锁', 'vis-node')
  } else if (sc.topic === 'ammo_chart' && sc.rows) {
    const sec = add(vis, 'div', '', 'detail-section')
    add(sec, 'h2', '穿甲天梯与护甲分级')
    for (const r of sc.rows.slice(0, 10)) {
      const dmg = r.pellets ? `${r.dmg}×${r.pellets}` : String(r.dmg)
      const line = addLine(sec, `${r.short || r.name} · 肉伤 ${dmg} · ${r.armorClass}`, [])
      const meter = add(line, 'div', '', 'meter-row')
      const bar = document.createElement('progress')
      bar.className = 'meter-bar ' + (r.pen >= 50 ? '' : r.pen >= 40 ? 'is-emerald' : 'is-indigo')
      bar.max = 70
      bar.value = Math.min(70, r.pen)
      bar.setAttribute('aria-label', `${r.name} 穿甲 ${r.pen}`)
      meter.append(bar)
      add(
        meter,
        'span',
        '穿 ' + r.pen,
        'badge ' + (r.pen >= 50 ? 'badge-count' : r.pen >= 40 ? 'badge-fir' : '')
      )
    }
  } else if (sc.topic === 'loot_card' && sc.advice) {
    const sec = add(vis, 'div', '', 'detail-section')
    add(sec, 'h2', '用途与替代获取')
    for (const u of (sc.uses || []).slice(0, 6)) {
      const b = []
      if (u.count) b.push(['×' + u.count, 'badge-count'])
      if (u.fir) b.push(['FIR', 'badge-fir'])
      addLine(sec, u.name + (u.level ? ' · 藏身处 Lv.' + u.level : ''), b)
    }
    for (const c of (sc.crafts || []).slice(0, 3)) {
      addLine(
        sec,
        `可制造：${c.station} Lv.${c.level} ← ${c.in.map((r) => r.name + '×' + r.count).join(' + ')}`,
        [['FIR ×' + c.out.count, 'badge-fir']]
      )
    }
  } else if (sc.topic === 's2_build' && sc.validation) {
    const sec = add(vis, 'div', '', 'detail-section')
    add(sec, 'h2', '配点与互斥明细')
    for (const p of sc.validation.selected) {
      addLine(sec, `${p.name} (${p.en || ''})`, [
        [(p.points > 0 ? '+' : '') + p.points, p.type === 'positive' ? 'badge-count' : 'badge-fir'],
      ])
    }
    for (const c of sc.validation.conflicts) {
      addLine(sec, `互斥冲突：${c.a.name} ↔ ${c.b.name}`, [['冲突', 'badge-rose']])
    }
  }
}

async function runMcpSandbox(kind, name, args, label) {
  $('agentRunStatus').textContent = `正在调用 ${label}…`
  const reqBody =
    kind === 'prompt'
      ? { jsonrpc: '2.0', id: ++rpcSeq, method: 'prompts/get', params: { name, arguments: args } }
      : { jsonrpc: '2.0', id: ++rpcSeq, method: 'tools/call', params: { name, arguments: args } }
  const t0 = performance.now()
  try {
    const res = await fetch(mcpUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(reqBody),
    })
    const resBody = await res.json()
    const elapsed = Math.max(1, Math.round(performance.now() - t0))
    lastAgentPayload = { kind, label, elapsed, reqBody, resBody, mode }
    renderVisualSandbox()
  } catch {
    $('agentRunStatus').textContent = 'MCP 请求失败，请确认当前服务在线。'
  }
}

for (const btn of document.querySelectorAll('[data-agent-view]')) {
  btn.onclick = () => {
    select('[data-agent-view]', btn)
    agentView = btn.dataset.agentView
    renderVisualSandbox()
  }
}

function ensureAgentWorkspace() {
  renderClientSnippet()
  if (agentInitialized) {
    if (lastAgentPayload && lastAgentPayload.mode !== mode) {
      runMcpSandbox('tool', AGENT_PRESETS[0].tool, AGENT_PRESETS[0].args(), AGENT_PRESETS[0].label)
    }
    return
  }
  agentInitialized = true

  const askList = $('agentAskList')
  for (const item of AGENT_ASKS) {
    const row = add(askList, 'div', '', 'ask-item')
    const left = add(row, 'div', '', '')
    add(left, 'span', item.q, 'ask-item-text')
    add(left, 'span', item.tag, 'ask-item-sub')
    const acts = add(row, 'div', '', 'ask-actions')
    const copyBtn = add(acts, 'button', '复制', 'copy-btn')
    copyBtn.type = 'button'
    copyBtn.onclick = async () => {
      try {
        await navigator.clipboard.writeText(item.q)
        copyBtn.textContent = '已复制'
        setTimeout(() => {
          copyBtn.textContent = '复制'
        }, 1400)
      } catch {}
    }
    const tryBtn = add(acts, 'button', '问答 ↗', 'copy-btn')
    tryBtn.type = 'button'
    tryBtn.onclick = () => {
      const chatTab = document.querySelector('[data-tab="chat"]')
      if (chatTab) select('[data-tab]', chatTab)
      tab = 'chat'
      render()
      $('question').value = item.q
      $('question').focus()
    }
  }

  const presetBar = $('agentPresets')
  for (const p of AGENT_PRESETS) {
    const b = add(presetBar, 'button', p.label, 'link')
    b.type = 'button'
    b.onclick = () => runMcpSandbox('tool', p.tool, p.args(), p.label)
  }

  const promptGrid = $('agentPromptsGrid')
  for (const p of AGENT_PROMPTS) {
    const card = add(promptGrid, 'div', '', 'tool-card')
    const top = add(card, 'div', '', 'tool-card-top')
    add(top, 'code', p.name)
    const btn = add(top, 'button', '试看 Prompt ↗', 'copy-btn')
    btn.type = 'button'
    btn.onclick = () => {
      runMcpSandbox('prompt', p.name, p.args(), p.title)
      $('agentVisualOut').scrollIntoView?.({ behavior: 'smooth', block: 'nearest' })
    }
    add(card, 'p', `${p.title}：${p.desc}`)
  }

  const toolGrid = $('agentToolsGrid')
  for (const t of AGENT_TOOLS) {
    const card = add(toolGrid, 'div', '', 'tool-card')
    const top = add(card, 'div', '', 'tool-card-top')
    add(top, 'code', t.name)
    const btn = add(top, 'button', '试跑 ↗', 'copy-btn')
    btn.type = 'button'
    btn.onclick = () => {
      runMcpSandbox('tool', t.name, t.args(), t.name)
      $('agentVisualOut').scrollIntoView?.({ behavior: 'smooth', block: 'nearest' })
    }
    add(card, 'p', t.desc)
  }

  // Immediately run the first visual brief so users see a live graphical preview right away
  runMcpSandbox('tool', AGENT_PRESETS[0].tool, AGENT_PRESETS[0].args(), AGENT_PRESETS[0].label)
}

document.querySelector('form').onsubmit = async (e) => {
  e.preventDefault()
  const button = e.target.querySelector('button[type=submit]')
  button.disabled = true
  const session = (chatSession = new AbortController())
  $('answerBox').hidden = false
  $('sources').textContent = ''
  $('answer').textContent = '正在检索…'
  const key = $('key').value || undefined
  $('key').value = ''
  try {
    const res = await fetch(appUrl('api/chat'), {
      method: 'POST',
      signal: session.signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode, question: $('question').value, key }),
    })
    if (!res.ok) {
      $('answer').textContent = (await res.json()).error
      return
    }
    $('answer').textContent = ''
    const reader = res.body.pipeThrough(new TextDecoderStream()).getReader()
    let buffer = ''
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      const events = (buffer + value).split('\n\n')
      buffer = events.pop()
      for (const event of events) {
        const data = JSON.parse(event.slice(6))
        if (data.sources) $('sources').textContent = '参考：' + data.sources.join(' / ')
        if (data.text || data.error) $('answer').textContent += data.text || data.error
      }
    }
  } catch {
    if (!session.signal.aborted) $('answer').textContent = '请求失败，查表仍可用。'
  } finally {
    button.disabled = false
  }
}

load(mode)
