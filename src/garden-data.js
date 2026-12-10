import { SKILL_LIBRARY } from "./skills.js";

// Boss 与区域专属亲族怪的数量；地图节点按推进顺序从中取用。
const REGION_SPECIAL_MONSTER_COUNT = 36;

export const WAR_DIFFICULTIES = [
  {
    id: "easy",
    name: "简单",
    description: "适合熟悉区域规则，敌人压力较低。",
    enemyScale: 0.82,
    bossScale: 0.84,
    spawnScale: 0.9,
    expScale: 0.9,
    energyScale: 0.9,
  },
  {
    id: "normal",
    name: "正常",
    description: "标准保卫战强度。",
    enemyScale: 1,
    bossScale: 1,
    spawnScale: 1,
    expScale: 1,
    energyScale: 1,
  },
  {
    id: "hard",
    name: "困难",
    description: "害虫更加凶猛，适合已有研究强化后挑战。",
    enemyScale: 1.16,
    bossScale: 1.2,
    spawnScale: 1.14,
    expScale: 1.12,
    energyScale: 1.16,
  },
  {
    id: "extreme",
    name: "极难",
    description: "敌潮与 Boss 压力显著抬升。",
    enemyScale: 1.34,
    bossScale: 1.42,
    spawnScale: 1.28,
    expScale: 1.2,
    energyScale: 1.28,
  },
  {
    id: "inferno",
    name: "炼狱",
    description: "高压歼灭战，适合后期反复刷取植物能量。",
    enemyScale: 1.56,
    bossScale: 1.7,
    spawnScale: 1.42,
    expScale: 1.3,
    energyScale: 1.42,
  },
];

export const CHARACTER_LIBRARY = [
  {
    id: "spriteScout",
    name: "小精灵",
    title: "初始守园者",
    kind: "精灵",
    description: "在最后一片花园区域觉醒风元素之力，能够释放精灵箭术。",
    skillId: "elfArrow",
    unlockedByDefault: true,
    battleRule: "allUnlockedSkills",
    color: "#8fdfff",
  },
  {
    id: "sunblossom",
    name: "向日花灵",
    title: "灿光观测者",
    kind: "花朵",
    description: "守在日照最足的暖阳花坛，以日冕脉冲撕开虫潮。",
    skillId: "solarPulse",
    color: "#ffd870",
    visualStyle: "高清拟人化",
    archiveId: "sunblossom",
  },
  {
    id: "foambud",
    name: "泡泡花苞",
    title: "露池试验员",
    kind: "植物",
    description: "能把露珠吹成高压泡弹，适合封锁窄路。",
    skillId: "bubbleBurst",
    color: "#84e3ff",
  },
  {
    id: "petalwing",
    name: "回旋花蝶",
    title: "花环护卫",
    kind: "益虫",
    description: "借助旋翼与花瓣环守护近身区域。",
    skillId: "petalOrbit",
    color: "#ff9fc0",
  },
  {
    id: "thornwarden",
    name: "棘篱守卫",
    title: "荆墙前锋",
    kind: "植物",
    description: "发射成簇荆棘来阻断成群害虫。",
    skillId: "thornVolley",
    color: "#92b85a",
  },
  {
    id: "dewcaller",
    name: "晨露花精",
    title: "湿地培育者",
    kind: "花朵",
    description: "能将一整片土地浸成减速花圃。",
    skillId: "dewGarden",
    color: "#7ee4d3",
  },
  {
    id: "stormbud",
    name: "雷芽裁缝",
    title: "电花织雷者",
    kind: "植物",
    description: "提前为虫群缝好落雷的缝隙。",
    skillId: "thunderSprite",
    color: "#efe187",
  },
  {
    id: "mushglen",
    name: "菇林伏兵",
    title: "菌伞埋伏者",
    kind: "植物",
    description: "在根系之间埋下会成片引爆的蘑菇雷。",
    skillId: "mushroomMine",
    color: "#d3a274",
  },
  {
    id: "vinewhisper",
    name: "藤语侦猎",
    title: "盘根巡林者",
    kind: "植物",
    description: "以藤鞭瞬间绞杀并定住高威胁害虫。",
    skillId: "vineSnare",
    color: "#82d56f",
  },
  {
    id: "cometseed",
    name: "彗种旅者",
    title: "坠星播种者",
    kind: "花朵",
    description: "召来燃烧的种星轰击被污染的土地。",
    skillId: "cometPlow",
    color: "#ffae84",
  },
  {
    id: "ribbonmoth",
    name: "绫月蛾灵",
    title: "回潮织刃者",
    kind: "益虫",
    description: "擅长用来回折返的丝刃切开虫阵。",
    skillId: "ribbonBlade",
    color: "#aab5ff",
  },
  {
    id: "lotuskeeper",
    name: "莲灯引路者",
    title: "灵辉守夜人",
    kind: "景观守灵",
    description: "点起会自行射击的莲灯，把害虫从夜色里照出来。",
    skillId: "lotusBeacon",
    color: "#ffd98a",
  },
];

