const store = require('../../../store')
const loadRecipes = require('../../generated/recipes')
const { buildPreRaidPlan } = require('../../generated/planner')

const goalOpts = ['balanced', 'kappa', 'leveling', 'trader_rep', 'loot']
const goalLabels = ['综合效率', '冲 Kappa', '快速冲级', '刷商人', '搜刮留物']
const styleOpts = ['solo', 'squad', 'budget', 'boss_hunt']
const styleLabels = ['独狼稳健', '组队清图', '低配省钱', '冲点打Boss']

Page({
  data: {
    mode: 'pve',
    mapName: '',
    goalLabels,
    goalIndex: 0,
    styleLabels,
    styleIndex: 0,
    summary: '',
    brief: null,
    bossText: '',
    extractText: '',
    transitText: '',
    requiredKeys: [],
    bringItems: [],
    ammoGuidance: '',
    ammoList: [],
    lootRadar: [],
    tasks: [],
  },
  onLoad(opts) {
    const mode = ['pve', 'pvp', 'pvps'].includes(opts.mode) ? opts.mode : store.getMode()
    const mapName = opts.map ? decodeURIComponent(opts.map) : ''
    const trader = opts.trader ? decodeURIComponent(opts.trader) : ''
    const kappa = opts.kappa === '1'
    const season = opts.season === '1'
    if (!mapName) return wx.navigateBack()
    this.opts = { mode, mapName, trader, kappa, season }
    this.setData({ goalIndex: kappa ? 1 : 0 })
    this.render()
  },
  onShow() {
    if (this.opts) this.render()
  },
  pickOpt(e) {
    const field = e.currentTarget.dataset.field
    this.setData({ [field]: Number(e.detail.value) })
    this.render()
  },
  render() {
    const { mode, mapName, trader } = this.opts
    const coreDb = store.load(mode)
    const { crafts, barters } = loadRecipes(mode)
    const fullDb = Object.assign({}, coreDb, { crafts, barters })
    const goal = goalOpts[this.data.goalIndex] || 'balanced'
    const playstyle = styleOpts[this.data.styleIndex] || 'solo'
    const plan = buildPreRaidPlan(fullDb, {
      mode,
      map: mapName,
      focus_trader: trader || undefined,
      goal,
      playstyle,
      limit: 12,
    })
    const b = plan.mapIntel
    this.setData({
      mode,
      mapName,
      summary: `已综合本地进度规划 ${plan.tasks.length} 个优先任务 · 必带 ${plan.loadout.keys.length} 把钥匙 · 推荐穿甲 ≥ ${plan.loadout.ammoAdvice.targetPen}`,
      brief: b && b.duration ? b : null,
      bossText:
        b && b.bosses.length ? b.bosses.map((x) => x.name + ' ' + x.chance + '%').join(' · ') : '无固定 Boss',
      extractText: b && b.pmcExtracts.length ? b.pmcExtracts.join(' · ') : '以局内提示为准',
      transitText: b && b.transits.length ? b.transits.join(' · ') : '',
      requiredKeys: plan.loadout.keys.map((k) => k.name + (k.barter ? '（' + k.barter + '）' : '')),
      bringItems: plan.loadout.bringItems.map((x) => x.name + ' ×' + x.count),
      ammoGuidance: plan.loadout.ammoAdvice.guidance,
      ammoList: plan.loadout.ammoAdvice.recommendations.slice(0, 4).map((a) => ({
        name: (a.short || a.name) + ' (' + a.caliber + ')',
        meta: '穿甲 ' + a.pen + ' · ' + a.armorClass + (a.craft ? ' · 可造' : a.barter ? ' · 可换' : ''),
      })),
      lootRadar: plan.lootRadar.slice(0, 5).map((x) => ({
        name: x.name,
        meta: x.reasons.join(' / ') + (x.craftShortcut ? ' · 可造:' + x.craftShortcut : ''),
      })),
      tasks: plan.tasks,
    })
  },
  openTask(e) {
    wx.navigateTo({
      url:
        '/sub/pages/detail/index?mode=' +
        this.data.mode +
        '&kind=tasks&id=' +
        encodeURIComponent(e.currentTarget.dataset.id),
    })
  },
  onShareAppMessage() {
    const d = this.data
    const q = [
      'mode=' + d.mode,
      'map=' + encodeURIComponent(d.mapName),
      this.opts.trader ? 'trader=' + encodeURIComponent(this.opts.trader) : '',
      this.opts.kappa ? 'kappa=1' : '',
      this.opts.season ? 'season=1' : '',
    ]
      .filter(Boolean)
      .join('&')
    return {
      title: `塔科夫 ${d.mapName} 战前规划（${d.requiredKeys.length} 把钥匙 · ${d.tasks.length} 任务）`,
      path: '/sub/pages/route/index?' + q,
    }
  },
})
