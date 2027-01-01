const store = require('../../store')
const { search } = require('../../generated/query')
const modes = ['pve', 'pvp', 'pvps']

Page({
  data: {
    modes: ['PvE', 'PvP', 'PvPS'],
    mode: 0,
    version: '1.4',
    query: '',
    maps: ['全部地图'],
    mapIndex: 0,
    traders: ['全部商人'],
    traderIndex: 0,
    kappa: false,
    season: false,
    rows: [],
    total: 0,
    progressTasks: 0,
  },
  onLoad(opts) {
    if (opts && modes.includes(opts.mode)) store.setMode(opts.mode)
    this.syncState()
    if (getApp().globalData.cloudReady) {
      store
        .refresh()
        .then((changed) => {
          if (changed) this.render()
        })
        .catch(() => {})
    }
  },
  onShow() {
    this.syncState()
  },
  syncState() {
    const modeIdx = Math.max(0, modes.indexOf(store.getMode()))
    const modeChanged = modeIdx !== this.data.mode
    if (modeChanged || this.data.maps.length <= 1) {
      this.setData({ mode: modeIdx, season: modeIdx === 2 ? this.data.season : false })
      this.syncFilters()
    }
    this.render()
  },
  syncFilters() {
    const db = store.loadRaw(modes[this.data.mode])
    const maps = ['全部地图'].concat(
      Array.from(new Set(db.tasks.flatMap((t) => t.maps || []))).sort((a, b) => a.localeCompare(b, 'zh-CN'))
    )
    const traders = ['全部商人'].concat(Array.from(new Set(db.tasks.map((t) => t.trader).filter(Boolean))))
    this.setData({ maps, traders, mapIndex: 0, traderIndex: 0 })
  },
  render() {
    const d = this.data
    const modeKey = modes[d.mode]
    const db = store.load(modeKey)
    this.matches = search(db, 'tasks', {
      query: d.query,
      map: d.mapIndex > 0 ? d.maps[d.mapIndex] : '',
      trader: d.traderIndex > 0 ? d.traders[d.traderIndex] : '',
      kappa_only: d.kappa,
      season_only: d.mode === 2 && d.season,
    })
    this.setData({
      total: this.matches.length,
      version: db.manifest.gameVersion,
      progressTasks: db.progress ? db.progress.completedTasksCount : 0,
    })
    this.more(0)
  },
  more(start) {
    const rows = this.matches.slice(start, start + 25).map((r) => {
      const mapLabel = r.maps && r.maps.length ? ' · ' + r.maps[0] + (r.maps.length > 1 ? '+' : '') : ''
      return {
        id: r.id,
        name: r.name,
        meta: r.trader + (r.level ? ' · Lv.' + r.level : '') + mapLabel,
        tag: r.kappa ? 'Kappa 必需' : r.season ? '赛季专属' : r.keys && r.keys.length ? '需钥匙' : '',
        tagTone: r.kappa ? 'badge-gold' : r.season ? 'badge-indigo' : 'badge-green',
      }
    })
    this.setData({ rows: start ? this.data.rows.concat(rows) : rows })
  },
  onReachBottom() {
    if (this.data.rows.length < this.data.total) this.more(this.data.rows.length)
  },
  changeMode(e) {
    const idx = Number(e.currentTarget.dataset.index)
    store.setMode(modes[idx])
    this.setData({ mode: idx, query: '', season: false })
    this.syncFilters()
    this.render()
  },
  input(e) {
    const field = e.currentTarget.dataset.field
    const numeric = ['mapIndex', 'traderIndex'].includes(field)
    this.setData({ [field]: numeric ? Number(e.detail.value) : e.detail.value })
    this.render()
  },
  open(e) {
    wx.navigateTo({
      url:
        '/sub/pages/detail/index?mode=' +
        modes[this.data.mode] +
        '&kind=tasks&id=' +
        encodeURIComponent(e.currentTarget.dataset.id),
    })
  },
  openRoute() {
    const d = this.data
    if (d.mapIndex <= 0) return
    const q = [
      'mode=' + modes[d.mode],
      'map=' + encodeURIComponent(d.maps[d.mapIndex]),
      d.traderIndex > 0 ? 'trader=' + encodeURIComponent(d.traders[d.traderIndex]) : '',
      d.kappa ? 'kappa=1' : '',
      d.mode === 2 && d.season ? 'season=1' : '',
    ]
      .filter(Boolean)
      .join('&')
    wx.navigateTo({ url: '/sub/pages/route/index?' + q })
  },
  goProgress() {
    wx.switchTab({ url: '/pages/season/index' })
  },
  onShareAppMessage() {
    const d = this.data
    const label = d.mapIndex > 0 ? d.maps[d.mapIndex] + '任务' : '全模式任务查表'
    return {
      title: `塔科夫 ${d.modes[d.mode]} · ${label}`,
      path: '/pages/home/index?mode=' + modes[d.mode],
    }
  },
})