CHARACTER_LIBRARY.push(
  ...[
    ["glassprout", "玻璃棱镜芽灵", "万花折光师", "花灵", "把温室晨光炼成会不断折射的棱光，越折越亮、越折越多，一束光洗遍整片敌阵。", "glassPrismRay", "#7fd8ff"],
    ["honeybell", "蜜铃陷阱师", "黏沼爆破手", "花朵", "投出蜜糖软弹，炸开后原地留下黏稠蜜沼，把踩进来的害虫牢牢粘住慢慢消融。", "honeyBomb", "#f0b95f"],
    ["rainroot", "棘纹雨圈守望", "倒刺符阵师", "植物", "既能画雨圈治疗队友，也能在符阵里生出倒刺荆纹，让踏入的害虫边被拖慢边流血灼伤。", "rainRootSigil", "#78d4b5"],
    ["orchidnova", "醉兰坠星者", "花粉催化师", "花灵", "召来兰色种星，绽弹拖着醉人花粉，中招的害虫既被减速、又会承受成倍伤害。", "orchidComet", "#d69cff"],
    ["bramblebee", "荆丛播种骑士", "疯长荆棘师", "益虫", "掷出会疯长的棘种，转眼铺成缠人荆棘丛，枯萎时还会崩出满地棘刺。", "brambleBoomerang", "#9bcf63"],
    ["dewdropper", "涟露连爆工匠", "连锁水雷师", "植物", "埋下露珠雷种，引爆后水珠一路连锁迸溅，每炸一颗都为自己回一口血。", "dewdropMine", "#8adfd6"],
    ["stormlily", "雷网织缎者", "连锁落雷师", "花灵", "让电光缎带落雷，雷电顺着虫群一路结成雷网，边跳边麻痹成片敌人。", "stormRibbon", "#9fb8ff"],
    ["moonwell", "月痕缠缚者", "破防捕手", "景观守灵", "从月井牵出柔藤缠住高威胁目标，被缠者会被烙上月痕，之后承受的一切伤害都被放大。", "moonwellSnare", "#ef91c2"],
    ["lanternbud", "薪火烙印手", "连爆点灯人", "植物", "把火花烙进害虫体内，越烙越多，目标一死便掀起连环爆燃点燃周围一片。", "lanternSpark", "#f4c86d"],
    ["harvestdoll", "断魂收割偶", "裂割镰手", "花朵", "抛出回旋镰月贯穿虫阵，命中时崩出侧向月牙碎片，返程更快还能借势加速。", "harvestCrescent", "#ee7778"],
    ["seedvault", "寄生种脉守钥", "共鸣接力者", "花灵", "放出一圈种脉波纹，每个被扫过的害虫都成为节点再放一圈，虫越密连锁越夸张；节点还会被种下寄生芽孢把养分回流给自己。", "seedvaultPulse", "#badb69"],
    ["pearlshell", "滚碾贝苗", "重珠碾阵师", "植物", "在壳里养出沉重的珍珠滚珠推上战场，贴地碾穿成排害虫，越碾越大、撞墙反弹，力竭时崩成冲击波。", "pearlRoll", "#f1d18a"],
    ["clockivy", "鎏金司辰", "钟域掌时人", "植物", "在害虫脚下放下一面金色钟盘倒数，圈内的害虫越拖越慢，没能及时离开的会被时间彻底冻住，连精英与 Boss 也会被一层层折叠走行动的时间。", "clockIvyLash", "#f2c14b"],
    ["operamoth", "致弱鳞粉伶", "催眠丝刃者", "益虫", "唱出弧形丝刃并洒落致幻鳞粉，命中的害虫被减速，还会在一段时间里更容易受伤。", "operaMothBlade", "#c6a0f2"],
    ["antlerleaf", "贯地枝角童", "分叉突刺手", "花灵", "掷出晶角标枪强力贯穿，命中时向两侧再岔出分叉鹿角，串起整排敌人。", "antlerBolt", "#73d1ff"],
    ["sporecup", "孢潮茶杯侍者", "蔓延菌雾师", "植物", "摆下茶杯菌雷，触发后喷出会不断扩散、毒性层层加深的菌雾长时间盘踞。", "sporeTeacupMine", "#b8c978"],
    ["tulipbolt", "雷池郁金芽", "残雷布阵师", "花朵", "在害虫脚下点亮花杯落雷，落点绽开残留雷池，持续电击并减速滞留其中的敌人。", "tulipThunder", "#ffab86"],
    ["eclipsebud", "蚀骨牡丹芽", "易伤坠瓣师", "花灵", "召下暗粉花瓣流星，被笼罩的害虫陷入蚀骨易伤，之后受到的所有伤害都大幅加重。", "eclipsePetalRain", "#f073a4"],
    ["blueflame", "湛蓝业火苗", "燎原纵火者", "景观守灵", "只点一把小火，剩下的交给风。蓝焰自己朝四周蔓延，被点着的害虫变成火把把火带得更远，死在火里的则成了新的燃料。", "blueflameGarden", "#92a7ff"],
    ["scissorvine", "裂创剪影偶", "交叉剪藤师", "植物", "从自身两侧抽出刃状藤蔓张开再合拢，把夹在扇形里的害虫挤向刃口剪断，剪口留下持续流血。", "scissorVine", "#ef6872"],
    ["royalbud", "御苑回春苞", "临危加冠者", "花朵", "展开随身的皇庭，庭内每多一只害虫就多积一层威仪、打得更重，被围得越死反而越强。", "royalBudPulse", "#a8d46b"],
    ["ambergear", "嵌地锯盘芽", "齿轮陷阱师", "植物", "抛出旋转齿轮，嵌进地里化作锯盘力场，持续绞磨并减速停留其上的害虫。", "amberGearBurst", "#f1b86b"],
    ["aurorapetal", "极光贯羽花瓣", "穿透针雨手", "花灵", "洒下极光针雨，针羽获得强穿透，像串糖葫芦般贯穿整排敌人不再消失。", "auroraNeedle", "#c9a9ff"],
    ["grandprism", "碎界棱镜守心", "终庭坠晶师", "景观守灵", "引导巨型棱镜彗星坠落，炸出成群追踪碎棱星，并让命中的害虫破碎易伤。", "grandPrismMeteor", "#72cbff"],
  ].map(([id, name, title, kind, description, skillId, color]) => ({
    id,
    name,
    title,
    kind,
    description,
    skillId,
    color,
  })),
);

// 景观：分支末端解锁，作用为局内规则光环。强度随所在节点与景观的距离衰减，
// 见 getLandscapeAuras。效果实现在 game.js 的 updateLandscapeAuras 及相关钩子。
export const LANDSCAPE_LIBRARY = [
  {
    id: "sunDial",
    name: "日晷花坛",
    description: "花园最古老的暖阳花坛，日影一到正午，散落的光都会聚回来。",
    aura: {
      name: "正午",
      text: "每 60 秒迎来一次正午：全图经验飞向你，并在 6 秒内让技能冷却加快（最高 +50%，按光环强度缩放）。",
    },
  },
  {
    id: "glassPond",
    name: "镜露池",
    description: "一池映着天光的晨露，水面比天空还亮。",
    aura: { name: "倒影", text: "闪现后在原地留下倒影，存在 4 秒，把附近的害虫引过去（引力范围随光环强度扩大，Boss 不受影响）。" },
  },
  {
    id: "windArch",
    name: "风拱廊",
    description: "藤蔓搭成的长廊，风从这里穿过整片花园。",
    aura: { name: "穿堂风", text: "每 20 秒一阵风横扫全场，把害虫朝同一方向推开并减速（推力与减速随光环强度缩放，Boss 不受影响）。" },
  },
  {
    id: "moonBridge",
    name: "月桥石径",
    description: "只在月光下才看得清的石径。",
    aura: { name: "月相", text: "每 90 秒入夜 12 秒：害虫移速最多 -30%，你的暴击率最多 +15%（按光环强度缩放）。" },
  },
  {
    id: "fernMaze",
    name: "蕨影迷宫",
    description: "蕨叶层层叠叠，连害虫都会在里面迷路。",
    aura: { name: "迷途", text: "每 3 秒，身边的害虫有一定几率（最多 25%）原地打转 1.5 秒（Boss 不受影响）。" },
  },
  {
    id: "amberGazebo",
    name: "琥珀凉亭",
    description: "树脂凝成的凉亭，时间在这里走得很慢。",
    aura: { name: "封存", text: "每 40 秒把身边的敌方弹幕凝成琥珀并清掉（范围随光环强度扩大）。" },
  },
  {
    id: "sporeTower",
    name: "孢风塔",
    description: "菌伞堆成的高塔，风一吹就落下孢子雨。",
    aura: { name: "孢雨", text: "每 30 秒下 8 秒孢子雨，全场害虫每秒叠 1 层孢毒（伤害随难度档位与光环强度缩放）。" },
  },
  {
    id: "ivyGate",
    name: "常春门",
    description: "花园最早的围墙大门，四季都爬满常春藤。",
    aura: { name: "守门", text: "受伤后生命低于 30% 时长出一圈藤墙，挡住接触伤害并把害虫推开（最长 5 秒，按光环强度缩放），一局 2 次。" },
  },
  {
    id: "starWell",
    name: "星泉井",
    description: "夜里会映出星星的古井。",
    aura: { name: "流星", text: "每 25 秒一颗流星砸向害虫最密集的地方，伤害随你的等级成长、按光环强度缩放。" },
  },
  {
    id: "mossLab",
    name: "苔光实验台",
    description: "长满荧光苔的石台，研究员们曾在这里记下一切。",
    aura: { name: "采样", text: "波间商店刷新便宜 1 露金；光环强度 30% 起多上架 1 件货；60% 起每次开店第一次刷新免费。" },
  },
  {
    id: "pollinatorGate",
    name: "授粉回廊",
    description: "蜂蝶往来的回廊，花粉在空中飘成金雾。",
    aura: { name: "授粉", text: "拾取经验时有几率（最多 10%）在原地开一朵花，2 秒后炸开伤害周围害虫，伤害随等级成长。" },
  },
  {
    id: "crystalTerrace",
    name: "晶露露台",
    description: "晨露凝成晶体的露台，能量在这里最充沛。",
    aura: { name: "凝晶", text: "每击败 120 只害虫，在原地结出一颗晶露；捡到后回复最多 15% 生命并最多 3 秒无敌（按光环强度缩放）。" },
  },
];

