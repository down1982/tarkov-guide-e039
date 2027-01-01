// packages/shared/progress.js
var TOKEN_PREFIX_MODE = { PVE: "pve", PVP: "pvp", SZN: "pvps" };
var TOKEN_RE = /^(PVP|PVE|SZN)_[A-Za-z0-9_-]{8,128}$/;
function parseTokenMode(token) {
  if (typeof token !== "string") return null;
  const m = TOKEN_RE.exec(token.trim());
  return m ? TOKEN_PREFIX_MODE[m[1]] : null;
}
function cleanIds(list, max) {
  if (!Array.isArray(list)) return [];
  const out = /* @__PURE__ */ new Set();
  for (const raw of list) {
    if (typeof raw !== "string") continue;
    const v = raw.trim();
    if (!v || v.length > 80) continue;
    out.add(v);
    if (out.size >= max) break;
  }
  return [...out].sort();
}
function normalizeProgress(payload, fallbackMode = null) {
  var _a;
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return null;
  const src = payload.data && typeof payload.data === "object" && !Array.isArray(payload.data) ? payload.data : payload;
  const completedTasks = /* @__PURE__ */ new Set();
  const activeTasks = /* @__PURE__ */ new Set();
  const completedHideout = /* @__PURE__ */ new Set();
  if (Array.isArray(src.tasksProgress)) {
    for (const entry of src.tasksProgress) {
      if (!entry || typeof entry.id !== "string") continue;
      if (entry.complete === true || entry.invalid === true) completedTasks.add(entry.id.trim());
      else if (entry.active === true) activeTasks.add(entry.id.trim());
    }
  }
  if (Array.isArray(src.hideoutModulesProgress)) {
    for (const entry of src.hideoutModulesProgress) {
      if (!entry || typeof entry.id !== "string") continue;
      if (entry.complete === true) completedHideout.add(entry.id.trim());
    }
  }
  if (src.tasks && typeof src.tasks === "object" && !Array.isArray(src.tasks)) {
    for (const [id, st] of Object.entries(src.tasks)) {
      if ((st == null ? void 0 : st.complete) === true || (st == null ? void 0 : st.invalid) === true) completedTasks.add(id.trim());
      else if ((st == null ? void 0 : st.active) === true || (st == null ? void 0 : st.started) === true) activeTasks.add(id.trim());
    }
  }
  if (src.hideout && typeof src.hideout === "object" && !Array.isArray(src.hideout)) {
    for (const [stationId, lvl] of Object.entries(src.hideout)) {
      if (!Number.isInteger(lvl) || lvl < 1) continue;
      for (let i = 1; i <= Math.min(lvl, 20); i++) completedHideout.add(stationId.trim() + "-" + i);
    }
  }
  for (const id of cleanIds(src.completedTaskIds, 2e3)) completedTasks.add(id);
  for (const id of cleanIds(src.activeTaskIds, 500)) if (!completedTasks.has(id)) activeTasks.add(id);
  for (const key of cleanIds(src.completedHideoutKeys, 500)) completedHideout.add(key);
  const levelRaw = (_a = src.playerLevel) != null ? _a : src.level;
  const playerLevel = Number.isInteger(levelRaw) && levelRaw >= 1 && levelRaw <= 100 ? levelRaw : null;
  const hasRecognizedField = Array.isArray(src.tasksProgress) || Array.isArray(src.hideoutModulesProgress) || Array.isArray(src.completedTaskIds) || Array.isArray(src.completedHideoutKeys) || src.tasks && typeof src.tasks === "object" || src.hideout && typeof src.hideout === "object";
  if (!hasRecognizedField) return null;
  return {
    mode: ["pve", "pvp", "pvps"].includes(src.mode) ? src.mode : fallbackMode,
    playerLevel,
    completedTaskIds: [...completedTasks].slice(0, 2e3).sort(),
    activeTaskIds: [...activeTasks].filter((id) => !completedTasks.has(id)).slice(0, 500).sort(),
    completedHideoutKeys: [...completedHideout].slice(0, 500).sort()
  };
}
function applyProgress(db, rawProgress) {
  if (!rawProgress) return db;
  const progress = Array.isArray(rawProgress.completedTaskIds) && Array.isArray(rawProgress.completedHideoutKeys) ? rawProgress : normalizeProgress(rawProgress);
  if (!progress) return db;
  const doneTasks = new Set(progress.completedTaskIds);
  const doneHideout = new Set(progress.completedHideoutKeys);
  const tasks = db.tasks.filter((t) => !doneTasks.has(t.id));
  const hideout = db.hideout.map((s) => ({
    ...s,
    levels: s.levels.filter((l) => !doneHideout.has(s.id + "-" + l.level))
  })).filter((s) => s.levels.length > 0);
  let clearedItemsCount = 0;
  const items = db.items.map((item) => {
    const remaining = item.uses.filter(
      (u) => u.usage === "hideout" ? !doneHideout.has(u.id + "-" + u.level) : !doneTasks.has(u.id)
    );
    const cleared = item.uses.length - remaining.length;
    if (cleared === 0) return item;
    if (remaining.length === 0) clearedItemsCount++;
    return {
      ...item,
      fir: remaining.some((u) => u.fir),
      uses: remaining,
      completedUses: cleared,
      allNeedsDone: remaining.length === 0
    };
  });
  return {
    ...db,
    _allTasks: db._allTasks || db.tasks,
    tasks,
    items,
    hideout,
    progress: {
      playerLevel: progress.playerLevel,
      completedTasksCount: db.tasks.length - tasks.length,
      completedHideoutCount: doneHideout.size,
      clearedItemsCount,
      activeTaskIds: progress.activeTaskIds
    }
  };
}
module.exports = { parseTokenMode, normalizeProgress, applyProgress };
