// Pure CommonJS adaptive Pre-Raid & Next-Step Planning Engine for Tarkov Guide e039.
// Synthesizes task DAG readiness, Kappa leverage, map Boss/extract intel, key barters,
// ballistic ammo fit, in-raid FIR loot radar, Hideout craft shortcuts, Trader LL milestones,
// and Season 2 modifiers into one accurate, comprehensive, and flexible tactical plan.
const { normalize, search, keepAdvice, searchAmmo, evaluateModifiers } = require('./query')

const GOALS = ['balanced', 'kappa', 'leveling', 'trader_rep', 'loot', 'season']
const PLAYSTYLES = ['solo', 'squad', 'budget', 'boss_hunt']

const GOAL_META = {
  balanced: { label: '综合效率', desc: '兼顾任务串联密度、关键解锁与路线顺路度' },
  kappa: { label: '冲 Kappa 3×4', desc: '优先推进收藏家必需任务与其前置依赖主线' },
  leveling: { label: '快速冲级解锁', desc: '优先高解锁杠杆节点与易批量完成的同图任务' },
  trader_rep: { label: '刷商人好感', desc: '优先临近升级 LL2–LL4 门槛的商人任务' },
  loot: { label: '搜刮与藏身处', desc: '低风险搜集 FIR 留物与藏身处紧缺建材' },
  season: { label: '赛季 UNTAR 推进', desc: '优先 PvPS 赛季专属节点与 UNTAR 路线' },
}

const STYLE_META = {
  solo: { label: '独狼稳健', desc: '控制高风险交火，优先顺路撤离与稳妥穿甲弹' },
  squad: { label: '组队清图', desc: '适合串联多点位与高价值争夺区域' },
  budget: { label: '低配省钱', desc: '避开高价钥匙依赖，优先高性价比弹药与商人兑换' },
  boss_hunt: { label: '冲点刷 Boss', desc: '优先高 Boss 刷新率地图与 4–5 级高穿弹药' },
}