const REGION_THEMES = [
  "晨露苗圃",
  "烈阳花廊",
  "蘑风湿地",
  "藤根峡湾",
  "蜂鸣草坡",
  "月辉莲泽",
  "风叶廊桥",
  "蔷薇围庭",
  "碎晶苗圃",
  "孢幕林湾",
  "萤灯坡道",
  "潮汐花港",
  "兰舟渡口",
  "星泉草甸",
  "苔径迷廊",
  "铃兰溪谷",
  "焰尾花径",
  "琥珀果园",
  "霜叶林廊",
  "蝶翼花田",
  "云绒藤架",
  "晶露石阶",
  "紫藤花雨",
  "荷风栈桥",
  "桂月花台",
  "雪绒星圃",
  "虹彩花街",
  "莓果篱园",
  "幽兰静塘",
  "金穗花垄",
  "薄荷风径",
  "榕荫花桥",
  "樱瓣落谷",
  "白桦花林",
  "琥珀蜂廊",
  "星花终庭",
];

const REGION_THEME_PALETTES = [
  { color: "#93df83", accent: "#4e8e47", detail: "#f1ffd6" },
  { color: "#ffd46f", accent: "#c17a29", detail: "#fff4c7" },
  { color: "#92d1a6", accent: "#4d7a63", detail: "#e6fff1" },
  { color: "#9dd48a", accent: "#527b38", detail: "#ecffdd" },
  { color: "#f3b168", accent: "#a55f22", detail: "#ffe9ca" },
  { color: "#8eb9ff", accent: "#4868b1", detail: "#e3ecff" },
  { color: "#88e3d8", accent: "#33857b", detail: "#defffb" },
  { color: "#ff8eb8", accent: "#a64572", detail: "#ffe0ec" },
  { color: "#b7f1ff", accent: "#518ea2", detail: "#effcff" },
  { color: "#c7d879", accent: "#72832a", detail: "#f7ffd8" },
  { color: "#f3d37f", accent: "#9e7422", detail: "#fff4cf" },
  { color: "#7fd6ff", accent: "#32769b", detail: "#e8f8ff" },
];

const BOSS_KIN_FAMILIES = [
  {
    key: "bud",
    kinTitle: "芽庭近卫",
    bossName: "萌芽守门人",
    description: "靠近时会抖落护芽光粉，留下柔亮花尘尾迹。",
    shapeId: "budKin",
    effectId: "pollenTrail",
    color: "#9ad56e",
    accent: "#4f863a",
    detailColor: "#efffd0",
    health: 44,
    speed: 60,
    damage: 9,
    radius: 16,
    exp: 6,
    weight: 3.3,
    minTime: 34,
  },
  {
    key: "serpent",
    kinTitle: "钟藤侍环",
    bossName: "藤钟长蛇",
    description: "身体节环会拖出藤辉弧线，死亡时甩出细藤子弹。",
    shapeId: "serpentKin",
    effectId: "vineArc",
    color: "#7ebc77",
    accent: "#3d6a49",
    detailColor: "#ddf6d7",
    health: 54,
    speed: 66,
    damage: 10,
    radius: 17,
    exp: 7,
    weight: 3.1,
    minTime: 58,
  },
  {
    key: "shell",
    kinTitle: "琥壳巡卫",
    bossName: "琥珀壳将",
    description: "外壳会闪出琥珀裂纹，倒下时崩出交叉壳片。",
    shapeId: "shellKin",
    effectId: "amberChip",
    color: "#f1b36b",
    accent: "#88531d",
    detailColor: "#ffe5b8",
    health: 76,
    speed: 52,
    damage: 14,
    radius: 19,
    exp: 9,
    weight: 2.8,
    minTime: 92,
  },
  {
    key: "moth",
    kinTitle: "月鳞翼侍",
    bossName: "月瓣蛾后",
    description: "翼面会持续抖落月鳞微光，死亡时散出追踪鳞片。",
    shapeId: "mothKin",
    effectId: "mothDust",
    color: "#cfb0f5",
    accent: "#6e54a8",
    detailColor: "#f7e6ff",
    health: 62,
    speed: 80,
    damage: 12,
    radius: 16,
    exp: 8,
    weight: 2.9,
    minTime: 118,
  },
  {
    key: "prism",
    kinTitle: "棱冠角侍",
    bossName: "棱镜鹿王",
    description: "棱面会折出冰亮碎光，破碎时朝玩家方向抛射镜棱。",
    shapeId: "prismKin",
    effectId: "prismGlint",
    color: "#74caff",
    accent: "#2d6993",
    detailColor: "#def7ff",
    health: 74,
    speed: 72,
    damage: 14,
    radius: 18,
    exp: 10,
    weight: 2.7,
    minTime: 146,
  },
  {
    key: "spore",
    kinTitle: "菌幕伞从",
    bossName: "沼孢菌主",
    description: "头冠会逸散孢雾，死亡时裂成会继续分生的毒孢。",
    shapeId: "sporeKin",
    effectId: "sporeMist",
    color: "#acc579",
    accent: "#5a6f2f",
    detailColor: "#f2f8cb",
    health: 88,
    speed: 58,
    damage: 15,
    radius: 20,
    exp: 11,
    weight: 2.6,
    minTime: 176,
  },
  {
    key: "tempest",
    kinTitle: "风裁花枪",
    bossName: "风暴郁金统领",
    description: "周身会卷起细窄风缎，倒下时放出旋压风轮。",
    shapeId: "tempestKin",
    effectId: "windRibbon",
    color: "#ffab84",
    accent: "#a94d2d",
    detailColor: "#ffe6db",
    health: 66,
    speed: 86,
    damage: 16,
    radius: 17,
    exp: 11,
    weight: 2.8,
    minTime: 208,
  },
  {
    key: "eclipse",
    kinTitle: "蚀瓣侍丛",
    bossName: "蚀光牡丹",
    description: "花瓣边缘带有暗蚀火屑，死亡时洒下斜坠蚀雨。",
    shapeId: "eclipseKin",
    effectId: "eclipseSpark",
    color: "#ef7ca7",
    accent: "#8c234d",
    detailColor: "#ffdceb",
    health: 82,
    speed: 76,
    damage: 18,
    radius: 18,
    exp: 12,
    weight: 2.4,
    minTime: 238,
  },
  {
    key: "lantern",
    kinTitle: "虚灯巡根",
    bossName: "虚灯古树",
    description: "灯叶会不断逸出幽蓝灵火，折断时会点亮四向灯阵。",
    shapeId: "lanternKin",
    effectId: "lanternWisp",
    color: "#93a9ff",
    accent: "#334996",
    detailColor: "#e2e8ff",
    health: 94,
    speed: 62,
    damage: 19,
    radius: 21,
    exp: 13,
    weight: 2.3,
    minTime: 270,
  },
  {
    key: "twilight",
    kinTitle: "暮割卫簇",
    bossName: "黄昏收割者",
    description: "镰瓣边缘会闪出暮红残影，倒下时引爆收割碎潮。",
    shapeId: "twilightKin",
    effectId: "twilightScythe",
    color: "#f07a83",
    accent: "#952632",
    detailColor: "#ffd9d0",
    health: 112,
    speed: 84,
    damage: 21,
    radius: 20,
    exp: 14,
    weight: 2.1,
    minTime: 300,
  },
];

