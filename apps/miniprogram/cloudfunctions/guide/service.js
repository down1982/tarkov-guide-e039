const { prompt, clip } = require('./context')
const { modes, query } = require('./query')
const { buildPreRaidPlan, GOALS, PLAYSTYLES } = require('./planner')
const models = ['deepseek-v4.1-flash-1214', 'hy4-flash', 'hy4']
const tools = [
  'search_tasks',
  'search_items',
  'get_task_detail',
  'get_hideout_requirements',
  'search_guides',
  'plan_map_route',
  'get_s2_modifiers',
  'get_map_info',
  'search_ammo',
  'search_crafts',
  'search_barters',
  'get_traders_and_prestige',
  'build_pre_raid_plan',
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
        const safeStr = (v) => (typeof v === 'string' && v.length <= 120 ? v : undefined)
        if (event.tool === 'build_pre_raid_plan') {
          const lvl =
            Number.isInteger(event.player_level) && event.player_level >= 1 && event.player_level <= 100
              ? event.player_level
              : undefined
          return buildPreRaidPlan(db, {
            mode,
            player_level: lvl,
            goal: GOALS.includes(event.goal) ? event.goal : 'balanced',
            playstyle: PLAYSTYLES.includes(event.playstyle) ? event.playstyle : 'solo',
            map: safeStr(event.map) || safeStr(q),
            focus_trader: safeStr(event.focus_trader),
            preferred_caliber: safeStr(event.preferred_caliber),
            completed_tasks: Array.isArray(event.completed_tasks)
              ? event.completed_tasks.slice(0, 80)
              : undefined,
            active_tasks: Array.isArray(event.active_tasks) ? event.active_tasks.slice(0, 30) : undefined,
            limit: 8,
          })
        }
        const minPen =
          Number.isInteger(event.min_pen) && event.min_pen >= 0 && event.min_pen <= 100
            ? event.min_pen
            : undefined
        return query(db, event.tool, {
          query: q,
          map:
            safeStr(event.map) || (['plan_map_route', 'get_map_info'].includes(event.tool) ? q : undefined),
          boss: safeStr(event.boss),
          caliber: safeStr(event.caliber),
          min_pen: minPen,
          trader: safeStr(event.trader) || (event.tool === 'get_traders_and_prestige' ? q : undefined),
          role: ['any', 'input', 'output'].includes(event.role) ? event.role : undefined,
          usage: ['task', 'hideout', 'collector', 'key', 'loot'].includes(event.usage)
            ? event.usage
            : undefined,
          filter_type: event.filter_type,
          selected: Array.isArray(event.selected) ? event.selected.slice(0, 25) : undefined,
          station: safeStr(event.station) || (event.tool === 'get_hideout_requirements' ? q : undefined),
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
      if (scoped.openapi && scoped.openapi.security && scoped.openapi.security.msgSecCheck) {
        const sec = await scoped.openapi.security.msgSecCheck({
          openid: caller.OPENID,
          scene: 2,
          version: 2,
          content: event.question,
        })
        if (sec && sec.result && sec.result.suggest && sec.result.suggest !== 'pass')
          return { error: '问题未通过内容安全检查，请调整表述后重试' }
      }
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