const CORE_TRADERS = ['Prapor', 'Therapist', 'Skier', 'Peacekeeper', 'Mechanic', 'Ragman', 'Jaeger']
const POPULAR_CALIBERS = ['5.56x45 NATO', '5.45x39', '7.62x39', '7.62x51', '9x19', '12/70']
const HEAVY_BOSS_RE = /povodyr|killa|tagilla|glukhar|kaban|kollontay|knight|untar|黑色军团|掠夺者/i
const MAP_ALIASES = {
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

function safeMermaid(text, maxLen = 28) {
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

function resolveMapName(raw, maps) {
  if (!raw) return ''
  const key = normalize(raw)
  const aliased = normalize(MAP_ALIASES[key] || raw)
  const exact = maps.find((m) => normalize(m.name) === aliased || normalize(m.slug) === aliased)
  if (exact) return exact.name
  const fuzzy = maps.find((m) => normalize(m.name).includes(aliased) || aliased.includes(normalize(m.name)))
  return fuzzy ? fuzzy.name : MAP_ALIASES[key] || raw.trim()
}

function resolveTaskList(rawList, allTasks, db) {
  const resolved = new Set()
  const unresolved = []
  if (!Array.isArray(rawList)) return { resolved, unresolved }
  for (const raw of rawList.slice(0, 80)) {
    if (typeof raw !== 'string' || !raw.trim()) continue
    const nk = normalize(raw)
    const exact = allTasks.find((t) => [t.id, t.slug, t.name].some((s) => normalize(s) === nk))
    if (exact) {
      resolved.add(exact.id)
      continue
    }
    const fuzzy = search({ ...db, tasks: allTasks }, 'tasks', { query: raw })[0]
    if (fuzzy) resolved.add(fuzzy.id)
    else unresolved.push(raw)
  }
  return { resolved, unresolved }
}

function computeTraderMilestones(db, playerLevel) {
  const traders = (db.traders || []).filter((t) => CORE_TRADERS.includes(t.name) || t.levels.length >= 3)
  const out = []
  for (const t of traders) {
    const levels = (t.levels || []).filter((l) => l.level >= 2).sort((a, b) => a.level - b.level)
    if (!levels.length) continue
    let next = levels[0]
    if (playerLevel !== null) {
      next = levels.find((l) => l.playerLevel >= playerLevel) || levels[levels.length - 1]
    }
    const gap = playerLevel !== null ? next.playerLevel - playerLevel : null
    out.push({
      trader: t.name,
      nextLevel: next.level,
      reqPlayerLevel: next.playerLevel,
      reqRep: next.rep,
      levelGap: gap,
      urgent: gap !== null && gap >= -2 && gap <= 4,
      note:
        gap === null
          ? `LL${next.level} 需 Lv.${next.playerLevel} · 声望 ${next.rep}`
          : gap <= 0
            ? `已达 LL${next.level} 等级线（需 Lv.${next.playerLevel}，确认声望 ≥ ${next.rep}）`
            : `再升 ${gap} 级可达 LL${next.level}（需 Lv.${next.playerLevel} · 声望 ${next.rep}）`,
    })
  }
  return out.sort((a, b) => {
    if (a.urgent !== b.urgent) return a.urgent ? -1 : 1
    if (a.levelGap !== null && b.levelGap !== null) return Math.abs(a.levelGap) - Math.abs(b.levelGap)
    return a.reqPlayerLevel - b.reqPlayerLevel
  })
}

function selectAmmoRecommendations(db, { focusMapObj, playstyle, playerLevel, preferredCaliber }) {
  const bosses = focusMapObj?.bosses || []
  const hasHeavyBoss = bosses.some((b) => b.chance >= 40 && HEAVY_BOSS_RE.test(b.name))
  const hasAnyBoss = bosses.some((b) => b.chance >= 30)

  let targetPen = 36
  let targetLabel = '推荐 36–46 穿甲（兼顾 4 级甲与成本）'
  if (playstyle === 'boss_hunt' || (hasHeavyBoss && playstyle !== 'budget')) {
    targetPen = 42
    targetLabel = '本图存在高护甲 Boss/重装势力，优先 ≥ 42 穿甲（稳穿 4–5 级甲）'
  } else if (playstyle === 'budget' || (playerLevel !== null && playerLevel <= 15)) {
    targetPen = 28
    targetLabel = '开荒/低预算优先 28–38 穿甲性价比弹药，或高肉伤修脚弹'
  } else if (hasAnyBoss) {
    targetPen = 38
    targetLabel = '常规作战建议 ≥ 38 穿甲，遭遇 Boss/PMC 均有稳定击穿能力'
  }

  const craftMap = new Map()
  for (const c of db.crafts || []) {
    if (!craftMap.has(c.out.id)) craftMap.set(c.out.id, `${c.station} Lv.${c.level}（产出 ×${c.out.count}）`)
  }
  const barterMap = new Map()
  for (const b of db.barters || []) {
    if (!barterMap.has(b.out.id)) barterMap.set(b.out.id, `${b.trader} LL${b.level}`)
  }

  const calFilter = (preferredCaliber || '').trim()
  let pool = calFilter
    ? searchAmmo(db, { caliber: calFilter, limit: 40 }).results
    : searchAmmo(db, { limit: 250 }).results.filter((a) => POPULAR_CALIBERS.includes(a.caliber))
  if (!pool.length) pool = searchAmmo(db, { query: calFilter, limit: 40 }).results
  if (!pool.length) pool = searchAmmo(db, { limit: 50 }).results

  const ranked = pool
    .filter((a) => a.dmg >= 20)
    .map((a) => {
      let score = 0
      if (a.pen >= targetPen) score += 45 - Math.min(20, Math.abs(a.pen - (targetPen + 8)))
      else score += Math.max(0, 25 - (targetPen - a.pen) * 1.5)
      if (playstyle === 'budget' || (playerLevel !== null && playerLevel <= 18)) {
        if (craftMap.has(a.id)) score += 12
        if (barterMap.has(a.id)) score += 10
        if (a.pen > 52) score -= 12
      } else if (playstyle === 'boss_hunt') {
        score += Math.min(35, a.pen * 0.6)
      }
      if (a.pellets && a.totalDmg >= 200 && (playstyle === 'budget' || calFilter.includes('12/70'))) {
        score += 18
      }
      return {
        id: a.id,
        name: a.name,
        short: a.short,
        caliber: a.caliber,
        pen: a.pen,
        dmg: a.dmg,
        pellets: a.pellets || null,
        totalDmg: a.totalDmg,
        armorDmg: a.armorDmg,
        speed: a.speed,
        armorClass: a.armorClass,
        craft: craftMap.get(a.id) || null,
        barter: barterMap.get(a.id) || null,
        score,
      }
    })
    .sort((a, b) => b.score - a.score || b.pen - a.pen)

  // Diversify across calibers if no specific caliber was requested
  const chosen = []
  const perCal = new Map()
  for (const r of ranked) {
    if (chosen.length >= 6) break
    const cnt = perCal.get(r.caliber) || 0
    if (!calFilter && cnt >= 2) continue
    perCal.set(r.caliber, cnt + 1)
    chosen.push(r)
  }

  return {
    targetPen,
    guidance: targetLabel,
    recommendations: chosen,
  }
}

const CURRENCY_SLUGS = new Set(['roubles', 'dollars', 'euros'])

function buildLootRadar(db, { selectedTaskIds, upcomingTaskIds, bringItemIds, goal }) {
  const craftByOut = new Map()
  for (const c of db.crafts || []) {
    if (!craftByOut.has(c.out.id)) {
      craftByOut.set(c.out.id, `${c.station} Lv.${c.level}`)
    }
  }
  const activeHideoutLevels = new Map()
  for (const s of db.hideout || []) {
    if (s.levels && s.levels.length) activeHideoutLevels.set(s.id, s.levels[0].level)
  }

  const scored = []
  for (const item of db.items || []) {
    if (!item.uses || !item.uses.length) continue
    if (CURRENCY_SLUGS.has(item.slug) || /货币|money|currency/i.test(item.cat || '')) continue
    if (bringItemIds && bringItemIds.has(item.id) && !item.fir) continue
    let taskScore = 0
    let collectorScore = 0
    let hideoutScore = 0
    const reasons = []
    for (const u of item.uses) {
      if (selectedTaskIds.has(u.id) && u.usage !== 'key') {
        taskScore = Math.max(taskScore, u.fir ? 100 : 52)
        reasons.push(`本局任务：${u.name}${u.fir ? ' (FIR)' : ''}`)
      } else if (upcomingTaskIds.has(u.id) && u.usage !== 'key') {
        taskScore = Math.max(taskScore, u.fir ? 64 : 26)
        reasons.push(`下步任务：${u.name}${u.fir ? ' (FIR)' : ''}`)
      } else if (u.usage === 'collector' && u.fir) {
        collectorScore = Math.max(collectorScore, goal === 'kappa' ? 88 : 42)
        reasons.push('收藏家 3×4 FIR')
      } else if (u.usage === 'hideout' && activeHideoutLevels.get(u.id) === u.level) {
        hideoutScore += (goal === 'loot' ? 38 : 26) + (u.fir ? 16 : 0)
        reasons.push(`藏身处：${u.name} Lv.${u.level}${u.fir ? ' (FIR)' : ''}`)
      }
    }
    const scoreBase = taskScore + collectorScore + Math.min(72, hideoutScore)
    if (!scoreBase) continue
    const adv = keepAdvice(item)
    const perSlot = adv.fleaPerSlot || adv.traderPerSlot || 0
    const score = scoreBase + Math.min(20, Math.round(perSlot / 15000))
    scored.push({
      id: item.id,
      name: item.name,
      short: item.short,
      slots: adv.slots,
      fir: item.fir,
      verdict: adv.verdict,
      perSlot,
      craftShortcut: craftByOut.get(item.id) || null,
      reasons: [...new Set(reasons)].slice(0, 2),
      score,
    })
  }
  return scored.sort((a, b) => b.score - a.score || b.perSlot - a.perSlot).slice(0, 8)
}

function buildPreRaidPlan(db, args = {}) {
  const mode = ['pve', 'pvp', 'pvps'].includes(args.mode) ? args.mode : 'pve'
  const goal = GOALS.includes(args.goal) ? args.goal : 'balanced'
  const playstyle = PLAYSTYLES.includes(args.playstyle) ? args.playstyle : 'solo'
  const limit = Math.min(15, Math.max(1, Number.isInteger(args.limit) ? args.limit : 8))
  const playerLevel =
    Number.isInteger(args.player_level) && args.player_level >= 1 && args.player_level <= 100
      ? args.player_level
      : Number.isInteger(db.progress?.playerLevel)
        ? db.progress.playerLevel
        : null

  const allTasks = db._allTasks || db.tasks || []
  const byId = new Map(allTasks.map((t) => [t.id, t]))
  const currentTaskIds = new Set((db.tasks || []).map((t) => t.id))

  // Combine progress from db.progress (TarkovTracker) + ad-hoc completed_tasks/active_tasks
  const doneSet = new Set()
  if (db.progress) {
    for (const t of allTasks) if (!currentTaskIds.has(t.id)) doneSet.add(t.id)
  }
  const adhocDone = resolveTaskList(args.completed_tasks, allTasks, db)
  for (const id of adhocDone.resolved) doneSet.add(id)

  const activeSet = new Set((db.progress?.activeTaskIds || []).filter((id) => !doneSet.has(id)))
  const adhocActive = resolveTaskList(args.active_tasks, allTasks, db)
  for (const id of adhocActive.resolved) if (!doneSet.has(id)) activeSet.add(id)

  const hasExactProgress = Boolean(
    db.progress || adhocDone.resolved.size > 0 || adhocActive.resolved.size > 0
  )

  // Compute Kappa transitive ancestor set & downstream unlock impact
  const children = new Map()
  for (const t of allTasks) {
    for (const r of t.requires || []) {
      if (!children.has(r.task)) children.set(r.task, [])
      children.get(r.task).push(t.id)
    }
  }
  const kappaLineSet = new Set()
  const kQueue = allTasks.filter((t) => t.kappa || t.slug === 'collector').map((t) => t.id)
  while (kQueue.length) {
    const id = kQueue.pop()
    if (kappaLineSet.has(id)) continue
    kappaLineSet.add(id)
    const node = byId.get(id)
    for (const r of node?.requires || []) {
      if (!kappaLineSet.has(r.task)) kQueue.push(r.task)
    }
  }
  function countUnlocks(startId) {
    const visited = new Set([startId])
    const q = [...(children.get(startId) || [])]
    while (q.length && visited.size < 40) {
      const cur = q.pop()
      if (visited.has(cur) || doneSet.has(cur)) continue
      visited.add(cur)
      for (const nxt of children.get(cur) || []) if (!visited.has(nxt)) q.push(nxt)
    }
    return visited.size - 1
  }

  // Trader milestones & focus trader resolution
  const traderMilestones = computeTraderMilestones(db, playerLevel)
  const urgentTraders = new Set(traderMilestones.filter((m) => m.urgent).map((m) => normalize(m.trader)))
  const focusTraderNorm = normalize(args.focus_trader)

  // Classify every non-completed task
  const eligible = []
  const upcomingPool = []
  const remainingCount = allTasks.filter((t) => !doneSet.has(t.id)).length

  for (const t of allTasks) {
    if (doneSet.has(t.id)) continue
    if (goal === 'season' && mode === 'pvps' && !t.season && !activeSet.has(t.id)) continue

    const isActive = activeSet.has(t.id)
    const levelOk = playerLevel === null || t.level === null || t.level <= playerLevel
    const missingPrereqs = (t.requires || [])
      .filter((r) => !(r.status || []).includes('active') && !doneSet.has(r.task))
      .map((r) => byId.get(r.task)?.name)
      .filter(Boolean)

    // Determine readiness state
    let readiness = 'locked'
    if (isActive) {
      readiness = 'active'
    } else if (hasExactProgress) {
      if (levelOk && missingPrereqs.length === 0) readiness = 'ready'
      else if (
        (levelOk && missingPrereqs.length === 1) ||
        (!levelOk && missingPrereqs.length === 0 && playerLevel !== null && t.level <= playerLevel + 4)
      ) {
        readiness = 'upcoming'
      }
    } else {
      // No progress supplied: use playerLevel window accurately
      if (levelOk) {
        readiness = missingPrereqs.length === 0 ? 'ready' : 'candidate'
      } else if (playerLevel !== null && t.level !== null && t.level <= playerLevel + 4) {
        readiness = 'upcoming'
      }
    }

    const unlockImpact = countUnlocks(t.id)
    const leadsToKappa = kappaLineSet.has(t.id)

    if (readiness === 'upcoming') {
      upcomingPool.push({
        id: t.id,
        name: t.name,
        trader: t.trader,
        level: t.level,
        maps: t.maps || [],
        kappa: !!t.kappa,
        leadsToKappa,
        unlockImpact,
        blocker:
          !levelOk && playerLevel !== null
            ? `再升 ${t.level - playerLevel} 级（需 Lv.${t.level}）`
            : `先完成「${missingPrereqs[0]}」`,
      })
      continue
    }
    if (readiness === 'locked') continue

    // Compute priority score
    let score = 20
    const tags = []
    if (isActive) {
      score += 90
      tags.push('进行中')
    } else if (readiness === 'ready') {
      score += 28
      tags.push('立即可做')
    } else {
      score += 12
    }

    if (playerLevel !== null && t.level !== null) {
      const diff = playerLevel - t.level
      if (diff >= 0 && diff <= 8) score += 22 - diff
      else if (diff > 15 && !hasExactProgress) score -= 10
    }

    if (t.kappa) {
      score += goal === 'kappa' ? 65 : 22
      tags.push('Kappa 必需')
    } else if (leadsToKappa) {
      score += goal === 'kappa' ? 45 : 14
      if (goal === 'kappa') tags.push('Kappa 前置线')
    }

    if (unlockImpact >= 3) {
      score += goal === 'leveling' ? Math.min(40, unlockImpact * 5) : Math.min(24, unlockImpact * 3)
      tags.push(`解锁 ${unlockImpact} 后续`)
    }

    if (t.season) {
      score += goal === 'season' || mode === 'pvps' ? 50 : 12
      tags.push('赛季专属')
    }

    if (focusTraderNorm && normalize(t.trader).includes(focusTraderNorm)) {
      score += 55
      tags.push(`重点商人 ${t.trader}`)
    } else if (urgentTraders.has(normalize(t.trader))) {
      score += goal === 'trader_rep' ? 42 : 14
      if (goal === 'trader_rep') tags.push(`冲 ${t.trader} LL`)
    }

    const hasShoot = (t.objectives || []).some((o) => o.type === 'shoot')
    const hasVisitOrFind = (t.objectives || []).some((o) =>
      ['visit', 'findItem', 'findQuestItem', 'mark', 'plantItem', 'extract'].includes(o.type)
    )
    if (playstyle === 'boss_hunt' && hasShoot) score += 25
    if ((playstyle === 'budget' || playstyle === 'solo') && (t.keys || []).length === 0) score += 8
    if (goal === 'loot' && hasVisitOrFind && !hasShoot) score += 20

    eligible.push({
      task: t,
      readiness,
      score,
      unlockImpact,
      leadsToKappa,
      missingPrereqs,
      tags: tags.slice(0, 3),
    })
  }

  // Score maps to recommend best next raid location
  const mapsList = db.maps || []
  const mapByName = new Map(mapsList.map((m) => [m.name, m]))
  const mapGroups = new Map()
  for (const item of eligible) {
    const tMaps = item.task.maps && item.task.maps.length ? item.task.maps : ['任意地图']
    for (const mName of tMaps) {
      if (mName === '任意地图') continue
      const mObj = mapByName.get(mName)
      if (playerLevel !== null && mObj) {
        if (mObj.maxLevel && mObj.maxLevel < 99 && playerLevel > mObj.maxLevel) continue
        if (mObj.minLevel && playerLevel < mObj.minLevel) continue
      }
      if (!mapGroups.has(mName)) mapGroups.set(mName, [])
      mapGroups.get(mName).push(item)
    }
  }

  const mapRecommendations = [...mapGroups.entries()]
    .map(([mName, items]) => {
      items.sort((a, b) => b.score - a.score)
      const topSlice = items.slice(0, limit)
      const mObj = mapByName.get(mName)
      const maxBoss = mObj?.bosses?.length ? Math.max(...mObj.bosses.map((b) => b.chance)) : 0
      const keyCount = new Set(topSlice.flatMap((x) => x.task.keys || [])).size
      const kappaCount = topSlice.filter((x) => x.task.kappa || x.leadsToKappa).length
      const activeCount = topSlice.filter((x) => x.readiness === 'active').length
      let mapScore =
        topSlice.reduce((s, x) => s + x.score, 0) / Math.max(1, Math.sqrt(topSlice.length)) +
        Math.min(40, topSlice.length * 7)
      if (playstyle === 'boss_hunt' && maxBoss >= 60) mapScore += 35
      if (playstyle === 'budget' && keyCount === 0) mapScore += 18
      if (goal === 'loot' && ['立交桥', '塔科夫街区', '灯塔', '海岸线', '储备站'].includes(mName))
        mapScore += 28
      return {
        map: mName,
        score: Math.round(mapScore),
        taskCount: items.length,
        activeCount,
        kappaCount,
        keysNeeded: keyCount,
        maxBossChance: maxBoss,
        topBoss: mObj?.bosses?.[0] ? `${mObj.bosses[0].name} ${mObj.bosses[0].chance}%` : '无固定 Boss',
        duration: mObj?.duration || null,
        reason: [
          activeCount ? `${activeCount} 个进行中` : `${Math.min(limit, items.length)} 个可串联任务`,
          kappaCount ? `含 ${kappaCount} 项 Kappa 线` : '',
          keyCount ? `需 ${keyCount} 把钥匙` : '免钥匙顺刷',
        ]
          .filter(Boolean)
          .join(' · '),
      }
    })
    .sort((a, b) => b.score - a.score)

  const requestedMap = resolveMapName(args.map, mapsList)
  const focusMap = requestedMap || mapRecommendations[0]?.map || '海关'
  const focusMapObj = mapByName.get(focusMap) || null

  // Pick tasks for focus map (+ up to 2 global/any-map high-priority tasks)
  const mapEntries = (mapGroups.get(focusMap) || []).slice().sort((a, b) => b.score - a.score)
  const anyMapEntries = eligible
    .filter((x) => !x.task.maps || !x.task.maps.length)
    .sort((a, b) => b.score - a.score)
  const chosenEntries = mapEntries.slice(0, limit)
  if (chosenEntries.length < limit && anyMapEntries.length) {
    for (const extra of anyMapEntries.slice(0, Math.min(2, limit - chosenEntries.length))) {
      chosenEntries.push(extra)
    }
  }

  // Build item lookup + barters lookup for key & bring-item enrichment
  const itemById = new Map((db.items || []).map((i) => [i.id, i]))
  const itemByName = new Map((db.items || []).map((i) => [i.name, i]))
  const bartersByOut = new Map()
  for (const b of db.barters || []) {
    if (!bartersByOut.has(b.out.id)) bartersByOut.set(b.out.id, [])
    bartersByOut.get(b.out.id).push(b)
  }

  const keyNames = [...new Set(chosenEntries.flatMap((x) => x.task.keys || []))].sort()
  const enrichedKeys = keyNames.map((name) => {
    const it = itemByName.get(name)
    const bs = it ? bartersByOut.get(it.id) || [] : []
    const barter = bs[0]
      ? `${bs[0].trader} LL${bs[0].level} 可换（${bs[0].in.map((r) => r.name + '×' + r.count).join('+')}）`
      : null
    return {
      name,
      flea: it?.flea || null,
      noFlea: !!it?.noFlea,
      barter,
      forTasks: chosenEntries.filter((x) => (x.task.keys || []).includes(name)).map((x) => x.task.name),
    }
  })

  const bringMap = new Map()
  for (const x of chosenEntries) {
    for (const o of x.task.objectives || []) {
      if (['plantItem', 'mark', 'useItem'].includes(o.type)) {
        for (const id of o.items || []) {
          const it = itemById.get(id)
          if (!it) continue
          const prev = bringMap.get(it.id) || { id: it.id, name: it.name, count: 0, tasks: [] }
          prev.count += o.count || 1
          if (!prev.tasks.includes(x.task.name)) prev.tasks.push(x.task.name)
          bringMap.set(it.id, prev)
        }
      }
    }
  }
  const bringItems = [...bringMap.values()]

  const selectedTaskIds = new Set(chosenEntries.map((x) => x.task.id))
  const upcomingTasks = upcomingPool
    .sort((a, b) => {
      const aOnMap = a.maps.includes(focusMap) ? 1 : 0
      const bOnMap = b.maps.includes(focusMap) ? 1 : 0
      return (
        bOnMap - aOnMap ||
        (b.leadsToKappa ? 1 : 0) - (a.leadsToKappa ? 1 : 0) ||
        b.unlockImpact - a.unlockImpact
      )
    })
    .slice(0, 5)
  const upcomingTaskIds = new Set(upcomingTasks.map((u) => u.id))

  const ammoAdvice = selectAmmoRecommendations(db, {
    focusMapObj,
    playstyle,
    playerLevel,
    preferredCaliber: args.preferred_caliber,
  })

  const lootRadar = buildLootRadar(db, {
    selectedTaskIds,
    upcomingTaskIds,
    bringItemIds: new Set(bringItems.map((b) => b.id)),
    goal,
  })

  // Risk & mode rule alerts
  const alerts = []
  if (focusMap === '末路') {
    alerts.push(
      '「末路」走被淹没的地下室撤离前需先在控制室拉动 БЛОК А 排水，且严禁背负背包（贵重品请塞胸挂/安全箱）。'
    )
  }
  if (focusMap === '中心区' && playerLevel !== null && playerLevel > 20) {
    alerts.push(`当前 Lv.${playerLevel} 已超过新手中心区（≤ Lv.20）匹配上限，进图将进入「中心区 21+」。`)
  }
  if (mode === 'pvps') {
    alerts.push(
      'PvPS 赛季 2 生效 6 项全局词条（欧元跳蚤/无保险/UNTAR 巡逻）：经过 UNTAR 检查站请收枪慢走并核对无线电状态。'
    )
  }
  if (Array.isArray(args.selected_modifiers) && args.selected_modifiers.length && db.season) {
    const ev = evaluateModifiers(db, { selected: args.selected_modifiers })
    if (ev.validation && !ev.validation.valid) {
      alerts.push(
        `已选 S2 词条当前不合法（余额 ${ev.validation.balance}，冲突 ${ev.validation.conflicts.length} 组），进赛季前请先调整配点。`
      )
    }
  }
  if (!hasExactProgress) {
    alerts.push(
      '当前未提供已完成任务列表：已按人物等级窗口筛选候选任务；传入 completed_tasks 或 X-TarkovTracker-Token 可精确锁定 100% 可接前置。'
    )
  }

  const pmcExtracts = (focusMapObj?.extracts || []).filter((e) => e.faction !== 'scav').map((e) => e.name)
  const scavExtracts = (focusMapObj?.extracts || []).filter((e) => e.faction === 'scav').map((e) => e.name)
  const transits = focusMapObj?.transits || []
  const bosses = focusMapObj?.bosses || []

  // Build Mermaid flow diagram
  const mLines = ['flowchart LR']
  mLines.push(`  PREP["01 战前整备<br/>钥匙 ${enrichedKeys.length} 把 · 道具 ${bringItems.length} 件"]`)
  const shown = chosenEntries.slice(0, 5)
  shown.forEach((x, idx) => {
    const badge = x.readiness === 'active' ? ' [进行中]' : x.task.kappa ? ' [Kappa]' : ''
    mLines.push(`  T${idx}["${safeMermaid(x.task.name + badge, 26)}"]`)
    mLines.push(`  PREP --> T${idx}`)
  })
  if (!shown.length) {
    mLines.push('  T0["本图暂无待清任务<br/>按搜刮/刷 Boss 路线推进"]')
    mLines.push('  PREP --> T0')
  }
  const exLabel = pmcExtracts.length
    ? `03 撤离<br/>${safeMermaid(pmcExtracts.slice(0, 3).join(' / '), 32)}`
    : '03 安全撤离'
  mLines.push(`  EX["${exLabel}"]`)
  ;(shown.length ? shown : [0]).forEach((_, idx) => mLines.push(`  T${idx} --> EX`))
  if (upcomingTasks.length) {
    mLines.push(`  NEXT["04 下步解锁<br/>${safeMermaid(upcomingTasks[0].name, 26)}"]`)
    mLines.push('  EX --> NEXT')
  } else if (transits.length) {
    mLines.push(`  TR["转图通道<br/>${safeMermaid(transits.slice(0, 2).join(' / '), 26)}"]`)
    mLines.push('  EX -.-> TR')
  }
  const mermaid = mLines.join('\n')

  const taskOutputs = chosenEntries.map((x) => ({
    id: x.task.id,
    name: x.task.name,
    trader: x.task.trader,
    level: x.task.level,
    readiness: x.readiness,
    kappa: !!x.task.kappa,
    leadsToKappa: x.leadsToKappa,
    unlockImpact: x.unlockImpact,
    tags: x.tags,
    keys: x.task.keys || [],
    prereqsToVerify: x.missingPrereqs.slice(0, 3),
    objectives: (x.task.objectives || []).slice(0, 4).map((o) => o.text),
  }))

  const md = [
    `### 🎯 战前作战与下一步规划 · ${focusMap}（${mode.toUpperCase()}）`,
    '',
    `> **画像**：${playerLevel ? `Lv.${playerLevel}` : '未限定等级'} · 目标 **${GOAL_META[goal].label}** · 风格 **${STYLE_META[playstyle].label}**${hasExactProgress ? ` · 已同步个人进度（已排除 ${doneSet.size} 个已完成任务）` : ''}`,
    '',
    '#### 1. 行动执行拓扑',
    '```mermaid',
    mermaid,
    '```',
    '',
    !requestedMap && mapRecommendations.length > 1
      ? [
          '#### 2. 推荐优先出击地图排行',
          '| 排序 | 地图 | 推荐理由 | Boss 最高概率 | 战局时长 |',
          '| --- | --- | --- | --- | --- |',
          ...mapRecommendations
            .slice(0, 4)
            .map(
              (m, i) =>
                `| ${i === 0 ? '**#1 推荐**' : '#' + (i + 1)} | **${m.map}** | ${m.reason} | ${m.topBoss} | ${m.duration ? m.duration + 'm' : '—'} |`
            ),
          '',
        ].join('\n')
      : '',
    `#### ${!requestedMap && mapRecommendations.length > 1 ? '3' : '2'}. 本局串联任务清单（${taskOutputs.length} 项）`,
    taskOutputs.length
      ? [
          '| 任务 | 商人 / 等级 | 优先级标签 | 必带钥匙 | 首要目标 |',
          '| --- | --- | --- | --- | --- |',
          ...taskOutputs.map(
            (t) =>
              `| **${t.name}** | ${t.trader} ${t.level ? 'Lv.' + t.level : ''} | ${t.tags.join(' / ') || '候选'} | ${t.keys.join('、') || '—'} | ${(t.objectives[0] || '—').replaceAll('|', '/')} |`
          ),
        ].join('\n')
      : '- 当前条件下本图无匹配任务，可切换至上方推荐地图或转为搜刮/刷 Boss 局。',
    '',
    '#### 战前必带钥匙与道具',
    enrichedKeys.length
      ? enrichedKeys
          .map(
            (k) =>
              `- [ ] 🔑 **${k.name}**（${k.flea ? '跳蚤约 ' + fmtRub(k.flea) : k.noFlea ? '禁跳蚤' : '暂无跳蚤价'}${k.barter ? ' · ' + k.barter : ''}）`
          )
          .join('\n')
      : '- [x] 本批任务无强制钥匙要求',
    bringItems.length
      ? bringItems.map((b) => `- [ ] 📡 **${b.name} ×${b.count}**（用于：${b.tasks.join('、')}）`).join('\n')
      : '- [x] 无需额外带入标记器或干扰器',
    '',
    `#### 推荐弹药配装（${ammoAdvice.guidance}）`,
    '| 弹药 | 口径 | 穿甲刻度 | 护甲分级 | 肉伤 | 渠道 |',
    '| --- | --- | --- | --- | --- | --- |',
    ...ammoAdvice.recommendations.map((a) => {
      const src =
        [a.craft ? '制造:' + a.craft : '', a.barter ? '兑换:' + a.barter : ''].filter(Boolean).join(' / ') ||
        '局内/直购'
      return `| **${a.short || a.name}** | ${a.caliber} | \`${meterBar(a.pen, 65, 8)}\` **${a.pen}** | ${a.armorClass} | ${a.pellets ? `${a.dmg}×${a.pellets}` : a.dmg} | ${src} |`
    }),
    '',
    lootRadar.length
      ? [
          '#### 局内「顺路留物」FIR 雷达（摸到优先塞安全箱）',
          ...lootRadar.map(
            (it) =>
              `- **${it.name}**（${it.slots} 格 · ${it.reasons.join(' / ')}）${it.craftShortcut ? ` · 也可藏身处造：${it.craftShortcut}` : ''}`
          ),
          '',
        ].join('\n')
      : '',
    bosses.length || pmcExtracts.length
      ? [
          `#### 地图态势与撤离（${focusMap}${focusMapObj ? ` · ${focusMapObj.duration}m · ${focusMapObj.players}人` : ''}）`,
          bosses.length
            ? '- **Boss / 特殊势力**：' +
              bosses
                .slice(0, 5)
                .map((b) => `${b.name} ${b.chance}%`)
                .join(' · ')
            : '- 无固定 Boss 刷新',
          pmcExtracts.length ? '- **PMC / 通用撤离**：' + pmcExtracts.join(' · ') : '',
          transits.length ? '- **转图通道**：' + transits.join(' · ') : '',
          '',
        ]
          .filter(Boolean)
          .join('\n')
      : '',
    upcomingTasks.length
      ? [
          '#### 下一步衔接与商人门槛',
          ...upcomingTasks.slice(0, 4).map((u) => `- ⏭️ **${u.name}**（${u.trader}）— ${u.blocker}`),
          ...traderMilestones
            .filter((m) => m.urgent)
            .slice(0, 4)
            .map((m) => `- 📈 **${m.trader}**：${m.note}`),
          '',
        ].join('\n')
      : '',
    alerts.length ? '#### ⚠️ 战前提醒\n' + alerts.map((a) => `- ${a}`).join('\n') : '',
  ]
    .filter(Boolean)
    .join('\n')
    .trim()

  return {
    mode,
    profile: {
      playerLevel,
      goal,
      goalLabel: GOAL_META[goal].label,
      playstyle,
      playstyleLabel: STYLE_META[playstyle].label,
      focusTrader: args.focus_trader || null,
      preferredCaliber: args.preferred_caliber || null,
      exactProgressUsed: hasExactProgress,
      completedTasksCount: doneSet.size,
      activeTasksCount: activeSet.size,
      remainingTasksCount: remainingCount,
      unresolvedInputs: [...adhocDone.unresolved, ...adhocActive.unresolved],
    },
    recommendedMap: focusMap,
    autoSelectedMap: !requestedMap,
    mapRecommendations: mapRecommendations.slice(0, 5),
    metrics: [
      { label: '主战地图', value: focusMap, tone: 'accent' },
      { label: '串联任务', value: String(taskOutputs.length), tone: 'emerald' },
      { label: '必带钥匙', value: String(enrichedKeys.length), tone: enrichedKeys.length ? 'accent' : '' },
      { label: '推荐穿甲', value: '≥ ' + ammoAdvice.targetPen, tone: '' },
    ],
    tasks: taskOutputs,
    upcomingTasks,
    loadout: {
      keys: enrichedKeys,
      bringItems,
      ammoAdvice,
    },
    lootRadar,
    mapIntel: {
      name: focusMap,
      duration: focusMapObj?.duration || null,
      players: focusMapObj?.players || null,
      bosses,
      pmcExtracts,
      scavExtracts,
      transits,
    },
    traderMilestones: traderMilestones.slice(0, 6),
    alerts,
    mermaid,
    markdown: md,
  }
}

module.exports = { buildPreRaidPlan, GOALS, PLAYSTYLES, GOAL_META, STYLE_META }
