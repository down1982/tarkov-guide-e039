# 部署与验收

## 1　先在本机验证

仓库根目录使用 Node.js 24 和 npm。快照已随仓库提供。首次运行、修改清洗逻辑或更新攻略时可联网同步。

```sh
npm ci
npm run sync
npm run check
npm test
npm run smoke
npm run deploy -- --dry-run
npm run dev
```

- 日常调试只需 `npm ci` 和 `npm run dev`。Windows PowerShell 禁止运行 npm.ps1 时换用 npm.cmd。Windows 冒烟测试使用已安装的 Chrome，Linux/macOS 先运行 `npx playwright install chromium`。
- `npm run sync` 同时执行 postsync 构建小程序与云函数副本。网络失败保留已有标准数据。离线重建仅使用上次完整拉取的 .cache，避免使用中断下载后的混合缓存。数据字段见 [DATA.md](DATA.md)。
- `npm run mini` 只重建小程序和云函数数据。勿直接改 generated、syncData/snapshot.js、guide/query.js、guide/context.js 或 guide/planner.js。共享逻辑源在 packages/shared。
- `npm run smoke` 在临时端口启动本地 Worker，用 MCP SDK、Chrome 和 EdgeOne 本地适配测试验收，退出后释放端口。测试不向模型发送真实问题。dry-run 只检查打包和绑定。
- `npm run dev` 的地址以终端为准，默认 http://127.0.0.1:8787/ 。静态页、/llms.txt、/data/generated/manifest.json 和 /mcp 无需模型。数据或网页源文件改变后重新启动以生成新资产。

## 2　Cloudflare Workers

