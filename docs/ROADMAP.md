# 竞品调研转化与路线图（Roadmap）

> 核实基准：2027-01-01（EFT Patch 1.4.0 / 赛季 2 UNTAR Control）

基于对中文攻略站、海外核心工具、AI/MCP 开源代理生态与微信/移动端共 34 个样本的竞品调研，生态呈现「**数据底座成熟、中文查表内卷、AI/MCP 与微信端双真空**」格局。本项目将调研结论严格按「已落地基线 / 下一阶段规划 / 坚决不做红线」拆解。

## 一、已落地能力（v1.0 → v1.3）

1. **三模式标准数据与瘦身管线（`packages/data-pipeline` + `data/`）**
   - GitHub Actions 每日同步 `tarkov.dev` 三模式（`pve` / `pvp` / `pvps`）的任务、物品、藏身处、商人、地图与中文词典，失败保留上一版快照。
   - 自动抽取任务所属地图 `maps`、必带钥匙 `keys` 及物品三模式跳蚤参考价、单格体积、禁跳蚤标记与最高商人回收价。
   - 自动生成面向 Agent 的 [data/llms.txt](../data/llms.txt)。
2. **中文黑话别名库与 1.4.0 攻略底座（`data/aliases_zh.json` + `data/guides/`）**
   - 独立维护 190+ 高频黑话/简称映射（商人、地图、藏身处、任务、44 件收藏品及电子/医疗/大金件），全端直搜生效。
   - 5 篇 1.4.0 结构化中文机制攻略：Kappa 3×4 与赛季 `Kappa Protocol -8`、赛季 2 UNTAR 6 全局词条与无线电规则、新图「末路」进入与三撤离点条件、PvE 开荒速查、三模式隔离与留物四级判定原则。
3. **公开只读 Remote MCP（8 工具）与轻量 Web 暗色站（`packages/mcp-web` + `edge-functions/`）**
   - Streamable HTTP `/mcp` 暴露 8 个低 Token 只读工具：`get_meta_manifest`、`search_tasks`（支持地图/商人/等级筛选）、`get_task_detail`、`search_items`（含模式感知 `advice` 留卖建议）、`get_hideout_requirements`、`search_guides`、`plan_map_route`（多任务按地图串联、必带钥匙与标记道具汇总）、`get_s2_modifiers`（赛季 2 全部 6 全局 + 56 个人词条查询、点数余额 `>= 0` 与 47 对双向对称互斥校验）。
   - Web 端采用深灰石板暗色体系（零大橙色块、390px/1366px 零水平溢出、零 `localStorage`/`sessionStorage` 写入），内置免 AI 交互式 S2 词条配点校验与合法随机生成，并具备 IP 限流与领域锁定 `/api/chat`。
4. **微信小程序 CloudBase 双模暗色端（`apps/miniprogram/`）**
   - 全页统一深灰石板暗色设计，内置三模式离线包（经跨模式价格分离去重控制在 ~1.24 MiB，远低于 2 MiB 上限），包含纯工具免 AI 的 S2 词条互斥校验 Tab。
   - 默认 `ENABLE_AI_QA = false` 纯工具查表过审，满足主体与类目条件后可一键启用 CloudBase 成长计划三期 AI 资源包（严格遵循微信 2026-12-24 来源治理与 `< 6000` 字节 Prompt 硬上限）。
5. **防幻觉自动化评测集（`tests/eval.test.mjs`）**
   - 40 项 1.4.0 核心断言（黑话消歧、三模式零串库、留卖判定、路线与钥匙聚合、S2 56 词条与 47 对互斥校验、`TarkovTracker.org` 只读进度过滤、末路/UNTAR RAG 召回、越狱与提示注入拒答），随 CI 每次提交自动回归。
6. **`TarkovTracker.org` 只读进度联动（`packages/shared/progress.js` + `packages/mcp-web/src/tracker/`）**
   - 严格对接官方网关 `https://api.tarkovtracker.org/progress` 与模式前缀令牌（`PVE_`/`PVP_`/`SZN_`），Web 端支持仅内存态令牌导入或离线 JSON 解析（零 `localStorage`/`sessionStorage`，服务端绝不落库），MCP 支持 `X-TarkovTracker-Token` 单次请求级动态过滤并强制 `Cache-Control: no-store`。

## 二、后续迭代规划（线上发布）

1. **生产域名部署与微信小程序提审上架（Issue #4）**：
   - Cloudflare Workers / 腾讯云 EdgeOne 绑定正式域名，实测 HTTPS、平台限流与 SSE。
   - 使用真实 AppID + 微信开发者工具体验版复验 CloudBase 成长计划三期资源包与纯工具版提审流程。

## 三、坚决不做（边界红线）

- **不做自研高清交互式地图与标点引擎**：避免与 `eftarkov.com` / `MapGenie` / `tarkov.dev` 内卷高维护地图切片，聚焦结构化文字方位、钥匙清单与路线串联。
- **不做桌面端日志监听 / 截屏定位 / OCR 扫包客户端**：坚守纯站外只读、零进程接触、零封号风险定位（本地 OCR 进度追踪归属独立私有仓库 `TarkovOffline`）。
- **不做自建跳蚤爬虫集群与重度 3D 改枪模拟器**：完全复用开源 `tarkov.dev` 标准数据底座。
- **不在个人主体微信小程序内硬上或绕过审核做自由 AI 聊天**：严守 `ENABLE_AI_QA` 双模开关与微信来源治理规则。
