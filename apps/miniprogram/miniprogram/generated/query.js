// packages/shared/query.js
var modes = ["pve", "pvp", "pvps"];
var mapAliases = {
  customs: "\u6D77\u5173",
  woods: "\u68EE\u6797",
  shoreline: "\u6D77\u5CB8\u7EBF",
  interchange: "\u7ACB\u4EA4\u6865",
  reserve: "\u50A8\u5907\u7AD9",
  thelab: "\u5B9E\u9A8C\u5BA4",
  lab: "\u5B9E\u9A8C\u5BA4",
  labs: "\u5B9E\u9A8C\u5BA4",
  lighthouse: "\u706F\u5854",
  streetsoftarkov: "\u5854\u79D1\u592B\u8857\u533A",
  streets: "\u5854\u79D1\u592B\u8857\u533A",
  \u8857\u533A: "\u5854\u79D1\u592B\u8857\u533A",
  groundzero: "\u4E2D\u5FC3\u533A",
  gz: "\u4E2D\u5FC3\u533A",
  \u65B0\u624B\u6751: "\u4E2D\u5FC3\u533A",
  factory: "\u5DE5\u5382",
  nightfactory: "\u591C\u95F4\u5DE5\u5382",
  thelabyrinth: "\u8FF7\u5BAB",
  labyrinth: "\u8FF7\u5BAB",
  icebreaker: "\u7834\u51B0\u8239",
  endoftheline: "\u672B\u8DEF",
  eol: "\u672B\u8DEF",
  \u6697\u5821: "\u672B\u8DEF",
  \u5730\u4E0B\u6697\u5821: "\u672B\u8DEF",
  terminal: "\u7801\u5934",
  \u5546\u573A: "\u7ACB\u4EA4\u6865",
  \u519B\u57FA: "\u50A8\u5907\u7AD9",
  \u519B\u4E8B\u57FA\u5730: "\u50A8\u5907\u7AD9",
  \u7597\u517B\u9662: "\u6D77\u5CB8\u7EBF",
  \u6C34\u5382: "\u706F\u5854"
};
var bossAliases = {
  \u4E09\u72D7: "knight",
  goons: "knight",
  \u5927\u54E5: "reshala",
  \u7537\u56E2: "reshala",
  \u4F10\u6728\u5DE5: "shturman",
  \u8001\u516D: "shturman",
  \u533B\u751Fboss: "sanitar",
  \u710A\u5DE5: "killa",
  \u5927\u9524: "tagilla",
  \u9524\u54E5: "tagilla",
  \u80D6\u5B50: "kaban",
  \u8B66\u957F: "kollontay",
  \u5BFC\u6E38: "povodyr"
};
function normalize(text) {
  return String(text || "").toLowerCase().replace(/[\s_·×\-—]/g, (c) => c === "\xD7" ? "x" : "");
}
function resolveMapFilter(input) {
  const key = normalize(input);
  if (!key) return "";
  return normalize(mapAliases[key] || input);
}
function matchesMap(maps, filter) {
  if (!filter) return true;
  if (!Array.isArray(maps) || !maps.length) return false;
  return maps.some((m) => {
    const nm = normalize(m);
    return nm === filter || nm.includes(filter) || filter.includes(nm);
  });
}
function page(rows, args = {}) {
  const offset = args.offset || 0;
  const limit = args.limit || 20;
  return { total: rows.length, offset, results: rows.slice(offset, offset + limit) };
}
function keepAdvice(item) {
  var _a;
  const slots = Math.max(1, item.slots || 1);
  const uses = item.uses || [];
  const hasCollector = uses.some((u) => u.usage === "collector");
  const hasTaskFir = uses.some((u) => u.usage === "task" && u.fir);
  const hasHideoutFir = uses.some((u) => u.usage === "hideout" && u.fir);
  const hasKey = uses.some((u) => u.usage === "key");
  const hasTask = uses.some((u) => u.usage === "task");
  const hasHideout = uses.some((u) => u.usage === "hideout");
  let verdict = "\u6309\u9700\u7559";
  let priority = "medium";
  if (!uses.length && item.allNeedsDone) {
    verdict = "\u9700\u6C42\u5DF2\u6E05 \xB7 \u53EF\u76F4\u63A5\u53D8\u73B0";
    priority = "done";
  } else if (!uses.length && item.loot) {
    verdict = "\u7EAF\u53D8\u73B0 \xB7 \u65E0\u4EFB\u52A1/\u85CF\u8EAB\u5904\u6D88\u8017";
    priority = "loot";
  } else if (hasCollector) {
    verdict = "\u5FC5\u7559 \xB7 \u6536\u85CF\u5BB6 FIR";
    priority = "critical";
  } else if (hasTaskFir) {
    verdict = "\u5EFA\u8BAE\u7559 \xB7 \u4EFB\u52A1 FIR";
    priority = "high";
  } else if (hasHideoutFir) {
    verdict = "\u5EFA\u8BAE\u7559 \xB7 \u85CF\u8EAB\u5904 FIR";
    priority = "high";
  } else if (hasKey) {
    verdict = "\u5EFA\u8BAE\u7559 \xB7 \u4EFB\u52A1\u94A5\u5319";
    priority = "high";
  } else if (hasTask && hasHideout) {
    verdict = "\u6309\u9700\u7559 \xB7 \u4EFB\u52A1/\u85CF\u8EAB\u5904";
  } else if (hasTask) {
    verdict = "\u6309\u9700\u7559 \xB7 \u4EFB\u52A1";
  } else if (hasHideout) {
    verdict = "\u6309\u9700\u7559 \xB7 \u85CF\u8EAB\u5904";
  }
  const flea = typeof item.flea === "number" && item.flea > 0 ? item.flea : null;
  const fleaPerSlot = flea ? Math.round(flea / slots) : null;
  const traderPrice = ((_a = item.trader) == null ? void 0 : _a.price) > 0 ? item.trader.price : null;
  const traderPerSlot = traderPrice ? Math.round(traderPrice / slots) : null;
  let sellChannel = "unknown";
  let sellNote = "\u6682\u65E0\u672C\u6A21\u5F0F\u53C2\u8003\u4EF7";
  if (flea && (!traderPrice || flea > traderPrice)) {
    sellChannel = "flea";
    sellNote = "\u4F59\u91CF\u4F18\u5148\u8DF3\u86A4\uFF08\u7EA6 " + flea.toLocaleString("en-US") + " \u20BD\uFF0C" + fleaPerSlot.toLocaleString("en-US") + " \u20BD/\u683C\uFF09";
  } else if (traderPrice) {
    sellChannel = "trader";
    const prefix = item.noFlea ? "\u7981\u8DF3\u86A4\uFF0C" : flea === null ? "\u672C\u6A21\u5F0F\u6682\u65E0\u8DF3\u86A4\u4EF7\uFF0C" : "";
    sellNote = prefix + "\u4F59\u91CF\u5356\u7ED9 " + item.trader.name + "\uFF08" + traderPrice.toLocaleString("en-US") + " \u20BD\uFF0C" + traderPerSlot.toLocaleString("en-US") + " \u20BD/\u683C\uFF09";
  }
  return {
    verdict,
    priority,
    slots,
    flea,
    fleaPerSlot,
    noFlea: !!item.noFlea,
    trader: item.trader || null,
    traderPerSlot,
    sellChannel,
    sellNote
  };
}
function search(db, kind, args = {}) {
  const terms = (args.query || "").trim().split(/\s+/).map(normalize).filter(Boolean);
  const mapFilter = kind === "tasks" ? resolveMapFilter(args.map) : "";
  const matches = [];
  for (const row of db[kind] || []) {
    if (kind === "tasks") {
      if (args.kappa_only && !row.kappa || args.season_only && !row.season) continue;
      if (args.trader && normalize(row.trader) !== normalize(args.trader)) continue;
      if (mapFilter && !matchesMap(row.maps, mapFilter)) continue;
      if (typeof args.max_level === "number" && row.level !== null && row.level > args.max_level) continue;
    }
    if (kind === "items") {
      if (args.usage === "loot") {
        if (!row.loot || row.uses.length > 0 || args.fir_only) continue;
      } else {
        const hasFilter = Boolean(args.fir_only || args.usage);
        const hasMatch = row.uses.some(
          (u) => (!args.fir_only || u.fir) && (!args.usage || args.usage === u.usage || args.usage === "task" && u.usage === "collector")
        );
        if (!hasMatch && (hasFilter || !row.loot && (!row.allNeedsDone || !terms.length))) continue;
      }
    }
    const title = normalize(row.name || row.title);
    const haystack = normalize(
      kind === "guides" ? [row.title, ...row.tags, ...row.sections.map((s) => s.heading + s.text)].join(" ") : (db.index[row.id] || row.name + " " + row.slug) + " " + row.id
    );
    if (kind === "guides" && args.tag && !row.tags.some((t) => normalize(t) === normalize(args.tag))) continue;
    const body = kind === "tasks" ? row.objectives.map((o) => normalize(o.text)).join(" ") : "";
    if (!terms.every((t) => haystack.includes(t) || body.includes(t))) continue;
    const score = terms.reduce(
      (n, t) => n + (title === t || normalize(row.slug) === t || row.id === t ? 100 : title.startsWith(t) ? 30 : title.includes(t) ? 20 : haystack.includes(t) ? 10 : 1),
      0
    );
    matches.push({ row, score });
  }
  return matches.sort((a, b) => b.score - a.score).map((m) => m.row);
}
function summary(t) {
  var _a, _b;
  const out = {
    id: t.id,
    name: t.name,
    level: t.level,
    trader: t.trader,
    kappa: t.kappa,
    season: t.season,
    source: t.source
  };
  if ((_a = t.maps) == null ? void 0 : _a.length) out.maps = t.maps;
  if ((_b = t.keys) == null ? void 0 : _b.length) out.keys = t.keys;
  return out;
}
function detail(db, key) {
  const exact = db.tasks.filter((t) => [t.id, t.slug, t.name].some((s) => normalize(s) === normalize(key)));
  const options = exact.length ? exact : search(db, "tasks", { query: key });
  if (options.length !== 1)
    return {
      error: options.length ? "\u540C\u540D\u6216\u591A\u6761\u5339\u914D\uFF0C\u8BF7\u7528 ID \u67E5\u8BE2" : "\u672A\u627E\u5230\u4EFB\u52A1",
      candidates: options.slice(0, 10).map(summary)
    };
  const task = options[0];
  const allTasks = db._allTasks || db.tasks;
  const byId = new Map(allTasks.map((t) => [t.id, t]));
  const seen = /* @__PURE__ */ new Set([task.id]);
  const chain = [];
  function visit(t) {
    for (const edge of t.requires) {
      const parent = byId.get(edge.task);
      if (!parent || seen.has(parent.id)) continue;
      seen.add(parent.id);
      visit(parent);
      chain.push({ ...summary(parent), requires: parent.requires });
    }
  }
  visit(task);
  const unlocks = db.tasks.filter((t) => t.requires.some((r) => r.task === task.id)).map((t) => ({
    ...summary(t),
    status: t.requires.find((r) => r.task === task.id).status
  }));
  const ids = new Set(task.objectives.flatMap((o) => o.items || []));
  const items = db.items.filter((i) => ids.has(i.id)).map((i) => ({ id: i.id, name: i.name }));
  return { ...task, chain, unlocks, items };
}
function getMapInfo(db, args = {}) {
  const rows = db.maps || [];
  const mapFilter = resolveMapFilter(args.map);
  const bossRaw = normalize(args.boss);
  const bossFilter = bossAliases[bossRaw] || bossRaw;
  const matched = rows.filter((m) => {
    if (mapFilter && !matchesMap([m.name, m.slug], mapFilter)) return false;
    if (bossFilter) {
      const hasBoss = (m.bosses || []).some((b) => normalize(b.name + " " + b.id).includes(bossFilter));
      if (!hasBoss) return false;
    }
    return true;
  });
  return { total: matched.length, results: matched };
}
function armorPenTier(pen) {
  if (pen >= 60) return "\u7A33\u7A7F 6 \u7EA7\u7532";
  if (pen >= 50) return "\u7A33\u7A7F 5 \u7EA7\u7532";
  if (pen >= 40) return "\u7A33\u7A7F 4 \u7EA7\u7532";
  if (pen >= 30) return "\u7A33\u7A7F 3 \u7EA7\u7532";
  if (pen >= 20) return "\u53EF\u7A7F 2 \u7EA7\u7532";
  return "\u8089\u5F39 / \u4FEE\u811A\u5F39";
}
function searchAmmo(db, args = {}) {
  const terms = (args.query || "").trim().split(/\s+/).map(normalize).filter(Boolean);
  const calFilter = normalize(args.caliber);
  const minPen = typeof args.min_pen === "number" ? args.min_pen : 0;
  const matched = (db.ammo || []).filter((a) => {
    if (a.pen < minPen) return false;
    if (calFilter && !normalize(a.caliber).includes(calFilter)) return false;
    const hay = normalize([a.name, a.short, a.slug, a.caliber].join(" "));
    return terms.every((t) => hay.includes(t));
  }).map((a) => ({
    ...a,
    totalDmg: a.pellets ? a.dmg * a.pellets : a.dmg,
    armorClass: armorPenTier(a.pen)
  })).sort((a, b) => b.pen - a.pen || b.totalDmg - a.totalDmg || a.name.localeCompare(b.name, "zh-CN"));
  return page(matched, args);
}
function searchCrafts(db, args = {}) {
  const terms = (args.query || "").trim().split(/\s+/).map(normalize).filter(Boolean);
  const stationFilter = normalize(args.station);
  const role = args.role || "any";
  const matched = (db.crafts || []).filter((c) => {
    if (stationFilter && !normalize(c.station).includes(stationFilter)) return false;
    if (!terms.length) return true;
    const outHay = normalize(c.out.name + " " + c.out.id);
    const inHay = normalize(c.in.map((r) => r.name + " " + r.id).join(" "));
    const hay = role === "output" ? outHay : role === "input" ? inHay : outHay + " " + inHay + " " + normalize(c.station);
    return terms.every((t) => hay.includes(t));
  });
  return page(matched, args);
}
function searchBarters(db, args = {}) {
  const terms = (args.query || "").trim().split(/\s+/).map(normalize).filter(Boolean);
  const traderFilter = normalize(args.trader);
  const role = args.role || "any";
  const matched = (db.barters || []).filter((b) => {
    if (traderFilter && !normalize(b.trader).includes(traderFilter)) return false;
    if (!terms.length) return true;
    const outHay = normalize(b.out.name + " " + b.out.id);
    const inHay = normalize(b.in.map((r) => r.name + " " + r.id).join(" "));
    const hay = role === "output" ? outHay : role === "input" ? inHay : outHay + " " + inHay + " " + normalize(b.trader + " " + (b.task || ""));
    return terms.every((t) => hay.includes(t));
  });
  return page(matched, args);
}
function getTradersAndPrestige(db, args = {}) {
  const tf = normalize(args.trader);
  const traders = (db.traders || []).filter((t) => !tf || normalize(t.name + " " + t.slug).includes(tf));
  return { traders, prestige: db.prestige || [] };
}
function planRoute(db, args = {}) {
  var _a;
  const byId = new Map((db._allTasks || db.tasks).map((t) => [t.id, t]));
  const itemById = new Map(db.items.map((i) => [i.id, i.name]));
  const mapByName = new Map((db.maps || []).map((m) => [m.name, m]));
  const mapFilter = resolveMapFilter(args.map);
  const limit = Math.min(30, Math.max(1, args.limit || 15));
  const unresolved = [];
  let selected = [];
  if (Array.isArray(args.task_ids_or_names) && args.task_ids_or_names.length) {
    const picked = /* @__PURE__ */ new Map();
    for (const rawKey of args.task_ids_or_names.slice(0, 12)) {
      const exact = db.tasks.filter(
        (t) => [t.id, t.slug, t.name].some((s) => normalize(s) === normalize(rawKey))
      );
      const hit = exact[0] || search(db, "tasks", { query: rawKey })[0];
      if (!hit) {
        unresolved.push(rawKey);
        continue;
      }
      if (mapFilter && !matchesMap(hit.maps, mapFilter)) continue;
      picked.set(hit.id, hit);
    }
    selected = [...picked.values()];
  } else {
    selected = search(db, "tasks", {
      map: args.map,
      trader: args.trader,
      kappa_only: args.kappa_only,
      season_only: args.season_only,
      max_level: args.max_level
    });
  }
  const totalMatched = selected.length;
  const capped = selected.slice(0, limit);
  const groups = /* @__PURE__ */ new Map();
  function addToGroup(mapName, task) {
    if (!groups.has(mapName)) groups.set(mapName, []);
    groups.get(mapName).push(task);
  }
  for (const task of capped) {
    const targets = ((_a = task.maps) == null ? void 0 : _a.length) ? mapFilter ? task.maps.filter((m) => matchesMap([m], mapFilter)) : task.maps : ["\u5168\u56FE / \u672A\u6307\u5B9A\u5730\u56FE"];
    for (const mapName of targets.length ? targets : ["\u5168\u56FE / \u672A\u6307\u5B9A\u5730\u56FE"]) {
      addToGroup(mapName, task);
    }
  }
  const routes = [...groups.entries()].map(([mapName, list]) => {
    const keySet = /* @__PURE__ */ new Set();
    const bringSet = /* @__PURE__ */ new Set();
    let kappaCount = 0;
    let seasonCount = 0;
    const taskSummaries = list.map((t) => {
      if (t.kappa) kappaCount++;
      if (t.season) seasonCount++;
      for (const k of t.keys || []) keySet.add(k);
      for (const o of t.objectives || []) {
        if (["plantItem", "mark", "useItem"].includes(o.type)) {
          for (const id of o.items || []) {
            const name = itemById.get(id);
            if (name) bringSet.add(name);
          }
        }
      }
      return {
        id: t.id,
        name: t.name,
        trader: t.trader,
        level: t.level,
        kappa: t.kappa,
        season: t.season,
        keys: t.keys || [],
        prereqs: (t.requires || []).map((r) => {
          var _a2;
          return (_a2 = byId.get(r.task)) == null ? void 0 : _a2.name;
        }).filter(Boolean),
        objectives: (t.objectives || []).slice(0, 6).map((o) => o.text)
      };
    });
    const mInfo = mapByName.get(mapName);
    const mapBrief = mInfo ? {
      duration: mInfo.duration,
      players: mInfo.players,
      bosses: mInfo.bosses,
      pmcExtracts: (mInfo.extracts || []).filter((e) => e.faction !== "scav").map((e) => e.name),
      transits: mInfo.transits || []
    } : null;
    return {
      map: mapName,
      mapBrief,
      taskCount: list.length,
      kappaCount,
      seasonCount,
      requiredKeys: [...keySet].sort(),
      bringItems: [...bringSet].sort(),
      tasks: taskSummaries
    };
  }).sort((a, b) => {
    if (a.map === "\u5168\u56FE / \u672A\u6307\u5B9A\u5730\u56FE") return 1;
    if (b.map === "\u5168\u56FE / \u672A\u6307\u5B9A\u5730\u56FE") return -1;
    return b.taskCount - a.taskCount || a.map.localeCompare(b.map, "zh-CN");
  });
  return {
    totalMatched,
    included: capped.length,
    unresolved,
    routes
  };
}
function evaluateModifiers(db, args = {}) {
  const season = db.season;
  if (!season) return { error: "\u8D5B\u5B63\u8BCD\u6761\u6570\u636E\u672A\u5C31\u7EEA" };
  const personal = season.personal || [];
  const globals = season.global || [];
  const byId = new Map(personal.map((p) => [p.id, p]));
  const filterType = args.filter_type || "all";
  const terms = (args.query || "").trim().split(/\s+/).map(normalize).filter(Boolean);
  const matchesQuery = (row) => {
    if (!terms.length) return true;
    const hay = normalize([row.name, row.en, row.description, row.id].filter(Boolean).join(" "));
    return terms.every((t) => hay.includes(t));
  };
  const pairCount = /* @__PURE__ */ new Set();
  for (const p of personal) {
    for (const ex of p.exclusive || []) pairCount.add([p.id, ex].sort().join("|"));
  }
  const filteredGlobal = filterType === "all" || filterType === "global" ? globals.filter(matchesQuery) : [];
  const filteredPersonal = filterType === "global" ? [] : personal.filter((p) => (filterType === "all" || p.type === filterType) && matchesQuery(p)).map((p) => ({
    ...p,
    exclusiveNames: (p.exclusive || []).map((id) => {
      var _a;
      return (_a = byId.get(id)) == null ? void 0 : _a.name;
    }).filter(Boolean)
  }));
  const out = {
    season: { id: season.id, name: season.name, en: season.en, start: season.start, end: season.end },
    summary: {
      global: globals.length,
      personal: personal.length,
      positive: personal.filter((p) => p.type === "positive").length,
      negative: personal.filter((p) => p.type === "negative").length,
      conflictPairs: pairCount.size
    },
    global: filteredGlobal,
    personal: filteredPersonal
  };
  if (Array.isArray(args.selected)) {
    const pickedMap = /* @__PURE__ */ new Map();
    const unresolved = [];
    for (const rawKey of args.selected.slice(0, 25)) {
      const k = normalize(rawKey);
      if (!k) continue;
      const exact = personal.find((p) => [p.id, p.name, p.en].some((s) => normalize(s) === k));
      const hit = exact || personal.find((p) => normalize(p.name + " " + p.en).includes(k));
      if (!hit) {
        unresolved.push(rawKey);
        continue;
      }
      pickedMap.set(hit.id, hit);
    }
    const selectedList = [...pickedMap.values()];
    let spent = 0;
    let gained = 0;
    for (const p of selectedList) {
      if (p.points < 0) spent += -p.points;
      else gained += p.points;
    }
    const balance = gained - spent;
    const conflictSeen = /* @__PURE__ */ new Set();
    const conflicts = [];
    const blockedBy = {};
    for (const p of selectedList) {
      for (const exId of p.exclusive || []) {
        if (!blockedBy[exId]) blockedBy[exId] = [];
        if (!blockedBy[exId].includes(p.name)) blockedBy[exId].push(p.name);
        if (pickedMap.has(exId)) {
          const pairKey = [p.id, exId].sort().join("|");
          if (!conflictSeen.has(pairKey)) {
            conflictSeen.add(pairKey);
            const other = pickedMap.get(exId);
            conflicts.push({
              a: { id: p.id, name: p.name },
              b: { id: other.id, name: other.name }
            });
          }
        }
      }
    }
    const blockedIds = Object.keys(blockedBy).filter((id) => !pickedMap.has(id)).sort();
    out.validation = {
      valid: balance >= 0 && conflicts.length === 0 && unresolved.length === 0,
      balance,
      spent,
      gained,
      selected: selectedList.map(({ id, name, en, type, points }) => ({ id, name, en, type, points })),
      conflicts,
      blockedIds,
      blockedBy,
      unresolved
    };
  }
  return out;
}
function randomizeModifiers(db, rng = Math.random) {
  var _a;
  const personal = ((_a = db.season) == null ? void 0 : _a.personal) || [];
  if (!personal.length) return [];
  const shuffle = (arr) => {
    const copy = arr.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  };
  const positives = shuffle(personal.filter((p) => p.type === "positive"));
  const negatives = shuffle(personal.filter((p) => p.type === "negative"));
  const chosen = /* @__PURE__ */ new Set();
  const blocked = /* @__PURE__ */ new Set();
  let balance = 0;
  const pick = (p) => {
    if (chosen.has(p.id) || blocked.has(p.id)) return false;
    chosen.add(p.id);
    for (const ex of p.exclusive || []) blocked.add(ex);
    balance += p.points;
    return true;
  };
  const posTarget = 2 + Math.floor(rng() * 3);
  for (const p of positives) {
    if (chosen.size >= posTarget) break;
    if (-p.points <= 8) pick(p);
  }
  for (const n of negatives) {
    if (balance >= 0) break;
    pick(n);
  }
  if (balance < 0) {
    const posChosen = personal.filter((p) => chosen.has(p.id) && p.type === "positive").sort((a, b) => a.points - b.points);
    for (const p of posChosen) {
      if (balance >= 0) break;
      chosen.delete(p.id);
      balance -= p.points;
    }
  }
  return [...chosen];
}
function query(db, name, args = {}) {
  switch (name) {
    case "get_meta_manifest":
      return db.manifest;
    case "search_tasks":
      return page(search(db, "tasks", args).map(summary), args);
    case "get_task_detail":
      return detail(db, args.task_id_or_name);
    case "search_items": {
      const res = page(search(db, "items", args), args);
      return { ...res, results: res.results.map((item) => ({ ...item, advice: keepAdvice(item) })) };
    }
    case "get_hideout_requirements": {
      const rows = search(db, "hideout", { query: args.station });
      return page(
        rows.map((s) => ({ ...s, levels: s.levels.filter((l) => !args.level || l.level === args.level) })).filter((s) => s.levels.length),
        args
      );
    }
    case "search_guides":
      return page(search(db, "guides", args), args);
    case "plan_map_route":
      return planRoute(db, args);
    case "get_s2_modifiers":
      return evaluateModifiers(db, args);
    case "get_map_info":
      return getMapInfo(db, args);
    case "search_ammo":
      return searchAmmo(db, args);
    case "search_crafts":
      return searchCrafts(db, args);
    case "search_barters":
      return searchBarters(db, args);
    case "get_traders_and_prestige":
      return getTradersAndPrestige(db, args);
    default:
      throw Error("Unknown tool");
  }
}
module.exports = {
  modes,
  normalize,
  query,
  search,
  detail,
  keepAdvice,
  planRoute,
  evaluateModifiers,
  randomizeModifiers,
  getMapInfo,
  searchAmmo,
  searchCrafts,
  searchBarters,
  getTradersAndPrestige
};
