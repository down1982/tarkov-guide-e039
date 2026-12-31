import shared from '../../../shared/query.js'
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
  tool('search_tasks', '按关键词或商人查询任务', {
    mode,
    query: string,
    trader: string,
    kappa_only: boolean,
    season_only: boolean,
    ...paging,
  }),
  tool('get_task_detail', '按 ID 或名称查前置链、后续、目标和物品', { mode, task_id_or_name: string }, [
    'task_id_or_name',
  ]),
  tool('search_items', '查留物及每个用途的 FIR 条件', {
    mode,
    query: string,
    fir_only: boolean,
    usage: { type: 'string', enum: ['task', 'hideout', 'collector'] },
    ...paging,
  }),
  tool('get_hideout_requirements', '查设施各等级材料及前置设施', {
    mode,
    station: string,
    level: { type: 'integer', minimum: 1, maximum: 100 },
    ...paging,
  }),
  tool('search_guides', '查机制与版本攻略', { mode, query: string, tag: string, ...paging }),
]
function valid(schema, args) {
  if (!args || typeof args !== 'object' || Array.isArray(args)) return false
  if (schema.required.some((k) => typeof args[k] !== 'string' || !args[k].trim())) return false
  return Object.entries(args).every(([k, v]) => {
    if (!Object.hasOwn(schema.properties, k)) return false
    const p = schema.properties[k]
    if (p.enum) return p.enum.includes(v)
    if (p.type === 'integer') return Number.isInteger(v) && v >= p.minimum && v <= p.maximum
    return typeof v === p.type && (p.type !== 'string' || v.length <= p.maxLength)
  })
}
const versions = ['2025-11-25', '2025-06-18', '2025-03-26']
export async function rpc(body, version, load) {
  const { id, method, params } = body || {}
  const reply = (payload, status = 200) =>
    Response.json({ jsonrpc: '2.0', id: id ?? null, ...payload }, { status })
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
        serverInfo: { name: 'tarkov-guide-e039', version: '1.0.0', title: 'Tarkov Guide e039' },
        instructions: '只读攻略数据 · e039b329-6dad-4a2f-bf70-2613209245f2。请先选择 pve、pvp 或 pvps 模式。',
      },
    })
  if (method === 'ping') return reply({ result: {} })
  if (method === 'tools/list') return reply({ result: { tools } })
  if (method !== 'tools/call') return error(-32601, 'Method not found')
  const spec = tools.find((t) => t.name === params?.name)
  const args = params?.arguments === undefined ? {} : params.arguments
  if (!spec || !valid(spec.inputSchema, args)) return error(-32602, 'Invalid tool or arguments')
  const db = await load(args.mode || 'pve')
  const selected =
    spec.name === 'search_guides' && args.mode
      ? { ...db, guides: db.guides.filter((g) => g.modes.includes(args.mode)) }
      : db
  const result = shared.query(selected, spec.name, args)
  return reply({
    result: {
      structuredContent: result,
      content: [{ type: 'text', text: JSON.stringify(result) }],
      isError: !!result.error,
    },
  })
}
