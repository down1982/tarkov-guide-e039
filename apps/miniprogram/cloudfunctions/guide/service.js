const { prompt, clip } = require('./context')
const { modes, query } = require('./query')
const models = ['deepseek-v4.1-flash-1214', 'hy4-flash', 'hy4']
const tools = [
  'search_tasks',
  'search_items',
  'get_task_detail',
  'get_hideout_requirements',
  'search_guides',
  'plan_map_route',
  'get_s2_modifiers',
]

function createGuide(cloud, env) {
  const cache = new Map()
  return async (event, context) => {
    const caller = cloud.getWXContext()
    if (!env.WX_APP_ID || caller.APPID !== env.WX_APP_ID || !caller.OPENID || caller.SOURCE !== 'wx_client')
      return { error: '仅支持本小程序直接调用' }
    const { action, mode = 'pve' } = event
    if (!modes.includes(mode) || !['cards', 'search', 'ask'].includes(action)) return { error: '参数无效' }
    if (action === 'ask' && (env.ENABLE_AI_QA !== 'true' || !models.includes(env.AI_MODEL)))
      return { error: '问答未开放' }
    if (action === 'ask' && (typeof event.question !== 'string' || event.question.length > 300))
      return { error: '问题过长或无效' }
    try {
      const { data } = await cloud.database().collection('guide_releases').doc('current').get()
      const { guides, manifest, files } = data
      if (action === 'cards') {
        const hashes = event.hashes || {}
        const changed = guides.filter(
          (g) => hashes[g.id] !== manifest.guides.find((m) => m.id === g.id).versionHash
        )
        return { version: manifest.version, syncedAt: manifest.syncedAt, meta: manifest.guides, changed }
      }
      if (cache.get(mode)?.version !== manifest.version) {
        const { fileContent } = await cloud.downloadFile({ fileID: files[mode] })
        const db = JSON.parse(fileContent.toString('utf8'))
        if (db.manifest.version !== manifest.version) throw Error('Snapshot mismatch')
        db.guides = guides.filter((g) => g.modes.includes(mode))
        cache.set(mode, { version: manifest.version, db })
      }
      const { db } = cache.get(mode)
      if (action === 'search') {
        if (
          !tools.includes(event.tool) ||
          (event.query !== undefined && (typeof event.query !== 'string' || event.query.length > 120))
        )
          return { error: '查询无效' }
        const q = typeof event.query === 'string' ? event.query : ''
        return query(db, event.tool, {
          query: q,
          map: event.map || (event.tool === 'plan_map_route' ? q : undefined),
          filter_type: event.filter_type,
          selected: Array.isArray(event.selected) ? event.selected.slice(0, 25) : undefined,
          station: q,
          task_id_or_name: q,
          fir_only: event.fir_only === true,
          kappa_only: event.kappa_only === true,
          limit: 10,
        })
      }
      const rag = prompt(db, event.question, mode)
      if (!rag || Buffer.byteLength(JSON.stringify(rag.messages)) > 6000)
        return { error: '请输入本模式的具体任务、物品或机制名称' }
      // Always propagate the invocation's authenticated user, never reuse an admin AI client.
      const scoped = cloud.createNewInstance({ env: cloud.DYNAMIC_CURRENT_ENV, user: { event, context } })
      const model = scoped.ai().createModel('cloudbase')
      const result = await model.generateText({
        model: env.AI_MODEL,
        messages: rag.messages,
        max_tokens: 700,
      })
      if (!result.text) return { error: '暂无回答' }
      return { text: clip(result.text, 6000), sources: rag.sources }
    } catch {
      return { error: '云端暂不可用，请使用本地查表' }
    }
  }
}
module.exports = { createGuide }
