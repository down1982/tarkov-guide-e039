# 数据约定

用 Node.js 24 在仓库根运行 `npm run sync`，从 [tarkov.dev JSON](https://json.tarkov.dev/pve/tasks) 拉取三套 tasks、items、traders、hideout、maps、crafts、barters、season 及各自的 `_zh` 字典，并合并 [aliases_zh.json](../data/aliases_zh.json) 中文黑话映射。完整成功后可以用 `npm run sync -- --offline` 从本机 .cache 重建。CI 只消费已提交的快照。同步工作流每天 UTC 03:23 或手动执行，仓库需允许 Actions 写入目标分支。

- manifest 的 gameVersion 是人工审核的攻略适用版本。version 是标准化内容摘要，syncedAt 记录该内容首次生成时间，未变化时沿用。每篇攻略有独立 versionHash。修改攻略后重新生成数据。
- tasks、items、hideout、maps、ammo、traders、prestige、crafts、barters、search-index 顶层按 pve、pvp、pvps 分区，分别对应 pve、regular、pvp-season。索引用 ID 映射小写中文名、英文 slug、简称、商人、地图、钥匙和中文黑话别名。guides 为带 modes 数组的卡片。llms.txt 链接指向发布后的 main，Worker 同时提供当前部署的相对入口。
- requires 是直接前置，status 数组保留可接受的上游任务状态，包括 active、complete、failed。不要把所有边都解释为必须成功。tasks 另提取所属 maps 与 neededKeys 解析后的 keys（必带钥匙）。kappa 直接取 kappaRequired。更改收藏家门槛时校验会阻止静默覆盖，需同步复核机制攻略与断言。
- 物品以 ID 聚合，覆盖全部任务/藏身处需求品、任务必带钥匙（`usage: "key"`）及 15 类核心战利品/装备/钥匙卡/容器/医疗品（`loot: true`），附带类别 `cat`、格子数 `slots`、战斗与容器属性（`ac` 防弹等级、`dur` 耐久、`cap` 容量、`noEar` 阻挡耳机）、本模式跳蚤参考价 `flea`（禁跳蚤或 PvPS 未开跳蚤时为 null，禁售标 `noFlea`）和最高商人回收价 `trader`。uses 的 index 是任务目标下标，choices 表示可选品种数，count 是该目标总数。findItem 和 giveItem 可能指同一批物品，不能直接相加。fir 为任一用途要求 FIR，逐用途以 uses 为准。sellItem 仅保留在任务目标，任务专属道具保留 questItem，不作为仓库常规留物。
- maps 包含各模式 18 张地图的战局时长、玩家数、等级范围、Boss/势力刷新率、PMC/Scav/通用撤离点与转图通道；ammo 包含 201 种弹药的口径、肉伤、弹丸数、穿甲、甲伤、初速、曳光与模式跳蚤价；crafts 为藏身处 FIR 制造配方；barters 为商人以物易物兑换（含 LL 门槛与前置任务）；traders 与 prestige 覆盖商人 LL1–LL4 升级门槛及 Prestige 1–6 晋升条件。
- season 表示仅在 PvPS 出现或属于 UNTAR 补充线。参考 [TarkovOffline 的任务资料](https://github.com/down1982/TarkovOffline/blob/main/scripts/sync_tarkov_dev.py) 独立整理 17 个节点。source=supplement 是编辑补充，前置与目标摘要需以游戏内提示为准，unknown 只用于导航。上游同名或同 slug 优先。赛季结束需人工复核 season.mjs。巡逻与特质规则见 [1.4 更新公告](https://store.steampowered.com/news/app/3932890/view/759583093144161401)。
- 本项目代码采用 MIT。游戏资料、名称与第三方数据权利归相应权利人，非官方产品。

## 后端基线验收

在仓库根目录使用 Node.js 24，依次执行 `npm ci`、`npm run check`、`npm test`、`npm run smoke`。冒烟测试在临时端口启动 Worker，用官方 SDK 调用六个工具，同时检查 EdgeOne 本地适配和 IP 限流。用 `npm run deploy -- --dry-run` 检查发布包，以上步骤不需要模型密钥或部署账号。

运行 `npm run dev` 后通过本机 8787 端口访问以下接口，若端口冲突以终端输出为准。

|路径|验证方法|
|---|---|
|`GET /llms.txt`|检查索引中的数据集与攻略链接|
|`GET /data/generated/manifest.json`|核对版本和各模式统计|
|`POST /mcp`|用 Streamable HTTP 客户端初始化，再调用 tools/list 和 tools/call。GET 返回 405|
|`POST /api/chat`|提交 JSON，例如 `{"mode":"pve","question":"收藏家需要什么条件？"}`。配置模型后以 SSE 返回来源与答案|

MCP 提供 `get_meta_manifest`、`search_tasks`、`get_task_detail`、`search_items`、`get_hideout_requirements`、`search_guides`、`plan_map_route`、`get_s2_modifiers`、`get_map_info`、`search_ammo`、`search_crafts`、`search_barters`、`get_traders_and_prestige`、`render_visual_guide` 和 `build_pre_raid_plan` 共 15 个只读工具，以及 `pre_raid_planner`、`raid_prep_brief`、`loot_keep_or_sell`、`ammo_ballistics_chart`、`s2_modifier_loadout` 共 5 套可视化 Prompts（`prompts/list` & `prompts/get`）。模式默认 pve，省略 `search_guides` 的 mode 可查全部攻略。分页使用 offset 和 limit，每页默认 20 条，最多 50 条（`plan_map_route` 最多聚合 30 个任务，`get_s2_modifiers` 最多校验 25 项已选词条，`build_pre_raid_plan` 默认返回 8 个优先任务、最多 15 个并附 Top 5 推荐地图、钥匙兑换、穿甲弹药与 FIR 留物雷达）。按 `{"usage":"collector","fir_only":true,"limit":50}` 查询 `search_items` 可核对全部 FIR 收藏品与模式留卖建议。

问答服务使用 packages/mcp-web/.env.example 作为本地 .dev.vars 模板。LLM_BASE_URL 应为可信 HTTPS 地址，服务端追加 /chat/completions，LLM_MODEL 固定模型，LLM_API_KEY 为服务端密钥。BYOK 可通过请求的 key 字段覆盖当次密钥。禁止记录请求体和鉴权字段。未配置模型时，问答返回 503，MCP 与公开数据仍可使用。Workers 绑定限流为每 IP 每 60 秒 6 次，EdgeOne 的实例内计数需配合平台侧限流规则。
