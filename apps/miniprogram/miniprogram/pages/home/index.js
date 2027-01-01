const store = require('../../store')
const { search, keepAdvice } = require('../../generated/query')
const config = require('../../config')
const modes = ['pve', 'pvp', 'pvps']
const kinds = ['tasks', 'items', 'hideout', 'guides']
const usages = ['', 'task', 'hideout', 'collector']

function fmtShortRub(value) {
  if (!value) return ''
  if (value >= 1000000) return (value / 1000000).toFixed(1) + 'M/格'
  if (value >= 1000) return Math.round(value / 1000) + 'k/格'
  return value + '/格'
}

Page({
  data: {
    modes: ['PvE', 'PvP', 'PvPS'],
    tabs: ['任务', '留物', '藏身处', '攻略'],
    mode: 0,
    tab: 0,
    query: '',
    maps: ['全部地图'],
    mapIndex: 0,
    traders: ['全部商人'],
    traderIndex: 0,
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
    this.syncFilters()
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
  syncFilters() {
    const db = store.load(modes[this.data.mode])
    const maps = ['全部地图'].concat(
      Array.from(new Set(db.tasks.flatMap((t) => t.maps || []))).sort((a, b) => a.localeCompare(b, 'zh-CN'))
    )
    const traders = ['全部商人'].concat(Array.from(new Set(db.tasks.map((t) => t.trader).filter(Boolean))))
    this.setData({ maps, traders, mapIndex: 0, traderIndex: 0 })
  },
  render() {
    const d = this.data
    const db = store.load(modes[d.mode])
    this.matches = search(db, kinds[d.tab], {
      query: d.query,
      map: d.tab === 0 && d.mapIndex > 0 ? d.maps[d.mapIndex] : '',
      trader: d.tab === 0 && d.traderIndex > 0 ? d.traders[d.traderIndex] : '',
      kappa_only: d.kappa,
      season_only: d.mode === 2 && d.season,
      fir_only: d.fir,
      usage: usages[d.usage],
    })
    this.setData({ total: this.matches.length, version: db.manifest.gameVersion })
    this.more(0)
  },
  more(start) {
    const rows = this.matches.slice(start, start + 25).map((r) => {
      if (r.trader && r.objectives) {
        const mapLabel = r.maps && r.maps.length ? ' · ' + r.maps[0] + (r.maps.length > 1 ? '+' : '') : ''
        return {
          id: r.id,
          name: r.name,
          meta: r.trader + (r.level ? ' · Lv.' + r.level : '') + mapLabel,
          tag: r.kappa ? 'Kappa 必需' : r.season ? '赛季专属' : '',
          tagTone: r.kappa ? 'badge-gold' : 'badge-indigo',
        }
      }
      if (r.sections) {
        return {
          id: r.id,
          name: r.title,
          meta: '机制攻略 · ' + r.version,
          tag: (r.tags || []).slice(0, 2).join(' · '),
          tagTone: 'badge-gold',
        }
      }
      if (r.uses) {
        const adv = keepAdvice(r)
        const rate = fmtShortRub(adv.fleaPerSlot || adv.traderPerSlot)
        return {
          id: r.id,
          name: r.name,
          meta: [r.short, adv.slots + ' 格', rate].filter(Boolean).join(' · '),
          tag: adv.verdict,
          tagTone: adv.priority === 'critical' ? 'badge-gold' : adv.priority === 'high' ? 'badge-green' : '',
        }
      }
      return {
        id: r.id,
        name: r.name,
        meta: r.levels.length + ' 个升级等级',
        tag: '',
        tagTone: '',
      }
    })
    this.setData({ rows: start ? this.data.rows.concat(rows) : rows })
  },
  onReachBottom() {
    if (this.data.rows.length < this.data.total) this.more(this.data.rows.length)
  },
  change(e) {
    const { field, index } = e.currentTarget.dataset
    this.setData({ [field]: Number(index), query: '', season: false })
    if (field === 'mode') this.syncFilters()
    this.render()
  },
  input(e) {
    const field = e.currentTarget.dataset.field
    const numeric = ['usage', 'mapIndex', 'traderIndex'].includes(field)
    this.setData({ [field]: numeric ? Number(e.detail.value) : e.detail.value })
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