function parseHex(hex) {
  return Number.parseInt(hex.replace("#", ""), 16);
}

function mixHex(left, right, amount = 0.5) {
  const safeAmount = Math.max(0, Math.min(1, amount));
  const leftColor = parseHex(left);
  const rightColor = parseHex(right);
  const leftRed = (leftColor >> 16) & 0xff;
  const leftGreen = (leftColor >> 8) & 0xff;
  const leftBlue = leftColor & 0xff;
  const rightRed = (rightColor >> 16) & 0xff;
  const rightGreen = (rightColor >> 8) & 0xff;
  const rightBlue = rightColor & 0xff;
  const red = Math.round(leftRed + (rightRed - leftRed) * safeAmount);
  const green = Math.round(leftGreen + (rightGreen - leftGreen) * safeAmount);
  const blue = Math.round(leftBlue + (rightBlue - leftBlue) * safeAmount);
  return `#${[red, green, blue].map((value) => value.toString(16).padStart(2, "0")).join("")}`;
}

function createRegionalSpecialMonster(regionIndex) {
  const family = BOSS_KIN_FAMILIES[(regionIndex + 1) % BOSS_KIN_FAMILIES.length];
  const theme = REGION_THEME_PALETTES[regionIndex % REGION_THEME_PALETTES.length];
  const areaLabel = regionIndex === 0 ? "众愿" : REGION_THEMES[regionIndex % REGION_THEMES.length];
  const statScale = 1 + regionIndex * 0.038;
  const speedBonus = (regionIndex % 6) * 2;
  const damageBonus = regionIndex * 0.42;

  return {
    id: `region-kin-${regionIndex + 1}`,
    name: `${areaLabel}${family.kinTitle}`,
    description: `${areaLabel}中为${family.bossName}效命的亲族部队，${family.description}`,
    color: mixHex(family.color, theme.color, 0.34),
    accent: mixHex(family.accent, theme.accent, 0.38),
    detailColor: mixHex(family.detailColor, theme.detail, 0.46),
    minTime: 300,
    weight: Number(((family.weight + (regionIndex % 3) * 0.16) / 5).toFixed(2)),
    health: Math.round(family.health * statScale),
    speed: Math.round(family.speed + speedBonus + regionIndex * 0.25),
    damage: Math.round(family.damage + damageBonus),
    radius: family.radius + (regionIndex % 2),
    exp: Math.round(family.exp + regionIndex * 0.55),
    shapeId: family.shapeId,
    effectId: family.effectId,
    familyId: family.key,
    regionExclusive: true,
  };
}

export const REGION_SPECIAL_MONSTERS = Array.from({ length: REGION_SPECIAL_MONSTER_COUNT }, (_, index) => createRegionalSpecialMonster(index));

// 36 名 Boss，按强度从低到高排列；地图生成时按推进顺序依次分配给带 Boss 的节点。
const REGION_BOSS_IDS = [
    "clockvineSerpent",
    "amberShellCrab",
    "moonpetalMoth",
    "prismStag",
    "myceliumLord",
    "tempestTulip",
    "eclipsePeony",
    "voidLantern",
    "twilightMower",
    "budSentinel",
    "glasshouseMonarch",
    "honeycombMatron",
    "rainrootHydra",
    "orchidWaltzer",
    "brambleCrown",
    "dewdropColossus",
    "stormglassRook",
    "moonwellSiren",
    "lanternMimic",
    "harvestReaper",
    "seedvaultTitan",
    "pearlShellDuke",
    "clockworkIvy",
    "mothOperaDiva",
    "prismAntlerKing",
    "sporeTeaLord",
    "tulipTempestDuchess",
    "eclipseBloomOracle",
    "blueflameArbor",
    "twilightScissorQueen",
    "royalBudEngine",
    "amberClockCrab",
    "auroraMothCrown",
    "grandPrismKeeper",
    "lastLanternRoot",
    "heartcoreDevourer",
];

/* ── 战役地图：主干 + 分支（第 3 阶段）──
   见 docs/design-notes.md「第 3 阶段」。

   主干 34 关，不硬性卡关：第 3、6 … 33 关为 Boss 关并授予赐福，第 34 关为虫王。
   33 条分支挂在主干上，每条 2 节，按类型给奖励：
     技能分支：两节各给 1 份赐福，末端是 Boss 战
     景观分支：末端是 Boss 战，解锁景观
     增益分支：末端是挑战战（叠加词条、首领收尾），解锁 1 个特殊增益
   Boss、赐福、景观、增益都按推进顺序依次分配，越靠后奖励越强。 */

export const TRUNK_LENGTH = 34;
const TRUNK_BOSS_INTERVAL = 3;
const BRANCH_STEPS = 2;
// 分支挂载点：主干第 2–33 关各挂 1 条，中段第 18 关多挂 1 条，共 33 条。
const BRANCH_ATTACH_TRUNK_INDICES = [...Array.from({ length: 32 }, (_, index) => index + 2), 18].sort((left, right) => left - right);
const BRANCH_TYPE_COUNTS = Object.freeze({ skill: 12, landscape: 12, boon: 9 });

