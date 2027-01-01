const store = require('../../store')
const { search, getMapInfo, getTradersAndPrestige } = require('../../generated/query')
const modes = ['pve', 'pvp', 'pvps']

Page({
  data: {
    modes: ['PvE', 'PvP', 'PvPS'],
    mode: 0,
    subTab: 0,
    subTabs: ['地图', '藏身处', '商人', '攻略'],
    version: '1.4',
    query: '',
    prestigeCount: 0,
    rows: [],
    total: 0,
  },
  onLoad() {
    this.syncState()
  },
  onShow() {
    this.syncState()
  },
  syncState() {
    const modeIdx = Math.max(0, modes.indexOf(store.getMode()))
    if (modeIdx !== this.data.mode) this.setData({ mode: modeIdx })
    this.render()
  },
  render() {
    const d = this.data
    const db = store.load(modes[d.mode])
    let prestigeCount = 0
    if (d.subTab === 0) {
      const q = (d.query || '').trim()
      if (!q) {
        this.matches = db.maps || []
      } else {
        const seen = new Set()
        const out = []
        for (const m of [...getMapInfo(db, { map: q }).results, ...getMapInfo(db, { boss: q }).results]) {
          if (!seen.has(m.id)) {
            seen.add(m.id)
            out.push(m)
          }
        }
        this.matches = out
      }
    } else if (d.subTab === 1) {
      this.matches = search(db, 'hideout', { query: d.query })
    } else if (d.subTab === 2) {
      const tp = getTradersAndPrestige(db, { trader: d.query })
      this.matches = tp.traders
      prestigeCount = tp.prestige.length
    } else {
      this.matches = search(db, 'guides', { query: d.query })
    }
    this.setData({
      total: this.matches.length,
      version: db.manifest.gameVersion,
      prestigeCount,
    })
    this.more(0)
  },
  more(start) {
    const sub = this.data.subTab
    const rows = this.matches.slice(start, start + 25).map((r) => {
      if (sub === 0) {
        const top = r.bosses && r.bosses[0]
        return {
          id: r.id,
          name: r.name,
          meta: r.duration + ' 分钟 · ' + r.players + ' 人 · 撤离点 ' + r.extracts.length,
          tag: top ? top.name + ' ' + top.chance + '%' : '',
          tagTone: top && top.chance >= 100 ? 'badge-rose' : 'badge-gold',
        }
      }
      if (sub === 1) {
        return {
          id: r.id,
          name: r.name,
          meta: '剩余 ' + r.levels.length + ' 个等级可建',
          tag: r.slug,
          tagTone: '',
        }
      }
      if (sub === 2) {
        const maxLvl = r.levels && r.levels.length ? r.levels[r.levels.length - 1] : null
        return {
          id: r.id,
          name: r.name,
          meta:
            (r.levels ? r.levels.length : 0) +
            ' 档信任等级 · 货币 ' +
            r.currency +
            (maxLvl && maxLvl.playerLevel > 1 ? ' · 满级 Lv.' + maxLvl.playerLevel : ''),
          tag: maxLvl ? 'LL' + maxLvl.level : '',
          tagTone: maxLvl && maxLvl.level >= 4 ? 'badge-gold' : '',
        }
      }
      return {
        id: r.id,
        name: r.title,
        meta: '机制攻略 · ' + r.version,
        tag: (r.tags || []).slice(0, 2).join(' · '),
        tagTone: 'badge-gold',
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
    this.render()
  },
  changeSubTab(e) {
    this.setData({ subTab: Number(e.currentTarget.dataset.index), query: '' })
    this.render()
  },
  input(e) {
    this.setData({ query: e.detail.value })
    this.render()
  },
  open(e) {
    const kinds = ['maps', 'hideout', 'traders', 'guides']
    wx.navigateTo({
      url:
        '/sub/pages/detail/index?mode=' +
        modes[this.data.mode] +
        '&kind=' +
        kinds[this.data.subTab] +
        '&id=' +
        encodeURIComponent(e.currentTarget.dataset.id),
    })
  },
  openPrestige() {
    wx.navigateTo({
      url: '/sub/pages/detail/index?mode=' + modes[this.data.mode] + '&kind=prestige&id=all',
    })
  },
  onShareAppMessage() {
    return {
      title: `塔科夫 ${this.data.modes[this.data.mode]} · ${this.data.subTabs[this.data.subTab]}情报速查`,
      path: '/pages/intel/index',
    }
  },
})
