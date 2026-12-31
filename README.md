# Tarkov Guide [e039]

> Project ID: `e039` / `e039b329-6dad-4a2f-bf70-2613209245f2`

开源的《逃离塔科夫》**标准化实时数据源 + Remote MCP + 轻量 Web 问答 + 微信小程序（CloudBase）** 一体化攻略项目。

> 核心思路：把「高流量静态结构化数据」和「低流量动态 AI 推理」彻底解耦——同一份公开版本化数据源同时服务 **本地 AI Agent（MCP / `llms.txt`）**、**Web 免费在线攻略** 和 **微信小程序**。

## 三大核心模块

1. **标准数据源层 (`packages/data-pipeline` + `data/`)**
   - GitHub Actions 定时同步 `tarkov.dev`（`pve` / `regular` / `pvp-season` 全三模式），输出紧凑、面向 AI 检索与前端直读的标准化 JSON（任务树、Kappa 门槛、藏身处、留物、商人、赛季任务）。
   - 维护带版本号的中文机制软攻略 Markdown（例如 1.4 赛季 UNTAR 巡逻队规则、赛季特质配点思路、3x4 新版门槛说明等）与 `llms.txt` 索引。
2. **Remote MCP 与轻量 Web 问答层 (`packages/mcp-web`)**
   - 部署于无服务器边缘节点（Cloudflare Workers / 腾讯云 EdgeOne Pages），提供公开 **Streamable HTTP Remote MCP**（供 Codex / Claude Code / Antigravity / Cursor 等本地 Agent 一键接入）。
   - 提供轻量公开 Web 攻略检索与 AI 问答入口，支持接入公益 OpenAI 兼容 API（含 IP 限流、Prompt 约束、防中转滥用保护）及 BYOK。
3. **微信小程序端 (`apps/miniprogram` + `cloudfunctions/`)**
   - 基于 **微信云开发（CloudBase）** 构建移动端查表与垂直攻略工具（任务、留物、藏身处、机制速查卡 + 攻略智能问答）。
   - 严格遵守微信 **小程序成长计划（三期 2027-01-01 ~ 2027-06-30）** 调用来源治理规范：仅通过小程序基础库或小程序云函数/云托管调用官方 AI 资源包，严禁任何外部反代绕过，且严格控制单次 Prompt 远低于 50K Token 风控线。

## 与 `TarkovOffline` 的边界

- [`down1982/TarkovOffline`](https://github.com/down1982/TarkovOffline)：面向个人私有部署的离线进度追踪与本地 OCR 识图同步。
- `down1982/tarkov-guide-e039`（本仓库）：面向公众与所有 Agent 的公开标准数据源、Remote MCP、公开攻略站与微信小程序。

## 架构与路线图

详见 [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) 与 [GitHub Issues](https://github.com/down1982/tarkov-guide-e039/issues)。

## License

MIT License. 游戏数据来源于社区开源 API [`tarkov.dev`](https://tarkov.dev/)，非 Battlestate Games 官方项目。