// 开局即可在猎杀波抽到的特殊增益；其余 9 个由增益分支解锁。
export const STARTER_BOON_IDS = Object.freeze(["multicast", "phaseFade", "chargedStrike"]);
export const BRANCH_BOON_IDS = Object.freeze([
  "chainTrigger",
  "safeTeleport",
  "mirrorImage",
  "echoSpiral",
  "emberSeed",
  "killingIntent",
  "frostBud",
  "iceThorn",
  "soulStrip",
]);

export const NODE_DURATION_SECONDS = Object.freeze({
  tutorial: 180,
  trunk: 600,
  trunkBoss: 1200,
  branch: 480,
});

export const NODE_KIND_LABELS = Object.freeze({
  trunk: "主干",
  trunkBoss: "主干 Boss 关",
  branch: "分支",
});

export const BRANCH_TYPE_LABELS = Object.freeze({
  skill: "技能分支",
  landscape: "景观分支",
  boon: "增益分支",
});

const BRANCH_STEP_SUFFIX = Object.freeze({
  skill: ["苏醒小径", "守灵深处"],
  landscape: ["外环"],
  boon: ["试炼前庭", "试炼场"],
});

// 按目标比例交错排列分支类型，避免同类分支扎堆。
function buildBranchTypeSequence(total) {
  const types = Object.keys(BRANCH_TYPE_COUNTS);
  const used = Object.fromEntries(types.map((type) => [type, 0]));
  const sequence = [];
  for (let index = 0; index < total; index += 1) {
    let picked = null;
    let bestDeficit = -Infinity;
    for (const type of types) {
      if (used[type] >= BRANCH_TYPE_COUNTS[type]) {
        continue;
      }
      const deficit = (BRANCH_TYPE_COUNTS[type] * (index + 1)) / total - used[type];
      if (deficit > bestDeficit) {
        bestDeficit = deficit;
        picked = type;
      }
    }
    used[picked] += 1;
    sequence.push(picked);
  }
  return sequence;
}

// 难度档位 1–10 随主干推进线性上升；分支沿用挂载点的档位。
function getTrunkDifficultyLevel(trunkIndex) {
  return 1 + Math.round(((trunkIndex - 1) * 9) / (TRUNK_LENGTH - 1));
}

function getTrunkName(trunkIndex) {
  if (trunkIndex === 1) {
    return "众愿苗圃";
  }
  if (trunkIndex === TRUNK_LENGTH) {
    return "星花终庭";
  }
  return REGION_THEMES[trunkIndex - 1];
}

function createTrunkNode(trunkIndex) {
  const tutorial = trunkIndex === 1;
  const final = trunkIndex === TRUNK_LENGTH;
  const bossStage = final || trunkIndex % TRUNK_BOSS_INTERVAL === 0;
  const kind = bossStage ? "trunkBoss" : "trunk";
  return {
    id: `trunk-${trunkIndex}`,
    kind,
    branchType: null,
    branchId: null,
    step: 0,
    trunkIndex,
    parentId: trunkIndex === 1 ? null : `trunk-${trunkIndex - 1}`,
    name: getTrunkName(trunkIndex),
    description: tutorial
      ? "花园众人凝聚出小精灵的地方，也是防线尚未被击穿的最后一片苗圃。第一场保卫战从这里打起。"
      : final
        ? "虫王盘踞的终庭。击退它，才算真正守住了花园。"
        : bossStage
          ? "被改写的镇守者盘踞在这里。击退它，沉睡在这片土地里的旧日守护者就会醒来。"
          : "被害虫星球的远征军侵蚀的主干区域，清掉压阵的精英首领即可推进。",
    finale: bossStage ? "boss" : "leader",
    challenge: false,
    tutorialRegion: tutorial,
    final,
    difficultyLevel: getTrunkDifficultyLevel(trunkIndex),
    durationSeconds: tutorial ? NODE_DURATION_SECONDS.tutorial : bossStage ? NODE_DURATION_SECONDS.trunkBoss : NODE_DURATION_SECONDS.trunk,
    rewardKinds: bossStage && !final ? ["blessing"] : [],
    progressKey: trunkIndex + (final ? 1 : 0),
  };
}

function createBranchNodes(branchIndex, branchType, trunkIndex) {
  const branchId = `branch-${branchIndex + 1}`;
  const parentName = getTrunkName(trunkIndex);
  return Array.from({ length: BRANCH_STEPS }, (_, stepIndex) => {
    const step = stepIndex + 1;
    const end = step === BRANCH_STEPS;
    const bossEnd = end && branchType !== "boon";
    const rewardKinds = branchType === "skill" ? ["blessing"] : end ? [branchType] : [];
    return {
      id: `${branchId}-${step}`,
      kind: "branch",
      branchType,
      branchId,
      step,
      trunkIndex,
      parentId: step === 1 ? `trunk-${trunkIndex}` : `${branchId}-${step - 1}`,
      name: `${parentName}·${BRANCH_STEP_SUFFIX[branchType][stepIndex] || ""}`,
      description: {
        skill: end ? "守护者沉睡在分支深处，被改写的镇守者守着它。" : "沿着这条小径，能听见另一位守护者苏醒的动静。",
        landscape: end ? "被侵蚀的景观就在前方，击退镇守者即可让它恢复。" : "通往一处被侵蚀景观的外环，越往里光环越浓。",
        boon: end ? "规则被扭曲的试炼场，多重词条叠加，撑过去就能领悟新的增益。" : "试炼场的入口，害虫在这里集结。",
      }[branchType],
      finale: bossEnd ? "boss" : "leader",
      challenge: end && branchType === "boon",
      tutorialRegion: false,
      final: false,
      difficultyLevel: getTrunkDifficultyLevel(trunkIndex),
      durationSeconds: NODE_DURATION_SECONDS.branch,
      rewardKinds,
      progressKey: trunkIndex + step * 0.3,
    };
  });
}

