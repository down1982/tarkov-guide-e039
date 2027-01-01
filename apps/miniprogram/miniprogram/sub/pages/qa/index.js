const config = require('../../../config')
Page({
  data: {
    enabled: false,
    mode: 'pve',
    question: '',
    busy: false,
    answer: '',
    sources: '',
    samples: ['收藏家需要哪些条件？', '末路淹水地下室怎么撤离？', '大灯留还是卖？'],
  },
  onLoad({ mode }) {
    if (config.ENABLE_AI_QA && getApp().globalData.cloudReady && ['pve', 'pvp', 'pvps'].includes(mode))
      this.setData({ enabled: true, mode })
  },
  input(e) {
    this.setData({ question: e.detail.value })
  },
  pick(e) {
    this.setData({ question: e.currentTarget.dataset.text })
  },
  async ask() {
    const { enabled, busy, question, mode } = this.data
    if (!enabled || busy || !question.trim() || question.length > 300) return
    this.setData({ busy: true, answer: '', sources: '' })
    try {
      const { result } = await wx.cloud.callFunction({
        name: 'guide',
        data: { action: 'ask', mode, question },
      })
      this.setData({
        answer: result.text || result.error || '暂时无法回答',
        sources: (result.sources || []).join(' / '),
      })
    } catch {
      this.setData({ answer: '云端暂不可用，请返回使用离线查表。' })
    } finally {
      this.setData({ busy: false })
    }
  },
})
