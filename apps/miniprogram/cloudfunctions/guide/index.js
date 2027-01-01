const cloud = require('wx-server-sdk')
const { createGuide } = require('./service')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV, timeout: 60000 })
exports.main = createGuide(cloud, process.env)