function buildCampaignNodes() {
  const nodes = Array.from({ length: TRUNK_LENGTH }, (_, index) => createTrunkNode(index + 1));
  const branchTypes = buildBranchTypeSequence(BRANCH_ATTACH_TRUNK_INDICES.length);
  BRANCH_ATTACH_TRUNK_INDICES.forEach((trunkIndex, branchIndex) => {
    nodes.push(...createBranchNodes(branchIndex, branchTypes[branchIndex], trunkIndex));
  });

  const byProgress = (left, right) => left.progressKey - right.progressKey || left.id.localeCompare(right.id);

  // Boss：主干 Boss 关 + 技能 / 景观分支末端，按推进顺序取 REGION_BOSS_IDS。
  nodes
    .filter((node) => node.finale === "boss")
    .sort(byProgress)
    .forEach((node, index) => {
      node.bossId = REGION_BOSS_IDS[index];
      node.bossTier = index + 1;
    });

  // 奖励按推进顺序依次分配：赐福跳过主角，景观与增益按库中顺序。
  const rewardQueues = {
    blessing: CHARACTER_LIBRARY.slice(1).map((character) => character.id),
    landscape: LANDSCAPE_LIBRARY.map((landscape) => landscape.id),
    boon: [...BRANCH_BOON_IDS],
  };
  for (const node of [...nodes].sort(byProgress)) {
    node.rewards = node.rewardKinds.map((type) => ({ type, targetId: rewardQueues[type].shift() }));
    const landscapeReward = node.rewards.find((reward) => reward.type === "landscape");
    if (landscapeReward) {
      node.name = `${getTrunkName(node.trunkIndex)}·${LANDSCAPE_LIBRARY.find((landscape) => landscape.id === landscapeReward.targetId).name}`;
    }
  }

  // 专属亲族怪与能量收益按推进位置取，越靠后越强。
  nodes.forEach((node, index) => {
    const tierIndex = Math.min(REGION_SPECIAL_MONSTER_COUNT - 1, Math.max(0, Math.round(node.progressKey) - 1));
    node.index = index;
    node.specialMonsterId = REGION_SPECIAL_MONSTERS[tierIndex].id;
    node.energyReward = node.tutorialRegion ? 24 : 30 + node.trunkIndex * 3 + (node.finale === "boss" ? 20 : 0);
    node.bossId = node.bossId || null;
    node.bossTier = node.bossTier || 0;
    delete node.rewardKinds;
  });

  return nodes;
}

export const GARDEN_REGIONS = buildCampaignNodes();
const REGION_BY_ID = new Map(GARDEN_REGIONS.map((region) => [region.id, region]));

/* ── 赐福系统（P1：初赐 + 技能槽；P2：深赐 + 共鸣）──
   见 docs/blessing-system.md。

   模型：主角固定为小精灵，其余角色不再作为可选角色，而是「赐福提供者」。
   赐福分三层：初赐（解锁技能）/ 深赐（解锁该技能专属）/ 本源（整套构筑的特性）。
   P1 实装初赐与技能槽；P2 实装深赐与共鸣（深赐写入既有 unlocks.exclusives）；本源仅预留结构。 */

export const PROTAGONIST_BLESSING_ID = "spriteScout";

// 共鸣：按该赐福技能被携带出战的累计时间（秒）计，每跨过一档深赐一项专属。
// 跨档时若本局没带可深赐的技能，这一档记为待深赐，下次携带名下技能出战时补发。
export const RESONANCE_TIER_SECONDS = [600, 1800, 3600];
// 主角每局都在累计（精灵箭术恒定携带），名下精灵箭术有 4 项非初始专属，因此单独给 4 档。
export const PROTAGONIST_RESONANCE_TIER_SECONDS = [600, 1800, 3600, 5400];

export function getResonanceTiers(blessingId) {
  return blessingId === PROTAGONIST_BLESSING_ID ? PROTAGONIST_RESONANCE_TIER_SECONDS : RESONANCE_TIER_SECONDS;
}

export function getResonanceMaxSeconds(blessingId) {
  const tiers = getResonanceTiers(blessingId);
  return tiers[tiers.length - 1];
}

export function getResonanceTier(blessingId, resonanceTime) {
  return getResonanceTiers(blessingId).filter((threshold) => resonanceTime >= threshold).length;
}

export function getNextResonanceThreshold(blessingId, resonanceTime) {
  return getResonanceTiers(blessingId).find((threshold) => resonanceTime < threshold) ?? null;
}

// 技能槽：拥有很多、能带的很少，稀缺性是整套系统成立的前提。
export const DEFAULT_SKILL_SLOTS = 2;
export const MAX_SKILL_SLOTS = 6;
// 本源槽：P1 恒为 0，P3 开放到 2–3，提前预留避免二次存档迁移。
export const DEFAULT_ESSENCE_SLOTS = 0;
export const MAX_ESSENCE_SLOTS = 3;

// 技能槽扩容价格（植物能量）。递增以免后期一次性全开。
export function getSkillSlotCost(currentSlots) {
  if (currentSlots >= MAX_SKILL_SLOTS) {
    return null;
  }
  return 240 + Math.max(0, currentSlots - DEFAULT_SKILL_SLOTS) * 220;
}

/* 本源定义（P3 内容，P1 仅作为数据存在、不会被授予）。
   取自提供者已有的机制身份，不另起设定。
   category: category 流派专精 | convert 转化 | status 状态联动 | contract 风险契约 | structure 结构 */
const ESSENCE_BY_PROVIDER = {
  spriteScout: {
    id: "spriteScoutEssence",
    name: "众愿共鸣",
    category: "structure",
    description: "升级时多出一个候选项。对应「众人凝聚而成」，不偏向任何流派。",
    challenge: { type: "skillClear", skillId: "elfArrow" },
  },
  clockivy: {
    id: "clockivyEssence",
    name: "钟域共鸣",
    category: "status",
    description: "对减速与停滞状态的效果显著放大，并可作用于精英与 Boss。",
    challenge: { type: "skillClear", skillId: "clockIvyLash" },
  },
  royalbud: {
    id: "royalbudEssence",
    name: "威仪共鸣",
    category: "contract",
    description: "周围敌人越密集，自身伤害越高；但脱离包围时收益归零。",
    challenge: { type: "skillClear", skillId: "royalBudPulse" },
  },
  blueflame: {
    id: "blueflameEssence",
    name: "燎原共鸣",
    category: "status",
    description: "自身造成的状态会自行向邻近敌人蔓延，击杀可成为新的蔓延源。",
    challenge: { type: "skillClear", skillId: "blueflameGarden" },
  },
  seedvault: {
    id: "seedvaultEssence",
    name: "种脉共鸣",
    category: "structure",
    description: "命中会形成节点并接力扩散，敌群越密集连锁规模越大。",
    challenge: { type: "skillClear", skillId: "seedvaultPulse" },
  },
  glassprout: {
    id: "glassproutEssence",
    name: "折光共鸣",
    category: "convert",
    description: "每次转手（折射 / 弹跳 / 连锁）都提升伤害与体积，而不是衰减。",
    challenge: { type: "skillClear", skillId: "glassPrismRay" },
  },
  aurorapetal: {
    id: "aurorapetalEssence",
    name: "贯羽共鸣",
    category: "convert",
    description: "把投射物数量换成穿透能力：数量上限降低，穿透大幅提升。",
    exclusiveWith: ["lotuskeeperEssence", "dewcallerEssence"],
    challenge: { type: "skillClear", skillId: "auroraNeedle" },
  },
  eclipsebud: {
    id: "eclipsebudEssence",
    name: "蚀骨共鸣",
    category: "status",
    description: "易伤效果大幅加重，并延长其持续时间。",
    challenge: { type: "skillClear", skillId: "eclipsePetalRain" },
  },
  pearlshell: {
    id: "pearlshellEssence",
    name: "碾压共鸣",
    category: "convert",
    description: "体积越大伤害越高，并在撞击时转化出冲击波。",
    challenge: { type: "skillClear", skillId: "pearlRoll" },
  },
  lotuskeeper: {
    id: "lotuskeeperEssence",
    name: "莲辉共鸣",
    category: "category",
    description: "召唤类技能全面强化，投射类技能收益降低。",
    exclusiveWith: ["aurorapetalEssence", "dewcallerEssence"],
    challenge: { type: "skillClear", skillId: "lotusBeacon" },
  },
  dewcaller: {
    id: "dewcallerEssence",
    name: "浸染共鸣",
    category: "category",
    description: "场地类技能范围与持续时间大幅提升，投射类技能收益降低。",
    exclusiveWith: ["aurorapetalEssence", "lotuskeeperEssence"],
    challenge: { type: "skillClear", skillId: "dewGarden" },
  },
  harvestdoll: {
    id: "harvestdollEssence",
    name: "回旋共鸣",
    category: "convert",
    description: "回旋与返程类效果换取攻速与暴击收益。",
    challenge: { type: "skillClear", skillId: "harvestCrescent" },
  },
};

