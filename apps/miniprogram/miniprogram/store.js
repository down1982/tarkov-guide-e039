const snapshot = require('./generated/snapshot')
const storageKey = 'e039.cards.v1'
let db, mode, cards
function load(next) {
  if (!cards) {
    const base = snapshot(next)
    cards = {
      version: base.manifest.version,
      syncedAt: base.manifest.syncedAt,
      guides: base.guides,
      meta: base.manifest.guides,
    }
    try {
      const cached = wx.getStorageSync(storageKey)
      if (
        cached &&
        cached.syncedAt > cards.syncedAt &&
        Array.isArray(cached.meta) &&
        Array.isArray(cached.guides) &&
        cached.guides.every((g) => g && Array.isArray(g.sections) && Array.isArray(g.modes))
      )
        cards = cached
    } catch {}
  }
  if (mode !== next || !db) {
    mode = next
    db = snapshot(mode)
    db.guides = cards.guides.filter((g) => g.modes.includes(mode))
  }
  return db
}
async function refresh() {
  const hashes = {}
  for (const g of cards.meta) hashes[g.id] = g.versionHash
  const { result } = await wx.cloud.callFunction({ name: 'guide', data: { action: 'cards', hashes } })
  if (!result || result.error || result.syncedAt <= cards.syncedAt) return false
  const guides = result.meta.map(
    (g) => result.changed.find((c) => c.id === g.id) || cards.guides.find((c) => c.id === g.id)
  )
  if (!guides.every((g) => g && Array.isArray(g.sections) && Array.isArray(g.modes))) return false
  cards = { guides, meta: result.meta, version: result.version, syncedAt: result.syncedAt }
  db = null
  try {
    wx.setStorageSync(storageKey, cards)
  } catch {}
  return true
}
module.exports = { load, refresh }
