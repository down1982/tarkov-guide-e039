const store = require('../../store')
const config = require('../../config')
const { evaluateModifiers, randomizeModifiers } = require('../../generated/query')
const modes = ['pve', 'pvp', 'pvps']
const modFilterValues = ['all', 'positive', 'negative', 'global']

Page({
  data: {
    modes: ['PvE', 'PvP', 'PvPS'],
    mode: 0,
    subTab: 0,
    version: '1.4',
    ai: false,
    query: '',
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
    progressTasks: 0,
    progressHideout: 0,
    progressCleared: 0,
    jsonInput: '',
    jsonMsg: '',
  },
  onLoad(opts) {
    if (opts && opts.sel) {
      const ids = decodeURIComponent(opts.sel).split(',').filter(Boolean).slice(0, 25)
      if (ids.length) this.setData({ modSelected: ids })
    }
    this.syncState()
  },
  onShow() {
    this.syncState()
  },
  syncState() {
    const modeIdx = Math.max(0, modes.indexOf(store.getMode()))
    const ai = Boolean(config.ENABLE_AI_QA && getApp().globalData.cloudReady)
    this.setData({ mode: modeIdx, ai })
    this.render()
  },
  render() {
    const d = this.data
    const modeKey = modes[d.mode]
    const db = store.load(modeKey)
    const prog = db.progress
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
      progressTasks: prog ? prog.completedTasksCount : 0,
      progressHideout: prog ? prog.completedHideoutCount : 0,
      progressCleared: prog ? prog.clearedItemsCount : 0,
    })
  },
  changeMode(e) {
    const idx = Number(e.currentTarget.dataset.index)
    store.setMode(modes[idx])
    this.setData({ mode: idx, jsonMsg: '' })
    this.render()
  },
  changeSubTab(e) {
    this.setData({ subTab: Number(e.currentTarget.dataset.index) })
  },
  input(e) {
    const field = e.currentTarget.dataset.field
    const val = field === 'modTypeIndex' ? Number(e.detail.value) : e.detail.value
    this.setData({ [field]: val })
    if (field !== 'jsonInput') this.render()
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
  importJson() {
    const res = store.importProgressJson(modes[this.data.mode], this.data.jsonInput)
    if (!res.ok) {
      this.setData({ jsonMsg: res.error })
      return
    }
    const p = res.progress
    this.setData({
      jsonInput: '',
      jsonMsg: p
        ? `本地导入成功：已隐藏 ${p.completedTasksCount} 任务、${p.completedHideoutCount} 藏身处等级，清空 ${p.clearedItemsCount} 件留物需求。`
        : '已更新本地进度。',
    })
    this.render()
  },
  clearProg() {
    store.clearProgress(modes[this.data.mode])
    this.setData({ jsonMsg: '已清空当前模式的本地进度记录。' })
    this.render()
  },
  openQa() {
    if (!this.data.ai) return
    wx.navigateTo({ url: '/sub/pages/qa/index?mode=' + modes[this.data.mode] })
  },
  onShareAppMessage() {
    const d = this.data
    if (d.subTab === 0 && d.modSelected.length) {
      return {
        title: `S2 赛季词条配点（余额 ${d.modBalanceText} · ${d.modStatus}）`,
        path: '/pages/season/index?sel=' + encodeURIComponent(d.modSelected.join(',')),
      }
    }
    return {
      title: '塔科夫 1.4.0 赛季 2 词条互斥配点器',
      path: '/pages/season/index',
    }
  },
})