// 初赐的确定性来源：授予该赐福的地图节点（主干 Boss 关或技能分支）。主角没有来源节点。
const BLESSING_SOURCE_NODE = new Map(
  GARDEN_REGIONS.flatMap((node) =>
    node.rewards.filter((reward) => reward.type === "blessing").map((reward) => [reward.targetId, node.id]),
  ),
);

function createBlessing(character) {
  const innate = character.id === PROTAGONIST_BLESSING_ID;
  return {
    id: character.id,
    name: character.name,
    title: character.title,
    kind: character.kind,
    description: character.description,
    color: character.color,
    // 初赐解锁的技能
    skillId: character.skillId,
    // 主角自身的力量：恒定可用，不占技能槽
    innate,
    // 名下挂靠的额外技能（目前没有）。
    extraSkillIds: [],
    sourceRegionId: BLESSING_SOURCE_NODE.get(character.id) || null,
    // 渠道 B：研究所兑换初赐的价格，沿用签名技能的 unlockCost。
    unlockCost: innate ? 0 : SKILL_LIBRARY.find((skill) => skill.id === character.skillId)?.unlockCost || 0,
    resonanceMax: getResonanceTiers(character.id).length,
    essence: ESSENCE_BY_PROVIDER[character.id] || null,
  };
}

export const BLESSING_LIBRARY = CHARACTER_LIBRARY.map(createBlessing);

const BLESSING_BY_ID = new Map(BLESSING_LIBRARY.map((blessing) => [blessing.id, blessing]));
const BLESSING_BY_REGION = new Map(BLESSING_LIBRARY.map((blessing) => [blessing.sourceRegionId, blessing]));
const BLESSING_BY_SKILL = new Map(BLESSING_LIBRARY.map((blessing) => [blessing.skillId, blessing]));

// 主角固有技能：不占槽、不可卸下。
export const INNATE_SKILL_IDS = BLESSING_LIBRARY.filter((blessing) => blessing.innate).map((blessing) => blessing.skillId);

export function getBlessingDefinition(blessingId) {
  return BLESSING_BY_ID.get(blessingId) || null;
}

export function getBlessingForRegion(regionId) {
  return BLESSING_BY_REGION.get(regionId) || null;
}

export function getBlessingBySkillId(skillId) {
  return BLESSING_BY_SKILL.get(skillId) || null;
}

export function getEssenceDefinition(essenceId) {
  for (const blessing of BLESSING_LIBRARY) {
    if (blessing.essence?.id === essenceId) {
      return blessing.essence;
    }
  }
  return null;
}

// 某份赐福授予后可装备的技能（初赐 + 挂靠技能），不含固有技能。
export function getBlessingEquippableSkillIds(blessingId) {
  const blessing = getBlessingDefinition(blessingId);
  if (!blessing) {
    return [];
  }
  const skillIds = blessing.innate ? [] : [blessing.skillId];
  return [...skillIds, ...blessing.extraSkillIds];
}

// 某份赐福名下的全部技能（含固有技能），用于共鸣累计与深赐归属。
export function getBlessingSkillIds(blessingId) {
  const blessing = getBlessingDefinition(blessingId);
  return blessing ? [blessing.skillId, ...blessing.extraSkillIds] : [];
}

/* ── Character Archive ──
   Extended profiles for the Garden Library character browser.
   Each entry covers design language, visual assets, animation notes,
   and lore — all following the "高清拟人化" (HD anthropomorphic) art direction. */
