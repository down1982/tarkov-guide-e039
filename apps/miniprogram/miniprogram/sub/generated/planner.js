var __getOwnPropNames = Object.getOwnPropertyNames;
var __commonJS = (cb, mod) => function __require() {
  try {
    return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
  } catch (e) {
    throw mod = 0, e;
  }
};

// packages/shared/query.js
var require_query = __commonJS({
  "packages/shared/query.js"(exports2, module2) {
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
    function normalize2(text) {
      return String(text || "").toLowerCase().replace(/[\s_·×\-—]/g, (c) => c === "\xD7" ? "x" : "");
    }
    function resolveMapFilter(input) {
      const key = normalize2(input);
      if (!key) return "";
      return normalize2(mapAliases[key] || input);
    }
    function matchesMap(maps, filter) {
      if (!filter) return true;
      if (!Array.isArray(maps) || !maps.length) return false;
      return maps.some((m) => {
        const nm = normalize2(m);
        return nm === filter || nm.includes(filter) || filter.includes(nm);
      });
    }
    function page(rows, args = {}) {
      const offset = args.offset || 0;
      const limit = args.limit || 20;
      return { total: rows.length, offset, results: rows.slice(offset, offset + limit) };
    }
    function keepAdvice2(item) {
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
    function search2(db, kind, args = {}) {
      const terms = (args.query || "").trim().split(/\s+/).map(normalize2).filter(Boolean);
      const mapFilter = kind === "tasks" ? resolveMapFilter(args.map) : "";
      const matches = [];
      for (const row of db[kind] || []) {
        if (kind === "tasks") {
          if (args.kappa_only && !row.kappa || args.season_only && !row.season) continue;
          if (args.trader && normalize2(row.trader) !== normalize2(args.trader)) continue;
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
        const title = normalize2(row.name || row.title);
        const haystack = normalize2(
          kind === "guides" ? [row.title, ...row.tags, ...row.sections.map((s) => s.heading + s.text)].join(" ") : (db.index[row.id] || row.name + " " + row.slug) + " " + row.id
        );
        if (kind === "guides" && args.tag && !row.tags.some((t) => normalize2(t) === normalize2(args.tag))) continue;
        const body = kind === "tasks" ? row.objectives.map((o) => normalize2(o.text)).join(" ") : "";
        if (!terms.every((t) => haystack.includes(t) || body.includes(t))) continue;
        const score = terms.reduce(
          (n, t) => n + (title === t || normalize2(row.slug) === t || row.id === t ? 100 : title.startsWith(t) ? 30 : title.includes(t) ? 20 : haystack.includes(t) ? 10 : 1),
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
      const exact = db.tasks.filter((t) => [t.id, t.slug, t.name].some((s) => normalize2(s) === normalize2(key)));
      const options = exact.length ? exact : search2(db, "tasks", { query: key });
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
      const bossRaw = normalize2(args.boss);
      const bossFilter = bossAliases[bossRaw] || bossRaw;
      const matched = rows.filter((m) => {
        if (mapFilter && !matchesMap([m.name, m.slug], mapFilter)) return false;
        if (bossFilter) {
          const hasBoss = (m.bosses || []).some((b) => normalize2(b.name + " " + b.id).includes(bossFilter));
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
    function searchAmmo2(db, args = {}) {
      const terms = (args.query || "").trim().split(/\s+/).map(normalize2).filter(Boolean);
      const calFilter = normalize2(args.caliber);
      const minPen = typeof args.min_pen === "number" ? args.min_pen : 0;
      const matched = (db.ammo || []).filter((a) => {
        if (a.pen < minPen) return false;
        if (calFilter && !normalize2(a.caliber).includes(calFilter)) return false;
        const hay = normalize2([a.name, a.short, a.slug, a.caliber].join(" "));
        return terms.every((t) => hay.includes(t));
      }).map((a) => ({
        ...a,
        totalDmg: a.pellets ? a.dmg * a.pellets : a.dmg,
        armorClass: armorPenTier(a.pen)
      })).sort((a, b) => b.pen - a.pen || b.totalDmg - a.totalDmg || a.name.localeCompare(b.name, "zh-CN"));
      return page(matched, args);
    }
    function searchCrafts(db, args = {}) {
      const terms = (args.query || "").trim().split(/\s+/).map(normalize2).filter(Boolean);
      const stationFilter = normalize2(args.station);
      const role = args.role || "any";
      const matched = (db.crafts || []).filter((c) => {
        if (stationFilter && !normalize2(c.station).includes(stationFilter)) return false;
        if (!terms.length) return true;
        const outHay = normalize2(c.out.name + " " + c.out.id);
        const inHay = normalize2(c.in.map((r) => r.name + " " + r.id).join(" "));
        const hay = role === "output" ? outHay : role === "input" ? inHay : outHay + " " + inHay + " " + normalize2(c.station);
        return terms.every((t) => hay.includes(t));
      });
      return page(matched, args);
    }
    function searchBarters(db, args = {}) {
      const terms = (args.query || "").trim().split(/\s+/).map(normalize2).filter(Boolean);
      const traderFilter = normalize2(args.trader);
      const role = args.role || "any";
      const matched = (db.barters || []).filter((b) => {
        if (traderFilter && !normalize2(b.trader).includes(traderFilter)) return false;
        if (!terms.length) return true;
        const outHay = normalize2(b.out.name + " " + b.out.id);
        const inHay = normalize2(b.in.map((r) => r.name + " " + r.id).join(" "));
        const hay = role === "output" ? outHay : role === "input" ? inHay : outHay + " " + inHay + " " + normalize2(b.trader + " " + (b.task || ""));
        return terms.every((t) => hay.includes(t));
      });
      return page(matched, args);
    }
    function getTradersAndPrestige(db, args = {}) {
      const tf = normalize2(args.trader);
      const traders = (db.traders || []).filter((t) => !tf || normalize2(t.name + " " + t.slug).includes(tf));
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
            (t) => [t.id, t.slug, t.name].some((s) => normalize2(s) === normalize2(rawKey))
          );
          const hit = exact[0] || search2(db, "tasks", { query: rawKey })[0];
          if (!hit) {
            unresolved.push(rawKey);
            continue;
          }
          if (mapFilter && !matchesMap(hit.maps, mapFilter)) continue;
          picked.set(hit.id, hit);
        }
        selected = [...picked.values()];
      } else {
        selected = search2(db, "tasks", {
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
    function evaluateModifiers2(db, args = {}) {
      const season = db.season;
      if (!season) return { error: "\u8D5B\u5B63\u8BCD\u6761\u6570\u636E\u672A\u5C31\u7EEA" };
      const personal = season.personal || [];
      const globals = season.global || [];
      const byId = new Map(personal.map((p) => [p.id, p]));
      const filterType = args.filter_type || "all";
      const terms = (args.query || "").trim().split(/\s+/).map(normalize2).filter(Boolean);
      const matchesQuery = (row) => {
        if (!terms.length) return true;
        const hay = normalize2([row.name, row.en, row.description, row.id].filter(Boolean).join(" "));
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
          const k = normalize2(rawKey);
          if (!k) continue;
          const exact = personal.find((p) => [p.id, p.name, p.en].some((s) => normalize2(s) === k));
          const hit = exact || personal.find((p) => normalize2(p.name + " " + p.en).includes(k));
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
          return page(search2(db, "tasks", args).map(summary), args);
        case "get_task_detail":
          return detail(db, args.task_id_or_name);
        case "search_items": {
          const res = page(search2(db, "items", args), args);
          return { ...res, results: res.results.map((item) => ({ ...item, advice: keepAdvice2(item) })) };
        }
        case "get_hideout_requirements": {
          const rows = search2(db, "hideout", { query: args.station });
          return page(
            rows.map((s) => ({ ...s, levels: s.levels.filter((l) => !args.level || l.level === args.level) })).filter((s) => s.levels.length),
            args
          );
        }
        case "search_guides":
          return page(search2(db, "guides", args), args);
        case "plan_map_route":
          return planRoute(db, args);
        case "get_s2_modifiers":
          return evaluateModifiers2(db, args);
        case "get_map_info":
          return getMapInfo(db, args);
        case "search_ammo":
          return searchAmmo2(db, args);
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
    module2.exports = {
      modes,
      normalize: normalize2,
      query,
      search: search2,
      detail,
      keepAdvice: keepAdvice2,
      planRoute,
      evaluateModifiers: evaluateModifiers2,
      randomizeModifiers,
      getMapInfo,
      searchAmmo: searchAmmo2,
      searchCrafts,
      searchBarters,
      getTradersAndPrestige
    };
  }
});

// packages/shared/planner.js
var { normalize, search, keepAdvice, searchAmmo, evaluateModifiers } = require_query();
var GOALS = ["balanced", "kappa", "leveling", "trader_rep", "loot", "season"];
var PLAYSTYLES = ["solo", "squad", "budget", "boss_hunt"];
var GOAL_META = {
  balanced: { label: "\u7EFC\u5408\u6548\u7387", desc: "\u517C\u987E\u4EFB\u52A1\u4E32\u8054\u5BC6\u5EA6\u3001\u5173\u952E\u89E3\u9501\u4E0E\u8DEF\u7EBF\u987A\u8DEF\u5EA6" },
  kappa: { label: "\u51B2 Kappa 3\xD74", desc: "\u4F18\u5148\u63A8\u8FDB\u6536\u85CF\u5BB6\u5FC5\u9700\u4EFB\u52A1\u4E0E\u5176\u524D\u7F6E\u4F9D\u8D56\u4E3B\u7EBF" },
  leveling: { label: "\u5FEB\u901F\u51B2\u7EA7\u89E3\u9501", desc: "\u4F18\u5148\u9AD8\u89E3\u9501\u6760\u6746\u8282\u70B9\u4E0E\u6613\u6279\u91CF\u5B8C\u6210\u7684\u540C\u56FE\u4EFB\u52A1" },
  trader_rep: { label: "\u5237\u5546\u4EBA\u597D\u611F", desc: "\u4F18\u5148\u4E34\u8FD1\u5347\u7EA7 LL2\u2013LL4 \u95E8\u69DB\u7684\u5546\u4EBA\u4EFB\u52A1" },
  loot: { label: "\u641C\u522E\u4E0E\u85CF\u8EAB\u5904", desc: "\u4F4E\u98CE\u9669\u641C\u96C6 FIR \u7559\u7269\u4E0E\u85CF\u8EAB\u5904\u7D27\u7F3A\u5EFA\u6750" },
  season: { label: "\u8D5B\u5B63 UNTAR \u63A8\u8FDB", desc: "\u4F18\u5148 PvPS \u8D5B\u5B63\u4E13\u5C5E\u8282\u70B9\u4E0E UNTAR \u8DEF\u7EBF" }
};
var STYLE_META = {
  solo: { label: "\u72EC\u72FC\u7A33\u5065", desc: "\u63A7\u5236\u9AD8\u98CE\u9669\u4EA4\u706B\uFF0C\u4F18\u5148\u987A\u8DEF\u64A4\u79BB\u4E0E\u7A33\u59A5\u7A7F\u7532\u5F39" },
  squad: { label: "\u7EC4\u961F\u6E05\u56FE", desc: "\u9002\u5408\u4E32\u8054\u591A\u70B9\u4F4D\u4E0E\u9AD8\u4EF7\u503C\u4E89\u593A\u533A\u57DF" },
  budget: { label: "\u4F4E\u914D\u7701\u94B1", desc: "\u907F\u5F00\u9AD8\u4EF7\u94A5\u5319\u4F9D\u8D56\uFF0C\u4F18\u5148\u9AD8\u6027\u4EF7\u6BD4\u5F39\u836F\u4E0E\u5546\u4EBA\u5151\u6362" },
  boss_hunt: { label: "\u51B2\u70B9\u5237 Boss", desc: "\u4F18\u5148\u9AD8 Boss \u5237\u65B0\u7387\u5730\u56FE\u4E0E 4\u20135 \u7EA7\u9AD8\u7A7F\u5F39\u836F" }
};
var CORE_TRADERS = ["Prapor", "Therapist", "Skier", "Peacekeeper", "Mechanic", "Ragman", "Jaeger"];
var POPULAR_CALIBERS = ["5.56x45 NATO", "5.45x39", "7.62x39", "7.62x51", "9x19", "12/70"];
var HEAVY_BOSS_RE = /povodyr|killa|tagilla|glukhar|kaban|kollontay|knight|untar|黑色军团|掠夺者/i;
var MAP_ALIASES = {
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
function safeMermaid(text, maxLen = 28) {
  const clean = String(text || "").replace(/["`<>[\]{}|\\]/g, " ").replace(/\s+/g, " ").trim();
  return clean.length > maxLen ? clean.slice(0, maxLen - 1) + "\u2026" : clean;
}
function meterBar(value, max, width = 10) {
  const filled = Math.max(0, Math.min(width, Math.round(Math.max(0, value) / Math.max(1, max) * width)));
  return "\u2588".repeat(filled) + "\u2591".repeat(width - filled);
}
function fmtRub(value) {
  if (!value) return "\u2014";
  return value.toLocaleString("en-US") + " \u20BD";
}
function resolveMapName(raw, maps) {
  if (!raw) return "";
  const key = normalize(raw);
  const aliased = normalize(MAP_ALIASES[key] || raw);
  const exact = maps.find((m) => normalize(m.name) === aliased || normalize(m.slug) === aliased);
  if (exact) return exact.name;
  const fuzzy = maps.find((m) => normalize(m.name).includes(aliased) || aliased.includes(normalize(m.name)));
  return fuzzy ? fuzzy.name : MAP_ALIASES[key] || raw.trim();
}
function resolveTaskList(rawList, allTasks, db) {
  const resolved = /* @__PURE__ */ new Set();
  const unresolved = [];
  if (!Array.isArray(rawList)) return { resolved, unresolved };
  for (const raw of rawList.slice(0, 80)) {
    if (typeof raw !== "string" || !raw.trim()) continue;
    const nk = normalize(raw);
    const exact = allTasks.find((t) => [t.id, t.slug, t.name].some((s) => normalize(s) === nk));
    if (exact) {
      resolved.add(exact.id);
      continue;
    }
    const fuzzy = search({ ...db, tasks: allTasks }, "tasks", { query: raw })[0];
    if (fuzzy) resolved.add(fuzzy.id);
    else unresolved.push(raw);
  }
  return { resolved, unresolved };
}
function computeTraderMilestones(db, playerLevel) {
  const traders = (db.traders || []).filter((t) => CORE_TRADERS.includes(t.name) || t.levels.length >= 3);
  const out = [];
  for (const t of traders) {
    const levels = (t.levels || []).filter((l) => l.level >= 2).sort((a, b) => a.level - b.level);
    if (!levels.length) continue;
    let next = levels[0];
    if (playerLevel !== null) {
      next = levels.find((l) => l.playerLevel >= playerLevel) || levels[levels.length - 1];
    }
    const gap = playerLevel !== null ? next.playerLevel - playerLevel : null;
    out.push({
      trader: t.name,
      nextLevel: next.level,
      reqPlayerLevel: next.playerLevel,
      reqRep: next.rep,
      levelGap: gap,
      urgent: gap !== null && gap >= -2 && gap <= 4,
      note: gap === null ? `LL${next.level} \u9700 Lv.${next.playerLevel} \xB7 \u58F0\u671B ${next.rep}` : gap <= 0 ? `\u5DF2\u8FBE LL${next.level} \u7B49\u7EA7\u7EBF\uFF08\u9700 Lv.${next.playerLevel}\uFF0C\u786E\u8BA4\u58F0\u671B \u2265 ${next.rep}\uFF09` : `\u518D\u5347 ${gap} \u7EA7\u53EF\u8FBE LL${next.level}\uFF08\u9700 Lv.${next.playerLevel} \xB7 \u58F0\u671B ${next.rep}\uFF09`
    });
  }
  return out.sort((a, b) => {
    if (a.urgent !== b.urgent) return a.urgent ? -1 : 1;
    if (a.levelGap !== null && b.levelGap !== null) return Math.abs(a.levelGap) - Math.abs(b.levelGap);
    return a.reqPlayerLevel - b.reqPlayerLevel;
  });
}
function selectAmmoRecommendations(db, { focusMapObj, playstyle, playerLevel, preferredCaliber }) {
  const bosses = (focusMapObj == null ? void 0 : focusMapObj.bosses) || [];
  const hasHeavyBoss = bosses.some((b) => b.chance >= 40 && HEAVY_BOSS_RE.test(b.name));
  const hasAnyBoss = bosses.some((b) => b.chance >= 30);
  let targetPen = 36;
  let targetLabel = "\u63A8\u8350 36\u201346 \u7A7F\u7532\uFF08\u517C\u987E 4 \u7EA7\u7532\u4E0E\u6210\u672C\uFF09";
  if (playstyle === "boss_hunt" || hasHeavyBoss && playstyle !== "budget") {
    targetPen = 42;
    targetLabel = "\u672C\u56FE\u5B58\u5728\u9AD8\u62A4\u7532 Boss/\u91CD\u88C5\u52BF\u529B\uFF0C\u4F18\u5148 \u2265 42 \u7A7F\u7532\uFF08\u7A33\u7A7F 4\u20135 \u7EA7\u7532\uFF09";
  } else if (playstyle === "budget" || playerLevel !== null && playerLevel <= 15) {
    targetPen = 28;
    targetLabel = "\u5F00\u8352/\u4F4E\u9884\u7B97\u4F18\u5148 28\u201338 \u7A7F\u7532\u6027\u4EF7\u6BD4\u5F39\u836F\uFF0C\u6216\u9AD8\u8089\u4F24\u4FEE\u811A\u5F39";
  } else if (hasAnyBoss) {
    targetPen = 38;
    targetLabel = "\u5E38\u89C4\u4F5C\u6218\u5EFA\u8BAE \u2265 38 \u7A7F\u7532\uFF0C\u906D\u9047 Boss/PMC \u5747\u6709\u7A33\u5B9A\u51FB\u7A7F\u80FD\u529B";
  }
  const craftMap = /* @__PURE__ */ new Map();
  for (const c of db.crafts || []) {
    if (!craftMap.has(c.out.id)) craftMap.set(c.out.id, `${c.station} Lv.${c.level}\uFF08\u4EA7\u51FA \xD7${c.out.count}\uFF09`);
  }
  const barterMap = /* @__PURE__ */ new Map();
  for (const b of db.barters || []) {
    if (!barterMap.has(b.out.id)) barterMap.set(b.out.id, `${b.trader} LL${b.level}`);
  }
  const calFilter = (preferredCaliber || "").trim();
  let pool = calFilter ? searchAmmo(db, { caliber: calFilter, limit: 40 }).results : searchAmmo(db, { limit: 250 }).results.filter((a) => POPULAR_CALIBERS.includes(a.caliber));
  if (!pool.length) pool = searchAmmo(db, { query: calFilter, limit: 40 }).results;
  if (!pool.length) pool = searchAmmo(db, { limit: 50 }).results;
  const ranked = pool.filter((a) => a.dmg >= 20).map((a) => {
    let score = 0;
    if (a.pen >= targetPen) score += 45 - Math.min(20, Math.abs(a.pen - (targetPen + 8)));
    else score += Math.max(0, 25 - (targetPen - a.pen) * 1.5);
    if (playstyle === "budget" || playerLevel !== null && playerLevel <= 18) {
      if (craftMap.has(a.id)) score += 12;
      if (barterMap.has(a.id)) score += 10;
      if (a.pen > 52) score -= 12;
    } else if (playstyle === "boss_hunt") {
      score += Math.min(35, a.pen * 0.6);
    }
    if (a.pellets && a.totalDmg >= 200 && (playstyle === "budget" || calFilter.includes("12/70"))) {
      score += 18;
    }
    return {
      id: a.id,
      name: a.name,
      short: a.short,
      caliber: a.caliber,
      pen: a.pen,
      dmg: a.dmg,
      pellets: a.pellets || null,
      totalDmg: a.totalDmg,
      armorDmg: a.armorDmg,
      speed: a.speed,
      armorClass: a.armorClass,
      craft: craftMap.get(a.id) || null,
      barter: barterMap.get(a.id) || null,
      score
    };
  }).sort((a, b) => b.score - a.score || b.pen - a.pen);
  const chosen = [];
  const perCal = /* @__PURE__ */ new Map();
  for (const r of ranked) {
    if (chosen.length >= 6) break;
    const cnt = perCal.get(r.caliber) || 0;
    if (!calFilter && cnt >= 2) continue;
    perCal.set(r.caliber, cnt + 1);
    chosen.push(r);
  }
  return {
    targetPen,
    guidance: targetLabel,
    recommendations: chosen
  };
}
var CURRENCY_SLUGS = /* @__PURE__ */ new Set(["roubles", "dollars", "euros"]);
function buildLootRadar(db, { selectedTaskIds, upcomingTaskIds, bringItemIds, goal }) {
  const craftByOut = /* @__PURE__ */ new Map();
  for (const c of db.crafts || []) {
    if (!craftByOut.has(c.out.id)) {
      craftByOut.set(c.out.id, `${c.station} Lv.${c.level}`);
    }
  }
  const activeHideoutLevels = /* @__PURE__ */ new Map();
  for (const s of db.hideout || []) {
    if (s.levels && s.levels.length) activeHideoutLevels.set(s.id, s.levels[0].level);
  }
  const scored = [];
  for (const item of db.items || []) {
    if (!item.uses || !item.uses.length) continue;
    if (CURRENCY_SLUGS.has(item.slug) || /货币|money|currency/i.test(item.cat || "")) continue;
    if (bringItemIds && bringItemIds.has(item.id) && !item.fir) continue;
    let taskScore = 0;
    let collectorScore = 0;
    let hideoutScore = 0;
    const reasons = [];
    for (const u of item.uses) {
      if (selectedTaskIds.has(u.id) && u.usage !== "key") {
        taskScore = Math.max(taskScore, u.fir ? 100 : 52);
        reasons.push(`\u672C\u5C40\u4EFB\u52A1\uFF1A${u.name}${u.fir ? " (FIR)" : ""}`);
      } else if (upcomingTaskIds.has(u.id) && u.usage !== "key") {
        taskScore = Math.max(taskScore, u.fir ? 64 : 26);
        reasons.push(`\u4E0B\u6B65\u4EFB\u52A1\uFF1A${u.name}${u.fir ? " (FIR)" : ""}`);
      } else if (u.usage === "collector" && u.fir) {
        collectorScore = Math.max(collectorScore, goal === "kappa" ? 88 : 42);
        reasons.push("\u6536\u85CF\u5BB6 3\xD74 FIR");
      } else if (u.usage === "hideout" && activeHideoutLevels.get(u.id) === u.level) {
        hideoutScore += (goal === "loot" ? 38 : 26) + (u.fir ? 16 : 0);
        reasons.push(`\u85CF\u8EAB\u5904\uFF1A${u.name} Lv.${u.level}${u.fir ? " (FIR)" : ""}`);
      }
    }
    const scoreBase = taskScore + collectorScore + Math.min(72, hideoutScore);
    if (!scoreBase) continue;
    const adv = keepAdvice(item);
    const perSlot = adv.fleaPerSlot || adv.traderPerSlot || 0;
    const score = scoreBase + Math.min(20, Math.round(perSlot / 15e3));
    scored.push({
      id: item.id,
      name: item.name,
      short: item.short,
      slots: adv.slots,
      fir: item.fir,
      verdict: adv.verdict,
      perSlot,
      craftShortcut: craftByOut.get(item.id) || null,
      reasons: [...new Set(reasons)].slice(0, 2),
      score
    });
  }
  return scored.sort((a, b) => b.score - a.score || b.perSlot - a.perSlot).slice(0, 8);
}
function buildPreRaidPlan(db, args = {}) {
  var _a, _b, _c;
  const mode = ["pve", "pvp", "pvps"].includes(args.mode) ? args.mode : "pve";
  const goal = GOALS.includes(args.goal) ? args.goal : "balanced";
  const playstyle = PLAYSTYLES.includes(args.playstyle) ? args.playstyle : "solo";
  const limit = Math.min(15, Math.max(1, Number.isInteger(args.limit) ? args.limit : 8));
  const playerLevel = Number.isInteger(args.player_level) && args.player_level >= 1 && args.player_level <= 100 ? args.player_level : Number.isInteger((_a = db.progress) == null ? void 0 : _a.playerLevel) ? db.progress.playerLevel : null;
  const allTasks = db._allTasks || db.tasks || [];
  const byId = new Map(allTasks.map((t) => [t.id, t]));
  const currentTaskIds = new Set((db.tasks || []).map((t) => t.id));
  const doneSet = /* @__PURE__ */ new Set();
  if (db.progress) {
    for (const t of allTasks) if (!currentTaskIds.has(t.id)) doneSet.add(t.id);
  }
  const adhocDone = resolveTaskList(args.completed_tasks, allTasks, db);
  for (const id of adhocDone.resolved) doneSet.add(id);
  const activeSet = new Set((((_b = db.progress) == null ? void 0 : _b.activeTaskIds) || []).filter((id) => !doneSet.has(id)));
  const adhocActive = resolveTaskList(args.active_tasks, allTasks, db);
  for (const id of adhocActive.resolved) if (!doneSet.has(id)) activeSet.add(id);
  const hasExactProgress = Boolean(
    db.progress || adhocDone.resolved.size > 0 || adhocActive.resolved.size > 0
  );
  const children = /* @__PURE__ */ new Map();
  for (const t of allTasks) {
    for (const r of t.requires || []) {
      if (!children.has(r.task)) children.set(r.task, []);
      children.get(r.task).push(t.id);
    }
  }
  const kappaLineSet = /* @__PURE__ */ new Set();
  const kQueue = allTasks.filter((t) => t.kappa || t.slug === "collector").map((t) => t.id);
  while (kQueue.length) {
    const id = kQueue.pop();
    if (kappaLineSet.has(id)) continue;
    kappaLineSet.add(id);
    const node = byId.get(id);
    for (const r of (node == null ? void 0 : node.requires) || []) {
      if (!kappaLineSet.has(r.task)) kQueue.push(r.task);
    }
  }
  function countUnlocks(startId) {
    const visited = /* @__PURE__ */ new Set([startId]);
    const q = [...children.get(startId) || []];
    while (q.length && visited.size < 40) {
      const cur = q.pop();
      if (visited.has(cur) || doneSet.has(cur)) continue;
      visited.add(cur);
      for (const nxt of children.get(cur) || []) if (!visited.has(nxt)) q.push(nxt);
    }
    return visited.size - 1;
  }
  const traderMilestones = computeTraderMilestones(db, playerLevel);
  const urgentTraders = new Set(traderMilestones.filter((m) => m.urgent).map((m) => normalize(m.trader)));
  const focusTraderNorm = normalize(args.focus_trader);
  const eligible = [];
  const upcomingPool = [];
  const remainingCount = allTasks.filter((t) => !doneSet.has(t.id)).length;
  for (const t of allTasks) {
    if (doneSet.has(t.id)) continue;
    if (goal === "season" && mode === "pvps" && !t.season && !activeSet.has(t.id)) continue;
    const isActive = activeSet.has(t.id);
    const levelOk = playerLevel === null || t.level === null || t.level <= playerLevel;
    const missingPrereqs = (t.requires || []).filter((r) => !(r.status || []).includes("active") && !doneSet.has(r.task)).map((r) => {
      var _a2;
      return (_a2 = byId.get(r.task)) == null ? void 0 : _a2.name;
    }).filter(Boolean);
    let readiness = "locked";
    if (isActive) {
      readiness = "active";
    } else if (hasExactProgress) {
      if (levelOk && missingPrereqs.length === 0) readiness = "ready";
      else if (levelOk && missingPrereqs.length === 1 || !levelOk && missingPrereqs.length === 0 && playerLevel !== null && t.level <= playerLevel + 4) {
        readiness = "upcoming";
      }
    } else {
      if (levelOk) {
        readiness = missingPrereqs.length === 0 ? "ready" : "candidate";
      } else if (playerLevel !== null && t.level !== null && t.level <= playerLevel + 4) {
        readiness = "upcoming";
      }
    }
    const unlockImpact = countUnlocks(t.id);
    const leadsToKappa = kappaLineSet.has(t.id);
    if (readiness === "upcoming") {
      upcomingPool.push({
        id: t.id,
        name: t.name,
        trader: t.trader,
        level: t.level,
        maps: t.maps || [],
        kappa: !!t.kappa,
        leadsToKappa,
        unlockImpact,
        blocker: !levelOk && playerLevel !== null ? `\u518D\u5347 ${t.level - playerLevel} \u7EA7\uFF08\u9700 Lv.${t.level}\uFF09` : `\u5148\u5B8C\u6210\u300C${missingPrereqs[0]}\u300D`
      });
      continue;
    }
    if (readiness === "locked") continue;
    let score = 20;
    const tags = [];
    if (isActive) {
      score += 90;
      tags.push("\u8FDB\u884C\u4E2D");
    } else if (readiness === "ready") {
      score += 28;
      tags.push("\u7ACB\u5373\u53EF\u505A");
    } else {
      score += 12;
    }
    if (playerLevel !== null && t.level !== null) {
      const diff = playerLevel - t.level;
      if (diff >= 0 && diff <= 8) score += 22 - diff;
      else if (diff > 15 && !hasExactProgress) score -= 10;
    }
    if (t.kappa) {
      score += goal === "kappa" ? 65 : 22;
      tags.push("Kappa \u5FC5\u9700");
    } else if (leadsToKappa) {
      score += goal === "kappa" ? 45 : 14;
      if (goal === "kappa") tags.push("Kappa \u524D\u7F6E\u7EBF");
    }
    if (unlockImpact >= 3) {
      score += goal === "leveling" ? Math.min(40, unlockImpact * 5) : Math.min(24, unlockImpact * 3);
      tags.push(`\u89E3\u9501 ${unlockImpact} \u540E\u7EED`);
    }
    if (t.season) {
      score += goal === "season" || mode === "pvps" ? 50 : 12;
      tags.push("\u8D5B\u5B63\u4E13\u5C5E");
    }
    if (focusTraderNorm && normalize(t.trader).includes(focusTraderNorm)) {
      score += 55;
      tags.push(`\u91CD\u70B9\u5546\u4EBA ${t.trader}`);
    } else if (urgentTraders.has(normalize(t.trader))) {
      score += goal === "trader_rep" ? 42 : 14;
      if (goal === "trader_rep") tags.push(`\u51B2 ${t.trader} LL`);
    }
    const hasShoot = (t.objectives || []).some((o) => o.type === "shoot");
    const hasVisitOrFind = (t.objectives || []).some(
      (o) => ["visit", "findItem", "findQuestItem", "mark", "plantItem", "extract"].includes(o.type)
    );
    if (playstyle === "boss_hunt" && hasShoot) score += 25;
    if ((playstyle === "budget" || playstyle === "solo") && (t.keys || []).length === 0) score += 8;
    if (goal === "loot" && hasVisitOrFind && !hasShoot) score += 20;
    eligible.push({
      task: t,
      readiness,
      score,
      unlockImpact,
      leadsToKappa,
      missingPrereqs,
      tags: tags.slice(0, 3)
    });
  }
  const mapsList = db.maps || [];
  const mapByName = new Map(mapsList.map((m) => [m.name, m]));
  const mapGroups = /* @__PURE__ */ new Map();
  for (const item of eligible) {
    const tMaps = item.task.maps && item.task.maps.length ? item.task.maps : ["\u4EFB\u610F\u5730\u56FE"];
    for (const mName of tMaps) {
      if (mName === "\u4EFB\u610F\u5730\u56FE") continue;
      const mObj = mapByName.get(mName);
      if (playerLevel !== null && mObj) {
        if (mObj.maxLevel && mObj.maxLevel < 99 && playerLevel > mObj.maxLevel) continue;
        if (mObj.minLevel && playerLevel < mObj.minLevel) continue;
      }
      if (!mapGroups.has(mName)) mapGroups.set(mName, []);
      mapGroups.get(mName).push(item);
    }
  }
  const mapRecommendations = [...mapGroups.entries()].map(([mName, items]) => {
    var _a2, _b2;
    items.sort((a, b) => b.score - a.score);
    const topSlice = items.slice(0, limit);
    const mObj = mapByName.get(mName);
    const maxBoss = ((_a2 = mObj == null ? void 0 : mObj.bosses) == null ? void 0 : _a2.length) ? Math.max(...mObj.bosses.map((b) => b.chance)) : 0;
    const keyCount = new Set(topSlice.flatMap((x) => x.task.keys || [])).size;
    const kappaCount = topSlice.filter((x) => x.task.kappa || x.leadsToKappa).length;
    const activeCount = topSlice.filter((x) => x.readiness === "active").length;
    let mapScore = topSlice.reduce((s, x) => s + x.score, 0) / Math.max(1, Math.sqrt(topSlice.length)) + Math.min(40, topSlice.length * 7);
    if (playstyle === "boss_hunt" && maxBoss >= 60) mapScore += 35;
    if (playstyle === "budget" && keyCount === 0) mapScore += 18;
    if (goal === "loot" && ["\u7ACB\u4EA4\u6865", "\u5854\u79D1\u592B\u8857\u533A", "\u706F\u5854", "\u6D77\u5CB8\u7EBF", "\u50A8\u5907\u7AD9"].includes(mName))
      mapScore += 28;
    return {
      map: mName,
      score: Math.round(mapScore),
      taskCount: items.length,
      activeCount,
      kappaCount,
      keysNeeded: keyCount,
      maxBossChance: maxBoss,
      topBoss: ((_b2 = mObj == null ? void 0 : mObj.bosses) == null ? void 0 : _b2[0]) ? `${mObj.bosses[0].name} ${mObj.bosses[0].chance}%` : "\u65E0\u56FA\u5B9A Boss",
      duration: (mObj == null ? void 0 : mObj.duration) || null,
      reason: [
        activeCount ? `${activeCount} \u4E2A\u8FDB\u884C\u4E2D` : `${Math.min(limit, items.length)} \u4E2A\u53EF\u4E32\u8054\u4EFB\u52A1`,
        kappaCount ? `\u542B ${kappaCount} \u9879 Kappa \u7EBF` : "",
        keyCount ? `\u9700 ${keyCount} \u628A\u94A5\u5319` : "\u514D\u94A5\u5319\u987A\u5237"
      ].filter(Boolean).join(" \xB7 ")
    };
  }).sort((a, b) => b.score - a.score);
  const requestedMap = resolveMapName(args.map, mapsList);
  const focusMap = requestedMap || ((_c = mapRecommendations[0]) == null ? void 0 : _c.map) || "\u6D77\u5173";
  const focusMapObj = mapByName.get(focusMap) || null;
  const mapEntries = (mapGroups.get(focusMap) || []).slice().sort((a, b) => b.score - a.score);
  const anyMapEntries = eligible.filter((x) => !x.task.maps || !x.task.maps.length).sort((a, b) => b.score - a.score);
  const chosenEntries = mapEntries.slice(0, limit);
  if (chosenEntries.length < limit && anyMapEntries.length) {
    for (const extra of anyMapEntries.slice(0, Math.min(2, limit - chosenEntries.length))) {
      chosenEntries.push(extra);
    }
  }
  const itemById = new Map((db.items || []).map((i) => [i.id, i]));
  const itemByName = new Map((db.items || []).map((i) => [i.name, i]));
  const bartersByOut = /* @__PURE__ */ new Map();
  for (const b of db.barters || []) {
    if (!bartersByOut.has(b.out.id)) bartersByOut.set(b.out.id, []);
    bartersByOut.get(b.out.id).push(b);
  }
  const keyNames = [...new Set(chosenEntries.flatMap((x) => x.task.keys || []))].sort();
  const enrichedKeys = keyNames.map((name) => {
    const it = itemByName.get(name);
    const bs = it ? bartersByOut.get(it.id) || [] : [];
    const barter = bs[0] ? `${bs[0].trader} LL${bs[0].level} \u53EF\u6362\uFF08${bs[0].in.map((r) => r.name + "\xD7" + r.count).join("+")}\uFF09` : null;
    return {
      name,
      flea: (it == null ? void 0 : it.flea) || null,
      noFlea: !!(it == null ? void 0 : it.noFlea),
      barter,
      forTasks: chosenEntries.filter((x) => (x.task.keys || []).includes(name)).map((x) => x.task.name)
    };
  });
  const bringMap = /* @__PURE__ */ new Map();
  for (const x of chosenEntries) {
    for (const o of x.task.objectives || []) {
      if (["plantItem", "mark", "useItem"].includes(o.type)) {
        for (const id of o.items || []) {
          const it = itemById.get(id);
          if (!it) continue;
          const prev = bringMap.get(it.id) || { id: it.id, name: it.name, count: 0, tasks: [] };
          prev.count += o.count || 1;
          if (!prev.tasks.includes(x.task.name)) prev.tasks.push(x.task.name);
          bringMap.set(it.id, prev);
        }
      }
    }
  }
  const bringItems = [...bringMap.values()];
  const selectedTaskIds = new Set(chosenEntries.map((x) => x.task.id));
  const upcomingTasks = upcomingPool.sort((a, b) => {
    const aOnMap = a.maps.includes(focusMap) ? 1 : 0;
    const bOnMap = b.maps.includes(focusMap) ? 1 : 0;
    return bOnMap - aOnMap || (b.leadsToKappa ? 1 : 0) - (a.leadsToKappa ? 1 : 0) || b.unlockImpact - a.unlockImpact;
  }).slice(0, 5);
  const upcomingTaskIds = new Set(upcomingTasks.map((u) => u.id));
  const ammoAdvice = selectAmmoRecommendations(db, {
    focusMapObj,
    playstyle,
    playerLevel,
    preferredCaliber: args.preferred_caliber
  });
  const lootRadar = buildLootRadar(db, {
    selectedTaskIds,
    upcomingTaskIds,
    bringItemIds: new Set(bringItems.map((b) => b.id)),
    goal
  });
  const alerts = [];
  if (focusMap === "\u672B\u8DEF") {
    alerts.push(
      "\u300C\u672B\u8DEF\u300D\u8D70\u88AB\u6DF9\u6CA1\u7684\u5730\u4E0B\u5BA4\u64A4\u79BB\u524D\u9700\u5148\u5728\u63A7\u5236\u5BA4\u62C9\u52A8 \u0411\u041B\u041E\u041A \u0410 \u6392\u6C34\uFF0C\u4E14\u4E25\u7981\u80CC\u8D1F\u80CC\u5305\uFF08\u8D35\u91CD\u54C1\u8BF7\u585E\u80F8\u6302/\u5B89\u5168\u7BB1\uFF09\u3002"
    );
  }
  if (focusMap === "\u4E2D\u5FC3\u533A" && playerLevel !== null && playerLevel > 20) {
    alerts.push(`\u5F53\u524D Lv.${playerLevel} \u5DF2\u8D85\u8FC7\u65B0\u624B\u4E2D\u5FC3\u533A\uFF08\u2264 Lv.20\uFF09\u5339\u914D\u4E0A\u9650\uFF0C\u8FDB\u56FE\u5C06\u8FDB\u5165\u300C\u4E2D\u5FC3\u533A 21+\u300D\u3002`);
  }
  if (mode === "pvps") {
    alerts.push(
      "PvPS \u8D5B\u5B63 2 \u751F\u6548 6 \u9879\u5168\u5C40\u8BCD\u6761\uFF08\u6B27\u5143\u8DF3\u86A4/\u65E0\u4FDD\u9669/UNTAR \u5DE1\u903B\uFF09\uFF1A\u7ECF\u8FC7 UNTAR \u68C0\u67E5\u7AD9\u8BF7\u6536\u67AA\u6162\u8D70\u5E76\u6838\u5BF9\u65E0\u7EBF\u7535\u72B6\u6001\u3002"
    );
  }
  if (Array.isArray(args.selected_modifiers) && args.selected_modifiers.length && db.season) {
    const ev = evaluateModifiers(db, { selected: args.selected_modifiers });
    if (ev.validation && !ev.validation.valid) {
      alerts.push(
        `\u5DF2\u9009 S2 \u8BCD\u6761\u5F53\u524D\u4E0D\u5408\u6CD5\uFF08\u4F59\u989D ${ev.validation.balance}\uFF0C\u51B2\u7A81 ${ev.validation.conflicts.length} \u7EC4\uFF09\uFF0C\u8FDB\u8D5B\u5B63\u524D\u8BF7\u5148\u8C03\u6574\u914D\u70B9\u3002`
      );
    }
  }
  if (!hasExactProgress) {
    alerts.push(
      "\u5F53\u524D\u672A\u63D0\u4F9B\u5DF2\u5B8C\u6210\u4EFB\u52A1\u5217\u8868\uFF1A\u5DF2\u6309\u4EBA\u7269\u7B49\u7EA7\u7A97\u53E3\u7B5B\u9009\u5019\u9009\u4EFB\u52A1\uFF1B\u4F20\u5165 completed_tasks \u6216 X-TarkovTracker-Token \u53EF\u7CBE\u786E\u9501\u5B9A 100% \u53EF\u63A5\u524D\u7F6E\u3002"
    );
  }
  const pmcExtracts = ((focusMapObj == null ? void 0 : focusMapObj.extracts) || []).filter((e) => e.faction !== "scav").map((e) => e.name);
  const scavExtracts = ((focusMapObj == null ? void 0 : focusMapObj.extracts) || []).filter((e) => e.faction === "scav").map((e) => e.name);
  const transits = (focusMapObj == null ? void 0 : focusMapObj.transits) || [];
  const bosses = (focusMapObj == null ? void 0 : focusMapObj.bosses) || [];
  const mLines = ["flowchart LR"];
  mLines.push(`  PREP["01 \u6218\u524D\u6574\u5907<br/>\u94A5\u5319 ${enrichedKeys.length} \u628A \xB7 \u9053\u5177 ${bringItems.length} \u4EF6"]`);
  const shown = chosenEntries.slice(0, 5);
  shown.forEach((x, idx) => {
    const badge = x.readiness === "active" ? " [\u8FDB\u884C\u4E2D]" : x.task.kappa ? " [Kappa]" : "";
    mLines.push(`  T${idx}["${safeMermaid(x.task.name + badge, 26)}"]`);
    mLines.push(`  PREP --> T${idx}`);
  });
  if (!shown.length) {
    mLines.push('  T0["\u672C\u56FE\u6682\u65E0\u5F85\u6E05\u4EFB\u52A1<br/>\u6309\u641C\u522E/\u5237 Boss \u8DEF\u7EBF\u63A8\u8FDB"]');
    mLines.push("  PREP --> T0");
  }
  const exLabel = pmcExtracts.length ? `03 \u64A4\u79BB<br/>${safeMermaid(pmcExtracts.slice(0, 3).join(" / "), 32)}` : "03 \u5B89\u5168\u64A4\u79BB";
  mLines.push(`  EX["${exLabel}"]`);
  (shown.length ? shown : [0]).forEach((_, idx) => mLines.push(`  T${idx} --> EX`));
  if (upcomingTasks.length) {
    mLines.push(`  NEXT["04 \u4E0B\u6B65\u89E3\u9501<br/>${safeMermaid(upcomingTasks[0].name, 26)}"]`);
    mLines.push("  EX --> NEXT");
  } else if (transits.length) {
    mLines.push(`  TR["\u8F6C\u56FE\u901A\u9053<br/>${safeMermaid(transits.slice(0, 2).join(" / "), 26)}"]`);
    mLines.push("  EX -.-> TR");
  }
  const mermaid = mLines.join("\n");
  const taskOutputs = chosenEntries.map((x) => ({
    id: x.task.id,
    name: x.task.name,
    trader: x.task.trader,
    level: x.task.level,
    readiness: x.readiness,
    kappa: !!x.task.kappa,
    leadsToKappa: x.leadsToKappa,
    unlockImpact: x.unlockImpact,
    tags: x.tags,
    keys: x.task.keys || [],
    prereqsToVerify: x.missingPrereqs.slice(0, 3),
    objectives: (x.task.objectives || []).slice(0, 4).map((o) => o.text)
  }));
  const md = [
    `### \u{1F3AF} \u6218\u524D\u4F5C\u6218\u4E0E\u4E0B\u4E00\u6B65\u89C4\u5212 \xB7 ${focusMap}\uFF08${mode.toUpperCase()}\uFF09`,
    "",
    `> **\u753B\u50CF**\uFF1A${playerLevel ? `Lv.${playerLevel}` : "\u672A\u9650\u5B9A\u7B49\u7EA7"} \xB7 \u76EE\u6807 **${GOAL_META[goal].label}** \xB7 \u98CE\u683C **${STYLE_META[playstyle].label}**${hasExactProgress ? ` \xB7 \u5DF2\u540C\u6B65\u4E2A\u4EBA\u8FDB\u5EA6\uFF08\u5DF2\u6392\u9664 ${doneSet.size} \u4E2A\u5DF2\u5B8C\u6210\u4EFB\u52A1\uFF09` : ""}`,
    "",
    "#### 1. \u884C\u52A8\u6267\u884C\u62D3\u6251",
    "```mermaid",
    mermaid,
    "```",
    "",
    !requestedMap && mapRecommendations.length > 1 ? [
      "#### 2. \u63A8\u8350\u4F18\u5148\u51FA\u51FB\u5730\u56FE\u6392\u884C",
      "| \u6392\u5E8F | \u5730\u56FE | \u63A8\u8350\u7406\u7531 | Boss \u6700\u9AD8\u6982\u7387 | \u6218\u5C40\u65F6\u957F |",
      "| --- | --- | --- | --- | --- |",
      ...mapRecommendations.slice(0, 4).map(
        (m, i) => `| ${i === 0 ? "**#1 \u63A8\u8350**" : "#" + (i + 1)} | **${m.map}** | ${m.reason} | ${m.topBoss} | ${m.duration ? m.duration + "m" : "\u2014"} |`
      ),
      ""
    ].join("\n") : "",
    `#### ${!requestedMap && mapRecommendations.length > 1 ? "3" : "2"}. \u672C\u5C40\u4E32\u8054\u4EFB\u52A1\u6E05\u5355\uFF08${taskOutputs.length} \u9879\uFF09`,
    taskOutputs.length ? [
      "| \u4EFB\u52A1 | \u5546\u4EBA / \u7B49\u7EA7 | \u4F18\u5148\u7EA7\u6807\u7B7E | \u5FC5\u5E26\u94A5\u5319 | \u9996\u8981\u76EE\u6807 |",
      "| --- | --- | --- | --- | --- |",
      ...taskOutputs.map(
        (t) => `| **${t.name}** | ${t.trader} ${t.level ? "Lv." + t.level : ""} | ${t.tags.join(" / ") || "\u5019\u9009"} | ${t.keys.join("\u3001") || "\u2014"} | ${(t.objectives[0] || "\u2014").replaceAll("|", "/")} |`
      )
    ].join("\n") : "- \u5F53\u524D\u6761\u4EF6\u4E0B\u672C\u56FE\u65E0\u5339\u914D\u4EFB\u52A1\uFF0C\u53EF\u5207\u6362\u81F3\u4E0A\u65B9\u63A8\u8350\u5730\u56FE\u6216\u8F6C\u4E3A\u641C\u522E/\u5237 Boss \u5C40\u3002",
    "",
    "#### \u6218\u524D\u5FC5\u5E26\u94A5\u5319\u4E0E\u9053\u5177",
    enrichedKeys.length ? enrichedKeys.map(
      (k) => `- [ ] \u{1F511} **${k.name}**\uFF08${k.flea ? "\u8DF3\u86A4\u7EA6 " + fmtRub(k.flea) : k.noFlea ? "\u7981\u8DF3\u86A4" : "\u6682\u65E0\u8DF3\u86A4\u4EF7"}${k.barter ? " \xB7 " + k.barter : ""}\uFF09`
    ).join("\n") : "- [x] \u672C\u6279\u4EFB\u52A1\u65E0\u5F3A\u5236\u94A5\u5319\u8981\u6C42",
    bringItems.length ? bringItems.map((b) => `- [ ] \u{1F4E1} **${b.name} \xD7${b.count}**\uFF08\u7528\u4E8E\uFF1A${b.tasks.join("\u3001")}\uFF09`).join("\n") : "- [x] \u65E0\u9700\u989D\u5916\u5E26\u5165\u6807\u8BB0\u5668\u6216\u5E72\u6270\u5668",
    "",
    `#### \u63A8\u8350\u5F39\u836F\u914D\u88C5\uFF08${ammoAdvice.guidance}\uFF09`,
    "| \u5F39\u836F | \u53E3\u5F84 | \u7A7F\u7532\u523B\u5EA6 | \u62A4\u7532\u5206\u7EA7 | \u8089\u4F24 | \u6E20\u9053 |",
    "| --- | --- | --- | --- | --- | --- |",
    ...ammoAdvice.recommendations.map((a) => {
      const src = [a.craft ? "\u5236\u9020:" + a.craft : "", a.barter ? "\u5151\u6362:" + a.barter : ""].filter(Boolean).join(" / ") || "\u5C40\u5185/\u76F4\u8D2D";
      return `| **${a.short || a.name}** | ${a.caliber} | \`${meterBar(a.pen, 65, 8)}\` **${a.pen}** | ${a.armorClass} | ${a.pellets ? `${a.dmg}\xD7${a.pellets}` : a.dmg} | ${src} |`;
    }),
    "",
    lootRadar.length ? [
      "#### \u5C40\u5185\u300C\u987A\u8DEF\u7559\u7269\u300DFIR \u96F7\u8FBE\uFF08\u6478\u5230\u4F18\u5148\u585E\u5B89\u5168\u7BB1\uFF09",
      ...lootRadar.map(
        (it) => `- **${it.name}**\uFF08${it.slots} \u683C \xB7 ${it.reasons.join(" / ")}\uFF09${it.craftShortcut ? ` \xB7 \u4E5F\u53EF\u85CF\u8EAB\u5904\u9020\uFF1A${it.craftShortcut}` : ""}`
      ),
      ""
    ].join("\n") : "",
    bosses.length || pmcExtracts.length ? [
      `#### \u5730\u56FE\u6001\u52BF\u4E0E\u64A4\u79BB\uFF08${focusMap}${focusMapObj ? ` \xB7 ${focusMapObj.duration}m \xB7 ${focusMapObj.players}\u4EBA` : ""}\uFF09`,
      bosses.length ? "- **Boss / \u7279\u6B8A\u52BF\u529B**\uFF1A" + bosses.slice(0, 5).map((b) => `${b.name} ${b.chance}%`).join(" \xB7 ") : "- \u65E0\u56FA\u5B9A Boss \u5237\u65B0",
      pmcExtracts.length ? "- **PMC / \u901A\u7528\u64A4\u79BB**\uFF1A" + pmcExtracts.join(" \xB7 ") : "",
      transits.length ? "- **\u8F6C\u56FE\u901A\u9053**\uFF1A" + transits.join(" \xB7 ") : "",
      ""
    ].filter(Boolean).join("\n") : "",
    upcomingTasks.length ? [
      "#### \u4E0B\u4E00\u6B65\u8854\u63A5\u4E0E\u5546\u4EBA\u95E8\u69DB",
      ...upcomingTasks.slice(0, 4).map((u) => `- \u23ED\uFE0F **${u.name}**\uFF08${u.trader}\uFF09\u2014 ${u.blocker}`),
      ...traderMilestones.filter((m) => m.urgent).slice(0, 4).map((m) => `- \u{1F4C8} **${m.trader}**\uFF1A${m.note}`),
      ""
    ].join("\n") : "",
    alerts.length ? "#### \u26A0\uFE0F \u6218\u524D\u63D0\u9192\n" + alerts.map((a) => `- ${a}`).join("\n") : ""
  ].filter(Boolean).join("\n").trim();
  return {
    mode,
    profile: {
      playerLevel,
      goal,
      goalLabel: GOAL_META[goal].label,
      playstyle,
      playstyleLabel: STYLE_META[playstyle].label,
      focusTrader: args.focus_trader || null,
      preferredCaliber: args.preferred_caliber || null,
      exactProgressUsed: hasExactProgress,
      completedTasksCount: doneSet.size,
      activeTasksCount: activeSet.size,
      remainingTasksCount: remainingCount,
      unresolvedInputs: [...adhocDone.unresolved, ...adhocActive.unresolved]
    },
    recommendedMap: focusMap,
    autoSelectedMap: !requestedMap,
    mapRecommendations: mapRecommendations.slice(0, 5),
    metrics: [
      { label: "\u4E3B\u6218\u5730\u56FE", value: focusMap, tone: "accent" },
      { label: "\u4E32\u8054\u4EFB\u52A1", value: String(taskOutputs.length), tone: "emerald" },
      { label: "\u5FC5\u5E26\u94A5\u5319", value: String(enrichedKeys.length), tone: enrichedKeys.length ? "accent" : "" },
      { label: "\u63A8\u8350\u7A7F\u7532", value: "\u2265 " + ammoAdvice.targetPen, tone: "" }
    ],
    tasks: taskOutputs,
    upcomingTasks,
    loadout: {
      keys: enrichedKeys,
      bringItems,
      ammoAdvice
    },
    lootRadar,
    mapIntel: {
      name: focusMap,
      duration: (focusMapObj == null ? void 0 : focusMapObj.duration) || null,
      players: (focusMapObj == null ? void 0 : focusMapObj.players) || null,
      bosses,
      pmcExtracts,
      scavExtracts,
      transits
    },
    traderMilestones: traderMilestones.slice(0, 6),
    alerts,
    mermaid,
    markdown: md
  };
}
module.exports = { buildPreRaidPlan, GOALS, PLAYSTYLES, GOAL_META, STYLE_META };
