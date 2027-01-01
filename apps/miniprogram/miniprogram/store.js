const snapshot = require('./generated/snapshot')
const { normalizeProgress, applyProgress } = require('./generated/progress')

const cardsKey = 'e039.cards.v1'
const modeKey = 'e039.mode.v1'
const progressKey = 'e039.progress.v1'
const modes = ['pve', 'pvp', 'pvps']

let cards
let currentMode = null
let progressMap = null
const rawCache = {}
const filteredCache = {}

function safeGet(key) {
  try {
    return wx.getStorageSync(key)
  } catch {
    return null
  }
}

function safeSet(key, val) {
  try {
    wx.setStorageSync(key, val)
  } catch {}
}

function ensureCards() {
  if (cards) return
  const base = snapshot('pve')
  cards = {
    version: base.manifest.version,
    syncedAt: base.manifest.syncedAt,
    guides: base.guides,
    meta: base.manifest.guides,
  }
  const cached = safeGet(cardsKey)
  if (
    cached &&
    cached.syncedAt > cards.syncedAt &&
    Array.isArray(cached.meta) &&
    Array.isArray(cached.guides) &&
    cached.guides.every((g) => g && Array.isArray(g.sections) && Array.isArray(g.modes))
  ) {
    cards = cached
  }
}

function ensureProgress() {
  if (progressMap) return progressMap
  const stored = safeGet(progressKey)
  progressMap = {}
  for (const m of modes) {
    const entry = stored && stored[m]
    progressMap[m] = {
      completedTaskIds: Array.isArray(entry?.completedTaskIds) ? entry.completedTaskIds.slice() : [],
      completedHideoutKeys: Array.isArray(entry?.completedHideoutKeys)
        ? entry.completedHideoutKeys.slice()
        : [],
      playerLevel: Number.isInteger(entry?.playerLevel) ? entry.playerLevel : null,
    }
  }
  return progressMap
}

function saveProgress() {
  if (progressMap) safeSet(progressKey, progressMap)
  for (const m of modes) delete filteredCache[m]
}

function getMode() {
  if (!currentMode) {
    const saved = safeGet(modeKey)
    currentMode = modes.includes(saved) ? saved : 'pve'
  }
  return currentMode
}

function setMode(next) {
  if (!modes.includes(next)) return getMode()
  currentMode = next
  safeSet(modeKey, next)
  return currentMode
}

function loadRaw(target) {
  const m = modes.includes(target) ? target : getMode()
  ensureCards()
  if (!rawCache[m]) {
    const db = snapshot(m)
    db.guides = cards.guides.filter((g) => g.modes.includes(m))
    rawCache[m] = db
  }
  return rawCache[m]
}

function getProgress(target) {
  const m = modes.includes(target) ? target : getMode()
  return ensureProgress()[m]
}

function load(target) {
  const m = modes.includes(target) ? target : getMode()
  if (filteredCache[m]) return filteredCache[m]
  const raw = loadRaw(m)
  const prog = getProgress(m)
  const hasAny = prog.completedTaskIds.length > 0 || prog.completedHideoutKeys.length > 0
  filteredCache[m] = hasAny ? applyProgress(raw, { mode: m, ...prog }) : raw
  return filteredCache[m]
}

function isTaskDone(target, taskId) {
  return getProgress(target).completedTaskIds.includes(taskId)
}

function toggleTaskDone(target, taskId) {
  const prog = getProgress(target)
  const idx = prog.completedTaskIds.indexOf(taskId)
  if (idx >= 0) prog.completedTaskIds.splice(idx, 1)
  else prog.completedTaskIds.push(taskId)
  saveProgress()
  return idx < 0
}

function isHideoutLevelDone(target, stationId, level) {
  return getProgress(target).completedHideoutKeys.includes(stationId + '-' + level)
}

function toggleHideoutLevelDone(target, stationId, level) {
  const prog = getProgress(target)
  const key = stationId + '-' + level
  const idx = prog.completedHideoutKeys.indexOf(key)
  if (idx >= 0) prog.completedHideoutKeys.splice(idx, 1)
  else prog.completedHideoutKeys.push(key)
  saveProgress()
  return idx < 0
}

function importProgressJson(target, rawText) {
  const m = modes.includes(target) ? target : getMode()
  if (!rawText || typeof rawText !== 'string') return { ok: false, error: '请先粘贴进度 JSON' }
  let parsed
  try {
    parsed = normalizeProgress(JSON.parse(rawText), m)
  } catch {
    return { ok: false, error: 'JSON 格式无效，请检查后重试' }
  }
  if (!parsed) return { ok: false, error: '未识别到 tasksProgress / hideoutModulesProgress 字段' }
  const map = ensureProgress()
  map[m] = {
    completedTaskIds: parsed.completedTaskIds,
    completedHideoutKeys: parsed.completedHideoutKeys,
    playerLevel: parsed.playerLevel,
  }
  saveProgress()
  const db = load(m)
  return { ok: true, progress: db.progress }
}

function clearProgress(target) {
  const m = modes.includes(target) ? target : getMode()
  const map = ensureProgress()
  map[m] = { completedTaskIds: [], completedHideoutKeys: [], playerLevel: null }
  saveProgress()
}

async function refresh() {
  ensureCards()
  const hashes = {}
  for (const g of cards.meta) hashes[g.id] = g.versionHash
  const { result } = await wx.cloud.callFunction({ name: 'guide', data: { action: 'cards', hashes } })
  if (!result || result.error || result.syncedAt <= cards.syncedAt) return false
  const guides = result.meta.map(
    (g) => result.changed.find((c) => c.id === g.id) || cards.guides.find((c) => c.id === g.id)
  )
  if (!guides.every((g) => g && Array.isArray(g.sections) && Array.isArray(g.modes))) return false
  cards = { guides, meta: result.meta, version: result.version, syncedAt: result.syncedAt }
  for (const m of modes) {
    delete rawCache[m]
    delete filteredCache[m]
  }
  safeSet(cardsKey, cards)
  return true
}

function resetMemory() {
  cards = null
  currentMode = null
  progressMap = null
  for (const m of modes) {
    delete rawCache[m]
    delete filteredCache[m]
  }
}

module.exports = {
  modes,
  getMode,
  setMode,
  load,
  loadRaw,
  getProgress,
  isTaskDone,
  toggleTaskDone,
  isHideoutLevelDone,
  toggleHideoutLevelDone,
  importProgressJson,
  clearProgress,
  refresh,
  resetMemory,
}
