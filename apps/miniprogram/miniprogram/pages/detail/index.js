const store = require('../../store')
const { detail } = require('../../generated/query')
const types = {
  giveItem: '上交',
  findItem: '寻找',
  plantItem: '放置',
  mark: '标记',
  buildWeapon: '改装',
  useItem: '使用',
}
const state = { complete: '完成', active: '进行中', failed: '失败' }
Page({
  data: { title: '读取中', meta: '', sections: [], links: [] },
  onLoad({ mode, kind, id }) {
    if (!['pve', 'pvp', 'pvps'].includes(mode) || !['tasks', 'items', 'hideout', 'guides'].includes(kind))
      return wx.navigateBack()
    this.mode = mode
    const db = store.load(mode)
    const row = db[kind].find((x) => x.id === decodeURIComponent(id))
    if (!row) return this.setData({ title: '该模式无此记录' })
    let meta = ''
    const sections = [],
      links = []
    if (kind === 'tasks') {
      const t = detail(db, row.id)
      meta = [
        t.trader,
        t.level ? 'Lv.' + t.level : '',
        t.kappa ? 'Kappa' : '',
        t.source ? '赛季补充 · 以游戏为准' : '',
      ]
        .filter(Boolean)
        .join(' · ')
      if (t.traders.length)
        sections.push({
          heading: '商人门槛',
          text: t.traders
            .map((r) => r.trader + (r.type === 'level' ? ' LL' : ' 声望 ') + r.op + r.value)
            .join('\n'),
        })
      sections.push({
        heading: '目标',
        text: t.objectives
          .map(
            (o) =>
              (o.optional ? '可选 · ' : '') +
              o.text +
              (o.count ? ' ×' + o.count : '') +
              (o.fir ? ' · FIR' : '')
          )
          .join('\n'),
      })
      for (const [heading, list] of [
        ['前置链', t.chain],
        ['后续', t.unlocks],
      ]) {
        for (const node of list) {
          const edge = t.requires.find((r) => r.task === node.id)
          const status = (edge && edge.status) || node.status
          links.push({
            heading,
            id: node.id,
            name: node.name + (status ? ' · ' + status.map((s) => state[s] || s).join('/') : ''),
          })
        }
      }
      if (!links.length) sections.push({ heading: '任务关联', text: '暂无前置或后续记录' })
    } else if (kind === 'items') {
      meta = '寻找与上交可能共用同一批，不要重复计算。'
      for (const u of row.uses)
        sections.push({
          heading: u.name,
          text:
            (u.level
              ? '藏身处 Lv.' + u.level
              : (u.usage === 'collector' ? '收藏家 · ' : '') + (types[u.type] || u.type)) +
            (u.count ? ' ×' + u.count : '') +
            (u.choices ? ' · 可选之一' : '') +
            (u.optional ? ' · 可选' : '') +
            (u.fir ? ' · 需要 FIR' : ''),
        })
    } else if (kind === 'hideout') {
      for (const l of row.levels)
        sections.push({
          heading: 'Lv.' + l.level,
          text:
            [
              ...l.stations.map((s) => '前置 · ' + s.name + ' Lv.' + s.level),
              ...l.materials.map((m) => m.name + ' ×' + m.count + (m.fir ? ' · FIR' : '')),
            ].join('\n') || '无需材料',
        })
    } else {
      meta = '版本 ' + row.version
      sections.push(...row.sections)
    }
    this.setData({ title: row.title || row.name, meta, sections, links })
  },
  go(e) {
    wx.redirectTo({
      url:
        '/pages/detail/index?kind=tasks&mode=' +
        this.mode +
        '&id=' +
        encodeURIComponent(e.currentTarget.dataset.id),
    })
  },
})
