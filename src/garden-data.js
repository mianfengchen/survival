import { SKILL_LIBRARY } from "./skills.js";

const REGION_COLUMNS = 6;
const REGION_ROWS = 6;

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

export const LANDSCAPE_LIBRARY = [
  {
    id: "sunDial",
    name: "日晷花坛",
    description: "永久提高经验吸取范围。",
    bonusText: "吸取经验范围 +10%",
  },
  {
    id: "glassPond",
    name: "镜露池",
    description: "永久提高经验获取效率。",
    bonusText: "经验收益 +8%",
  },
  {
    id: "windArch",
    name: "风拱廊",
    description: "永久提高移动速度。",
    bonusText: "移速 +5%",
  },
  {
    id: "moonBridge",
    name: "月桥石径",
    description: "永久提高冷却压缩。",
    bonusText: "冷却缩减 +4%",
  },
  {
    id: "fernMaze",
    name: "蕨影迷宫",
    description: "永久提高最大生命。",
    bonusText: "生命上限 +10",
  },
  {
    id: "amberGazebo",
    name: "琥珀凉亭",
    description: "永久提升投射物速度。",
    bonusText: "弹道速度 +6%",
  },
  {
    id: "sporeTower",
    name: "孢风塔",
    description: "永久提升召唤物持续时间。",
    bonusText: "召唤持续时间 +8%",
  },
  {
    id: "ivyGate",
    name: "常春门",
    description: "永久减少触碰伤害。",
    bonusText: "护甲 +1",
  },
  {
    id: "starWell",
    name: "星泉井",
    description: "永久提升暴击几率。",
    bonusText: "暴击率 +3%",
  },
  {
    id: "mossLab",
    name: "苔光实验台",
    description: "永久提升研究效率。",
    bonusText: "研究所强化价格 -5%",
  },
  {
    id: "pollinatorGate",
    name: "授粉回廊",
    description: "永久提升投射物体积。",
    bonusText: "抛射物体积 +6%",
  },
  {
    id: "crystalTerrace",
    name: "晶露露台",
    description: "永久提升局内能量获取。",
    bonusText: "植物能量收益 +6%",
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

export const REGION_SPECIAL_MONSTERS = Array.from({ length: REGION_COLUMNS * REGION_ROWS }, (_, index) => createRegionalSpecialMonster(index));

function createRegionReward(regionIndex) {
  // 区域 index i 的首次解放授予 CHARACTER_LIBRARY[i] 的初赐。
  // 这是赐福的确定性获取渠道（渠道 A），与 createBlessing 的 sourceRegionId 互为镜像。
  if (regionIndex < CHARACTER_LIBRARY.length) {
    return {
      type: "blessing",
      targetId: CHARACTER_LIBRARY[regionIndex].id,
    };
  }

  // 注：当前 36 区域 ↔ 36 提供者恰好一一对应，故景观奖励暂不可达。
  // 景观将在第 3 阶段地图重构时改为分支终点奖励（见 docs/design-notes.md）。
  const landscapeIndex = (regionIndex - CHARACTER_LIBRARY.length) % LANDSCAPE_LIBRARY.length;
  return {
    type: "landscape",
    targetId: LANDSCAPE_LIBRARY[landscapeIndex].id,
  };
}

function getRegionBoss(regionIndex) {
  const regionBossIds = [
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
  const bossTier = regionIndex + 1;
  return {
    bossTier,
    bossId: regionBossIds[regionIndex] || "heartcoreDevourer",
  };
}

function createRegion(regionIndex) {
  const column = regionIndex % REGION_COLUMNS;
  const row = Math.floor(regionIndex / REGION_COLUMNS);
  const reward = createRegionReward(regionIndex);
  const boss = getRegionBoss(regionIndex);
  const specialMonster = REGION_SPECIAL_MONSTERS[regionIndex];
  return {
    id: `region-${regionIndex + 1}`,
    index: regionIndex,
    name: regionIndex === 0 ? "众愿苗圃" : `${REGION_THEMES[regionIndex % REGION_THEMES.length]} ${regionIndex + 1}`,
    description:
      regionIndex === 0
        ? "花园众人凝聚出小精灵的地方，也是防线尚未被击穿的最后一片苗圃。第一场保卫战从这里打起。"
        : "被害虫星球的远征军侵蚀的花园区域，需要先击退被改写的镇守者才能恢复生机。",
    row,
    column,
    reward,
    bossId: boss.bossId,
    bossTier: boss.bossTier,
    specialMonsterId: specialMonster.id,
    tutorialRegion: regionIndex === 0,
    // The tutorial region keeps its short round (it runs a compressed 3-wave plan);
    // every other region gets the full 20-minute, 8-wave campaign.
    durationSeconds: regionIndex === 0 ? 180 : 20 * 60,
    energyReward: regionIndex === 0 ? 24 : 40 + regionIndex * 3,
  };
}

export const GARDEN_REGIONS = Array.from({ length: REGION_COLUMNS * REGION_ROWS }, (_, index) => createRegion(index));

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

// 初赐的确定性来源：CHARACTER_LIBRARY[i] 由第 i+1 个区域首次解放授予。
// 与既有 createRegionReward 的映射保持一致（region index i ↔ CHARACTER_LIBRARY[i]）。
function createBlessing(character, index) {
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
    sourceRegionId: `region-${index + 1}`,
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
  return GARDEN_REGIONS.find((region) => region.id === regionId) || null;
}

export function getWarDifficulty(difficultyId) {
  return WAR_DIFFICULTIES.find((item) => item.id === difficultyId) || WAR_DIFFICULTIES[1];
}

export function getAdjacentRegionIds(regionId) {
  const region = getRegionDefinition(regionId);
  if (!region) {
    return [];
  }

  const neighbors = [];
  const offsets = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ];

  for (const [columnOffset, rowOffset] of offsets) {
    const nextColumn = region.column + columnOffset;
    const nextRow = region.row + rowOffset;
    if (nextColumn < 0 || nextColumn >= REGION_COLUMNS || nextRow < 0 || nextRow >= REGION_ROWS) {
      continue;
    }
    const nextIndex = nextRow * REGION_COLUMNS + nextColumn;
    neighbors.push(GARDEN_REGIONS[nextIndex].id);
  }

  return neighbors;
}

export function isRegionAdjacentToLiberated(regionId, liberatedRegionIds) {
  const liberatedSet = new Set(liberatedRegionIds);
  return getAdjacentRegionIds(regionId).some((adjacentId) => liberatedSet.has(adjacentId));
}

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
    blessings: createDefaultBlessingState(),
    loadout: createDefaultLoadout(),
    selectedRegionId: GARDEN_REGIONS[0].id,
    selectedWarDifficultyId: "normal",
    pendingRegionId: GARDEN_REGIONS[0].id,
  };
}