1. 在 [Cloudflare 控制台](https://dash.cloudflare.com/) 确认目标账户和 workers.dev 子域。运行 `npx wrangler login` 和 `npx wrangler whoami` 核对身份。首次发布前确认 packages/mcp-web/wrangler.toml 的 name 未被其他项目占用，CHAT_LIMITER 的数值命名空间不与无关服务共享。
2. 本地可将 packages/mcp-web/.env.example 复制为同目录 .dev.vars。不要把该文件放进 web 或 dist。公益 API 必须独立于微信云开发，使用提供方授权的 HTTPS OpenAI 兼容流式接口。
3. 在根目录运行 `npm run deploy`。它构建静态资产并发布 Worker。仅查表和 MCP 可不填任何模型配置。需要问答时，在 Workers & Pages → 对应 Worker → Settings → Variables and Secrets 单独添加下表各值并部署配置。也可用 `npx wrangler secret put LLM_API_KEY --config packages/mcp-web/wrangler.toml` 交互输入。再次部署前核对远端变量保留策略，建议三个值都用 Secrets。
4. 需要自定义域名时在 Domains & Routes 添加域名，确认 HTTPS 可用。不要为 /mcp、/api/chat 或 /api/progress 缓存响应。用下文的检查清单在实际域名复验。

|变量|内容|
|---|---|
|LLM_BASE_URL|服务端固定的基础地址，例如 `https://your-provider.example/v1`，程序追加 `/chat/completions`|
|LLM_MODEL|提供方支持的模型标识|
|LLM_API_KEY|可选的公益密钥。留空时仅允许 BYOK，仍需指定地址与模型|

Web 的 BYOK 每次提交后清空，浏览器会把密钥交给站点及配置的服务商。公开提供前请向用户披露实际提供方，禁用请求体和鉴权日志。不要使用未知站点。服务器拒绝外部 Origin、自定义消息数组、模型和上游地址。仅接受单个 300 字符以内的问题，检索最多 4 条，限制输出 700 tokens。内容过滤不能保证消除提示注入，生产环境另设提供方日预算与告警。

[Workers 限流绑定](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/) 按接入位置计数，每个 IP 每 60 秒 6 次，不提供全网精确配额。429 表示限流，422 表示没有合法的领域命中，503 表示模型、限流绑定或数据未就绪，502 表示上游连接或响应异常。SSE 仅转发 sources、text、done 或 error。

### Agent 接入

支持 Streamable HTTP 的客户端使用站点根域后加 `/mcp`。例如在本地 Worker 启动后执行：

```sh
codex mcp add tarkov-e039 --url http://127.0.0.1:8787/mcp
```

服务采用[无状态 Streamable HTTP](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports)，POST 返回 JSON，通知返回 202，GET 返回 405。工具输出同时提供 structuredContent 和文本。浏览器同源限制不影响不带 Origin 的原生客户端。支持 pve、pvp、pvps，默认 pve；search_guides 省略模式查全库。分页默认 20，上限 50。

|工具|建议核对|
|---|---|
|get_meta_manifest|uuid、version 和三模式统计|
|search_tasks|`{"mode":"pvps","season_only":true,"query":"UNTAR"}` 或按 `map:"海关"` 筛选|
|get_task_detail|`{"task_id_or_name":"收藏家"}` 的 chain、unlocks、maps、keys、traders、objectives 和 items|
|search_items|`{"usage":"collector","fir_only":true,"limit":50}` 的 44 件收藏品及 `advice` 留卖建议|
|get_hideout_requirements|`{"station":"工作台","level":2}` 的升级材料|
|search_guides|`{"tag":"末路"}` 或 `{"tag":"UNTAR"}` 的机制规则|
|plan_map_route|`{"mode":"pve","map":"海关","max_level":15}` 的单图任务串联、地图情报、必带钥匙与标记道具|
|get_s2_modifiers|`{"selected":["Kappa 协议","强化安全箱"]}` 的点数余额（-10）与 1 组互斥冲突检测|
|get_map_info|`{"mode":"pve","map":"末路"}` 的 45 分钟战局时长、Povodyr 100% 刷新率、撤离点与转图通道|
|search_ammo|`{"query":"M855A1","min_pen":40}` 的穿甲分级、肉伤、甲伤、初速与跳蚤流通性|
|search_crafts|`{"query":"LEDX","role":"output"}` 的医疗站 FIR 制造配方与材料清单|
|search_barters|`{"query":"UNTAR","trader":"Peacekeeper"}` 的 UNTAR 容器与商人以物易物兑换条件|
|get_traders_and_prestige|`{"mode":"pve","trader":"Prapor"}` 的 LL1–LL4 门槛与 Prestige 1–6 晋升要求|
|render_visual_guide|`{"topic":"raid_brief","mode":"pve","map":"末路"}` 的 Mermaid 行动图、Boss 威胁条与战前勾选清单|
|build_pre_raid_plan|`{"mode":"pve","player_level":18,"goal":"kappa","playstyle":"solo"}` 的智能出图推荐、DAG 任务排序、钥匙兑换、穿甲弹药与 FIR 留物雷达|
|prompts/list & prompts/get|核对 `pre_raid_planner`、`raid_prep_brief`、`loot_keep_or_sell`、`ammo_ballistics_chart`、`s2_modifier_loadout` 5 套内置指引模板|

## 3　EdgeOne Pages / Makers

1. 在 EdgeOne 导入 Git 仓库，根目录选仓库根，构建使用 Node.js 24，安装命令 `npm ci`，构建命令 `npm run build`，发布目录 `packages/mcp-web/dist`。如使用 Git 构建，先确保所选分支已包含实现。只上传 dist 可用静态资料，不含两个函数。
2. 按[边缘函数说明](https://pages.edgeone.ai/zh/document/edge-functions)启用根目录 edge-functions。mcp.js 和 api/chat.js 导入 build/edgeone.mjs，构建时内嵌三模式数据。部署日志应显示 /mcp 和 /api/chat 两条路由。项目环境变量按上表配置并重新部署。
3. 在平台安全规则为 /api/chat 按来源 IP 设置 60 秒 6 次的速率限制，超限阻断。函数还用[平台 clientIp](https://cloud.tencent.com/document/product/1552/101774/) 在单个实例内计数，缺少可信 IP 时关闭问答。实例重启、跨节点会重置计数。平台规则必须独立配置。
4. 先在预览域名检查 /db/pve.json、/llms.txt 和六个工具。核对 SSE 分段输出、超限阻断、静态资源安全响应头及密钥未进入浏览器包，再切生产域。若运行时或套餐不支持函数，可保留纯静态站点，完整服务使用前述 Workers 方案。

## 4　微信小程序与 CloudBase

> 完整提审素材包、类目模板、隐私保护指引与体验版验收清单见 [MINIPROGRAM_SUBMISSION.md](MINIPROGRAM_SUBMISSION.md)。

### 注册、报名和纯工具预览

1. 在[微信公众平台](https://mp.weixin.qq.com/)注册小程序，完成主体核验，按实际服务选择类目，配置管理员与开发成员。检查所需备案、隐私保护指引、内容授权及平台审核条件。
2. 如需成长计划，从公众平台「行业能力 → 小程序成长计划」选择本小程序与微信云开发环境。没有环境时按报名页面创建，已有环境时先核对绑定关系和是否符合资格。报名后在云开发控制台查看资源包、有效期、用量及超额计费。按[官方计划表](https://docs.cloudbase.net/ai/ai-inspire-plan)，三期窗口为 2027-01-01 至 2027-06-30，生文额度 10 亿 Token，资源包自成功申请起 6 个月有效，实际权益以账号页面为准。
3. 微信开发者工具选择导入 **apps/miniprogram**，保留 miniprogramRoot 和 cloudfunctionRoot。仓库使用 touristappid 占位，可先用测试方式编译静态页面。真机与云开发要选择有权限的实际 AppID。建议在发布工作副本填入，严禁将真实 AppID 或 EnvID 提交。默认 wx.cloud.init 使用已绑定的默认环境，部署前核实默认环境指向。
4. 保持 miniprogram/config.js 的 ENABLE_CLOUD 与 ENABLE_AI_QA 为 false，编译后断网切换三种模式，检查 Kappa、前置链跳转、收藏家、设施和攻略。问答入口不可见，直达页也不能提交。无需云服务即可提交通用工具版本。

### 云存储与增量卡片

1. 在开发者工具开通云开发，确认控制台、AppID、默认环境和云函数上传目标一致。创建集合 `guide_releases`。配置客户端禁止直接读写该集合及云存储 e039 目录，仅云函数读写。不要为云函数开 HTTP 触发器或公开网关。
2. 执行 `npm run mini`。对 cloudfunctions 下的 syncData 和 guide 分别选择「上传并部署，云端安装依赖」，选可用的 Node.js 20 或更新运行时。为同步和模型调用设置足够的超时与内存，例如 60 秒、256 MB。两者依赖 wx-server-sdk 4.0.3。
3. 为 syncData 配置只供管理端使用的随机 SYNC_TOKEN（至少 32 字符）。只在受限控制台测试入口用 `{"token":"<临时管理令牌>"}` 调用一次，核对返回版本和三个模式。不要保存含真实令牌的测试样例，完成后移除令牌或停用此函数。该函数只发布随包数据，拒绝小程序用户调用。三份对象上传成功后才更新 current 文档，保留旧版本方便回退。
4. 为 guide 设置 WX_APP_ID 为本小程序的 AppID，ENABLE_AI_QA 先用字符串 `false`。客户端只开启 ENABLE_CLOUD。真机启动会提交本地攻略哈希，云端仅返回变化的正文与最新目录，删除的卡片随目录移除。断网沿用缓存。任务、留物、设施离线数据需重新构建并上传小程序版本。云函数另支持 `{action:"search",mode:"pve",tool:"search_items",query:"显卡"}` 进行只读检索。
5. GitHub 定时同步只更新仓库快照与生成副本，Web 需重新构建发布，云端需重新部署 syncData 并执行上一步发布。各端对比 manifest.version 确认一致。

### 合规问答与提审

1. 在云开发控制台的 AI 模型管理启用所选生文模型。guide 环境变量 AI_MODEL 只允许 `hy4-flash`、`hy4`、`deepseek-v4.1-flash-1214`。按[使用指南](https://docs.cloudbase.net/ai/ai-inspire-plan-guide)选用受支持的 SDK 和基础库。建议基础库 3.15.1 以上。
2. 审核类目与内容治理条件具备后，将云端 ENABLE_AI_QA 设为字符串 `true`，小程序配置的两个开关均设为布尔值 true。先用体验版真机验证。只接受本 AppID、非空 OPENID、来源为 wx_client 的小程序直调。工具模拟器、控制台直接测试 guide 或 HTTP 请求被拒绝符合设计。
3. guide 在本次调用内用 user 对象传递 event、context，调用 cloudbase 分组的 generateText。小程序不接入 Web 问答、外部代理或 BYOK。仅发送检索片段与本次问题，原始问题最多 300 个 UTF-16 单元，系统与用户正文分别截到 4600 和 1000 UTF-8 字节，序列化消息超过 6000 字节直接拒绝。字节数是保守预算，不是厂商精确分词数。监测控制台实际 Token 消耗，遵守[来源治理](https://docs.cloudbase.net/changelog/updates/growth-plan-ai-pack-source-governance)和单次输入不超过 50K Token 的规则。
4. 在体验版验证无关问题拒绝、断网提示、关闭开关后阻断旧客户端。核对模型消耗来源、输出标识、内容安全方案、隐私说明和投诉通道。上传版本、指定体验成员，在公众平台版本管理中提交审核，说明入口与实际功能，通过后再发布。条件不足时保持问答关闭。
5. 需要停用时先关闭云端 ENABLE_AI_QA，再发工具版。数据回退使用前一版打包的 syncData 发布，已缓存更新攻略的客户端需清理卡片缓存或以新的同步时间重新发布修正版。Web 可回退到上一部署并撤销模型密钥。

## 5　本机常驻与 Tailscale 私网路径映射

支持零依赖原生 Node.js 常驻运行，并通过 `tailscale serve` 复用同一 Tailscale HTTPS 域名与 443 端口按路径挂载（不额外暴露公网或新开外部端口）：

```sh
npm run build
HOST=127.0.0.1 PORT=8787 BASE_PATH=/tarkov-guide npm run serve
tailscale serve --bg --set-path /tarkov-guide http://127.0.0.1:8787
```

- 仅监听 `127.0.0.1` 回环地址，通过代理头还原外部 HTTPS Origin，保持同源安全校验与 IP/Tailscale 身份限流。
- 经由代理访问时自动为首页注入 `<base href="/tarkov-guide/" />` 并改写 `/llms.txt` 与 MCP 端点路径；本机直连 `http://127.0.0.1:8787/` 仍保持根路径可用。
- 可通过 `ENV_FILE=/path/to/private.env`（置于仓库外，不提交 Git）按需加载 `LLM_BASE_URL`、`LLM_MODEL`、`LLM_API_KEY`。
