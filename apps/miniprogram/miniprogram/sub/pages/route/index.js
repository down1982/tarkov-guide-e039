const store = require('../../../store')
const { planRoute } = require('../../../generated/query')

Page({
  data: {
    mode: 'pve',
    mapName: '',
    summary: '',
    brief: null,
    bossText: '',
    extractText: '',
    transitText: '',
    requiredKeys: [],
    bringItems: [],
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
    this.render()
  },
  onShow() {
    if (this.opts) this.render()
  },
  render() {
    const { mode, mapName, trader, kappa, season } = this.opts
    const db = store.load(mode)
    const plan = planRoute(db, {
      map: mapName,
      trader,
      kappa_only: kappa,
      season_only: mode === 'pvps' && season,
      limit: 30,
    })
    const route = plan.routes[0]
    if (!route) {
      this.setData({
        mode,
        mapName,
        summary: '当前筛选条件下该地图没有未完成任务。',
        brief: null,
        requiredKeys: [],
        bringItems: [],
        tasks: [],
      })
      return
    }
    const b = route.mapBrief
    this.setData({
      mode,
      mapName,
      summary:
        `命中 ${plan.totalMatched} 个任务（展示前 ${plan.included} 个），含 Kappa 必需 ${route.kappaCount} 个` +
        (route.seasonCount ? `、赛季专属 ${route.seasonCount} 个。` : '。'),
      brief: b,
      bossText:
        b && b.bosses.length ? b.bosses.map((x) => x.name + ' ' + x.chance + '%').join(' · ') : '无固定 Boss',
      extractText: b && b.pmcExtracts.length ? b.pmcExtracts.join(' · ') : '以局内提示为准',
      transitText: b && b.transits.length ? b.transits.join(' · ') : '',
      requiredKeys: route.requiredKeys,
      bringItems: route.bringItems,
      tasks: route.tasks,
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
      title: `塔科夫 ${d.mapName} 进图路线（${d.requiredKeys.length} 把钥匙 · ${d.tasks.length} 任务）`,
      path: '/sub/pages/route/index?' + q,
    }
  },
})
