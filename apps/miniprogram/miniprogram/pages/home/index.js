const store = require('../../store')
const {
  search,
  keepAdvice,
  evaluateModifiers,
  randomizeModifiers,
  searchAmmo,
  getMapInfo,
} = require('../../generated/query')
const config = require('../../config')
const modes = ['pve', 'pvp', 'pvps']
const kinds = ['tasks', 'items', 'hideout', 'guides', 'modifiers', 'ammo', 'maps']
const usages = ['', 'task', 'hideout', 'collector', 'key', 'loot']
const modFilterValues = ['all', 'positive', 'negative', 'global']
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
    tabs: ['任务', '留物', '藏身处', '攻略', '词条', '弹药', '地图'],
    mode: 0,
    tab: 0,
    query: '',
    maps: ['全部地图'],
    mapIndex: 0,
    traders: ['全部商人'],
    traderIndex: 0,
    calibers: ['全部口径'],
    caliberIndex: 0,
    minPens: ['全部穿甲', '穿甲≥30', '穿甲≥40', '穿甲≥50', '穿甲≥60'],
    minPenIndex: 0,
    kappa: false,
    season: false,
    fir: false,
    usage: 0,
    usages: ['全部用途', '任务', '藏身处', '收藏家', '任务钥匙', '高价/装备'],
    modTypes: ['全部词条', '正面 (31)', '负面 (25)', '全局 (6)'],
    modTypeIndex: 0,
    modSelected: [],
    modBalance: 0,
    modBalanceText: '0',
    modSpent: 0,
    modGained: 0,
    modSelectedCount: 0,
    modValid: true,
    modStatus: '配点合法',
    modGlobals: [],
    modPersonals: [],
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
    const calibers = ['全部口径'].concat(
      Array.from(new Set((db.ammo || []).map((a) => a.caliber).filter(Boolean))).sort((a, b) =>
        a.localeCompare(b, 'en')
      )
    )
    this.setData({ maps, traders, calibers, mapIndex: 0, traderIndex: 0, caliberIndex: 0 })
  },
  renderModifiers(db) {
    const d = this.data
    const res = evaluateModifiers(db, {
      filter_type: modFilterValues[d.modTypeIndex] || 'all',
      query: d.query,
      selected: d.modSelected,
    })
    const v = res.validation
    const selectedSet = new Set(d.modSelected)
    const modPersonals = (res.personal || []).map((p) => {
      const selected = selectedSet.has(p.id)
      const blockers = v.blockedBy[p.id] || []
      return {
        id: p.id,
        name: p.name,
        description: p.description,
        type: p.type,
        pointsText: (p.points > 0 ? '+' : '') + p.points,
        selected,
        blocked: !selected && blockers.length > 0,
        blockedText: blockers.join('、'),
        exclText: (p.exclusiveNames || []).join('、'),
      }
    })
    const modStatus = v.conflicts.length
      ? '存在冲突'
      : v.balance < 0
        ? '还差 +' + -v.balance + ' 点'
        : '配点合法'
    this.setData({
      version: db.manifest.gameVersion,
      modBalance: v.balance,
      modBalanceText: v.balance > 0 ? '+' + v.balance : String(v.balance),
      modSpent: v.spent,
      modGained: v.gained,
      modSelectedCount: v.selected.length,
      modValid: v.valid,
      modStatus,
      modGlobals: res.global || [],
      modPersonals,
    })
  },
  render() {
    const d = this.data
    const db = store.load(modes[d.mode])
    if (d.tab === 4) {
      this.renderModifiers(db)
      return
    }
    if (d.tab === 5) {
      this.matches = searchAmmo(db, {
        query: d.query,
        caliber: d.caliberIndex > 0 ? d.calibers[d.caliberIndex] : '',
        min_pen: minPenValues[d.minPenIndex] || 0,
        limit: 300,
      }).results
    } else if (d.tab === 6) {
      const q = (d.query || '').trim()
      if (!q) {
        this.matches = db.maps || []
      } else {
        const seen = new Set()
        const combined = []
        for (const m of [...getMapInfo(db, { map: q }).results, ...getMapInfo(db, { boss: q }).results]) {
          if (!seen.has(m.id)) {
            seen.add(m.id)
            combined.push(m)
          }
        }
        this.matches = combined
      }
    } else {
      this.matches = search(db, kinds[d.tab], {
        query: d.query,
        map: d.tab === 0 && d.mapIndex > 0 ? d.maps[d.mapIndex] : '',
        trader: d.tab === 0 && d.traderIndex > 0 ? d.traders[d.traderIndex] : '',
        kappa_only: d.kappa,
        season_only: d.mode === 2 && d.season,
        fir_only: d.fir,
        usage: usages[d.usage],
      })
    }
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
      if (typeof r.pen === 'number' && r.caliber) {
        const dmg = r.pellets ? r.dmg + '×' + r.pellets : String(r.dmg)
        return {
          id: r.id,
          name: r.name,
          meta: r.caliber + ' · 肉伤 ' + dmg + ' · ' + r.speed + 'm/s',
          tag: '穿甲 ' + r.pen + ' · ' + r.armorClass,
          tagTone: r.pen >= 50 ? 'badge-gold' : r.pen >= 40 ? 'badge-green' : '',
        }
      }
      if (r.extracts && r.bosses) {
        const top = r.bosses[0]
        return {
          id: r.id,
          name: r.name,
          meta: r.duration + ' 分钟 · ' + r.players + ' 人 · 撤离点 ' + r.extracts.length,
          tag: top ? top.name + ' ' + top.chance + '%' : '',
          tagTone: top && top.chance >= 100 ? 'badge-rose' : 'badge-gold',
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
    if (this.data.tab !== 4 && this.data.rows.length < this.data.total) this.more(this.data.rows.length)
  },
  toggleMod(e) {
    const id = e.currentTarget.dataset.id
    const cur = this.data.modSelected.slice()
    const idx = cur.indexOf(id)
    if (idx >= 0) {
      cur.splice(idx, 1)
    } else {
      const target = this.data.modPersonals.find((p) => p.id === id)
      if (!target || target.blocked) return
      cur.push(id)
    }
    this.setData({ modSelected: cur })
    this.render()
  },
  randomMod() {
    const db = store.load(modes[this.data.mode])
    this.setData({ modSelected: randomizeModifiers(db) })
    this.render()
  },
  clearMod() {
    this.setData({ modSelected: [] })
    this.render()
  },
  change(e) {
    const { field, index } = e.currentTarget.dataset
    this.setData({ [field]: Number(index), query: '', season: false })
    if (field === 'mode') this.syncFilters()
    this.render()
  },
  input(e) {
    const field = e.currentTarget.dataset.field
    const numeric = [
      'usage',
      'mapIndex',
      'traderIndex',
      'modTypeIndex',
      'caliberIndex',
      'minPenIndex',
    ].includes(field)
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
