# Tarkov Guide [e039]

> Project ID: `e039` / `e039b329-6dad-4a2f-bf70-2613209245f2`

开源的《逃离塔科夫》1.4.0（第 2 赛季 UNTAR Control）**标准化实时数据源 + Remote MCP + 轻量 Web 问答 + 微信小程序（CloudBase）** 一体化攻略项目。

> 核心思路：把「高流量静态结构化数据」和「低流量动态 AI 推理」彻底解耦——同一份公开版本化数据源同时服务 **本地 AI Agent（MCP / `llms.txt`）**、**Web 免费在线攻略** 和 **微信小程序**。

## 本地启动

使用 Node.js 22+（推荐 Node.js 24），在仓库根目录运行：

```sh
npm ci
npm run dev
```

打开终端给出的地址（通常为 http://127.0.0.1:8787/ ）。浏览器直接查表，Agent 将该地址加上 `/mcp` 即可接入。随仓库提供三模式快照。模型凭据未配置时仅问答不可用。微信开发者工具直接导入 [apps/miniprogram](apps/miniprogram)，离线版默认关闭云服务与问答。

| 命令 | 用途 |
| --- | --- |
| `npm run sync` | 从 tarkov.dev 同步三模式（含地图与价格），生成索引、攻略及小程序离线包 |
| `npm run mini` | 从现有快照重新打包小程序和云函数（含跨模式价格去重，保持 < 2 MiB） |
| `npm run check && npm test` | 校验格式、语法、快照、接口、微信模板及 40 项 1.4.0 防幻觉、词条与进度过滤评测集 |
| `npm run smoke` | 本地 Worker、8 工具 MCP SDK、Chrome（1366/390 含词条校验）和 EdgeOne 适配验收 |
| `npm run deploy -- --dry-run` | 检查 Workers 发布包与绑定，不上线 |

参阅 [数据约定](docs/DATA.md)、[部署与验收手册](docs/DEPLOYMENT.md)、[路线图与边界](docs/ROADMAP.md)、[本地验收记录](docs/VERIFICATION.md) 和 [Agent 索引](data/llms.txt)。三端复用 `packages/shared` 的检索与路线逻辑，生成文件由构建脚本维护。

## 三大核心模块

1. **标准数据源与中文知识层 (`packages/data-pipeline` + `data/`)**
   - GitHub Actions 定时同步 `tarkov.dev`（`pve` / `regular` / `pvp-season` 全三模式），输出紧凑、面向 AI 检索与前端直读的标准化 JSON（任务树与所属地图/必带钥匙、Kappa 门槛、藏身处、留物用途与模式隔离参考价）。
   - 维护独立中文黑话别名表 [data/aliases_zh.json](data/aliases_zh.json)（覆盖 190+ 商人、地图、设施、任务、44 件收藏品及高频留物俗称）、5 篇 1.4.0 中文机制攻略 Markdown（含新图「末路」、赛季 2 UNTAR 6 全局词条与 `Kappa Protocol -8`、三模式留物法则）与标准 `llms.txt` 入口。
2. **Remote MCP 与轻量 Web 问答层 (`packages/mcp-web` + `edge-functions/`)**
   - 部署于无服务器边缘节点（Cloudflare Workers / 腾讯云 EdgeOne Pages），提供公开 **Streamable HTTP Remote MCP（`/mcp`）**，暴露 8 个只读工具：`get_meta_manifest`、`search_tasks`、`get_task_detail`、`search_items`（含模式留卖建议）、`get_hideout_requirements`、`search_guides`、`plan_map_route`（多任务按图路线与必带钥匙汇总）、`get_s2_modifiers`（赛季 2 6 全局 + 56 个人词条 + 47 对互斥校验）。支持可选请求头 `X-TarkovTracker-Token`（`PVE_`/`PVP_`/`SZN_`）单次请求级按个人进度过滤已完成任务与藏身处（零落库、响应强制 `Cache-Control: no-store`）。
   - 提供深灰石板暗色 Web 攻略检索（地图/商人筛选、本图路线汇总、模式留卖价签、交互式赛季 2 词条互斥校验与合法随机配点、仅内存态 `TarkovTracker.org` 只读进度过滤，零本地存储写入）与带 IP 限流/领域锁定的 `/api/chat`（支持 BYOK）。
3. **微信小程序端 (`apps/miniprogram` + `cloudfunctions/`)**
   - 原生工程统一为深灰石板暗色风格，内置三模式离线查表包（约 1.24 MiB），支持黑话搜索、地图/商人筛选、任务前置链跳转、必带钥匙、留卖建议与免 AI 赛季 2 词条互斥校验器。
   - 严格遵守微信 **小程序成长计划（三期 2027-01-01 ~ 2027-06-30）** 与 2026-12-24 来源治理规范：默认 `ENABLE_AI_QA = false` 纯工具过审，仅通过小程序基础库或小程序云函数调用官方 AI 资源包，严禁外部反代，单次 Prompt 严格控制在 `<= 6000` 字节（远低于 50K Token 风控线）。

## Agent 3 行接入示例

以本地预览地址 `http://127.0.0.1:8787/mcp`（上线后替换为你的部署域名 + `/mcp`）为例：

- **Codex CLI**：`codex mcp add tarkov-e039 --url http://127.0.0.1:8787/mcp`
- **Claude Code**：`claude mcp add --transport http tarkov-e039 http://127.0.0.1:8787/mcp`
- **Cursor / Cherry Studio / Antigravity MCP JSON**：

```json
{
  "mcpServers": {
    "tarkov-guide-e039": {
      "url": "http://127.0.0.1:8787/mcp"
    }
  }
}
```

## 与 `TarkovOffline` 的边界

- [`down1982/TarkovOffline`](https://github.com/down1982/TarkovOffline)：面向个人私有部署的离线进度追踪与本地 OCR 识图同步。
- `down1982/tarkov-guide-e039`（本仓库）：面向公众与所有 Agent 的公开标准数据源、Remote MCP、公开攻略站与微信小程序。

## 架构与路线图

详见 [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md)、[docs/ROADMAP.md](./docs/ROADMAP.md) 与 [GitHub Issues](https://github.com/down1982/tarkov-guide-e039/issues)。

## License

MIT License. 游戏数据来源于社区开源 API [`tarkov.dev`](https://tarkov.dev/)，非 Battlestate Games 官方项目。
