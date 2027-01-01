# 竞品调研转化与路线图（Roadmap）

> 核实基准：2027-01-01（EFT Patch 1.4.0 / 赛季 2 UNTAR Control）

基于对中文攻略站、海外核心工具、AI/MCP 开源代理生态与微信/移动端共 34 个样本的竞品调研，生态呈现「**数据底座成熟、中文查表内卷、AI/MCP 与微信端双真空**」格局。本项目将调研结论严格按「已落地基线 / 下一阶段规划 / 坚决不做红线」拆解。

## 一、已落地能力（v1.0 → v1.6）

1. **三模式全量可靠数据与瘦身管线（`packages/data-pipeline` + `data/`）**
   - GitHub Actions 每日同步 `tarkov.dev` 三模式（`pve` / `pvp` / `pvps`）的任务、物品、藏身处、商人、地图、弹药、藏身处制造、商人以物易物、威望与赛季词典，失败保留上一版快照。
   - 覆盖 1,568 件留物/钥匙/护甲/容器/高价战利品（含 `ac`/`dur`/`cap`/`noEar` 与三模式价格）、18 张地图（战局时长、玩家数、Boss/UNTAR 刷新率、撤离点与转图）、201 种弹药、243 条 FIR 制造配方、850+ 条商人以物易物、16 位商人 LL1–LL4 门槛与 6 级威望条件。
   - 自动抽取任务所属地图 `maps`、必带钥匙 `keys`，并自动生成面向 Agent 的 [data/llms.txt](../data/llms.txt)。
2. **中文黑话别名库与 1.4.0 攻略底座（`data/aliases_zh.json` + `data/guides/`）**
   - 独立维护 210+ 高频黑话/简称映射（商人、地图、藏身处、任务、44 件收藏品、实验室门卡/标记钥匙及电子/医疗/大金件），全端直搜生效。
   - 5 篇 1.4.0 结构化中文机制攻略：Kappa 3×4 与赛季 `Kappa Protocol -8`、赛季 2 UNTAR 6 全局词条与无线电规则、新图「末路」（45 分钟、Jaeger 引路之手→邀请解锁链与三撤离点）、PvE 开荒速查、三模式隔离与留物四级判定原则。
3. **公开只读 Remote MCP（15 工具 + 5 可视化 Prompts）与轻量 Web 暗色站（`packages/mcp-web` + `edge-functions/`）**
   - Streamable HTTP `/mcp` 暴露 15 个只读工具（含自适应战前规划引擎 `build_pre_raid_plan` 与可视化指引 `render_visual_guide`，输出带 Mermaid 流程图、穿甲刻度条、钥匙兑换、FIR 留物雷达、商人升级里程碑与战前勾选清单的 Markdown 作战书）以及 5 套标准 MCP Prompts（`pre_raid_planner`、`raid_prep_brief`、`loot_keep_or_sell`、`ammo_ballistics_chart`、`s2_modifier_loadout`）。
   - Web 端采用深灰石板暗色体系与重绘战术矢量图标（`icon.svg` + `apple-touch-icon.png`），内置**交互式「战前规划」工作台**（支持等级/目标/风格/地图/商人/口径联动、仅内存态排除已完成任务、一键复制作战计划与 Agent Prompt）与**「Agent 指引」工作台**（工作流示意图、5 客户端一键配置生成、实时 `/mcp` 可视化演练场与 15 工具/5 Prompts 能力地图），支持 390px/1366px 零水平溢出、零 `localStorage`/`sessionStorage` 写入、免 AI 交互式 S2 词条配点校验与 IP 限流/领域锁定 `/api/chat`。
4. **微信小程序 CloudBase 双模暗色端（`apps/miniprogram/`）**
   - 原生 4 底部 `tabBar`（任务 / 留物 / 情报 / 赛季）+ `sub/` 分包架构：主包仅 `~1.21 MiB`、`sub/` 分包 `~0.45 MiB`（均远低于 2 MiB 上限），离线内置自适应战前规划页（目标/风格切换、钥匙兑换、推荐弹药、顺路 FIR 留物雷达、微信群转发卡片），支持纯本地进度勾选与 TarkovTracker JSON 导入、FIR 制造/商人兑换反查、威望与免 AI 赛季 2 词条互斥校验器。
   - 默认 `ENABLE_AI_QA = false` 纯工具查表过审（详见 [MINIPROGRAM_SUBMISSION.md](MINIPROGRAM_SUBMISSION.md)），满足主体与类目条件后可一键启用 CloudBase 成长计划三期 AI 资源包（严格遵循微信 2026-12-24 来源治理、内置 `msgSecCheck` 与 `< 6000` 字节 Prompt 硬上限）。
5. **防幻觉自动化评测集（`tests/eval.test.mjs`）**
   - 58 项 1.4.0 核心断言（黑话与钥匙卡消歧、三模式零串库、留卖判定、路线与地图情报、弹药/制造/兑换/商人/威望、S2 56 词条与 47 对互斥校验、`TarkovTracker.org` 只读进度过滤、可视化简报、自适应战前规划 DAG/等级门禁/弹药与留物雷达、末路/UNTAR/弹药/Boss RAG 召回、越狱与提示注入拒答），随 CI 每次提交自动回归。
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
