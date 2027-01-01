// Editorial supplement. Use the API's IDs as soon as individual nodes arrive.
// Factual cross-checks and scope are documented in docs/DATA.md.
const storyline = [
  [
    'peace-begins-with-me',
    '和平从我而始',
    null,
    'shoot',
    '在赛季指定区域消灭 5 名 Scav，避免击中 UNTAR 士兵。可先向美商购买并装备电台。',
  ],
  ['reshaping-the-market', '重塑市场', null, 'giveItem', '全服协作上交满容量燃料罐，推进市场解锁。'],
  [
    'lay-the-cable',
    '铺设电缆',
    0,
    'plantItem',
    '在海关新加油站上方、UN 检查站，以及立交桥南营地和转移点卡车周边布置元件。',
    ['海关', '立交桥'],
  ],
  [
    'rerouting',
    '路线重定向',
    2,
    'findQuestItem',
    '森林搜查机动队车辆，带回情报交给美商，并消灭 10 个目标。',
    ['森林'],
  ],
  ['decapitate-the-hydra', '斩首九头蛇', 3, 'shoot', '击杀 3 名首领。'],
  [
    'in-and-out',
    '快进快出',
    4,
    'extract',
    '在储备站放好钥匙并取情报，经转移点前往森林后交付。',
    ['储备站', '森林'],
  ],
  ['full-disclosure', '全面披露', 4, 'giveItem', '提交带 FIR 标记的非 UN 制式装备与武器。'],
  ['vanguard', '先锋', 6, 'shoot', '前往任务指定区域清理 Scav。'],
  [
    'radio-silence',
    '无线电静默',
    7,
    'plantItem',
    '带上便携 GPS，在街区、海关和立交桥的 5 个位置设置干扰器（完成后解锁 UNTAR 医疗箱兑换）。',
    ['塔科夫街区', '海关', '立交桥'],
  ],
  ['roll-call', '点名', 8, 'unknown', '主线中段任务，具体目标随进度解锁，请以游戏内任务面板为准。'],
  [
    'battlefield-grapevine-1',
    '战地小道消息 - 1',
    9,
    'unknown',
    '主线中段任务，具体目标请以游戏内任务面板为准。',
  ],
  [
    'battlefield-grapevine-2',
    '战地小道消息 - 2',
    10,
    'unknown',
    '主线中段任务，具体目标请以游戏内任务面板为准。',
  ],
  [
    'crisis-of-confidence',
    '信心危机',
    11,
    'unknown',
    '达到 Lv.25 解锁的里程碑任务，完成后解锁 Peacekeeper 的 UNTAR 防弹插板箱兑换；具体目标以游戏内面板为准。',
    undefined,
    25,
  ],
  ['counterattack', '反击', 12, 'unknown', '主线后段任务，具体目标请以游戏内任务面板为准。'],
  ['winter-fishing', '冬季捕鱼', 13, 'unknown', '主线后段任务，具体目标请以游戏内任务面板为准。'],
  [
    'field-tribunal',
    '战地法庭',
    14,
    'unknown',
    '达到 Lv.30 解锁的终段分支任务（与「损害管制」互斥/并行选项），完成后解锁 UNTAR 弹匣箱；具体目标以游戏内面板为准。',
    undefined,
    30,
  ],
  [
    'damage-control',
    '损害管制',
    14,
    'unknown',
    '达到 Lv.30 解锁的终段分支任务（与「战地法庭」并行选项），完成后解锁 UNTAR 弹匣箱；具体目标以游戏内面板为准。',
    undefined,
    30,
  ],
]

export function supplement(tasks) {
  const ids = storyline.map(([slug, name]) => {
    const existing = tasks.find((t) => t.slug === slug || t.name === name)
    if (existing) existing.season = true
    return existing?.id ?? 's2-' + slug
  })
  storyline.forEach(
    (
      [
        slug,
        name,
        parent,
        type = 'unknown',
        text = '目标待核实，请以游戏内任务面板为准。',
        maps,
        level = null,
      ],
      i
    ) => {
      if (tasks.some((t) => t.id === ids[i])) return
      const objectives = [{ type, text }]
      if (i === 1) objectives[0].items = ['5d1b36a186f7742523398433', '5d1b371186f774253763a656']
      tasks.push({
        id: ids[i],
        name,
        slug,
        trader: i === 5 ? 'Skier' : 'Peacekeeper',
        level,
        kappa: false,
        season: true,
        source: 'supplement',
        maps: maps?.length ? [...maps].sort() : undefined,
        objectives,
        requires: parent === null ? [] : [{ task: ids[parent], status: ['complete'] }],
        traders: [],
      })
    }
  )
}
