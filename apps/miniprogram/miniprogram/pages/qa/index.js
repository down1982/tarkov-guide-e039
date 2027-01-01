const config = require('../../config')
Page({
  data: { enabled: false, question: '', busy: false, answer: '', sources: '' },
  onLoad({ mode }) {
    if (config.ENABLE_AI_QA && getApp().globalData.cloudReady && ['pve', 'pvp', 'pvps'].includes(mode))
      this.setData({ enabled: true, mode })
  },
  input(e) {
    this.setData({ question: e.detail.value })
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
