const config = require('./config')
App({
  globalData: { cloudReady: false },
  onLaunch() {
    if (!config.ENABLE_CLOUD || !wx.cloud) return
    try {
      wx.cloud.init({ traceUser: false })
      this.globalData.cloudReady = true
    } catch {
      this.globalData.cloudReady = false
    }
  },
})