export const CHARACTER_ARCHIVE = [
  {
    id: "sunblossom",
    name: "向日花灵",
    title: "灿光观测者",
    visualStyle: "动漫风高清拟人化",
    race: "花灵族·太阳分支",
    ageAppearance: "少女（约 14–16 岁的人类外观）",
    height: "152 cm（不含花冠）",
    lore: "向日花灵诞生于花园最古老的暖阳花坛。传说第一株向日葵在正午绽放的瞬间，" +
      "花蕊中凝聚出一团不会熄灭的日光——那就是她的雏形。" +
      "她花了一百个夏天才学会用双腿走路，却只花了一个午后便掌握了日冕脉冲——" +
      "因为那根本不是'学习'，而是刻在她花瓣脉络里的本能。" +
      "她的使命是观测并记录花园每一缕光的变化，直到虫群遮蔽了天空。",
    personality: "表面温和沉静，像午后的阳光一样让人放松；战斗时则变得果断而专注。" +
      "喜欢在日照最足的地方打盹，讨厌阴天和霉菌。说话时会用'光芒'、'暖和'、" +
      "'照耀'等词汇代替更直接的表达——比如把'消灭敌人'说成'请它们回到黑暗里去'。",
    designLanguage: {
      silhouette: "头戴宽大的太阳花花冠，裙摆呈多层花瓣状向外展开；" +
        "整体呈向上的三角形轮廓，从花冠尖端到脚尖形成流畅的放射线",
      colorPalette: ["#fff8e7 暖白", "#ffd870 金黄", "#ffae5e 橘暖", "#8b4513 深棕", "#fff5cc 浅金"],
      keyElements: [
        "太阳花花冠 — 直径约 1.5 倍头宽，花瓣 12 片呈放射状排列，半透明质感",
        "金色面纹 — 双颊有小型日冕纹样，使用技能时会微微发光",
        "花瓣披肩 — 从肩膀延伸至手肘的轻盈花瓣，末端微微卷曲",
        "层叠裙摆 — 三层由大到小的花瓣构成，行走时如花朵开合",
        "光玉手镯 — 右手腕的暖金色环饰，施放脉冲时的能量汇聚点",
      ],
      proportions: "头身比约 1:5.5，偏向日系少女比例。手掌与脚掌偏小，" +
        "手指纤细。花冠不计入身高比例。",
      materials: [
        "花瓣 — 半透明、微厚、边缘有细密绒毛的向日葵花瓣质感",
        "皮肤 — 暖色调象牙白，带有极细微的金粉光泽",
        "饰品 — 磨砂金材质，不反光但自带暖色光晕",
        "发丝 — 深金棕色，末端渐变为明黄",
      ],
      atmosphere: "温暖、希望、宁静中蕴含力量。如同正午阳光穿过温室玻璃——明亮但不刺眼，" +
        "让人感到安全与治愈。",
    },
    visualAssets: {
      illustration: "designs/archive/sunblossom-illustration.png",
      sprite: "assets/sprites/player-sunblossom.svg",
      idleFrames: [
        "designs/archive/sunblossom-idle-01.svg",
        "designs/archive/sunblossom-idle-02.svg",
        "designs/archive/sunblossom-idle-03.svg",
        "designs/archive/sunblossom-idle-04.svg",
      ],
      walkFrames: [
        "designs/archive/sunblossom-walk-01.svg",
        "designs/archive/sunblossom-walk-02.svg",
        "designs/archive/sunblossom-walk-03.svg",
        "designs/archive/sunblossom-walk-04.svg",
        "designs/archive/sunblossom-walk-05.svg",
        "designs/archive/sunblossom-walk-06.svg",
      ],
    },
    animationNotes: {
      idle: "4 帧循环，周期 2.4 秒。" +
        "核心动作：呼吸式身体轻微上下起伏（±3px），花冠以极慢速度顺时针微转（60 秒一圈），" +
        "右手腕光玉手镯以 0.8 秒周期明暗呼吸。裙摆花瓣在帧 2 与帧 4 各向外微张 2px。" +
        "每 2 秒随机眨眼一次（闭眼 1 帧）。",
      walk: "6 帧循环，周期 0.6 秒。" +
        "步态为轻盈的'踮脚步行'——前脚掌先着地，后跟再轻轻落下。" +
        "花冠在帧 1/3/5 下沉 2px，帧 2/4/6 弹回。裙摆按帧顺序做波浪式上下错动。" +
        "身后飘落 1-2 帧延迟的花瓣粒子（金色半透明小点，由游戏引擎粒子系统生成，不在帧图中）。",
      cast: "2 帧 + 特效。帧 1：双手交叉于胸前，头微低，花冠闭合 30%；" +
        "帧 2：双臂向两侧展开，头抬起，花冠完全张开。" +
        "金色脉冲波从手镯位置向外扩散（游戏引擎特效层处理）。",
    },
    designEvolution: [
      { version: "v1", date: "原型阶段", note: "程序化圆形色块 + 花瓣旋转，无独立角色模型" },
      { version: "v2", date: "当前", note: "正面 SVG 精灵图，baseRadius=40，代码旋转朝向" },
      { version: "v3", date: "规划中", note: "高清拟人化立绘 + idle/walk 帧动画 + cast 特效帧" },
    ],
  },
];

export function getCharacterArchive(characterId) {
  return CHARACTER_ARCHIVE.find((entry) => entry.id === characterId) || null;
}

export function getCharacterDefinition(characterId) {
  return CHARACTER_LIBRARY.find((character) => character.id === characterId) || null;
}

export function getLandscapeDefinition(landscapeId) {
  return LANDSCAPE_LIBRARY.find((landscape) => landscape.id === landscapeId) || null;
}

export function getRegionDefinition(regionId) {
  return REGION_BY_ID.get(regionId) || null;
}

export function getWarDifficulty(difficultyId) {
  return WAR_DIFFICULTIES.find((item) => item.id === difficultyId) || WAR_DIFFICULTIES[1];
}

export function getChildRegionIds(regionId) {
  return GARDEN_REGIONS.filter((region) => region.parentId === regionId).map((region) => region.id);
}

// 父节点解放后，子节点才能发起解放战。主干第 1 关没有父节点，恒可进入。
export function isRegionReachable(regionId, liberatedRegionIds) {
  const region = getRegionDefinition(regionId);
  if (!region) {
    return false;
  }
  return !region.parentId || liberatedRegionIds.includes(region.parentId);
}

export function getLandscapeHomeRegion(landscapeId) {
  return GARDEN_REGIONS.find((region) => region.rewards.some((reward) => reward.type === "landscape" && reward.targetId === landscapeId)) || null;
}

/* 景观光环强度：景观节点 100%，同一分支的前一节 60%，分支挂载的主干关 30%，
   其他节点 15%（解锁后随身携带的弱化版）。只计已解锁的景观。 */
export const LANDSCAPE_AURA_STRENGTH = Object.freeze({ home: 1, branch: 0.6, trunk: 0.3, carried: 0.15 });

export function getLandscapeAuras(regionId, unlockedLandscapeIds) {
  const region = getRegionDefinition(regionId);
  const auras = [];
  for (const landscapeId of unlockedLandscapeIds || []) {
    const home = getLandscapeHomeRegion(landscapeId);
    if (!home) {
      continue;
    }
    let strength = LANDSCAPE_AURA_STRENGTH.carried;
    if (region?.id === home.id) {
      strength = LANDSCAPE_AURA_STRENGTH.home;
    } else if (region && region.branchId === home.branchId) {
      strength = LANDSCAPE_AURA_STRENGTH.branch;
    } else if (region && region.kind !== "branch" && region.trunkIndex === home.trunkIndex) {
      strength = LANDSCAPE_AURA_STRENGTH.trunk;
    }
    auras.push({ landscapeId, strength });
  }
  return auras;
}

/* 难度星：每个节点每档作战难度首次通关给 1 颗星，并一次性奖励植物能量。 */
export function getStarEnergyReward(regionId, difficultyId) {
  const region = getRegionDefinition(regionId);
  const difficultyIndex = Math.max(0, WAR_DIFFICULTIES.findIndex((difficulty) => difficulty.id === difficultyId));
  if (!region) {
    return 0;
  }
  return Math.round((20 + region.trunkIndex * 2) * (1 + difficultyIndex * 0.5));
}

export const MAX_STARS_PER_REGION = WAR_DIFFICULTIES.length;

export function createDefaultBlessingState() {
  return {
    [PROTAGONIST_BLESSING_ID]: { granted: true, resonanceTime: 0, deepCount: 0, essence: false },
  };
}

export function createDefaultLoadout() {
  return {
    // 主角固有技能不入列（恒定可用、不占槽）。
    skillIds: [],
    essenceIds: [],
    skillSlots: DEFAULT_SKILL_SLOTS,
    essenceSlots: DEFAULT_ESSENCE_SLOTS,
  };
}

export function createDefaultWorldState() {
  return {
    introSeen: false,
    tutorialCompleted: false,
    liberatedRegions: [GARDEN_REGIONS[0].id],
    unlockedLandscapes: [],
    unlockedBoons: [],
    // 难度星：{ [节点 id]: [已通关的作战难度 id] }
    regionStars: {},
    blessings: createDefaultBlessingState(),
    loadout: createDefaultLoadout(),
    selectedRegionId: GARDEN_REGIONS[0].id,
    selectedWarDifficultyId: "normal",
    pendingRegionId: GARDEN_REGIONS[0].id,
  };
}
