const store = require('../../store')
const { search } = require('../../generated/query')
const config = require('../../config')
const modes = ['pve', 'pvp', 'pvps']
const kinds = ['tasks', 'items', 'hideout', 'guides']
const usages = ['', 'task', 'hideout', 'collector']
Page({
  data: {
    modes: ['PvE', 'PvP', 'PvPS'],
    tabs: ['任务', '留物', '藏身处', '攻略'],
    mode: 0,
    tab: 0,
    query: '',
    kappa: false,
    season: false,
    fir: false,
    usage: 0,
    usages: ['全部用途', '任务', '藏身处', '收藏家'],
    rows: [],
    total: 0,
    ai: false,
  },
  onLoad() {
    this.render()
    if (getApp().globalData.cloudReady) {
      this.setData({ ai: config.ENABLE_AI_QA })
      store
        .refresh()
        .then((changed) => {
          if (changed) this.render()
        })
        .catch(() => {})
    }
  },
  render() {
    const d = this.data
    const db = store.load(modes[d.mode])
    this.matches = search(db, kinds[d.tab], {
      query: d.query,
      kappa_only: d.kappa,
      season_only: d.mode === 2 && d.season,
      fir_only: d.fir,
      usage: usages[d.usage],
    })
    this.setData({ total: this.matches.length, version: db.manifest.gameVersion })
    this.more(0)
  },
  more(start) {
    const rows = this.matches.slice(start, start + 25).map((r) => ({
      id: r.id,
      name: r.name || r.title,
      meta: r.trader
        ? r.trader +
          (r.level ? ' · Lv.' + r.level : '') +
          (r.kappa ? ' · Kappa' : '') +
          (r.season ? ' · 赛季' : '')
        : r.sections
          ? '攻略 · ' + r.version
          : r.uses
            ? r.fir
              ? '有 FIR 用途'
              : '留物'
            : r.levels.length + ' 个等级',
    }))
    this.setData({ rows: start ? this.data.rows.concat(rows) : rows })
  },
  onReachBottom() {
    if (this.data.rows.length < this.data.total) this.more(this.data.rows.length)
  },
  change(e) {
    const { field, index } = e.currentTarget.dataset
    this.setData({ [field]: Number(index), query: '', season: false })
    this.render()
  },
  input(e) {
    const field = e.currentTarget.dataset.field
    this.setData({ [field]: field === 'usage' ? Number(e.detail.value) : e.detail.value })
    this.render()
  },
  open(e) {
    wx.navigateTo({
      url:
        '/pages/detail/index?mode=' +
        modes[this.data.mode] +
        '&kind=' +
        kinds[this.data.tab] +
        '&id=' +
        encodeURIComponent(e.currentTarget.dataset.id),
    })
  },
  ask() {
    if (this.data.ai) wx.navigateTo({ url: '/pages/qa/index?mode=' + modes[this.data.mode] })
  },
})
