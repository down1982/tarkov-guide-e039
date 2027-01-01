const cloud = require('wx-server-sdk')
const snapshot = require('./snapshot')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV, timeout: 60000 })

// Management-only release. No client-selected paths, URLs or content.
exports.main = async (event) => {
  const caller = cloud.getWXContext()
  if (
    caller.OPENID ||
    caller.SOURCE?.startsWith('wx_client') ||
    !process.env.SYNC_TOKEN ||
    process.env.SYNC_TOKEN.length < 32 ||
    event?.token !== process.env.SYNC_TOKEN
  )
    return { error: '禁止访问' }
  const { manifest, guides } = snapshot('pve')
  const files = {}
  for (const mode of Object.keys(manifest.modes)) {
    const { fileID } = await cloud.uploadFile({
      cloudPath: 'e039/' + manifest.version + '/' + mode + '.json',
      fileContent: Buffer.from(JSON.stringify(snapshot(mode))),
    })
    if (!fileID) throw Error('Missing snapshot file')
    files[mode] = fileID
  }
  // Publish a single pointer only after all modes are readable.
  await cloud
    .database()
    .collection('guide_releases')
    .doc('current')
    .set({ data: { files, manifest, guides } })
  return { version: manifest.version, modes: Object.keys(files) }
}
