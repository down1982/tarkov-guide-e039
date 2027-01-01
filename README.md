# Tarkov Guide [e039]

> Project ID: `e039` / `e039b329-6dad-4a2f-bf70-2613209245f2`

开源的《逃离塔科夫》**标准化实时数据源 + Remote MCP + 轻量 Web 问答 + 微信小程序（CloudBase）** 一体化攻略项目。

> 核心思路：把「高流量静态结构化数据」和「低流量动态 AI 推理」彻底解耦——同一份公开版本化数据源同时服务 **本地 AI Agent（MCP / `llms.txt`）**、**Web 免费在线攻略** 和 **微信小程序**。

## 本地启动

使用 Node.js 24，在仓库根目录运行：

```sh
npm ci
npm run dev
```

打开终端给出的地址（通常为 http://127.0.0.1:8787/ ）。浏览器直接查表，Agent 将该地址加上 `/mcp` 即可接入。随仓库提供三模式快照。模型凭据未配置时仅问答不可用。微信开发者工具直接导入 [apps/miniprogram](apps/miniprogram)，离线版默认关闭云服务与问答。

|命令|用途|
|---|---|
|`npm run sync`|从 tarkov.dev 同步三模式，生成索引、攻略及小程序离线包|
|`npm run mini`|从现有快照重新打包小程序和云函数|
|`npm run check && npm test`|校验格式、语法、快照、接口和微信模板|
|`npm run smoke`|本地 Worker、MCP SDK、浏览器和 EdgeOne 适配验收|
|`npm run deploy -- --dry-run`|检查 Workers 发布包与绑定，不上线|

参阅 [数据约定](docs/DATA.md)、[部署与验收手册](docs/DEPLOYMENT.md)、[本地验收记录](docs/VERIFICATION.md) 和 [Agent 索引](data/llms.txt)。三端复用 packages/shared 的检索逻辑，生成文件由构建脚本维护。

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
