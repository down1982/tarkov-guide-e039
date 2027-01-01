const store = require('../../store')
const { detail, keepAdvice } = require('../../generated/query')
const types = {
  giveItem: '上交',
  findItem: '寻找',
  plantItem: '放置',
  mark: '标记',
  buildWeapon: '改装',
  useItem: '使用',
}
const state = { complete: '完成', active: '进行中', failed: '失败' }
const fmtRub = (v) => (v ? v.toLocaleString('en-US') + ' ₽' : '—')

Page({
  data: { title: '读取中', meta: '', banner: '', badges: [], sections: [], links: [] },
  onLoad({ mode, kind, id }) {
    if (!['pve', 'pvp', 'pvps'].includes(mode) || !['tasks', 'items', 'hideout', 'guides'].includes(kind))
      return wx.navigateBack()
    this.mode = mode
    const db = store.load(mode)
    const row = db[kind].find((x) => x.id === decodeURIComponent(id))
    if (!row) return this.setData({ title: '该模式无此记录' })
    let meta = ''
    let banner = ''
    const badges = []
    const sections = []
    const links = []

    if (kind === 'tasks') {
      const t = detail(db, row.id)
      badges.push({ text: t.trader, tone: '' })
      if (t.level) badges.push({ text: 'Lv.' + t.level, tone: '' })
      for (const m of (t.maps || []).slice(0, 3)) badges.push({ text: m, tone: '' })
      if (t.kappa) badges.push({ text: 'Kappa 必需', tone: 'badge-gold' })
      if (t.season) badges.push({ text: '赛季专属', tone: 'badge-indigo' })
      if (t.source) banner = '赛季补充资料，具体条件请以游戏内任务面板为准。'
      meta = [t.trader, t.level ? 'Lv.' + t.level : '', t.kappa ? 'Kappa' : ''].filter(Boolean).join(' · ')
      if (t.keys && t.keys.length) {
        sections.push({ heading: '必带钥匙', text: t.keys.join('\n') })
      }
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
      const adv = keepAdvice(row)
      if (row.short) badges.push({ text: row.short, tone: '' })
      badges.push({ text: adv.slots + ' 格', tone: '' })
      badges.push({
        text: adv.verdict,
        tone: adv.priority === 'critical' ? 'badge-gold' : adv.priority === 'high' ? 'badge-green' : '',
      })
      if (adv.noFlea) badges.push({ text: '禁跳蚤', tone: 'badge-indigo' })
      meta = '寻找与上交可能共用同一批，不要重复计算。'
      sections.push({
        heading: '留卖建议 · ' + mode.toUpperCase(),
        text: [
          adv.sellNote,
          '跳蚤参考价：' +
            (adv.flea
              ? fmtRub(adv.flea) + '（' + fmtRub(adv.fleaPerSlot) + '/格）'
              : adv.noFlea
                ? '禁跳蚤'
                : '当前模式暂无跳蚤价'),
          adv.trader
            ? '最高回收商人：' +
              adv.trader.name +
              ' · ' +
              fmtRub(adv.trader.price) +
              '（' +
              fmtRub(adv.traderPerSlot) +
              '/格）'
            : '',
        ]
          .filter(Boolean)
          .join('\n'),
      })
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
      badges.push({ text: row.slug, tone: '' })
      badges.push({ text: row.levels.length + ' 个等级', tone: 'badge-gold' })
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
      badges.push({ text: '机制攻略 · ' + row.version, tone: 'badge-gold' })
      for (const tag of (row.tags || []).slice(0, 3)) badges.push({ text: tag, tone: '' })
      meta = '版本 ' + row.version
      sections.push(...row.sections)
    }
    this.setData({ title: row.title || row.name, meta, banner, badges, sections, links })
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
