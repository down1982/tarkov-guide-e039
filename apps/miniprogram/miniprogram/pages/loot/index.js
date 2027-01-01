const store = require('../../store')
const { search, keepAdvice, searchAmmo } = require('../../generated/query')
const modes = ['pve', 'pvp', 'pvps']
const usages = ['', 'task', 'hideout', 'collector', 'key', 'loot']
const minPenValues = [0, 30, 40, 50, 60]

function fmtShortRub(value) {
  if (!value) return ''
  if (value >= 1000000) return (value / 1000000).toFixed(1) + 'M/格'
  if (value >= 1000) return Math.round(value / 1000) + 'k/格'
  return value + '/格'
}

Page({
  data: {
    modes: ['PvE', 'PvP', 'PvPS'],
    mode: 0,
    subTab: 0,
    version: '1.4',
    query: '',
    usages: ['全部用途', '任务', '藏身处', '收藏家', '任务钥匙', '高价/装备'],
    usage: 0,
    fir: false,
    calibers: ['全部口径'],
    caliberIndex: 0,
    minPens: ['全部穿甲', '穿甲≥30', '穿甲≥40', '穿甲≥50', '穿甲≥60'],
    minPenIndex: 0,
    rows: [],
    total: 0,
    clearedItems: 0,
  },
  onLoad() {
    this.syncState()
  },
  onShow() {
    this.syncState()
  },
  syncState() {
    const modeIdx = Math.max(0, modes.indexOf(store.getMode()))
    if (modeIdx !== this.data.mode || this.data.calibers.length <= 1) {
      this.setData({ mode: modeIdx })
      this.syncCalibers()
    }
    this.render()
  },
  syncCalibers() {
    const db = store.loadRaw(modes[this.data.mode])
    const calibers = ['全部口径'].concat(
      Array.from(new Set((db.ammo || []).map((a) => a.caliber).filter(Boolean))).sort((a, b) =>
        a.localeCompare(b, 'en')
      )
    )
    this.setData({ calibers, caliberIndex: 0 })
  },
  render() {
    const d = this.data
    const db = store.load(modes[d.mode])
    if (d.subTab === 0) {
      this.matches = search(db, 'items', {
        query: d.query,
        fir_only: d.fir,
        usage: usages[d.usage],
      })
    } else {
      this.matches = searchAmmo(db, {
        query: d.query,
        caliber: d.caliberIndex > 0 ? d.calibers[d.caliberIndex] : '',
        min_pen: minPenValues[d.minPenIndex] || 0,
        limit: 300,
      }).results
    }
    this.setData({
      total: this.matches.length,
      version: db.manifest.gameVersion,
      clearedItems: db.progress ? db.progress.clearedItemsCount : 0,
    })
    this.more(0)
  },
  more(start) {
    const isAmmo = this.data.subTab === 1
    const rows = this.matches.slice(start, start + 25).map((r) => {
      if (isAmmo) {
        const dmg = r.pellets ? r.dmg + '×' + r.pellets : String(r.dmg)
        return {
          id: r.id,
          name: r.name,
          meta: r.caliber + ' · 肉伤 ' + dmg + ' · ' + r.speed + 'm/s',
          tag: '穿甲 ' + r.pen + ' · ' + r.armorClass,
          tagTone: r.pen >= 50 ? 'badge-gold' : r.pen >= 40 ? 'badge-green' : '',
        }
      }
      const adv = keepAdvice(r)
      const rate = fmtShortRub(adv.fleaPerSlot || adv.traderPerSlot)
      const stat = r.ac ? r.ac + '级甲' : r.cap ? r.cap + '格容量' : ''
      return {
        id: r.id,
        name: r.name,
        meta: [r.short, stat, adv.slots + ' 格', rate].filter(Boolean).join(' · '),
        tag: adv.verdict,
        tagTone:
          adv.priority === 'critical'
            ? 'badge-gold'
            : adv.priority === 'high' || adv.priority === 'done'
              ? 'badge-green'
              : '',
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
    this.setData({ mode: idx })
    this.syncCalibers()
    this.render()
  },
  changeSubTab(e) {
    this.setData({ subTab: Number(e.currentTarget.dataset.index), query: '' })
    this.render()
  },
  input(e) {
    const field = e.currentTarget.dataset.field
    const numeric = ['usage', 'caliberIndex', 'minPenIndex'].includes(field)
    this.setData({ [field]: numeric ? Number(e.detail.value) : e.detail.value })
    this.render()
  },
  open(e) {
    const kind = this.data.subTab === 1 ? 'ammo' : 'items'
    wx.navigateTo({
      url:
        '/sub/pages/detail/index?mode=' +
        modes[this.data.mode] +
        '&kind=' +
        kind +
        '&id=' +
        encodeURIComponent(e.currentTarget.dataset.id),
    })
  },
  onShareAppMessage() {
    return {
      title: `塔科夫 ${this.data.modes[this.data.mode]} · ${this.data.subTab === 1 ? '弹药穿甲速查表' : '留物钥匙与单格价查表'}`,
      path: '/pages/loot/index',
    }
  },
})
