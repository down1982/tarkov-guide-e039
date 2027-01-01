import shared from '../../../shared/query.js'
import progressMod from '../../../shared/progress.js'

const { applyProgress } = progressMod
const progressAwareTools = new Set([
  'search_tasks',
  'get_task_detail',
  'search_items',
  'get_hideout_requirements',
  'plan_map_route',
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
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: 'tarkov-guide-e039', version: '1.4.0', title: 'Tarkov Guide e039' },
        instructions:
          '只读攻略数据 · e039b329-6dad-4a2f-bf70-2613209245f2。请先选择 pve、pvp 或 pvps 模式；可选传 X-TarkovTracker-Token 请求头按个人进度临时过滤已完成任务与藏身处（零落库）。',
      },
    })
  if (method === 'ping') return reply({ result: {} })
  if (method === 'tools/list') return reply({ result: { tools } })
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
  const rawResult = shared.query(selected, spec.name, args)
  const result =
    progressMeta && !rawResult.error ? { ...rawResult, progressApplied: progressMeta } : rawResult
  return reply(
    {
      result: {
        structuredContent: result,
        content: [{ type: 'text', text: JSON.stringify(result) }],
        isError: !!result.error,
      },
    },
    200,
    noStore
  )
}
