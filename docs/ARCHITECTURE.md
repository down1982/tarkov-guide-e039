# Tarkov Guide [e039] — 总体架构设计

> - **Short ID**：e039（仓库 / 目录 / 人类引用：tarkov-guide-e039）
> - **Full UUID**：e039b329-6dad-4a2f-bf70-2613209245f2（manifest.json / MCP Server / 全局机器唯一标识，长短 ID 前缀一致、天然并存）

## 1. 设计原则

1. **静态数据与动态推理彻底分离**：95% 的查询通过静态 JSON / CDN / 轻量检索完成，尽量减少服务器常驻与带宽压力。
2. **一份标准数据源，多端消费**：
   - 本地 AI Agent（通过 Remote MCP 或 `llms.txt`）
   - 公开 Web 攻略站（通过 EdgeOne Pages / Cloudflare Pages + Workers）
   - 微信小程序（通过 CloudBase 云存储 / 云函数）
3. **严格合规与成本可控**：
   - **小程序端**：仅通过小程序基础库或小程序云函数调用微信云开发 AI 资源包（遵循[成长计划来源治理规则](https://docs.cloudbase.net/ai/ai-inspire-plan-guide)），**禁止任何外部反代**；单次请求上下文严格压缩至 `<= 6K–8K Tokens`（远低于官方 50K Token 风控线）。
   - **Web / MCP 端**：Web 免费问答通过独立边缘代理转发公益 OpenAI 兼容 API（环境变量配置，不写死密钥），内置 IP 限流、输入长度限制、领域 System Prompt 锁死与防滥用校验；Remote MCP 仅做结构化数据与攻略检索，不消耗推理额度。

---

## 2. 推荐目录结构

```text
tarkov-guide-e039/
├── .github/
│   └── workflows/
│       └── sync-data.yml           # 定时同步 tarkov.dev + 重建检索索引与 llms.txt
├── data/
│   ├── generated/                  # 自动生成的标准化数据（pve / pvp / pvps）
│   │   ├── manifest.json           # 版本号、更新时间、各模式摘要
│   │   ├── tasks.json              # 任务与依赖边、Kappa/赛季标记
│   │   ├── hideout.json            # 藏身处设施与升级材料
│   │   ├── items.json              # 留物清单与关键物品
│   │   └── search-index.json       # 轻量倒排/关键词检索索引
│   ├── guides/                     # 人工+AI共维护的中文机制软攻略 (Markdown + frontmatter)
│   │   ├── season2-untar-control.md
│   │   ├── kappa-requirements.md
│   │   └── pve-getting-started.md
│   └── llms.txt                    # 面向 Agent 的标准入口清单
├── packages/
│   ├── data-pipeline/              # 数据同步、清洗、赛季补丁合并、索引构建脚本
│   └── mcp-web/                    # Cloudflare Workers / EdgeOne 边缘服务
│       ├── src/mcp/                # Streamable HTTP Remote MCP 工具集
│       ├── src/chat/               # 公益 API 转发代理（限流 + RAG 检索 + SSE）
│       └── web/                    # 轻量公开 Web 攻略与聊天前端
├── apps/
│   └── miniprogram/                # 微信小程序源码（工具页 + 攻略问答 + CloudBase）
│       ├── miniprogram/
│       └── cloudfunctions/         # 微信云函数（数据同步/检索/合法调用 CloudBase AI）
└── docs/
    ├── ARCHITECTURE.md
    └── DEPLOYMENT.md               # EdgeOne/CF 部署与小程序提审/云开发配置指南
```

---

## 3. 核心接口契约

### 3.1 Remote MCP 工具建议（只读、零推理成本）
- `search_tasks(query, mode, trader, kappa_only, season_only)`
- `get_task_detail(task_id_or_name, mode)`（含前置链、解锁后续、目标、物品需求）
- `search_items(query, fir_only, usage)`（任务/藏身处/收藏家用途聚合）
- `get_hideout_requirements(station, level)`
- `search_guides(query, tag)`（检索 `data/guides/*.md` 机制与版本攻略）
- `get_meta_manifest()`（返回当前游戏版本、数据同步时间、可用攻略列表）

### 3.2 小程序端策略与审核考量
- **无 AI 降级能力**：通过配置开关（如 `ENABLE_AI_QA`）将「工具查表/静态攻略」与「AI 垂直问答」解耦；即使个人类目审核暂不支持自由对话，也能先独立上线纯工具版小程序并复用同一套数据源。
- **Prompt 体积控制**：云函数/端侧检索命中的 Top-K 任务与攻略片段拼装后控制在 4K～8K Token 内，严守单次输入 < 50K Token 安全边界。
