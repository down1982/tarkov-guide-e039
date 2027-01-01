import shared from '../../../shared/query.js'
import progressMod from '../../../shared/progress.js'
import visualMod from '../../../shared/visual.js'
import plannerMod from '../../../shared/planner.js'

const { applyProgress } = progressMod
const { renderVisualGuide } = visualMod
const { buildPreRaidPlan, GOALS, PLAYSTYLES } = plannerMod
const progressAwareTools = new Set([
  'search_tasks',
  'get_task_detail',
  'search_items',
  'get_hideout_requirements',
  'plan_map_route',
  'render_visual_guide',
  'build_pre_raid_plan',
])
const string = { type: 'string', maxLength: 120 }
const boolean = { type: 'boolean' }
const mode = { type: 'string', enum: shared.modes, description: '默认 pve。省略攻略模式可查全部。' }
const paging = {
  limit: { type: 'integer', minimum: 1, maximum: 50 },
  offset: { type: 'integer', minimum: 0, maximum: 10000 },
}
function tool(name, description, properties = {}, required = []) {
  return {
    name,
    description,
    inputSchema: { type: 'object', properties, required, additionalProperties: false },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  }
}
const tools = [
  tool('get_meta_manifest', '游戏版本、项目 UUID、同步时间、模式统计与攻略清单'),
  tool('search_tasks', '按关键词、商人、地图或等级查询任务（支持中文黑话与别名）', {
    mode,
    query: string,
    trader: string,
    map: string,
    max_level: { type: 'integer', minimum: 0, maximum: 100 },
    kappa_only: boolean,
    season_only: boolean,
    ...paging,
  }),
  tool(
    'get_task_detail',
    '按 ID 或名称查前置链、后续、地图、必带钥匙、目标和物品',
    { mode, task_id_or_name: string },
    ['task_id_or_name']
  ),
  tool(
    'search_items',
    '查留物/钥匙/护甲/容器/高价战利品的用途 FIR 条件、战斗属性、跳蚤/商人参考价与留卖建议（支持中文黑话）',
    {
      mode,
      query: string,
      fir_only: boolean,
      usage: { type: 'string', enum: ['task', 'hideout', 'collector', 'key', 'loot'] },
      ...paging,
    }
  ),
  tool('get_hideout_requirements', '查设施各等级材料及前置设施', {
    mode,
    station: string,
    level: { type: 'integer', minimum: 1, maximum: 100 },
    ...paging,
  }),
  tool('search_guides', '查 1.4.0 机制、新图末路、三模式与赛季攻略', {
    mode,
    query: string,
    tag: string,
    ...paging,
  }),
  tool('plan_map_route', '按地图或任务列表串联规划单局路线，自动汇总必带钥匙、标记道具与前置提示', {
    mode,
    map: string,
    task_ids_or_names: { type: 'array', items: string, maxItems: 12 },
    trader: string,
    max_level: { type: 'integer', minimum: 0, maximum: 100 },
    kappa_only: boolean,
    season_only: boolean,
    limit: { type: 'integer', minimum: 1, maximum: 30 },
  }),
  tool(
    'get_s2_modifiers',
    '查询 1.4.0 赛季 2（UNTAR Control）全局与个人词条，并校验所选组合点数余额（>=0）与 47 对互斥冲突',
    {
      filter_type: { type: 'string', enum: ['all', 'global', 'positive', 'negative'] },
      query: string,
      selected: { type: 'array', items: string, maxItems: 25 },
    }
  ),
  tool(
    'get_map_info',
    '查各张地图的战局时长、玩家数、Boss 刷新率（含三狗/导游等黑话）、PMC/Scav 撤离点与转图通道',
    {
      mode,
      map: string,
      boss: string,
    }
  ),
  tool('search_ammo', '查 200+ 种弹药口径、肉伤、穿甲值、甲伤、初速、曳光、穿甲分级与跳蚤/商人参考价', {
    mode,
    query: string,
    caliber: string,
    min_pen: { type: 'integer', minimum: 0, maximum: 100 },
    ...paging,
  }),
  tool('search_crafts', '查藏身处 FIR 制造配方（可按产出物、消耗材料或工作台设施筛选）', {
    mode,
    query: string,
    station: string,
    role: { type: 'string', enum: ['any', 'input', 'output'] },
    ...paging,
  }),
  tool('search_barters', '查商人以物易物兑换表（含信任等级门槛、解锁任务与材料清单）', {
    mode,
    query: string,
    trader: string,
    role: { type: 'string', enum: ['any', 'input', 'output'] },
    ...paging,
  }),
  tool('get_traders_and_prestige', '查各商人 LL1–LL4 升级等级/声望/消费门槛及威望 Prestige 1–6 晋升条件', {
    mode,
    trader: string,
  }),
  tool(
    'render_visual_guide',
    '生成开箱即用的可视化行动指引（含 Mermaid 流程图、对比表格、穿甲刻度条与战前勾选清单）：支持 raid_brief（进图简报）、task_tree（任务前置拓扑）、loot_card（留卖决策卡）、ammo_chart（弹药穿甲天梯）、s2_build（赛季2词条配点卡）',
    {
      topic: { type: 'string', enum: ['raid_brief', 'task_tree', 'loot_card', 'ammo_chart', 's2_build'] },
      mode,
      query: string,
      map: string,
      trader: string,
      caliber: string,
      min_pen: { type: 'integer', minimum: 0, maximum: 100 },
      max_level: { type: 'integer', minimum: 0, maximum: 100 },
      kappa_only: boolean,
      season_only: boolean,
      selected: { type: 'array', items: string, maxItems: 25 },
      task_ids_or_names: { type: 'array', items: string, maxItems: 12 },
      limit: { type: 'integer', minimum: 1, maximum: 15 },
    },
    ['topic']
  ),
  tool(
    'build_pre_raid_plan',
    '全维度自适应战前与下一步规划：综合当前任务进度（支持 X-TarkovTracker-Token 或内联 completed_tasks/active_tasks）、人物等级、规划目标与玩法风格，自动推荐最优出击地图、串联高杠杆/Kappa 主线任务、汇总钥匙与商人兑换替代、匹配穿甲弹药、生成局内 FIR 留物雷达、商人 LL 升级倒计时、地图 Boss/撤离态势与 Mermaid 执行流程图。',
    {
      mode,
      player_level: { type: 'integer', minimum: 1, maximum: 100 },
      goal: { type: 'string', enum: GOALS },
      playstyle: { type: 'string', enum: PLAYSTYLES },
      map: string,
      focus_trader: string,
      preferred_caliber: string,
      completed_tasks: { type: 'array', items: string, maxItems: 80 },
      active_tasks: { type: 'array', items: string, maxItems: 30 },
      selected_modifiers: { type: 'array', items: string, maxItems: 25 },
      limit: { type: 'integer', minimum: 1, maximum: 15 },
    }
  ),
]
const prompts = [
  {
    name: 'pre_raid_planner',
    title: '全维度战前与下一步作战规划（自动选图 + 配装 + FIR 雷达）',
    description:
      '只需给人物等级或目标（如冲 Kappa / 冲级 / 刷商人 / 省钱跑任务），即可综合任务前置链、钥匙兑换、弹药穿甲、地图 Boss/撤离与局内留物雷达，输出完整下一步作战方案。',
    arguments: [
      { name: 'player_level', description: '人物当前等级（1-100，可省略）', required: false },
      {
        name: 'goal',
        description: '目标：balanced / kappa / leveling / trader_rep / loot / season',
        required: false,
      },
      { name: 'map', description: '指定地图（省略则自动推荐最优出击地图）', required: false },
      { name: 'playstyle', description: '风格：solo / squad / budget / boss_hunt', required: false },
      { name: 'mode', description: '游戏模式：pve（默认）/ pvp / pvps', required: false },
      { name: 'completed_tasks', description: '可选，逗号分隔已完成任务名/ID', required: false },
    ],
  },
  {
    name: 'raid_prep_brief',
    title: '进图作战简报（含 Mermaid 路线图与钥匙清单）',
    description:
      '按地图汇总当前模式任务、必带钥匙、标记道具、Boss 刷新率与 PMC 撤离点，输出可直接照着打的可视化简报。',
    arguments: [
      { name: 'map', description: '地图中文名或别名（如 海关 / 末路 / 森林 / 街区）', required: true },
      { name: 'mode', description: '游戏模式：pve（默认）/ pvp / pvps', required: false },
    ],
  },
  {
    name: 'loot_keep_or_sell',
    title: '局内留卖决策卡（单格价 + FIR 制造反查）',
    description: '根据当前模式跳蚤价与商人回收价、任务/藏身处 FIR 消耗和制造配方，给出直观留卖建议卡。',
    arguments: [
      { name: 'item', description: '物品名称或中文黑话（如 大灯 / 显卡 / 红卡 / 314）', required: true },
      { name: 'mode', description: '游戏模式：pve（默认）/ pvp / pvps', required: false },
    ],
  },
  {
    name: 'ammo_ballistics_chart',
    title: '弹药穿甲可视化天梯表',
    description: '对比指定口径弹药的穿甲刻度条、护甲分级、肉伤、初速与藏身处/商人获取渠道。',
    arguments: [
      {
        name: 'caliber',
        description: '弹药口径或名称（如 5.56x45 / 5.45x39 / 7.62x51 / 12/70）',
        required: true,
      },
      { name: 'mode', description: '游戏模式：pve（默认）/ pvp / pvps', required: false },
    ],
  },
  {
    name: 's2_modifier_loadout',
    title: '赛季 2 词条配点校验卡',
    description: '实时核算所选 S2 个人词条点数余额与 47 组互斥冲突，输出可视化配点建议表。',
    arguments: [
      {
        name: 'selected',
        description: '以逗号分隔的词条中英文名（如 Kappa 协议,无跳蚤市场）',
        required: false,
      },
    ],
  },
]
function valid(schema, args) {
  if (!args || typeof args !== 'object' || Array.isArray(args)) return false
  if (schema.required.some((k) => typeof args[k] !== 'string' || !args[k].trim())) return false
  return Object.entries(args).every(([k, v]) => {
    if (!Object.hasOwn(schema.properties, k)) return false
    const p = schema.properties[k]
    if (p.enum) return p.enum.includes(v)
    if (p.type === 'integer') return Number.isInteger(v) && v >= p.minimum && v <= p.maximum
    if (p.type === 'array')
      return (
        Array.isArray(v) &&
        v.length <= (p.maxItems || 12) &&
        v.every(
          (item) => typeof item === 'string' && item.trim() && item.length <= (p.items?.maxLength || 120)
        )
      )
    return typeof v === p.type && (p.type !== 'string' || v.length <= p.maxLength)
  })
}
const versions = ['2025-11-25', '2025-06-18', '2025-03-26']
export async function rpc(body, version, load, options = {}) {
  const { id, method, params } = body || {}
  const reply = (payload, status = 200, extraHeaders = {}) =>
    Response.json({ jsonrpc: '2.0', id: id ?? null, ...payload }, { status, headers: extraHeaders })
  const error = (code, message, status) => reply({ error: { code, message } }, status)
  if (version && !versions.includes(version)) return error(-32600, 'Unsupported protocol version', 400)
  if (body?.jsonrpc !== '2.0' || typeof method !== 'string') return error(-32600, 'Invalid Request', 400)
  if (id === undefined && method.startsWith('notifications/')) return new Response(null, { status: 202 })
  if (!['number', 'string'].includes(typeof id)) return error(-32600, 'Missing request ID', 400)
  if (method === 'initialize')
    return reply({
      result: {
        protocolVersion: versions.includes(params?.protocolVersion) ? params.protocolVersion : versions[0],
        capabilities: { tools: { listChanged: false }, prompts: { listChanged: false } },
        serverInfo: { name: 'tarkov-guide-e039', version: '1.6.0', title: 'Tarkov Guide e039' },
        instructions:
          '只读攻略与战前规划引擎 · e039b329-6dad-4a2f-bf70-2613209245f2。请先确认 pve / pvp / pvps 模式；当玩家询问“下一步打哪/帮我做战前规划/我 X 级怎么推进”时，优先调用 build_pre_raid_plan（可传 player_level、goal、playstyle、map、completed_tasks、active_tasks 或通过 X-TarkovTracker-Token 自动过滤），并直接结合表格、勾选清单和 Mermaid 流程图向玩家呈现清晰可执行的方案；单项查图/查弹/查留物可用 render_visual_guide 或对应只读工具（勿堆砌原始 JSON）。',
      },
    })
  if (method === 'ping') return reply({ result: {} })
  if (method === 'tools/list') return reply({ result: { tools } })
  if (method === 'prompts/list') return reply({ result: { prompts } })
  if (method === 'prompts/get') {
    const spec = prompts.find((p) => p.name === params?.name)
    const pArgs = params?.arguments && typeof params.arguments === 'object' ? params.arguments : {}
    if (!spec) return error(-32602, 'Unknown prompt')
    const pMode = shared.modes.includes(pArgs.mode) ? pArgs.mode : 'pve'
    const db = await load(pMode)
    let visual
    if (spec.name === 'pre_raid_planner') {
      const lvl = Number.parseInt(String(pArgs.player_level || ''), 10)
      const completed = pArgs.completed_tasks
        ? String(pArgs.completed_tasks)
            .split(/[,，、]/)
            .map((s) => s.trim())
            .filter(Boolean)
            .slice(0, 80)
        : undefined
      visual = buildPreRaidPlan(db, {
        mode: pMode,
        player_level: Number.isInteger(lvl) && lvl >= 1 && lvl <= 100 ? lvl : undefined,
        goal: GOALS.includes(pArgs.goal) ? pArgs.goal : 'balanced',
        playstyle: PLAYSTYLES.includes(pArgs.playstyle) ? pArgs.playstyle : 'solo',
        map: pArgs.map ? String(pArgs.map).slice(0, 80) : undefined,
        completed_tasks: completed,
      })
    } else if (spec.name === 'raid_prep_brief') {
      visual = renderVisualGuide(db, {
        topic: 'raid_brief',
        mode: pMode,
        map: String(pArgs.map || '海关').slice(0, 80),
      })
    } else if (spec.name === 'loot_keep_or_sell') {
      visual = renderVisualGuide(db, {
        topic: 'loot_card',
        mode: pMode,
        query: String(pArgs.item || '大灯').slice(0, 80),
      })
    } else if (spec.name === 'ammo_ballistics_chart') {
      visual = renderVisualGuide(db, {
        topic: 'ammo_chart',
        mode: pMode,
        caliber: String(pArgs.caliber || '5.56x45').slice(0, 80),
      })
    } else {
      const sel = String(pArgs.selected || 'Kappa 协议,无跳蚤市场')
        .split(/[,，、]/)
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 25)
      visual = renderVisualGuide(db, { topic: 's2_build', mode: 'pvps', selected: sel })
    }
    const text = visual.error
      ? `检索提示：${visual.error}`
      : `请基于以下来自 tarkov-guide-e039（模式 ${pMode.toUpperCase()}）的实时标准数据，直接以清晰可视化格式（保留表格、清单与 Mermaid 图）向玩家呈现行动指引，不要编造未列出的数字：\n\n${visual.markdown}`
    return reply({
      result: {
        description: spec.description,
        messages: [{ role: 'user', content: { type: 'text', text } }],
      },
    })
  }
  if (method !== 'tools/call') return error(-32601, 'Method not found')
  const spec = tools.find((t) => t.name === params?.name)
  const args = params?.arguments === undefined ? {} : params.arguments
  if (!spec || !valid(spec.inputSchema, args)) return error(-32602, 'Invalid tool or arguments')
  const requestedMode = args.mode || 'pve'
  let db = await load(requestedMode)
  let progressMeta = null
  const noStore = options.trackerToken ? { 'Cache-Control': 'no-store' } : {}
  if (options.trackerToken && options.fetchProgress && progressAwareTools.has(spec.name)) {
    const fetched = await options.fetchProgress(options.trackerToken, requestedMode)
    if (!fetched.ok) {
      const payload = { error: fetched.error }
      return reply(
        {
          result: {
            structuredContent: payload,
            content: [{ type: 'text', text: JSON.stringify(payload) }],
            isError: true,
          },
        },
        200,
        noStore
      )
    }
    db = applyProgress(db, fetched.progress)
    progressMeta = {
      playerLevel: db.progress.playerLevel,
      completedTasksCount: db.progress.completedTasksCount,
      completedHideoutCount: db.progress.completedHideoutCount,
      clearedItemsCount: db.progress.clearedItemsCount,
    }
  }
  const selected =
    spec.name === 'search_guides' && args.mode
      ? { ...db, guides: db.guides.filter((g) => g.modes.includes(args.mode)) }
      : db
  const rawResult =
    spec.name === 'build_pre_raid_plan'
      ? buildPreRaidPlan(selected, { ...args, mode: requestedMode })
      : spec.name === 'render_visual_guide'
        ? renderVisualGuide(selected, { ...args, mode: requestedMode })
        : shared.query(selected, spec.name, args)
  const result =
    progressMeta && !rawResult.error ? { ...rawResult, progressApplied: progressMeta } : rawResult
  const textOut =
    (spec.name === 'render_visual_guide' || spec.name === 'build_pre_raid_plan') && result.markdown
      ? result.markdown
      : JSON.stringify(result)
  return reply(
    {
      result: {
        structuredContent: result,
        content: [{ type: 'text', text: textOut }],
        isError: !!result.error,
      },
    },
    200,
    noStore
  )
}
