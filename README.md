<p align="left">
  <img src="./assets/icon-512.png" alt="Tarkov Guide e039 icon" width="76" height="76" />
</p>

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
| `npm run sync` | 从 tarkov.dev 同步三模式全量事实数据（任务/留物/钥匙/装备/地图/弹药/制造/兑换/商人/威望），生成索引、攻略及小程序离线包 |
| `npm run mini` | 从现有快照重新打包小程序和云函数（含跨模式去重与字符串驻留压缩，保持 < 2 MiB） |
| `npm run check && npm test` | 校验格式、语法、全量快照、接口、微信模板及 58 项 1.4.0 防幻觉、全数据集、战前规划、可视化指引与进度过滤评测集 |
| `npm run smoke` | 本地 Worker、15 工具 + 5 Prompts MCP SDK、Chrome（1366/390 含战前规划与 Agent 可视化指引页）和 EdgeOne 适配验收 |
| `npm run deploy -- --dry-run` | 检查 Workers 发布包与绑定，不上线 |

参阅 [数据约定](docs/DATA.md)、[部署与验收手册](docs/DEPLOYMENT.md)、[小程序提审准备清单](docs/MINIPROGRAM_SUBMISSION.md)、[路线图与边界](docs/ROADMAP.md)、[本地验收记录](docs/VERIFICATION.md) 和 [Agent 索引](data/llms.txt)。三端复用 `packages/shared` 的检索与路线逻辑，生成文件由构建脚本维护。

## 三大核心模块

1. **标准数据源与中文知识层 (`packages/data-pipeline` + `data/`)**
   - GitHub Actions 定时同步 `tarkov.dev`（`pve` / `regular` / `pvp-season` 全三模式），输出覆盖游戏核心事实的紧凑标准化 JSON：任务树与所属地图/必带钥匙、Kappa 门槛、**1,568 件**留物/钥匙/护甲/容器/高价战利品（含防弹等级/耐久/容量/模式参考价）、**18 张地图**（战局时长、玩家数、Boss 与 UNTAR 势力刷新率、PMC/Scav 撤离点与转图通道）、**201 种弹药**（口径/肉伤/弹丸数/穿甲/甲伤/初速/曳光）、**243 条藏身处 FIR 制造配方**、**850+ 条商人以物易物兑换**、**16 位商人 LL1–LL4 升级门槛**与 **6 级威望（Prestige）条件**。
   - 维护独立中文黑话别名表 [data/aliases_zh.json](data/aliases_zh.json)（覆盖 210+ 商人、地图、设施、任务、44 件收藏品、实验室门卡/标记钥匙及高频留物俗称）、5 篇 1.4.0 中文机制攻略 Markdown（含新图「末路」、赛季 2 UNTAR 6 全局词条与 `Kappa Protocol -8`、三模式留物法则）与标准 `llms.txt` 入口。
2. **Remote MCP 与轻量 Web 问答层 (`packages/mcp-web` + `edge-functions/`)**
   - 部署于无服务器边缘节点（Cloudflare Workers / 腾讯云 EdgeOne Pages）或本机 Tailscale 私网，提供公开 **Streamable HTTP Remote MCP（`/mcp`）**，暴露 **15 个只读工具 + 5 套内置可视化 Prompts**：除全维度结构化查询与可视化简报 `render_visual_guide` 外，核心新增 **`build_pre_raid_plan`（智能战前规划引擎）** 与 **`pre_raid_planner` Prompt**——只需一句简单提示（如人物等级/目标/已清任务），即可全自动综合任务前置 DAG、Kappa 依赖主线、优先出击地图评分、必带钥匙与商人兑换替代、针对 Boss 护甲与打法定制的穿甲弹药、局内顺路 FIR 留物雷达（含藏身处 FIR 制造捷径）与商人 LL2–LL4 升级里程碑，输出带 Mermaid 拓扑的完整作战计划；支持可选请求头 `X-TarkovTracker-Token`（`PVE_`/`PVP_`/`SZN_`）单次请求级精确锁定个人进度（零落库、`Cache-Control: no-store`）。
   - 提供深灰石板暗色 Web 攻略检索、**交互式「战前规划」工作台**（自动推荐优先出击地图、动态切换目标/风格/商人/口径、仅内存态一键排除已完成任务、一键复制完整 Markdown 作战书或 Agent 极简 Prompt）与**交互式「Agent 指引」工作台**（工作流示意图、5 客户端一键接入配置生成、实时 `/mcp` 可视化演练场与图形/Markdown/JSON 三视图切换、15 工具与 5 Prompts 能力地图，零本地存储写入）及带 IP 限流/领域锁定的 `/api/chat`（支持 BYOK）。
3. **微信小程序端 (`apps/miniprogram` + `cloudfunctions/`)**
   - 原生工程采用深灰石板暗色体系与 **4 原生底部 `tabBar`**（任务 / 留物 / 情报 / 赛季）+ **`sub/` 分包**架构：主包仅 `~1.21 MiB`（留出 800+ KB 裕量）、`sub/` 分包 `~0.45 MiB`，离线内置自适应「战前规划」页（目标/打法切换、必带钥匙与商人兑换、推荐穿甲弹药、顺路 FIR 留物雷达、微信群转发卡片），以及黑话/弹药/地图/商人威望/FIR 制造与以物易物反查、纯本地进度勾选与 TarkovTracker JSON 离线导入、免 AI 赛季 2 词条互斥校验器。
   - 严格遵守微信 **小程序成长计划（三期 2027-01-01 ~ 2027-06-30）** 与 2026-12-24 来源治理规范：默认 `ENABLE_AI_QA = false` 纯工具过审（完整提审素材与隐私清单见 [MINIPROGRAM_SUBMISSION.md](docs/MINIPROGRAM_SUBMISSION.md)），仅通过小程序云函数校验来源并结合 `msgSecCheck` 调用官方 AI 资源包，严禁外部反代，单次 Prompt `<= 6000` 字节。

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
