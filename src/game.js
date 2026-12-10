import {
  ARENA,
  ELITE_MONSTER_DEFINITION,
  GENERAL_UPGRADES,
  MONSTER_LIBRARY,
  NEST_MONSTER_DEFINITION,
  PLAYER_BASE,
  RAIDER_MONSTER_DEFINITION,
  ROUND_DURATION_SECONDS,
  SKILL_LIBRARY,
  SPECIAL_BOON_LIBRARY,
  TALENT_LIBRARY,
  WAVE_SHOP_LIBRARY,
  createDefaultUnlockState,
  formatDuration,
  getBossDefinitionForDifficulty,
  getDifficultyProfile,
  getMonsterDefinition,
  getSpecialBoonDefinition,
  getSkillDefinition,
  getWaveShopItem,
  normalizeInitialSkillId,
  normalizeDifficultyLevel,
} from "./data.js";
import { getRegionDefinition } from "./garden-data.js";
import { PixiRenderer } from "./pixi-renderer.js";
import { AudioManager } from "./audio.js";

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function randomBetween(min, max) {
  return min + Math.random() * (max - min);
}

function lerp(start, end, amount) {
  return start + (end - start) * amount;
}

function pickRandom(items, count) {
  const pool = [...items];
  const picks = [];
  while (pool.length > 0 && picks.length < count) {
    const index = Math.floor(Math.random() * pool.length);
    picks.push(pool.splice(index, 1)[0]);
  }
  return picks;
}

function pickWeightedRandom(items, count, getWeight) {
  const pool = [...items];
  const picks = [];

  while (pool.length > 0 && picks.length < count) {
    const weights = pool.map((item) => Math.max(0, Number(getWeight(item)) || 0));
    const totalWeight = weights.reduce((sum, weight) => sum + weight, 0);

    if (totalWeight <= 0) {
      picks.push(...pickRandom(pool, count - picks.length));
      break;
    }

    let roll = Math.random() * totalWeight;
    let selectedIndex = pool.length - 1;

    for (let index = 0; index < pool.length; index += 1) {
      roll -= weights[index];
      if (roll <= 0) {
        selectedIndex = index;
        break;
      }
    }

    picks.push(pool.splice(selectedIndex, 1)[0]);
  }

  return picks;
}

function magnitude(dx, dy) {
  return Math.hypot(dx, dy) || 1;
}

function circleDistance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function pointToSegmentDistance(pointX, pointY, startX, startY, endX, endY) {
  const segmentX = endX - startX;
  const segmentY = endY - startY;
  const segmentLengthSquared = segmentX * segmentX + segmentY * segmentY;

  if (segmentLengthSquared <= 0.000001) {
    return Math.hypot(pointX - startX, pointY - startY);
  }

  const projection = ((pointX - startX) * segmentX + (pointY - startY) * segmentY) / segmentLengthSquared;
  const clampedProjection = clamp(projection, 0, 1);
  const closestX = startX + segmentX * clampedProjection;
  const closestY = startY + segmentY * clampedProjection;
  return Math.hypot(pointX - closestX, pointY - closestY);
}

function formatMultiplier(value) {
  return `${value.toFixed(2)}x`;
}

function scaleProfile(baseProfile, scales = {}) {
  return {
    ...baseProfile,
    monsterHealthMultiplier: Number((baseProfile.monsterHealthMultiplier * (scales.enemyScale || 1)).toFixed(2)),
    monsterDamageMultiplier: Number((baseProfile.monsterDamageMultiplier * (scales.enemyScale || 1)).toFixed(2)),
    // Speed has its own scale so "weaker" and "slower" can be separated. Tying them
    // together means softening a region also makes enemies crawl, and on a 9x map an
    // enemy that crawls never reaches the player at all — it just never shows up in the
    // fight. The tutorial needs weak-but-not-slow, hence the override.
    monsterSpeedMultiplier: Number((baseProfile.monsterSpeedMultiplier * (scales.enemySpeedScale ?? scales.enemyScale ?? 1)).toFixed(2)),
    spawnRateMultiplier: Number((baseProfile.spawnRateMultiplier * (scales.spawnScale || 1)).toFixed(2)),
    expMultiplier: Number((baseProfile.expMultiplier * (scales.expScale || 1)).toFixed(2)),
    coinMultiplier: Number((baseProfile.coinMultiplier * (scales.energyScale || 1)).toFixed(2)),
    bossHealthMultiplier: Number((baseProfile.bossHealthMultiplier * (scales.bossScale || 1)).toFixed(2)),
    bossDamageMultiplier: Number((baseProfile.bossDamageMultiplier * (scales.bossScale || 1)).toFixed(2)),
    bossSpeedMultiplier: Number((baseProfile.bossSpeedMultiplier * (scales.bossScale || 1)).toFixed(2)),
    bossBulletSpeedMultiplier: Number((baseProfile.bossBulletSpeedMultiplier * (scales.bossScale || 1)).toFixed(2)),
    bossAttackRateMultiplier: Number((baseProfile.bossAttackRateMultiplier * (scales.spawnScale || 1)).toFixed(2)),
  };
}

const SWORD_GLOW_COLORS = ["#ffe58f", "#8fe9ff", "#ffb4f6", "#b7ff84", "#ffd2a8", "#d7b7ff"];

// 灵魂剥离: how far behind the body the stripped soul replays its movement.
const SOUL_FOLLOW_DELAY = 2;
const SOUL_TRAIL_RETENTION = SOUL_FOLLOW_DELAY + 0.6;

// Rainbow palette for 棱镜折射 refraction: each bounce shifts to the next spectrum color.
const PRISM_SPECTRUM = ["#7fd8ff", "#8affc4", "#fff27f", "#ffb37f", "#ff7fa8", "#d67fff", "#7f9dff"];
function nextPrismColor(currentColor) {
  const index = PRISM_SPECTRUM.indexOf(currentColor);
  if (index === -1) return PRISM_SPECTRUM[0];
  return PRISM_SPECTRUM[(index + 1) % PRISM_SPECTRUM.length];
}
const PROJECTILE_COUNT_SKILLS = new Set([
  "elfArrow", "flyingSword", "bubbleBurst", "thornVolley", "ribbonBlade", "cometPlow",
  "glassPrismRay", "honeyBomb", "orchidComet", "brambleBoomerang", "lanternSpark", "harvestCrescent",
  "pearlRoll", "operaMothBlade", "antlerBolt", "eclipsePetalRain", "amberGearBurst", "auroraNeedle", "grandPrismMeteor",
]);
const SUMMON_COUNT_SKILLS = new Set([
  "petalOrbit", "dewGarden", "mushroomMine", "lotusBeacon",
  "rainRootSigil", "dewdropMine", "blueflameGarden", "sporeTeacupMine", "thunderSprite",
]);
const PROJECTILE_GENERAL_UPGRADES = new Set(["projectileSpeed", "projectileSize", "projectileOverload"]);
const SUMMON_GENERAL_UPGRADES = new Set(["summonOverload"]);
const UPGRADE_CHOICE_COUNT = 3;
const SPECIAL_BOON_CHOICE_COUNT = 3;
const MONSTER_CONTACT_DAMAGE_SCALE = 0.58;
const ENEMY_PROJECTILE_BASE_LIFE_SCALE = 1.18;
const ENEMY_PROJECTILE_MIN_LIFE = 3.2;
const ENEMY_PROJECTILE_MAX_LIFE = 8.6;
const BOSS_ATTACK_MIN_INTERVAL = 0.72;
// Boss fight pacing: telegraphed specials and the shield/break/vulnerable cycle.
const BOSS_SPECIAL_FIRST_DELAY = 5;
const BOSS_SPECIAL_INTERVAL = 7.5;
const BOSS_SHIELD_FIRST_DELAY = 16;
const BOSS_SHIELD_INTERVAL = 26;
const BOSS_SHIELD_HP_RATIO = 0.03;
// If the player can't break it in time the shield just fades — it must never hard-stall
// the fight, it is a burst check rather than a damage wall.
const BOSS_SHIELD_DURATION = 8;
const BOSS_VULNERABLE_DURATION = 4.5;
const BOSS_VULNERABLE_DAMAGE_BONUS = 1.6;
const BOSS_SLAM_TELEGRAPH = 1.45;
const BOSS_CHARGE_TELEGRAPH = 1.15;
// Telegraphed attacks derive from the boss's damage stat but are hard-capped as a share
// of the player's max health: a dodgeable tell must punish bad positioning, never
// one-shot someone from full. Boss bullets sit around 14 + difficulty*2 for reference.
const BOSS_SLAM_DAMAGE_RATIO = 0.55;
const BOSS_SLAM_MAX_HP_FRACTION = 0.3;
const BOSS_CHARGE_DAMAGE_RATIO = 0.65;
const BOSS_CHARGE_MAX_HP_FRACTION = 0.35;

// 蛾刃回旋 sweep shape: radians/second of curve. At ~400 speed this yields a turning
// radius near 270px, i.e. a broad scythe arc rather than a tight loop.
const MOTH_BLADE_TURN_RATE = 1.5;

// ── 凝时钟域 / 时间折叠 ───────────────────────────────────────────────────────
// Trash caught by the dial is simply frozen. Elites and bosses can't be hard-frozen on
// demand without trivialising them, so instead they accumulate 时间折叠: each stack steals
// a slice of their action economy (attacks, specials and telegraph windups all stretch),
// which is a real tempo advantage without being yet another damage multiplier. When the
// stacks cap out they collapse all at once and pay the stolen time back as a hard stun.
const CLOCK_FREEZE_SECONDS = 5;
const CLOCK_DIAL_COLOR = "#f2c14b";
const CLOCK_DIAL_ACCENT = "#fff3c4";
// Hard ceiling on the in-dial drag so an enemy is never slowed to a complete stop (that
// would make escaping impossible and turn the countdown into a guaranteed catch).
const CLOCK_GRIP_MAX = 0.78;
// The fold window has to outlast the gap between two casts (cooldown + countdown is
// roughly 8-11.5s), or the stacks would always lapse before the next dial resolved and
// the whole stacking mechanic would be unreachable. Every fresh catch refreshes it.
const TIME_FOLD_DURATION = 12;
const TIME_FOLD_BASE_CAP = 4;
// Each stack stretches the target's action intervals by this much.
const TIME_FOLD_SLOW_PER_STACK = 0.15;
// Cashing out: the collapse stun and the damage multiple applied per stack consumed.
const TIME_FOLD_COLLAPSE_STUN = 2.2;
const TIME_FOLD_COLLAPSE_DAMAGE_PER_STACK = 0.55;

// ── 郁金雷网 ──────────────────────────────────────────────────────────────────
// Rods are harmless on their own; the damage is on the arcs between them, so the skill
// is about where you plant them. Capped so repeat casts can't build an unbounded mesh.
const TULIP_ROD_MAX_LIVE = 10;
// Arc hits charge both endpoints; a full rod dumps a 雷池 ring (雷池过载 only).
const TULIP_OVERLOAD_CHARGE = 12;

// ── 剪刃藤蔓 ──────────────────────────────────────────────────────────────────
// How far the closing blades drag whatever they catch toward the pivot.
const SCISSOR_PULL = 46;
const SCISSOR_BLEED_SECONDS = 3.2;

// ── 蜜弹爆溅 ──────────────────────────────────────────────────────────────────
// Honey is near-root terrain rather than a soft slow, which is what separates it from
// every other "stand in the circle" field in the set.
const HONEY_GRIP = 0.82;
// Two pools whose centres are closer than this fraction of their combined radii merge.
const HONEY_MERGE_RATIO = 0.75;
const HONEY_MERGE_MAX_RADIUS = 210;

// ── 琥珀齿轮 ──────────────────────────────────────────────────────────────────
const GEAR_MAX_LIVE = 6;
// Saw teeth flung by 嵌地锯盘.
const GEAR_TOOTH_INTERVAL = 0.55;

// ── 蓝焰燎原 ──────────────────────────────────────────────────────────────────
// A spreading fire rather than a placed circle. Hard cap on simultaneous patches,
// because the whole point is uncontrolled growth and the damage loop is per-patch.
// 18 patches at ~70px already blankets a large area, and at 26 the cap (not the fuel
// economy) became the limiter at every level above 2, which flattened the progression.
const FLAME_MAX_PATCHES = 18;
// A new patch is seeded this far out, measured in parent radii, so a child lands mostly
// outside its parent and the fire covers new ground instead of thickening in place.
const FLAME_SPREAD_REACH = 1.3;
// Seeding costs the parent fuel, so a fast-spreading fire is a shorter-lived one. Kept
// low relative to fuel: at 0.9 the seed patch bankrupted itself in about three seconds.
const FLAME_SPREAD_FUEL_COST = 0.5;
// A child starts with this share of its parent's remaining fuel.
const FLAME_CHILD_FUEL_RATIO = 0.72;
// Minimum separation between patches, in combined radii. Near 1.0 means patches barely
// overlap, which matters because an enemy takes a tick from every patch covering it —
// at 0.72 a cluster stacked three or four ticks on one target.
const FLAME_CROWD_RATIO = 0.9;
// How long an ignited enemy stays a torch, and how often it drops fire behind itself.
const FLAME_TORCH_SECONDS = 2.6;
const FLAME_TORCH_DROP_INTERVAL = 0.42;
// Fuel returned to nearby patches when something dies burning.
const FLAME_KILL_FUEL = 1.1;
const FLAME_KILL_FUEL_INFERNO = 2.6;

// ── Knockback / displacement ─────────────────────────────────────────────────
// How much of an incoming shove each weight class ignores. Trash gets thrown around
// freely; elites and bosses only get nudged so they keep closing on the player instead
// of being parked in a corner. Anything flagged `immovable` (虫巢) ignores shoves entirely.
const KNOCKBACK_RESIST_ELITE = 0.88;
const KNOCKBACK_RESIST_BOSS = 0.96;

// ── 破甲 (armor shred) ────────────────────────────────────────────────────────
// Deliberately a different shape from 易伤 (vulnerableMult), which is a non-stacking
// Math.max multiplier: shred *stacks*, so it rewards staying on one target instead of
// re-applying a flat debuff. Capped so a long carry can't spiral into a one-shot.
const ARMOR_SHRED_PER_STACK = 0.06;
const ARMOR_SHRED_MAX_STACKS = 8;
const ARMOR_SHRED_DURATION = 5;

// ── 鹿角突刺: deer-phantom charge ─────────────────────────────────────────────
// The charge is governed by 冲撞耐力 rather than a travel range. Three drains:
// distance covered, each impact, and every second spent carrying a speared enemy.
// Elites and bosses cost far more on the last two, so ramming a boss is a short burst
// of burst damage rather than a free ride across the arena.
const ANTLER_STAMINA_PER_PIXEL = 0.1;
const ANTLER_STAMINA_PER_HIT = 7;
const ANTLER_STAMINA_PER_CARRY_SECOND = 10;
const ANTLER_HEAVY_COST_MULTIPLIER = 5;
// Carrying steers toward the next victim; this is how hard it can turn while loaded.
const ANTLER_CARRY_TURN_RATE = 2.6;
const ANTLER_CARRY_SEEK_RANGE = 540;
// 晶华鹿角 discount per level, the shred stacks each impact applies, and the ceiling that
// level buys. The ceiling has to scale with the level or both levels would converge on the
// same +48% and the second point would only make you reach it faster.
const ANTLER_CRYSTAL_COST_REDUCTION = 0.18;
const ANTLER_CRYSTAL_SHRED_STACKS = 2;
const ANTLER_CRYSTAL_SHRED_CAP_PER_LEVEL = 4;

// ── 菌杯雾雷: spore geyser ────────────────────────────────────────────────────
// Damage lives in the expanding ring edge, not in a static puddle, so the cup has to be
// placed where enemies will still be a second later.
const SPORE_RING_THICKNESS = 42;
const SPORE_RING_EXPAND_SPEED = 230;
const SPORE_POISON_PER_STACK = 0.055;
const SPORE_POISON_MAX_STACKS = 10;
const SPORE_POISON_DURATION = 4.5;
// 孢潮蔓延 contagion: how often a poisoned enemy infects neighbours, and how far.
const SPORE_CONTAGION_INTERVAL = 0.9;
const SPORE_CONTAGION_RANGE = 96;
// Venom green, distinct from the cup's olive, so contagion reads as poison not mist.
const SPORE_CONTAGION_COLOR = "#4fd962";
const SPORE_CONTAGION_ACCENT = "#c8ffb8";
// A high-level cup lasts longer than its own cooldown, so geysers deliberately overlap.
// This is only the backstop against 多重/连锁 stacking them without limit.
const SPORE_GEYSER_MAX_LIVE = 8;

// ── Wave pacing ───────────────────────────────────────────────────────────────
// The run is split into waves separated by short intermissions so the round has an
// actual rhythm (pressure -> relief -> decision) instead of one flat ramp.
const WAVE_INTERMISSION_SECONDS = 20;
const WAVE_INTERMISSION_HEAL_RATIO = 0.15;

// The plan is rolled fresh each run instead of being a fixed script, but three things are
// pinned so the run still has a readable shape:
//   1. 猎杀 sits in reserved slots, in order, with a fixed count ramp. That keeps the
//      elite cadence — and therefore the special-boon cadence — identical every run.
//   2. The opening slot is drawn from a gentle pool, so a run can never start on 禁域.
//   3. The closing slot is drawn from a high-intensity pool, so it always crescendos
//      into the boss.
// Everything in between is drawn without replacement from the body pool and shuffled.
const WAVE_SLOT_COUNT_FULL = 8;
const WAVE_SLOT_COUNT_SHORT = 3;
// 1-indexed slots reserved for 猎杀. Order and count are guaranteed by construction.
const WAVE_ELITE_SLOTS_FULL = Object.freeze([2, 6]);
const WAVE_ELITE_SLOTS_SHORT = Object.freeze([2]);
// Elite count per hunt, in slot order. Index 0 is the first hunt of the run.
const WAVE_ELITE_COUNTS = Object.freeze([3, 4]);
// Low-spike types only: the player has one skill and no upgrades yet in slot 1.
const WAVE_OPENER_POOL = Object.freeze(["cull", "gather", "altar"]);
// High-pressure finishers for the last slot before the boss.
const WAVE_FINALE_POOL = Object.freeze(["surge", "split", "raid"]);
// Drawn without replacement for the middle slots; refilled if the slots outnumber it.
const WAVE_BODY_POOL = Object.freeze(["cull", "purge", "gather", "hold", "altar", "sweep", "split", "raid"]);
const WAVE_SHORT_ROUND_SECONDS = 360;
const WAVE_SHORT_INTERMISSION_SECONDS = 8;
// 8–10 分钟的主干关与分支节点用 5 波：8 波的话休整会吃掉近三成时间。
const WAVE_MEDIUM_ROUND_SECONDS = 720;
const WAVE_SLOT_COUNT_MEDIUM = 5;
const WAVE_ELITE_SLOTS_MEDIUM = Object.freeze([2, 4]);
const WAVE_MEDIUM_INTERMISSION_SECONDS = 12;
// 挑战战每波叠加的词条数。
const CHALLENGE_MODIFIER_COUNT = 2;

// 精英首领收尾：数量随难度档位增加，生命为普通精英的倍数。
const FINALE_LEADER_BASE_COUNT = 2;
const FINALE_LEADER_HEALTH_SCALE = 2.6;
const FINALE_LEADER_TUTORIAL_HEALTH_SCALE = 0.6;
const FINALE_LEADER_RADIUS_BONUS = 8;

// 景观「日晷花坛」光环：每 60 秒一次正午，吸取全图经验并短暂加快技能冷却。
const SUNDIAL_NOON_INTERVAL = 60;
const SUNDIAL_NOON_DURATION = 6;
const SUNDIAL_NOON_MAX_HASTE = 0.5;

// 其余景观光环（见 docs/design-notes.md「景观光环」）。效果幅度按光环强度缩放，触发频率不变。
// 镜露池「倒影」：闪现后在原地留下倒影，引走附近害虫。
const MIRROR_DECOY_DURATION = 4;
const MIRROR_DECOY_BASE_RADIUS = 80;
const MIRROR_DECOY_RADIUS_PER_STRENGTH = 220;
// 风拱廊「穿堂风」：定时把害虫往同一方向推开并减速。
const WIND_GUST_INTERVAL = 20;
const WIND_GUST_PUSH = 240;
const WIND_GUST_SLOW = 2;
// 月桥石径「月相」：定时入夜，害虫变慢、暴击率提高。
const MOON_NIGHT_INTERVAL = 90;
const MOON_NIGHT_DURATION = 12;
const MOON_NIGHT_ENEMY_SLOW = 0.3;
const MOON_NIGHT_CRIT_BONUS = 0.15;
// 蕨影迷宫「迷途」：身边的害虫定时有几率原地打转。
const FERN_CONFUSE_INTERVAL = 3;
const FERN_CONFUSE_RADIUS = 220;
const FERN_CONFUSE_CHANCE = 0.25;
const FERN_CONFUSE_DURATION = 1.5;
// 琥珀凉亭「封存」：定时清掉身边的敌方弹幕。
const AMBER_SEAL_INTERVAL = 40;
const AMBER_SEAL_BASE_RADIUS = 120;
const AMBER_SEAL_RADIUS_PER_STRENGTH = 380;
// 孢风塔「孢雨」：定时下孢子雨，全场害虫叠孢毒。
const SPORE_RAIN_INTERVAL = 30;
const SPORE_RAIN_DURATION = 8;
const SPORE_RAIN_TICK = 1;
const SPORE_RAIN_DAMAGE_BASE = 4;
const SPORE_RAIN_DAMAGE_PER_LEVEL = 0.8;
// 常春门「守门」：低血时长出藤墙挡住接触伤害，一局有限次数。
const IVY_WALL_THRESHOLD = 0.3;
const IVY_WALL_CHARGES = 2;
const IVY_WALL_DURATION = 5;
const IVY_WALL_RADIUS = 96;
// 星泉井「流星」：定时砸向虫最多的地方，伤害随等级成长。
const STAR_METEOR_INTERVAL = 25;
const STAR_METEOR_RADIUS = 150;
const STAR_METEOR_DAMAGE_BASE = 60;
const STAR_METEOR_DAMAGE_PER_LEVEL = 14;
// 苔光实验台「采样」：波间商店多上架、刷新更便宜。
const MOSS_LAB_EXTRA_OFFER_STRENGTH = 0.3;
const MOSS_LAB_FREE_REFRESH_STRENGTH = 0.6;
// 授粉回廊「授粉」：拾取经验时有几率开花，稍后炸开。
const POLLEN_BLOOM_CHANCE = 0.1;
const POLLEN_BLOOM_DELAY = 2;
const POLLEN_BLOOM_RADIUS = 90;
const POLLEN_BLOOM_DAMAGE_BASE = 24;
const POLLEN_BLOOM_DAMAGE_PER_LEVEL = 6;
// 晶露露台「凝晶」：每击败一定数量的害虫结出一颗晶露，拾取回血并短暂无敌。
const CRYSTAL_KILLS_PER_DROP = 120;
const CRYSTAL_HEAL_RATIO = 0.15;
const CRYSTAL_SHIELD_SECONDS = 3;
const CRYSTAL_PICKUP_RADIUS = 30;
const CRYSTAL_LIFETIME = 30;

// The tutorial does NOT share the campaign skeleton. Reusing it meant slot 2 was always
// 猎杀 (3 elites) and slot 3 was always drawn from the high-pressure finale pool, then a
// boss — with one or two skills and almost no upgrades. That is unplayable as a first
// experience, so the tutorial gets an authored, deterministic plan instead:
//   1. 歼灭 — learn moving, auto-fire, exp pickup and the level-up popup.
//   2. 采集 — 灵露 is scattered, so this teaches traversal and the camera. Spawns stay low
//      and the pickups hand out extra exp, so the player reaches the boss with levels.
//   3. 歼灭 — a denser crowd to practise on, still with no elites and no objective risk.
// A tutorial should be the same every time, otherwise it cannot teach.
const WAVE_TUTORIAL_ORDER = Object.freeze(["cull", "gather", "cull"]);
// Authored per-wave goals for the tutorial, indexed by wave number − 1.
//
// These are sized against how many enemies actually *reach the player*, not how many
// spawn. On a 9x map those are very different numbers, and sizing against spawns is what
// made earlier versions impossible to finish. With the tutorial's speed override and
// near-edge spawning, roughly 36 enemies arrive on wave 1 and 44 on wave 3 while standing
// still; goals sit near 40% of that so the wave clears without the player having to
// actively hunt anything down.
const TUTORIAL_WAVE_KILL_GOALS = Object.freeze([14, 0, 18]);
const TUTORIAL_WAVE_DEW_GOAL = 5;

// Note: the no-replacement draw this needs already exists as pickRandom(items, count)
// near the top of the file, so there is no shuffle helper here on purpose.

// 坚守 sanctuary tuning.
const HOLD_ZONE_RADIUS = 168;
// Leaving the circle bleeds progress back, but slower than it fills, so *choosing* to
// leave costs you time rather than wiping the attempt.
const HOLD_ZONE_DECAY = 0.3;
const HOLD_ZONE_MOVE_SECONDS = 24;
// Grace window after the circle relocates. The decay is meant to punish stepping out, not
// to punish the forced walk to a new circle the player didn't ask for — crossing the arena
// could previously eat several seconds of progress before you could possibly arrive.
const HOLD_ZONE_TRAVEL_GRACE = 4.5;

// 净化 nest tuning.
const NEST_BROOD_INTERVAL = 3.4;

// 采集 dew tuning.
const DEW_ORB_RADIUS = 20;
const DEW_ORB_EXP = 30;

// 祭坛 tuning: charging requires the player to be holding the ring, so it is "fight from
// here" rather than 坚守's "stand here and wait". Widened from 190 because the ring also
// has to be big enough to fight from without constantly clipping out of it.
const ALTAR_RADIUS = 230;
const ALTAR_MOVE_SECONDS = 30;
// Most skills detonate under the enemy's feet, which means the kill lands wherever the
// pack happens to be, not where the player is. Dodging a step out of the ring would
// otherwise silently void that whole volley, so holding the ring leaves a trailing
// window of credit.
const ALTAR_HOLD_GRACE = 2;

// 禁域 tuning: telegraphed walls that sweep the arena. A band spans the whole arena
// perpendicular to its travel, and it moves faster than the player's base speed, so a
// solid wall was unavoidable by construction — there was no direction to run. Every band
// therefore carries a gap the player can move into, which is the actual counterplay.
// Blink covers 110px, so the band is also narrow enough to blink straight through.
const SWEEP_BAND_HALF_WIDTH = 46;
const SWEEP_BAND_SPEED = 112;
const SWEEP_BAND_DAMAGE_RATIO = 0.16;
const SWEEP_BAND_HIT_COOLDOWN = 1.1;
// The opening, measured across the band. Wide enough to stand in comfortably.
const SWEEP_GAP_HALF_WIDTH = 190;
// The gap slides along the band so you cannot park in one spot for the whole wave.
const SWEEP_GAP_DRIFT_SPEED = 95;

// ── 种脉共鸣 ──────────────────────────────────────────────────────────────────
// Every enemy a ring sweeps relays a smaller ring. Capped because a packed field is
// meant to cascade spectacularly, not to spawn rings faster than they retire.
const RESONANCE_MAX_RINGS = 40;
// A beat between generations so the chain reads as a cascade, not one flash.
const RESONANCE_RELAY_DELAY = 0.09;

// ── 皇庭威仪 ──────────────────────────────────────────────────────────────────
// 御苑回春 can extend the court by killing in it; this is the ceiling so it can't become
// permanent uptime.
const ROYAL_COURT_MAX_DURATION = 14;

// 突袭 tuning: the pack arrives in batches so the wave has a duration floor independent
// of player DPS. A top-up also fires when the field is nearly clear, so a fast player is
// never left standing around waiting for the next timer.
const RAID_BATCH_SIZE = 4;
const RAID_BATCH_INTERVAL = 10;
// Top-up only once the field is genuinely empty. At a threshold of 2 a strong build
// cleared each batch instantly and pulled the next one in early, which collapsed the
// spawn schedule back to "all of them at once" and undid the pacing floor.
const RAID_TOPUP_THRESHOLD = 0;

// 裂群 tuning: trash splits once on death. One generation only — two generations turns a
// single wave into an unbounded population explosion.
const SPLIT_CHILD_COUNT = 2;
const SPLIT_CHILD_HEALTH_RATIO = 0.3;
const SPLIT_CHILD_SPEED_RATIO = 1.3;
const SPLIT_CHILD_RADIUS_RATIO = 0.66;

// 露金 income and 波间商店 tuning. Wave clears are the bulk of it; elites (+5), nests (+3)
// and 灵露 (+1) top it up, which quietly pays objective waves better than plain culls.
const WAVE_CLEAR_DEW_BASE = 6;
const WAVE_CLEAR_DEW_PER_WAVE = 2;
const WAVE_CLEAR_DEW_EARLY_BONUS = 4;
const WAVE_SHOP_OFFER_COUNT = 3;
const WAVE_SHOP_REFRESH_COST = 5;

// Wave durations are weights rather than absolute seconds: they are fitted to whatever
// round length the region advertises, so a region's "20 分钟" stays true and the short
// tutorial round still gets a real rhythm.
const WAVE_TYPE_LIBRARY = Object.freeze({
  cull: {
    id: "cull",
    name: "歼灭",
    objective: "击杀足够数量的害虫",
    durationWeight: 1,
    densityScale: 1,
    killGoalBase: 55,
    eliteGoal: 0,
  },
  hunt: {
    id: "hunt",
    name: "猎杀",
    objective: "击杀全部标记精英即可提前结束",
    durationWeight: 1,
    densityScale: 0.72,
    killGoalBase: 0,
    eliteGoal: 2,
  },
  purge: {
    id: "purge",
    name: "净化",
    objective: "摧毁场上所有虫巢，它们会不断孵化害虫",
    durationWeight: 0.95,
    // Ambient spawns drop hard because the nests themselves are the pressure.
    densityScale: 0.45,
    killGoalBase: 0,
    eliteGoal: 0,
    nestGoal: 3,
  },
  gather: {
    id: "gather",
    name: "采集",
    objective: "拾取散落在庭域各处的灵露",
    durationWeight: 0.95,
    densityScale: 0.9,
    killGoalBase: 0,
    eliteGoal: 0,
    dewGoal: 8,
  },
  hold: {
    id: "hold",
    name: "坚守",
    objective: "留在净土圈内直到净化完成，圈会定期转移",
    durationWeight: 1,
    // You are pinned in place, so the field gets busier to make that cost something.
    densityScale: 1.45,
    killGoalBase: 0,
    eliteGoal: 0,
    holdSeconds: 42,
  },
  surge: {
    id: "surge",
    name: "潮汐",
    objective: "顶住短时间的高密度虫潮",
    durationWeight: 0.42,
    densityScale: 2.8,
    killGoalBase: 0,
    eliteGoal: 0,
  },
  raid: {
    id: "raid",
    name: "突袭",
    objective: "清掉一波波袭来的疾影刺虫即可提前结束",
    durationWeight: 0.9,
    // Ambient spawns thin right out: the raiders are the entire threat.
    densityScale: 0.5,
    killGoalBase: 0,
    eliteGoal: 0,
    // Fast and fragile, so this reads as the opposite problem to 猎杀's slow walls.
    // The pack arrives in batches rather than all at once: six raiders dumped on the
    // field at cast time died in seconds to any developed build, so the wave was over
    // almost before it started. Batching puts a floor on its length that raw DPS can't
    // skip past, because the objective can't complete before the last batch has landed.
    raiderGoal: 24,
  },
  altar: {
    id: "altar",
    name: "祭坛",
    objective: "守在祭坛圈内击杀害虫为其充能，离开则停止充能",
    durationWeight: 1,
    densityScale: 1.15,
    killGoalBase: 0,
    eliteGoal: 0,
    // "Fight here", as opposed to 坚守's "stand here" — kills outside the ring don't count.
    altarGoal: 26,
  },
  sweep: {
    id: "sweep",
    name: "禁域",
    objective: "在扫过庭域的禁域屏障之间撑过本波",
    durationWeight: 0.9,
    densityScale: 0.85,
    killGoalBase: 0,
    eliteGoal: 0,
    // No objective to finish: this one is pure positioning pressure on the timer.
    sweepBands: 3,
  },
  split: {
    id: "split",
    name: "裂群",
    objective: "击杀足够数量的害虫，但它们死后会一分为二",
    durationWeight: 0.95,
    densityScale: 0.8,
    // The goal counts the children too, so it can afford to be high.
    killGoalBase: 85,
    eliteGoal: 0,
    splitOnDeath: true,
  },
});

// Per-wave modifiers are temporary variety, not a tax on your build: they expire with
// the wave, you never pick them, and the harsher ones pay out extra experience.
const WAVE_MODIFIER_LIBRARY = Object.freeze([
  { id: "calm", name: "平静", description: "本波没有额外变化。" },
  { id: "swift", name: "疾行", description: "本波害虫移速 +40%。", speedScale: 1.4 },
  { id: "tough", name: "厚甲", description: "本波害虫生命 +50%。", healthScale: 1.5 },
  { id: "swarm", name: "虫群", description: "本波刷怪密度 +60%，但害虫更脆。", densityScale: 1.6, healthScale: 0.68 },
  { id: "frenzy", name: "狂乱", description: "本波害虫移速与伤害 +25%，经验掉落 +40%。", speedScale: 1.25, damageScale: 1.25, expScale: 1.4 },
]);

function getWaveTypeDefinition(typeId) {
  return WAVE_TYPE_LIBRARY[typeId] || WAVE_TYPE_LIBRARY.cull;
}

function getWaveModifierDefinition(modifierId) {
  return WAVE_MODIFIER_LIBRARY.find((item) => item.id === modifierId) || WAVE_MODIFIER_LIBRARY[0];
}

function createLandscapeAuraState() {
  return {
    decoy: null,
    gustTimer: WIND_GUST_INTERVAL,
    nightTimer: MOON_NIGHT_INTERVAL,
    nightActiveTimer: 0,
    confuseTimer: FERN_CONFUSE_INTERVAL,
    amberTimer: AMBER_SEAL_INTERVAL,
    rainTimer: SPORE_RAIN_INTERVAL,
    rainActiveTimer: 0,
    rainTickTimer: 0,
    ivyCharges: IVY_WALL_CHARGES,
    ivyWallTimer: 0,
    meteorTimer: STAR_METEOR_INTERVAL,
    shopFreeRefreshUsed: false,
    blooms: [],
    crystals: [],
    killsSinceCrystal: 0,
  };
}

// 多个词条叠加时各项倍率相乘，名称与说明依次拼接。
function combineWaveModifiers(modifierIds) {
  const definitions = (modifierIds || []).map(getWaveModifierDefinition).filter((modifier) => modifier.id !== "calm");
  if (definitions.length === 0) {
    return WAVE_MODIFIER_LIBRARY[0];
  }
  if (definitions.length === 1) {
    return definitions[0];
  }
  const multiply = (key) => definitions.reduce((product, modifier) => product * (modifier[key] ?? 1), 1);
  return {
    id: definitions.map((modifier) => modifier.id).join("+"),
    name: definitions.map((modifier) => modifier.name).join("·"),
    description: definitions.map((modifier) => modifier.description).join(" "),
    speedScale: multiply("speedScale"),
    healthScale: multiply("healthScale"),
    densityScale: multiply("densityScale"),
    damageScale: multiply("damageScale"),
    expScale: multiply("expScale"),
  };
}
const UPGRADE_CHOICE_WEIGHTS = Object.freeze({
  general: 1,
  "skill-unlock": 3,
  "skill-level": 6,
  exclusive: 4,
});
const SPECIAL_GENERAL_UPGRADE_IDS = new Set(["monsterPressure", "minuteVacuum", "projectileOverload", "summonOverload"]);

function pickSwordGlowColor(currentColor) {
  const options = SWORD_GLOW_COLORS.filter((color) => color !== currentColor);
  return options[Math.floor(Math.random() * options.length)] || SWORD_GLOW_COLORS[0];
}

function traceDiamond(ctx, width, height) {
  ctx.beginPath();
  ctx.moveTo(0, -height / 2);
  ctx.lineTo(width / 2, 0);
  ctx.lineTo(0, height / 2);
  ctx.lineTo(-width / 2, 0);
  ctx.closePath();
}

function traceStar(ctx, outerRadius, innerRadius, points = 5) {
  ctx.beginPath();
  for (let index = 0; index < points * 2; index += 1) {
    const angle = -Math.PI / 2 + (Math.PI * index) / points;
    const radius = index % 2 === 0 ? outerRadius : innerRadius;
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius;
    if (index === 0) {
      ctx.moveTo(x, y);
    } else {
      ctx.lineTo(x, y);
    }
  }
  ctx.closePath();
}

function tracePetal(ctx, length, width) {
  ctx.beginPath();
  ctx.moveTo(0, -length / 2);
  ctx.bezierCurveTo(width, -length * 0.22, width, length * 0.18, 0, length / 2);
  ctx.bezierCurveTo(-width, length * 0.18, -width, -length * 0.22, 0, -length / 2);
  ctx.closePath();
}

function traceCrescent(ctx, outerRadius, innerRadius, offsetX) {
  ctx.beginPath();
  ctx.arc(0, 0, outerRadius, -Math.PI * 0.72, Math.PI * 0.72);
  ctx.arc(offsetX, 0, innerRadius, Math.PI * 0.72, -Math.PI * 0.72, true);
  ctx.closePath();
}

function createPlayer() {
  return {
    x: ARENA.width / 2,
    y: ARENA.height / 2,
    health: PLAYER_BASE.maxHealth,
    maxHealth: PLAYER_BASE.maxHealth,
    speed: PLAYER_BASE.speed,
    radius: PLAYER_BASE.radius,
    expPickupRange: PLAYER_BASE.expPickupRange,
    attackMultiplier: PLAYER_BASE.attackMultiplier,
    cooldownScale: PLAYER_BASE.cooldownScale,
    rangeMultiplier: PLAYER_BASE.rangeMultiplier,
    projectileSpeedMultiplier: PLAYER_BASE.projectileSpeedMultiplier,
    projectileSizeMultiplier: PLAYER_BASE.projectileSizeMultiplier,
    projectileCountBonus: 0,
    summonCountBonus: 0,
    // 皇庭威仪: live stacks from the surrounding crowd, and the damage multiplier they buy.
    majestyStacks: 0,
    majestyMultiplier: 1,
    expMultiplier: PLAYER_BASE.expMultiplier,
    critChance: PLAYER_BASE.critChance,
    critDamage: PLAYER_BASE.critDamage,
    dodgeChance: PLAYER_BASE.dodgeChance,
    armor: PLAYER_BASE.armor,
    healthRegen: PLAYER_BASE.healthRegen,
    blinkChargesMax: PLAYER_BASE.blinkChargesMax,
    blinkCharges: PLAYER_BASE.blinkChargesMax,
    blinkRechargeSeconds: PLAYER_BASE.blinkRechargeSeconds,
    blinkRechargeClock: 0,
    barrier: PLAYER_BASE.barrier,
    invulnerableFor: 0,
    phaseFadeFor: 0,
  };
}

export class GameRuntime {
  constructor({ canvas, callbacks = {} }) {
    this.canvas = canvas;
    this.renderer = new PixiRenderer({ canvas });
    this.audio = new AudioManager();
    this.callbacks = callbacks;

    this.state = "menu";
    this.input = {
      up: false,
      down: false,
      left: false,
      right: false,
    };
    this.touchInput = {
      x: 0,
      y: 0,
      active: false,
      lastX: 0,
      lastY: -1,
    };

    this.player = createPlayer();
    this.generalLevels = Object.fromEntries(GENERAL_UPGRADES.map((item) => [item.id, 0]));
    this.specialBoonLevels = Object.fromEntries(SPECIAL_BOON_LIBRARY.map((item) => [item.id, 0]));
    this.skillStates = {};
    this.activeSkillTrigger = null;
    this.pendingChoiceMode = null;
    this.specialState = this.createSpecialState();
    this.session = null;
    this.enemies = [];
    this.enemyProjectiles = [];
    this.projectiles = [];
    this.pulses = [];
    this.fields = [];
    this.strikes = [];
    this.mines = [];
    this.skillEffects = [];
    this.mirrorClones = [];
    this.meteors = [];
    this.beacons = [];
    this.companions = [];
    this.damageNumbers = [];
    this.pickups = [];
    this.bossHazards = [];
    // Ground markers owned by the current wave objective (净土圈 / 灵露).
    this.waveMarkers = [];
    this.waveShopOffers = [];
    // 郁金雷网 rods, 琥珀齿轮 gears and 蓝焰燎原 patches: persistent placed objects rather
    // than projectiles, so they get their own pools.
    this.tulipRods = [];
    this.gears = [];
    this.flames = [];
    // 皇庭威仪: an aura that lives on the player rather than in the world.
    this.royalCourt = null;
    this.orbitAngle = 0;
    this.lastTimestamp = 0;
    this.hudClock = 0;
    this.gameSpeedMultiplier = 1;
    // Game feel: screen shake magnitude (decays in renderer) and hit-stop timer (freezes sim briefly).
    this.screenShake = 0;
    this.hitStopTimer = 0;
    this.reducedMotion = false;
    this.pendingChoices = [];
    this.keysBound = false;
    this.metaUnlocks = createDefaultUnlockState();

    this.bindKeys();
    this.callbacks.onSpeedChange?.(this.gameSpeedMultiplier);
    this.renderIdleFrame();
  }

  createSpecialState() {
    return {
      phaseFadeCycle: 10,
      phaseFadeInterval: 10,
      phaseFadeDuration: 3,
      chargedStrikeChance: 0.01,
      chargedStrikeActive: false,
      killingIntentHits: 0,
      killingIntentFor: 0,
      killingIntentCooldown: 0,
      frostBudDamageTaken: 0,
      frostBudCooldown: 0,
      frostBudZone: null,
      iceThornCooldown: 0,
      emberSlowStacks: 0,
      lastTriggeredSkill: null,
    };
  }

  resetMovementInput() {
    this.input.up = false;
    this.input.down = false;
    this.input.left = false;
    this.input.right = false;
    this.clearTouchMovement();
  }

  setMovementInput(key, pressed) {
    if (key === "w" || key === "ArrowUp") this.input.up = pressed;
    if (key === "s" || key === "ArrowDown") this.input.down = pressed;
    if (key === "a" || key === "ArrowLeft") this.input.left = pressed;
    if (key === "d" || key === "ArrowRight") this.input.right = pressed;
  }

  setTouchMovement(x, y) {
    const nextX = clamp(x, -1, 1);
    const nextY = clamp(y, -1, 1);
    const active = Math.hypot(nextX, nextY) > 0.08;
    this.touchInput.x = active ? nextX : 0;
    this.touchInput.y = active ? nextY : 0;
    this.touchInput.active = active;
    if (active) {
      const length = Math.hypot(nextX, nextY) || 1;
      this.touchInput.lastX = nextX / length;
      this.touchInput.lastY = nextY / length;
    }
  }

  clearTouchMovement() {
    this.touchInput.x = 0;
    this.touchInput.y = 0;
    this.touchInput.active = false;
  }

  getMovementVector() {
    let dx = 0;
    let dy = 0;

    if (this.input.up) dy -= 1;
    if (this.input.down) dy += 1;
    if (this.input.left) dx -= 1;
    if (this.input.right) dx += 1;

    dx += this.touchInput.x;
    dy += this.touchInput.y;

    return {
      x: clamp(dx, -1, 1),
      y: clamp(dy, -1, 1),
    };
  }

  getBlinkDirection() {
    const movement = this.getMovementVector();
    if (movement.x !== 0 || movement.y !== 0) {
      return movement;
    }

    if (this.touchInput.active || Math.hypot(this.touchInput.lastX, this.touchInput.lastY) > 0.08) {
      return {
        x: this.touchInput.lastX || 0,
        y: this.touchInput.lastY || -1,
      };
    }

    return { x: 0, y: -1 };
  }

  bindKeys() {
    if (this.keysBound) {
      return;
    }

    window.addEventListener("keydown", (event) => {
      this.setMovementInput(event.key, true);
      if (event.code === "Space") {
        event.preventDefault();
        this.tryBlink();
      }
      if (event.key === "Escape") {
        if (this.state === "running") {
          this.pause();
        } else if (this.state === "paused") {
          this.resume();
        } else if (this.state === "shop") {
          // Esc is the natural "I'm done shopping" gesture.
          this.closeWaveShop();
        }
      }
    });

    window.addEventListener("keyup", (event) => {
      this.setMovementInput(event.key, false);
    });

    window.addEventListener("blur", () => {
      this.resetMovementInput();
    });

    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState !== "visible") {
        this.resetMovementInput();
      }
    });

    window.addEventListener(
      "contextmenu",
      (event) => {
        this.resetMovementInput();
        if (event.target === this.canvas && this.state !== "menu") {
          event.preventDefault();
        }
      },
      true,
    );

    this.keysBound = true;
  }

  resizeViewport(width, height) {
    this.renderer.resize(width, height);
  }

  setEyeComfortMode(enabled) {
    this.renderer.setEyeComfortMode(enabled);
    if (this.state === "menu") {
      this.renderIdleFrame();
      return;
    }
    this.render();
  }

  startRun(progress, options = {}) {
    const difficultyLevel = normalizeDifficultyLevel(options.difficultyLevel ?? progress?.settings?.difficultyLevel ?? 1);
    const difficultyProfile = scaleProfile(getDifficultyProfile(difficultyLevel), options.profileScales);
    const bossDefinition = options.bossId ? getMonsterDefinition(options.bossId) || getBossDefinitionForDifficulty(difficultyLevel) : getBossDefinitionForDifficulty(difficultyLevel);
    const regionDefinition = options.regionId ? getRegionDefinition(options.regionId) : null;
    const defaultUnlocks = createDefaultUnlockState();
    this.metaUnlocks = {
      skills: { ...defaultUnlocks.skills, ...(progress?.unlocks?.skills || {}) },
      exclusives: { ...defaultUnlocks.exclusives, ...(progress?.unlocks?.exclusives || {}) },
      disabledExclusives: { ...defaultUnlocks.disabledExclusives, ...(progress?.unlocks?.disabledExclusives || {}) },
    };
    if (Array.isArray(options.allowedSkillIds) && options.allowedSkillIds.length > 0) {
      const allowedSkillSet = new Set(options.allowedSkillIds);
      for (const skillId of Object.keys(this.metaUnlocks.skills)) {
        this.metaUnlocks.skills[skillId] = allowedSkillSet.has(skillId);
      }
    }
    const preferredSkillId = options.initialSkillId ?? progress?.settings?.initialSkillId ?? "elfArrow";
    const unlockedSkillIds = Array.isArray(options.allowedSkillIds) && options.allowedSkillIds.length > 0
      ? options.allowedSkillIds.filter((skillId) => Boolean(getSkillDefinition(skillId)))
      : SKILL_LIBRARY.filter((skill) => this.metaUnlocks.skills[skill.id] || skill.startsUnlocked).map((skill) => skill.id);
    const startingSkillId = unlockedSkillIds.includes(preferredSkillId)
      ? preferredSkillId
      : normalizeInitialSkillId(unlockedSkillIds[0] || preferredSkillId, this.metaUnlocks);
    this.player = createPlayer();
    this.resetMovementInput();
    this.generalLevels = Object.fromEntries(GENERAL_UPGRADES.map((item) => [item.id, 0]));
    this.specialBoonLevels = Object.fromEntries(SPECIAL_BOON_LIBRARY.map((item) => [item.id, 0]));
    this.skillStates = {};
    this.activeSkillTrigger = null;
    this.pendingChoiceMode = null;
    this.specialState = this.createSpecialState();
    this.session = {
      elapsed: 0,
      kills: 0,
      level: 1,
      exp: 0,
      expRequired: 18,
      spawnTimer: 0.85,
      spawnRateMultiplier: difficultyProfile.spawnRateMultiplier,
      coinRewardMultiplier: difficultyProfile.coinMultiplier * (options.energyRewardScale ?? 1),
      expVacuumEnabled: false,
      expVacuumInterval: 0,
      expVacuumTimer: 0,
      bossSpawned: false,
      resultShown: false,
      mode: options.mode || "survival",
      selectedCharacterId: options.characterId || null,
      regionId: options.regionId || null,
      regionMonsterId: regionDefinition?.specialMonsterId || null,
      allowedSkillIds: unlockedSkillIds,
      roundDurationSeconds: options.roundDurationSeconds || ROUND_DURATION_SECONDS,
      difficultyLevel,
      difficultyProfile,
      bossId: bossDefinition.id,
      // 收尾方式：boss = 刷出区域 Boss；leader = 刷出精英首领，全部击败即胜利。
      finale: options.finale === "leader" ? "leader" : "boss",
      finaleLeadersRemaining: 0,
      // 挑战战：每一波都叠加两个非平静词条。
      challenge: Boolean(options.challenge),
      // 猎杀波可抽到的特殊增益；未传入时不限制。
      allowedBoonIds: Array.isArray(options.allowedBoonIds) ? new Set(options.allowedBoonIds) : null,
      // 景观光环：{ 景观 id: 强度 0–1 }
      landscapeAuras: Object.fromEntries((options.landscapeAuras || []).map((aura) => [aura.landscapeId, aura.strength])),
      noonTimer: SUNDIAL_NOON_INTERVAL,
      noonActiveTimer: 0,
      aura: createLandscapeAuraState(),
      startingSkillId,
      upgradesExhaustedNotified: false,
      pendingSpecialChoices: 0,
      // Wave pacing state. Elites now arrive as hunt-wave objectives rather than on a
      // fixed timer, which keeps the special-boon cadence tied to a readable event.
      wavePlan: [],
      waveIndex: 0,
      wavePhase: "combat",
      waveTimer: 0,
      waveTypeId: "cull",
      waveModifierIds: ["calm"],
      waveKillBaseline: 0,
      waveKillGoal: 0,
      waveEliteKills: 0,
      waveEliteGoal: 0,
      // Objective counters for 净化 / 采集 / 坚守 / 突袭 / 祭坛.
      waveNestGoal: 0,
      waveNestKills: 0,
      waveDewGoal: 0,
      waveDewCollected: 0,
      waveHoldRequired: 0,
      waveHoldProgress: 0,
      waveHoldGrace: 0,
      waveZoneTimer: 0,
      waveRaiderGoal: 0,
      waveRaiderKills: 0,
      waveRaiderSpawned: 0,
      waveRaiderTimer: 0,
      waveAltarGoal: 0,
      waveAltarCharge: 0,
      waveAltarTimer: 0,
      waveAltarHold: 0,
      // 裂群: trash splits once on death while this is set.
      waveSplitOnDeath: false,
      intermissionTimer: 0,
      intermissionRewardTaken: false,
      intermissionShopTaken: false,
      // 露金: in-run currency, spent only at the 波间商店.
      dewCoins: 0,
      dewCoinsSpent: 0,
      discoveries: {
        monsters: new Set(),
        skills: new Set(),
      },
    };
    this.session.wavePlan = this.buildWavePlan();
    this.enemies = [];
    this.enemyProjectiles = [];
    this.projectiles = [];
    this.pulses = [];
    this.fields = [];
    this.strikes = [];
    this.mines = [];
    this.skillEffects = [];
    this.mirrorClones = [];
    this.meteors = [];
    this.beacons = [];
    this.companions = [];
    this.damageNumbers = [];
    this.pickups = [];
    this.bossHazards = [];
    this.waveMarkers = [];
    this.waveShopOffers = [];
    this.tulipRods = [];
    this.gears = [];
    this.flames = [];
    this.royalCourt = null;
    this.orbitAngle = 0;
    this.pendingChoices = [];
    this.screenShake = 0;
    this.hitStopTimer = 0;
    this.setGameSpeed(1);

    this.applyTalents(progress?.talents || {});
    this.unlockSkill(startingSkillId, false);
    this.startWave(1);
    this.state = "running";
    this.lastTimestamp = 0;
    this.callbacks.onSessionLabel?.(
      "战斗进行中",
      `起始技能：${getSkillDefinition(startingSkillId)?.name || "精灵箭术"}，撑过 ${this.getWaveCount()} 个波次并${this.session.finale === "leader" ? "击败精英首领" : "击败最终 Boss"}`
    );
    this.callbacks.onOverlayChange?.(null);
    this.emitHud();
    window.requestAnimationFrame((timestamp) => this.loop(timestamp));
  }

  applyTalents(talentLevels) {
    for (const talent of TALENT_LIBRARY) {
      const level = talentLevels[talent.id] || 0;
      if (level > 0) {
        talent.apply(this.player, level, this.session);
      }
    }

    this.player.health = this.player.maxHealth;
  }

  unlockSkill(skillId, showToast = true) {
    const definition = getSkillDefinition(skillId);
    if (!definition || this.skillStates[skillId]) {
      return;
    }

    this.skillStates[skillId] = {
      level: 1,
      cooldown: 0.1,
      exclusives: Object.fromEntries((definition.exclusiveUpgrades || []).map((upgrade) => [upgrade.id, 0])),
      glowColor: null,
    };
    this.session.discoveries.skills.add(skillId);
    if (showToast) {
      this.callbacks.onToast?.(`解锁技能：${definition.name}`);
    }
  }

  setGameSpeed(multiplier) {
    const nextMultiplier = multiplier >= 2 ? 2 : 1;
    this.gameSpeedMultiplier = nextMultiplier;
    this.callbacks.onSpeedChange?.(nextMultiplier);
    return nextMultiplier;
  }

  toggleGameSpeed() {
    return this.setGameSpeed(this.gameSpeedMultiplier === 2 ? 1 : 2);
  }

  pause() {
    if (this.state !== "running") {
      return;
    }
    this.state = "paused";
    this.callbacks.onOverlayChange?.("pauseScreen");
    this.callbacks.onSessionLabel?.("战斗暂停", "按 Esc 或按钮继续");
    this.emitHud();
  }

  resume() {
    if (this.state !== "paused") {
      return;
    }
    this.state = "running";
    this.callbacks.onOverlayChange?.(null);
    const resumeType = this.getCurrentWaveType();
    this.callbacks.onSessionLabel?.(
      this.session?.bossSpawned
        ? this.getFinaleLabel()
        : this.session?.wavePhase === "intermission"
          ? "波间休整"
          : `第 ${this.session?.waveIndex || 1}/${this.getWaveCount()} 波 · ${resumeType.name}`,
      this.session?.bossSpawned ? this.getFinaleObjective() : resumeType.objective,
    );
    this.lastTimestamp = 0;
    window.requestAnimationFrame((timestamp) => this.loop(timestamp));
  }

  abandonRun() {
    if (!this.session) {
      return;
    }
    this.finishRun(false, true);
  }

  chooseUpgrade(choiceKey) {
    if (this.state !== "levelup") {
      return;
    }

    const picked = this.pendingChoices.find((choice) => choice.key === choiceKey);
    if (!picked) {
      return;
    }

    const resolvedMode = this.pendingChoiceMode;
    if (resolvedMode === "special") {
      this.applySpecialBoonChoice(picked);
    } else {
      // Wave rewards draw from the same growth pool as level-ups.
      this.applyUpgradeChoice(picked);
    }
    this.pendingChoices = [];
    this.pendingChoiceMode = null;
    if (this.tryStartSpecialBoonChoice()) {
      this.lastTimestamp = 0;
      return;
    }

    if (this.tryStartLevelUp()) {
      this.lastTimestamp = 0;
      return;
    }

    // With every popup resolved, the intermission's shop gets its turn. This covers both
    // the wave reward and any level-ups that chained off it.
    if (this.session?.wavePhase === "intermission" && this.tryOpenWaveShop()) {
      this.lastTimestamp = 0;
      return;
    }

    this.state = "running";
    this.callbacks.onOverlayChange?.(null);
    if (resolvedMode === "wave" && this.session?.wavePhase === "intermission") {
      const nextEntry = this.session.wavePlan[this.session.waveIndex] || null;
      const nextType = nextEntry ? getWaveTypeDefinition(nextEntry.typeId) : null;
      this.callbacks.onSessionLabel?.(
        "波间休整",
        nextType ? `下一波：${nextType.name} — ${nextType.objective}` : "准备迎战最终 Boss",
      );
    } else {
      this.callbacks.onSessionLabel?.("战斗进行中", "升级完成，继续推进局内成长");
    }
    this.emitHud();
    this.lastTimestamp = 0;
    window.requestAnimationFrame((timestamp) => this.loop(timestamp));
  }

  applyUpgradeChoice(choice) {
    if (choice.type === "general") {
      const upgrade = GENERAL_UPGRADES.find((item) => item.id === choice.id);
      if (!upgrade) {
        return;
      }
      this.generalLevels[upgrade.id] += 1;
      upgrade.apply(this.player, this.session);
      this.callbacks.onToast?.(`获得成长：${upgrade.name}`);
      if (upgrade.id === "minuteVacuum") {
        this.pullAllExpPickups();
      }
      return;
    }

    if (choice.type === "skill-unlock") {
      this.unlockSkill(choice.id, true);
      return;
    }

    if (choice.type === "skill-level") {
      const skillState = this.skillStates[choice.id];
      const definition = getSkillDefinition(choice.id);
      if (!skillState || !definition) {
        return;
      }
      skillState.level = clamp(skillState.level + 1, 1, definition.maxLevel);
      this.callbacks.onToast?.(`技能提升：${definition.name} Lv.${skillState.level}`);
      return;
    }

    if (choice.type === "exclusive") {
      const skillState = this.skillStates[choice.skillId];
      const definition = getSkillDefinition(choice.skillId);
      const exclusive = definition?.exclusiveUpgrades.find((item) => item.id === choice.id);
      if (!skillState || !exclusive) {
        return;
      }
      skillState.exclusives[choice.id] += 1;
      if (choice.id === "swordGlow") {
        skillState.glowColor = skillState.glowColor || pickSwordGlowColor();
      }
      if (choice.id === "swordGlowColor") {
        skillState.glowColor = pickSwordGlowColor(skillState.glowColor);
      }
      this.callbacks.onToast?.(`专属成长：${exclusive.name}`);
    }
  }

  buildAllUpgradeChoices() {
    const choices = [];
    const unlockedSkills = this.metaUnlocks.skills || {};
    const unlockedExclusives = this.metaUnlocks.exclusives || {};
    const disabledExclusives = this.metaUnlocks.disabledExclusives || {};
    const allowedSkillSet = this.session?.allowedSkillIds?.length ? new Set(this.session.allowedSkillIds) : null;

    for (const general of GENERAL_UPGRADES) {
      const level = this.generalLevels[general.id] || 0;
      if (level < general.maxLevel && this.isGeneralUpgradeAvailable(general.id)) {
        choices.push({
          key: `general:${general.id}`,
          type: "general",
          id: general.id,
          title: general.name,
          description: general.description,
          detail: `当前 ${level} / ${general.maxLevel}`,
        });
      }
    }

    for (const skill of SKILL_LIBRARY) {
      if (allowedSkillSet && !allowedSkillSet.has(skill.id)) {
        continue;
      }

      const purchased = unlockedSkills[skill.id] || skill.startsUnlocked;
      if (!purchased) {
        continue;
      }

      const state = this.skillStates[skill.id];
      if (!state) {
        choices.push({
          key: `skill-unlock:${skill.id}`,
          type: "skill-unlock",
          id: skill.id,
          title: `解锁 ${skill.name}`,
          description: skill.description,
          detail: "新技能",
        });
        continue;
      }

      if (!state) {
        continue;
      }

      if (state.level < skill.maxLevel) {
        choices.push({
          key: `skill-level:${skill.id}`,
          type: "skill-level",
          id: skill.id,
          title: `${skill.name} Lv.${state.level + 1}`,
          description: skill.description,
          detail: `当前 ${state.level} / ${skill.maxLevel}`,
        });
      }

      for (const exclusive of skill.exclusiveUpgrades || []) {
        if (!unlockedExclusives[exclusive.id] || disabledExclusives[exclusive.id]) {
          continue;
        }

        if (exclusive.requiresExclusive && (state.exclusives[exclusive.requiresExclusive] || 0) <= 0) {
          continue;
        }

        const currentLevel = state.exclusives[exclusive.id] || 0;
        if (currentLevel < exclusive.maxLevel) {
          choices.push({
            key: `exclusive:${skill.id}:${exclusive.id}`,
            type: "exclusive",
            id: exclusive.id,
            skillId: skill.id,
            title: `${skill.name} · ${exclusive.name}`,
            description: exclusive.description,
            detail: `当前 ${currentLevel} / ${exclusive.maxLevel}`,
          });
        }
      }
    }

    return choices;
  }

  buildUpgradeChoices() {
    const choices = this.buildAllUpgradeChoices();
    const guaranteedChoice = this.getGuaranteedUpgradeChoice(choices);
    const weightedPool = guaranteedChoice
      ? choices.filter((choice) => choice.key !== guaranteedChoice.key)
      : choices;
    const weightedChoices = pickWeightedRandom(weightedPool, UPGRADE_CHOICE_COUNT - (guaranteedChoice ? 1 : 0), (choice) => this.getUpgradeChoiceWeight(choice));

    return guaranteedChoice ? [guaranteedChoice, ...weightedChoices] : weightedChoices;
  }

  buildPassiveFallbackChoices() {
    const pool = this.buildAllUpgradeChoices().filter(
      (choice) =>
        choice.type !== "skill-unlock" &&
        choice.type !== "special-boon" &&
        !(choice.type === "general" && SPECIAL_GENERAL_UPGRADE_IDS.has(choice.id)),
    );
    if (pool.length === 0) {
      return [];
    }
    return pickWeightedRandom(pool, Math.min(UPGRADE_CHOICE_COUNT, pool.length), (choice) => this.getUpgradeChoiceWeight(choice));
  }

  rerollLevelChoicesToPassives() {
    if (this.state !== "levelup" || this.pendingChoiceMode === "special") {
      return false;
    }

    const choices = this.buildPassiveFallbackChoices();
    if (choices.length === 0) {
      this.callbacks.onToast?.("暂无可替换的被动成长");
      return false;
    }

    this.pendingChoices = choices;
    this.callbacks.onLevelChoices?.(this.pendingChoices);
    this.callbacks.onSessionLabel?.("替换被动", "已替换为被动 / 技能增益选项");
    return true;
  }

  buildSpecialBoonChoices() {
    const allowed = this.session?.allowedBoonIds || null;
    const available = SPECIAL_BOON_LIBRARY.filter(
      (boon) =>
        (!allowed || allowed.has(boon.id)) &&
        (this.specialBoonLevels[boon.id] || 0) <= 0 &&
        this.isSpecialBoonAvailable(boon.id),
    );

    return pickRandom(available, SPECIAL_BOON_CHOICE_COUNT).map((boon) => ({
      key: `special:${boon.id}`,
      type: "special-boon",
      id: boon.id,
      title: boon.name,
      description: boon.description,
      detail: "精英增益",
    }));
  }

  getGuaranteedUpgradeChoice(choices) {
    if (this.session?.mode !== "tutorial") {
      return null;
    }

    const elfArrowState = this.skillStates.elfArrow;
    const elfArrowDefinition = getSkillDefinition("elfArrow");
    if (!elfArrowState || !elfArrowDefinition || elfArrowState.level >= elfArrowDefinition.maxLevel) {
      return null;
    }

    return choices.find((choice) => choice.type === "skill-level" && choice.id === "elfArrow") || null;
  }

  getUpgradeChoiceWeight(choice) {
    return UPGRADE_CHOICE_WEIGHTS[choice.type] || 1;
  }

  getMonsterVarietyCap(profile, totalCount) {
    if (totalCount <= 2) {
      return totalCount;
    }

    const cap = 1 + Math.ceil((profile?.level || 1) / 2);
    return Math.max(2, Math.min(totalCount, cap));
  }

  hasSpecialBoon(boonId) {
    return (this.specialBoonLevels[boonId] || 0) > 0;
  }

  isSpecialBoonAvailable(boonId) {
    if (boonId === "chainTrigger") {
      return Object.keys(this.skillStates).length > 1;
    }

    return true;
  }

  tryStartSpecialBoonChoice() {
    if (!this.session || this.session.pendingSpecialChoices <= 0) {
      return false;
    }

    const choices = this.buildSpecialBoonChoices();
    this.session.pendingSpecialChoices = Math.max(0, this.session.pendingSpecialChoices - 1);
    if (choices.length === 0) {
      this.callbacks.onToast?.("特殊增益已拿满");
      return this.session.pendingSpecialChoices > 0 ? this.tryStartSpecialBoonChoice() : false;
    }

    this.pendingChoices = choices;
    this.pendingChoiceMode = "special";
    this.state = "levelup";
    this.callbacks.onLevelChoices?.(this.pendingChoices);
    this.callbacks.onOverlayChange?.("levelScreen");
    this.callbacks.onSessionLabel?.("精英增益", "从三项特殊增益中选择其一");
    this.emitHud();
    return true;
  }

  queueSpecialBoonChoice() {
    if (!this.session) {
      return;
    }

    this.session.pendingSpecialChoices += 1;
    if (this.state === "running") {
      this.tryStartSpecialBoonChoice();
    }
  }

  applySpecialBoonChoice(choice) {
    const boon = getSpecialBoonDefinition(choice.id);
    if (!boon || this.hasSpecialBoon(boon.id)) {
      return;
    }

    this.specialBoonLevels[boon.id] = 1;

    if (boon.id === "phaseFade") {
      this.specialState.phaseFadeCycle = this.specialState.phaseFadeInterval;
    }

    if (boon.id === "chargedStrike") {
      this.specialState.chargedStrikeChance = 0.01;
    }

    if (boon.id === "killingIntent") {
      this.specialState.killingIntentHits = 0;
      this.specialState.killingIntentFor = 0;
      this.specialState.killingIntentCooldown = 0;
    }

    if (boon.id === "frostBud") {
      this.specialState.frostBudDamageTaken = 0;
      this.specialState.frostBudCooldown = 0;
      this.specialState.frostBudZone = null;
    }

    if (boon.id === "iceThorn") {
      this.specialState.iceThornCooldown = 0;
    }

    if (boon.id === "soulStrip") {
      // Immediately strip any elite/boss already on the field (copy first: stripSoul pushes).
      for (const enemy of [...this.enemies]) {
        if (!enemy.isSoul && (enemy.boss || enemy.elite) && enemy.health > 0) {
          this.stripSoul(enemy);
        }
      }
    }

    this.callbacks.onToast?.(`获得精英增益：${boon.name}`);
  }

  getMonsterStrength(monster) {
    return monster.health + monster.damage * 12 + monster.speed * 1.4 + monster.exp * 8 + monster.radius * 3;
  }

  getMonsterSpawnOrder(profile) {
    const roundDuration = this.session?.roundDurationSeconds || ROUND_DURATION_SECONDS;
    const regionMonsterId = this.session?.regionMonsterId;

    return MONSTER_LIBRARY.filter((monster) => {
      if (monster.boss) {
        return false;
      }

      if (monster.regionExclusive) {
        return monster.id === regionMonsterId && monster.minTime <= roundDuration;
      }

      return monster.minTime <= roundDuration + profile.typeAdvanceSeconds;
    }).sort((left, right) => {
      if (left.regionExclusive !== right.regionExclusive) {
        return left.regionExclusive ? 1 : -1;
      }

      const strengthDelta = this.getMonsterStrength(left) - this.getMonsterStrength(right);
      if (strengthDelta !== 0) {
        return strengthDelta;
      }

      if (left.minTime !== right.minTime) {
        return left.minTime - right.minTime;
      }

      return left.id.localeCompare(right.id);
    });
  }

  getAvailableMonsters(elapsed, profile) {
    const spawnOrder = this.getMonsterSpawnOrder(profile);
    if (spawnOrder.length <= 1) {
      return spawnOrder;
    }

    const regionExclusive = spawnOrder.find((m) => m.regionExclusive);
    const nonRegional = spawnOrder.filter((m) => !m.regionExclusive);

    const cap = this.getMonsterVarietyCap(profile, nonRegional.length);
    const available = [...nonRegional.slice(0, Math.max(1, cap))];

    if (regionExclusive && elapsed >= regionExclusive.minTime) {
      available.push(regionExclusive);
    }

    if (available.length <= 1) {
      return available;
    }

    const roundDuration = Math.max(1, this.session?.roundDurationSeconds || ROUND_DURATION_SECONDS);
    const unlockInterval = roundDuration / available.length;
    const unlockedCount = Math.min(available.length, Math.floor(elapsed / unlockInterval) + 1);
    return available.slice(0, Math.max(1, unlockedCount));
  }

  loop(timestamp) {
    if (this.state !== "running") {
      this.render();
      return;
    }

    if (!this.lastTimestamp) {
      this.lastTimestamp = timestamp;
    }

    const rawDelta = Math.min(0.033, (timestamp - this.lastTimestamp) / 1000);
    this.lastTimestamp = timestamp;
    // Hit-stop: briefly slow the whole simulation to sell heavy impacts. Render still runs each frame.
    let delta = rawDelta;
    if (this.hitStopTimer > 0) {
      this.hitStopTimer = Math.max(0, this.hitStopTimer - rawDelta);
      delta = rawDelta * 0.12;
    }
    const steps = this.gameSpeedMultiplier === 2 ? 2 : 1;
    for (let step = 0; step < steps && this.state === "running"; step += 1) {
      this.update(delta);
    }
    this.render();

    if (this.state === "running") {
      window.requestAnimationFrame((nextTimestamp) => this.loop(nextTimestamp));
    }
  }

  update(delta) {
    const player = this.player;
    const session = this.session;

    session.elapsed += delta;
    player.invulnerableFor = Math.max(0, player.invulnerableFor - delta);
    player.phaseFadeFor = Math.max(0, player.phaseFadeFor - delta);
    if (player.healthRegen > 0 && player.health < player.maxHealth) {
      player.health = Math.min(player.maxHealth, player.health + player.healthRegen * delta);
    }

    if (this.hasSpecialBoon("phaseFade") && player.phaseFadeFor <= 0) {
      this.specialState.phaseFadeCycle -= delta;
      if (this.specialState.phaseFadeCycle <= 0) {
        this.specialState.phaseFadeCycle += this.specialState.phaseFadeInterval;
        player.phaseFadeFor = this.specialState.phaseFadeDuration;
        this.callbacks.onToast?.("虚化");
      }
    }

    this.updateSpecialBoonTimers(delta);

    player.blinkRechargeClock += delta;
    if (player.blinkRechargeClock >= player.blinkRechargeSeconds) {
      player.blinkRechargeClock = 0;
      player.blinkCharges = Math.min(player.blinkChargesMax, player.blinkCharges + 1);
    }

    // Wave pacing drives both the intermissions and the boss entrance now; elites arrive
    // as hunt-wave objectives rather than on a fixed wall-clock interval. Objectives tick
    // first so a goal finished this frame is seen by the wave state in the same frame.
    this.updateWaveObjectives(delta);
    this.updateWaveState(delta);

    this.movePlayer(delta);
    this.spawnEnemies(delta);
    this.updateSkillCooldowns(delta);
    this.updateMirrorClones(delta);
    this.updateProjectiles(delta);
    this.updatePulses(delta);
    this.updateFields(delta);
    this.updateStrikes(delta);
    this.updateTulipGrid(delta);
    this.updateGears(delta);
    this.updateWildfire(delta);
    this.updateRoyalCourt(delta);
    this.updateMines(delta);
    this.updateSkillEffects(delta);
    this.updateDamageNumbers(delta);
    this.updateMeteors(delta);
    this.updateBeacons(delta);
    this.updateOrbitals(delta);
    this.updateThunderSprites(delta);
    this.updateEnemies(delta);
    this.updateEnemyProjectiles(delta);
    this.updateBossHazards(delta);
    this.updatePickups(delta);

    if (session.expVacuumEnabled) {
      session.expVacuumTimer -= delta;
      if (session.expVacuumTimer <= 0) {
        while (session.expVacuumTimer <= 0) {
          session.expVacuumTimer += session.expVacuumInterval;
        }
        this.pullAllExpPickups();
      }
    }

    this.updateLandscapeAuras(delta);

    this.hudClock += delta;
    if (this.hudClock >= 0.12) {
      this.hudClock = 0;
      this.emitHud();
    }
  }

  movePlayer(delta) {
    const movement = this.getMovementVector();
    const dx = movement.x;
    const dy = movement.y;
    // 镰月回旋 "断魂裂割": momentum from returning scythes briefly boosts move speed, then decays.
    if (this.player.harvestMomentum && this.player.harvestMomentum > 1) {
      this.player.harvestMomentum = Math.max(1, this.player.harvestMomentum - delta * 0.35);
    }
    const momentum = this.player.harvestMomentum || 1;
    if (dx !== 0 || dy !== 0) {
      const length = magnitude(dx, dy);
      this.player.x += (dx / length) * this.player.speed * momentum * delta;
      this.player.y += (dy / length) * this.player.speed * momentum * delta;
    }
    this.player.x = clamp(this.player.x, 22, ARENA.width - 22);
    this.player.y = clamp(this.player.y, 22, ARENA.height - 22);
  }

  tryBlink() {
    if (this.state !== "running" || this.player.blinkCharges <= 0) {
      return;
    }

    const previousX = this.player.x;
    const previousY = this.player.y;

    const movement = this.getBlinkDirection();
    let dx = movement.x;
    let dy = movement.y;
    if (dx === 0 && dy === 0) {
      dy = -1;
    }

    if (this.hasSpecialBoon("safeTeleport")) {
      const safePoint = this.findSaferTeleportPoint();
      this.player.x = safePoint.x;
      this.player.y = safePoint.y;
    } else {
      const length = magnitude(dx, dy);
      this.player.x = clamp(this.player.x + (dx / length) * 110, 24, ARENA.width - 24);
      this.player.y = clamp(this.player.y + (dy / length) * 110, 24, ARENA.height - 24);
    }

    this.player.blinkCharges -= 1;
    this.player.invulnerableFor = 0.5;
    if (this.hasSpecialBoon("mirrorImage")) {
      this.spawnMirrorImage(previousX, previousY);
    }
    this.spawnMirrorDecoy(previousX, previousY);
    this.callbacks.onToast?.(this.hasSpecialBoon("safeTeleport") ? "传送完成" : "闪现完成");
    this.emitHud();
  }

  getViewport() {
    return this.renderer.getViewportSize();
  }

  getCamera() {
    const viewport = this.getViewport();
    return {
      width: viewport.width,
      height: viewport.height,
      x: clamp(this.player.x - viewport.width / 2, 0, Math.max(0, ARENA.width - viewport.width)),
      y: clamp(this.player.y - viewport.height / 2, 0, Math.max(0, ARENA.height - viewport.height)),
    };
  }

  getSpawnPoint() {
    const camera = this.getCamera();
    const margin = 72;
    // The viewport is much wider than it is tall, so a left/right spawn is roughly 712px
    // from the player while a top/bottom spawn is roughly 432px. In the tutorial we only
    // use the near (vertical) edges and keep the spread tight, which nearly halves the
    // walk-in time without any visible pop-in. Campaign rounds keep using all four sides.
    const tutorial = this.session?.mode === "tutorial";
    const side = tutorial
      ? 2 + Math.floor(Math.random() * 2)
      : Math.floor(Math.random() * 4);
    // How far along the edge a spawn may stray from directly above/below the player.
    const spread = tutorial ? camera.width * 0.3 : camera.width + margin * 2;
    let x = 0;
    let y = 0;

    if (tutorial) {
      x = clamp(
        this.player.x + randomBetween(-spread / 2, spread / 2),
        camera.x - margin,
        camera.x + camera.width + margin,
      );
      y = side === 2 ? camera.y - margin : camera.y + camera.height + margin;
      return {
        x: clamp(x, -40, ARENA.width + 40),
        y: clamp(y, -40, ARENA.height + 40),
      };
    }

    if (side === 0) {
      x = camera.x - margin;
      y = randomBetween(camera.y - margin, camera.y + camera.height + margin);
    } else if (side === 1) {
      x = camera.x + camera.width + margin;
      y = randomBetween(camera.y - margin, camera.y + camera.height + margin);
    } else if (side === 2) {
      x = randomBetween(camera.x - margin, camera.x + camera.width + margin);
      y = camera.y - margin;
    } else {
      x = randomBetween(camera.x - margin, camera.x + camera.width + margin);
      y = camera.y + camera.height + margin;
    }

    return {
      x: clamp(x, -40, ARENA.width + 40),
      y: clamp(y, -40, ARENA.height + 40),
    };
  }

  // ── Wave pacing ─────────────────────────────────────────────────────────────
  // Roll the slot order for this run. 猎杀 is placed first into its reserved slots so its
  // order and count are guaranteed no matter what the draw does; the opener and finale
  // come from curated pools; the rest is a no-replacement draw, shuffled.
  rollWaveOrder(slotCount, eliteSlots) {
    const order = new Array(slotCount).fill(null);
    // Hunts go in first, so their slots and order can't be disturbed by the draw.
    for (const slot of eliteSlots) {
      if (slot >= 1 && slot <= slotCount) {
        order[slot - 1] = "hunt";
      }
    }
    if (order[0] === null) {
      order[0] = pickRandom(WAVE_OPENER_POOL, 1)[0];
    }
    if (order[slotCount - 1] === null) {
      order[slotCount - 1] = pickRandom(WAVE_FINALE_POOL, 1)[0];
    }

    // Remaining slots are drawn without replacement, so one run never repeats the same
    // objective wave. pickRandom returns fewer than asked if the pool is smaller, so top
    // up with extra draws when there are more slots than types.
    const openSlots = [];
    for (let index = 0; index < slotCount; index += 1) {
      if (order[index] === null) {
        openSlots.push(index);
      }
    }
    const bag = pickRandom(WAVE_BODY_POOL, openSlots.length);
    while (bag.length < openSlots.length) {
      bag.push(...pickRandom(WAVE_BODY_POOL, openSlots.length - bag.length));
    }
    openSlots.forEach((slotIndex, pickIndex) => {
      order[slotIndex] = bag[pickIndex];
    });
    return order;
  }

  buildWavePlan() {
    const roundDuration = Math.max(60, this.session?.roundDurationSeconds || ROUND_DURATION_SECONDS);
    const tutorial = this.session?.mode === "tutorial";
    const short = roundDuration <= WAVE_SHORT_ROUND_SECONDS;
    const medium = !short && roundDuration <= WAVE_MEDIUM_ROUND_SECONDS;
    const slotCount = short ? WAVE_SLOT_COUNT_SHORT : medium ? WAVE_SLOT_COUNT_MEDIUM : WAVE_SLOT_COUNT_FULL;
    const eliteSlots = short ? WAVE_ELITE_SLOTS_SHORT : medium ? WAVE_ELITE_SLOTS_MEDIUM : WAVE_ELITE_SLOTS_FULL;
    // The tutorial uses its authored order; everything else rolls.
    const order = tutorial ? [...WAVE_TUTORIAL_ORDER] : this.rollWaveOrder(slotCount, eliteSlots);
    const intermissionSeconds = short
      ? WAVE_SHORT_INTERMISSION_SECONDS
      : medium
        ? WAVE_MEDIUM_INTERMISSION_SECONDS
        : WAVE_INTERMISSION_SECONDS;
    // Everything the intermissions don't eat is combat time, split by weight. The floor
    // keeps a pathologically short round from producing zero-second waves.
    const combatBudget = Math.max(
      order.length * 25,
      roundDuration - intermissionSeconds * (order.length - 1),
    );
    const totalWeight = order.reduce(
      (sum, typeId) => sum + (getWaveTypeDefinition(typeId).durationWeight || 1),
      0,
    );

    let huntIndex = 0;
    return order.map((typeId, index) => {
      const type = getWaveTypeDefinition(typeId);
      // Wave 1 is always calm so the opening can never roll unfair. The tutorial keeps
      // every wave calm: a modifier the player has no way to read yet is just noise.
      const modifierId = index === 0 || tutorial
        ? "calm"
        : WAVE_MODIFIER_LIBRARY[Math.floor(Math.random() * WAVE_MODIFIER_LIBRARY.length)].id;
      // 挑战战不留平静波：每一波（含第 1 波）都叠加两个不同的非平静词条。
      const modifierIds = this.session?.challenge && !tutorial
        ? pickRandom(WAVE_MODIFIER_LIBRARY.filter((modifier) => modifier.id !== "calm"), CHALLENGE_MODIFIER_COUNT).map((modifier) => modifier.id)
        : [modifierId];
      // Hunt count ramps in slot order. Because the hunt slots are assigned before the
      // random draw, this ramp is identical every run regardless of what else is rolled.
      let eliteGoal = type.eliteGoal || 0;
      if (typeId === "hunt") {
        eliteGoal = WAVE_ELITE_COUNTS[huntIndex] ?? WAVE_ELITE_COUNTS[WAVE_ELITE_COUNTS.length - 1];
        huntIndex += 1;
      }
      return {
        typeId,
        modifierIds,
        duration: Math.round((combatBudget * (type.durationWeight || 1)) / totalWeight),
        intermissionSeconds,
        eliteGoal,
      };
    });
  }

  // Wave count is plan-driven now (8 for a campaign round, 3 for the tutorial), so every
  // readout has to ask rather than assume.
  getWaveCount() {
    return this.session?.wavePlan?.length || WAVE_SLOT_COUNT_FULL;
  }

  getCurrentWaveType() {
    return getWaveTypeDefinition(this.session?.waveTypeId);
  }

  getCurrentWaveModifier() {
    return combineWaveModifiers(this.session?.waveModifierIds);
  }

  startWave(waveNumber) {
    const session = this.session;
    if (!session) {
      return;
    }
    const waveCount = this.getWaveCount();
    const index = clamp(waveNumber, 1, waveCount);
    const entry = session.wavePlan[index - 1] || { typeId: "cull", modifierIds: ["calm"] };
    const type = getWaveTypeDefinition(entry.typeId);
    const modifier = combineWaveModifiers(entry.modifierIds);

    session.waveIndex = index;
    session.waveTypeId = type.id;
    session.waveModifierIds = [...(entry.modifierIds || ["calm"])];
    session.wavePhase = "combat";
    session.waveTimer = entry.duration || 150;
    session.waveKillBaseline = session.kills;
    const tutorial = session.mode === "tutorial";
    // The campaign's kill goals assume campaign spawn rates. The tutorial runs at a
    // reduced spawn rate with 1–2 skills, where the campaign numbers are not merely hard
    // but unreachable: wave 1 would ask for 55 kills out of roughly 42 spawns. Tutorial
    // goals are therefore authored to sit at about half of what actually spawns, so the
    // player completes every objective and learns that objectives are completable.
    session.waveKillGoal = type.killGoalBase > 0
      ? tutorial
        ? TUTORIAL_WAVE_KILL_GOALS[index - 1] ?? 20
        : Math.ceil(type.killGoalBase * (1 + (index - 1) * 0.35))
      : 0;
    session.waveEliteKills = 0;
    // The plan's per-wave count wins over the type default so the first hunt stays light.
    session.waveEliteGoal = entry.eliteGoal ?? type.eliteGoal ?? 0;
    session.waveNestGoal = type.nestGoal || 0;
    session.waveNestKills = 0;
    // Dew count creeps up over the run so a late 采集 wave still asks for real travel.
    // The tutorial keeps it short: the map is 9x, and the point here is to teach that you
    // can and should move, not to spend the whole wave walking.
    session.waveDewGoal = type.dewGoal
      ? tutorial
        ? TUTORIAL_WAVE_DEW_GOAL
        : type.dewGoal + Math.floor((index - 1) / 2)
      : 0;
    session.waveDewCollected = 0;
    session.waveHoldRequired = type.holdSeconds || 0;
    session.waveHoldProgress = 0;
    session.waveHoldGrace = 0;
    session.waveZoneTimer = 0;
    // 突袭 scales its pack with the run so a late raid still threatens.
    session.waveRaiderGoal = type.raiderGoal ? type.raiderGoal + Math.floor((index - 1) / 2) : 0;
    session.waveRaiderKills = 0;
    session.waveRaiderSpawned = 0;
    session.waveRaiderTimer = 0;
    session.waveAltarGoal = type.altarGoal ? Math.ceil(type.altarGoal * (1 + (index - 1) * 0.12)) : 0;
    session.waveAltarCharge = 0;
    session.waveAltarTimer = 0;
    session.waveAltarHold = 0;
    session.waveSplitOnDeath = Boolean(type.splitOnDeath);
    session.intermissionTimer = 0;
    session.intermissionRewardTaken = false;
    session.intermissionShopTaken = false;
    session.spawnTimer = 0.6;
    this.waveMarkers = [];

    // Objective waves put their targets on the field immediately so the goal is readable
    // from the first second rather than trickling in.
    for (let count = 0; count < session.waveEliteGoal; count += 1) {
      this.spawnElite();
    }
    for (let count = 0; count < session.waveNestGoal; count += 1) {
      this.spawnNest();
    }
    for (let count = 0; count < session.waveDewGoal; count += 1) {
      this.spawnDewOrb();
    }
    if (session.waveHoldRequired > 0) {
      this.relocateHoldZone(false);
    }
    if (session.waveRaiderGoal > 0) {
      // Only the first batch lands at wave start; the rest arrive on a timer.
      this.spawnRaiderBatch();
    }
    if (session.waveAltarGoal > 0) {
      this.relocateAltar(false);
    }
    if (type.sweepBands > 0) {
      this.spawnSweepBands(type.sweepBands);
    }

    const modifierSuffix = modifier.id === "calm" ? "" : ` · ${modifier.name}`;
    this.callbacks.onToast?.(`第 ${index}/${waveCount} 波 — ${type.name}${modifierSuffix}`);
    this.callbacks.onSessionLabel?.(
      `第 ${index}/${waveCount} 波 · ${type.name}`,
      modifier.id === "calm" ? type.objective : `${type.objective}（${modifier.description}）`,
    );
    this.emitHud();
  }

  isWaveObjectiveComplete() {
    const session = this.session;
    if (!session) {
      return false;
    }
    if (session.waveEliteGoal > 0) {
      return session.waveEliteKills >= session.waveEliteGoal;
    }
    if (session.waveNestGoal > 0) {
      return session.waveNestKills >= session.waveNestGoal;
    }
    if (session.waveDewGoal > 0) {
      return session.waveDewCollected >= session.waveDewGoal;
    }
    if (session.waveHoldRequired > 0) {
      return session.waveHoldProgress >= session.waveHoldRequired;
    }
    if (session.waveRaiderGoal > 0) {
      return session.waveRaiderKills >= session.waveRaiderGoal;
    }
    if (session.waveAltarGoal > 0) {
      return session.waveAltarCharge >= session.waveAltarGoal;
    }
    if (session.waveKillGoal > 0) {
      return session.kills - session.waveKillBaseline >= session.waveKillGoal;
    }
    return false;
  }

  updateWaveState(delta) {
    const session = this.session;
    if (!session || session.bossSpawned) {
      return;
    }

    if (session.wavePhase === "intermission") {
      session.intermissionTimer -= delta;
      if (session.intermissionTimer <= 0) {
        this.startWave(session.waveIndex + 1);
      }
      return;
    }

    session.waveTimer -= delta;
    const clearedEarly = this.isWaveObjectiveComplete();
    if (clearedEarly || session.waveTimer <= 0) {
      this.endCurrentWave(clearedEarly);
    }
  }

  endCurrentWave(clearedEarly) {
    const session = this.session;
    if (!session) {
      return;
    }

    if (clearedEarly) {
      this.callbacks.onToast?.("波次目标达成");
    }

    // Wave clear is the main 露金 income. Clearing the objective early pays a bonus, so
    // pushing the goal is worth something even though the wave ends sooner.
    const payout = WAVE_CLEAR_DEW_BASE
      + session.waveIndex * WAVE_CLEAR_DEW_PER_WAVE
      + (clearedEarly ? WAVE_CLEAR_DEW_EARLY_BONUS : 0);
    this.awardDewCoins(payout, `波次结算 +${payout} 露金`);

    if (session.waveIndex >= this.getWaveCount()) {
      // Final wave over: wipe the field and bring in the finale (boss or elite leaders).
      this.clearBattlefieldForBreak();
      this.startFinale();
      return;
    }

    this.startIntermission();
  }

  // Wipe the field so a break is genuinely a break. Bosses are never removed, and during
  // an intermission surviving elites are spared: a hunt target you *almost* killed should
  // not be deleted along with its special boon. Objective markers always go — they belong
  // to the wave that just ended.
  clearBattlefieldForBreak({ keepElites = false } = {}) {
    this.enemies = this.enemies.filter(
      (enemy) => enemy.boss || (keepElites && (enemy.elite || enemy.isSoul)),
    );
    this.enemyProjectiles = [];
    this.bossHazards = [];
    this.waveMarkers = [];
  }

  startIntermission() {
    const session = this.session;
    const entry = session.wavePlan[session.waveIndex - 1] || null;
    session.wavePhase = "intermission";
    session.intermissionTimer = entry?.intermissionSeconds ?? WAVE_INTERMISSION_SECONDS;
    session.intermissionRewardTaken = false;
    session.intermissionShopTaken = false;
    this.clearBattlefieldForBreak({ keepElites: true });

    // The breather restores a slice of health so chip damage isn't permanent.
    this.player.health = Math.min(
      this.player.maxHealth,
      this.player.health + this.player.maxHealth * WAVE_INTERMISSION_HEAL_RATIO,
    );

    const nextEntry = session.wavePlan[session.waveIndex] || null;
    const nextType = nextEntry ? getWaveTypeDefinition(nextEntry.typeId) : null;
    const nextModifier = nextEntry ? combineWaveModifiers(nextEntry.modifierIds) : null;
    this.callbacks.onSessionLabel?.(
      "波间休整",
      nextType
        ? `下一波：${nextType.name}${nextModifier && nextModifier.id !== "calm" ? ` · ${nextModifier.name}` : ""} — ${nextType.objective}`
        : "准备迎战最终 Boss",
    );
    this.emitHud();
    // The growth pick comes first; the shop opens behind it. If there is no pick to make
    // (everything maxed) the shop still gets its turn.
    if (!this.tryStartWaveReward()) {
      this.tryOpenWaveShop();
    }
  }

  // The reward pick pauses the run; the rest of the intermission then plays out live.
  tryStartWaveReward() {
    const session = this.session;
    if (!session || session.intermissionRewardTaken) {
      return false;
    }
    session.intermissionRewardTaken = true;

    const choices = this.buildUpgradeChoices();
    if (choices.length === 0) {
      return false;
    }

    this.pendingChoices = choices;
    this.pendingChoiceMode = "wave";
    this.state = "levelup";
    this.callbacks.onLevelChoices?.(this.pendingChoices);
    this.callbacks.onOverlayChange?.("levelScreen");
    this.callbacks.onSessionLabel?.("波次奖励", "从三项成长中选择其一，随后继续推进");
    this.emitHud();
    return true;
  }

  // ── 露金 & 波间商店 ──────────────────────────────────────────────────────────
  // 露金 is an in-run currency only: it is never banked between runs, so there is no
  // reason to hoard it past the last intermission.
  awardDewCoins(amount, toast = null) {
    const session = this.session;
    if (!session || !(amount > 0)) {
      return;
    }
    session.dewCoins += Math.round(amount);
    if (toast) {
      this.callbacks.onToast?.(toast);
    }
  }

  getCheapestShopCost() {
    return WAVE_SHOP_LIBRARY.reduce((min, item) => Math.min(min, item.cost), Number.POSITIVE_INFINITY);
  }

  buildWaveShopOffers() {
    // Sample without replacement so one visit never shows the same item twice.
    const pool = [...WAVE_SHOP_LIBRARY];
    const offers = [];
    const count = Math.min(this.getShopOfferCount(), pool.length);
    for (let index = 0; index < count; index += 1) {
      const pick = pool.splice(Math.floor(Math.random() * pool.length), 1)[0];
      offers.push({ key: `shop-${index}-${pick.id}`, itemId: pick.id, purchased: false });
    }
    return offers;
  }

  tryOpenWaveShop() {
    const session = this.session;
    if (!session || session.bossSpawned || session.wavePhase !== "intermission") {
      return false;
    }
    if (session.intermissionShopTaken) {
      return false;
    }
    // Opening a shop you cannot buy anything from is pure friction, so skip it silently.
    if (session.dewCoins < this.getCheapestShopCost()) {
      return false;
    }

    session.intermissionShopTaken = true;
    if (session.aura) {
      session.aura.shopFreeRefreshUsed = false;
    }
    this.waveShopOffers = this.buildWaveShopOffers();
    this.state = "shop";
    this.emitWaveShop();
    this.callbacks.onOverlayChange?.("waveShopScreen");
    this.callbacks.onSessionLabel?.("波间商店", "用露金购买补给，准备好后继续推进");
    this.emitHud();
    return true;
  }

  emitWaveShop() {
    const session = this.session;
    if (!session) {
      return;
    }
    const refreshCost = this.getShopRefreshCost();
    this.callbacks.onWaveShop?.({
      dewCoins: session.dewCoins,
      refreshCost,
      canRefresh: session.dewCoins >= refreshCost,
      offers: this.waveShopOffers.map((offer) => {
        const item = getWaveShopItem(offer.itemId);
        return {
          key: offer.key,
          name: item?.name || offer.itemId,
          description: item?.description || "",
          cost: item?.cost ?? 0,
          purchased: offer.purchased,
          affordable: !offer.purchased && session.dewCoins >= (item?.cost ?? 0),
        };
      }),
    });
  }

  buyWaveShopOffer(offerKey) {
    const session = this.session;
    if (this.state !== "shop" || !session) {
      return false;
    }
    const offer = this.waveShopOffers.find((candidate) => candidate.key === offerKey);
    if (!offer || offer.purchased) {
      return false;
    }
    const item = getWaveShopItem(offer.itemId);
    if (!item || session.dewCoins < item.cost) {
      return false;
    }

    session.dewCoins -= item.cost;
    session.dewCoinsSpent += item.cost;
    offer.purchased = true;
    item.apply(this.player, session);
    this.audio?.playLevelUp?.();
    this.callbacks.onToast?.(`购入 ${item.name}`);
    this.emitWaveShop();
    this.emitHud();
    return true;
  }

  refreshWaveShop() {
    const session = this.session;
    const refreshCost = this.getShopRefreshCost();
    if (this.state !== "shop" || !session || session.dewCoins < refreshCost) {
      return false;
    }
    session.dewCoins -= refreshCost;
    session.dewCoinsSpent += refreshCost;
    if (session.aura && refreshCost === 0) {
      session.aura.shopFreeRefreshUsed = true;
    }
    this.waveShopOffers = this.buildWaveShopOffers();
    this.emitWaveShop();
    this.emitHud();
    return true;
  }

  closeWaveShop() {
    if (this.state !== "shop") {
      return;
    }
    this.waveShopOffers = [];
    this.state = "running";
    this.callbacks.onOverlayChange?.(null);
    const nextEntry = this.session?.wavePlan[this.session.waveIndex] || null;
    const nextType = nextEntry ? getWaveTypeDefinition(nextEntry.typeId) : null;
    this.callbacks.onSessionLabel?.(
      "波间休整",
      nextType ? `下一波：${nextType.name} — ${nextType.objective}` : "准备迎战最终 Boss",
    );
    this.emitHud();
    this.lastTimestamp = 0;
    window.requestAnimationFrame((timestamp) => this.loop(timestamp));
  }

  getWaveStatusText() {
    const session = this.session;
    if (!session) {
      return "";
    }
    if (session.bossSpawned) {
      return this.getFinaleLabel();
    }
    if (session.wavePhase === "intermission") {
      return `休整 ${Math.max(0, Math.ceil(session.intermissionTimer))}s`;
    }
    const type = this.getCurrentWaveType();
    const timeText = formatDuration(Math.max(0, session.waveTimer));
    let progress = "";
    if (session.waveEliteGoal > 0) {
      progress = ` ${session.waveEliteKills}/${session.waveEliteGoal}`;
    } else if (session.waveNestGoal > 0) {
      progress = ` 巢 ${session.waveNestKills}/${session.waveNestGoal}`;
    } else if (session.waveDewGoal > 0) {
      progress = ` 露 ${session.waveDewCollected}/${session.waveDewGoal}`;
    } else if (session.waveHoldRequired > 0) {
      progress = ` 净化 ${Math.floor((session.waveHoldProgress / session.waveHoldRequired) * 100)}%`;
    } else if (session.waveRaiderGoal > 0) {
      progress = ` 刺虫 ${session.waveRaiderKills}/${session.waveRaiderGoal}`;
    } else if (session.waveAltarGoal > 0) {
      progress = ` 充能 ${session.waveAltarCharge}/${session.waveAltarGoal}`;
    } else if (session.waveKillGoal > 0) {
      const done = Math.min(session.waveKillGoal, session.kills - session.waveKillBaseline);
      progress = ` ${done}/${session.waveKillGoal}`;
    }
    return `第${session.waveIndex}/${this.getWaveCount()}波 ${type.name}${progress} ${timeText}`;
  }

  spawnEnemies(delta) {
    if (this.session.bossSpawned || this.session.wavePhase !== "combat") {
      return;
    }

    this.session.spawnTimer -= delta;
    if (this.session.spawnTimer > 0) {
      return;
    }

    const elapsed = this.session.elapsed;
    // Density now comes from the wave type and its modifier instead of raw elapsed time.
    const waveType = this.getCurrentWaveType();
    const waveModifier = this.getCurrentWaveModifier();
    const densityScale = (waveType.densityScale || 1) * (waveModifier.densityScale || 1);
    // The tutorial keeps density flat: the campaign's per-wave ramp doubles the spawn
    // batch from wave 2 on, which turns the 采集 wave into a chase the player cannot read
    // yet. A steady, legible stream is what teaches; escalation is the boss's job here.
    const rampBonus = this.session.mode === "tutorial"
      ? 0
      : this.session.waveIndex >= 4 ? 2 : this.session.waveIndex >= 2 ? 1 : 0;
    const spawnCount = Math.max(1, Math.round((1 + rampBonus) * densityScale));
    const profile = this.session.difficultyProfile;
    let aliveKinCount = this.enemies.filter((e) => e.regionExclusive).length;
    for (let index = 0; index < spawnCount; index += 1) {
      const eligible = this.getAvailableMonsters(elapsed, profile);
      if (eligible.length === 0) {
        continue;
      }
      let filteredEligible = eligible;
      if (aliveKinCount >= 1) {
        filteredEligible = eligible.filter((m) => !m.regionExclusive);
      }
      if (filteredEligible.length === 0) {
        filteredEligible = eligible;
      }
      const totalWeight = filteredEligible.reduce((sum, monster) => {
        const weight = monster.weight * (monster.minTime > elapsed ? profile.eliteWeightMultiplier : 1);
        return sum + weight;
      }, 0);
      let roll = Math.random() * totalWeight;
      let picked = filteredEligible[0];
      for (const monster of filteredEligible) {
        roll -= monster.weight * (monster.minTime > elapsed ? profile.eliteWeightMultiplier : 1);
        if (roll <= 0) {
          picked = monster;
          break;
        }
      }
      this.enemies.push(this.createEnemy(picked));
      if (picked.regionExclusive) {
        aliveKinCount += 1;
      }
      this.session.discoveries.monsters.add(picked.id);
    }

    const pace = clamp(0.85 - elapsed * 0.0009, 0.22, 0.85);
    this.session.spawnTimer = pace / this.session.spawnRateMultiplier;
  }

  createEnemy(definition) {
    const spawn = this.getSpawnPoint();
    const profile = this.session?.difficultyProfile || getDifficultyProfile(1);
    const baseHealthMultiplier = definition.boss ? profile.bossHealthMultiplier : profile.monsterHealthMultiplier;
    const healthGrowthScale = definition.boss ? 1 : definition.healthGrowthScale ?? 1;
    const healthMultiplier = 1 + (baseHealthMultiplier - 1) * healthGrowthScale;
    const speedMultiplier = definition.boss ? profile.bossSpeedMultiplier : profile.monsterSpeedMultiplier;
    const damageMultiplier = definition.boss ? profile.bossDamageMultiplier : profile.monsterDamageMultiplier;
    // Per-wave modifiers reshape the trash that spawns during that wave only. Bosses are
    // exempt so their tuning stays predictable.
    const waveModifier = definition.boss ? null : this.getCurrentWaveModifier();
    const waveHealthScale = waveModifier?.healthScale ?? 1;
    const waveSpeedScale = waveModifier?.speedScale ?? 1;
    const waveDamageScale = waveModifier?.damageScale ?? 1;
    const waveExpScale = waveModifier?.expScale ?? 1;

    return {
      id: crypto.randomUUID(),
      typeId: definition.id,
      x: spawn.x,
      y: spawn.y,
      health: Math.ceil(definition.health * healthMultiplier * waveHealthScale * (definition.boss ? 1 : 2)),
      maxHealth: Math.ceil(definition.health * healthMultiplier * waveHealthScale * (definition.boss ? 1 : 2)),
      speed: definition.speed * speedMultiplier * waveSpeedScale,
      damage: Math.ceil(definition.damage * damageMultiplier * waveDamageScale),
      contactDamage: Math.max(1, Math.ceil(definition.damage * damageMultiplier * waveDamageScale * MONSTER_CONTACT_DAMAGE_SCALE)),
      radius: definition.radius,
      exp: Math.ceil(definition.exp * profile.expMultiplier * waveExpScale),
      color: definition.color,
      accent: definition.accent,
      detailColor: definition.detailColor || "#fff7d8",
      boss: Boolean(definition.boss),
      elite: Boolean(definition.elite),
      // 净化 objective target: stationary, hatches brood until destroyed.
      nest: Boolean(definition.nest),
      nestBroodTimer: NEST_BROOD_INTERVAL,
      // 突袭 objective target: fast, fragile assassin.
      raider: Boolean(definition.raider),
      // 裂群: set on a split child so it can't split again.
      splitChild: false,
      bossTier: definition.bossTier || 0,
      shapeId: definition.shapeId || null,
      familyId: definition.familyId || null,
      effectId: definition.effectId || null,
      regionExclusive: Boolean(definition.regionExclusive),
      attackPattern: definition.attackPattern || "petalFan",
      contactCooldown: 0,
      burnTimer: 0,
      burnDamage: 0,
      slowTimer: 0,
      freezeTimer: 0,
      vulnerableTimer: 0,
      vulnerableMult: 0,
      // 破甲 from 晶华鹿角: stacking, unlike the non-stacking 易伤 above.
      armorShredStacks: 0,
      armorShredTimer: 0,
      // 时间折叠 from 凝时钟域: only elites/bosses accumulate these.
      timeFoldStacks: 0,
      timeFoldTimer: 0,
      // Shared "grip" slow: a fraction of movement removed on a short refreshing timer.
      // Written by 凝时钟域's dial and 蜜弹爆溅's mire, which both want a near-root rather
      // than the soft 0.68 factor that slowTimer gives.
      gripSlow: 0,
      gripTimer: 0,
      // 孢毒 from 菌杯雾雾: stacking DoT that can spread with 孢潮蔓延.
      sporeStacks: 0,
      sporeTimer: 0,
      sporeTickDamage: 0,
      sporeBloom: 0,
      sporeSpreadClock: 0,
      // 鹿角突刺: set while a charge has this enemy speared on its antlers.
      carriedBy: null,
      // 蓝焰燎原: an ignited enemy carries fire and drops patches as it walks.
      flameTorch: 0,
      flameTorchDamage: 0,
      flameTorchRadius: 0,
      flameTorchInferno: 0,
      flameTorchDropClock: 0,
      // Displacement weight class. Heavy enemies resist shoves so they can't be pushed
      // across the arena; `immovable` opts out of displacement completely.
      immovable: Boolean(definition.immovable),
      knockbackResist: definition.boss
        ? KNOCKBACK_RESIST_BOSS
        : definition.elite
          ? KNOCKBACK_RESIST_ELITE
          : 0,
      hitCooldowns: {},
      attackClock: definition.boss ? Math.max(0.55, 2.1 - (definition.bossTier || 1) * 0.08) : 0,
      attackPhase: 0,
      specialPhase: Math.random() * Math.PI * 2,
      // 灵魂剥离: only elites/bosses record a movement trail their soul can replay.
      soulTrail: definition.boss || definition.elite ? [] : null,
      soulId: null,
      isSoul: false,
      soulOwnerId: null,
      // Boss fight structure: phases, a shield -> break -> vulnerable burst cycle,
      // telegraphed specials (slam / charge) and guard summons.
      bossPhase: 1,
      bossShieldHp: 0,
      bossShieldMax: 0,
      bossShieldClock: definition.boss ? BOSS_SHIELD_FIRST_DELAY : 0,
      bossShieldTimer: 0,
      bossVulnerableFor: 0,
      bossSpecialClock: definition.boss ? BOSS_SPECIAL_FIRST_DELAY : 0,
      bossSpecialIndex: 0,
      bossSummonClock: 0,
      bossWindupFor: 0,
      chargeTime: 0,
      chargeVx: 0,
      chargeVy: 0,
    };
  }

  hasLivingElite() {
    return this.enemies.some((enemy) => enemy.elite && !enemy.isSoul && enemy.health > 0);
  }

  // 灵魂剥离: pull a soul copy out of an elite/boss. The soul mirrors the body's attributes,
  // replays its movement on a delay, shares its health pool, and never attacks.
  stripSoul(owner) {
    if (!this.hasSpecialBoon("soulStrip")) return null;
    if (!owner || owner.isSoul || owner.health <= 0) return null;
    if (!owner.boss && !owner.elite) return null;
    if (owner.soulId && this.findEnemyById(owner.soulId)) return null;

    if (!owner.soulTrail) {
      owner.soulTrail = [];
    }

    const soul = {
      ...owner,
      id: crypto.randomUUID(),
      isSoul: true,
      soulOwnerId: owner.id,
      soulId: null,
      soulTrail: null,
      // The soul is inert: it deals no damage, never attacks, and grants no rewards.
      exp: 0,
      damage: 0,
      contactDamage: 0,
      contactCooldown: 0,
      attackClock: Number.POSITIVE_INFINITY,
      attackPhase: 0,
      hitCooldowns: {},
      hitFlash: 0,
      burnTimer: 0,
      burnDamage: 0,
      slowTimer: 0,
      freezeTimer: 0,
      vulnerableTimer: 0,
      vulnerableMult: 0,
      armorShredStacks: 0,
      armorShredTimer: 0,
      timeFoldStacks: 0,
      timeFoldTimer: 0,
      gripSlow: 0,
      gripTimer: 0,
      sporeStacks: 0,
      sporeTimer: 0,
      sporeTickDamage: 0,
      sporeBloom: 0,
      sporeSpreadClock: 0,
      // A soul can't be speared, shoved or set alight; it only replays the body's path.
      carriedBy: null,
      immovable: true,
      knockbackResist: 1,
      flameTorch: 0,
      flameTorchDamage: 0,
      flameTorchRadius: 0,
      flameTorchInferno: 0,
      flameTorchDropClock: 0,
      markedForExplosion: 0,
      specialPhase: Math.random() * Math.PI * 2,
      // A soul is a passive echo: it carries none of the boss's shield/charge machinery.
      bossShieldHp: 0,
      bossShieldMax: 0,
      bossShieldClock: 0,
      bossShieldTimer: 0,
      bossVulnerableFor: 0,
      bossSpecialClock: 0,
      bossSummonClock: 0,
      bossWindupFor: 0,
      chargeTime: 0,
      chargeVx: 0,
      chargeVy: 0,
    };

    owner.soulId = soul.id;
    this.enemies.push(soul);
    this.spawnSkillEffect({
      kind: "soulStrip",
      x: owner.x,
      y: owner.y,
      radius: owner.radius * 1.8,
      duration: 0.55,
      color: "#b9a6ff",
      accent: "#f1ebff",
    });
    this.callbacks.onToast?.("灵魂剥离");
    return soul;
  }

  // The position the body occupied `delay` seconds ago, driving the soul's delayed replay.
  getDelayedTrailPosition(owner, delay) {
    const trail = owner?.soulTrail;
    if (!trail || trail.length === 0) return null;
    const cutoff = (this.session?.elapsed ?? 0) - delay;
    // Trail is ordered oldest -> newest; take the newest sample at or behind the cutoff.
    let chosen = trail[0];
    for (let index = 0; index < trail.length; index += 1) {
      if (trail[index].t <= cutoff) {
        chosen = trail[index];
      } else {
        break;
      }
    }
    return chosen;
  }

  spawnElite() {
    const elite = this.createEnemy(ELITE_MONSTER_DEFINITION);
    this.enemies.push(elite);
    this.session.discoveries.monsters.add(ELITE_MONSTER_DEFINITION.id);
    this.callbacks.onToast?.(`${ELITE_MONSTER_DEFINITION.name} 出现`);
    this.stripSoul(elite);
  }

  // ── Wave objective entities ─────────────────────────────────────────────────
  // Objective targets are planted inland rather than at the usual off-screen spawn ring:
  // the player has to go to them, which is the point of these wave types. minDistance
  // keeps a target from landing on top of the player (a dew orb would auto-collect, a
  // nest would free-hit); maxDistance keeps the opening target within reach.
  getInlandPoint(margin = 220, { minDistance = 0, maxDistance = Infinity } = {}) {
    const safeMargin = Math.min(margin, Math.min(ARENA.width, ARENA.height) / 2 - 40);
    const spanX = Math.max(1, ARENA.width - safeMargin * 2);
    const spanY = Math.max(1, ARENA.height - safeMargin * 2);
    let fallback = null;
    for (let attempt = 0; attempt < 24; attempt += 1) {
      const point = {
        x: safeMargin + Math.random() * spanX,
        y: safeMargin + Math.random() * spanY,
      };
      fallback = fallback || point;
      const distance = Math.hypot(point.x - this.player.x, point.y - this.player.y);
      if (distance >= minDistance && distance <= maxDistance) {
        return point;
      }
    }
    return fallback;
  }

  // 净化: a nest is a stationary enemy, so it inherits the whole damage/health/render
  // pipeline for free. Its only extra behaviour is hatching brood on a timer.
  spawnNest() {
    const nest = this.createEnemy(NEST_MONSTER_DEFINITION);
    const point = this.getInlandPoint(260, { minDistance: 420 });
    nest.x = point.x;
    nest.y = point.y;
    // Stagger the first hatch so three nests don't pulse in unison.
    nest.nestBroodTimer = NEST_BROOD_INTERVAL * (0.5 + Math.random() * 0.6);
    this.enemies.push(nest);
    this.session.discoveries.monsters.add(NEST_MONSTER_DEFINITION.id);
  }

  spawnNestBrood(nest) {
    const profile = this.session?.difficultyProfile;
    if (!profile) {
      return;
    }
    const eligible = this.getAvailableMonsters(this.session.elapsed, profile).filter((m) => !m.regionExclusive);
    const definition = eligible[Math.floor(Math.random() * eligible.length)];
    if (!definition) {
      return;
    }
    const enemy = this.createEnemy(definition);
    const angle = Math.random() * Math.PI * 2;
    const distance = nest.radius + 26;
    enemy.x = clamp(nest.x + Math.cos(angle) * distance, enemy.radius, ARENA.width - enemy.radius);
    enemy.y = clamp(nest.y + Math.sin(angle) * distance, enemy.radius, ARENA.height - enemy.radius);
    this.enemies.push(enemy);
    this.session.discoveries.monsters.add(definition.id);
    this.spawnSkillEffect({
      kind: "vineBloom",
      x: enemy.x,
      y: enemy.y,
      radius: 28,
      duration: 0.3,
      color: "#c79ae0",
      accent: "#f6e4ff",
    });
  }

  // 采集: walk-over pickups scattered across the arena.
  spawnDewOrb() {
    const point = this.getInlandPoint(200, { minDistance: 360 });
    this.waveMarkers.push({
      id: crypto.randomUUID(),
      kind: "dewOrb",
      x: point.x,
      y: point.y,
      radius: DEW_ORB_RADIUS,
      exp: DEW_ORB_EXP,
      spin: Math.random() * Math.PI * 2,
    });
  }

  // 突袭: a raider sprints in from off-screen like normal trash, but it is fast, fragile
  // and hits hard, so it has to be answered immediately rather than ground down.
  spawnRaider() {
    const raider = this.createEnemy(RAIDER_MONSTER_DEFINITION);
    this.enemies.push(raider);
    this.session.discoveries.monsters.add(RAIDER_MONSTER_DEFINITION.id);
  }

  // One batch of the raid pack, capped by whatever is left of the goal.
  spawnRaiderBatch() {
    const session = this.session;
    if (!session) {
      return 0;
    }
    const remaining = session.waveRaiderGoal - session.waveRaiderSpawned;
    const batch = Math.min(RAID_BATCH_SIZE, Math.max(0, remaining));
    for (let index = 0; index < batch; index += 1) {
      this.spawnRaider();
    }
    session.waveRaiderSpawned += batch;
    session.waveRaiderTimer = RAID_BATCH_INTERVAL;
    if (batch > 0) {
      this.callbacks.onToast?.(`疾影刺虫来袭 ${session.waveRaiderSpawned}/${session.waveRaiderGoal}`);
    }
    return batch;
  }

  // 祭坛: plant (or move) the offering ring. Only kills made inside it charge it.
  relocateAltar(announce = true) {
    const session = this.session;
    if (!session) {
      return;
    }
    session.waveAltarTimer = ALTAR_MOVE_SECONDS;
    // Relocation should move the fight, not punish it: the new spot is deliberately kept
    // within reach. The old `minDistance: 320` yanked the altar away from wherever the
    // player was standing, so kills kept landing outside the ring right after a move.
    const point = this.getInlandPoint(
      ALTAR_RADIUS + 110,
      announce ? { minDistance: 260, maxDistance: 680 } : { maxDistance: 560 },
    );
    const existing = this.waveMarkers.find((marker) => marker.kind === "altar");
    if (existing) {
      existing.x = point.x;
      existing.y = point.y;
      if (announce) {
        this.callbacks.onToast?.("祭坛转移");
      }
      return;
    }
    this.waveMarkers.push({
      id: crypto.randomUUID(),
      kind: "altar",
      x: point.x,
      y: point.y,
      radius: ALTAR_RADIUS,
      pulse: 0,
      active: false,
    });
  }

  // 禁域: slow walls that sweep the arena end to end and bounce back. Telegraphed and
  // slow on purpose — the wave is a positioning tax, not a reaction test.
  spawnSweepBands(count) {
    for (let index = 0; index < count; index += 1) {
      // Alternate between horizontal and vertical sweeps so the safe pockets move.
      const vertical = index % 2 === 1;
      const travelSpan = vertical ? ARENA.height : ARENA.width;
      // The axis the band is stretched along — the gap slides down this one.
      const crossSpan = vertical ? ARENA.width : ARENA.height;
      this.waveMarkers.push({
        id: crypto.randomUUID(),
        kind: "sweepBand",
        // Position along the sweep axis, spread so they don't arrive together.
        offset: (travelSpan / count) * index,
        span: travelSpan,
        crossSpan,
        vertical,
        halfWidth: SWEEP_BAND_HALF_WIDTH,
        speed: SWEEP_BAND_SPEED * (index % 2 === 0 ? 1 : -1),
        // The opening, and where along the band it currently sits.
        gapCenter: randomBetween(crossSpan * 0.25, crossSpan * 0.75),
        gapHalfWidth: SWEEP_GAP_HALF_WIDTH,
        gapSpeed: SWEEP_GAP_DRIFT_SPEED * (Math.random() < 0.5 ? 1 : -1),
        hitCooldown: 0,
        // Kept so generic marker code has something sane to read.
        x: vertical ? ARENA.width / 2 : (travelSpan / count) * index,
        y: vertical ? (travelSpan / count) * index : ARENA.height / 2,
        radius: SWEEP_BAND_HALF_WIDTH,
      });
    }
  }

  updateSweepBands(delta) {
    const damage = Math.max(
      1,
      Math.min(
        this.player.maxHealth * SWEEP_BAND_DAMAGE_RATIO,
        (this.session?.difficultyProfile?.monsterDamageMultiplier || 1) * 18,
      ),
    );
    for (const band of this.waveMarkers) {
      if (band.kind !== "sweepBand") {
        continue;
      }
      band.offset += band.speed * delta;
      // Bounce at the arena edge rather than wrapping, so a band is never a surprise.
      if (band.offset < 0) {
        band.offset = 0;
        band.speed = Math.abs(band.speed);
      } else if (band.offset > band.span) {
        band.offset = band.span;
        band.speed = -Math.abs(band.speed);
      }
      // The gap slides along the band and bounces too, so camping one lane fails.
      band.gapCenter += band.gapSpeed * delta;
      const gapMin = band.gapHalfWidth;
      const gapMax = band.crossSpan - band.gapHalfWidth;
      if (band.gapCenter < gapMin) {
        band.gapCenter = gapMin;
        band.gapSpeed = Math.abs(band.gapSpeed);
      } else if (band.gapCenter > gapMax) {
        band.gapCenter = gapMax;
        band.gapSpeed = -Math.abs(band.gapSpeed);
      }

      if (band.vertical) {
        band.y = band.offset;
        band.x = ARENA.width / 2;
      } else {
        band.x = band.offset;
        band.y = ARENA.height / 2;
      }

      band.hitCooldown = Math.max(0, band.hitCooldown - delta);
      if (band.hitCooldown > 0) {
        continue;
      }
      const travelAxis = band.vertical ? this.player.y : this.player.x;
      const crossAxis = band.vertical ? this.player.x : this.player.y;
      const inBand = Math.abs(travelAxis - band.offset) <= band.halfWidth + this.player.radius;
      // Standing in the opening is safe, which is the whole counterplay.
      const inGap = Math.abs(crossAxis - band.gapCenter) <= band.gapHalfWidth - this.player.radius;
      if (inBand && !inGap) {
        band.hitCooldown = SWEEP_BAND_HIT_COOLDOWN;
        this.damagePlayer(damage);
        this.addScreenShake(6);
      }
    }
  }

  // 裂群: one generation of children only. Letting children split again turns a single
  // wave into an unbounded population explosion.
  splitEnemyOnDeath(enemy) {
    const definition = getMonsterDefinition(enemy.typeId);
    for (let index = 0; index < SPLIT_CHILD_COUNT; index += 1) {
      const angle = (Math.PI * 2 * index) / SPLIT_CHILD_COUNT + Math.random();
      const child = this.createEnemy(definition || RAIDER_MONSTER_DEFINITION);
      child.splitChild = true;
      child.maxHealth = Math.max(1, Math.ceil(child.maxHealth * SPLIT_CHILD_HEALTH_RATIO));
      child.health = child.maxHealth;
      child.speed *= SPLIT_CHILD_SPEED_RATIO;
      child.radius = Math.max(6, child.radius * SPLIT_CHILD_RADIUS_RATIO);
      child.exp = Math.max(1, Math.floor(child.exp * 0.45));
      child.x = clamp(enemy.x + Math.cos(angle) * (enemy.radius + 10), child.radius, ARENA.width - child.radius);
      child.y = clamp(enemy.y + Math.sin(angle) * (enemy.radius + 10), child.radius, ARENA.height - child.radius);
      this.enemies.push(child);
    }
    this.spawnSkillEffect({
      kind: "splitBurst",
      x: enemy.x,
      y: enemy.y,
      radius: enemy.radius * 2,
      duration: 0.26,
      color: enemy.color || "#ffffff",
      accent: "#ffe9f4",
    });
  }

  // 坚守: plant (or move) the sanctuary circle. Relocating resets the move timer but
  // never the accumulated progress.
  relocateHoldZone(announce = true) {
    const session = this.session;
    if (!session) {
      return;
    }
    session.waveZoneTimer = HOLD_ZONE_MOVE_SECONDS;
    // Freeze the decay while the player travels to the new circle.
    session.waveHoldGrace = HOLD_ZONE_TRAVEL_GRACE;
    // The opening circle lands close by so the wave doesn't start with a long walk;
    // later relocations are free to go anywhere.
    // A relocation is bounded at both ends: far enough to be a real reposition, close
    // enough that the walk fits inside the grace window. Unbounded before, the circle
    // could land most of the arena away and the trip alone drained the bar.
    const point = this.getInlandPoint(
      HOLD_ZONE_RADIUS + 120,
      announce ? { minDistance: 300, maxDistance: 700 } : { maxDistance: 620 },
    );
    const existing = this.waveMarkers.find((marker) => marker.kind === "holdZone");
    if (existing) {
      existing.x = point.x;
      existing.y = point.y;
      existing.occupied = false;
      if (announce) {
        this.callbacks.onToast?.("净土圈已转移");
      }
      return;
    }
    this.waveMarkers.push({
      id: crypto.randomUUID(),
      kind: "holdZone",
      x: point.x,
      y: point.y,
      radius: HOLD_ZONE_RADIUS,
      occupied: false,
    });
  }

  // Objective tick. Only runs during combat, so an intermission never advances a goal.
  updateWaveObjectives(delta) {
    const session = this.session;
    if (!session || session.bossSpawned || session.wavePhase !== "combat") {
      return;
    }

    if (session.waveNestGoal > 0) {
      for (const enemy of this.enemies) {
        if (!enemy.nest) {
          continue;
        }
        enemy.nestBroodTimer -= delta;
        if (enemy.nestBroodTimer <= 0) {
          enemy.nestBroodTimer = NEST_BROOD_INTERVAL;
          this.spawnNestBrood(enemy);
        }
      }
    }

    if (session.waveHoldRequired > 0) {
      const zone = this.waveMarkers.find((marker) => marker.kind === "holdZone");
      if (zone) {
        session.waveHoldGrace = Math.max(0, (session.waveHoldGrace || 0) - delta);
        const inside = Math.hypot(this.player.x - zone.x, this.player.y - zone.y) <= zone.radius;
        zone.occupied = inside;
        zone.grace = session.waveHoldGrace;
        if (inside) {
          session.waveHoldProgress = Math.min(session.waveHoldRequired, session.waveHoldProgress + delta);
          // Arriving ends the grace window early; from here on leaving is a choice.
          session.waveHoldGrace = 0;
        } else if (session.waveHoldGrace <= 0) {
          // Stepping out costs progress, but slower than it fills: a forced reposition
          // is a setback, not a reset.
          session.waveHoldProgress = Math.max(0, session.waveHoldProgress - delta * HOLD_ZONE_DECAY);
        }
        session.waveZoneTimer -= delta;
        if (session.waveZoneTimer <= 0 && session.waveHoldProgress < session.waveHoldRequired) {
          this.relocateHoldZone();
        }
      }
    }

    // 突袭: keep feeding batches until the whole pack has been committed. The top-up on a
    // nearly-clear field means a fast player isn't left waiting on the timer.
    if (session.waveRaiderGoal > 0 && session.waveRaiderSpawned < session.waveRaiderGoal) {
      session.waveRaiderTimer -= delta;
      const aliveRaiders = this.enemies.reduce((count, enemy) => (enemy.raider ? count + 1 : count), 0);
      if (session.waveRaiderTimer <= 0 || aliveRaiders <= RAID_TOPUP_THRESHOLD) {
        this.spawnRaiderBatch();
      }
    }

    // 祭坛: the ring drifts on a timer so the fight has to keep relocating with it.
    if (session.waveAltarGoal > 0) {
      session.waveAltarTimer -= delta;
      if (session.waveAltarTimer <= 0 && session.waveAltarCharge < session.waveAltarGoal) {
        this.relocateAltar();
      }
      const altar = this.waveMarkers.find((marker) => marker.kind === "altar");
      if (altar) {
        altar.pulse += delta * 2.2;
        const holding = circleDistance(altar, this.player) <= altar.radius + this.player.radius;
        // Drives the renderer's lit/idle state so "why isn't the bar moving" is answerable
        // at a glance instead of being invisible.
        altar.active = holding;
        session.waveAltarHold = holding
          ? ALTAR_HOLD_GRACE
          : Math.max(0, (session.waveAltarHold || 0) - delta);
      }
    }

    // 禁域: sweeping walls run every frame; they are the whole wave.
    this.updateSweepBands(delta);

    if (session.waveDewGoal > 0) {
      const kept = [];
      for (const marker of this.waveMarkers) {
        if (marker.kind !== "dewOrb") {
          kept.push(marker);
          continue;
        }
        marker.spin += delta * 2.2;
        const reach = marker.radius + this.player.radius;
        if (Math.hypot(this.player.x - marker.x, this.player.y - marker.y) <= reach) {
          session.waveDewCollected += 1;
          this.awardDewCoins(1);
          this.spawnSkillEffect({
            kind: "meteorBurst",
            x: marker.x,
            y: marker.y,
            radius: 46,
            duration: 0.28,
            color: "#8fe6ff",
            accent: "#f2fdff",
          });
          this.audio?.playLevelUp?.();
          // Dew also feeds the level curve, which is why 采集 waves are worth running down.
          this.gainExp(marker.exp);
          continue;
        }
        kept.push(marker);
      }
      this.waveMarkers = kept;
    }
  }

  findSaferTeleportPoint() {
    if (this.hasSpecialBoon("safeTeleport") && this.specialState.frostBudZone?.duration > 0) {
      return {
        x: this.specialState.frostBudZone.x,
        y: this.specialState.frostBudZone.y,
      };
    }

    const samples = [];
    const camera = this.getCamera();
    for (let index = 0; index < 18; index += 1) {
      samples.push({
        x: clamp(camera.x + randomBetween(48, camera.width - 48), 24, ARENA.width - 24),
        y: clamp(camera.y + randomBetween(48, camera.height - 48), 24, ARENA.height - 24),
      });
    }

    if (samples.length === 0) {
      return { x: this.player.x, y: this.player.y };
    }

    let safest = samples[0];
    let bestScore = Number.NEGATIVE_INFINITY;

    for (const sample of samples) {
      const nearestEnemyDistance = this.enemies.reduce((closest, enemy) => Math.min(closest, circleDistance(sample, enemy) - enemy.radius), Number.POSITIVE_INFINITY);
      const nearestProjectileDistance = this.enemyProjectiles.reduce((closest, projectile) => Math.min(closest, circleDistance(sample, projectile) - projectile.radius), Number.POSITIVE_INFINITY);
      const centerBias = Math.min(sample.x - camera.x, camera.x + camera.width - sample.x, sample.y - camera.y, camera.y + camera.height - sample.y);
      const score = nearestEnemyDistance * 1.2 + nearestProjectileDistance * 0.9 + centerBias * 0.1;

      if (score > bestScore) {
        bestScore = score;
        safest = sample;
      }
    }

    return safest;
  }

  updateSpecialBoonTimers(delta) {
    if (this.specialState.killingIntentFor > 0) {
      this.specialState.killingIntentFor = Math.max(0, this.specialState.killingIntentFor - delta);
      if (this.specialState.killingIntentFor <= 0) {
        this.specialState.killingIntentCooldown = 15;
      }
    } else {
      this.specialState.killingIntentCooldown = Math.max(0, this.specialState.killingIntentCooldown - delta);
    }

    this.specialState.frostBudCooldown = Math.max(0, this.specialState.frostBudCooldown - delta);
    this.specialState.iceThornCooldown = Math.max(0, this.specialState.iceThornCooldown - delta);

    const zone = this.specialState.frostBudZone;
    if (zone) {
      zone.duration -= delta;
      this.enforceFrostBudZone(zone);
      if (zone.duration <= 0) {
        this.specialState.frostBudZone = null;
        this.specialState.frostBudCooldown = 60;
        this.teleportToSafePoint();
        this.callbacks.onToast?.("冰霜花苞消散");
      }
    }
  }

  isPointInsideFrostBudZone(x, y, padding = 0) {
    const zone = this.specialState.frostBudZone;
    return Boolean(zone && zone.duration > 0 && Math.hypot(x - zone.x, y - zone.y) <= zone.radius + padding);
  }

  enforceFrostBudZone(zone) {
    for (const enemy of this.enemies) {
      this.pushEnemyOutOfFrostBud(enemy, zone);
    }

    for (const projectile of this.enemyProjectiles) {
      this.pushEnemyProjectileOutOfFrostBud(projectile, zone);
    }
  }

  pushEnemyOutOfFrostBud(enemy, zone) {
    const dx = enemy.x - zone.x;
    const dy = enemy.y - zone.y;
    const distance = Math.hypot(dx, dy) || 1;
    const minDistance = zone.radius + enemy.radius + 4;
    if (distance < minDistance) {
      enemy.x = clamp(zone.x + (dx / distance) * minDistance, 24, ARENA.width - 24);
      enemy.y = clamp(zone.y + (dy / distance) * minDistance, 24, ARENA.height - 24);
      enemy.slowTimer = Math.max(enemy.slowTimer, 0.3);
    }
  }

  pushEnemyProjectileOutOfFrostBud(projectile, zone) {
    const dx = projectile.x - zone.x;
    const dy = projectile.y - zone.y;
    const distance = Math.hypot(dx, dy) || 1;
    const minDistance = zone.radius + projectile.radius + 3;
    if (distance < minDistance) {
      projectile.x = zone.x + (dx / distance) * minDistance;
      projectile.y = zone.y + (dy / distance) * minDistance;
      const outwardX = dx / distance;
      const outwardY = dy / distance;
      const dot = projectile.vx * outwardX + projectile.vy * outwardY;
      if (dot < 0) {
        projectile.vx -= 2 * dot * outwardX;
        projectile.vy -= 2 * dot * outwardY;
      }
    }
  }

  spawnFrostBudZone() {
    const camera = this.getCamera();
    const margin = 118;
    const minX = Math.max(margin, camera.x + margin);
    const maxX = Math.min(ARENA.width - margin, camera.x + Math.max(margin, camera.width - margin));
    const minY = Math.max(margin, camera.y + margin);
    const maxY = Math.min(ARENA.height - margin, camera.y + Math.max(margin, camera.height - margin));
    const samples = [];
    for (let index = 0; index < 20; index += 1) {
      const angle = randomBetween(0, Math.PI * 2);
      const distance = randomBetween(80, 220);
      samples.push({
        x: clamp(this.player.x + Math.cos(angle) * distance, minX, maxX),
        y: clamp(this.player.y + Math.sin(angle) * distance, minY, maxY),
      });
    }
    let point = samples[0] || { x: this.player.x, y: this.player.y };
    let bestScore = Number.NEGATIVE_INFINITY;
    for (const sample of samples) {
      const enemyDistance = this.enemies.reduce((closest, enemy) => Math.min(closest, circleDistance(sample, enemy) - enemy.radius), Number.POSITIVE_INFINITY);
      const projectileDistance = this.enemyProjectiles.reduce((closest, projectile) => Math.min(closest, circleDistance(sample, projectile) - projectile.radius), Number.POSITIVE_INFINITY);
      const playerDistance = Math.abs(circleDistance(sample, this.player) - 140);
      const score = enemyDistance * 1.15 + projectileDistance * 0.85 - playerDistance * 0.18;
      if (score > bestScore) {
        bestScore = score;
        point = sample;
      }
    }
    this.specialState.frostBudZone = {
      x: clamp(point.x, margin, ARENA.width - margin),
      y: clamp(point.y, margin, ARENA.height - margin),
      radius: 100,
      duration: 10,
      maxDuration: 10,
    };
    this.spawnSkillEffect({
      kind: "frostBudZone",
      x: this.specialState.frostBudZone.x,
      y: this.specialState.frostBudZone.y,
      radius: 100,
      duration: 10,
      color: "rgba(150, 226, 255, 0.28)",
      accent: "rgba(238, 252, 255, 0.9)",
    });
    this.callbacks.onToast?.("冰霜花苞");
  }

  teleportToSafePoint() {
    const point = this.findSaferTeleportPoint();
    this.player.x = point.x;
    this.player.y = point.y;
    this.player.invulnerableFor = Math.max(this.player.invulnerableFor, 0.45);
    if (this.hasSpecialBoon("mirrorImage")) {
      this.spawnMirrorImage(point.x, point.y);
    }
  }

  spawnMirrorImage(x, y) {
    const snapshot = this.captureSkillSnapshot();
    const skillStates = Object.fromEntries(
      Object.entries(this.skillStates).map(([skillId, state]) => [
        skillId,
        {
          level: state.level,
          cooldown: state.cooldown,
          exclusives: { ...(state.exclusives || {}) },
          glowColor: state.glowColor || null,
        },
      ]),
    );

    this.mirrorClones.push({
      id: crypto.randomUUID(),
      x,
      y,
      radius: this.player.radius * 1.4,
      duration: 10,
      maxDuration: 10,
      snapshot,
      skillStates,
      orbitAngle: this.orbitAngle,
      orbitHitCooldowns: {},
    });

    this.spawnSkillEffect({
      kind: "mirrorClone",
      x,
      y,
      radius: this.player.radius * 1.4,
      duration: 10,
      color: "rgba(188, 231, 255, 0.4)",
      accent: "rgba(255, 255, 255, 0.8)",
    });
  }

  captureSkillSnapshot() {
    return {
      attackMultiplier: this.player.attackMultiplier,
      cooldownScale: this.player.cooldownScale,
      critChance: this.player.critChance,
      critDamage: this.player.critDamage,
      rangeMultiplier: this.player.rangeMultiplier,
      projectileSpeedMultiplier: this.player.projectileSpeedMultiplier,
      projectileSizeMultiplier: this.player.projectileSizeMultiplier,
      projectileCountBonus: this.player.projectileCountBonus,
      summonCountBonus: this.player.summonCountBonus,
      frostBudDamageMultiplier: this.isPointInsideFrostBudZone(this.player.x, this.player.y) ? 2 : 1,
    };
  }

  applyChargedStrikeSnapshot(snapshot, origin) {
    const chance = clamp(this.specialState.chargedStrikeChance || 0.01, 0.01, 1);
    if (Math.random() < chance) {
      this.specialState.chargedStrikeChance = 0.01;
      this.spawnSkillEffect({
        kind: "chargedStrike",
        x: origin.x,
        y: origin.y,
        radius: 72,
        duration: 0.42,
        color: "rgba(255, 232, 144, 0.34)",
        accent: "rgba(255, 255, 235, 0.9)",
      });
      this.callbacks.onToast?.("蓄力一击");
      return {
        ...snapshot,
        attackMultiplier: snapshot.attackMultiplier * 2,
        rangeMultiplier: snapshot.rangeMultiplier * 2,
        projectileSizeMultiplier: snapshot.projectileSizeMultiplier * 2,
        chargedStrikeActive: true,
      };
    }

    this.specialState.chargedStrikeChance = Math.min(1, chance + 0.01);
    return snapshot;
  }

  createSkillRecord(skillId, state, snapshot) {
    return {
      skillId,
      level: state.level,
      exclusives: { ...(state.exclusives || {}) },
      glowColor: state.glowColor || null,
      snapshot: { ...snapshot },
    };
  }

  getTriggeredCollectionCounts() {
    return {
      projectiles: this.projectiles.length,
      pulses: this.pulses.length,
      fields: this.fields.length,
      strikes: this.strikes.length,
      mines: this.mines.length,
      meteors: this.meteors.length,
      beacons: this.beacons.length,
    };
  }

  withSkillTriggerContext(context, callback) {
    const previousTrigger = this.activeSkillTrigger;
    const originalPlayer = {
      x: this.player.x,
      y: this.player.y,
      cooldownScale: this.player.cooldownScale,
      rangeMultiplier: this.player.rangeMultiplier,
      projectileSpeedMultiplier: this.player.projectileSpeedMultiplier,
      projectileSizeMultiplier: this.player.projectileSizeMultiplier,
      projectileCountBonus: this.player.projectileCountBonus,
      summonCountBonus: this.player.summonCountBonus,
      attackMultiplier: this.player.attackMultiplier,
      critChance: this.player.critChance,
      critDamage: this.player.critDamage,
    };

    this.activeSkillTrigger = context;
    this.player.x = context.origin.x;
    this.player.y = context.origin.y;
    this.player.rangeMultiplier = context.snapshot.rangeMultiplier;
    this.player.cooldownScale = context.snapshot.cooldownScale || 1;
    this.player.projectileSpeedMultiplier = context.snapshot.projectileSpeedMultiplier;
    this.player.projectileSizeMultiplier = context.snapshot.projectileSizeMultiplier;
    this.player.projectileCountBonus = context.snapshot.projectileCountBonus;
    this.player.summonCountBonus = context.snapshot.summonCountBonus;
    this.player.attackMultiplier = context.snapshot.attackMultiplier;
    this.player.critChance = context.snapshot.critChance;
    this.player.critDamage = context.snapshot.critDamage;

    try {
      callback();
    } finally {
      Object.assign(this.player, originalPlayer);
      this.activeSkillTrigger = previousTrigger;
    }
  }

  stampTriggeredObjects(record, countsBefore, context) {
    const stampEntry = (entry, skillId = record.skillId) => {
      entry.sourceSkillId = entry.sourceSkillId || skillId;
      if (record.snapshot?.chargedStrikeActive && typeof entry.pierce === "number") {
        entry.pierce = Math.max(entry.pierce, Math.ceil((entry.pierce + 1) * 2) - 1);
      }
      entry.castOriginX = context.origin.x;
      entry.castOriginY = context.origin.y;
      entry.skillRecord = {
        skillId: record.skillId,
        level: record.level,
        exclusives: { ...record.exclusives },
        glowColor: record.glowColor,
        snapshot: { ...record.snapshot },
        replayOverride: record.replayOverride ? { ...record.replayOverride } : null,
      };
      entry.echoDepth = context.echoDepth || 0;
      entry.echoDamageScale = context.echoDamageScale || 1;
    };

    for (const projectile of this.projectiles.slice(countsBefore.projectiles)) {
      stampEntry(projectile, projectile.sourceSkillId || projectile.skillId || record.skillId);
    }
    for (const pulse of this.pulses.slice(countsBefore.pulses)) {
      stampEntry(pulse);
    }
    for (const field of this.fields.slice(countsBefore.fields)) {
      stampEntry(field, field.sourceSkillId || record.skillId);
      field.skillRecord.replayOverride = this.createSingleFieldReplayOverride(field);
    }
    for (const strike of this.strikes.slice(countsBefore.strikes)) {
      stampEntry(strike);
    }
    for (const mine of this.mines.slice(countsBefore.mines)) {
      if (!mine.kind) {
        mine.kind = "mushroomMine";
      }
      stampEntry(mine, mine.sourceSkillId || record.skillId);
    }
    for (const meteor of this.meteors.slice(countsBefore.meteors)) {
      stampEntry(meteor);
    }
    for (const beacon of this.beacons.slice(countsBefore.beacons)) {
      beacon.kind = beacon.kind || "lotusBeacon";
      stampEntry(beacon);
    }
  }

  createSingleFieldReplayOverride(field) {
    return {
      kind: "singleField",
      sourceSkillId: field.sourceSkillId,
      radius: field.radius,
      duration: field.duration,
      tickInterval: field.tickInterval,
      damage: field.damage,
      slowLevel: field.slowLevel || 0,
      healLevel: field.healLevel || 0,
      burnLevel: field.burnLevel || 0,
      color: field.color,
      edgeColor: field.edgeColor,
    };
  }

  replaySingleFieldRecord(record, origin, options = {}) {
    const override = record.replayOverride;
    if (!override || override.kind !== "singleField") {
      return false;
    }

    const echoDamageScale = options.echoDamageScale || 1;
    const fieldRecord = {
      ...record,
      snapshot: options.snapshot || { ...record.snapshot },
      replayOverride: { ...override },
    };

    this.spawnField({
      sourceSkillId: override.sourceSkillId || record.skillId,
      x: origin.x,
      y: origin.y,
      radius: override.radius,
      duration: override.duration,
      tickInterval: override.tickInterval,
      damage: override.damage * echoDamageScale,
      slowLevel: override.slowLevel,
      healLevel: override.healLevel,
      burnLevel: override.burnLevel,
      color: override.color,
      edgeColor: override.edgeColor,
      skillRecord: fieldRecord,
      castOriginX: origin.x,
      castOriginY: origin.y,
      echoDepth: options.echoDepth || 0,
      echoDamageScale,
    });
    return true;
  }

  castSkillById(skillId, state, stats) {
    const definition = getSkillDefinition(skillId);
    if (definition?.advancedBehavior) this.castAdvancedSkill(skillId, state, stats, definition);
    if (skillId === "flyingSword" || skillId === "elfArrow") this.castFlyingSword(skillId, state, stats);
    if (skillId === "solarPulse") this.castSolarPulse(state, stats);
    if (skillId === "bubbleBurst") this.castBubbleBurst(state, stats);
    if (skillId === "thornVolley") this.castThornVolley(state, stats);
    if (skillId === "cometPlow") this.castCometPlow(state, stats);
    if (skillId === "dewGarden") this.castDewGarden(state, stats);
    if (skillId === "mushroomMine") this.castMushroomMine(state, stats);
    if (skillId === "vineSnare") this.castVineSnare(state, stats);
    if (skillId === "ribbonBlade") this.castRibbonBlade(state, stats);
    if (skillId === "brambleBoomerang") this.castBrambleThicket(state, stats);
    if (skillId === "lotusBeacon") this.castLotusBeacon(state, stats);
  }

  triggerSkill(skillId, state, stats, options = {}) {
    const effectiveStats = this.getEffectiveSkillStats(skillId, state, stats);
    const origin = options.origin || { x: this.player.x, y: this.player.y };
    let snapshot = options.snapshot || this.captureSkillSnapshot();
    if (!options.suppressTriggerProcs && this.hasSpecialBoon("chargedStrike")) {
      snapshot = this.applyChargedStrikeSnapshot(snapshot, origin);
    }
    const record = options.skillRecord || this.createSkillRecord(skillId, state, snapshot);
    const countsBefore = this.getTriggeredCollectionCounts();
    const primaryTarget = this.findNearestEnemy(origin.x, origin.y);

    this.withSkillTriggerContext(
      {
        origin,
        snapshot,
        avoidEnemyIds: options.avoidEnemyIds || [],
        directionOverride: options.directionOverride || null,
        skillRecord: record,
        echoDepth: options.echoDepth || 0,
        echoDamageScale: options.echoDamageScale || 1,
      },
      () => this.castSkillById(skillId, state, effectiveStats),
    );

    this.stampTriggeredObjects(record, countsBefore, {
      origin,
      echoDepth: options.echoDepth || 0,
      echoDamageScale: options.echoDamageScale || 1,
    });

    if (options.recordLast !== false) {
      this.specialState.lastTriggeredSkill = {
        ...record,
        origin: { x: origin.x, y: origin.y },
      };
    }

    if (!options.suppressTriggerProcs && this.hasSpecialBoon("multicast") && Math.random() < 0.5) {
      this.triggerSkill(skillId, state, stats, {
        origin,
        snapshot,
        skillRecord: record,
        avoidEnemyIds: primaryTarget ? [primaryTarget.id] : [],
        suppressTriggerProcs: true,
        recordLast: false,
      });
    }

    if (!options.suppressTriggerProcs) {
      this.tryChainTrigger(skillId, origin, snapshot);
    }
  }

  tryChainTrigger(sourceSkillId, origin, snapshot) {
    if (!this.hasSpecialBoon("chainTrigger") || Object.keys(this.skillStates).length <= 1 || Math.random() >= 0.2) {
      return;
    }

    const candidates = Object.entries(this.skillStates)
      .filter(([skillId, state]) => skillId !== sourceSkillId && state.cooldown > 0)
      .map(([skillId, state]) => ({ skillId, state, definition: getSkillDefinition(skillId) }))
      .filter((entry) => entry.definition);

    if (candidates.length === 0) {
      return;
    }

    const chained = candidates[Math.floor(Math.random() * candidates.length)];
    const stats = chained.definition.statsByLevel[chained.state.level - 1];
    this.triggerSkill(chained.skillId, chained.state, stats, {
      origin,
      snapshot,
      suppressTriggerProcs: true,
    });
  }

  replaySkillRecord(record, origin, options = {}) {
    const definition = getSkillDefinition(record.skillId);
    if (!definition) {
      return;
    }

    if (this.replaySingleFieldRecord(record, origin, options)) {
      return;
    }

    const state = {
      level: record.level,
      cooldown: 0,
      exclusives: { ...record.exclusives },
      glowColor: record.glowColor,
    };
    const stats = definition.statsByLevel[state.level - 1];

    this.triggerSkill(record.skillId, state, stats, {
      origin,
      snapshot: options.snapshot || { ...record.snapshot },
      directionOverride: options.directionOverride || null,
      suppressTriggerProcs: options.suppressTriggerProcs ?? true,
      recordLast: options.recordLast ?? false,
      echoDepth: options.echoDepth || 0,
      echoDamageScale: options.echoDamageScale || 1,
      skillRecord: record,
    });
  }

  getEchoDirection(sourceContext, enemy) {
    if (typeof sourceContext.vx === "number" && typeof sourceContext.vy === "number") {
      return this.getDirectionVector(sourceContext.vx, sourceContext.vy);
    }

    const originX = sourceContext.castOriginX ?? this.player.x;
    const originY = sourceContext.castOriginY ?? this.player.y;
    return this.getDirectionVector(enemy.x - originX, enemy.y - originY);
  }

  maybeTriggerEcho(enemy, sourceContext) {
    if (!this.hasSpecialBoon("echoSpiral") || !sourceContext?.skillRecord || sourceContext.skillRecord.skillId === "petalOrbit") {
      return;
    }

    if (sourceContext.echoChecked) {
      return;
    }
    sourceContext.echoChecked = true;

    const nextDepth = (sourceContext.echoDepth || 0) + 1;
    if (nextDepth > 3 || Math.random() >= 0.05) {
      return;
    }

    const nextScale = nextDepth === 1 ? 0.4 : (sourceContext.echoDamageScale || 0.4) * 0.8;
    const echoSnapshot = {
      ...sourceContext.skillRecord.snapshot,
      attackMultiplier: sourceContext.skillRecord.snapshot.attackMultiplier * nextScale,
    };

    this.replaySkillRecord(sourceContext.skillRecord, { x: enemy.x, y: enemy.y }, {
      snapshot: echoSnapshot,
      directionOverride: this.getEchoDirection(sourceContext, enemy),
      suppressTriggerProcs: true,
      recordLast: false,
      echoDepth: nextDepth,
      echoDamageScale: nextScale,
    });
  }

  normalizeDamageSource(source) {
    if (source && typeof source === "object") {
      return source;
    }

    if (typeof source === "string" && this.activeSkillTrigger) {
      return {
        sourceSkillId: source,
        castOriginX: this.activeSkillTrigger.origin.x,
        castOriginY: this.activeSkillTrigger.origin.y,
        skillRecord: this.activeSkillTrigger.skillRecord,
        echoDepth: this.activeSkillTrigger.echoDepth || 0,
        echoDamageScale: this.activeSkillTrigger.echoDamageScale || 1,
      };
    }

    return null;
  }

  startFinale() {
    if (this.session.finale === "leader") {
      this.spawnFinaleLeaders();
      return;
    }
    this.spawnBoss();
  }

  getFinaleLeaderCount() {
    if (this.session?.mode === "tutorial") {
      return 1;
    }
    return FINALE_LEADER_BASE_COUNT + Math.floor((this.session?.difficultyLevel || 1) / 4);
  }

  // 精英首领：强化版庭域精英，全部击败即胜利。教学关只来一只、生命打折。
  spawnFinaleLeaders() {
    const count = this.getFinaleLeaderCount();
    const healthScale = this.session.mode === "tutorial" ? FINALE_LEADER_TUTORIAL_HEALTH_SCALE : FINALE_LEADER_HEALTH_SCALE;
    const definition = {
      ...ELITE_MONSTER_DEFINITION,
      name: `${ELITE_MONSTER_DEFINITION.name}·首领`,
      health: Math.round(ELITE_MONSTER_DEFINITION.health * healthScale),
      radius: ELITE_MONSTER_DEFINITION.radius + FINALE_LEADER_RADIUS_BONUS,
    };
    this.session.bossSpawned = true;
    this.session.finaleLeadersRemaining = count;
    for (let index = 0; index < count; index += 1) {
      const leader = this.createEnemy(definition);
      leader.finaleLeader = true;
      this.enemies.push(leader);
      this.stripSoul(leader);
    }
    this.session.discoveries.monsters.add(ELITE_MONSTER_DEFINITION.id);
    this.callbacks.onToast?.(`${definition.name} ×${count} 出现`);
    this.callbacks.onSessionLabel?.(this.getFinaleLabel(), this.getFinaleObjective());
  }

  getFinaleLabel() {
    if (this.session?.finale === "leader") {
      return `首领战 剩余 ${this.session.finaleLeadersRemaining}`;
    }
    return "Boss 战";
  }

  getFinaleObjective() {
    return this.session?.finale === "leader" ? "击败全部精英首领即可获胜" : "击败最终 Boss 即可获胜";
  }

  spawnBoss() {
    const definition = getMonsterDefinition(this.session.bossId) || getBossDefinitionForDifficulty(this.session.difficultyLevel);
    this.session.bossSpawned = true;
    const boss = this.createEnemy(definition);
    const camera = this.getCamera();
    const margin = 130;
    const side = Math.floor(Math.random() * 4);
    if (side === 0) {
      boss.x = camera.x - margin;
      boss.y = randomBetween(camera.y + 60, camera.y + camera.height - 60);
    } else if (side === 1) {
      boss.x = camera.x + camera.width + margin;
      boss.y = randomBetween(camera.y + 60, camera.y + camera.height - 60);
    } else if (side === 2) {
      boss.x = randomBetween(camera.x + 60, camera.x + camera.width - 60);
      boss.y = camera.y - margin;
    } else {
      boss.x = randomBetween(camera.x + 60, camera.x + camera.width - 60);
      boss.y = camera.y + camera.height + margin;
    }
    boss.x = clamp(boss.x, boss.radius + 26, ARENA.width - boss.radius - 26);
    boss.y = clamp(boss.y, boss.radius + 26, ARENA.height - boss.radius - 26);
    this.enemies.push(boss);
    this.session.discoveries.monsters.add(definition.id);
    this.callbacks.onToast?.(`${definition.name} 出现`);
    this.callbacks.onSessionLabel?.("Boss 战", `击败 ${definition.name} 即可获胜`);
    this.stripSoul(boss);
  }

  getProjectileCountBonus(skillId) {
    return PROJECTILE_COUNT_SKILLS.has(skillId) ? this.player.projectileCountBonus : 0;
  }

  getSummonCountBonus(skillId) {
    return SUMMON_COUNT_SKILLS.has(skillId) ? this.player.summonCountBonus : 0;
  }

  hasOwnedSkillFromSet(skillSet) {
    return Object.keys(this.skillStates).some((skillId) => this.skillStates[skillId] && skillSet.has(skillId));
  }

  isGeneralUpgradeAvailable(generalId) {
    if (PROJECTILE_GENERAL_UPGRADES.has(generalId)) {
      return this.hasOwnedSkillFromSet(PROJECTILE_COUNT_SKILLS);
    }

    if (SUMMON_GENERAL_UPGRADES.has(generalId)) {
      return this.hasOwnedSkillFromSet(SUMMON_COUNT_SKILLS);
    }

    return true;
  }

  getSpreadAngle(index, totalCount, step) {
    return totalCount === 1 ? 0 : (-step * (totalCount - 1)) / 2 + index * step;
  }

  getProjectileAim(primaryTarget, index, totalCount, spreadStep, assignedTargets = []) {
    const assignedTarget = assignedTargets[index] || null;
    const target = assignedTarget || primaryTarget;
    if (!target) {
      return null;
    }

    const directionOverride = this.activeSkillTrigger?.directionOverride || null;
    const angleOffset = this.getSpreadAngle(index, totalCount, spreadStep);
    const baseOverrideAngle = directionOverride ? Math.atan2(directionOverride.y, directionOverride.x) : 0;

    return {
      target,
      direction: directionOverride
        ? { x: Math.cos(baseOverrideAngle + angleOffset), y: Math.sin(baseOverrideAngle + angleOffset) }
        : assignedTarget
          ? this.getDirectionVector(assignedTarget.x - this.player.x, assignedTarget.y - this.player.y)
          : this.getDirectionToTarget(primaryTarget, angleOffset),
    };
  }

  getLandscapeAuraStrength(landscapeId) {
    return this.session?.landscapeAuras?.[landscapeId] || 0;
  }

  // 日晷花坛「正午」：定时吸取全图经验，并在短时间内加快技能冷却。
  updateLandscapeAuras(delta) {
    const session = this.session;
    if (!session.aura) {
      session.aura = createLandscapeAuraState();
    }
    const aura = session.aura;
    const strength = (landscapeId) => this.getLandscapeAuraStrength(landscapeId);

    for (const effect of this.skillEffects) {
      if (effect.followPlayer) {
        effect.x = this.player.x;
        effect.y = this.player.y;
      }
    }

    if (strength("sunDial") > 0) {
      session.noonActiveTimer = Math.max(0, session.noonActiveTimer - delta);
      session.noonTimer -= delta;
      if (session.noonTimer <= 0) {
        session.noonTimer += SUNDIAL_NOON_INTERVAL;
        session.noonActiveTimer = SUNDIAL_NOON_DURATION;
        this.pullAllExpPickups();
        this.callbacks.onToast?.("日晷花坛 · 正午");
      }
    }

    if (aura.decoy) {
      aura.decoy.timer -= delta;
      if (aura.decoy.timer <= 0) {
        aura.decoy = null;
      }
    }

    if (strength("windArch") > 0) {
      aura.gustTimer -= delta;
      if (aura.gustTimer <= 0) {
        aura.gustTimer += WIND_GUST_INTERVAL;
        this.triggerWindGust(strength("windArch"));
      }
    }

    if (strength("moonBridge") > 0) {
      aura.nightActiveTimer = Math.max(0, aura.nightActiveTimer - delta);
      aura.nightTimer -= delta;
      if (aura.nightTimer <= 0) {
        aura.nightTimer += MOON_NIGHT_INTERVAL;
        aura.nightActiveTimer = MOON_NIGHT_DURATION;
        this.callbacks.onToast?.("月桥石径 · 入夜");
        this.spawnAuraEffect("zone", this.player.x, this.player.y, 460, MOON_NIGHT_DURATION, "#5b67c9", "#aab3ff", true);
      }
    }

    if (strength("fernMaze") > 0) {
      aura.confuseTimer -= delta;
      if (aura.confuseTimer <= 0) {
        aura.confuseTimer += FERN_CONFUSE_INTERVAL;
        this.triggerFernConfusion(strength("fernMaze"));
      }
    }

    if (strength("amberGazebo") > 0) {
      aura.amberTimer -= delta;
      if (aura.amberTimer <= 0) {
        aura.amberTimer += AMBER_SEAL_INTERVAL;
        this.triggerAmberSeal(strength("amberGazebo"));
      }
    }

    if (strength("sporeTower") > 0) {
      aura.rainTimer -= delta;
      if (aura.rainTimer <= 0) {
        aura.rainTimer += SPORE_RAIN_INTERVAL;
        aura.rainActiveTimer = SPORE_RAIN_DURATION;
        aura.rainTickTimer = 0;
        this.callbacks.onToast?.("孢风塔 · 孢雨");
        this.spawnAuraEffect("zone", this.player.x, this.player.y, 520, SPORE_RAIN_DURATION, "#a7c46a", "#d6ec9e", true);
      }
      if (aura.rainActiveTimer > 0) {
        aura.rainActiveTimer = Math.max(0, aura.rainActiveTimer - delta);
        aura.rainTickTimer -= delta;
        if (aura.rainTickTimer <= 0) {
          aura.rainTickTimer += SPORE_RAIN_TICK;
          this.applySporeRain(strength("sporeTower"));
        }
      }
    }

    aura.ivyWallTimer = Math.max(0, aura.ivyWallTimer - delta);

    if (strength("starWell") > 0) {
      aura.meteorTimer -= delta;
      if (aura.meteorTimer <= 0) {
        aura.meteorTimer += STAR_METEOR_INTERVAL;
        this.triggerStarMeteor(strength("starWell"));
      }
    }

    if (aura.blooms.length > 0) {
      const ready = [];
      aura.blooms = aura.blooms.filter((bloom) => {
        bloom.timer -= delta;
        if (bloom.timer <= 0) {
          ready.push(bloom);
          return false;
        }
        return true;
      });
      for (const bloom of ready) {
        this.damageEnemiesInRadius(bloom.x, bloom.y, POLLEN_BLOOM_RADIUS, bloom.damage, "pollinatorGate");
        this.spawnAuraEffect("ring", bloom.x, bloom.y, POLLEN_BLOOM_RADIUS, 0.4, "#ffd36b", "#fff6c9");
      }
    }

    if (aura.crystals.length > 0) {
      aura.crystals = aura.crystals.filter((crystal) => {
        crystal.timer -= delta;
        if (crystal.timer <= 0) {
          return false;
        }
        if (circleDistance(crystal, this.player) <= CRYSTAL_PICKUP_RADIUS + this.player.radius) {
          this.collectCrystal(crystal, strength("crystalTerrace"));
          return false;
        }
        return true;
      });
    }
  }

  // 景观光环的通用视觉：ring 为一次性扩散环，orb 为持续存在的光点。
  spawnAuraEffect(shape, x, y, radius, duration, color, accent, followPlayer = false) {
    const id = crypto.randomUUID();
    this.spawnSkillEffect({ id, kind: "landscapeAura", shape, x, y, radius, duration, color, accent, followPlayer });
    return id;
  }

  damageEnemiesInRadius(x, y, radius, damage, source) {
    for (const enemy of this.enemies) {
      if (enemy.isSoul || enemy.health <= 0) {
        continue;
      }
      if (Math.hypot(enemy.x - x, enemy.y - y) <= radius + enemy.radius) {
        this.damageEnemy(enemy, damage, source);
      }
    }
  }

  // 镜露池「倒影」：闪现起点留下倒影，引力半径随光环强度增大。
  spawnMirrorDecoy(x, y) {
    const strength = this.getLandscapeAuraStrength("glassPond");
    if (strength <= 0 || !this.session?.aura) {
      return;
    }
    const radius = MIRROR_DECOY_BASE_RADIUS + MIRROR_DECOY_RADIUS_PER_STRENGTH * strength;
    this.session.aura.decoy = { x, y, radius, timer: MIRROR_DECOY_DURATION };
    this.spawnAuraEffect("orb", x, y, 26, MIRROR_DECOY_DURATION, "#9fe3ff", "#f2fbff");
  }

  // 害虫的追击目标：倒影存在时，范围内的非 Boss 害虫转去追倒影。
  getEnemyChaseTarget(enemy) {
    const decoy = this.session?.aura?.decoy;
    if (decoy && !enemy.boss && Math.hypot(enemy.x - decoy.x, enemy.y - decoy.y) <= decoy.radius) {
      return decoy;
    }
    return this.player;
  }

  // 风拱廊「穿堂风」：沿随机方向把非 Boss 害虫推开一段并减速。
  triggerWindGust(strength) {
    const angle = Math.random() * Math.PI * 2;
    const push = WIND_GUST_PUSH * strength;
    for (const enemy of this.enemies) {
      if (enemy.boss || enemy.isSoul || enemy.nest) {
        continue;
      }
      enemy.x = clamp(enemy.x + Math.cos(angle) * push, enemy.radius, ARENA.width - enemy.radius);
      enemy.y = clamp(enemy.y + Math.sin(angle) * push, enemy.radius, ARENA.height - enemy.radius);
      enemy.slowTimer = Math.max(enemy.slowTimer || 0, WIND_GUST_SLOW * strength);
    }
    this.callbacks.onToast?.("风拱廊 · 穿堂风");
    this.spawnAuraEffect("ring", this.player.x, this.player.y, 520, 0.6, "#b8f0dc", "#f2fff9");
  }

  // 月相期间害虫的移速倍率。
  getEnemyAuraSpeedScale() {
    if ((this.session?.aura?.nightActiveTimer || 0) <= 0) {
      return 1;
    }
    return 1 - MOON_NIGHT_ENEMY_SLOW * this.getLandscapeAuraStrength("moonBridge");
  }

  // 月相期间的额外暴击率。
  getAuraCritBonus() {
    if ((this.session?.aura?.nightActiveTimer || 0) <= 0) {
      return 0;
    }
    return MOON_NIGHT_CRIT_BONUS * this.getLandscapeAuraStrength("moonBridge");
  }

  // 蕨影迷宫「迷途」：身边的非 Boss 害虫按几率原地打转。
  triggerFernConfusion(strength) {
    const chance = FERN_CONFUSE_CHANCE * strength;
    for (const enemy of this.enemies) {
      if (enemy.boss || enemy.isSoul || enemy.nest) {
        continue;
      }
      if (circleDistance(enemy, this.player) <= FERN_CONFUSE_RADIUS && Math.random() < chance) {
        enemy.confuseTimer = FERN_CONFUSE_DURATION;
        enemy.confuseAngle = Math.random() * Math.PI * 2;
      }
    }
  }

  // 琥珀凉亭「封存」：清掉身边的敌方弹幕。
  triggerAmberSeal(strength) {
    const radius = AMBER_SEAL_BASE_RADIUS + AMBER_SEAL_RADIUS_PER_STRENGTH * strength;
    const before = this.enemyProjectiles.length;
    this.enemyProjectiles = this.enemyProjectiles.filter(
      (projectile) => Math.hypot(projectile.x - this.player.x, projectile.y - this.player.y) > radius,
    );
    if (before > this.enemyProjectiles.length) {
      this.callbacks.onToast?.("琥珀凉亭 · 封存");
    }
    this.spawnAuraEffect("ring", this.player.x, this.player.y, radius, 0.7, "#f1b86b", "#ffe9c4");
  }

  // 孢风塔「孢雨」：每跳给全场害虫叠 1 层孢毒。
  applySporeRain(strength) {
    const level = this.session?.difficultyLevel || 1;
    const tickDamage = (SPORE_RAIN_DAMAGE_BASE + SPORE_RAIN_DAMAGE_PER_LEVEL * level) * strength;
    for (const enemy of this.enemies) {
      if (!enemy.isSoul && enemy.health > 0) {
        this.applySporePoison(enemy, 1, tickDamage);
      }
    }
  }

  // 常春门「守门」：受伤后生命低于阈值时长出藤墙，一局有限次数。
  tryRaiseIvyWall() {
    const strength = this.getLandscapeAuraStrength("ivyGate");
    const aura = this.session?.aura;
    if (strength <= 0 || !aura || aura.ivyCharges <= 0 || aura.ivyWallTimer > 0) {
      return;
    }
    if (this.player.health > this.player.maxHealth * IVY_WALL_THRESHOLD) {
      return;
    }
    aura.ivyCharges -= 1;
    aura.ivyWallTimer = IVY_WALL_DURATION * strength;
    this.callbacks.onToast?.("常春门 · 守门");
    this.spawnAuraEffect("zone", this.player.x, this.player.y, IVY_WALL_RADIUS, aura.ivyWallTimer, "#7fcf6a", "#4f9a3f", true);
  }

  isIvyWallUp() {
    return (this.session?.aura?.ivyWallTimer || 0) > 0;
  }

  // 藤墙期间把靠近的非 Boss 害虫推回墙外。
  pushEnemyOutOfIvyWall(enemy) {
    if (enemy.boss) {
      return;
    }
    const dx = enemy.x - this.player.x;
    const dy = enemy.y - this.player.y;
    const distance = Math.hypot(dx, dy) || 1;
    const limit = IVY_WALL_RADIUS + enemy.radius;
    if (distance < limit) {
      enemy.x = this.player.x + (dx / distance) * limit;
      enemy.y = this.player.y + (dy / distance) * limit;
    }
  }

  // 星泉井「流星」：砸向害虫最密集的位置。
  triggerStarMeteor(strength) {
    const candidates = this.enemies.filter((enemy) => !enemy.isSoul && enemy.health > 0);
    if (candidates.length === 0) {
      return;
    }
    let best = candidates[0];
    let bestCount = -1;
    for (const candidate of candidates.slice(0, 60)) {
      const count = candidates.filter((other) => Math.hypot(other.x - candidate.x, other.y - candidate.y) <= STAR_METEOR_RADIUS).length;
      if (count > bestCount) {
        bestCount = count;
        best = candidate;
      }
    }
    const damage = (STAR_METEOR_DAMAGE_BASE + STAR_METEOR_DAMAGE_PER_LEVEL * (this.session?.level || 1)) * strength;
    const x = best.x;
    const y = best.y;
    this.damageEnemiesInRadius(x, y, STAR_METEOR_RADIUS, damage, "starWell");
    this.spawnAuraEffect("ring", x, y, STAR_METEOR_RADIUS, 0.5, "#9fc8ff", "#ffffff");
    this.addScreenShake(6);
  }

  // 苔光实验台「采样」：波间商店的上架数与刷新价。
  getShopOfferCount() {
    return WAVE_SHOP_OFFER_COUNT + (this.getLandscapeAuraStrength("mossLab") >= MOSS_LAB_EXTRA_OFFER_STRENGTH ? 1 : 0);
  }

  getShopRefreshCost() {
    const strength = this.getLandscapeAuraStrength("mossLab");
    if (strength >= MOSS_LAB_FREE_REFRESH_STRENGTH && !this.session?.aura?.shopFreeRefreshUsed) {
      return 0;
    }
    return strength > 0 ? WAVE_SHOP_REFRESH_COST - 1 : WAVE_SHOP_REFRESH_COST;
  }

  // 授粉回廊「授粉」：拾取经验时按几率在原地种下一朵会炸开的花。
  tryPollinate(x, y) {
    const strength = this.getLandscapeAuraStrength("pollinatorGate");
    const aura = this.session?.aura;
    if (strength <= 0 || !aura || Math.random() >= POLLEN_BLOOM_CHANCE * strength) {
      return;
    }
    const damage = POLLEN_BLOOM_DAMAGE_BASE + POLLEN_BLOOM_DAMAGE_PER_LEVEL * (this.session?.level || 1);
    aura.blooms.push({ x, y, timer: POLLEN_BLOOM_DELAY, damage });
    this.spawnAuraEffect("orb", x, y, 14, POLLEN_BLOOM_DELAY, "#ffd36b", "#fff6c9");
  }

  // 晶露露台「凝晶」：累计击杀到一定数量后，在击杀处结出一颗晶露。
  countCrystalKill(enemy) {
    const aura = this.session?.aura;
    if (this.getLandscapeAuraStrength("crystalTerrace") <= 0 || !aura) {
      return;
    }
    aura.killsSinceCrystal += 1;
    if (aura.killsSinceCrystal >= CRYSTAL_KILLS_PER_DROP) {
      aura.killsSinceCrystal = 0;
      const effectId = this.spawnAuraEffect("orb", enemy.x, enemy.y, 18, CRYSTAL_LIFETIME, "#9df0ff", "#ffffff");
      aura.crystals.push({ x: enemy.x, y: enemy.y, radius: 14, timer: CRYSTAL_LIFETIME, effectId });
    }
  }

  collectCrystal(crystal, strength) {
    this.player.health = Math.min(this.player.maxHealth, this.player.health + this.player.maxHealth * CRYSTAL_HEAL_RATIO * strength);
    this.player.invulnerableFor = Math.max(this.player.invulnerableFor, CRYSTAL_SHIELD_SECONDS * strength);
    this.skillEffects = this.skillEffects.filter((effect) => effect.id !== crystal.effectId);
    this.callbacks.onToast?.("晶露露台 · 凝晶");
  }

  // 技能冷却的流逝倍率：正午期间按日晷光环强度加快。
  getCooldownTickScale() {
    if ((this.session?.noonActiveTimer || 0) <= 0) {
      return 1;
    }
    return 1 + SUNDIAL_NOON_MAX_HASTE * this.getLandscapeAuraStrength("sunDial");
  }

  updateSkillCooldowns(delta) {
    const tickDelta = delta * this.getCooldownTickScale();
    for (const [skillId, state] of Object.entries(this.skillStates)) {
      const definition = getSkillDefinition(skillId);
      if (!definition) {
        continue;
      }

      const stats = definition.statsByLevel[state.level - 1];
      if (skillId !== "petalOrbit" && skillId !== "thunderSprite") {
        const effectiveStats = this.getEffectiveSkillStats(skillId, state, stats);
        state.cooldown -= tickDelta;
        if (state.cooldown > 0) {
          continue;
        }
        state.cooldown = effectiveStats.cooldown * this.player.cooldownScale;
      } else {
        continue;
      }

      this.triggerSkill(skillId, state, stats);
    }
  }

  getEffectiveSkillStats(skillId, state, stats) {
    const definition = getSkillDefinition(skillId);
    if (!definition?.advancedBehavior) {
      return stats;
    }

    const focusLevel = state.exclusives?.[`${skillId}Focus`] || 0;
    const tempoLevel = state.exclusives?.[`${skillId}Tempo`] || 0;
    const next = { ...stats };
    if (typeof next.damage === "number" && focusLevel > 0) {
      next.damage = Math.round(next.damage * (1 + focusLevel * 0.16));
    }
    if (typeof next.cooldown === "number" && tempoLevel > 0) {
      next.cooldown = Number(Math.max(0.45, next.cooldown * (1 - tempoLevel * 0.08)).toFixed(2));
    }
    if (typeof next.radius === "number" && focusLevel > 0) {
      next.radius = Math.round(next.radius * (1 + focusLevel * 0.04));
    }
    if (typeof next.range === "number" && tempoLevel > 0) {
      next.range = Math.round(next.range * (1 + tempoLevel * 0.04));
    }
    return next;
  }

  castAdvancedSkill(skillId, state, stats, definition) {
    // Reworked signature skills use dedicated handlers with distinctive mechanics + visuals.
    if (skillId === "stormRibbon") return this.castStormRibbon(state, stats);
    if (skillId === "harvestCrescent") return this.castHarvestCrescent(state, stats);
    if (skillId === "operaMothBlade") return this.castOperaMothBlade(state, stats);
    if (skillId === "clockIvyLash") return this.castClockIvyLash(state, stats);
    if (skillId === "moonwellSnare") return this.castMoonwellSnare(state, stats);
    if (skillId === "pearlRoll") return this.castPearlRoll(state, stats);
    if (skillId === "antlerBolt") return this.castAntlerCharge(state, stats);
    if (skillId === "sporeTeacupMine") return this.castSporeGeyser(state, stats);
    if (skillId === "tulipThunder") return this.castTulipGrid(state, stats);
    if (skillId === "scissorVine") return this.castScissorSnap(state, stats);
    if (skillId === "honeyBomb") return this.castHoneyMire(state, stats);
    if (skillId === "amberGearBurst") return this.castAmberGear(state, stats);
    if (skillId === "grandPrismMeteor") return this.castPrismMeteor(state, stats);
    if (skillId === "blueflameGarden") return this.castWildfire(state, stats);
    if (skillId === "seedvaultPulse") return this.castSeedResonance(state, stats);
    if (skillId === "royalBudPulse") return this.castRoyalCourt(state, stats);

    // Shared handlers, kept only for the behaviours that still have two or more genuinely
    // differentiated users. "lobbedBomb", "strike" and "snare" are gone: their last users
    // (蜜弹爆溅 / 琥珀齿轮, 郁金雷网, 剪刃藤蔓) now have dedicated handlers.
    const behavior = definition.advancedBehavior;
    if (behavior === "beam") this.castAdvancedBeam(skillId, state, stats);
    if (behavior === "field") this.castAdvancedField(skillId, state, stats);
    if (behavior === "meteor") this.castAdvancedMeteor(skillId, state, stats);
    if (behavior === "boomerang") this.castAdvancedBoomerang(skillId, state, stats);
    if (behavior === "mine") this.castAdvancedMine(skillId, state, stats);
  }

  getAdvancedExclusiveLevels(skillId, state) {
    return {
      focus: state.exclusives?.[`${skillId}Focus`] || 0,
      tempo: state.exclusives?.[`${skillId}Tempo`] || 0,
    };
  }

  castAdvancedBeam(skillId, state, stats) {
    const target = this.findNearestEnemy(this.player.x, this.player.y);
    if (!target) return;
    const totalCount = stats.count + this.getProjectileCountBonus(skillId);
    const assignedTargets = totalCount > 1 ? this.findNearestEnemies(this.player.x, this.player.y, totalCount) : [];
    const splinterLevel = state?.exclusives?.glassPrismRaySplinter || 0;
    const pyreLevel = state?.exclusives?.lanternSparkPyre || 0;
    const needlePierceLevel = state?.exclusives?.auroraNeedlePierce || 0;

    if (skillId === "auroraNeedle") {
      const spread = 0.22 + (totalCount > 1 ? 0 : 0);
      const baseAngle = Math.atan2(target.y - this.player.y, target.x - this.player.x);
      for (let index = 0; index < totalCount; index += 1) {
        const angle = baseAngle - spread * (totalCount - 1) / 2 + spread * index;
        const speed = stats.speed * this.player.projectileSpeedMultiplier;
        this.projectiles.push({
          id: crypto.randomUUID(),
          skillId,
          sourceSkillId: skillId,
          x: this.player.x,
          y: this.player.y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          speed,
          radius: stats.size * this.player.projectileSizeMultiplier,
          damage: this.rollDamage(stats.damage),
          pierce: stats.pierce + needlePierceLevel * 2,
          maxDistance: stats.range * this.player.rangeMultiplier * (1 + needlePierceLevel * 0.12),
          distanceTravelled: 0,
          color: definitionColor(skillId),
          recentHits: {},
        });
      }
      return;
    }

    for (let index = 0; index < totalCount; index += 1) {
      const aim = this.getProjectileAim(target, index, totalCount, 0.09, assignedTargets);
      if (!aim) continue;
      const speed = stats.speed * this.player.projectileSpeedMultiplier;
      this.projectiles.push({
        id: crypto.randomUUID(),
        skillId,
        sourceSkillId: skillId,
        x: this.player.x,
        y: this.player.y,
        vx: aim.direction.x * speed,
        vy: aim.direction.y * speed,
        speed,
        radius: stats.size * this.player.projectileSizeMultiplier,
        damage: this.rollDamage(stats.damage),
        pierce: stats.pierce,
        maxDistance: stats.range * this.player.rangeMultiplier,
        distanceTravelled: 0,
        color: definitionColor(skillId),
        recentHits: {},
        ...(skillId === "glassPrismRay" ? { refractCount: 2 + splinterLevel * 2, prismSplinter: splinterLevel } : {}),
        ...(skillId === "lanternSpark" ? { markEnemy: true, pyreLevel } : {}),
      });
    }
  }

  // Only 雨根符印 still routes through here; 蓝焰花园 moved to its own wildfire handler
  // because the two were the same "place a damaging circle" skill with different colours.
  castAdvancedField(skillId, state, stats) {
    const { focus, tempo } = this.getAdvancedExclusiveLevels(skillId, state);
    const thornLevel = state?.exclusives?.rainRootSigilThorn || 0;
    const totalCount = stats.count + this.getSummonCountBonus(skillId);
    const anchors = this.findNearestEnemies(this.player.x, this.player.y, totalCount);
    const burnLevel = thornLevel * 2;
    for (let index = 0; index < totalCount; index += 1) {
      const anchor = anchors[index % Math.max(1, anchors.length)] || this.player;
      const angle = (Math.PI * 2 * index) / Math.max(1, totalCount);
      const distance = anchors.length ? 24 + 10 * Math.floor(index / Math.max(1, anchors.length)) : 48;
      this.spawnField({
        sourceSkillId: skillId,
        x: anchor.x + Math.cos(angle) * distance,
        y: anchor.y + Math.sin(angle) * distance,
        radius: stats.radius * this.player.rangeMultiplier,
        duration: stats.duration + tempo * 0.55,
        tickInterval: stats.tickInterval,
        damage: this.rollDamage(stats.damage),
        slowLevel: 1 + tempo,
        healLevel: 1 + focus,
        burnLevel,
        color: `${definitionColor(skillId)}33`,
        edgeColor: definitionColor(skillId),
      });
    }
  }

  castAdvancedMeteor(skillId, state, stats) {
    const { focus, tempo } = this.getAdvancedExclusiveLevels(skillId, state);
    const pollenLevel = state?.exclusives?.orchidCometPollen || 0;
    const voidLevel = state?.exclusives?.eclipsePetalRainVoid || 0;
    const shatterLevel = state?.exclusives?.grandPrismMeteorShatter || 0;
    const vulnLevel = pollenLevel + voidLevel + shatterLevel;
    const totalCount = stats.count + this.getProjectileCountBonus(skillId);
    const anchors = this.findNearestEnemies(this.player.x, this.player.y, totalCount);
    for (let index = 0; index < totalCount; index += 1) {
      const anchor = anchors[index % Math.max(1, anchors.length)] || this.player;
      const angle = (Math.PI * 2 * index) / Math.max(1, totalCount);
      const distance = anchors.length ? 28 + 14 * Math.floor(index / Math.max(1, anchors.length)) : 68;
      const targetX = clamp(anchor.x + Math.cos(angle) * distance, 24, ARENA.width - 24);
      const targetY = clamp(anchor.y + Math.sin(angle) * distance, 24, ARENA.height - 24);
      this.meteors.push({
        id: crypto.randomUUID(),
        sourceSkillId: skillId,
        startX: targetX + randomBetween(-240, 240),
        startY: targetY - (280 + randomBetween(40, 160)),
        targetX,
        targetY,
        radius: stats.radius * this.player.rangeMultiplier,
        damage: this.rollDamage(stats.damage),
        fallTime: Math.max(0.35, stats.fallTime - tempo * 0.04),
        progress: 0,
        spin: randomBetween(-2.4, 2.4),
        scorchLevel: skillId === "eclipsePetalRain" ? 0 : focus,
        shardLevel: 1 + focus + (pollenLevel + shatterLevel),
        bloom: skillId === "orchidComet" ? "orchid" : null,
        vulnLevel,
        slowLevel: pollenLevel,
        pollenLevel,
        color: definitionColor(skillId),
      });
    }
  }

  castAdvancedBoomerang(skillId, state, stats) {
    const target = this.findNearestEnemy(this.player.x, this.player.y);
    if (!target) return;
    const { focus, tempo } = this.getAdvancedExclusiveLevels(skillId, state);
    const reapLevel = state?.exclusives?.harvestCrescentReap || 0;
    const scaleLevel = state?.exclusives?.operaMothBladeScale || 0;
    const totalCount = stats.count + this.getProjectileCountBonus(skillId);
    const assignedTargets = totalCount > 1 ? this.findNearestEnemies(this.player.x, this.player.y, totalCount) : [];
    for (let index = 0; index < totalCount; index += 1) {
      const aim = this.getProjectileAim(target, index, totalCount, 0.24, assignedTargets);
      if (!aim) continue;
      const speed = stats.speed * this.player.projectileSpeedMultiplier;
      this.projectiles.push({
        id: crypto.randomUUID(),
        skillId,
        sourceSkillId: skillId,
        x: this.player.x,
        y: this.player.y,
        vx: aim.direction.x * speed,
        vy: aim.direction.y * speed,
        speed,
        baseSpeed: speed,
        radius: stats.size * this.player.projectileSizeMultiplier,
        damage: this.rollDamage(stats.damage),
        pierce: stats.pierce + tempo,
        maxDistance: stats.range * this.player.rangeMultiplier,
        distanceTravelled: 0,
        color: definitionColor(skillId),
        returnLevel: tempo + reapLevel,
        frayLevel: focus + reapLevel,
        scaleLevel,
        returning: false,
        advancedBoomerang: true,
        recentHits: {},
      });
    }
  }

  castAdvancedMine(skillId, state, stats) {
    if (skillId === "dewdropMine") {
      // 涟露成串 was previously never read, so the skill's own starter exclusive did
      // literally nothing. Its whole description is "+1 seed per level".
      const countLevel = state.exclusives.dewChainCount || 0;
      const totalCount = stats.count + countLevel + this.getSummonCountBonus(skillId);
      const baseAngle = this.orbitAngle + Math.PI / Math.max(1, totalCount);
      const hopLevel = state.exclusives.dewChainHop || 0;
      const mendLevel = state.exclusives.dewChainMend || 0;
      for (let index = 0; index < totalCount; index += 1) {
        const angle = baseAngle + (Math.PI * 2 * index) / Math.max(1, totalCount);
        const distance = 52 + (index % 2) * 22;
        this.mines.push({
          id: crypto.randomUUID(),
          kind: "dewChain",
          sourceSkillId: "dewdropMine",
          x: clamp(this.player.x + Math.cos(angle) * distance, 24, ARENA.width - 24),
          y: clamp(this.player.y + Math.sin(angle) * distance, 24, ARENA.height - 24),
          radius: 13,
          explosionRadius: stats.radius * this.player.rangeMultiplier,
          damage: this.rollDamage(stats.damage),
          armTime: stats.armTime,
          duration: stats.duration,
          hops: stats.hops + hopLevel,
          chainRange: stats.chainRange * (1 + hopLevel * 0.12),
          soakLevel: hopLevel,
          mendLevel,
          hitIds: new Set(),
          color: definitionColor("dewdropMine"),
        });
      }
      return;
    }
    const { focus, tempo } = this.getAdvancedExclusiveLevels(skillId, state);
    const bloomLevel = state?.exclusives?.sporeTeacupMineBloom || 0;
    const totalCount = stats.count + this.getSummonCountBonus(skillId);
    const baseAngle = this.orbitAngle + Math.PI / Math.max(1, totalCount);
    for (let index = 0; index < totalCount; index += 1) {
      const angle = baseAngle + (Math.PI * 2 * index) / Math.max(1, totalCount);
      const distance = 44 + (index % 2) * 20;
      this.mines.push({
        id: crypto.randomUUID(),
        kind: skillId,
        sourceSkillId: skillId,
        x: clamp(this.player.x + Math.cos(angle) * distance, 24, ARENA.width - 24),
        y: clamp(this.player.y + Math.sin(angle) * distance, 24, ARENA.height - 24),
        radius: 13 + focus,
        explosionRadius: stats.radius * this.player.rangeMultiplier * (1 + focus * 0.14),
        damage: this.rollDamage(stats.damage),
        armTime: Math.max(0.25, stats.armTime - tempo * 0.06),
        duration: stats.duration + tempo * 0.6,
        toxicLevel: skillId === "sporeTeacupMine" ? 1 + focus + bloomLevel : 0,
        toxicBloom: bloomLevel,
        burstLevel: 1 + focus,
        color: definitionColor(skillId),
      });
    }
  }

  castBrambleThicket(state, stats) {
    const totalCount = stats.count + (state.exclusives.brambleThicketCount || 0) + this.getProjectileCountBonus("brambleBoomerang");
    const growLevel = state.exclusives.brambleThicketGrow || 0;
    const burstLevel = state.exclusives.brambleThicketBurst || 0;
    const targets = this.findNearestEnemies(this.player.x, this.player.y, totalCount);
    for (let index = 0; index < totalCount; index += 1) {
      const target = targets[index % Math.max(1, targets.length)] || this.player;
      const targetX = clamp(target.x + randomBetween(-30, 30), 24, ARENA.width - 24);
      const targetY = clamp(target.y + randomBetween(-30, 30), 24, ARENA.height - 24);
      const angle = Math.atan2(targetY - this.player.y, targetX - this.player.x);
      const speed = 360;
      this.projectiles.push({
        id: crypto.randomUUID(),
        skillId: "brambleBoomerang",
        sourceSkillId: "brambleBoomerang",
        brambleSeed: true,
        x: this.player.x,
        y: this.player.y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        speed,
        radius: 7,
        damage: 0,
        pierce: 0,
        maxDistance: Math.max(130, Math.hypot(targetX - this.player.x, targetY - this.player.y) + 24),
        distanceTravelled: 0,
        color: definitionColor("brambleBoomerang"),
        thicketDamage: this.rollDamage(stats.damage),
        thicketRadius: stats.radius * this.player.rangeMultiplier,
        thicketGrowLevel: growLevel,
        thicketBurstLevel: burstLevel,
        recentHits: {},
      });
    }
  }



  // ── 风暴绫带: a lightning ribbon that sweeps across the battlefield along a line ──
  castStormRibbon(state, stats) {
    const skillId = "stormRibbon";
    const { focus, tempo } = this.getAdvancedExclusiveLevels(skillId, state);
    const webLevel = state?.exclusives?.stormRibbonWeb || 0;
    const totalCount = stats.count;
    const color = definitionColor(skillId);
    for (let index = 0; index < totalCount; index += 1) {
      const anchor = this.findNearestEnemy(this.player.x, this.player.y) || this.player;
      // Sweep origin sits to one side of the target; the ribbon travels through it in a straight line.
      const heading = Math.atan2(anchor.y - this.player.y, anchor.x - this.player.x) + randomBetween(-0.5, 0.5);
      const sweepDir = heading + Math.PI / 2; // travel perpendicular to aim so the ribbon scythes across the group
      const span = 190 + stats.radius * 2.4;
      const originX = clamp(anchor.x - Math.cos(sweepDir) * span * 0.5, 30, ARENA.width - 30);
      const originY = clamp(anchor.y - Math.sin(sweepDir) * span * 0.5, 30, ARENA.height - 30);
      const travel = 320 + stats.radius * 3;
      this.strikes.push({
        id: crypto.randomUUID(),
        kind: "stormSweep",
        sourceSkillId: skillId,
        x: originX,
        y: originY,
        dirX: Math.cos(sweepDir),
        dirY: Math.sin(sweepDir),
        halfWidth: stats.radius * 0.9 + 14,
        ribbonLength: span,
        angle: heading,
        speed: 640 + focus * 60,
        travelLeft: travel,
        delay: Math.max(0.12, stats.delay * 0.5 - tempo * 0.03),
        damage: this.rollDamage(stats.damage),
        chainLevel: webLevel,
        tickClock: 0,
        hitCooldowns: {},
        color,
      });
    }
  }

  // ── 镰月回旋: a wide crescent scythe that carves an arc outward and reels back ──
  castHarvestCrescent(state, stats) {
    const skillId = "harvestCrescent";
    const { focus, tempo } = this.getAdvancedExclusiveLevels(skillId, state);
    const reapLevel = state?.exclusives?.harvestCrescentReap || 0;
    const target = this.findNearestEnemy(this.player.x, this.player.y);
    if (!target) return;
    const totalCount = stats.count + this.getProjectileCountBonus(skillId);
    const assignedTargets = totalCount > 1 ? this.findNearestEnemies(this.player.x, this.player.y, totalCount) : [];
    for (let index = 0; index < totalCount; index += 1) {
      const aim = this.getProjectileAim(target, index, totalCount, 0.3, assignedTargets);
      if (!aim) continue;
      const speed = stats.speed * this.player.projectileSpeedMultiplier;
      const baseAngle = Math.atan2(aim.direction.y, aim.direction.x);
      this.projectiles.push({
        id: crypto.randomUUID(),
        skillId,
        sourceSkillId: skillId,
        x: this.player.x,
        y: this.player.y,
        vx: aim.direction.x * speed,
        vy: aim.direction.y * speed,
        speed,
        baseSpeed: speed,
        radius: (stats.size + 4) * this.player.projectileSizeMultiplier,
        damage: this.rollDamage(stats.damage),
        pierce: stats.pierce + 2 + tempo,
        maxDistance: stats.range * this.player.rangeMultiplier,
        distanceTravelled: 0,
        color: definitionColor(skillId),
        returnLevel: tempo + reapLevel,
        frayLevel: focus + reapLevel,
        returning: false,
        advancedBoomerang: true,
        crescentBlade: true,
        reapLevel,
        arcSpin: baseAngle,
        arcSweep: 0,
        recentHits: {},
      });
      // The scythe swing itself is a lingering arc effect anchored to the player.
      this.spawnSkillEffect({
        kind: "crescentSlash",
        x: this.player.x,
        y: this.player.y,
        angle: baseAngle,
        radius: 74 + stats.size * 2,
        duration: 0.32,
        color: definitionColor(skillId),
        accent: "#fff2f0",
      });
    }
    if (reapLevel > 0) {
      this.player.harvestMomentum = Math.min(1.6, (this.player.harvestMomentum || 1) + 0.08 * reapLevel);
    }
  }

  // ── 蛾刃回旋: moth blades that spiral outward shedding drifting scale-dust clouds ──
  castOperaMothBlade(state, stats) {
    const skillId = "operaMothBlade";
    const { focus, tempo } = this.getAdvancedExclusiveLevels(skillId, state);
    const scaleLevel = state?.exclusives?.operaMothBladeScale || 0;
    const target = this.findNearestEnemy(this.player.x, this.player.y);
    if (!target) return;
    const totalCount = stats.count + this.getProjectileCountBonus(skillId);
    const assignedTargets = totalCount > 1 ? this.findNearestEnemies(this.player.x, this.player.y, totalCount) : [];
    for (let index = 0; index < totalCount; index += 1) {
      const aim = this.getProjectileAim(target, index, totalCount, 0.36, assignedTargets);
      if (!aim) continue;
      const speed = stats.speed * this.player.projectileSpeedMultiplier;
      this.projectiles.push({
        id: crypto.randomUUID(),
        skillId,
        sourceSkillId: skillId,
        x: this.player.x,
        y: this.player.y,
        vx: aim.direction.x * speed,
        vy: aim.direction.y * speed,
        speed,
        baseSpeed: speed,
        // The winged blade reads much wider than a dart, so give it a matching hitbox —
        // the old radius let it thread gaps between packed enemies.
        radius: (stats.size + 5) * this.player.projectileSizeMultiplier,
        damage: this.rollDamage(stats.damage),
        pierce: stats.pierce + tempo + 1,
        maxDistance: stats.range * this.player.rangeMultiplier,
        distanceTravelled: 0,
        color: definitionColor(skillId),
        returnLevel: tempo,
        frayLevel: focus,
        scaleLevel,
        returning: false,
        advancedBoomerang: true,
        mothBlade: true,
        spiralDir: index % 2 === 0 ? 1 : -1,
        spiralPhase: 0,
        dustClock: 0,
        recentHits: {},
      });
    }
  }

  // ── 凝时钟域: drop a gold dial on the ground and let it count down ──
  // No whip and no travel: the dial simply appears where the enemies are. Standing in it
  // gets progressively slower, and anything still inside when the hand reaches zero is
  // caught — frozen outright if it's trash, folded in time if it's an elite or a boss.
  castClockIvyLash(state, stats) {
    const skillId = "clockIvyLash";
    const { focus, tempo } = this.getAdvancedExclusiveLevels(skillId, state);
    const freezeLevel = state?.exclusives?.clockIvyLashFreeze || 0;
    const totalCount = stats.count;
    const maxRange = stats.range * this.player.rangeMultiplier;
    const anchors = this.findNearestEnemies(this.player.x, this.player.y, totalCount * 2)
      .filter((enemy) => circleDistance(enemy, this.player) <= maxRange + enemy.radius)
      .slice(0, totalCount);
    const spots = anchors.length ? anchors : [{ x: this.player.x + randomBetween(-60, 60), y: this.player.y + randomBetween(-60, 60) }];
    for (const spot of spots) {
      const zoneX = clamp(spot.x, 26, ARENA.width - 26);
      const zoneY = clamp(spot.y, 26, ARENA.height - 26);
      this.strikes.push({
        id: crypto.randomUUID(),
        kind: "clockRewind",
        sourceSkillId: skillId,
        x: zoneX,
        y: zoneY,
        radius: stats.bloomRadius * this.player.rangeMultiplier * (1 + focus * 0.12),
        // 拨快时针 shortens the countdown, which is a real buff here: less time for the
        // target to walk out of the dial.
        windup: Math.max(1.1, (stats.countdown || 2.4) - tempo * 0.18),
        elapsed: 0,
        damage: this.rollDamage(stats.damage),
        freezeLevel,
        focusLevel: focus,
        tickClock: 0,
        color: CLOCK_DIAL_COLOR,
      });
      // The dial lands with a chime ring rather than being whipped into place.
      this.spawnSkillEffect({
        kind: "clockDialDrop",
        x: zoneX,
        y: zoneY,
        radius: stats.bloomRadius * this.player.rangeMultiplier * (1 + focus * 0.12),
        duration: 0.34,
        color: CLOCK_DIAL_COLOR,
        accent: CLOCK_DIAL_ACCENT,
      });
    }
  }

  // ── 月泉缠缚: summon a moon well that reels enemies in and pins them under a moon ring ──
  castMoonwellSnare(state, stats) {
    const skillId = "moonwellSnare";
    const { focus, tempo } = this.getAdvancedExclusiveLevels(skillId, state);
    const moonmarkLevel = state?.exclusives?.moonwellSnareMoonmark || 0;
    const totalCount = stats.count;
    const maxRange = stats.range * this.player.rangeMultiplier;
    const anchors = this.findNearestEnemies(this.player.x, this.player.y, totalCount * 2)
      .filter((enemy) => circleDistance(enemy, this.player) <= maxRange + enemy.radius)
      .slice(0, totalCount);
    const color = definitionColor(skillId);
    const spots = anchors.length ? anchors : [{ x: this.player.x + randomBetween(-80, 80), y: this.player.y + randomBetween(-80, 80) }];
    for (const spot of spots) {
      const wellX = clamp(spot.x, 30, ARENA.width - 30);
      const wellY = clamp(spot.y, 30, ARENA.height - 30);
      this.strikes.push({
        id: crypto.randomUUID(),
        kind: "moonWell",
        sourceSkillId: skillId,
        x: wellX,
        y: wellY,
        radius: stats.bloomRadius * (1 + focus * 0.14) + 20,
        pullRadius: (stats.bloomRadius + 70) * (1 + focus * 0.1),
        pull: 190 + focus * 40,
        root: stats.root + tempo * 0.36,
        duration: 1.4 + tempo * 0.3,
        elapsed: 0,
        tickClock: 0,
        damage: this.rollDamage(stats.damage),
        moonmarkLevel,
        focusLevel: focus,
        color,
      });
      this.spawnSkillEffect({
        kind: "moonTether",
        x: this.player.x,
        y: this.player.y,
        targetX: wellX,
        targetY: wellY,
        duration: 0.26,
        color,
        accent: "#fff0f8",
        thickness: 4 + focus,
      });
    }
  }

  // ── 珍珠滚碾: a heavy pearl that rolls through everything, growing as it crushes ──
  castPearlRoll(state, stats) {
    const skillId = "pearlRoll";
    const { focus, tempo } = this.getAdvancedExclusiveLevels(skillId, state);
    const avalancheLevel = state?.exclusives?.pearlRollAvalanche || 0;
    const target = this.findNearestEnemy(this.player.x, this.player.y);
    if (!target) return;
    const totalCount = stats.count + this.getProjectileCountBonus(skillId);
    const assignedTargets = totalCount > 1 ? this.findNearestEnemies(this.player.x, this.player.y, totalCount) : [];
    for (let index = 0; index < totalCount; index += 1) {
      const aim = this.getProjectileAim(target, index, totalCount, 0.22, assignedTargets);
      if (!aim) continue;
      const speed = stats.speed * this.player.projectileSpeedMultiplier;
      const startRadius = stats.size * this.player.projectileSizeMultiplier;
      this.projectiles.push({
        id: crypto.randomUUID(),
        skillId,
        sourceSkillId: skillId,
        x: this.player.x,
        y: this.player.y,
        vx: aim.direction.x * speed,
        vy: aim.direction.y * speed,
        speed,
        radius: startRadius,
        maxRadius: startRadius * (2.1 + avalancheLevel * 0.85),
        damage: this.rollDamage(stats.damage),
        // The pearl never stops at a target; its lifetime and bounce budget end the roll.
        pierce: Number.POSITIVE_INFINITY,
        maxDistance: Number.POSITIVE_INFINITY,
        distanceTravelled: 0,
        color: definitionColor(skillId),
        rollingPearl: true,
        rollLife: (stats.duration || 3) + tempo * 0.5,
        bouncesLeft: (stats.bounces || 2) + avalancheLevel * 2,
        growthPerHit: 0.055 + avalancheLevel * 0.045,
        avalancheLevel,
        focusLevel: focus,
        spin: 0,
        recentHits: {},
      });
    }
  }

  // The pearl's roll ends in a shockwave; the signature exclusive makes it far bigger.
  shatterRollingPearl(projectile) {
    const level = projectile.avalancheLevel || 0;
    const radius = projectile.radius * (1.9 + level * 0.7);
    this.spawnSkillEffect({
      kind: "pearlShatter",
      x: projectile.x,
      y: projectile.y,
      radius,
      duration: 0.42,
      color: projectile.color || "#f1d18a",
      accent: "#fff6dc",
      avalanche: level,
    });
    this.addScreenShake(6 + level * 4);
    for (const enemy of this.enemies) {
      if (circleDistance(projectile, enemy) <= radius + enemy.radius) {
        this.damageEnemy(enemy, projectile.damage * (0.75 + level * 0.3), projectile);
        if (level > 0) {
          enemy.slowTimer = Math.max(enemy.slowTimer, 0.8 + level * 0.4);
        }
      }
    }
  }

  // ── 鹿角突刺: a deer phantom that charges in a straight line and carries what it ──
  // ── fails to kill onward into the next target, until its stamina runs out.       ──
  castAntlerCharge(state, stats) {
    const skillId = "antlerBolt";
    const { focus, tempo } = this.getAdvancedExclusiveLevels(skillId, state);
    const crystalLevel = state?.exclusives?.antlerBoltGore || 0;
    const target = this.findNearestEnemy(this.player.x, this.player.y);
    if (!target) return;

    // The cast direction is locked here and never re-aimed during the free charge — this
    // skill is a committed lance, not a homing missile. Extra projectiles fan out around
    // that same heading rather than picking their own targets.
    const baseAngle = Math.atan2(target.y - this.player.y, target.x - this.player.x);
    const totalCount = stats.count + this.getProjectileCountBonus(skillId);
    const spread = 0.17;
    const costScale = Math.max(0.3, 1 - crystalLevel * ANTLER_CRYSTAL_COST_REDUCTION);
    // 蓄力一击 doubles damage/range/size for other skills; for a charge the equivalent
    // currency is stamina, so a charged cast gets twice the runway as well.
    const charged = Boolean(this.activeSkillTrigger?.snapshot?.chargedStrikeActive);
    const stamina = (stats.stamina || 100) * (1 + tempo * 0.15) * (charged ? 2 : 1);

    for (let index = 0; index < totalCount; index += 1) {
      const angle = baseAngle - (spread * (totalCount - 1)) / 2 + spread * index;
      const speed = stats.speed * this.player.projectileSpeedMultiplier;
      this.projectiles.push({
        id: crypto.randomUUID(),
        skillId,
        sourceSkillId: skillId,
        x: this.player.x,
        y: this.player.y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        speed,
        // The phantom is a body, not a dart: 晶华鹿角 makes it visibly bigger again.
        radius: stats.size * (1 + focus * 0.08 + crystalLevel * 0.16) * this.player.projectileSizeMultiplier,
        damage: this.rollDamage(stats.damage),
        // Stamina is the real lifetime, so neither pierce nor range may end the charge.
        pierce: Number.POSITIVE_INFINITY,
        maxDistance: Number.POSITIVE_INFINITY,
        distanceTravelled: 0,
        color: crystalLevel > 0 ? "#9be7ff" : definitionColor(skillId),
        antlerCharge: true,
        stamina,
        staminaMax: stamina,
        staminaCostScale: costScale,
        crystalLevel,
        focusLevel: focus,
        carriedEnemyId: null,
        recentHits: {},
      });
    }
  }

  // Stamina drain helper: elites and bosses are "heavy", costing several times more to
  // ram and to carry, so a charge spends itself fast on a big target.
  antlerStaminaCost(projectile, baseCost, enemy) {
    const heavy = enemy && (enemy.elite || enemy.boss || enemy.nest);
    return baseCost * (heavy ? ANTLER_HEAVY_COST_MULTIPLIER : 1) * (projectile.staminaCostScale ?? 1);
  }

  releaseAntlerCarry(projectile) {
    if (!projectile.carriedEnemyId) return null;
    const carried = this.findEnemyById(projectile.carriedEnemyId);
    projectile.carriedEnemyId = null;
    if (carried && carried.carriedBy === projectile.id) {
      carried.carriedBy = null;
    }
    return carried;
  }

  // The charge ends in a burst at the phantom's position. Whatever was being carried
  // eats the slam too, which is what makes a long carry worth setting up.
  endAntlerCharge(projectile) {
    const crystal = projectile.crystalLevel || 0;
    const radius = projectile.radius * (2.2 + crystal * 0.5);
    const carried = this.releaseAntlerCarry(projectile);
    this.spawnSkillEffect({
      kind: "antlerBurst",
      x: projectile.x,
      y: projectile.y,
      radius,
      duration: 0.38,
      color: projectile.color || "#73d1ff",
      accent: crystal > 0 ? "#ffffff" : "#d8f4ff",
      crystal,
    });
    this.addScreenShake(7 + crystal * 3);
    for (const enemy of this.enemies) {
      if (circleDistance(projectile, enemy) <= radius + enemy.radius) {
        const slam = projectile.damage * (0.7 + crystal * 0.25) * (enemy === carried ? 1.6 : 1);
        this.damageEnemy(enemy, slam, projectile);
        this.applyAntlerShred(enemy, crystal);
      }
    }
  }

  // ── 菌杯雾雷: upturned teacups that pulse expanding spore rings ──
  castSporeGeyser(state, stats) {
    const skillId = "sporeTeacupMine";
    const { focus, tempo } = this.getAdvancedExclusiveLevels(skillId, state);
    const bloomLevel = state?.exclusives?.sporeTeacupMineBloom || 0;
    const color = definitionColor(skillId);
    // At max level a cup outlives its own cooldown, so overlapping geysers are intended —
    // but 多重/连锁 procs could otherwise pile up without bound, so hold a hard ceiling.
    const liveCups = this.strikes.reduce(
      (count, strike) => (strike.kind === "sporeGeyser" && strike.sourceSkillId === skillId ? count + 1 : count),
      0,
    );
    const totalCount = Math.min(
      stats.count + this.getSummonCountBonus(skillId),
      Math.max(0, SPORE_GEYSER_MAX_LIVE - liveCups),
    );
    if (totalCount <= 0) return;
    // Cups are planted on enemy clusters rather than ringed around the player: the ring
    // edge is the damage, so the cup wants to be where the crowd is.
    const anchors = this.findNearestEnemies(this.player.x, this.player.y, totalCount);

    for (let index = 0; index < totalCount; index += 1) {
      const anchor = anchors[index] || null;
      const spotX = anchor ? anchor.x : this.player.x + randomBetween(-90, 90);
      const spotY = anchor ? anchor.y : this.player.y + randomBetween(-90, 90);
      this.strikes.push({
        id: crypto.randomUUID(),
        kind: "sporeGeyser",
        sourceSkillId: skillId,
        x: clamp(spotX, 30, ARENA.width - 30),
        y: clamp(spotY, 30, ARENA.height - 30),
        // `radius` is how far a ring reaches before it dissipates.
        radius: stats.radius * this.player.rangeMultiplier * (1 + bloomLevel * 0.12),
        damage: this.rollDamage(stats.damage),
        eruptsLeft: (stats.erupts || 3) + tempo,
        interval: Math.max(0.5, (stats.interval || 1.1) - tempo * 0.06),
        // First eruption waits a beat so the cup visibly lands and swells first.
        clock: 0.42,
        ringRadius: 0,
        ringActive: false,
        hitIds: new Set(),
        focusLevel: focus,
        bloomLevel,
        color,
      });
      this.spawnSkillEffect({
        kind: "sporeCupLand",
        x: clamp(spotX, 30, ARENA.width - 30),
        y: clamp(spotY, 30, ARENA.height - 30),
        radius: 34,
        duration: 0.42,
        color,
        accent: "#f2ffd0",
      });
    }
  }

  // One geyser tick: either counting down to the next eruption, or growing a live ring.
  updateSporeGeyser(strike, delta) {
    if (strike.ringActive) {
      const previous = strike.ringRadius;
      strike.ringRadius += SPORE_RING_EXPAND_SPEED * delta;
      // Damage lives in the annulus the ring edge swept this frame, so an enemy is hit
      // once as the wall passes over it rather than continuously.
      for (const enemy of this.enemies) {
        if (strike.hitIds.has(enemy.id)) continue;
        const distance = Math.hypot(enemy.x - strike.x, enemy.y - strike.y);
        if (distance + enemy.radius < previous || distance - enemy.radius > strike.ringRadius) continue;
        strike.hitIds.add(enemy.id);
        this.damageEnemy(enemy, strike.damage, strike);
        this.applySporePoison(
          enemy,
          1 + strike.focusLevel,
          strike.damage * SPORE_POISON_PER_STACK * (1 + strike.focusLevel * 0.35),
          strike.bloomLevel,
        );
      }
      if (strike.ringRadius >= strike.radius) {
        strike.ringActive = false;
        strike.ringRadius = 0;
        strike.hitIds = new Set();
        strike.clock = strike.interval;
        // The cup collapses once its last ring has finished travelling.
        if (strike.eruptsLeft <= 0) return false;
      }
      return true;
    }

    strike.clock -= delta;
    if (strike.clock <= 0) {
      strike.eruptsLeft -= 1;
      strike.ringActive = true;
      strike.ringRadius = 0;
      strike.hitIds = new Set();
    }
    return true;
  }

  // 孢潮蔓延: a poisoned enemy seeds the nearest clean neighbour, at a reduced stack count
  // so the contagion thins out instead of blanketing the whole field.
  spreadSporePoison(source) {
    if (!source || !(source.sporeStacks > 0)) return;
    let infected = 0;
    for (const enemy of this.enemies) {
      if (infected >= source.sporeBloom) break;
      if (enemy.id === source.id || enemy.isSoul) continue;
      if (enemy.sporeStacks > 0) continue;
      if (Math.hypot(enemy.x - source.x, enemy.y - source.y) > SPORE_CONTAGION_RANGE) continue;
      this.applySporePoison(enemy, 1, source.sporeTickDamage * 0.7, source.sporeBloom);
      infected += 1;
      // Poison green rather than the cup's olive, so contagion reads as venom spreading.
      this.spawnSkillEffect({
        kind: "sporeSpread",
        x: source.x,
        y: source.y,
        targetX: enemy.x,
        targetY: enemy.y,
        radius: 16,
        duration: 0.3,
        color: SPORE_CONTAGION_COLOR,
        accent: SPORE_CONTAGION_ACCENT,
      });
    }
  }

  // 孢潮蔓延: a poisoned body pops into a short-lived cup that fires one more ring.
  burstSporeCorpse(enemy) {
    const bloom = enemy.sporeBloom || 0;
    if (bloom <= 0) return;
    this.strikes.push({
      id: crypto.randomUUID(),
      kind: "sporeGeyser",
      sourceSkillId: "sporeTeacupMine",
      x: enemy.x,
      y: enemy.y,
      radius: 110 + bloom * 26,
      damage: enemy.sporeTickDamage * 6 * bloom,
      eruptsLeft: 0,
      interval: 1,
      clock: 0.12,
      ringRadius: 0,
      ringActive: false,
      hitIds: new Set(),
      focusLevel: 0,
      // Corpse cups don't re-apply contagion, or one poisoned pack would chain forever.
      bloomLevel: 0,
      // Venom green: this ring comes from the contagion, not from a planted cup.
      color: SPORE_CONTAGION_COLOR,
    });
  }

  // ── 郁金雷网: plant rods; the damage lives on the arcs between them ──
  castTulipGrid(state, stats) {
    const skillId = "tulipThunder";
    const { focus, tempo } = this.getAdvancedExclusiveLevels(skillId, state);
    const overloadLevel = state?.exclusives?.tulipThunderField || 0;
    const color = definitionColor(skillId);
    const wanted = stats.count + this.getSummonCountBonus(skillId) + (overloadLevel > 0 ? 1 : 0);
    const totalCount = Math.min(wanted, Math.max(0, TULIP_ROD_MAX_LIVE - this.tulipRods.length));
    if (totalCount <= 0) return;

    // Rods are planted on the crowd, because a rod with no neighbour is worthless.
    const anchors = this.findNearestEnemies(this.player.x, this.player.y, totalCount);
    for (let index = 0; index < totalCount; index += 1) {
      const anchor = anchors[index] || null;
      const spotX = anchor ? anchor.x : this.player.x + randomBetween(-110, 110);
      const spotY = anchor ? anchor.y : this.player.y + randomBetween(-110, 110);
      this.tulipRods.push({
        id: crypto.randomUUID(),
        sourceSkillId: skillId,
        x: clamp(spotX, 28, ARENA.width - 28),
        y: clamp(spotY, 28, ARENA.height - 28),
        radius: 15,
        duration: stats.duration + tempo * 0.9,
        linkRange: stats.linkRange * this.player.rangeMultiplier * (1 + focus * 0.12),
        damage: this.rollDamage(stats.damage),
        tickInterval: stats.tickInterval,
        tickClock: randomBetween(0, stats.tickInterval),
        overloadLevel,
        charge: 0,
        bloom: 0,
        color,
      });
    }
  }

  // One pass over every rod: age them out, then damage along each arc. Arcs are shared
  // between two rods, so the pairwise loop runs once per unordered pair.
  updateTulipGrid(delta) {
    if (this.tulipRods.length === 0) return;
    const alive = [];
    for (const rod of this.tulipRods) {
      rod.duration -= delta;
      rod.tickClock -= delta;
      if (rod.bloom > 0) rod.bloom = Math.max(0, rod.bloom - delta);
      if (rod.duration > 0) alive.push(rod);
    }
    this.tulipRods = alive;

    for (let i = 0; i < alive.length; i += 1) {
      const a = alive[i];
      if (a.tickClock > 0) continue;
      a.tickClock += a.tickInterval;
      for (let j = i + 1; j < alive.length; j += 1) {
        const b = alive[j];
        const span = Math.hypot(b.x - a.x, b.y - a.y);
        if (span > Math.min(a.linkRange, b.linkRange)) continue;
        // Anything standing on the segment between the two rods gets zapped.
        for (const enemy of this.enemies) {
          if (enemy.isSoul) continue;
          if (pointToSegmentDistance(enemy.x, enemy.y, a.x, a.y, b.x, b.y) > enemy.radius + 14) continue;
          this.damageEnemy(enemy, a.damage, a);
          enemy.slowTimer = Math.max(enemy.slowTimer, 0.4);
          if (a.overloadLevel > 0) {
            // 雷池过载: every zap charges both endpoints toward a discharge.
            a.charge += 1;
            b.charge += 1;
          }
        }
        this.spawnSkillEffect({
          kind: "tulipArc",
          x: a.x,
          y: a.y,
          targetX: b.x,
          targetY: b.y,
          radius: 10,
          duration: a.tickInterval * 0.8,
          color: a.color,
          accent: "#fff0d8",
        });
      }
    }

    // Discharge any rod that filled up.
    for (const rod of alive) {
      if (rod.overloadLevel <= 0 || rod.charge < TULIP_OVERLOAD_CHARGE) continue;
      rod.charge = 0;
      rod.bloom = 0.4;
      const radius = 86 + rod.overloadLevel * 26;
      this.spawnSkillEffect({
        kind: "tulipOverload",
        x: rod.x,
        y: rod.y,
        radius,
        duration: 0.36,
        color: rod.color,
        accent: "#ffffff",
      });
      for (const enemy of this.enemies) {
        if (circleDistance(rod, enemy) <= radius + enemy.radius) {
          this.damageEnemy(enemy, rod.damage * (1.6 + rod.overloadLevel * 0.5), rod);
          enemy.slowTimer = Math.max(enemy.slowTimer, 0.9);
        }
      }
    }
  }

  // ── 剪刃藤蔓: blades that grow from the caster, open wide, then snap shut ──
  // The pivot is the player, not a target. Rooting it on an enemy was wrong twice over:
  // vines growing out of a bug makes no sense, and because the wedge opened *away* from
  // the player while every enemy walks *toward* the player, targets reliably stepped
  // behind the blades before they closed and the skill hit almost nothing.
  castScissorSnap(state, stats) {
    const skillId = "scissorVine";
    const { focus, tempo } = this.getAdvancedExclusiveLevels(skillId, state);
    const crossLevel = state?.exclusives?.scissorVineCross || 0;
    const target = this.findNearestEnemy(this.player.x, this.player.y);
    // Aim the first pair at the crowd; extra pairs fan around the player so a high-level
    // cast covers several approach lanes instead of stacking on one.
    const baseFacing = target
      ? Math.atan2(target.y - this.player.y, target.x - this.player.x)
      : randomBetween(0, Math.PI * 2);
    const totalCount = stats.count;

    for (let index = 0; index < totalCount; index += 1) {
      this.strikes.push({
        id: crypto.randomUUID(),
        kind: "scissorSnap",
        sourceSkillId: skillId,
        // Seeded from the caster and re-synced every frame, so the blades stay attached
        // to the character even while they keep moving.
        x: this.player.x,
        y: this.player.y,
        facing: baseFacing + (Math.PI * 2 * index) / Math.max(1, totalCount),
        spread: 1.15,
        armLength: stats.armLength * this.player.rangeMultiplier * (1 + focus * 0.12),
        closeTime: Math.max(0.26, stats.closeTime - tempo * 0.06),
        elapsed: 0,
        damage: this.rollDamage(stats.damage),
        crossLevel,
        // 交叉裂创 buys a second snip, but only if the first one was worth it.
        snipsLeft: crossLevel,
        bleedStacks: 0,
        radius: stats.armLength,
        color: definitionColor(skillId),
      });
    }
  }

  updateScissorSnap(strike, delta) {
    // Re-anchor on the caster every frame: the vines are rooted in the character, so they
    // travel with them instead of being left behind at the cast position.
    strike.x = this.player.x;
    strike.y = this.player.y;
    strike.elapsed += delta;
    const t = Math.min(1, strike.elapsed / strike.closeTime);
    if (t < 1) {
      return true;
    }

    // Closed. Everything inside the swept wedge is cut and squeezed into the cut line.
    const caught = [];
    for (const enemy of this.enemies) {
      if (enemy.isSoul) continue;
      const dx = enemy.x - strike.x;
      const dy = enemy.y - strike.y;
      const distance = Math.hypot(dx, dy);
      if (distance > strike.armLength + enemy.radius) continue;
      // The wedge the blades swept: within the opening half-angle of the facing line.
      let offset = Math.atan2(dy, dx) - strike.facing;
      while (offset > Math.PI) offset -= Math.PI * 2;
      while (offset < -Math.PI) offset += Math.PI * 2;
      if (Math.abs(offset) > strike.spread) continue;
      caught.push(enemy);
    }

    strike.bleedStacks += 1;
    const axisX = Math.cos(strike.facing);
    const axisY = Math.sin(strike.facing);
    for (const enemy of caught) {
      this.damageEnemy(enemy, strike.damage, strike);
      // Squeezed onto the blade line rather than toward the pivot. Now that the pivot is
      // the player, pulling inward would drag the whole catch onto the character.
      const dx = enemy.x - strike.x;
      const dy = enemy.y - strike.y;
      // Perpendicular component: how far off the cut line the body sits.
      const side = dx * -axisY + dy * axisX;
      if (Math.abs(side) > 1) {
        const direction = side > 0 ? -1 : 1;
        this.applyKnockback(enemy, -axisY * direction, axisX * direction, Math.min(SCISSOR_PULL, Math.abs(side)));
      }
      if (strike.crossLevel > 0) {
        enemy.burnTimer = Math.max(enemy.burnTimer, SCISSOR_BLEED_SECONDS);
        enemy.burnDamage = Math.max(
          enemy.burnDamage,
          strike.damage * 0.1 * strike.crossLevel * strike.bleedStacks,
        );
      }
    }

    this.spawnSkillEffect({
      kind: "scissorClose",
      x: strike.x,
      y: strike.y,
      radius: strike.armLength,
      facing: strike.facing,
      duration: 0.22,
      color: strike.color,
      accent: "#ffe4e6",
    });
    this.addScreenShake(caught.length > 0 ? 5 : 2);

    // 交叉裂创: a cut that caught a crowd is worth repeating immediately.
    if (strike.snipsLeft > 0 && caught.length >= 2) {
      strike.snipsLeft -= 1;
      strike.elapsed = 0;
      strike.closeTime *= 0.7;
      return true;
    }
    return false;
  }

  // ── 蜜弹爆溅: a lobbed glob that leaves a merging, near-rooting mire ──
  castHoneyMire(state, stats) {
    const skillId = "honeyBomb";
    const { focus, tempo } = this.getAdvancedExclusiveLevels(skillId, state);
    const mireLevel = state?.exclusives?.honeyBombMire || 0;
    const target = this.findNearestEnemy(this.player.x, this.player.y);
    if (!target) return;
    const totalCount = stats.count + this.getProjectileCountBonus(skillId);
    const assignedTargets = totalCount > 1 ? this.findNearestEnemies(this.player.x, this.player.y, totalCount) : [];
    for (let index = 0; index < totalCount; index += 1) {
      const aim = this.getProjectileAim(target, index, totalCount, 0.2, assignedTargets);
      if (!aim) continue;
      const speed = stats.speed * this.player.projectileSpeedMultiplier;
      this.projectiles.push({
        id: crypto.randomUUID(),
        skillId,
        sourceSkillId: skillId,
        x: this.player.x,
        y: this.player.y,
        vx: aim.direction.x * speed,
        vy: aim.direction.y * speed,
        speed,
        radius: stats.size * this.player.projectileSizeMultiplier,
        damage: this.rollDamage(stats.damage),
        splash: stats.splash * this.player.rangeMultiplier * (1 + focus * 0.12),
        maxDistance: stats.range * this.player.rangeMultiplier,
        distanceTravelled: 0,
        color: definitionColor(skillId),
        advancedBomb: true,
        honeyGlob: true,
        mireRadius: stats.mireRadius * this.player.rangeMultiplier * (1 + focus * 0.14),
        mireDuration: stats.mireDuration + tempo * 0.7,
        mireLevel,
        slowLevel: 1,
        recentHits: {},
      });
    }
  }

  // Pools merge instead of stacking, so repeated casts build one wide swamp. That is the
  // whole point of the skill: terrain you shape over time.
  spawnHoneyMire(x, y, radius, duration, mireLevel, damage) {
    const existing = this.fields.find(
      (field) =>
        field.honeyMire &&
        Math.hypot(field.x - x, field.y - y) <= (field.radius + radius) * HONEY_MERGE_RATIO,
    );
    if (existing) {
      // Absorb: the merged pool is bigger, longer-lived and keeps the stronger signature.
      const merged = Math.min(HONEY_MERGE_MAX_RADIUS, Math.sqrt(existing.radius ** 2 + radius ** 2));
      existing.x = (existing.x + x) / 2;
      existing.y = (existing.y + y) / 2;
      existing.radius = merged;
      existing.maxRadius = merged;
      existing.duration = Math.max(existing.duration, duration) + 0.6;
      existing.mireLevel = Math.max(existing.mireLevel || 0, mireLevel);
      existing.damage = Math.max(existing.damage, damage);
      return existing;
    }
    this.spawnField({
      sourceSkillId: "honeyBomb",
      x,
      y,
      radius,
      duration,
      tickInterval: 0.4,
      damage,
      slowLevel: 0,
      healLevel: 0,
      burnLevel: 0,
      color: "rgba(240, 185, 95, 0.26)",
      edgeColor: "rgba(255, 228, 150, 0.9)",
    });
    const field = this.fields[this.fields.length - 1];
    field.honeyMire = true;
    field.mireLevel = mireLevel;
    return field;
  }

  // ── 琥珀齿轮: a gear that embeds where it lands and grinds toward the crowd ──
  castAmberGear(state, stats) {
    const skillId = "amberGearBurst";
    const { focus, tempo } = this.getAdvancedExclusiveLevels(skillId, state);
    const sawLevel = state?.exclusives?.amberGearBurstSaw || 0;
    const target = this.findNearestEnemy(this.player.x, this.player.y);
    if (!target) return;
    const wanted = stats.count + this.getProjectileCountBonus(skillId);
    const totalCount = Math.min(wanted, Math.max(0, GEAR_MAX_LIVE - this.gears.length));
    if (totalCount <= 0) return;
    const assignedTargets = totalCount > 1 ? this.findNearestEnemies(this.player.x, this.player.y, totalCount) : [];
    for (let index = 0; index < totalCount; index += 1) {
      const aim = this.getProjectileAim(target, index, totalCount, 0.24, assignedTargets);
      if (!aim) continue;
      const speed = stats.speed * this.player.projectileSpeedMultiplier;
      this.gears.push({
        id: crypto.randomUUID(),
        sourceSkillId: skillId,
        x: this.player.x,
        y: this.player.y,
        vx: aim.direction.x * speed,
        vy: aim.direction.y * speed,
        radius: stats.size * this.player.projectileSizeMultiplier * (1 + focus * 0.1 + sawLevel * 0.08),
        damage: this.rollDamage(stats.damage),
        // Flight phase first; it embeds once it has covered its range.
        flying: true,
        travel: 0,
        maxTravel: stats.range * this.player.rangeMultiplier,
        duration: stats.duration + tempo * 0.8,
        driftSpeed: stats.driftSpeed * (1 + sawLevel * 0.35),
        grindInterval: stats.grindInterval,
        grindClock: 0,
        sawLevel,
        toothClock: GEAR_TOOTH_INTERVAL,
        spin: 0,
        hitCooldowns: {},
        color: definitionColor(skillId),
      });
    }
  }

  updateGears(delta) {
    if (this.gears.length === 0) return;
    const alive = [];
    for (const gear of this.gears) {
      gear.spin += delta * (gear.flying ? 16 : 9 + gear.sawLevel * 4);
      for (const key of Object.keys(gear.hitCooldowns)) {
        gear.hitCooldowns[key] -= delta;
        if (gear.hitCooldowns[key] <= 0) delete gear.hitCooldowns[key];
      }

      if (gear.flying) {
        const step = Math.hypot(gear.vx * delta, gear.vy * delta);
        gear.x = clamp(gear.x + gear.vx * delta, gear.radius, ARENA.width - gear.radius);
        gear.y = clamp(gear.y + gear.vy * delta, gear.radius, ARENA.height - gear.radius);
        gear.travel += step;
        if (gear.travel >= gear.maxTravel) {
          // Embed: from here on it is a slow grinder, not a projectile.
          gear.flying = false;
          this.spawnSkillEffect({
            kind: "gearEmbed",
            x: gear.x,
            y: gear.y,
            radius: gear.radius * 1.8,
            duration: 0.28,
            color: gear.color,
            accent: "#fff0cf",
          });
        }
      } else {
        gear.duration -= delta;
        // Grind toward whatever is nearest; this is what keeps it relevant after landing.
        const prey = this.findNearestEnemy(gear.x, gear.y);
        if (prey) {
          const direction = this.getDirectionVector(prey.x - gear.x, prey.y - gear.y);
          gear.x = clamp(gear.x + direction.x * gear.driftSpeed * delta, gear.radius, ARENA.width - gear.radius);
          gear.y = clamp(gear.y + direction.y * gear.driftSpeed * delta, gear.radius, ARENA.height - gear.radius);
        }
        // 嵌地锯盘: fling saw teeth while it spins.
        if (gear.sawLevel > 0) {
          gear.toothClock -= delta;
          if (gear.toothClock <= 0) {
            gear.toothClock = GEAR_TOOTH_INTERVAL / gear.sawLevel;
            this.flingGearTeeth(gear);
          }
        }
        if (gear.duration <= 0) {
          this.spawnSkillEffect({
            kind: "gearEmbed",
            x: gear.x,
            y: gear.y,
            radius: gear.radius * 2.2,
            duration: 0.3,
            color: gear.color,
            accent: "#fff0cf",
          });
          continue;
        }
      }

      // Contact grinding, on a per-enemy cooldown so a gear can't shred in one frame.
      gear.grindClock -= delta;
      if (gear.grindClock <= 0) {
        gear.grindClock = gear.grindInterval;
        for (const enemy of this.enemies) {
          if (gear.hitCooldowns[enemy.id] > 0) continue;
          if (circleDistance(gear, enemy) > gear.radius + enemy.radius) continue;
          gear.hitCooldowns[enemy.id] = gear.grindInterval * 1.5;
          this.damageEnemy(enemy, gear.damage, gear);
          enemy.slowTimer = Math.max(enemy.slowTimer, 0.3);
        }
      }

      alive.push(gear);
    }
    this.gears = alive;
  }

  flingGearTeeth(gear) {
    const teeth = 3 + gear.sawLevel;
    for (let index = 0; index < teeth; index += 1) {
      const angle = gear.spin + (Math.PI * 2 * index) / teeth;
      const speed = 300;
      this.projectiles.push({
        id: crypto.randomUUID(),
        skillId: "amberGearTooth",
        sourceSkillId: "amberGearBurst",
        x: gear.x,
        y: gear.y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        speed,
        radius: Math.max(5, gear.radius * 0.3),
        damage: gear.damage * 0.5,
        pierce: 1,
        maxDistance: 150 + gear.sawLevel * 50,
        distanceTravelled: 0,
        color: gear.color,
        recentHits: {},
      });
    }
  }

  // ── 大棱镜彗星: a huge impact that leaves the core behind as a beam turret ──
  castPrismMeteor(state, stats) {
    const skillId = "grandPrismMeteor";
    const { focus, tempo } = this.getAdvancedExclusiveLevels(skillId, state);
    const shatterLevel = state?.exclusives?.grandPrismMeteorShatter || 0;
    const totalCount = stats.count;
    const anchors = this.findNearestEnemies(this.player.x, this.player.y, totalCount);
    for (let index = 0; index < totalCount; index += 1) {
      const anchor = anchors[index] || null;
      const targetX = clamp(anchor ? anchor.x : this.player.x + randomBetween(-120, 120), 30, ARENA.width - 30);
      const targetY = clamp(anchor ? anchor.y : this.player.y + randomBetween(-120, 120), 30, ARENA.height - 30);
      this.meteors.push({
        id: crypto.randomUUID(),
        sourceSkillId: skillId,
        startX: targetX + randomBetween(-240, 240),
        startY: targetY - (320 + randomBetween(60, 180)),
        targetX,
        targetY,
        radius: stats.radius * this.player.rangeMultiplier,
        damage: this.rollDamage(stats.damage),
        fallTime: Math.max(0.35, stats.fallTime - tempo * 0.05),
        progress: 0,
        spin: randomBetween(-2.4, 2.4),
        scorchLevel: 0,
        shardLevel: 0,
        bloom: null,
        vulnLevel: 0,
        slowLevel: 0,
        pollenLevel: 0,
        // The core survives the impact and keeps firing.
        prismTurret: {
          duration: stats.duration + tempo * 0.6,
          beamInterval: Math.max(0.2, stats.beamInterval - tempo * 0.03),
          beamDamage: this.rollDamage(stats.beamDamage * (1 + focus * 0.16)),
          beams: 1 + shatterLevel,
          shatterLevel,
          range: stats.radius * this.player.rangeMultiplier * 4.2,
        },
        color: definitionColor(skillId),
      });
    }
  }

  plantPrismTurret(meteor) {
    const config = meteor.prismTurret;
    this.beacons.push({
      id: crypto.randomUUID(),
      kind: "prismTurret",
      sourceSkillId: "grandPrismMeteor",
      x: meteor.targetX,
      y: meteor.targetY,
      radius: 22,
      duration: config.duration,
      shotInterval: config.beamInterval,
      shotClock: config.beamInterval * 0.5,
      pulse: 0,
      damage: config.beamDamage,
      beams: config.beams,
      shatterLevel: config.shatterLevel,
      range: config.range,
      chainLevel: 0,
      wardLevel: 0,
      color: meteor.color || "#72cbff",
    });
  }

  // ── 种脉共鸣: a ring whose every victim relays a ring of its own ──
  castSeedResonance(state, stats) {
    const skillId = "seedvaultPulse";
    const { focus, tempo } = this.getAdvancedExclusiveLevels(skillId, state);
    const parasiteLevel = state?.exclusives?.seedvaultPulseParasite || 0;
    this.spawnResonanceRing({
      x: this.player.x,
      y: this.player.y,
      maxRadius: stats.radius * this.player.rangeMultiplier * (1 + focus * 0.1),
      growth: stats.growth * (1 + tempo * 0.12),
      damage: this.rollDamage(stats.damage),
      // 寄生芽孢 buys an extra relay generation on top of the base depth.
      depth: stats.relayDepth + parasiteLevel,
      relayScale: stats.relayScale,
      parasiteLevel,
      color: definitionColor(skillId),
    });
  }

  spawnResonanceRing(config) {
    // Hard ceiling on live rings: a dense field is meant to cascade spectacularly, not
    // to spawn rings faster than they can retire.
    if (this.pulses.length >= RESONANCE_MAX_RINGS) {
      return;
    }
    this.pulses.push({
      id: crypto.randomUUID(),
      sourceSkillId: "seedvaultPulse",
      x: config.x,
      y: config.y,
      radius: 0,
      maxRadius: config.maxRadius,
      growth: config.growth,
      damage: config.damage,
      healLevel: 0,
      scorchLevel: 0,
      delay: config.delay || 0,
      hitSet: new Set(),
      // Resonance bookkeeping.
      resonanceDepth: config.depth,
      relayScale: config.relayScale,
      parasiteLevel: config.parasiteLevel || 0,
      color: config.color,
    });
  }

  // Called from updatePulses when a resonance ring sweeps an enemy: that enemy becomes a
  // relay and emits its own smaller ring.
  relayResonance(pulse, enemy) {
    if (!(pulse.resonanceDepth > 0)) {
      return;
    }
    if (pulse.parasiteLevel > 0) {
      // 寄生芽孢: the node is seeded, bleeding life back to the caster over time.
      enemy.burnTimer = Math.max(enemy.burnTimer, 2.4 + pulse.parasiteLevel * 0.8);
      enemy.burnDamage = Math.max(enemy.burnDamage, pulse.damage * 0.12 * pulse.parasiteLevel);
      this.player.health = Math.min(this.player.maxHealth, this.player.health + 0.6 * pulse.parasiteLevel);
    }
    this.spawnResonanceRing({
      x: enemy.x,
      y: enemy.y,
      maxRadius: pulse.maxRadius * pulse.relayScale,
      growth: pulse.growth,
      damage: pulse.damage * pulse.relayScale,
      depth: pulse.resonanceDepth - 1,
      relayScale: pulse.relayScale,
      parasiteLevel: pulse.parasiteLevel,
      // A beat of delay so the chain reads as a cascade rather than one big flash.
      delay: RESONANCE_RELAY_DELAY,
      color: pulse.color,
    });
    this.spawnSkillEffect({
      kind: "resonanceNode",
      x: enemy.x,
      y: enemy.y,
      radius: enemy.radius * 1.9,
      duration: 0.3,
      color: pulse.color || "#badb69",
      accent: "#f2ffcf",
    });
  }

  // ── 皇庭威仪: an aura that converts being surrounded into damage ──
  castRoyalCourt(state, stats) {
    const skillId = "royalBudPulse";
    const { focus, tempo } = this.getAdvancedExclusiveLevels(skillId, state);
    const graceLevel = state?.exclusives?.royalBudPulseGrace || 0;
    const radius = stats.radius * this.player.rangeMultiplier * (1 + focus * 0.08);

    // Opening flourish, so the cast still reads as a pulse.
    this.pulses.push({
      id: crypto.randomUUID(),
      sourceSkillId: skillId,
      x: this.player.x,
      y: this.player.y,
      radius: 0,
      maxRadius: radius,
      growth: stats.growth,
      damage: this.rollDamage(stats.damage),
      healLevel: 0,
      scorchLevel: 0,
      delay: 0,
      hitSet: new Set(),
      color: definitionColor(skillId),
    });

    // The court itself lives on the player, not in the world: it follows them around.
    this.royalCourt = {
      radius,
      duration: stats.courtDuration + tempo * 0.8,
      tickInterval: stats.tickInterval,
      tickClock: stats.tickInterval,
      damage: this.rollDamage(stats.damage) * 0.5,
      majestyPerStack: stats.majestyPerStack * (1 + focus * 0.22),
      majestyCap: stats.majestyCap,
      graceLevel,
      color: definitionColor(skillId),
      pulse: 0,
    };
  }

  updateRoyalCourt(delta) {
    const court = this.royalCourt;
    if (!court) {
      this.player.majestyStacks = 0;
      this.player.majestyMultiplier = 1;
      return;
    }

    court.duration -= delta;
    court.pulse += delta * 2.4;
    if (court.duration <= 0) {
      this.royalCourt = null;
      this.player.majestyStacks = 0;
      this.player.majestyMultiplier = 1;
      return;
    }

    // Majesty is recomputed from the live crowd every frame, so it rises and falls with
    // how surrounded the player actually is rather than being a one-shot stack count.
    let crowd = 0;
    for (const enemy of this.enemies) {
      if (enemy.isSoul) continue;
      if (circleDistance(this.player, enemy) <= court.radius + enemy.radius) {
        crowd += 1;
      }
    }
    const stacks = Math.min(court.majestyCap, crowd);
    this.player.majestyStacks = stacks;
    this.player.majestyMultiplier = 1 + stacks * court.majestyPerStack;
    // 御苑回春: the crown also sustains you while the court is crowded.
    if (court.graceLevel > 0 && stacks > 0) {
      this.player.health = Math.min(
        this.player.maxHealth,
        this.player.health + stacks * 0.22 * court.graceLevel * delta,
      );
    }

    court.tickClock -= delta;
    if (court.tickClock <= 0) {
      court.tickClock += court.tickInterval;
      for (const enemy of this.enemies) {
        if (enemy.isSoul) continue;
        if (circleDistance(this.player, enemy) > court.radius + enemy.radius) continue;
        this.damageEnemy(enemy, court.damage, { sourceSkillId: "royalBudPulse" });
      }
    }
  }

  // 御苑回春: killing inside the court buys more court.
  extendRoyalCourt() {
    const court = this.royalCourt;
    if (!court || court.graceLevel <= 0) {
      return;
    }
    court.duration = Math.min(court.duration + 0.45 * court.graceLevel, ROYAL_COURT_MAX_DURATION);
  }

  // ── 蓝焰燎原: light a seed patch and let the fire make its own decisions ──
  castWildfire(state, stats) {
    const skillId = "blueflameGarden";
    const { focus, tempo } = this.getAdvancedExclusiveLevels(skillId, state);
    const infernoLevel = state?.exclusives?.blueflameGardenInferno || 0;
    const totalCount = stats.count + this.getSummonCountBonus(skillId);
    const anchors = this.findNearestEnemies(this.player.x, this.player.y, totalCount);
    for (let index = 0; index < totalCount; index += 1) {
      const anchor = anchors[index] || null;
      const x = anchor ? anchor.x : this.player.x + randomBetween(-90, 90);
      const y = anchor ? anchor.y : this.player.y + randomBetween(-90, 90);
      this.igniteFlame({
        x,
        y,
        radius: stats.radius * this.player.rangeMultiplier * (1 + focus * 0.12),
        fuel: stats.fuel + tempo * 0.6,
        damage: this.rollDamage(stats.damage),
        tickInterval: stats.tickInterval,
        spreadInterval: Math.max(0.35, stats.spreadInterval - tempo * 0.1),
        infernoLevel,
        seed: true,
      });
    }
  }

  // Create one patch, unless the spot is already well alight or we're at the cap.
  igniteFlame(config) {
    if (this.flames.length >= FLAME_MAX_PATCHES) return null;
    const x = clamp(config.x, 20, ARENA.width - 20);
    const y = clamp(config.y, 20, ARENA.height - 20);
    if (!config.seed) {
      // Don't pile patches on top of each other; that would just stack damage in place
      // instead of covering ground, which is the opposite of what this skill is for.
      const crowded = this.flames.some(
        (flame) => Math.hypot(flame.x - x, flame.y - y) < (flame.radius + config.radius) * FLAME_CROWD_RATIO,
      );
      if (crowded) return null;
    }
    const flame = {
      id: crypto.randomUUID(),
      sourceSkillId: "blueflameGarden",
      x,
      y,
      radius: config.radius,
      fuel: config.fuel,
      maxFuel: config.fuel,
      damage: config.damage,
      tickInterval: config.tickInterval,
      // Stagger the first tick so a big fire doesn't pulse the whole field in one frame.
      tickClock: Math.random() * config.tickInterval,
      spreadInterval: config.spreadInterval,
      spreadClock: config.spreadInterval * (config.seed ? 0.5 : 1),
      infernoLevel: config.infernoLevel || 0,
      flicker: Math.random() * Math.PI * 2,
      color: definitionColor("blueflameGarden"),
    };
    this.flames.push(flame);
    return flame;
  }

  updateWildfire(delta) {
    if (this.flames.length === 0) return;
    const alive = [];
    const seeded = [];

    for (const flame of this.flames) {
      flame.fuel -= delta;
      flame.flicker += delta * 4.2;
      if (flame.fuel <= 0) {
        this.spawnSkillEffect({
          kind: "flameDie",
          x: flame.x,
          y: flame.y,
          radius: flame.radius,
          duration: 0.32,
          color: flame.color,
          accent: "#dfe6ff",
        });
        continue;
      }

      // Damage + ignite everything standing in it.
      flame.tickClock -= delta;
      if (flame.tickClock <= 0) {
        flame.tickClock += flame.tickInterval;
        for (const enemy of this.enemies) {
          if (enemy.isSoul) continue;
          if (circleDistance(flame, enemy) > flame.radius + enemy.radius) continue;
          this.damageEnemy(enemy, flame.damage, flame);
          // Ignited enemies become carriers. This is how the fire reaches places the
          // spread never would — it rides the horde back into itself.
          enemy.flameTorch = FLAME_TORCH_SECONDS;
          enemy.flameTorchDamage = Math.max(enemy.flameTorchDamage || 0, flame.damage);
          enemy.flameTorchRadius = Math.max(enemy.flameTorchRadius || 0, flame.radius * 0.72);
          enemy.flameTorchInferno = Math.max(enemy.flameTorchInferno || 0, flame.infernoLevel);
        }
      }

      // Spread. Seeding costs fuel, so a fast-spreading fire is a short-lived one unless
      // it is being fed by kills.
      flame.spreadClock -= delta;
      if (flame.spreadClock <= 0 && flame.fuel > FLAME_SPREAD_FUEL_COST) {
        flame.spreadClock += flame.spreadInterval;
        const angle = Math.random() * Math.PI * 2;
        const reach = flame.radius * FLAME_SPREAD_REACH;
        seeded.push({
          x: flame.x + Math.cos(angle) * reach,
          y: flame.y + Math.sin(angle) * reach,
          radius: flame.radius,
          fuel: flame.fuel * FLAME_CHILD_FUEL_RATIO,
          damage: flame.damage,
          tickInterval: flame.tickInterval,
          spreadInterval: flame.spreadInterval,
          infernoLevel: flame.infernoLevel,
        });
        flame.fuel -= FLAME_SPREAD_FUEL_COST;
      }

      alive.push(flame);
    }

    this.flames = alive;
    // Seeded outside the loop so children can't spread again in the same frame.
    for (const child of seeded) {
      this.igniteFlame(child);
    }
  }

  // A torch enemy drops fire behind itself, and with 湛蓝业火 also lights what it touches.
  updateFlameTorch(enemy, delta) {
    enemy.flameTorch = Math.max(0, enemy.flameTorch - delta);
    enemy.flameTorchDropClock = (enemy.flameTorchDropClock || 0) - delta;
    if (enemy.flameTorchDropClock <= 0) {
      enemy.flameTorchDropClock = FLAME_TORCH_DROP_INTERVAL;
      this.igniteFlame({
        x: enemy.x,
        y: enemy.y,
        radius: enemy.flameTorchRadius || 40,
        // Carried fire is short-lived; it is a trail, not a second cast.
        fuel: 1.6 + (enemy.flameTorchInferno || 0) * 0.8,
        damage: enemy.flameTorchDamage || 10,
        tickInterval: 0.4,
        spreadInterval: 1.1,
        infernoLevel: enemy.flameTorchInferno || 0,
      });
    }

    if ((enemy.flameTorchInferno || 0) > 0) {
      for (const other of this.enemies) {
        if (other.id === enemy.id || other.isSoul || other.flameTorch > 0) continue;
        if (circleDistance(enemy, other) > enemy.radius + other.radius + 6) continue;
        other.flameTorch = FLAME_TORCH_SECONDS;
        other.flameTorchDamage = enemy.flameTorchDamage;
        other.flameTorchRadius = enemy.flameTorchRadius;
        other.flameTorchInferno = enemy.flameTorchInferno;
        this.spawnSkillEffect({
          kind: "flameCatch",
          x: other.x,
          y: other.y,
          radius: other.radius * 1.6,
          duration: 0.28,
          color: definitionColor("blueflameGarden"),
          accent: "#ffffff",
        });
        break;
      }
    }

    if (enemy.flameTorch <= 0) {
      enemy.flameTorchDamage = 0;
      enemy.flameTorchRadius = 0;
      enemy.flameTorchInferno = 0;
    }
  }

  // Dying on fire feeds the fire. This is the economy that lets a big blaze sustain itself
  // and is why 湛蓝业火 can tip it into never going out.
  refuelFlamesAround(enemy) {
    const bonus = (enemy.flameTorchInferno || 0) > 0 ? FLAME_KILL_FUEL_INFERNO : FLAME_KILL_FUEL;
    let fed = 0;
    for (const flame of this.flames) {
      if (circleDistance(flame, enemy) > flame.radius * 1.6) continue;
      flame.fuel = Math.min(flame.maxFuel * 1.5, flame.fuel + bonus);
      fed += 1;
      if (fed >= 3) break;
    }
  }

  castFlyingSword(skillId, state, stats) {
    const arrowMode = skillId === "elfArrow";
    const giantLevel = arrowMode ? 0 : state.exclusives.swordGiant || 0;
    const tracking = arrowMode ? (state.exclusives.arrowTracking || 0) > 0 : (state.exclusives.swordTracking || 0) > 0;
    const extraPierce = arrowMode ? state.exclusives.arrowPierce || 0 : state.exclusives.swordPierce || 0;
    const extraVolley = arrowMode ? state.exclusives.arrowVolley || 0 : 0;
    const tailwindLevel = arrowMode ? state.exclusives.arrowTailwind || 0 : 0;
    const burstLevel = arrowMode ? state.exclusives.arrowBurst || 0 : 0;
    const totalCount = stats.count + this.getProjectileCountBonus(skillId) + extraVolley;
    const target = this.findNearestEnemy(this.player.x, this.player.y);
    const assignedTargets = !arrowMode && totalCount > 1 ? this.findNearestEnemies(this.player.x, this.player.y, totalCount) : [];
    const trackingTargets = tracking && totalCount > 1 ? this.findNearestEnemies(this.player.x, this.player.y, totalCount) : [];
    if (!target) {
      return;
    }

    for (let index = 0; index < totalCount; index += 1) {
      const giant = giantLevel > 0 && Math.random() < 0.08 * giantLevel;
      const aim = this.getProjectileAim(target, index, totalCount, arrowMode ? 0.12 : 0.08, assignedTargets);
      if (!aim) {
        continue;
      }

      const { direction, target: assignedTarget } = aim;
      const homingTarget = trackingTargets[index] || assignedTarget || target;
      const speedMultiplier = arrowMode ? 1 + tailwindLevel * 0.12 : giant ? 0.84 : 1;
      const damageMultiplier = arrowMode ? 1 + burstLevel * 0.24 : giant ? 8.5 : 1;
      const speed = stats.speed * this.player.projectileSpeedMultiplier * speedMultiplier;
      const radius = stats.size * this.player.projectileSizeMultiplier * (giant ? 4.5 : 1);
      const range = stats.range * this.player.rangeMultiplier * (arrowMode ? 1 + tailwindLevel * 0.18 : 1);

      this.projectiles.push({
        id: crypto.randomUUID(),
        skillId,
        sourceSkillId: skillId,
        x: this.player.x,
        y: this.player.y,
        vx: direction.x * speed,
        vy: direction.y * speed,
        speed,
        radius,
        damage: this.rollDamage(stats.damage * damageMultiplier),
        pierce: stats.pierce + extraPierce + (giant ? 99 : 0),
        maxDistance: giant ? Number.POSITIVE_INFINITY : range,
        distanceTravelled: 0,
        tracking: tracking && !giant,
        trackingTargetId: tracking && homingTarget ? homingTarget.id : null,
        color: giant ? "#ffcb61" : definitionColor(skillId),
        giant,
        glowColor: arrowMode ? "rgba(143, 223, 255, 0.76)" : state.exclusives.swordGlow > 0 ? state.glowColor || "#ffe58f" : null,
      });
    }
  }

  castSolarPulse(state, stats) {
    const waveBonus = state.exclusives.solarEcho || 0;
    const healLevel = state.exclusives.solarBloom || 0;
    const scorchLevel = state.exclusives.solarScorch || 0;
    const totalWaves = stats.waves + waveBonus;
    for (let waveIndex = 0; waveIndex < totalWaves; waveIndex += 1) {
      this.pulses.push({
        id: crypto.randomUUID(),
        x: this.player.x,
        y: this.player.y,
        radius: 0,
        maxRadius: stats.radius * this.player.rangeMultiplier,
        growth: stats.growth,
        damage: this.rollDamage(stats.damage),
        healLevel,
        scorchLevel,
        delay: waveIndex * 0.18,
        hitSet: new Set(),
        color: definitionColor("solarPulse"),
      });
    }
  }

  castBubbleBurst(state, stats) {
    const target = this.findNearestEnemy(this.player.x, this.player.y);
    if (!target) {
      return;
    }

    const totalCount = stats.count + this.getProjectileCountBonus("bubbleBurst");
    const assignedTargets = totalCount > 1 ? this.findNearestEnemies(this.player.x, this.player.y, totalCount) : [];

    for (let index = 0; index < totalCount; index += 1) {
      const aim = this.getProjectileAim(target, index, totalCount, 0.15, assignedTargets);
      if (!aim) {
        continue;
      }

      const { direction } = aim;
      const giantLevel = state.exclusives.bubbleGiant || 0;
      this.projectiles.push({
        id: crypto.randomUUID(),
        skillId: "bubbleBurst",
        x: this.player.x,
        y: this.player.y,
        vx: direction.x * stats.speed * this.player.projectileSpeedMultiplier,
        vy: direction.y * stats.speed * this.player.projectileSpeedMultiplier,
        speed: stats.speed,
        radius: stats.size * this.player.projectileSizeMultiplier * (1 + giantLevel * 0.35),
        damage: this.rollDamage(stats.damage),
        splash: stats.splash * this.player.rangeMultiplier * (1 + giantLevel * 0.3),
        maxDistance: 320 * this.player.rangeMultiplier,
        distanceTravelled: 0,
        color: definitionColor("bubbleBurst"),
        splitLevel: state.exclusives.bubbleSplit || 0,
        slowLevel: state.exclusives.bubbleSlow || 0,
      });
    }
  }

  castThornVolley(state, stats) {
    const target = this.findNearestEnemy(this.player.x, this.player.y);
    if (!target) {
      return;
    }

    const extraCount = (state.exclusives.thornFork || 0) * 2;
    const totalCount = stats.count + extraCount + this.getProjectileCountBonus("thornVolley");
    const rootLevel = state.exclusives.thornRoot || 0;
    const burstLevel = state.exclusives.thornBurst || 0;

    for (let index = 0; index < totalCount; index += 1) {
      const angleOffset = this.getSpreadAngle(index, totalCount, stats.spread);
      const direction = this.getDirectionToTarget(target, angleOffset);
      const speed = stats.speed * this.player.projectileSpeedMultiplier;
      this.projectiles.push({
        id: crypto.randomUUID(),
        skillId: "thornVolley",
        sourceSkillId: "thornVolley",
        x: this.player.x,
        y: this.player.y,
        vx: direction.x * speed,
        vy: direction.y * speed,
        speed,
        radius: stats.size * this.player.projectileSizeMultiplier,
        damage: this.rollDamage(stats.damage),
        pierce: stats.pierce,
        maxDistance: stats.range * this.player.rangeMultiplier,
        distanceTravelled: 0,
        color: definitionColor("thornVolley"),
        slowLevel: rootLevel,
        burstLevel,
        hasBurst: false,
        recentHits: {},
      });
    }
  }

  castCometPlow(state, stats) {
    const totalCount = stats.count + (state.exclusives.cometPlowCount || 0) + this.getProjectileCountBonus("cometPlow");
    const burnLevel = state.exclusives.cometPlowBurn || 0;
    const novaLevel = state.exclusives.cometPlowNova || 0;
    const target = this.findNearestEnemy(this.player.x, this.player.y);
    const baseAngle = target ? Math.atan2(target.y - this.player.y, target.x - this.player.x) : this.orbitAngle;

    for (let index = 0; index < totalCount; index += 1) {
      const angle = baseAngle + (index - (totalCount - 1) / 2) * 0.15;
      const speed = stats.speed * this.player.projectileSpeedMultiplier;
      this.projectiles.push({
        id: crypto.randomUUID(),
        skillId: "cometPlow",
        sourceSkillId: "cometPlow",
        cometPlow: true,
        x: this.player.x,
        y: this.player.y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        speed,
        radius: stats.radius * this.player.projectileSizeMultiplier,
        damage: this.rollDamage(stats.damage),
        pierce: 999,
        maxDistance: stats.range * this.player.rangeMultiplier,
        distanceTravelled: 0,
        color: definitionColor("cometPlow"),
        burnLevel,
        novaLevel,
        recentHits: {},
        trailClock: 0,
        trailInterval: 0.22,
      });
    }
  }

  castDewGarden(state, stats) {
    const spreadLevel = state.exclusives.dewSpread || 0;
    const totalCount = stats.count + spreadLevel + this.getSummonCountBonus("dewGarden");
    const chillLevel = state.exclusives.dewChill || 0;
    const mendLevel = state.exclusives.dewMend || 0;
    const anchors = this.findNearestEnemies(this.player.x, this.player.y, totalCount);
    const hasAnchors = anchors.length > 0;

    for (let index = 0; index < totalCount; index += 1) {
      const anchorCount = Math.max(1, anchors.length);
      const anchor = anchors[index % anchorCount] || this.player;
      const ringAngle = (Math.PI * 2 * index) / Math.max(1, totalCount);
      const ringDistance = hasAnchors
        ? totalCount > anchors.length
          ? 30 + 14 * Math.floor(index / anchorCount)
          : 0
        : totalCount > 1
          ? 42
          : 0;
      this.spawnField({
        sourceSkillId: "dewGarden",
        x: anchor.x + Math.cos(ringAngle) * ringDistance,
        y: anchor.y + Math.sin(ringAngle) * ringDistance,
        radius: stats.radius * this.player.rangeMultiplier,
        duration: stats.duration,
        tickInterval: stats.tickInterval,
        damage: this.rollDamage(stats.damage),
        slowLevel: 1 + chillLevel,
        healLevel: mendLevel,
        burnLevel: 0,
        color: "rgba(111, 217, 199, 0.22)",
        edgeColor: "rgba(207, 255, 245, 0.82)",
      });
    }
  }

  updateThunderSprites(delta) {
    const state = this.skillStates.thunderSprite;
    if (!state) {
      this.companions = [];
      return;
    }

    const definition = getSkillDefinition("thunderSprite");
    if (!definition) {
      return;
    }
    const stats = definition.statsByLevel[state.level - 1];
    if (!stats) {
      return;
    }
    const count = stats.count + (state.exclusives.thunderSpriteCount || 0) + this.getSummonCountBonus("thunderSprite");
    const chainLevel = state.exclusives.thunderSpriteChain || 0;
    const burstLevel = state.exclusives.thunderSpriteBurst || 0;

    while (this.companions.length < count) {
      const index = this.companions.length;
      this.companions.push({
        id: crypto.randomUUID(),
        sourceSkillId: "thunderSprite",
        orbitAngle: (Math.PI * 2 * index) / Math.max(1, count),
        x: this.player.x,
        y: this.player.y,
        cooldown: 0.4 + index * 0.22,
        zapCount: 0,
        color: definitionColor("thunderSprite"),
      });
    }
    if (this.companions.length > count) {
      this.companions.length = count;
    }

    for (let index = 0; index < this.companions.length; index += 1) {
      const companion = this.companions[index];
      companion.orbitAngle += delta * (0.85 + index * 0.06);
      const targetX = this.player.x + Math.cos(companion.orbitAngle) * (46 + index * 14);
      const targetY = this.player.y + Math.sin(companion.orbitAngle) * (46 + index * 14);
      companion.x += (targetX - companion.x) * Math.min(1, delta * 5);
      companion.y += (targetY - companion.y) * Math.min(1, delta * 5);

      companion.cooldown -= delta;
      if (companion.cooldown > 0) {
        continue;
      }
      companion.cooldown = stats.cooldown * this.player.cooldownScale;

      const target = this.findNearestEnemy(companion.x, companion.y);
      if (!target) {
        continue;
      }
      if (Math.hypot(target.x - companion.x, target.y - companion.y) > stats.range * this.player.rangeMultiplier + target.radius) {
        continue;
      }

      const damage = this.rollDamage(stats.damage);
      const hitIds = new Set([target.id]);
      const thunderSource = {
        sourceSkillId: "thunderSprite",
        castOriginX: companion.x,
        castOriginY: companion.y,
        skillRecord: {
          skillId: "thunderSprite",
          level: state.level,
          exclusives: { ...(state.exclusives || {}) },
          glowColor: null,
          snapshot: this.captureSkillSnapshot(),
        },
        echoDepth: 0,
        echoDamageScale: 1,
      };

      this.damageEnemy(target, damage, thunderSource);
      target.slowTimer = Math.max(target.slowTimer, 0.5 + chainLevel * 0.3);
      this.spawnSkillEffect({
        kind: "thunderArc",
        x: companion.x,
        y: companion.y,
        targetX: target.x,
        targetY: target.y,
        duration: 0.18,
        color: definitionColor("thunderSprite"),
        accent: "#ffffff",
        thickness: 2.6 + chainLevel,
      });

      let previous = { x: target.x, y: target.y };
      let chainDamage = damage;
      for (let hop = 0; hop < stats.chain + chainLevel; hop += 1) {
        const nextTarget = this.findNearestEnemies(previous.x, previous.y, 24).find(
          (enemy) => !hitIds.has(enemy.id) && Math.hypot(enemy.x - previous.x, enemy.y - previous.y) <= 130 + enemy.radius,
        );
        if (!nextTarget) {
          break;
        }
        hitIds.add(nextTarget.id);
        chainDamage *= 0.66;
        this.damageEnemy(nextTarget, chainDamage, thunderSource);
        nextTarget.slowTimer = Math.max(nextTarget.slowTimer, 0.5 + chainLevel * 0.3);
        this.spawnSkillEffect({
          kind: "thunderArc",
          x: previous.x,
          y: previous.y,
          targetX: nextTarget.x,
          targetY: nextTarget.y,
          duration: 0.16,
          color: definitionColor("thunderSprite"),
          accent: "#ffffff",
          thickness: 2.2 + chainLevel,
        });
        previous = { x: nextTarget.x, y: nextTarget.y };
      }

      companion.zapCount += 1;
      const burstEvery = Math.max(4, (stats.burstEvery || 9) - burstLevel * 2);
      if (burstLevel > 0 && companion.zapCount >= burstEvery) {
        companion.zapCount = 0;
        // 蓄雷爆放 detonates on the target, not on the sprite. The sprite orbits the
        // player, so bursting at its own position put the damage where the enemies
        // weren't — it was effectively a self-centred nova on a ranged skill.
        const burstX = previous.x;
        const burstY = previous.y;
        const burstRadius = stats.range * 0.55 * (1 + burstLevel * 0.12);
        this.spawnSkillEffect({
          kind: "thunderBurst",
          x: burstX,
          y: burstY,
          radius: burstRadius,
          duration: 0.3,
          color: definitionColor("thunderSprite"),
          accent: "#ffffff",
        });
        // A visible bolt from the sprite down to the detonation, so the cause is readable.
        this.spawnSkillEffect({
          kind: "thunderArc",
          x: companion.x,
          y: companion.y,
          targetX: burstX,
          targetY: burstY,
          duration: 0.2,
          color: definitionColor("thunderSprite"),
          accent: "#ffffff",
          thickness: 4.2 + burstLevel,
        });
        for (const enemy of this.enemies) {
          if (Math.hypot(enemy.x - burstX, enemy.y - burstY) <= burstRadius + enemy.radius) {
            this.damageEnemy(enemy, damage * (0.55 + burstLevel * 0.18), thunderSource);
          }
        }
      }
    }
  }

  castMushroomMine(state, stats) {
    const totalCount = stats.count + (state.exclusives.mineStock || 0) + this.getSummonCountBonus("mushroomMine");
    const toxicLevel = state.exclusives.mineToxic || 0;
    const burstLevel = state.exclusives.mineBurst || 0;
    const baseAngle = this.orbitAngle + Math.PI / Math.max(1, totalCount);

    for (let index = 0; index < totalCount; index += 1) {
      const angle = baseAngle + (Math.PI * 2 * index) / Math.max(1, totalCount);
      const distance = 42 + (index % 2) * 18;
      this.mines.push({
        id: crypto.randomUUID(),
        x: clamp(this.player.x + Math.cos(angle) * distance, 24, ARENA.width - 24),
        y: clamp(this.player.y + Math.sin(angle) * distance, 24, ARENA.height - 24),
        radius: 13,
        explosionRadius: stats.radius * this.player.rangeMultiplier * (1 + burstLevel * 0.18),
        damage: this.rollDamage(stats.damage * (1 + burstLevel * 0.08)),
        armTime: stats.armTime,
        duration: stats.duration,
        toxicLevel,
        burstLevel,
      });
    }
  }

  castVineSnare(state, stats) {
    const totalCount = stats.count + (state.exclusives.vineCount || 0) * 2;
    const rootLevel = state.exclusives.vineRoot || 0;
    const bloomLevel = state.exclusives.vineBloom || 0;
    const maxRange = stats.range * this.player.rangeMultiplier;
    const targets = this.findNearestEnemies(this.player.x, this.player.y, totalCount * 2)
      .filter((enemy) => circleDistance(enemy, this.player) <= maxRange + enemy.radius)
      .slice(0, totalCount);

    if (targets.length === 0) {
      return;
    }

    for (const target of targets) {
      const damage = this.rollDamage(stats.damage * (1 + rootLevel * 0.12));
      this.damageEnemy(target, damage, "vineSnare");
      target.slowTimer = Math.max(target.slowTimer, stats.root + rootLevel * 0.42);
      this.spawnSkillEffect({
        kind: "vineWhip",
        x: this.player.x,
        y: this.player.y,
        targetX: target.x,
        targetY: target.y,
        duration: 0.18,
        color: definitionColor("vineSnare"),
        accent: "#efffdc",
        thickness: 4 + rootLevel,
      });

      if (bloomLevel > 0) {
        const bloomRadius = stats.bloomRadius * (1 + bloomLevel * 0.18);
        const bloomEchoSource = this.normalizeDamageSource("vineSnare");
        this.spawnSkillEffect({
          kind: "vineBloom",
          x: target.x,
          y: target.y,
          radius: bloomRadius,
          duration: 0.28,
          color: definitionColor("vineSnare"),
          accent: "#fff2da",
        });
        for (const enemy of this.enemies) {
          if (enemy.id === target.id) {
            continue;
          }
          if (circleDistance(enemy, target) <= bloomRadius + enemy.radius) {
            this.damageEnemy(enemy, damage * (0.34 + bloomLevel * 0.12), bloomEchoSource || "vineSnare");
            enemy.slowTimer = Math.max(enemy.slowTimer, 0.4 + bloomLevel * 0.28);
          }
        }
      }
    }
  }

  castRibbonBlade(state, stats) {
    const target = this.findNearestEnemy(this.player.x, this.player.y);
    if (!target) {
      return;
    }

    const totalCount = stats.count + (state.exclusives.ribbonCount || 0) + this.getProjectileCountBonus("ribbonBlade");
    const returnLevel = state.exclusives.ribbonReturn || 0;
    const frayLevel = state.exclusives.ribbonFray || 0;
    const assignedTargets = totalCount > 1 ? this.findNearestEnemies(this.player.x, this.player.y, totalCount) : [];

    for (let index = 0; index < totalCount; index += 1) {
      const aim = this.getProjectileAim(target, index, totalCount, 0.22, assignedTargets);
      if (!aim) {
        continue;
      }

      const { direction } = aim;
      const speed = stats.speed * this.player.projectileSpeedMultiplier;
      this.projectiles.push({
        id: crypto.randomUUID(),
        skillId: "ribbonBlade",
        sourceSkillId: "ribbonBlade",
        x: this.player.x,
        y: this.player.y,
        vx: direction.x * speed,
        vy: direction.y * speed,
        speed,
        baseSpeed: speed,
        radius: stats.size * this.player.projectileSizeMultiplier,
        damage: this.rollDamage(stats.damage),
        pierce: stats.pierce + returnLevel,
        maxDistance: stats.range * this.player.rangeMultiplier,
        distanceTravelled: 0,
        color: definitionColor("ribbonBlade"),
        returnLevel,
        frayLevel,
        returning: false,
        recentHits: {},
      });
    }
  }

  castLotusBeacon(state, stats) {
    const totalCount = stats.count + (state.exclusives.lotusCount || 0) + this.getSummonCountBonus("lotusBeacon");
    const chainLevel = state.exclusives.lotusChain || 0;
    const wardLevel = state.exclusives.lotusWard || 0;
    const anchors = this.findNearestEnemies(this.player.x, this.player.y, totalCount);

    for (let index = 0; index < totalCount; index += 1) {
      const anchorCount = Math.max(1, anchors.length);
      const anchor = anchors[index % anchorCount] || this.player;
      const angle = (Math.PI * 2 * index) / Math.max(1, totalCount);
      const distance = anchors.length > 0 ? 28 + 16 * Math.floor(index / anchorCount) : 74 + (index % 2) * 18;
      this.beacons.push({
        id: crypto.randomUUID(),
        x: clamp(anchor.x + Math.cos(angle) * distance, 26, ARENA.width - 26),
        y: clamp(anchor.y + Math.sin(angle) * distance, 26, ARENA.height - 26),
        radius: 18,
        duration: stats.duration,
        shotClock: 0.18 + index * 0.12,
        shotInterval: stats.interval,
        damage: this.rollDamage(stats.damage),
        range: stats.range * this.player.rangeMultiplier,
        chainLevel,
        wardLevel,
        pulse: randomBetween(0, Math.PI * 2),
        color: definitionColor("lotusBeacon"),
      });
    }
  }

  spawnSkillEffect(config) {
    this.skillEffects.push({
      id: crypto.randomUUID(),
      ...config,
      duration: config.duration,
      maxDuration: config.duration,
    });
  }

  // Small white impact flash where a hit lands — cheap, throttled by hit rate itself.
  spawnImpactSpark(enemy, crit) {
    this.spawnSkillEffect({
      kind: "impactSpark",
      x: enemy.x + randomBetween(-enemy.radius * 0.3, enemy.radius * 0.3),
      y: enemy.y + randomBetween(-enemy.radius * 0.3, enemy.radius * 0.3),
      radius: (crit ? 20 : 12) + enemy.radius * 0.3,
      duration: crit ? 0.24 : 0.16,
      color: crit ? "#fff2a8" : "#ffffff",
      accent: "#ffffff",
    });
  }

  // A burst of debris + ring when an enemy dies.
  spawnKillBurst(enemy) {
    this.spawnSkillEffect({
      kind: "killBurst",
      x: enemy.x,
      y: enemy.y,
      radius: enemy.radius * (enemy.boss ? 2.6 : enemy.elite ? 1.8 : 1.3),
      duration: enemy.boss ? 0.6 : 0.34,
      color: enemy.color || "#ffffff",
      accent: "#fff6e0",
      boss: Boolean(enemy.boss),
    });
  }

  spawnMeteorShards(meteor) {
    const count = 4 + meteor.shardLevel * 2;
    const speed = 210 + meteor.shardLevel * 32;
    const pollenLevel = meteor.pollenLevel || 0;
    for (let index = 0; index < count; index += 1) {
      const angle = (Math.PI * 2 * index) / count;
      this.projectiles.push({
        id: crypto.randomUUID(),
        skillId: meteor.sourceSkillId ? `${meteor.sourceSkillId}Shard` : "meteorShard",
        sourceSkillId: meteor.sourceSkillId || "meteorSeed",
        x: meteor.targetX,
        y: meteor.targetY,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        speed,
        radius: 6 + pollenLevel,
        damage: meteor.damage * 0.28,
        pierce: 0,
        maxDistance: 120 + meteor.shardLevel * 20,
        distanceTravelled: 0,
        color: meteor.color || "#ffd4b2",
        // 醉兰花粉 shards carry the slow + vulnerability onto whatever they hit.
        scaleLevel: pollenLevel,
        recentHits: {},
      });
    }
  }

  spawnRibbonFray(projectile) {
    const count = 2 + projectile.frayLevel;
    const spread = 0.92;
    const baseAngle = Math.atan2(projectile.vy, projectile.vx) + Math.PI / 2;
    const speed = projectile.speed * 0.78;
    for (let index = 0; index < count; index += 1) {
      const angle = count === 1 ? baseAngle : baseAngle - (spread * (count - 1)) / 2 + index * spread;
      this.projectiles.push({
        id: crypto.randomUUID(),
        skillId: projectile.advancedBoomerang ? `${projectile.skillId}Shard` : "ribbonShard",
        sourceSkillId: projectile.sourceSkillId || projectile.skillId,
        x: projectile.x,
        y: projectile.y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        speed,
        radius: Math.max(5, projectile.radius * 0.52),
        damage: projectile.damage * 0.3,
        pierce: 0,
        maxDistance: 96 + projectile.frayLevel * 18,
        distanceTravelled: 0,
        color: projectile.color || "#dbe2ff",
        recentHits: {},
      });
    }
  }

  spawnField(config) {
    this.fields.push({
      id: crypto.randomUUID(),
      x: clamp(config.x, 12, ARENA.width - 12),
      y: clamp(config.y, 12, ARENA.height - 12),
      radius: config.radius,
      duration: config.duration,
      tickInterval: config.tickInterval,
      tickClock: 0,
      damage: config.damage,
      sourceSkillId: config.sourceSkillId,
      slowLevel: config.slowLevel || 0,
      healLevel: config.healLevel || 0,
      burnLevel: config.burnLevel || 0,
      color: config.color || "rgba(255,255,255,0.18)",
      edgeColor: config.edgeColor || "rgba(255,255,255,0.68)",
      skillRecord: config.skillRecord || null,
      castOriginX: config.castOriginX ?? config.x,
      castOriginY: config.castOriginY ?? config.y,
      echoDepth: config.echoDepth || 0,
      echoDamageScale: config.echoDamageScale || 1,
      growRate: config.growRate || 0,
      maxRadius: config.maxRadius || config.radius || 0,
      burstLevel: config.burstLevel || 0,
      burstDamage: config.burstDamage || 0,
      onExpire: config.onExpire || null,
      echoChecked: false,
    });
  }

  growBrambleThicket(seed) {
    const growLevel = seed.thicketGrowLevel || 0;
    const burstLevel = seed.thicketBurstLevel || 0;
    this.spawnField({
      sourceSkillId: "brambleBoomerang",
      x: seed.x,
      y: seed.y,
      radius: seed.thicketRadius * 0.7,
      maxRadius: seed.thicketRadius * (1 + growLevel * 0.28),
      growRate: 16 + growLevel * 9,
      duration: 3.2 + growLevel * 0.7,
      tickInterval: 0.34,
      damage: seed.thicketDamage * 0.2,
      slowLevel: 1 + growLevel,
      healLevel: 0,
      burnLevel: 0,
      color: "rgba(126, 196, 42, 0.2)",
      edgeColor: "rgba(210, 255, 160, 0.8)",
      burstLevel,
      burstDamage: seed.thicketDamage,
      onExpire: "brambleBurst",
    });
  }

  spawnBrambleBurst(field) {
    const burstLevel = field.burstLevel || 0;
    const count = 5 + burstLevel * 3;
    const speed = 200 + burstLevel * 40;
    for (let index = 0; index < count; index += 1) {
      const angle = (Math.PI * 2 * index) / count + randomBetween(-0.18, 0.18);
      this.projectiles.push({
        id: crypto.randomUUID(),
        skillId: "brambleBoomerangShard",
        sourceSkillId: "brambleBoomerang",
        x: field.x,
        y: field.y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        speed,
        radius: 5,
        damage: field.burstDamage * 0.3,
        pierce: 1,
        maxDistance: 130 + burstLevel * 25,
        distanceTravelled: 0,
        color: "#9bcf63",
        slowLevel: 1 + burstLevel,
        recentHits: {},
      });
    }
    this.spawnSkillEffect({
      kind: "brambleBurst",
      x: field.x,
      y: field.y,
      radius: field.radius,
      duration: 0.32,
      color: "#9bcf63",
      accent: "#efffe0",
    });
  }

  spawnThornBurst(projectile) {
    const count = 2 + projectile.burstLevel;
    const baseAngle = Math.atan2(projectile.vy, projectile.vx);
    const spread = 0.78;
    const shardSpeed = projectile.speed * 0.82;
    for (let index = 0; index < count; index += 1) {
      const angle = count === 1 ? baseAngle : baseAngle - spread / 2 + (spread * index) / (count - 1);
      this.projectiles.push({
        id: crypto.randomUUID(),
        skillId: "thornShard",
        sourceSkillId: "thornVolley",
        x: projectile.x,
        y: projectile.y,
        vx: Math.cos(angle) * shardSpeed,
        vy: Math.sin(angle) * shardSpeed,
        speed: shardSpeed,
        radius: Math.max(4, projectile.radius * 0.6),
        damage: Math.ceil(projectile.damage * 0.42),
        pierce: 0,
        maxDistance: 120,
        distanceTravelled: 0,
        color: "#cde796",
        slowLevel: Math.max(0, projectile.slowLevel - 1),
        burstLevel: 0,
        hasBurst: true,
        recentHits: {},
      });
    }
  }

  updateProjectiles(delta) {
    const next = [];

    for (const projectile of this.projectiles) {
      if (projectile.recentHits) {
        for (const enemyId of Object.keys(projectile.recentHits)) {
          projectile.recentHits[enemyId] = Math.max(0, projectile.recentHits[enemyId] - delta);
          if (projectile.recentHits[enemyId] <= 0) {
            delete projectile.recentHits[enemyId];
          }
        }
      }

      if (projectile.tracking) {
        const trackedTarget = projectile.trackingTargetId ? this.findEnemyById(projectile.trackingTargetId) : null;
        const target = trackedTarget || this.findNearestEnemy(projectile.x, projectile.y);
        if (target) {
          projectile.trackingTargetId = target.id;
          const direction = this.getDirectionVector(target.x - projectile.x, target.y - projectile.y);
          projectile.vx += direction.x * projectile.speed * 0.12 * delta * 60;
          projectile.vy += direction.y * projectile.speed * 0.12 * delta * 60;
          const length = magnitude(projectile.vx, projectile.vy);
          projectile.vx = (projectile.vx / length) * projectile.speed;
          projectile.vy = (projectile.vy / length) * projectile.speed;
        }
      }

      const boomerangProjectile = projectile.skillId === "ribbonBlade" || projectile.advancedBoomerang;
      const bombProjectile = projectile.skillId === "bubbleBurst" || projectile.advancedBomb;

      if (boomerangProjectile && projectile.returning) {
        const returnSpeed = (projectile.baseSpeed || projectile.speed) * (1.08 + (projectile.returnLevel || 0) * 0.14);
        const direction = this.getDirectionVector(this.player.x - projectile.x, this.player.y - projectile.y);
        projectile.vx = direction.x * returnSpeed;
        projectile.vy = direction.y * returnSpeed;
        projectile.speed = returnSpeed;
      }

      // 蛾刃回旋: curve the blade into a wide sweeping arc, shedding scale dust as it goes.
      // The turn rate has to stay well below speed/desiredRadius or the blade curls into a
      // tight donut near the caster and veers off targets instead of cutting through them.
      if (projectile.mothBlade && !projectile.returning) {
        const turn = projectile.spiralDir * MOTH_BLADE_TURN_RATE * delta;
        const cos = Math.cos(turn);
        const sin = Math.sin(turn);
        const nvx = projectile.vx * cos - projectile.vy * sin;
        const nvy = projectile.vx * sin + projectile.vy * cos;
        projectile.vx = nvx;
        projectile.vy = nvy;
      }
      if (projectile.mothBlade) {
        projectile.dustClock -= delta;
        if (projectile.dustClock <= 0) {
          projectile.dustClock = 0.12;
          this.spawnSkillEffect({
            kind: "mothDust",
            x: projectile.x,
            y: projectile.y,
            radius: projectile.radius * 2.2,
            duration: 0.5,
            color: projectile.color,
            accent: "#f3e6ff",
          });
        }
      }

      // 鹿角突刺: while something is speared on the antlers the phantom steers toward the
      // next victim. That is the only time it turns — the free charge stays a straight line.
      if (projectile.antlerCharge && projectile.carriedEnemyId) {
        const carried = this.findEnemyById(projectile.carriedEnemyId);
        if (!carried || carried.health <= 0) {
          this.releaseAntlerCarry(projectile);
        } else {
          const nextTarget = this.findNearestEnemyExcluding(projectile.x, projectile.y, carried.id, ANTLER_CARRY_SEEK_RANGE);
          if (nextTarget) {
            const desired = Math.atan2(nextTarget.y - projectile.y, nextTarget.x - projectile.x);
            const current = Math.atan2(projectile.vy, projectile.vx);
            let diff = desired - current;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            const turn = clamp(diff, -ANTLER_CARRY_TURN_RATE * delta, ANTLER_CARRY_TURN_RATE * delta);
            const angle = current + turn;
            projectile.vx = Math.cos(angle) * projectile.speed;
            projectile.vy = Math.sin(angle) * projectile.speed;
          }
          // Pushing a body forward is the most expensive thing a charge can do.
          projectile.stamina -= this.antlerStaminaCost(projectile, ANTLER_STAMINA_PER_CARRY_SECOND * delta, carried);
        }
      }

      const previousX = projectile.x;
      const previousY = projectile.y;
      projectile.x += projectile.vx * delta;
      projectile.y += projectile.vy * delta;
      projectile.distanceTravelled += Math.hypot(projectile.vx * delta, projectile.vy * delta);
      let removed = false;

      if (projectile.antlerCharge) {
        const stepped = Math.hypot(projectile.x - previousX, projectile.y - previousY);
        projectile.stamina -= stepped * ANTLER_STAMINA_PER_PIXEL * (projectile.staminaCostScale ?? 1);
        // Drag the speared enemy along, pinned just ahead of the antlers.
        const carried = projectile.carriedEnemyId ? this.findEnemyById(projectile.carriedEnemyId) : null;
        if (carried) {
          const heading = Math.atan2(projectile.vy, projectile.vx);
          const reach = projectile.radius + carried.radius * 0.5;
          carried.x = clamp(projectile.x + Math.cos(heading) * reach, carried.radius, ARENA.width - carried.radius);
          carried.y = clamp(projectile.y + Math.sin(heading) * reach, carried.radius, ARENA.height - carried.radius);
          // Pinned enemies can't act while being carried.
          carried.slowTimer = Math.max(carried.slowTimer, 0.2);
        }
        if (projectile.stamina <= 0) {
          this.endAntlerCharge(projectile);
          removed = true;
        }
      }

      // 珍珠滚碾: the pearl rolls on a timer and ricochets off the arena bounds.
      if (projectile.rollingPearl) {
        projectile.rollLife -= delta;
        projectile.spin += delta * 5.2;
        const r = projectile.radius;
        let bounced = false;
        if (projectile.x < r && projectile.vx < 0) {
          projectile.x = r;
          projectile.vx = -projectile.vx;
          bounced = true;
        } else if (projectile.x > ARENA.width - r && projectile.vx > 0) {
          projectile.x = ARENA.width - r;
          projectile.vx = -projectile.vx;
          bounced = true;
        }
        if (projectile.y < r && projectile.vy < 0) {
          projectile.y = r;
          projectile.vy = -projectile.vy;
          bounced = true;
        } else if (projectile.y > ARENA.height - r && projectile.vy > 0) {
          projectile.y = ARENA.height - r;
          projectile.vy = -projectile.vy;
          bounced = true;
        }
        if (bounced) {
          projectile.bouncesLeft -= 1;
          this.addScreenShake(4);
          this.spawnSkillEffect({
            kind: "impactSpark",
            x: projectile.x,
            y: projectile.y,
            radius: projectile.radius * 1.2,
            duration: 0.18,
            color: projectile.color,
            accent: "#fff6dc",
          });
        }
        if (projectile.rollLife <= 0 || projectile.bouncesLeft < 0) {
          this.shatterRollingPearl(projectile);
          removed = true;
        }
      }

      if (projectile.cometPlow && projectile.novaLevel > 0) {
        projectile.trailClock -= delta;
        if (projectile.trailClock <= 0) {
          projectile.trailClock = projectile.trailInterval;
          let cometFieldCount = 0;
          for (const field of this.fields) {
            if (field.sourceSkillId === "cometPlow") {
              cometFieldCount += 1;
              if (cometFieldCount >= 14) {
                break;
              }
            }
          }
          if (cometFieldCount < 14) {
            this.spawnField({
              sourceSkillId: "cometPlow",
              x: projectile.x,
              y: projectile.y,
              radius: projectile.radius * (1.15 + projectile.novaLevel * 0.16),
              duration: 1.5 + projectile.novaLevel * 0.5,
              tickInterval: 0.36,
              damage: projectile.damage * 0.16 * projectile.novaLevel,
              slowLevel: 0,
              healLevel: 0,
              burnLevel: 1 + projectile.novaLevel,
              color: "rgba(255, 150, 90, 0.2)",
              edgeColor: "rgba(255, 220, 170, 0.86)",
            });
          }
        }
      }

      if (boomerangProjectile && !projectile.returning && projectile.distanceTravelled >= projectile.maxDistance) {
        projectile.returning = true;
        projectile.distanceTravelled = 0;
      }

      if (
        boomerangProjectile &&
        projectile.returning &&
        circleDistance(projectile, this.player) <= projectile.radius + this.player.radius + 6
      ) {
        removed = true;
      }

      for (const enemy of this.enemies) {
        if (removed) {
          break;
        }
        if (projectile.brambleSeed) {
          break;
        }
        if (!this.projectileHitsEnemy(projectile, enemy, previousX, previousY, projectile.x, projectile.y)) {
          continue;
        }

        if (projectile.recentHits?.[enemy.id] > 0) {
          continue;
        }

        // The carried enemy rides on the antler tip, so it overlaps every single frame.
        // It is damaged by the slams it is driven into, never by simply being held.
        if (projectile.antlerCharge && projectile.carriedEnemyId === enemy.id) {
          continue;
        }

        if (projectile.recentHits) {
          // The slow rolling pearl lingers on targets, so it needs a longer re-hit gate.
          projectile.recentHits[enemy.id] = projectile.rollingPearl ? 0.42 : boomerangProjectile ? 0.24 : 0.12;
        }

        // 鹿角突刺: pay for the impact, shred armour, then either spear the survivor or —
        // if already loaded — ram the two bodies together and swap passengers.
        if (projectile.antlerCharge) {
          projectile.stamina -= this.antlerStaminaCost(projectile, ANTLER_STAMINA_PER_HIT, enemy);
          const crystal = projectile.crystalLevel || 0;
          const carried = projectile.carriedEnemyId ? this.findEnemyById(projectile.carriedEnemyId) : null;
          // A loaded charge hits harder: the passenger is the weapon.
          const impact = projectile.damage * (carried ? 1.45 : 1);
          this.damageEnemy(enemy, impact, projectile);
          this.applyAntlerShred(enemy, crystal);
          // Anything too heavy to spear gets gored in place and shoved a little. The
          // resistance in applyKnockback keeps an elite from being driven off-screen and
          // a boss barely budges, so both can still walk back in.
          if (!this.canCarryEnemy(enemy)) {
            const heading = Math.atan2(projectile.vy, projectile.vx);
            this.applyKnockback(enemy, Math.cos(heading), Math.sin(heading), projectile.radius * 2.4);
          }
          if (carried) {
            this.damageEnemy(carried, impact * 0.8, projectile);
            this.applyAntlerShred(carried, crystal);
            this.releaseAntlerCarry(projectile);
            this.addScreenShake(5 + crystal * 2);
            this.spawnSkillEffect({
              kind: "antlerBurst",
              x: enemy.x,
              y: enemy.y,
              radius: projectile.radius * 1.5,
              duration: 0.24,
              color: projectile.color,
              accent: crystal > 0 ? "#ffffff" : "#d8f4ff",
              crystal,
            });
          }
          // Spear whatever survived, so the charge keeps a passenger to drive onward.
          if (enemy.health > 0 && !projectile.carriedEnemyId && this.canCarryEnemy(enemy)) {
            projectile.carriedEnemyId = enemy.id;
            enemy.carriedBy = projectile.id;
          }
          if (projectile.stamina <= 0) {
            this.endAntlerCharge(projectile);
            removed = true;
            break;
          }
          continue;
        }

        this.damageEnemy(enemy, projectile.damage, projectile);
        if (projectile.cometPlow && projectile.burnLevel > 0) {
          enemy.burnTimer = Math.max(enemy.burnTimer, 1.4 + projectile.burnLevel * 0.6);
          enemy.burnDamage = Math.max(enemy.burnDamage, projectile.damage * 0.16 * projectile.burnLevel);
          let spread = 0;
          for (const nearby of this.enemies) {
            if (nearby.id === enemy.id) {
              continue;
            }
            if (Math.hypot(nearby.x - enemy.x, nearby.y - enemy.y) > 64 + projectile.burnLevel * 20) {
              continue;
            }
            nearby.burnTimer = Math.max(nearby.burnTimer, 1.1 + projectile.burnLevel * 0.5);
            nearby.burnDamage = Math.max(nearby.burnDamage, projectile.damage * 0.1 * projectile.burnLevel);
            spread += 1;
            if (spread >= 4) {
              break;
            }
          }
        }
        if (bombProjectile) {
          this.explodeBombProjectile(projectile);
          removed = true;
          break;
        }

        if (projectile.slowLevel > 0) {
          enemy.slowTimer = Math.max(enemy.slowTimer, 0.55 + projectile.slowLevel * 0.38);
        }

        if (projectile.burstLevel > 0 && !projectile.hasBurst) {
          projectile.hasBurst = true;
          this.spawnThornBurst(projectile);
        }

        if (boomerangProjectile && projectile.frayLevel > 0) {
          this.spawnRibbonFray(projectile);
        }

        if (projectile.scaleLevel > 0) {
          enemy.slowTimer = Math.max(enemy.slowTimer, 0.9 + projectile.scaleLevel * 0.5);
          this.applyVulnerable(enemy, 0.16 + projectile.scaleLevel * 0.12, 3.0 + projectile.scaleLevel * 0.6);
        }

        if (projectile.crescentBlade) {
          // Each reap builds move-speed momentum, more so with the signature exclusive.
          this.player.harvestMomentum = Math.min(1.7, (this.player.harvestMomentum || 1) + 0.03 + (projectile.reapLevel || 0) * 0.02);
        }

        // 珍珠滚碾: every enemy crushed makes the pearl bigger and heavier.
        if (projectile.rollingPearl) {
          const grow = projectile.growthPerHit || 0.055;
          projectile.radius = Math.min(projectile.maxRadius, projectile.radius * (1 + grow));
          projectile.damage = Math.ceil(projectile.damage * (1 + grow * 0.6));
          enemy.slowTimer = Math.max(enemy.slowTimer, 0.45);
        }

        if (projectile.refractCount > 0) {
          const splinter = projectile.prismSplinter || 0;
          // Base refraction no longer decays; with 万花折镜 each bounce grows stronger and shifts color.
          const damageScale = splinter > 0 ? 1 + splinter * 0.15 : 1;
          const sizeScale = splinter > 0 ? 1.08 : 1;
          const childColor = splinter > 0 ? nextPrismColor(projectile.color) : projectile.color;
          // Only spawn one forward-refracted beam per hop so bounces chain instead of fanning out and dying.
          const nearTargets = this.findNearestEnemies(enemy.x, enemy.y, 4).filter((near) => near.id !== enemy.id);
          const near = nearTargets[0];
          if (near) {
            const dx = near.x - projectile.x;
            const dy = near.y - projectile.y;
            const dist = Math.sqrt(dx * dx + dy * dy) || 1;
            const refSpeed = projectile.speed;
            this.projectiles.push({
              id: crypto.randomUUID(),
              skillId: projectile.skillId,
              sourceSkillId: projectile.sourceSkillId,
              x: projectile.x,
              y: projectile.y,
              vx: (dx / dist) * refSpeed,
              vy: (dy / dist) * refSpeed,
              speed: refSpeed,
              radius: projectile.radius * sizeScale,
              damage: Math.ceil(projectile.damage * damageScale),
              pierce: 0,
              maxDistance: projectile.maxDistance,
              distanceTravelled: 0,
              color: childColor,
              recentHits: { [enemy.id]: 0.2 },
              refractCount: projectile.refractCount - 1,
              prismSplinter: splinter,
            });
          }
          projectile.refractCount = 0;
        }

        if (projectile.markEnemy) {
          enemy.markedForExplosion = (enemy.markedForExplosion || 0) + 1 + (projectile.pyreLevel || 0);
          enemy.markPyreLevel = Math.max(enemy.markPyreLevel || 0, projectile.pyreLevel || 0);
        }

        projectile.pierce -= 1;
        if (projectile.pierce < 0) {
          removed = true;
          break;
        }
      }

      if (!removed && projectile.distanceTravelled >= projectile.maxDistance && !boomerangProjectile) {
        if (bombProjectile) {
          this.explodeBombProjectile(projectile);
        } else if (projectile.cometPlow) {
          this.explodeCometPlow(projectile);
        } else if (projectile.brambleSeed) {
          this.growBrambleThicket(projectile);
        }
        removed = true;
      }

      if (
        !removed &&
        (projectile.x < -800 || projectile.x > ARENA.width + 800 || projectile.y < -800 || projectile.y > ARENA.height + 800)
      ) {
        removed = true;
      }

      if (!removed) {
        next.push(projectile);
      }
    }

    this.projectiles = next;
  }

  explodeCometPlow(projectile) {
    const novaLevel = projectile.novaLevel || 0;
    const radius = projectile.radius * (2.4 + novaLevel * 0.55);
    this.spawnSkillEffect({
      kind: "meteorBurst",
      x: projectile.x,
      y: projectile.y,
      radius,
      duration: 0.34,
      color: projectile.color,
      accent: "#fff3df",
    });
    for (const enemy of this.enemies) {
      if (circleDistance(projectile, enemy) <= radius + enemy.radius) {
        this.damageEnemy(enemy, projectile.damage * (1.05 + novaLevel * 0.22), projectile);
        if (projectile.burnLevel > 0) {
          enemy.burnTimer = Math.max(enemy.burnTimer, 1.6 + projectile.burnLevel * 0.6);
          enemy.burnDamage = Math.max(enemy.burnDamage, projectile.damage * 0.14 * projectile.burnLevel);
        }
      }
    }
  }

  explodeBubble(projectile) {
    this.explodeBombProjectile(projectile);
  }

  explodeBombProjectile(projectile) {
    const advanced = Boolean(projectile.advancedBomb);
    this.spawnSkillEffect({
      kind: advanced ? "advancedPop" : "bubblePop",
      x: projectile.x,
      y: projectile.y,
      radius: projectile.splash * 0.58,
      duration: 0.34,
      color: advanced ? projectile.color : "rgba(146, 231, 255, 0.92)",
      accent: "rgba(255, 255, 255, 0.94)",
    });

    for (const enemy of this.enemies) {
      const distance = circleDistance(projectile, enemy);
      if (distance <= projectile.splash + enemy.radius) {
        this.damageEnemy(enemy, projectile.damage, projectile);
        if (projectile.slowLevel > 0) {
          enemy.slowTimer = Math.max(enemy.slowTimer, 1.3 + projectile.slowLevel * 0.5);
        }
      }
    }

    if (projectile.splitLevel > 0) {
      const target = this.findNearestEnemy(projectile.x, projectile.y);
      for (let index = 0; index < projectile.splitLevel + 1; index += 1) {
        const baseAngle = (Math.PI * 2 * index) / (projectile.splitLevel + 1);
        const direction = target
          ? this.getDirectionVector(target.x - projectile.x, target.y - projectile.y)
          : { x: Math.cos(baseAngle), y: Math.sin(baseAngle) };
        this.projectiles.push({
          id: crypto.randomUUID(),
          skillId: advanced ? `${projectile.skillId}Shard` : "bubbleShard",
          sourceSkillId: projectile.sourceSkillId || projectile.skillId,
          x: projectile.x,
          y: projectile.y,
          vx: direction.x * 240,
          vy: direction.y * 240,
          speed: 240,
          radius: Math.max(6, projectile.radius * 0.45),
          damage: projectile.damage * 0.5,
          pierce: 0,
          maxDistance: 120,
          distanceTravelled: 0,
          color: advanced ? projectile.color : "#9be6ef",
        });
      }
    }

    // 蜜弹爆溅 always leaves a mire (that is its identity, not an upgrade), and the pool
    // merges with any it overlaps rather than stacking a second circle on top.
    if (projectile.honeyGlob) {
      this.spawnHoneyMire(
        projectile.x,
        projectile.y,
        projectile.mireRadius,
        projectile.mireDuration,
        projectile.mireLevel || 0,
        projectile.damage * 0.16,
      );
    }
  }

  updatePulses(delta) {
    const next = [];
    for (const pulse of this.pulses) {
      if (pulse.delay > 0) {
        pulse.delay -= delta;
        next.push(pulse);
        continue;
      }

      pulse.radius += pulse.growth * delta;
      for (const enemy of this.enemies) {
        if (pulse.hitSet.has(enemy.id)) {
          continue;
        }
        if (circleDistance(pulse, enemy) <= pulse.radius + enemy.radius) {
          pulse.hitSet.add(enemy.id);
          this.damageEnemy(enemy, pulse.damage, pulse);
          if (pulse.healLevel > 0) {
            this.player.health = Math.min(this.player.maxHealth, this.player.health + 1.2 * pulse.healLevel);
          }
          if (pulse.scorchLevel > 0) {
            enemy.burnTimer = Math.max(enemy.burnTimer, 1.8 + pulse.scorchLevel * 0.5);
            enemy.burnDamage = Math.max(enemy.burnDamage, pulse.damage * 0.18 * pulse.scorchLevel);
          }
          // 种脉共鸣: the body just swept becomes a relay for the next generation.
          if (pulse.resonanceDepth > 0 && !enemy.isSoul) {
            this.relayResonance(pulse, enemy);
          }
        }
      }

      if (pulse.radius <= pulse.maxRadius) {
        next.push(pulse);
      }
    }

    this.pulses = next;
  }

  updateFields(delta) {
    const next = [];
    for (const field of this.fields) {
      field.duration -= delta;
      field.tickClock -= delta;
      if (field.growRate > 0 && field.maxRadius > field.radius) {
        field.radius = Math.min(field.maxRadius, field.radius + field.growRate * delta);
      }

      // 蜜沼: near-root grip applied every frame (not on the damage tick) so the pool
      // feels sticky the instant you touch it. 黏稠蜜沼 also drags toward the centre.
      if (field.honeyMire) {
        for (const enemy of this.enemies) {
          if (enemy.isSoul) continue;
          if (circleDistance(field, enemy) > field.radius + enemy.radius) continue;
          this.applyGrip(enemy, HONEY_GRIP, 0.25);
          if (field.mireLevel > 0) {
            const dx = field.x - enemy.x;
            const dy = field.y - enemy.y;
            const length = Math.hypot(dx, dy) || 1;
            this.applyKnockback(enemy, dx / length, dy / length, field.mireLevel * 26 * delta);
          }
        }
      }

      if (field.tickClock <= 0) {
        field.tickClock += field.tickInterval;
        const isFirstTick = !field.echoChecked;
        const fieldEchoSource = isFirstTick && field.sourceSkillId
          ? {
            sourceSkillId: field.sourceSkillId,
            castOriginX: field.castOriginX || this.player.x,
            castOriginY: field.castOriginY || this.player.y,
            skillRecord: field.skillRecord,
            echoDepth: field.echoDepth || 0,
            echoDamageScale: field.echoDamageScale || 1,
            echoChecked: false,
          }
          : null;
        let hitCount = 0;
        for (const enemy of this.enemies) {
          if (circleDistance(field, enemy) > field.radius + enemy.radius) {
            continue;
          }
          hitCount += 1;
          if (fieldEchoSource) {
            this.damageEnemy(enemy, field.damage, fieldEchoSource);
          } else {
            this.damageEnemy(enemy, field.damage, field);
          }
          if (field.slowLevel > 0) {
            enemy.slowTimer = Math.max(enemy.slowTimer, 0.45 + field.slowLevel * 0.35);
          }
          if (field.burnLevel > 0) {
            enemy.burnTimer = Math.max(enemy.burnTimer, 1.2 + field.burnLevel * 0.55);
            enemy.burnDamage = Math.max(enemy.burnDamage, field.damage * 0.14 * field.burnLevel);
          }
        }

        if (hitCount > 0 && field.healLevel > 0) {
          this.player.health = Math.min(this.player.maxHealth, this.player.health + hitCount * 0.3 * field.healLevel);
        }
        field.echoChecked = true;
      }

      if (field.duration > 0) {
        next.push(field);
      } else if (field.onExpire === "brambleBurst") {
        this.spawnBrambleBurst(field);
      }
    }

    this.fields = next;
  }

  updateStrikes(delta) {
    const next = [];
    for (const strike of this.strikes) {
      if (strike.kind === "stormSweep") {
        if (this.updateStormSweep(strike, delta)) next.push(strike);
        continue;
      }
      if (strike.kind === "clockRewind") {
        if (this.updateClockRewind(strike, delta)) next.push(strike);
        continue;
      }
      if (strike.kind === "moonWell") {
        if (this.updateMoonWell(strike, delta)) next.push(strike);
        continue;
      }
      if (strike.kind === "sporeGeyser") {
        if (this.updateSporeGeyser(strike, delta)) next.push(strike);
        continue;
      }
      if (strike.kind === "scissorSnap") {
        if (this.updateScissorSnap(strike, delta)) next.push(strike);
        continue;
      }

      strike.delay -= delta;
      if (strike.delay > 0) {
        next.push(strike);
        continue;
      }

      const hitIds = new Set();
      for (const enemy of this.enemies) {
        if (circleDistance(strike, enemy) > strike.radius + enemy.radius) {
          continue;
        }
        hitIds.add(enemy.id);
        this.damageEnemy(enemy, strike.damage, strike);
      }

      if (strike.chainLevel > 0) {
        const chainTargets = this.findNearestEnemies(strike.x, strike.y, strike.chainLevel + 1)
          .filter((enemy) => !hitIds.has(enemy.id))
          .slice(0, strike.chainLevel + 1);
        for (const enemy of chainTargets) {
          this.damageEnemy(enemy, strike.damage * (0.58 + strike.chainLevel * 0.08), strike);
          enemy.slowTimer = Math.max(enemy.slowTimer, 0.35 + strike.chainLevel * 0.2);
        }
      }

      if (strike.fieldLevel > 0) {
        this.spawnField({
          sourceSkillId: strike.sourceSkillId || "stormBloom",
          x: strike.x,
          y: strike.y,
          radius: strike.radius * (0.74 + strike.fieldLevel * 0.08),
          duration: 1.6 + strike.fieldLevel * 0.6,
          tickInterval: 0.35,
          damage: strike.damage * 0.22,
          slowLevel: 1 + strike.fieldLevel,
          healLevel: 0,
          burnLevel: 0,
          color: `${strike.color || definitionColor("stormBloom")}2e`,
          edgeColor: strike.color || "rgba(255, 250, 200, 0.88)",
        });
      }
    }

    this.strikes = next;
  }

  // Lightning ribbon travels along dirX/dirY, damaging enemies within halfWidth of the ribbon line.
  updateStormSweep(strike, delta) {
    if (strike.delay > 0) {
      strike.delay -= delta;
      return true;
    }
    const step = strike.speed * delta;
    strike.x += strike.dirX * step;
    strike.y += strike.dirY * step;
    strike.travelLeft -= step;
    strike.tickClock -= delta;

    // Ribbon axis is perpendicular to travel; enemies near that line segment take damage.
    const axisX = -strike.dirY;
    const axisY = strike.dirX;
    const doDamage = strike.tickClock <= 0;
    if (doDamage) strike.tickClock = 0.09;
    for (const enemy of this.enemies) {
      const relX = enemy.x - strike.x;
      const relY = enemy.y - strike.y;
      const along = relX * axisX + relY * axisY; // position along the ribbon
      const off = relX * strike.dirX + relY * strike.dirY; // distance ahead/behind ribbon front
      if (Math.abs(along) > strike.ribbonLength * 0.5 + enemy.radius) continue;
      if (Math.abs(off) > strike.halfWidth + enemy.radius) continue;
      if (strike.hitCooldowns[enemy.id] > 0) {
        continue;
      }
      strike.hitCooldowns[enemy.id] = 0.24;
      this.damageEnemy(enemy, strike.damage, strike);
      enemy.slowTimer = Math.max(enemy.slowTimer, 0.3);
      if (strike.chainLevel > 0) {
        enemy.burnTimer = Math.max(enemy.burnTimer, 0.6 + strike.chainLevel * 0.2);
        const arcs = this.findNearestEnemies(enemy.x, enemy.y, strike.chainLevel + 1)
          .filter((other) => other.id !== enemy.id)
          .slice(0, strike.chainLevel);
        for (const other of arcs) {
          this.damageEnemy(other, strike.damage * 0.5, strike);
          other.slowTimer = Math.max(other.slowTimer, 0.4);
          this.spawnSkillEffect({
            kind: "thunderArc",
            x: enemy.x,
            y: enemy.y,
            targetX: other.x,
            targetY: other.y,
            duration: 0.16,
            color: strike.color,
            accent: "#ffffff",
            thickness: 2.4,
          });
        }
      }
    }
    for (const id of Object.keys(strike.hitCooldowns)) {
      strike.hitCooldowns[id] -= delta;
      if (strike.hitCooldowns[id] <= 0) delete strike.hitCooldowns[id];
    }
    // Continuously refresh the visual so it tracks the moving ribbon.
    this.spawnSkillEffect({
      kind: "stormSweep",
      x: strike.x,
      y: strike.y,
      dirX: strike.dirX,
      dirY: strike.dirY,
      ribbonLength: strike.ribbonLength,
      halfWidth: strike.halfWidth,
      duration: 0.12,
      color: strike.color,
      accent: "#f2f4ff",
    });
    return strike.travelLeft > 0;
  }

  // Clock zone winds up (slowing enemies), then snaps time shut for a burst detonation.
  updateClockRewind(strike, delta) {
    strike.elapsed += delta;
    strike.tickClock -= delta;
    const t = Math.min(1, strike.elapsed / strike.windup);
    // The dial drags harder the closer the hand gets to zero, so the pressure to leave
    // ramps up exactly as leaving becomes harder. 凝滞时刻 deepens the drag.
    if (strike.tickClock <= 0) {
      strike.tickClock = 0.1;
      // Fraction of movement speed removed, clamped so nothing is ever driven backwards.
      const grip = Math.min(CLOCK_GRIP_MAX, (0.3 + t * 0.45) * (1 + strike.freezeLevel * 0.2));
      for (const enemy of this.enemies) {
        if (circleDistance(strike, enemy) <= strike.radius + enemy.radius) {
          this.applyGrip(enemy, grip);
        }
      }
      // Slowed time applies to everything inside the dial, bullets included — a wall of
      // enemy fire crawling through the gold plate is the clearest read of what the
      // skill does, and it makes the dial a defensive tool as well as a lockdown.
      for (const bullet of this.enemyProjectiles) {
        if (Math.hypot(bullet.x - strike.x, bullet.y - strike.y) <= strike.radius + (bullet.radius || 0)) {
          this.applyGrip(bullet, grip);
        }
      }
    }
    // The dial itself is painted by the renderer's ground layer straight off this strike,
    // so there is no per-frame effect to spawn here.
    if (strike.elapsed < strike.windup) {
      return true;
    }

    // Midnight. Everything still standing in the dial is caught.
    const burstDamage = strike.damage * (1.7 + strike.focusLevel * 0.35);
    for (const enemy of this.enemies) {
      if (circleDistance(strike, enemy) > strike.radius + enemy.radius) {
        continue;
      }
      this.damageEnemy(enemy, burstDamage, strike);
      if (enemy.isSoul) {
        continue;
      }
      if (enemy.elite || enemy.boss) {
        // Heavyweights can't just be frozen for five seconds; they bank a fold instead.
        this.applyTimeFold(enemy, strike.freezeLevel, strike.damage);
      } else {
        enemy.freezeTimer = Math.max(enemy.freezeTimer || 0, CLOCK_FREEZE_SECONDS + strike.freezeLevel);
        enemy.slowTimer = Math.max(enemy.slowTimer, CLOCK_FREEZE_SECONDS + strike.freezeLevel + 1);
      }
    }
    this.spawnSkillEffect({
      kind: "timeSnap",
      x: strike.x,
      y: strike.y,
      radius: strike.radius,
      duration: 0.34,
      color: strike.color,
      accent: "#ffffff",
    });
    this.addScreenShake(5);
    return false;
  }

  // Moon well reels enemies inward, pins them, and marks them for extra damage.
  updateMoonWell(strike, delta) {
    strike.elapsed += delta;
    strike.tickClock -= delta;
    const doDamage = strike.tickClock <= 0;
    if (doDamage) strike.tickClock = 0.3;
    for (const enemy of this.enemies) {
      const dist = circleDistance(strike, enemy);
      if (dist > strike.pullRadius + enemy.radius) continue;
      // Reel toward the well.
      const dir = this.getDirectionVector(strike.x - enemy.x, strike.y - enemy.y);
      const pullStrength = strike.pull * delta;
      enemy.x = clamp(enemy.x + dir.x * pullStrength, 16, ARENA.width - 16);
      enemy.y = clamp(enemy.y + dir.y * pullStrength, 16, ARENA.height - 16);
      if (dist <= strike.radius + enemy.radius) {
        enemy.slowTimer = Math.max(enemy.slowTimer, strike.root);
        if (strike.moonmarkLevel > 0) {
          this.applyVulnerable(enemy, 0.2 + strike.moonmarkLevel * 0.16, 2.4 + strike.moonmarkLevel * 0.6);
        }
        if (doDamage) {
          this.damageEnemy(enemy, strike.damage * 0.5, strike);
        }
      }
    }
    this.spawnSkillEffect({
      kind: "moonWell",
      x: strike.x,
      y: strike.y,
      radius: strike.radius,
      pullRadius: strike.pullRadius,
      progress: Math.min(1, strike.elapsed / strike.duration),
      duration: 0.1,
      color: strike.color,
      accent: "#fff0f8",
    });
    return strike.elapsed < strike.duration;
  }

  updateMines(delta) {
    const next = [];
    for (const mine of this.mines) {
      if (mine.kind === "emberSeed") {
        mine.duration -= delta;
        if (circleDistance(mine, this.player) <= mine.radius + this.player.radius + 4) {
          mine.growProgress += delta;
        } else {
          mine.growProgress = Math.max(0, mine.growProgress - delta * 0.5);
        }

        if (mine.growProgress >= 1) {
          this.growEmberTree(mine);
          continue;
        }

        if (mine.duration <= 0) {
          this.explodeEmberSeed(mine);
          continue;
        }

        next.push(mine);
        continue;
      }

      mine.armTime -= delta;
      mine.duration -= delta;

      let triggered = mine.duration <= 0;
      if (!triggered && mine.armTime <= 0) {
        for (const enemy of this.enemies) {
          if (circleDistance(mine, enemy) <= mine.radius + enemy.radius + 14) {
            triggered = true;
            break;
          }
        }
      }

      if (triggered) {
        this.explodeMine(mine);
        continue;
      }

      next.push(mine);
    }

    this.mines = next;
  }

  updateSkillEffects(delta) {
    const next = [];
    for (const effect of this.skillEffects) {
      effect.duration -= delta;
      if (effect.duration > 0) {
        next.push(effect);
      }
    }
    this.skillEffects = next;
  }

  updateDamageNumbers(delta) {
    const next = [];
    for (const number of this.damageNumbers) {
      number.age += delta;
      number.duration -= delta;
      const stackEase = Math.min(1, delta * 14);
      number.y += ((number.targetY ?? number.y) - number.y) * stackEase;
      number.y -= number.floatSpeed * delta;
      number.x += number.drift * delta;
      if (number.duration > 0) {
        next.push(number);
      }
    }
    this.damageNumbers = next;
  }

  spawnDamageNumber(enemy, damage, crit) {
    if (!this.session?.bossSpawned) {
      return;
    }

    const baseY = enemy.y - enemy.radius - 54 + randomBetween(-6, 4);
    const stackGap = crit ? 38 : 31;
    for (const number of this.damageNumbers) {
      number.stackSlot = (number.stackSlot || 0) + 1;
      number.targetY = (number.targetY ?? number.y) - stackGap;
      number.floatSpeed *= 0.72;
      if (number.stackSlot >= 5) {
        number.duration = Math.min(number.duration, 0.28);
        number.fadeOut = true;
      }
    }

    this.damageNumbers.push({
      id: crypto.randomUUID(),
      x: enemy.x + randomBetween(-enemy.radius * 0.34, enemy.radius * 0.34),
      y: baseY + 16,
      targetY: baseY,
      value: Math.max(1, Math.round(damage)),
      crit,
      age: 0,
      duration: crit ? 1.05 : 0.88,
      maxDuration: crit ? 1.05 : 0.88,
      floatSpeed: crit ? 12 : 8,
      drift: randomBetween(-7, 7),
      stackSlot: 0,
      fadeOut: false,
    });

    if (this.damageNumbers.length > 90) {
      this.damageNumbers.splice(0, this.damageNumbers.length - 90);
    }
  }

  updateMirrorClones(delta) {
    const next = [];
    for (const clone of this.mirrorClones) {
      clone.duration -= delta;
      clone.orbitAngle += delta * 2.2;
      if (clone.duration <= 0) {
        continue;
      }

      for (const [skillId, state] of Object.entries(clone.skillStates)) {
        const definition = getSkillDefinition(skillId);
        if (!definition) {
          continue;
        }

        if (skillId === "petalOrbit") {
          this.updateMirrorPetalOrbit(clone, state, definition, delta);
          continue;
        }

        const stats = definition.statsByLevel[state.level - 1];
        if (!stats?.cooldown) {
          continue;
        }

        state.cooldown -= delta;
        if (state.cooldown > 0) {
          continue;
        }

        const effectiveStats = this.getEffectiveSkillStats(skillId, state, stats);
        state.cooldown = effectiveStats.cooldown * (clone.snapshot.cooldownScale || 1);
        const record = this.createSkillRecord(skillId, state, clone.snapshot);
        this.triggerSkill(skillId, state, stats, {
          origin: { x: clone.x, y: clone.y },
          snapshot: clone.snapshot,
          skillRecord: record,
          suppressTriggerProcs: true,
          recordLast: false,
        });
      }

      next.push(clone);
    }
    this.mirrorClones = next;
  }

  updateMirrorPetalOrbit(clone, state, definition, delta) {
    const stats = definition.statsByLevel[state.level - 1];
    if (!stats) {
      return;
    }

    for (const enemyId of Object.keys(clone.orbitHitCooldowns)) {
      clone.orbitHitCooldowns[enemyId] -= delta;
      if (clone.orbitHitCooldowns[enemyId] <= 0) {
        delete clone.orbitHitCooldowns[enemyId];
      }
    }

    const count = stats.count + (state.exclusives.petalCount || 0);
    const orbitRadius = stats.orbitRadius * (1 + (state.exclusives.petalBloom || 0) * 0.16) * clone.snapshot.rangeMultiplier;
    const petalSize = stats.size * clone.snapshot.projectileSizeMultiplier;
    const healLevel = state.exclusives.petalSustain || 0;
    const skillRecord = this.createSkillRecord("petalOrbit", state, clone.snapshot);

    for (let index = 0; index < count; index += 1) {
      const angle = clone.orbitAngle * stats.angularSpeed + (Math.PI * 2 * index) / count;
      const petal = {
        x: clone.x + Math.cos(angle) * orbitRadius,
        y: clone.y + Math.sin(angle) * orbitRadius,
        radius: petalSize,
      };

      for (const enemy of this.enemies) {
        if (clone.orbitHitCooldowns[enemy.id] > 0) {
          continue;
        }
        if (circleDistance(petal, enemy) <= petal.radius + enemy.radius) {
          clone.orbitHitCooldowns[enemy.id] = 0.28;
          this.withSkillTriggerContext({
            skillId: "petalOrbit",
            origin: { x: clone.x, y: clone.y },
            snapshot: clone.snapshot,
            skillRecord,
          }, () => {
            this.damageEnemy(enemy, this.rollDamage(stats.damage), {
              sourceSkillId: "petalOrbit",
              castOriginX: clone.x,
              castOriginY: clone.y,
              skillRecord,
            });
          });
          if (healLevel > 0) {
            this.player.health = Math.min(this.player.maxHealth, this.player.health + 0.2 * healLevel);
          }
        }
      }
    }
  }

  updateMeteors(delta) {
    const next = [];
    for (const meteor of this.meteors) {
      meteor.progress += delta / meteor.fallTime;
      meteor.spin += delta * 7.5;
      if (meteor.progress < 1) {
        next.push(meteor);
        continue;
      }

      for (const enemy of this.enemies) {
        if (circleDistance({ x: meteor.targetX, y: meteor.targetY }, enemy) <= meteor.radius + enemy.radius) {
          this.damageEnemy(enemy, meteor.damage, meteor);
          if (meteor.slowLevel > 0) {
            enemy.slowTimer = Math.max(enemy.slowTimer, 1.2 + meteor.slowLevel * 0.6);
          }
          if (meteor.vulnLevel > 0) {
            this.applyVulnerable(enemy, 0.18 + meteor.vulnLevel * 0.14, 3.5 + meteor.vulnLevel * 0.8);
          }
        }
      }

      this.spawnSkillEffect({
        kind: "meteorBurst",
        x: meteor.targetX,
        y: meteor.targetY,
        radius: meteor.radius,
        duration: 0.3,
        color: meteor.color,
        accent: "#fff1df",
      });

      if (meteor.bloom === "orchid") {
        this.spawnSkillEffect({
          kind: "orchidBloom",
          x: meteor.targetX,
          y: meteor.targetY,
          radius: meteor.radius * 1.5,
          duration: 0.55,
          color: meteor.color || definitionColor("orchidComet"),
          accent: "#f0ccff",
        });
      }

      // 醉兰花粉: a visible lingering pollen haze marks the debuffed zone.
      if (meteor.pollenLevel > 0) {
        this.spawnSkillEffect({
          kind: "orchidPollen",
          x: meteor.targetX,
          y: meteor.targetY,
          radius: meteor.radius * (1.3 + meteor.pollenLevel * 0.25),
          duration: 1.1 + meteor.pollenLevel * 0.3,
          color: meteor.color || definitionColor("orchidComet"),
          accent: "#f0ccff",
        });
      }

      if (meteor.scorchLevel > 0) {
        this.spawnField({
          sourceSkillId: meteor.sourceSkillId || "meteorSeed",
          x: meteor.targetX,
          y: meteor.targetY,
          radius: meteor.radius * (0.56 + meteor.scorchLevel * 0.08),
          duration: 1.9 + meteor.scorchLevel * 0.7,
          tickInterval: 0.28,
          damage: meteor.damage * 0.16 * meteor.scorchLevel,
          slowLevel: 0,
          healLevel: 0,
          burnLevel: 1 + meteor.scorchLevel,
          color: "rgba(255, 146, 98, 0.2)",
          edgeColor: "rgba(255, 222, 180, 0.86)",
        });
      }

      if (meteor.shardLevel > 0) {
        this.spawnMeteorShards(meteor);
      }

      // 大棱镜彗星: the core stays planted and keeps firing after the impact.
      if (meteor.prismTurret) {
        this.plantPrismTurret(meteor);
      }
    }

    this.meteors = next;
  }

  updateBeacons(delta) {
    const next = [];
    for (const beacon of this.beacons) {
      beacon.duration -= delta;
      beacon.shotClock -= delta;
      beacon.pulse += delta * 2.1;

      if (beacon.shotClock <= 0) {
        beacon.shotClock += beacon.shotInterval;
        if (beacon.kind === "emberTree") {
          const target = this.findNearestEnemy(beacon.x, beacon.y);
          if (target && circleDistance(beacon, target) <= beacon.range + target.radius) {
            const direction = this.getDirectionVector(target.x - beacon.x, target.y - beacon.y);
            const speed = 250;
            this.projectiles.push({
              id: crypto.randomUUID(),
              kind: "emberFireball",
              skillId: "emberFireball",
              sourceSkillId: "emberSeed",
              x: beacon.x,
              y: beacon.y,
              vx: direction.x * speed,
              vy: direction.y * speed,
              speed,
              radius: 8,
              damage: beacon.damage,
              pierce: 0,
              maxDistance: beacon.range,
              distanceTravelled: 0,
              color: beacon.color,
              recentHits: {},
            });
          }

          if (beacon.duration > 0) {
            next.push(beacon);
          }
          continue;
        }

        // 大棱镜彗星: the planted core fires piercing beams at whatever is nearest.
        // 棱镜碎界 adds beams, each locking a different target.
        if (beacon.kind === "prismTurret") {
          const marks = this.findNearestEnemies(beacon.x, beacon.y, beacon.beams).filter(
            (enemy) => circleDistance(beacon, enemy) <= beacon.range + enemy.radius,
          );
          for (const mark of marks) {
            // The beam pierces: everything on the segment out to the mark is hit.
            const reach = Math.hypot(mark.x - beacon.x, mark.y - beacon.y);
            const dirX = (mark.x - beacon.x) / (reach || 1);
            const dirY = (mark.y - beacon.y) / (reach || 1);
            const endX = beacon.x + dirX * (reach + 40);
            const endY = beacon.y + dirY * (reach + 40);
            for (const enemy of this.enemies) {
              if (enemy.isSoul) continue;
              if (pointToSegmentDistance(enemy.x, enemy.y, beacon.x, beacon.y, endX, endY) > enemy.radius + 12) continue;
              this.damageEnemy(enemy, beacon.damage, beacon);
              if (beacon.shatterLevel > 0) {
                this.applyVulnerable(enemy, 0.16 + beacon.shatterLevel * 0.12, 2.8 + beacon.shatterLevel * 0.6);
              }
            }
            this.spawnSkillEffect({
              kind: "prismBeam",
              x: beacon.x,
              y: beacon.y,
              targetX: endX,
              targetY: endY,
              duration: 0.18,
              color: beacon.color,
              accent: "#ffffff",
              thickness: 4 + beacon.shatterLevel * 1.6,
            });
          }
          if (beacon.duration > 0) {
            next.push(beacon);
          }
          continue;
        }

        const targets = this.findNearestEnemies(beacon.x, beacon.y, 1 + beacon.chainLevel)
          .filter((enemy) => circleDistance(beacon, enemy) <= beacon.range + enemy.radius)
          .slice(0, 1 + beacon.chainLevel);

        if (targets.length > 0) {
          let previous = { x: beacon.x, y: beacon.y };
          for (let index = 0; index < targets.length; index += 1) {
            const enemy = targets[index];
            const damageScale = index === 0 ? 1 : 0.55 + beacon.chainLevel * 0.08;
            this.damageEnemy(enemy, beacon.damage * damageScale, beacon);
            if (beacon.wardLevel > 0) {
              enemy.slowTimer = Math.max(enemy.slowTimer, 0.32 + beacon.wardLevel * 0.24);
              this.player.health = Math.min(this.player.maxHealth, this.player.health + 0.28 * beacon.wardLevel);
            }
            this.spawnSkillEffect({
              kind: "lotusBeam",
              x: previous.x,
              y: previous.y,
              targetX: enemy.x,
              targetY: enemy.y,
              duration: 0.16,
              color: beacon.color,
              accent: "#fff2c9",
              thickness: Math.max(2, 4 - index),
            });
            previous = { x: enemy.x, y: enemy.y };
          }
        }
      }

      if (beacon.duration > 0) {
        next.push(beacon);
      }
    }

    this.beacons = next;
  }

  explodeDewChain(mine) {
    const radius = mine.explosionRadius;
    this.spawnSkillEffect({
      kind: "dewPop",
      x: mine.x,
      y: mine.y,
      radius: radius * 0.78,
      duration: 0.3,
      color: mine.color || "#8adfd6",
      accent: "#eafff8",
    });

    for (const enemy of this.enemies) {
      if (circleDistance(mine, enemy) <= radius + enemy.radius) {
        this.damageEnemy(enemy, mine.damage, mine);
        if (mine.soakLevel > 0) {
          enemy.slowTimer = Math.max(enemy.slowTimer, 0.9 + mine.soakLevel * 0.4);
        }
      }
    }

    this.player.health = Math.min(this.player.maxHealth, this.player.health + 1.8 + mine.mendLevel * 1.2);
    if (mine.mendLevel > 0) {
      this.spawnField({
        sourceSkillId: "dewdropMine",
        x: mine.x,
        y: mine.y,
        radius: radius * 0.58,
        duration: 1.5 + mine.mendLevel * 0.5,
        tickInterval: 0.4,
        damage: mine.damage * 0.05,
        slowLevel: 1,
        healLevel: mine.mendLevel,
        burnLevel: 0,
        color: "rgba(138, 223, 214, 0.18)",
        edgeColor: "rgba(224, 255, 248, 0.8)",
      });
    }

    if (mine.hops > 0) {
      const nextTarget = this.findNearestEnemies(mine.x, mine.y, 16).find(
        (enemy) => !mine.hitIds.has(enemy.id) && Math.hypot(enemy.x - mine.x, enemy.y - mine.y) <= mine.chainRange + enemy.radius,
      );
      if (nextTarget) {
        mine.hitIds.add(nextTarget.id);
        this.mines.push({
          id: crypto.randomUUID(),
          kind: "dewChain",
          sourceSkillId: "dewdropMine",
          x: nextTarget.x,
          y: nextTarget.y,
          radius: mine.radius,
          explosionRadius: Math.max(42, radius * 0.78),
          damage: mine.damage * 0.72,
          armTime: 0.14,
          duration: 1.4,
          hops: mine.hops - 1,
          chainRange: mine.chainRange,
          soakLevel: mine.soakLevel,
          mendLevel: mine.mendLevel,
          hitIds: mine.hitIds,
          color: mine.color,
        });
      }
    }
  }

  explodeMine(mine) {
    if (mine.kind === "dewChain") {
      this.explodeDewChain(mine);
      return;
    }

    for (const enemy of this.enemies) {
      if (circleDistance(mine, enemy) <= mine.explosionRadius + enemy.radius) {
        this.damageEnemy(enemy, mine.damage, mine);
      }
    }

    if (mine.burstLevel > 0) {
      const count = 4 + mine.burstLevel * 2;
      const speed = 210 + mine.burstLevel * 30;
      for (let index = 0; index < count; index += 1) {
        const angle = (Math.PI * 2 * index) / count;
        this.projectiles.push({
          id: crypto.randomUUID(),
          skillId: mine.sourceSkillId ? `${mine.sourceSkillId}Shard` : "sporeShard",
          sourceSkillId: mine.sourceSkillId || "mushroomMine",
          x: mine.x,
          y: mine.y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          speed,
          radius: 5,
          damage: mine.damage * 0.34,
          pierce: 0,
          maxDistance: 110 + mine.burstLevel * 20,
          distanceTravelled: 0,
          color: mine.color || "#f3d7aa",
          slowLevel: 0,
          burstLevel: 0,
          hasBurst: true,
        });
      }
    }

    if (mine.toxicLevel > 0) {
      const bloom = mine.toxicBloom || 0;
      this.spawnField({
        sourceSkillId: mine.sourceSkillId || "mushroomMine",
        x: mine.x,
        y: mine.y,
        radius: mine.explosionRadius * (0.72 + bloom * 0.28),
        duration: 2.8 + mine.toxicLevel * 0.8 + bloom * 1.6,
        tickInterval: 0.38,
        damage: mine.damage * 0.16 * mine.toxicLevel,
        slowLevel: 1 + bloom,
        healLevel: 0,
        burnLevel: mine.toxicLevel,
        color: `${mine.color || "#bcd670"}33`,
        edgeColor: mine.color || "rgba(240, 255, 200, 0.78)",
      });
    }
  }

  explodeEmberSeed(mine) {
    const radius = 84;
    this.spawnSkillEffect({
      kind: "meteorBurst",
      x: mine.x,
      y: mine.y,
      radius,
      duration: 0.28,
      color: "rgba(255, 154, 96, 0.92)",
      accent: "rgba(255, 239, 208, 0.86)",
    });

    for (const enemy of this.enemies) {
      if (circleDistance(mine, enemy) <= radius + enemy.radius) {
        this.damageEnemy(enemy, mine.damage, mine);
      }
    }
  }

  growEmberTree(mine) {
    if (this.specialState.emberSlowStacks < 5) {
      this.specialState.emberSlowStacks += 1;
      this.player.speed *= 0.95;
    }

    this.spawnSkillEffect({
      kind: "mirrorClone",
      x: mine.x,
      y: mine.y,
      radius: 26,
      duration: 0.52,
      color: "rgba(255, 173, 109, 0.32)",
      accent: "rgba(255, 248, 232, 0.82)",
    });

    this.beacons.push({
      id: crypto.randomUUID(),
      kind: "emberTree",
      x: mine.x,
      y: mine.y,
      radius: 22,
      duration: 8,
      shotClock: 0.2,
      shotInterval: 0.5,
      damage: mine.damage * 0.7,
      range: 240,
      chainLevel: 0,
      wardLevel: 0,
      pulse: randomBetween(0, Math.PI * 2),
      color: "#ff9d63",
    });
  }

  updateOrbitals(delta) {
    const state = this.skillStates.petalOrbit;
    if (!state) {
      return;
    }

    const definition = getSkillDefinition("petalOrbit");
    const stats = definition.statsByLevel[state.level - 1];
    const count = stats.count + (state.exclusives.petalCount || 0) + this.getSummonCountBonus("petalOrbit");
    const sizeScale = 1 + (state.exclusives.petalBloom || 0) * 0.2;
    const radius = stats.orbitRadius * this.player.rangeMultiplier * sizeScale;
    const hitSize = stats.size * this.player.projectileSizeMultiplier * sizeScale;
    const healLevel = state.exclusives.petalSustain || 0;

    this.orbitAngle += delta * stats.angularSpeed;
    for (let index = 0; index < count; index += 1) {
      const angle = this.orbitAngle + (Math.PI * 2 * index) / count;
      const orb = {
        x: this.player.x + Math.cos(angle) * radius,
        y: this.player.y + Math.sin(angle) * radius,
        radius: hitSize,
      };

      for (const enemy of this.enemies) {
        enemy.hitCooldowns.petalOrbit = Math.max(0, (enemy.hitCooldowns.petalOrbit || 0) - delta);
        if (enemy.hitCooldowns.petalOrbit > 0) {
          continue;
        }
        if (circleDistance(orb, enemy) <= orb.radius + enemy.radius) {
          enemy.hitCooldowns.petalOrbit = 0.28;
          this.damageEnemy(enemy, this.rollDamage(stats.damage), {
            sourceSkillId: "petalOrbit",
            castOriginX: this.player.x,
            castOriginY: this.player.y,
            skillRecord: {
              skillId: "petalOrbit",
              level: state.level,
              exclusives: { ...(state.exclusives || {}) },
              glowColor: null,
              snapshot: this.captureSkillSnapshot(),
            },
            echoDepth: 0,
            echoDamageScale: 1,
          });
          if (healLevel > 0) {
            this.player.health = Math.min(this.player.maxHealth, this.player.health + 0.55 * healLevel);
          }
        }
      }
    }
  }

  updateEnemies(delta) {
    const remaining = [];
    for (const enemy of this.enemies) {
      // 灵魂剥离: a soul is an inert replay of its owner. Handled entirely here so it never
      // attacks, never deals contact damage, and never runs death rewards.
      if (enemy.isSoul) {
        const owner = this.findEnemyById(enemy.soulOwnerId);
        if (!owner || owner.health <= 0) {
          // The body is gone, so the soul dissipates with it.
          this.spawnSkillEffect({
            kind: "soulStrip",
            x: enemy.x,
            y: enemy.y,
            radius: enemy.radius * 1.6,
            duration: 0.4,
            color: "#b9a6ff",
            accent: "#f1ebff",
          });
          continue;
        }

        // Shared health pool: the soul always mirrors the body's bar.
        enemy.health = owner.health;
        enemy.maxHealth = owner.maxHealth;
        if (enemy.hitFlash > 0) {
          enemy.hitFlash = Math.max(0, enemy.hitFlash - delta);
        }

        const replay = this.getDelayedTrailPosition(owner, SOUL_FOLLOW_DELAY);
        if (replay) {
          enemy.x = replay.x;
          enemy.y = replay.y;
        }

        remaining.push(enemy);
        continue;
      }

      if (enemy.health <= 0) {
        this.handleEnemyDefeat(enemy);
        continue;
      }

      // Record the movement trail an elite/boss hands to its stripped soul.
      if (enemy.soulTrail) {
        const trailNow = this.session?.elapsed ?? 0;
        enemy.soulTrail.push({ x: enemy.x, y: enemy.y, t: trailNow });
        while (enemy.soulTrail.length > 0 && trailNow - enemy.soulTrail[0].t > SOUL_TRAIL_RETENTION) {
          enemy.soulTrail.shift();
        }
      }

      if (enemy.burnTimer > 0) {
        enemy.burnTimer -= delta;
        enemy.health -= enemy.burnDamage * delta;
      }

      if (enemy.hitFlash > 0) {
        enemy.hitFlash = Math.max(0, enemy.hitFlash - delta);
      }

      if (enemy.vulnerableTimer > 0) {
        enemy.vulnerableTimer = Math.max(0, enemy.vulnerableTimer - delta);
        if (enemy.vulnerableTimer <= 0) {
          enemy.vulnerableMult = 0;
        }
      }

      if (enemy.armorShredTimer > 0) {
        enemy.armorShredTimer = Math.max(0, enemy.armorShredTimer - delta);
        if (enemy.armorShredTimer <= 0) {
          enemy.armorShredStacks = 0;
        }
      }

      // 时间折叠 decays as a whole: let the window lapse and the banked stacks are lost
      // without collapsing, so the skill rewards re-applying the dial in time.
      if (enemy.timeFoldTimer > 0) {
        enemy.timeFoldTimer = Math.max(0, enemy.timeFoldTimer - delta);
        if (enemy.timeFoldTimer <= 0) {
          enemy.timeFoldStacks = 0;
        }
      }

      // Grip lapses shortly after leaving whatever applied it, so walking out of a dial
      // or a honey pool is a real escape rather than a lingering debuff.
      if (enemy.gripTimer > 0) {
        enemy.gripTimer = Math.max(0, enemy.gripTimer - delta);
        if (enemy.gripTimer <= 0) {
          enemy.gripSlow = 0;
        }
      }

      // 蓝焰燎原: a burning enemy lays a trail of fire and can pass it on.
      if (enemy.flameTorch > 0) {
        this.updateFlameTorch(enemy, delta);
      }

      // 孢毒 ticks straight off health (it must not re-enter damageEnemy, or a DoT would
      // roll crits and re-trigger 残响 every frame).
      if (enemy.sporeTimer > 0 && enemy.sporeStacks > 0) {
        enemy.sporeTimer = Math.max(0, enemy.sporeTimer - delta);
        enemy.health -= enemy.sporeTickDamage * enemy.sporeStacks * delta;
        // 孢潮蔓延: a poisoned body keeps seeding its neighbours.
        if (enemy.sporeBloom > 0) {
          enemy.sporeSpreadClock -= delta;
          if (enemy.sporeSpreadClock <= 0) {
            enemy.sporeSpreadClock = SPORE_CONTAGION_INTERVAL;
            this.spreadSporePoison(enemy);
          }
        }
        if (enemy.sporeTimer <= 0) {
          enemy.sporeStacks = 0;
          enemy.sporeTickDamage = 0;
          enemy.sporeBloom = 0;
        }
      }

      if (enemy.freezeTimer > 0) {
        enemy.freezeTimer = Math.max(0, enemy.freezeTimer - delta);
        enemy.slowTimer = Math.max(enemy.slowTimer, enemy.freezeTimer);
        remaining.push(enemy);
        continue;
      }

      const chaseTarget = this.getEnemyChaseTarget(enemy);
      let direction = this.getDirectionVector(chaseTarget.x - enemy.x, chaseTarget.y - enemy.y);
      // 蕨影迷宫「迷途」：打转期间不追击，沿着缓慢转动的方向游走。
      if (enemy.confuseTimer > 0) {
        enemy.confuseTimer = Math.max(0, enemy.confuseTimer - delta);
        enemy.confuseAngle = (enemy.confuseAngle || 0) + delta * 4;
        direction = { x: Math.cos(enemy.confuseAngle), y: Math.sin(enemy.confuseAngle) };
      }
      // 时间折叠 also drags on movement, which is the only action economy an elite has,
      // and grip (钟域 dial / 蜜沼) removes a flat fraction on top of that.
      const grip = enemy.gripTimer > 0 ? enemy.gripSlow || 0 : 0;
      const slowFactor = ((enemy.slowTimer > 0 ? 0.68 : 1) / this.getTimeFoldStretch(enemy)) * (1 - grip) * this.getEnemyAuraSpeedScale();
      enemy.slowTimer = Math.max(0, enemy.slowTimer - delta);
      enemy.contactCooldown = Math.max(0, enemy.contactCooldown - delta);
      if (enemy.boss) {
        this.updateBossBehavior(enemy, delta);
        this.updateBossAttack(enemy, delta);
      }

      // A charging boss overrides normal pursuit for the duration of its dash.
      if (enemy.chargeTime > 0) {
        enemy.chargeTime = Math.max(0, enemy.chargeTime - delta);
        enemy.x = clamp(enemy.x + enemy.chargeVx * delta, enemy.radius, ARENA.width - enemy.radius);
        enemy.y = clamp(enemy.y + enemy.chargeVy * delta, enemy.radius, ARENA.height - enemy.radius);
      } else if (!(enemy.bossWindupFor > 0)) {
        enemy.x += direction.x * enemy.speed * slowFactor * delta;
        enemy.y += direction.y * enemy.speed * slowFactor * delta;
      }
      if (this.specialState.frostBudZone) {
        this.pushEnemyOutOfFrostBud(enemy, this.specialState.frostBudZone);
      }
      const ivyWallUp = this.isIvyWallUp();
      if (ivyWallUp) {
        this.pushEnemyOutOfIvyWall(enemy);
      }

      if (!ivyWallUp && circleDistance(enemy, this.player) <= enemy.radius + this.player.radius && enemy.contactCooldown <= 0) {
        enemy.contactCooldown = 0.85;
        this.damagePlayer(enemy.contactDamage || enemy.damage);
      }

      remaining.push(enemy);
    }

    this.enemies = remaining;
  }

  // Boss fight structure: phase transitions, the shield -> break -> vulnerable cycle,
  // telegraphed specials and guard summons. Runs every frame for each living boss.
  updateBossBehavior(enemy, delta) {
    const profile = this.session?.difficultyProfile || getDifficultyProfile(1);

    if (enemy.bossVulnerableFor > 0) {
      enemy.bossVulnerableFor = Math.max(0, enemy.bossVulnerableFor - delta);
    }
    // 时间折叠 stretches every clock the boss runs on. The stagger window above is
    // deliberately excluded — that one belongs to the player.
    const foldDelta = delta / this.getTimeFoldStretch(enemy);
    // While winding up a charge the boss plants itself, so the telegraphed lane matches
    // the dash that follows and the player gets a clear tell.
    if (enemy.bossWindupFor > 0) {
      enemy.bossWindupFor = Math.max(0, enemy.bossWindupFor - foldDelta);
    }

    // Phase transitions at two thirds and one third health.
    const ratio = enemy.maxHealth > 0 ? enemy.health / enemy.maxHealth : 1;
    const nextPhase = ratio <= 0.34 ? 3 : ratio <= 0.67 ? 2 : 1;
    if (nextPhase > (enemy.bossPhase || 1)) {
      enemy.bossPhase = nextPhase;
      this.onBossPhaseChange(enemy, nextPhase);
    }

    if (enemy.bossShieldHp > 0) {
      // An unbroken shield expires on its own, so it can never stall the fight.
      enemy.bossShieldTimer -= delta;
      if (enemy.bossShieldTimer <= 0) {
        enemy.bossShieldHp = 0;
        enemy.bossShieldMax = 0;
        enemy.bossShieldClock = BOSS_SHIELD_INTERVAL;
        this.callbacks.onToast?.("Boss 护盾消散");
      }
    } else if (enemy.bossVulnerableFor <= 0) {
      // Shield cycle — only while not already shielded or staggered.
      enemy.bossShieldClock -= foldDelta;
      if (enemy.bossShieldClock <= 0) {
        this.raiseBossShield(enemy);
      }
    }

    // Telegraphed specials take the place of some bullet volleys.
    if (enemy.bossVulnerableFor <= 0) {
      enemy.bossSpecialClock -= foldDelta;
      if (enemy.bossSpecialClock <= 0) {
        enemy.bossSpecialClock = Math.max(3.2, BOSS_SPECIAL_INTERVAL - (enemy.bossPhase || 1) * 1.1);
        this.fireBossSpecial(enemy, profile);
      }
    }

    // Guard summons from phase 2 onward give the player something to clear.
    if ((enemy.bossPhase || 1) >= 2 && enemy.bossVulnerableFor <= 0) {
      enemy.bossSummonClock -= foldDelta;
      if (enemy.bossSummonClock <= 0) {
        enemy.bossSummonClock = (enemy.bossPhase || 1) >= 3 ? 12 : 17;
        this.summonBossGuards(enemy);
      }
    }
  }

  onBossPhaseChange(enemy, phase) {
    // A phase break clears incoming fire (a breather), then the boss escalates.
    this.enemyProjectiles = [];
    enemy.bossSpecialClock = Math.min(enemy.bossSpecialClock, 1.3);
    enemy.attackClock = Math.max(enemy.attackClock, 1.5);
    enemy.speed *= 1.07;
    if (phase === 2) {
      enemy.bossSummonClock = 4;
    }
    this.addScreenShake(14);
    this.audio?.playKill(true);
    this.callbacks.onToast?.(`Boss 进入第 ${phase} 阶段`);
    this.spawnSkillEffect({
      kind: "bossPhase",
      x: enemy.x,
      y: enemy.y,
      radius: enemy.radius * 3,
      duration: 0.7,
      color: enemy.detailColor || enemy.accent || "#ffd9a8",
      accent: "#ffffff",
    });
  }

  raiseBossShield(enemy) {
    enemy.bossShieldMax = Math.max(1, Math.ceil(enemy.maxHealth * BOSS_SHIELD_HP_RATIO));
    enemy.bossShieldHp = enemy.bossShieldMax;
    enemy.bossShieldTimer = BOSS_SHIELD_DURATION;
    this.callbacks.onToast?.("Boss 展开护盾 — 打破它");
    this.spawnSkillEffect({
      kind: "bossShield",
      x: enemy.x,
      y: enemy.y,
      radius: enemy.radius * 1.9,
      duration: 0.6,
      color: enemy.accent || "#9fd0ff",
      accent: "#ffffff",
    });
  }

  // Breaking the shield staggers the boss: fire stops and it takes amplified damage.
  breakBossShield(enemy) {
    enemy.bossShieldHp = 0;
    enemy.bossShieldMax = 0;
    enemy.bossShieldTimer = 0;
    enemy.bossShieldClock = BOSS_SHIELD_INTERVAL;
    enemy.bossVulnerableFor = BOSS_VULNERABLE_DURATION;
    // Breaking the shield also cancels any dash it was committed to.
    enemy.chargeTime = 0;
    enemy.bossWindupFor = 0;
    this.enemyProjectiles = [];
    enemy.attackClock = Math.max(enemy.attackClock, BOSS_VULNERABLE_DURATION);
    this.triggerHitStop(0.09);
    this.addScreenShake(18);
    this.audio?.playKill(true);
    this.callbacks.onToast?.("护盾破碎！弱点暴露");
    this.spawnSkillEffect({
      kind: "bossShieldBreak",
      x: enemy.x,
      y: enemy.y,
      radius: enemy.radius * 2.6,
      duration: 0.6,
      color: "#ffe9a8",
      accent: "#ffffff",
    });
  }

  fireBossSpecial(enemy, profile) {
    enemy.bossSpecialIndex = (enemy.bossSpecialIndex || 0) + 1;
    if (enemy.bossSpecialIndex % 2 === 0) {
      this.spawnBossChargeLane(enemy, profile);
    } else {
      this.spawnBossGroundSlam(enemy, profile, false);
    }
    // The final phase layers a second, offset slam to force real repositioning.
    if ((enemy.bossPhase || 1) >= 3 && Math.random() < 0.55) {
      this.spawnBossGroundSlam(enemy, profile, true);
    }
  }

  summonBossGuards(enemy) {
    const elapsed = this.session?.elapsed ?? 0;
    const profile = this.session?.difficultyProfile || getDifficultyProfile(1);
    const eligible = (this.getAvailableMonsters(elapsed, profile) || []).filter((item) => !item.boss && !item.elite);
    if (eligible.length === 0) {
      return;
    }
    const count = (enemy.bossPhase || 1) >= 3 ? 3 : 2;
    for (let index = 0; index < count; index += 1) {
      const definition = eligible[Math.floor(Math.random() * eligible.length)];
      const guard = this.createEnemy(definition);
      const angle = (Math.PI * 2 * index) / count + randomBetween(-0.5, 0.5);
      const distance = enemy.radius + 80;
      guard.x = clamp(enemy.x + Math.cos(angle) * distance, 24, ARENA.width - 24);
      guard.y = clamp(enemy.y + Math.sin(angle) * distance, 24, ARENA.height - 24);
      this.enemies.push(guard);
    }
    this.callbacks.onToast?.("Boss 召唤护卫");
  }

  // The warning window is what the player actually reacts to, and reactions happen in
  // wall-clock time. At 2x speed the sim steps twice per frame, so a telegraph measured
  // in game-seconds would feel half as long — stretch it to keep the window honest.
  getTelegraphSeconds(baseSeconds) {
    return baseSeconds * Math.max(1, this.gameSpeedMultiplier || 1);
  }

  // Telegraphed damage is capped as a share of max health so a dodgeable tell always
  // leaves the player alive to learn from the mistake.
  getTelegraphedDamage(enemy, ratio, maxHpFraction) {
    const raw = (enemy.damage || 20) * ratio;
    const cap = Math.max(1, this.player.maxHealth * maxHpFraction);
    return Math.max(1, Math.ceil(Math.min(raw, cap)));
  }

  // A telegraphed ground slam: a warning ring appears, then detonates. Dodgeable by
  // simply walking out, which is the point — it rewards positioning over sustain.
  spawnBossGroundSlam(enemy, profile, offset = false) {
    const radius = (enemy.radius * 1.4 + 68) * (1 + (enemy.bossPhase || 1) * 0.07);
    let targetX = this.player.x;
    let targetY = this.player.y;
    if (offset) {
      const angle = Math.random() * Math.PI * 2;
      targetX += Math.cos(angle) * radius * 0.95;
      targetY += Math.sin(angle) * radius * 0.95;
    }
    const telegraph = this.getTelegraphSeconds(BOSS_SLAM_TELEGRAPH);
    this.bossHazards.push({
      id: crypto.randomUUID(),
      kind: "groundSlam",
      ownerId: enemy.id,
      x: clamp(targetX, 30, ARENA.width - 30),
      y: clamp(targetY, 30, ARENA.height - 30),
      radius,
      telegraph,
      maxTelegraph: telegraph,
      damage: this.getTelegraphedDamage(enemy, BOSS_SLAM_DAMAGE_RATIO, BOSS_SLAM_MAX_HP_FRACTION),
      color: enemy.detailColor || enemy.accent || "#ffb27a",
    });
  }

  // A telegraphed charge: the lane lights up, then the boss dashes down it.
  spawnBossChargeLane(enemy, profile) {
    const angle = Math.atan2(this.player.y - enemy.y, this.player.x - enemy.x);
    const telegraph = this.getTelegraphSeconds(BOSS_CHARGE_TELEGRAPH);
    // The boss plants itself for exactly as long as the lane is lit.
    enemy.bossWindupFor = telegraph;
    this.bossHazards.push({
      id: crypto.randomUUID(),
      kind: "chargeLane",
      ownerId: enemy.id,
      x: enemy.x,
      y: enemy.y,
      angle,
      length: 720,
      halfWidth: enemy.radius * 0.9 + 24,
      telegraph,
      maxTelegraph: telegraph,
      damage: this.getTelegraphedDamage(enemy, BOSS_CHARGE_DAMAGE_RATIO, BOSS_CHARGE_MAX_HP_FRACTION),
      color: enemy.accent || "#ff9d7a",
    });
  }

  isPlayerInBossLane(hazard) {
    const dx = this.player.x - hazard.x;
    const dy = this.player.y - hazard.y;
    const ax = Math.cos(hazard.angle);
    const ay = Math.sin(hazard.angle);
    const along = dx * ax + dy * ay;
    if (along < 0 || along > hazard.length) {
      return false;
    }
    const perpendicular = Math.abs(dx * -ay + dy * ax);
    return perpendicular <= hazard.halfWidth + this.player.radius;
  }

  updateBossHazards(delta) {
    const next = [];
    for (const hazard of this.bossHazards) {
      // Drop pending hazards whose owner died so nothing lands after the fight ends.
      const owner = this.findEnemyById(hazard.ownerId);
      if (!owner || owner.health <= 0) {
        continue;
      }

      hazard.telegraph -= delta;
      if (hazard.telegraph > 0) {
        next.push(hazard);
        continue;
      }

      if (hazard.kind === "groundSlam") {
        if (circleDistance(hazard, this.player) <= hazard.radius + this.player.radius) {
          this.damagePlayer(hazard.damage);
        }
        this.addScreenShake(12);
        this.spawnSkillEffect({
          kind: "bossSlamBurst",
          x: hazard.x,
          y: hazard.y,
          radius: hazard.radius,
          duration: 0.4,
          color: hazard.color,
          accent: "#fff3df",
        });
        continue;
      }

      if (hazard.kind === "chargeLane") {
        const chargeSpeed = 900;
        owner.chargeVx = Math.cos(hazard.angle) * chargeSpeed;
        owner.chargeVy = Math.sin(hazard.angle) * chargeSpeed;
        owner.chargeTime = hazard.length / chargeSpeed;
        if (this.isPlayerInBossLane(hazard)) {
          this.damagePlayer(hazard.damage);
        }
        this.addScreenShake(10);
        this.spawnSkillEffect({
          kind: "bossChargeBurst",
          x: hazard.x,
          y: hazard.y,
          targetX: hazard.x + Math.cos(hazard.angle) * hazard.length,
          targetY: hazard.y + Math.sin(hazard.angle) * hazard.length,
          radius: hazard.halfWidth,
          duration: 0.35,
          color: hazard.color,
          accent: "#fff0e4",
        });
        continue;
      }
    }
    this.bossHazards = next;
  }

  updateBossAttack(enemy, delta) {
    // Staggered bosses hold their fire — this is the player's burst window.
    if (enemy.bossVulnerableFor > 0) {
      return;
    }

    // 时间折叠 slows the clock itself rather than the boss's stats, so every stack
    // literally costs it volleys.
    enemy.attackClock -= delta / this.getTimeFoldStretch(enemy);
    if (enemy.attackClock > 0) {
      return;
    }

    const profile = this.session.difficultyProfile;
    enemy.attackPhase += 1;
    const tier = Math.max(1, enemy.bossTier || profile.level || 1);
    const tierPressure = Math.min(0.9, (tier - 1) * 0.035);
    const baseInterval = enemy.attackPattern === "cataclysm" ? 1.7 : 2.45;
    enemy.attackClock = Math.max(
      BOSS_ATTACK_MIN_INTERVAL,
      (baseInterval - tierPressure) / profile.bossAttackRateMultiplier,
    );

    if (enemy.attackPattern?.startsWith("advancedBoss-")) this.fireAdvancedBossPattern(enemy, profile);
    if (enemy.attackPattern === "petalFan") this.fireBossPetalFan(enemy, profile);
    if (enemy.attackPattern === "spiralBloom") this.fireBossSpiralBloom(enemy, profile);
    if (enemy.attackPattern === "crossBurst") this.fireBossCrossBurst(enemy, profile);
    if (enemy.attackPattern === "mothSwarm") this.fireBossMothSwarm(enemy, profile);
    if (enemy.attackPattern === "prismLance") this.fireBossPrismLance(enemy, profile);
    if (enemy.attackPattern === "sporeBurst") this.fireBossSporeBurst(enemy, profile);
    if (enemy.attackPattern === "tempestWheel") this.fireBossTempestWheel(enemy, profile);
    if (enemy.attackPattern === "eclipseRain") this.fireBossEclipseRain(enemy, profile);
    if (enemy.attackPattern === "lanternWall") this.fireBossLanternWall(enemy, profile);
    if (enemy.attackPattern === "cataclysm") this.fireBossCataclysm(enemy, profile);
  }

  spawnEnemyProjectile(config) {
    const angle = config.angle ?? 0;
    const tier = Math.max(1, config.bossTier || this.session?.difficultyLevel || 1);
    const tierBonus = Math.min(35, tier - 1);
    const lifeScale = ENEMY_PROJECTILE_BASE_LIFE_SCALE + tierBonus * 0.006;
    const damageScale = 0.9 + tierBonus * 0.008;
    const speed = (config.speed ?? 180) * (config.speedScale ?? 1);
    const baseLife = config.life ?? 6;
    const tunedLife = clamp(baseLife * lifeScale, Math.max(baseLife, ENEMY_PROJECTILE_MIN_LIFE), ENEMY_PROJECTILE_MAX_LIFE);
    this.enemyProjectiles.push({
      x: config.x,
      y: config.y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      speed,
      radius: config.radius ?? 9,
      damage: (config.damage ?? 12) * damageScale,
      life: tunedLife,
      color: config.color ?? "#ffffff",
      accentColor: config.accentColor ?? "rgba(255,255,255,0.7)",
      kind: config.kind ?? "orb",
      homingStrength: config.homingStrength ?? 0,
      angularVelocity: config.angularVelocity ?? 0,
      splitCount: config.splitCount ?? 0,
      splitDamageScale: config.splitDamageScale ?? 0.4,
      splitSpeed: config.splitSpeed ?? speed * 0.75,
      splitRadius: config.splitRadius ?? Math.max(4, (config.radius ?? 9) * 0.55),
      splitKind: config.splitKind ?? "seed",
      spawnedChildren: false,
      // 凝时钟域 slows bullets too; refreshed while inside a dial.
      gripSlow: 0,
      gripTimer: 0,
    });
  }

  spawnEnemySplitBurst(projectile) {
    for (let index = 0; index < projectile.splitCount; index += 1) {
      const angle = (Math.PI * 2 * index) / projectile.splitCount;
      this.spawnEnemyProjectile({
        x: projectile.x,
        y: projectile.y,
        angle,
        speed: projectile.splitSpeed,
        radius: projectile.splitRadius,
        damage: projectile.damage * projectile.splitDamageScale,
        life: 2.2,
        color: projectile.accentColor,
        accentColor: projectile.color,
        kind: projectile.splitKind,
      });
    }
  }

  spawnRegionalKinBurst(enemy) {
    if (!enemy.regionExclusive || !enemy.familyId) {
      return;
    }

    const baseDamage = Math.max(6, enemy.damage * 0.42);
    const playerAngle = Math.atan2(this.player.y - enemy.y, this.player.x - enemy.x);
    const profile = this.session?.difficultyProfile || getDifficultyProfile(1);
    const projectileSpeedMultiplier = profile.bossBulletSpeedMultiplier;

    if (enemy.familyId === "bud") {
      for (let index = 0; index < 5; index += 1) {
        this.spawnEnemyProjectile({
          x: enemy.x,
          y: enemy.y,
          angle: (Math.PI * 2 * index) / 5,
          speed: 140 * projectileSpeedMultiplier,
          radius: 6,
          damage: baseDamage * 0.55,
          life: 2.2,
          color: enemy.color,
          accentColor: enemy.detailColor,
          kind: "petal",
        });
      }
      return;
    }

    if (enemy.familyId === "serpent") {
      for (const offset of [-0.24, 0, 0.24]) {
        this.spawnEnemyProjectile({
          x: enemy.x,
          y: enemy.y,
          angle: playerAngle + offset,
          speed: 176 * projectileSpeedMultiplier,
          radius: 6,
          damage: baseDamage * 0.62,
          life: 2.5,
          color: enemy.color,
          accentColor: enemy.detailColor,
          kind: "seed",
        });
      }
      return;
    }

    if (enemy.familyId === "shell") {
      for (let index = 0; index < 4; index += 1) {
        this.spawnEnemyProjectile({
          x: enemy.x,
          y: enemy.y,
          angle: (Math.PI / 2) * index,
          speed: 210 * projectileSpeedMultiplier,
          radius: 7,
          damage: baseDamage * 0.72,
          life: 2.4,
          color: enemy.color,
          accentColor: enemy.detailColor,
          kind: "shard",
        });
      }
      return;
    }

    if (enemy.familyId === "moth") {
      for (const offset of [-0.32, 0, 0.32]) {
        this.spawnEnemyProjectile({
          x: enemy.x,
          y: enemy.y,
          angle: playerAngle + offset,
          speed: 156 * projectileSpeedMultiplier,
          radius: 6,
          damage: baseDamage * 0.54,
          life: 2.9,
          color: enemy.color,
          accentColor: enemy.detailColor,
          kind: "moth",
          homingStrength: 0.04,
        });
      }
      return;
    }

    if (enemy.familyId === "prism") {
      for (const offset of [-0.14, 0.14]) {
        this.spawnEnemyProjectile({
          x: enemy.x,
          y: enemy.y,
          angle: playerAngle + offset,
          speed: 246 * projectileSpeedMultiplier,
          radius: 7,
          damage: baseDamage * 0.82,
          life: 2.1,
          color: enemy.color,
          accentColor: enemy.detailColor,
          kind: "shard",
        });
      }
      return;
    }

    if (enemy.familyId === "spore") {
      for (let index = 0; index < 4; index += 1) {
        this.spawnEnemyProjectile({
          x: enemy.x,
          y: enemy.y,
          angle: (Math.PI * 2 * index) / 4 + Math.PI / 4,
          speed: 122 * projectileSpeedMultiplier,
          radius: 7,
          damage: baseDamage * 0.6,
          life: 2.4,
          color: enemy.color,
          accentColor: enemy.detailColor,
          kind: "seed",
          splitCount: 3,
          splitDamageScale: 0.42,
          splitSpeed: 158 * projectileSpeedMultiplier,
          splitRadius: 4.5,
          splitKind: "seed",
        });
      }
      return;
    }

    if (enemy.familyId === "tempest") {
      for (let index = 0; index < 6; index += 1) {
        this.spawnEnemyProjectile({
          x: enemy.x,
          y: enemy.y,
          angle: (Math.PI * 2 * index) / 6,
          speed: 172 * projectileSpeedMultiplier,
          radius: 6,
          damage: baseDamage * 0.58,
          life: 2.8,
          color: enemy.color,
          accentColor: enemy.detailColor,
          kind: "seed",
          angularVelocity: index % 2 === 0 ? 1.5 : -1.5,
        });
      }
      return;
    }

    if (enemy.familyId === "eclipse") {
      for (const offset of [-0.38, -0.12, 0.12, 0.38]) {
        this.spawnEnemyProjectile({
          x: enemy.x,
          y: enemy.y,
          angle: playerAngle + offset,
          speed: 228 * projectileSpeedMultiplier,
          radius: 6,
          damage: baseDamage * 0.65,
          life: 2.25,
          color: enemy.color,
          accentColor: enemy.detailColor,
          kind: "shard",
        });
      }
      return;
    }

    if (enemy.familyId === "lantern") {
      for (const angle of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
        this.spawnEnemyProjectile({
          x: enemy.x,
          y: enemy.y,
          angle,
          speed: 186 * projectileSpeedMultiplier,
          radius: 7,
          damage: baseDamage * 0.62,
          life: 2.9,
          color: enemy.color,
          accentColor: enemy.detailColor,
          kind: "lantern",
        });
      }
      return;
    }

    if (enemy.familyId === "twilight") {
      for (let index = 0; index < 6; index += 1) {
        this.spawnEnemyProjectile({
          x: enemy.x,
          y: enemy.y,
          angle: (Math.PI * 2 * index) / 6,
          speed: 206 * projectileSpeedMultiplier,
          radius: 7,
          damage: baseDamage * 0.74,
          life: 2.6,
          color: enemy.color,
          accentColor: enemy.detailColor,
          kind: index % 2 === 0 ? "petal" : "shard",
          splitCount: index % 2 === 0 ? 0 : 2,
          splitDamageScale: 0.36,
          splitSpeed: 148 * projectileSpeedMultiplier,
          splitRadius: 4.5,
          splitKind: "seed",
        });
      }
    }
  }

  fireAdvancedBossPattern(enemy, profile) {
    const patternIndex = Math.max(0, enemy.bossTier - 11);
    const baseAngle = Math.atan2(this.player.y - enemy.y, this.player.x - enemy.x);
    const speedScale = profile.bossBulletSpeedMultiplier;
    const damage = 15 + profile.level * 1.9 + patternIndex * 0.95;
    const color = enemy.color;
    const accentColor = enemy.detailColor || enemy.accent;
    const variant = patternIndex % 8;

    if (variant === 0) {
      const count = Math.min(8, 4 + Math.floor(patternIndex / 5));
      for (let index = 0; index < count; index += 1) {
        this.spawnEnemyProjectile({
          x: enemy.x,
          y: enemy.y,
          angle: baseAngle + (index - (count - 1) / 2) * 0.16,
          speed: (250 + patternIndex * 4) * speedScale,
          radius: 9,
          damage,
          life: 5.4,
          color,
          accentColor,
          kind: "prism",
          splitCount: enemy.attackPhase % 3 === 0 ? 2 : 0,
          splitSpeed: 160 * speedScale,
          splitRadius: 5,
          splitKind: "shard",
        });
      }
      return;
    }

    if (variant === 1) {
      for (let ring = 0; ring < 2; ring += 1) {
        const count = 6 + ring * 4;
        for (let index = 0; index < count; index += 1) {
          this.spawnEnemyProjectile({
            x: enemy.x,
            y: enemy.y,
            angle: enemy.attackPhase * 0.28 * (ring === 0 ? 1 : -1) + (Math.PI * 2 * index) / count,
            speed: (145 + ring * 48 + patternIndex * 3) * speedScale,
            radius: 8 + ring,
            damage: damage * (ring === 0 ? 0.72 : 0.9),
            life: 6.2,
            color,
            accentColor,
            kind: ring === 0 ? "seed" : "shard",
            angularVelocity: ring === 0 ? 0.7 : -0.46,
          });
        }
      }
      return;
    }

    if (variant === 2) {
      const lanes = 3 + (patternIndex % 3);
      for (let index = 0; index < lanes; index += 1) {
        const offset = (index - (lanes - 1) / 2) * 74;
        this.spawnEnemyProjectile({
          x: clamp(this.player.x + offset, 24, ARENA.width - 24),
          y: clamp(this.player.y - 460 - index * 18, 24, ARENA.height - 24),
          angle: Math.PI / 2,
          speed: (330 + patternIndex * 5) * speedScale,
          radius: 11,
          damage,
          life: 2.8,
          color,
          accentColor,
          kind: "eclipse",
          splitCount: enemy.attackPhase % 2 === 0 ? 3 : 0,
          splitSpeed: 140 * speedScale,
          splitRadius: 4,
        });
      }
      return;
    }

    if (variant === 3) {
      const count = Math.min(8, 5 + Math.floor(patternIndex / 7));
      for (let index = 0; index < count; index += 1) {
        const side = index % 2 === 0 ? -1 : 1;
        this.spawnEnemyProjectile({
          x: enemy.x + side * enemy.radius * 0.62,
          y: enemy.y - enemy.radius * 0.16,
          angle: baseAngle + side * (0.22 + index * 0.025),
          speed: (168 + patternIndex * 3) * speedScale,
          radius: 9,
          damage: damage * 0.82,
          life: 7,
          color,
          accentColor,
          kind: "moth",
          homingStrength: 0.035 + patternIndex * 0.001,
        });
      }
      return;
    }

    if (variant === 4) {
      const spread = 96;
      const horizontal = enemy.attackPhase % 2 === 0;
      for (let index = 0; index < 5; index += 1) {
        const offset = (index - 2) * spread;
        const x = horizontal ? clamp(this.player.x - 520, 24, ARENA.width - 24) : clamp(this.player.x + offset, 24, ARENA.width - 24);
        const y = horizontal ? clamp(this.player.y + offset, 24, ARENA.height - 24) : clamp(this.player.y - 420, 24, ARENA.height - 24);
        this.spawnEnemyProjectile({
          x,
          y,
          angle: horizontal ? 0 : Math.PI / 2,
          speed: (230 + patternIndex * 3) * speedScale,
          radius: 10,
          damage,
          life: 5.6,
          color,
          accentColor,
          kind: "lantern",
        });
      }
      return;
    }

    if (variant === 5) {
      const count = Math.min(10, 7 + Math.floor(patternIndex / 5));
      for (let index = 0; index < count; index += 1) {
        this.spawnEnemyProjectile({
          x: enemy.x,
          y: enemy.y,
          angle: baseAngle + (Math.PI * 2 * index) / count,
          speed: (180 + (index % 3) * 32) * speedScale,
          radius: 8,
          damage: damage * 0.82,
          life: 5.4,
          color,
          accentColor,
          kind: "gust",
          angularVelocity: index % 2 === 0 ? 0.62 : -0.62,
        });
      }
      return;
    }

    if (variant === 6) {
      this.fireBossSporeBurst(enemy, profile);
      return;
    }

    this.fireBossPetalFan(enemy, profile);
    if (enemy.attackPhase % 2 === 0) {
      this.fireBossMothSwarm(enemy, profile);
    }
  }

  fireBossPetalFan(enemy, profile) {
    const direction = this.getDirectionVector(this.player.x - enemy.x, this.player.y - enemy.y);
    const baseAngle = Math.atan2(direction.y, direction.x);
    const count = 5 + Math.floor(profile.level / 3);
    const spread = Math.PI / 2.7;
    const speed = 225 * profile.bossBulletSpeedMultiplier;
    for (let index = 0; index < count; index += 1) {
      const angle = baseAngle - spread / 2 + (spread * index) / Math.max(1, count - 1);
      this.spawnEnemyProjectile({
        x: enemy.x,
        y: enemy.y,
        angle,
        speed,
        radius: 12,
        damage: 14 + profile.level * 2,
        life: 6.5,
        color: enemy.color,
        accentColor: enemy.detailColor,
        kind: "petal",
      });
    }
  }

  fireBossSpiralBloom(enemy, profile) {
    const arms = 3;
    const baseAngle = enemy.attackPhase * 0.52;
    for (let arm = 0; arm < arms; arm += 1) {
      const angle = baseAngle + (Math.PI * 2 * arm) / arms;
      this.spawnEnemyProjectile({
        x: enemy.x,
        y: enemy.y,
        angle,
        speed: 170 * profile.bossBulletSpeedMultiplier,
        radius: 10,
        damage: 12 + profile.level * 1.8,
        life: 6.8,
        color: enemy.color,
        accentColor: enemy.detailColor,
        kind: "seed",
        angularVelocity: arm % 2 === 0 ? 1.2 : -1.2,
      });
      this.spawnEnemyProjectile({
        x: enemy.x,
        y: enemy.y,
        angle: angle + Math.PI / 6,
        speed: 150 * profile.bossBulletSpeedMultiplier,
        radius: 8,
        damage: 10 + profile.level * 1.4,
        life: 6.2,
        color: enemy.accent,
        accentColor: enemy.detailColor,
        kind: "seed",
        angularVelocity: arm % 2 === 0 ? -0.9 : 0.9,
      });
    }
  }

  fireBossCrossBurst(enemy, profile) {
    const diagonal = enemy.attackPhase % 2 === 0;
    const baseAngle = diagonal ? Math.PI / 4 : 0;
    for (let index = 0; index < 4; index += 1) {
      this.spawnEnemyProjectile({
        x: enemy.x,
        y: enemy.y,
        angle: baseAngle + (Math.PI / 2) * index,
        speed: 255 * profile.bossBulletSpeedMultiplier,
        radius: 11,
        damage: 14 + profile.level * 2.2,
        life: 5.8,
        color: enemy.color,
        accentColor: enemy.detailColor,
        kind: "shard",
      });
    }
  }

  fireBossMothSwarm(enemy, profile) {
    const count = 3 + Math.floor(profile.level / 3);
    const baseAngle = Math.atan2(this.player.y - enemy.y, this.player.x - enemy.x);
    for (let index = 0; index < count; index += 1) {
      const wingOffset = (index - (count - 1) / 2) * 16;
      this.spawnEnemyProjectile({
        x: enemy.x + wingOffset,
        y: enemy.y - enemy.radius * 0.2,
        angle: baseAngle + randomBetween(-0.28, 0.28),
        speed: 155 * profile.bossBulletSpeedMultiplier,
        radius: 10,
        damage: 13 + profile.level * 1.8,
        life: 7.4,
        color: enemy.color,
        accentColor: enemy.detailColor,
        kind: "moth",
        homingStrength: 0.045 + enemy.bossTier * 0.0025,
      });
    }
  }

  fireBossPrismLance(enemy, profile) {
    const baseAngle = Math.atan2(this.player.y - enemy.y, this.player.x - enemy.x);
    const sources = [
      { x: enemy.x - enemy.radius * 0.7, y: enemy.y - enemy.radius * 0.3 },
      { x: enemy.x, y: enemy.y - enemy.radius * 0.55 },
      { x: enemy.x + enemy.radius * 0.7, y: enemy.y - enemy.radius * 0.3 },
    ];

    for (const source of sources) {
      for (const offset of [-0.12, 0, 0.12]) {
        this.spawnEnemyProjectile({
          x: source.x,
          y: source.y,
          angle: baseAngle + offset,
          speed: 285 * profile.bossBulletSpeedMultiplier,
          radius: 9,
          damage: 15 + profile.level * 2.3,
          life: 5.2,
          color: enemy.color,
          accentColor: enemy.detailColor,
          kind: "prism",
        });
      }
    }
  }

  fireBossSporeBurst(enemy, profile) {
    const count = 4 + Math.floor(profile.level / 4);
    const baseAngle = enemy.attackPhase * 0.37;
    for (let index = 0; index < count; index += 1) {
      this.spawnEnemyProjectile({
        x: enemy.x,
        y: enemy.y,
        angle: baseAngle + (Math.PI * 2 * index) / count,
        speed: 135 * profile.bossBulletSpeedMultiplier,
        radius: 14,
        damage: 15 + profile.level * 1.7,
        life: 3.6,
        color: enemy.color,
        accentColor: enemy.detailColor,
        kind: "spore",
        splitCount: 2 + Math.floor(profile.level / 4),
        splitSpeed: 190 * profile.bossBulletSpeedMultiplier,
        splitRadius: 6,
        splitKind: "sporeShard",
      });
    }
  }

  fireBossTempestWheel(enemy, profile) {
    const outerCount = 8 + Math.floor(profile.level * 0.8);
    const innerCount = 5 + Math.floor(profile.level / 3);
    const baseAngle = enemy.attackPhase * 0.33;
    for (let index = 0; index < outerCount; index += 1) {
      this.spawnEnemyProjectile({
        x: enemy.x,
        y: enemy.y,
        angle: baseAngle + (Math.PI * 2 * index) / outerCount,
        speed: 220 * profile.bossBulletSpeedMultiplier,
        radius: 10,
        damage: 16 + profile.level * 1.8,
        life: 6.4,
        color: enemy.color,
        accentColor: enemy.detailColor,
        kind: "gust",
        angularVelocity: index % 2 === 0 ? 0.55 : -0.55,
      });
    }
    for (let index = 0; index < innerCount; index += 1) {
      this.spawnEnemyProjectile({
        x: enemy.x,
        y: enemy.y,
        angle: -baseAngle + (Math.PI * 2 * index) / innerCount,
        speed: 170 * profile.bossBulletSpeedMultiplier,
        radius: 8,
        damage: 12 + profile.level * 1.4,
        life: 5.5,
        color: enemy.accent,
        accentColor: enemy.detailColor,
        kind: "gust",
        angularVelocity: index % 2 === 0 ? -0.42 : 0.42,
      });
    }
  }

  fireBossEclipseRain(enemy, profile) {
    const count = 3 + Math.floor(profile.level / 3);
    for (let index = 0; index < count; index += 1) {
      const offset = (index - (count - 1) / 2) * 82;
      const x = clamp(this.player.x + offset + randomBetween(-18, 18), 24, ARENA.width - 24);
      const y = clamp(this.player.y - 420 - randomBetween(0, 140), 24, ARENA.height - 24);
      this.spawnEnemyProjectile({
        x,
        y,
        angle: Math.PI / 2,
        speed: 360 * profile.bossBulletSpeedMultiplier,
        radius: 12,
        damage: 18 + profile.level * 2,
        life: 2.4,
        color: enemy.color,
        accentColor: enemy.detailColor,
        kind: "eclipse",
      });
    }
  }

  fireBossLanternWall(enemy, profile) {
    const horizontal = enemy.attackPhase % 2 === 1;
    const layers = 4 + Math.floor(profile.level / 4);
    const spread = 88;
    if (horizontal) {
      const leftX = clamp(this.player.x - 540, 24, ARENA.width - 24);
      const rightX = clamp(this.player.x + 540, 24, ARENA.width - 24);
      for (let index = 0; index < layers; index += 1) {
        const y = clamp(this.player.y + (index - (layers - 1) / 2) * spread, 30, ARENA.height - 30);
        this.spawnEnemyProjectile({ x: leftX, y, angle: 0, speed: 250 * profile.bossBulletSpeedMultiplier, radius: 10, damage: 17 + profile.level * 1.9, life: 5.6, color: enemy.color, accentColor: enemy.detailColor, kind: "lantern" });
        this.spawnEnemyProjectile({ x: rightX, y, angle: Math.PI, speed: 250 * profile.bossBulletSpeedMultiplier, radius: 10, damage: 17 + profile.level * 1.9, life: 5.6, color: enemy.color, accentColor: enemy.detailColor, kind: "lantern" });
      }
    } else {
      const topY = clamp(this.player.y - 420, 24, ARENA.height - 24);
      const bottomY = clamp(this.player.y + 420, 24, ARENA.height - 24);
      for (let index = 0; index < layers; index += 1) {
        const x = clamp(this.player.x + (index - (layers - 1) / 2) * spread, 30, ARENA.width - 30);
        this.spawnEnemyProjectile({ x, y: topY, angle: Math.PI / 2, speed: 250 * profile.bossBulletSpeedMultiplier, radius: 10, damage: 17 + profile.level * 1.9, life: 5.6, color: enemy.color, accentColor: enemy.detailColor, kind: "lantern" });
        this.spawnEnemyProjectile({ x, y: bottomY, angle: -Math.PI / 2, speed: 250 * profile.bossBulletSpeedMultiplier, radius: 10, damage: 17 + profile.level * 1.9, life: 5.6, color: enemy.color, accentColor: enemy.detailColor, kind: "lantern" });
      }
    }
  }

  fireBossCataclysm(enemy, profile) {
    this.fireBossPetalFan(enemy, profile);
    if (enemy.attackPhase % 4 === 0) {
      this.fireBossLanternWall(enemy, profile);
      return;
    }
    if (enemy.attackPhase % 4 === 1) {
      this.fireBossSpiralBloom(enemy, profile);
      return;
    }
    if (enemy.attackPhase % 4 === 2) {
      this.fireBossEclipseRain(enemy, profile);
      return;
    }
    this.fireBossMothSwarm(enemy, profile);
  }

  updateEnemyProjectiles(delta) {
    const next = [];
    for (const projectile of this.enemyProjectiles) {
      if (projectile.angularVelocity) {
        const angle = projectile.angularVelocity * delta;
        const cos = Math.cos(angle);
        const sin = Math.sin(angle);
        const nextVx = projectile.vx * cos - projectile.vy * sin;
        const nextVy = projectile.vx * sin + projectile.vy * cos;
        projectile.vx = nextVx;
        projectile.vy = nextVy;
      }

      if (projectile.homingStrength > 0) {
        const direction = this.getDirectionVector(this.player.x - projectile.x, this.player.y - projectile.y);
        projectile.vx += direction.x * projectile.speed * projectile.homingStrength * delta * 60;
        projectile.vy += direction.y * projectile.speed * projectile.homingStrength * delta * 60;
        const length = magnitude(projectile.vx, projectile.vy);
        projectile.vx = (projectile.vx / length) * projectile.speed;
        projectile.vy = (projectile.vy / length) * projectile.speed;
      }

      // 凝时钟域: bullets caught in a dial crawl. The lifetime is slowed by the same
      // factor, so a slowed bullet doesn't simply expire early inside the zone.
      if (projectile.gripTimer > 0) {
        projectile.gripTimer = Math.max(0, projectile.gripTimer - delta);
        if (projectile.gripTimer <= 0) {
          projectile.gripSlow = 0;
        }
      }
      const bulletDelta = delta * (1 - (projectile.gripTimer > 0 ? projectile.gripSlow || 0 : 0));

      projectile.x += projectile.vx * bulletDelta;
      projectile.y += projectile.vy * bulletDelta;
      projectile.life -= bulletDelta;
      if (this.specialState.frostBudZone) {
        this.pushEnemyProjectileOutOfFrostBud(projectile, this.specialState.frostBudZone);
      }

      if (circleDistance(projectile, this.player) <= projectile.radius + this.player.radius) {
        this.damagePlayer(projectile.damage);
        continue;
      }

      if (
        projectile.life <= 0 ||
        projectile.x < -220 ||
        projectile.x > ARENA.width + 220 ||
        projectile.y < -220 ||
        projectile.y > ARENA.height + 220
      ) {
        if (projectile.splitCount > 0 && !projectile.spawnedChildren) {
          projectile.spawnedChildren = true;
          this.spawnEnemySplitBurst(projectile);
        }
        continue;
      }

      next.push(projectile);
    }

    this.enemyProjectiles = next;
  }

  handleEnemyDefeat(enemy) {
    // 灵魂剥离: a soul holds no rewards of its own and must never trigger the victory path.
    if (enemy.isSoul) {
      return;
    }

    // Game feel: kills punch. Bosses land a heavier freeze + shake.
    if (enemy.boss) {
      this.triggerHitStop(0.11);
      this.addScreenShake(22);
      this.audio?.playBossDown();
    } else if (enemy.elite) {
      this.triggerHitStop(0.06);
      this.addScreenShake(10);
      this.audio?.playKill(true);
    } else {
      this.triggerHitStop(0.028);
      this.addScreenShake(4.5);
      this.audio?.playKill(false);
    }
    this.spawnKillBurst(enemy);

    if (enemy.markedForExplosion > 0) {
      const pyre = enemy.markPyreLevel || 0;
      const markDamage = Math.ceil((18 + enemy.markedForExplosion * 6) * (1 + pyre * 0.4));
      const blastRadius = 100 + pyre * 45;
      for (const other of this.enemies) {
        if (other !== enemy && circleDistance(enemy, other) <= blastRadius + other.radius) {
          this.damageEnemy(other, markDamage, "lanternSpark");
          if (pyre > 0) {
            other.burnTimer = Math.max(other.burnTimer, 1.4 + pyre * 0.7);
            other.burnDamage = Math.max(other.burnDamage, markDamage * 0.12 * pyre);
          }
        }
      }
      this.spawnSkillEffect({
        kind: "meteorBurst",
        x: enemy.x,
        y: enemy.y,
        radius: 50,
        duration: 0.2,
        color: "#f4c86d",
        accent: "#ffeedd",
      });
    }

    this.session.kills += 1;
    this.countCrystalKill(enemy);
    this.pickups.push({
      x: enemy.x,
      y: enemy.y,
      value: enemy.exp,
      radius: 7,
      pullSpeed: 0,
      vacuuming: false,
      spin: Math.random() * Math.PI * 2,
    });

    // 孢潮蔓延: a poisoned body pops into one more spore ring on the way out.
    if (enemy.sporeStacks > 0 && enemy.sporeBloom > 0) {
      this.burstSporeCorpse(enemy);
    }

    // 蓝焰燎原: dying on fire feeds the surrounding blaze.
    if (enemy.flameTorch > 0) {
      this.refuelFlamesAround(enemy);
    }

    // 御苑回春: a kill inside the court buys the court more time.
    if (this.royalCourt && circleDistance(this.player, enemy) <= this.royalCourt.radius + enemy.radius) {
      this.extendRoyalCourt();
    }

    // 黏稠蜜沼: dying inside a mire splits off a small fresh pool, so a honey build keeps
    // its own terrain topped up as long as it keeps killing in it.
    const mire = this.fields.find(
      (field) => field.honeyMire && field.mireLevel > 0 && circleDistance(field, enemy) <= field.radius,
    );
    if (mire) {
      this.spawnHoneyMire(enemy.x, enemy.y, mire.radius * 0.45, 2.2 + mire.mireLevel * 0.6, mire.mireLevel, mire.damage);
    }

    // 鹿角突刺: if this body was speared, free the charge so it stops dragging a corpse.
    if (enemy.carriedBy) {
      const carrier = this.projectiles.find((projectile) => projectile.id === enemy.carriedBy);
      if (carrier) {
        carrier.carriedEnemyId = null;
      }
      enemy.carriedBy = null;
    }

    this.spawnRegionalKinBurst(enemy);

    if (this.hasSpecialBoon("emberSeed") && Math.random() < 0.3) {
      this.mines.push({
        id: crypto.randomUUID(),
        kind: "emberSeed",
        x: enemy.x,
        y: enemy.y,
        radius: 12,
        duration: 3,
        growProgress: 0,
        damage: this.rollDamage(18),
      });
    }

    if (enemy.elite) {
      // Hunt waves end as soon as every marked elite is down.
      this.session.waveEliteKills = (this.session.waveEliteKills || 0) + 1;
      this.awardDewCoins(5);
      // 精英首领是收尾目标，不再额外弹特殊增益，避免与胜利结算同时弹窗。
      if (!enemy.finaleLeader) {
        this.queueSpecialBoonChoice();
      }
    }

    if (enemy.nest) {
      // Purge waves end as soon as every nest is down.
      this.session.waveNestKills = (this.session.waveNestKills || 0) + 1;
      this.awardDewCoins(3);
    }

    if (enemy.raider) {
      // Raid waves end as soon as the pack is cleared.
      this.session.waveRaiderKills = (this.session.waveRaiderKills || 0) + 1;
      this.awardDewCoins(2);
    }

    // 祭坛: the charge condition is "are *you* holding the altar", not "did the corpse
    // land inside it". Every ranged skill in the game out-reaches the ring (飞剑术 alone
    // reaches 530px against a ~230px ring) and auto-targeting picks whatever is nearest,
    // so requiring the enemy to die inside meant the player could stand dead-centre,
    // kill constantly, and watch the bar sit still with no explanation. Kills that do
    // land inside still count even if the player stepped out, so the rule is forgiving
    // in both directions.
    if (this.session.waveAltarGoal > 0 && this.session.waveAltarCharge < this.session.waveAltarGoal) {
      const altar = this.waveMarkers.find((marker) => marker.kind === "altar");
      if (altar) {
        const playerHolding =
          circleDistance(altar, this.player) <= altar.radius + this.player.radius ||
          (this.session.waveAltarHold || 0) > 0;
        const diedInside = circleDistance(altar, enemy) <= altar.radius + enemy.radius;
        if (playerHolding || diedInside) {
          this.session.waveAltarCharge += 1;
          this.spawnSkillEffect({
            kind: "altarCharge",
            x: enemy.x,
            y: enemy.y,
            targetX: altar.x,
            targetY: altar.y,
            radius: 14,
            duration: 0.34,
            color: "#ffd98a",
            accent: "#fff6dc",
          });
        }
      }
    }

    // 裂群: trash splits once. Elites, bosses, nests, raiders and existing children are
    // all exempt, so the objective enemies of other waves never multiply.
    if (
      this.session.waveSplitOnDeath &&
      !enemy.splitChild &&
      !enemy.elite &&
      !enemy.boss &&
      !enemy.nest &&
      !enemy.raider
    ) {
      this.splitEnemyOnDeath(enemy);
    }

    if (enemy.boss) {
      this.finishRun(true, false);
    }

    if (enemy.finaleLeader) {
      this.session.finaleLeadersRemaining = Math.max(0, this.session.finaleLeadersRemaining - 1);
      if (this.session.finaleLeadersRemaining === 0) {
        this.finishRun(true, false);
      } else {
        this.callbacks.onSessionLabel?.(this.getFinaleLabel(), this.getFinaleObjective());
      }
    }
  }

  updatePickups(delta) {
    const remaining = [];
    for (const pickup of this.pickups) {
      const distance = circleDistance(pickup, this.player);
      pickup.spin += delta * (pickup.vacuuming ? 9.6 : 3.8);
      if (distance < 22) {
        this.gainExp(pickup.value);
        this.tryPollinate(pickup.x, pickup.y);
        continue;
      }

      if (pickup.vacuuming || distance < this.player.expPickupRange) {
        const direction = this.getDirectionVector(this.player.x - pickup.x, this.player.y - pickup.y);
        if (pickup.vacuuming) {
          const mapSpan = Math.max(1, Math.hypot(ARENA.width, ARENA.height));
          const attractionRatio = 1 - Math.min(1, distance / mapSpan);
          pickup.pullSpeed = Math.min(2650, Math.max(420, pickup.pullSpeed) + delta * (1900 + attractionRatio * 1800 + distance * 0.28));
        } else {
          const attractionRatio = 1 - distance / Math.max(1, this.player.expPickupRange);
          pickup.pullSpeed = Math.min(920, Math.max(140, pickup.pullSpeed) + delta * (520 + attractionRatio * 980));
        }
        pickup.x += direction.x * pickup.pullSpeed * delta;
        pickup.y += direction.y * pickup.pullSpeed * delta;
      } else {
        pickup.pullSpeed = 0;
      }

      remaining.push(pickup);
    }
    this.pickups = remaining;
  }

  pullAllExpPickups() {
    if (this.pickups.length === 0) {
      return;
    }

    const totalExp = this.pickups.reduce((sum, pickup) => sum + pickup.value, 0);
    for (const pickup of this.pickups) {
      pickup.vacuuming = true;
      pickup.pullSpeed = Math.max(pickup.pullSpeed, 420);
    }
    this.spawnVacuumSiphonEffects(this.pickups, totalExp);
    this.callbacks.onToast?.("时针虹吸");
  }

  spawnVacuumSiphonEffects(pickups, totalExp) {
    if (pickups.length === 0) {
      return;
    }

    const farthestDistance = pickups.reduce((maxDistance, pickup) => Math.max(maxDistance, circleDistance(pickup, this.player)), 0);

    this.spawnSkillEffect({
      kind: "vacuumField",
      x: this.player.x,
      y: this.player.y,
      radius: Math.max(farthestDistance + 80, Math.hypot(ARENA.width, ARENA.height) * 0.55),
      duration: 0.66,
      color: "rgba(255, 219, 92, 0.9)",
      accent: "rgba(255, 246, 191, 0.9)",
    });

    this.spawnSkillEffect({
      kind: "vacuumBurst",
      x: this.player.x,
      y: this.player.y,
      radius: Math.min(220, 72 + Math.sqrt(totalExp) * 7),
      duration: 0.54,
      color: "rgba(255, 219, 92, 0.92)",
      accent: "rgba(255, 248, 214, 0.9)",
    });
  }

  advanceLevel() {
    this.session.exp -= this.session.expRequired;
    this.session.level += 1;
    // The quadratic term was 1.15, which made the back half of a run cost so much that a
    // full round stalled out around level 25 no matter how long it ran. At 0.55 the curve
    // still climbs, but the 8-wave round lands in the high 30s / low 40s instead, so the
    // extra five minutes show up as build depth rather than just more time on the clock.
    // The growth pool is ~121 general picks plus hundreds of skill levels, so there is no
    // risk of running out of choices at that level.
    this.session.expRequired = Math.floor(18 + this.session.level * 10 + this.session.level * this.session.level * 0.55);
  }

  tryStartLevelUp() {
    if (!this.session || this.session.exp < this.session.expRequired) {
      return false;
    }

    this.advanceLevel();
    this.pendingChoices = this.buildUpgradeChoices();
    if (this.pendingChoices.length === 0) {
      if (!this.session.upgradesExhaustedNotified) {
        this.session.upgradesExhaustedNotified = true;
        this.callbacks.onToast?.("成长已达上限");
      }
      if (this.session.exp >= this.session.expRequired) {
        return this.tryStartLevelUp();
      }
      this.emitHud();
      return false;
    }

    this.state = "levelup";
    this.audio?.playLevelUp();
    this.callbacks.onLevelChoices?.(this.pendingChoices);
    this.callbacks.onOverlayChange?.("levelScreen");
    this.callbacks.onSessionLabel?.("升级中", "从三项成长中选择其一");
    this.emitHud();
    return true;
  }

  gainExp(amount) {
    if (!this.session || amount <= 0) {
      return;
    }

    this.session.exp += amount * this.player.expMultiplier;
    if (this.tryStartLevelUp()) {
      return;
    }

    this.emitHud();
  }

  damageEnemy(enemy, damage, source) {
    // 灵魂剥离: striking the soul wounds the shared body. Keep the hit feedback on the soul,
    // then delegate so the crit/roll pipeline runs exactly once against the real target.
    if (enemy.isSoul) {
      const owner = this.findEnemyById(enemy.soulOwnerId);
      if (!owner || owner.health <= 0) {
        return;
      }
      const soulAlreadyFlashing = (enemy.hitFlash || 0) > 0.04;
      enemy.hitFlash = 0.12;
      if (!soulAlreadyFlashing) {
        this.spawnImpactSpark(enemy, false);
      }
      this.damageEnemy(owner, damage, source);
      enemy.health = owner.health;
      return;
    }

    // Crit is rolled here — once per real hit, against live stats. Rolling at cast time
    // mis-attributed the result (a projectile can land seconds later) and made piercing
    // shots crit all-or-nothing. 杀心 grants +100% crit chance and +100% crit damage.
    const killingIntentActive = this.specialState.killingIntentFor > 0;
    const critChance = (this.player.critChance || 0) + (killingIntentActive ? 1 : 0) + this.getAuraCritBonus();
    const critDamage = (this.player.critDamage || 1.5) + (killingIntentActive ? 1 : 0);
    const crit = Math.random() < critChance;
    let finalDamage = crit ? damage * critDamage : damage;
    if (enemy.vulnerableTimer > 0 && enemy.vulnerableMult > 0) {
      finalDamage *= 1 + enemy.vulnerableMult;
    }
    // 破甲 is additive per stack and multiplies alongside 易伤, so the two can be stacked
    // by different builds without either one being redundant.
    if (enemy.armorShredTimer > 0 && enemy.armorShredStacks > 0) {
      finalDamage *= 1 + enemy.armorShredStacks * ARMOR_SHRED_PER_STACK;
    }
    // Boss stagger window: damage is amplified while the broken shield leaves it exposed.
    if (enemy.bossVulnerableFor > 0) {
      finalDamage *= BOSS_VULNERABLE_DAMAGE_BONUS;
    }

    // An active boss shield soaks damage instead of health; breaking it opens the window.
    if (enemy.bossShieldHp > 0) {
      enemy.bossShieldHp -= finalDamage;
      if (enemy.bossShieldHp <= 0) {
        this.breakBossShield(enemy);
      }
    } else {
      enemy.health -= finalDamage;
    }
    // Game feel: flash the enemy white and kick a tiny bit of screen shake per hit.
    // Only spawn a fresh spark/shake if this enemy wasn't already flashing, so rapid
    // multi-hit sources (fields, chains) don't spam sparks or over-shake.
    const alreadyFlashing = (enemy.hitFlash || 0) > 0.04;
    enemy.hitFlash = crit ? 0.14 : 0.09;
    if (!alreadyFlashing) {
      this.addScreenShake(crit ? 6 : 2.4);
      this.spawnImpactSpark(enemy, crit);
      this.audio?.playHit(crit);
    }
    this.spawnDamageNumber(enemy, finalDamage, crit);
    this.recordKillingIntentHit();
    this.maybeTriggerEcho(enemy, this.normalizeDamageSource(source));
  }

  recordKillingIntentHit() {
    if (!this.hasSpecialBoon("killingIntent") || this.specialState.killingIntentFor > 0 || this.specialState.killingIntentCooldown > 0) {
      return;
    }

    this.specialState.killingIntentHits += 1;
    if (this.specialState.killingIntentHits >= 100) {
      this.specialState.killingIntentHits = 0;
      this.specialState.killingIntentFor = 5;
      this.callbacks.onToast?.("杀心");
      this.spawnSkillEffect({
        kind: "killingIntent",
        x: this.player.x,
        y: this.player.y,
        radius: 90,
        duration: 0.5,
        color: "rgba(255, 92, 130, 0.34)",
        accent: "rgba(255, 240, 246, 0.88)",
      });
    }
  }

  freezeAllEnemies(duration) {
    for (const enemy of this.enemies) {
      enemy.freezeTimer = Math.max(enemy.freezeTimer || 0, duration);
      enemy.slowTimer = Math.max(enemy.slowTimer || 0, duration);
    }
  }

  applyVulnerable(enemy, amount, duration) {
    if (!enemy || amount <= 0) return;
    enemy.vulnerableMult = Math.max(enemy.vulnerableMult || 0, amount);
    enemy.vulnerableTimer = Math.max(enemy.vulnerableTimer || 0, duration);
  }

  // Shove an enemy along a unit vector, scaled down by its weight class. Shared by every
  // displacement source so weight rules stay in one place. Returns the distance applied.
  applyKnockback(enemy, dirX, dirY, distance) {
    if (!enemy || enemy.immovable || !(distance > 0)) {
      return 0;
    }
    const applied = distance * (1 - (enemy.knockbackResist || 0));
    if (applied <= 0.01) {
      return 0;
    }
    enemy.x = clamp(enemy.x + dirX * applied, enemy.radius, ARENA.width - enemy.radius);
    enemy.y = clamp(enemy.y + dirY * applied, enemy.radius, ARENA.height - enemy.radius);
    return applied;
  }

  // Only light enemies can be speared and driven around. A charge that grabbed an elite
  // could drag it half the arena, which both trivialised positioning and stranded the
  // elite in a corner where it could no longer reach the player.
  canCarryEnemy(enemy) {
    return Boolean(enemy) && !enemy.isSoul && !enemy.immovable && !enemy.elite && !enemy.boss;
  }

  // 破甲: stacks add up to a cap and share one refreshing timer. The caller can pass a
  // lower ceiling than the global one so an upgrade level can buy a higher ceiling.
  applyArmorShred(enemy, stacks, duration = ARMOR_SHRED_DURATION, maxStacks = ARMOR_SHRED_MAX_STACKS) {
    if (!enemy || !(stacks > 0)) return;
    const ceiling = Math.min(ARMOR_SHRED_MAX_STACKS, maxStacks);
    enemy.armorShredStacks = Math.min(ceiling, (enemy.armorShredStacks || 0) + stacks);
    enemy.armorShredTimer = Math.max(enemy.armorShredTimer || 0, duration);
  }

  // Shared grip slow: removes a flat fraction of movement on a short refreshing timer.
  // Used by anything that wants a near-root rather than slowTimer's soft 0.68 factor,
  // and by enemy bullets (which have no slowTimer at all).
  applyGrip(target, amount, duration = 0.2) {
    if (!target || !(amount > 0)) return;
    target.gripSlow = Math.max(target.gripSlow || 0, amount);
    target.gripTimer = Math.max(target.gripTimer || 0, duration);
  }

  // 时间折叠: the elite/boss answer to the clock dial. Stacks refresh one shared timer and
  // collapse into a stun once they hit the cap, which 凝滞时刻 raises.
  applyTimeFold(enemy, freezeLevel, damage) {
    if (!enemy) return;
    const cap = TIME_FOLD_BASE_CAP + freezeLevel;
    enemy.timeFoldStacks = (enemy.timeFoldStacks || 0) + 1;
    enemy.timeFoldTimer = TIME_FOLD_DURATION;
    this.spawnSkillEffect({
      kind: "timeFold",
      x: enemy.x,
      y: enemy.y,
      radius: enemy.radius * 2.1,
      stacks: enemy.timeFoldStacks,
      duration: 0.5,
      color: CLOCK_DIAL_COLOR,
      accent: CLOCK_DIAL_ACCENT,
    });
    if (enemy.timeFoldStacks >= cap) {
      this.collapseTimeFold(enemy, damage);
    }
  }

  // The folds snap back: all the stolen time is returned at once as a hard stun plus a
  // burst scaled by how many stacks were banked. This is the payoff that makes stacking
  // folds on a boss worth doing, and it is why the per-stack effect doesn't need to be
  // a damage buff.
  collapseTimeFold(enemy, damage) {
    const stacks = enemy.timeFoldStacks || 0;
    if (stacks <= 0) return;
    enemy.timeFoldStacks = 0;
    enemy.timeFoldTimer = 0;
    enemy.freezeTimer = Math.max(enemy.freezeTimer || 0, TIME_FOLD_COLLAPSE_STUN);
    enemy.slowTimer = Math.max(enemy.slowTimer || 0, TIME_FOLD_COLLAPSE_STUN + 1);
    if (damage > 0) {
      this.damageEnemy(enemy, damage * TIME_FOLD_COLLAPSE_DAMAGE_PER_STACK * stacks, "clockIvyLash");
    }
    this.addScreenShake(9);
    this.spawnSkillEffect({
      kind: "timeSnap",
      x: enemy.x,
      y: enemy.y,
      radius: enemy.radius * 3.4,
      duration: 0.4,
      color: CLOCK_DIAL_COLOR,
      accent: "#ffffff",
    });
    this.callbacks.onToast?.("时间折叠崩解");
  }

  // Multiplier applied to an enemy's action timers. 1 means normal; higher means every
  // attack, special and windup takes proportionally longer.
  getTimeFoldStretch(enemy) {
    const stacks = enemy?.timeFoldStacks || 0;
    if (!(enemy?.timeFoldTimer > 0) || stacks <= 0) return 1;
    return 1 + stacks * TIME_FOLD_SLOW_PER_STACK;
  }

  // 晶华鹿角 applies the shred; the level sets both the per-hit stacks and the ceiling.
  applyAntlerShred(enemy, crystalLevel) {
    if (!(crystalLevel > 0)) return;
    this.applyArmorShred(
      enemy,
      ANTLER_CRYSTAL_SHRED_STACKS,
      ARMOR_SHRED_DURATION,
      ANTLER_CRYSTAL_SHRED_CAP_PER_LEVEL * crystalLevel,
    );
  }

  // 孢毒: stacking DoT. tickDamage is per-stack-per-second, so stacks make it ramp.
  applySporePoison(enemy, stacks, tickDamage, bloomLevel = 0) {
    if (!enemy || !(stacks > 0)) return;
    enemy.sporeStacks = Math.min(SPORE_POISON_MAX_STACKS, (enemy.sporeStacks || 0) + stacks);
    enemy.sporeTimer = SPORE_POISON_DURATION;
    enemy.sporeTickDamage = Math.max(enemy.sporeTickDamage || 0, tickDamage);
    enemy.sporeBloom = Math.max(enemy.sporeBloom || 0, bloomLevel);
  }

  // Game-feel helpers ------------------------------------------------------
  addScreenShake(magnitude) {
    if (this.reducedMotion) return;
    // Take the strongest recent impulse rather than stacking, and cap it.
    this.screenShake = Math.min(26, Math.max(this.screenShake, magnitude));
  }

  triggerHitStop(duration) {
    if (this.reducedMotion) return;
    this.hitStopTimer = Math.min(0.12, Math.max(this.hitStopTimer, duration));
  }

  setMuted(muted) {
    this.audio?.setMuted(Boolean(muted));
  }

  setReducedMotion(enabled) {
    this.reducedMotion = Boolean(enabled);
    if (this.reducedMotion) {
      this.screenShake = 0;
      this.hitStopTimer = 0;
    }
  }

  setPerspectiveMode(enabled) {
    this.renderer?.setPerspectiveMode(enabled);
  }

  // Resume the audio context on a user gesture (browsers block autoplay otherwise).
  resumeAudio() {
    this.audio?.ensureContext();
  }

  recordFrostBudDamage(damage) {
    if (!this.hasSpecialBoon("frostBud") || this.specialState.frostBudCooldown > 0 || this.specialState.frostBudZone) {
      return;
    }

    this.specialState.frostBudDamageTaken += Math.max(0, damage);
    if (this.specialState.frostBudDamageTaken >= this.player.maxHealth * 0.3) {
      this.specialState.frostBudDamageTaken = 0;
      this.spawnFrostBudZone();
    }
  }

  damagePlayer(rawDamage) {
    if (this.player.invulnerableFor > 0) {
      return;
    }
    if (this.player.phaseFadeFor > 0) {
      return;
    }
    if (Math.random() < this.player.dodgeChance) {
      this.callbacks.onToast?.("闪避");
      return;
    }

    let damage = Math.max(1, rawDamage - this.player.armor);
    const iceThornLimit = this.player.maxHealth * 0.15;
    if (this.hasSpecialBoon("iceThorn") && this.specialState.iceThornCooldown <= 0 && damage > iceThornLimit) {
      damage = iceThornLimit;
      this.specialState.iceThornCooldown = 50;
      this.freezeAllEnemies(5);
      this.callbacks.onToast?.("冰棘");
      this.spawnSkillEffect({
        kind: "iceThorn",
        x: this.player.x,
        y: this.player.y,
        radius: 130,
        duration: 0.5,
        color: "rgba(155, 226, 255, 0.34)",
        accent: "rgba(245, 253, 255, 0.92)",
      });
    }

    if (this.player.barrier > 0) {
      const absorbed = Math.min(this.player.barrier, damage);
      this.player.barrier -= absorbed;
      damage -= absorbed;
    }

    this.recordFrostBudDamage(damage);
    this.player.health -= damage;
    this.player.invulnerableFor = 1;
    // Taking a hit shakes the screen harder than dealing one, and plays a hurt cue.
    this.addScreenShake(9);
    if (this.player.health <= 0) {
      this.player.health = 0;
      this.audio?.playDeath();
      this.finishRun(false, false);
    } else {
      this.audio?.playPlayerHurt();
      this.tryRaiseIvyWall();
    }
  }

  finishRun(victory, abandoned) {
    if (!this.session || this.session.resultShown) {
      return;
    }

    this.state = "ended";
    this.session.resultShown = true;
    const timeScore = this.session.elapsed / 90;
    const killScore = this.session.kills * 0.018;
    const winBonus = victory ? 12 : abandoned ? 0 : 4;
    const levelBonus = this.session.level * 0.6;
    const coinsEarned = Math.floor((timeScore + killScore + winBonus + levelBonus) * this.session.coinRewardMultiplier);

    this.callbacks.onRunEnd?.({
      victory,
      abandoned,
      mode: this.session.mode,
      regionId: this.session.regionId,
      characterId: this.session.selectedCharacterId,
      survivalTime: this.session.elapsed,
      allowedSkillIds: [...(this.session.allowedSkillIds || [])],
      level: this.session.level,
      kills: this.session.kills,
      coinsEarned,
      discoveries: {
        monsters: [...this.session.discoveries.monsters],
        skills: [...this.session.discoveries.skills],
      },
    });
  }

  emitHud() {
    if (!this.session) {
      return;
    }

    const remainingTime = this.session.bossSpawned
      ? "Boss"
      : formatDuration(this.session.roundDurationSeconds - this.session.elapsed);

    const skills = Object.entries(this.skillStates).map(([skillId, state]) => {
      const definition = getSkillDefinition(skillId);
      const exclusives = Object.entries(state.exclusives)
        .filter(([, level]) => level > 0)
        .map(([exclusiveId, level]) => {
          const exclusive = definition.exclusiveUpgrades.find((item) => item.id === exclusiveId);
          return `${exclusive.name} Lv.${level}`;
        });

      return {
        id: skillId,
        name: definition.name,
        level: state.level,
        description: definition.description,
        exclusives,
      };
    });

    this.callbacks.onHudUpdate?.({
      status: this.state,
      time: remainingTime,
      // Wave progress is the primary pacing readout now; the raw countdown stays in the
      // detailed stats panel for reference.
      waveText: this.getWaveStatusText(),
      wave: this.session.bossSpawned
        ? "Boss 战"
        : `${this.session.waveIndex} / ${this.getWaveCount()} · ${this.getCurrentWaveType().name}${this.getCurrentWaveModifier().id === "calm" ? "" : ` · ${this.getCurrentWaveModifier().name}`}`,
      level: this.session.level,
      exp: `${Math.floor(this.session.exp)} / ${this.session.expRequired}`,
      expRatio: this.session.expRequired > 0 ? this.session.exp / this.session.expRequired : 0,
      health: `${Math.ceil(this.player.health)} / ${this.player.maxHealth}`,
      attack: formatMultiplier(this.player.attackMultiplier),
      speed: `${Math.round(this.player.speed)}`,
      crit: `${Math.round(this.player.critChance * 100)}%`,
      dodge: `${Math.round(this.player.dodgeChance * 100)}%`,
      armor: `${this.player.armor}`,
      healthRegen: `${this.player.healthRegen.toFixed(1)} / 秒`,
      cooldown: `${Math.round(Math.max(0, 1 - this.player.cooldownScale) * 100)}%`,
      blink: `${this.player.blinkCharges} / ${this.player.blinkChargesMax}`,
      blinkCharges: this.player.blinkCharges,
      blinkChargesMax: this.player.blinkChargesMax,
      blinkRechargeProgress: this.player.blinkCharges >= this.player.blinkChargesMax
        ? 1
        : this.player.blinkRechargeSeconds > 0
          ? Math.min(1, this.player.blinkRechargeClock / this.player.blinkRechargeSeconds)
          : 1,
      expPickupRange: `${Math.round(this.player.expPickupRange)}`,
      kills: `${this.session.kills}`,
      dewCoins: `${this.session.dewCoins}`,
      dewCoinsValue: this.session.dewCoins,
      skills,
    });
  }

  rollDamage(baseDamage) {
    // Pre-hit scaling only (attack multiplier + frost field). Crit is deliberately NOT
    // rolled here: this runs at cast time, while the hit can land seconds later, so the
    // roll is now made per actual hit inside damageEnemy.
    const source = this.activeSkillTrigger?.snapshot || this.player;
    const frostMultiplier = source.frostBudDamageMultiplier ?? (this.isPointInsideFrostBudZone(this.player.x, this.player.y) ? 2 : 1);
    // 皇庭威仪 is read live rather than from the snapshot: the whole point is that it
    // tracks how surrounded you are at the moment of the cast.
    const majestyMultiplier = this.player.majestyMultiplier || 1;
    return baseDamage * source.attackMultiplier * frostMultiplier * majestyMultiplier;
  }

  findNearestEnemy(x, y) {
    const blocked = new Set(this.activeSkillTrigger?.avoidEnemyIds || []);
    let target = null;
    let bestDistance = Number.POSITIVE_INFINITY;
    for (const enemy of this.enemies) {
      if (blocked.has(enemy.id)) {
        continue;
      }
      const distance = Math.hypot(enemy.x - x, enemy.y - y);
      if (distance < bestDistance) {
        bestDistance = distance;
        target = enemy;
      }
    }
    return target;
  }

  findEnemyById(enemyId) {
    return this.enemies.find((enemy) => enemy.id === enemyId) || null;
  }

  // Used by 鹿角突刺 to pick the body it drives its current passenger into. Souls are
  // skipped: ramming an inert echo would waste the whole charge.
  findNearestEnemyExcluding(x, y, excludedId, maxRange = Number.POSITIVE_INFINITY) {
    let target = null;
    let bestDistance = maxRange;
    for (const enemy of this.enemies) {
      if (enemy.id === excludedId || enemy.isSoul) {
        continue;
      }
      const distance = Math.hypot(enemy.x - x, enemy.y - y);
      if (distance < bestDistance) {
        bestDistance = distance;
        target = enemy;
      }
    }
    return target;
  }

  projectileHitsEnemy(projectile, enemy, startX, startY, endX, endY) {
    const hitRadius = projectile.radius + enemy.radius;
    return pointToSegmentDistance(enemy.x, enemy.y, startX, startY, endX, endY) <= hitRadius;
  }

  findNearestEnemies(x, y, count = 1) {
    const blocked = new Set(this.activeSkillTrigger?.avoidEnemyIds || []);
    return [...this.enemies]
      .filter((enemy) => !blocked.has(enemy.id))
      .sort((left, right) => Math.hypot(left.x - x, left.y - y) - Math.hypot(right.x - x, right.y - y))
      .slice(0, count);
  }

  getDirectionVector(dx, dy) {
    const length = magnitude(dx, dy);
    return { x: dx / length, y: dy / length };
  }

  getDirectionToTarget(target, angleOffset = 0) {
    const override = this.activeSkillTrigger?.directionOverride || null;
    const base = override || this.getDirectionVector(target.x - this.player.x, target.y - this.player.y);
    const angle = Math.atan2(base.y, base.x) + angleOffset;
    return { x: Math.cos(angle), y: Math.sin(angle) };
  }

  renderIdleFrame() {
    this.render(true);
  }

  render(forceBackground = false) {
    this.renderer.render(this, forceBackground);
  }

  drawArena(ctx, camera) {
    ctx.fillStyle = "#a3d57d";
    ctx.fillRect(0, 0, ARENA.width, ARENA.height);

    ctx.fillStyle = "rgba(255,255,255,0.16)";
    for (let x = Math.floor(camera.x / 64) * 64; x <= camera.x + camera.width + 64; x += 64) {
      ctx.fillRect(x, 0, 2, ARENA.height);
    }
    for (let y = Math.floor(camera.y / 64) * 64; y <= camera.y + camera.height + 64; y += 64) {
      ctx.fillRect(0, y, ARENA.width, 2);
    }

    ctx.strokeStyle = "rgba(69, 101, 54, 0.3)";
    ctx.lineWidth = 8;
    ctx.strokeRect(0, 0, ARENA.width, ARENA.height);

    for (let x = Math.floor(camera.x / 192) * 192; x <= camera.x + camera.width + 192; x += 192) {
      for (let y = Math.floor(camera.y / 160) * 160; y <= camera.y + camera.height + 160; y += 160) {
        if (((Math.floor(x / 192) + Math.floor(y / 160)) % 3) !== 0) {
          continue;
        }
        ctx.fillStyle = "rgba(95, 164, 106, 0.26)";
        ctx.beginPath();
        ctx.arc(x + 18, y + 22, 14, 0, Math.PI * 2);
        ctx.arc(x + 32, y + 14, 10, 0, Math.PI * 2);
        ctx.arc(x + 44, y + 26, 12, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  drawPlayer(ctx) {
    ctx.save();
    ctx.translate(this.player.x, this.player.y);
    ctx.fillStyle = this.player.invulnerableFor > 0 ? "#ffffff" : "#fef7dc";
    ctx.beginPath();
    ctx.arc(0, 0, this.player.radius, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#f0b76b";
    ctx.beginPath();
    ctx.arc(-6, -8, 6, 0, Math.PI * 2);
    ctx.arc(6, -8, 6, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#31452d";
    ctx.beginPath();
    ctx.arc(-5, -2, 2.2, 0, Math.PI * 2);
    ctx.arc(5, -2, 2.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "#31452d";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 5, 6, 0.1 * Math.PI, 0.9 * Math.PI, false);
    ctx.stroke();
    ctx.restore();
  }

  drawEnemies(ctx) {
    for (const enemy of this.enemies) {
      if (enemy.boss) {
        this.drawBoss(ctx, enemy);
      } else {
        ctx.save();
        ctx.translate(enemy.x, enemy.y);
        ctx.fillStyle = enemy.color;
        ctx.beginPath();
        ctx.arc(0, 0, enemy.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = enemy.accent;
        ctx.beginPath();
        ctx.arc(0, -enemy.radius * 0.3, enemy.radius * 0.45, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#20311d";
        ctx.beginPath();
        ctx.arc(-enemy.radius * 0.22, -enemy.radius * 0.05, Math.max(2, enemy.radius * 0.1), 0, Math.PI * 2);
        ctx.arc(enemy.radius * 0.22, -enemy.radius * 0.05, Math.max(2, enemy.radius * 0.1), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      const width = enemy.radius * 2.2;
      const ratio = clamp(enemy.health / enemy.maxHealth, 0, 1);
      ctx.fillStyle = "rgba(37, 45, 31, 0.22)";
      ctx.fillRect(enemy.x - width / 2, enemy.y - enemy.radius - 10, width, 4);
      ctx.fillStyle = enemy.boss ? "#e85f6a" : "#ffffff";
      ctx.fillRect(enemy.x - width / 2, enemy.y - enemy.radius - 10, width * ratio, 4);
    }
  }

  drawBoss(ctx, enemy) {
    const radius = enemy.radius;
    ctx.save();
    ctx.translate(enemy.x, enemy.y);
    ctx.shadowColor = enemy.color;
    ctx.shadowBlur = 18;

    if (enemy.shapeId === "budSentinel") {
      for (let index = 0; index < 6; index += 1) {
        ctx.save();
        ctx.rotate((Math.PI * 2 * index) / 6);
        ctx.fillStyle = enemy.detailColor;
        tracePetal(ctx, radius * 1.6, radius * 0.5);
        ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = enemy.color;
      ctx.beginPath();
      ctx.arc(0, 0, radius * 0.68, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = enemy.accent;
      ctx.beginPath();
      ctx.ellipse(0, radius * 0.36, radius * 0.34, radius * 0.18, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    if (enemy.shapeId === "clockvineSerpent") {
      for (let index = 0; index < 3; index += 1) {
        const offset = index - 1;
        ctx.fillStyle = index === 0 ? enemy.detailColor : enemy.color;
        ctx.beginPath();
        ctx.arc(offset * radius * 0.28, offset * radius * 0.38, radius * (0.46 - index * 0.06), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = enemy.accent;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(-radius * 0.52, radius * 0.42);
      ctx.bezierCurveTo(-radius * 0.18, 0, radius * 0.12, -radius * 0.32, radius * 0.46, -radius * 0.56);
      ctx.stroke();
    }

    if (enemy.shapeId === "amberShellCrab") {
      ctx.fillStyle = enemy.color;
      ctx.beginPath();
      for (let index = 0; index < 6; index += 1) {
        const angle = -Math.PI / 2 + (Math.PI * 2 * index) / 6;
        const x = Math.cos(angle) * radius * 0.86;
        const y = Math.sin(angle) * radius * 0.72;
        if (index === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = enemy.accent;
      ctx.fillRect(-radius * 0.66, -radius * 0.1, radius * 1.32, radius * 0.22);
      ctx.beginPath();
      ctx.moveTo(-radius * 0.95, -radius * 0.05);
      ctx.lineTo(-radius * 1.35, -radius * 0.32);
      ctx.lineTo(-radius * 1.08, radius * 0.16);
      ctx.closePath();
      ctx.moveTo(radius * 0.95, -radius * 0.05);
      ctx.lineTo(radius * 1.35, -radius * 0.32);
      ctx.lineTo(radius * 1.08, radius * 0.16);
      ctx.closePath();
      ctx.fill();
    }

    if (enemy.shapeId === "moonpetalMoth") {
      ctx.fillStyle = enemy.detailColor;
      ctx.beginPath();
      ctx.ellipse(-radius * 0.52, 0, radius * 0.56, radius * 0.82, -0.55, 0, Math.PI * 2);
      ctx.ellipse(radius * 0.52, 0, radius * 0.56, radius * 0.82, 0.55, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = enemy.color;
      ctx.beginPath();
      ctx.ellipse(0, 0, radius * 0.24, radius * 0.78, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = enemy.accent;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-radius * 0.1, -radius * 0.62);
      ctx.quadraticCurveTo(-radius * 0.28, -radius * 0.95, -radius * 0.44, -radius * 0.72);
      ctx.moveTo(radius * 0.1, -radius * 0.62);
      ctx.quadraticCurveTo(radius * 0.28, -radius * 0.95, radius * 0.44, -radius * 0.72);
      ctx.stroke();
    }

    if (enemy.shapeId === "prismStag") {
      ctx.fillStyle = enemy.color;
      traceDiamond(ctx, radius * 1.1, radius * 1.45);
      ctx.fill();
      ctx.fillStyle = enemy.detailColor;
      traceDiamond(ctx, radius * 0.52, radius * 0.86);
      ctx.fill();
      ctx.strokeStyle = enemy.accent;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-radius * 0.22, -radius * 0.62);
      ctx.lineTo(-radius * 0.62, -radius * 1.02);
      ctx.lineTo(-radius * 0.86, -radius * 0.82);
      ctx.moveTo(radius * 0.22, -radius * 0.62);
      ctx.lineTo(radius * 0.62, -radius * 1.02);
      ctx.lineTo(radius * 0.86, -radius * 0.82);
      ctx.stroke();
    }

    if (enemy.shapeId === "myceliumLord") {
      ctx.fillStyle = enemy.color;
      ctx.beginPath();
      ctx.ellipse(0, -radius * 0.12, radius * 0.98, radius * 0.64, 0, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = enemy.detailColor;
      ctx.fillRect(-radius * 0.28, -radius * 0.08, radius * 0.56, radius * 0.92);
      ctx.fillStyle = enemy.accent;
      for (const x of [-0.46, -0.18, 0.12, 0.38]) {
        ctx.beginPath();
        ctx.arc(radius * x, -radius * 0.3, radius * 0.12, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    if (enemy.shapeId === "tempestTulip") {
      for (const offset of [-0.4, 0, 0.4]) {
        ctx.save();
        ctx.translate(offset * radius * 0.42, -radius * 0.08);
        ctx.rotate(offset * 0.24);
        ctx.fillStyle = offset === 0 ? enemy.color : enemy.detailColor;
        tracePetal(ctx, radius * 1.7, radius * 0.48);
        ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = enemy.accent;
      ctx.beginPath();
      ctx.ellipse(0, radius * 0.52, radius * 0.32, radius * 0.18, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    if (enemy.shapeId === "eclipsePeony") {
      for (let index = 0; index < 10; index += 1) {
        ctx.save();
        ctx.rotate((Math.PI * 2 * index) / 10);
        ctx.fillStyle = index % 2 === 0 ? enemy.color : enemy.detailColor;
        tracePetal(ctx, radius * 1.55, radius * 0.42);
        ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = enemy.accent;
      ctx.beginPath();
      ctx.arc(0, 0, radius * 0.48, 0, Math.PI * 2);
      ctx.fill();
    }

    if (enemy.shapeId === "voidLantern") {
      ctx.fillStyle = enemy.accent;
      ctx.fillRect(-radius * 0.14, -radius * 0.08, radius * 0.28, radius * 0.9);
      for (const offset of [-0.52, 0, 0.52]) {
        ctx.save();
        ctx.translate(offset * radius, -radius * 0.22 + Math.abs(offset) * radius * 0.12);
        ctx.fillStyle = offset === 0 ? enemy.color : enemy.detailColor;
        traceDiamond(ctx, radius * 0.62, radius * 0.82);
        ctx.fill();
        ctx.restore();
      }
    }

    if (enemy.shapeId === "twilightMower") {
      for (let index = 0; index < 3; index += 1) {
        ctx.save();
        ctx.rotate((Math.PI * 2 * index) / 3 + enemy.attackPhase * 0.18);
        ctx.translate(radius * 0.28, 0);
        ctx.fillStyle = index === 0 ? enemy.detailColor : enemy.color;
        traceCrescent(ctx, radius * 0.74, radius * 0.44, radius * 0.22);
        ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = enemy.accent;
      ctx.beginPath();
      ctx.arc(0, 0, radius * 0.42, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = enemy.detailColor;
      traceStar(ctx, radius * 0.28, radius * 0.14, 6);
      ctx.fill();
    }

    ctx.fillStyle = "#20311d";
    ctx.beginPath();
    ctx.arc(-radius * 0.18, -radius * 0.06, Math.max(2, radius * 0.08), 0, Math.PI * 2);
    ctx.arc(radius * 0.18, -radius * 0.06, Math.max(2, radius * 0.08), 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#20311d";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, radius * 0.12, radius * 0.18, 0.08 * Math.PI, 0.92 * Math.PI, false);
    ctx.stroke();
    ctx.restore();
  }

  drawProjectiles(ctx) {
    for (const projectile of this.projectiles) {
      if (projectile.skillId === "flyingSword" || projectile.skillId === "elfArrow") {
        this.drawFlyingSword(ctx, projectile);
        continue;
      }

      if (projectile.skillId === "bubbleBurst" || projectile.skillId === "bubbleShard") {
        this.drawBubbleProjectile(ctx, projectile);
        continue;
      }

      if (projectile.skillId === "thornVolley" || projectile.skillId === "thornShard") {
        this.drawThornProjectile(ctx, projectile);
        continue;
      }

      if (projectile.skillId === "sporeShard") {
        this.drawSporeProjectile(ctx, projectile);
        continue;
      }

      if (projectile.skillId === "meteorShard") {
        this.drawMeteorShard(ctx, projectile);
        continue;
      }

      if (projectile.skillId === "ribbonBlade" || projectile.skillId === "ribbonShard") {
        this.drawRibbonProjectile(ctx, projectile);
        continue;
      }

      ctx.fillStyle = projectile.color;
      ctx.beginPath();
      ctx.arc(projectile.x, projectile.y, projectile.radius, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawBubbleProjectile(ctx, projectile) {
    ctx.save();
    ctx.translate(projectile.x, projectile.y);
    ctx.fillStyle = `${projectile.color}cc`;
    ctx.beginPath();
    ctx.arc(0, 0, projectile.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.75)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, projectile.radius * 0.92, 0.2, Math.PI * 1.85);
    ctx.stroke();
    ctx.fillStyle = "rgba(255,255,255,0.75)";
    ctx.beginPath();
    ctx.arc(-projectile.radius * 0.28, -projectile.radius * 0.24, projectile.radius * 0.22, 0, Math.PI * 2);
    ctx.arc(projectile.radius * 0.14, -projectile.radius * 0.38, projectile.radius * 0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  drawThornProjectile(ctx, projectile) {
    const angle = Math.atan2(projectile.vy, projectile.vx) + Math.PI / 2;
    ctx.save();
    ctx.translate(projectile.x, projectile.y);
    ctx.rotate(angle);
    ctx.fillStyle = projectile.color;
    tracePetal(ctx, projectile.radius * 3.2, projectile.radius * 0.48);
    ctx.fill();
    ctx.fillStyle = "rgba(245,255,222,0.82)";
    ctx.beginPath();
    ctx.moveTo(0, -projectile.radius * 1.55);
    ctx.lineTo(projectile.radius * 0.18, projectile.radius * 0.85);
    ctx.lineTo(-projectile.radius * 0.18, projectile.radius * 0.85);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  drawSporeProjectile(ctx, projectile) {
    ctx.save();
    ctx.translate(projectile.x, projectile.y);
    ctx.fillStyle = projectile.color;
    traceStar(ctx, projectile.radius * 1.25, projectile.radius * 0.56, 6);
    ctx.fill();
    ctx.fillStyle = "rgba(255,245,222,0.86)";
    ctx.beginPath();
    ctx.arc(0, 0, projectile.radius * 0.34, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  drawMeteorShard(ctx, projectile) {
    ctx.save();
    ctx.translate(projectile.x, projectile.y);
    ctx.rotate(Math.atan2(projectile.vy, projectile.vx) + Math.PI / 4);
    ctx.fillStyle = projectile.color;
    traceStar(ctx, projectile.radius * 1.55, projectile.radius * 0.72, 5);
    ctx.fill();
    ctx.strokeStyle = "rgba(255, 244, 223, 0.82)";
    ctx.lineWidth = 1.6;
    traceDiamond(ctx, projectile.radius * 0.92, projectile.radius * 2.1);
    ctx.stroke();
    ctx.restore();
  }

  drawRibbonProjectile(ctx, projectile) {
    const angle = Math.atan2(projectile.vy, projectile.vx) + Math.PI / 2;
    ctx.save();
    ctx.translate(projectile.x, projectile.y);
    ctx.rotate(angle);
    ctx.shadowColor = projectile.returning ? "rgba(255,255,255,0.75)" : "rgba(163, 180, 255, 0.68)";
    ctx.shadowBlur = projectile.returning ? 18 : 10;
    ctx.fillStyle = projectile.returning ? "#eef4ff" : projectile.color;
    traceCrescent(ctx, projectile.radius * 1.22, projectile.radius * 0.74, projectile.radius * 0.34);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.78)";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-projectile.radius * 0.18, -projectile.radius * 1.18);
    ctx.quadraticCurveTo(projectile.radius * 0.82, projectile.radius * 0.1, projectile.radius * 0.14, projectile.radius * 1.08);
    ctx.stroke();
    ctx.restore();
  }

  drawFlyingSword(ctx, projectile) {
    if (projectile.skillId === "elfArrow") {
      const angle = Math.atan2(projectile.vy, projectile.vx) + Math.PI / 2;
      const shaftLength = projectile.radius * 3.4;
      const headLength = projectile.radius * 1.9;
      const wingWidth = projectile.radius * 1.1;

      ctx.save();
      ctx.translate(projectile.x, projectile.y);
      ctx.rotate(angle);
      ctx.shadowColor = projectile.glowColor || "rgba(143, 223, 255, 0.72)";
      ctx.shadowBlur = 18;

      ctx.strokeStyle = "rgba(223, 251, 255, 0.92)";
      ctx.lineWidth = Math.max(2, projectile.radius * 0.18);
      ctx.beginPath();
      ctx.moveTo(0, shaftLength * 0.72);
      ctx.lineTo(0, -shaftLength * 0.34);
      ctx.stroke();

      ctx.fillStyle = projectile.color;
      ctx.beginPath();
      ctx.moveTo(0, -shaftLength * 0.78);
      ctx.lineTo(wingWidth * 0.72, -shaftLength * 0.18);
      ctx.lineTo(0, headLength * 0.02);
      ctx.lineTo(-wingWidth * 0.72, -shaftLength * 0.18);
      ctx.closePath();
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(0, shaftLength * 0.28);
      ctx.lineTo(wingWidth, shaftLength * 0.62);
      ctx.lineTo(0, shaftLength * 0.5);
      ctx.lineTo(-wingWidth, shaftLength * 0.62);
      ctx.closePath();
      ctx.fillStyle = "rgba(196, 246, 255, 0.78)";
      ctx.fill();

      if (projectile.tracking) {
        ctx.strokeStyle = "rgba(255, 255, 255, 0.72)";
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(0, 0, projectile.radius * 2.4, -0.95, 0.95);
        ctx.stroke();
      }

      ctx.restore();
      return;
    }

    const angle = Math.atan2(projectile.vy, projectile.vx) + Math.PI / 2;
    const bladeLength = projectile.radius * (projectile.giant ? 4.4 : 2.6);
    const bladeWidth = projectile.radius * (projectile.giant ? 1.15 : 0.72);
    const guardWidth = bladeWidth * 2.1;
    const handleLength = projectile.radius * (projectile.giant ? 1.45 : 0.95);

    ctx.save();
    ctx.translate(projectile.x, projectile.y);
    ctx.rotate(angle);

    if (projectile.glowColor) {
      ctx.shadowColor = projectile.glowColor;
      ctx.shadowBlur = projectile.giant ? 34 : 22;
    }

    ctx.fillStyle = projectile.giant ? "#ffe08c" : "#f8fdff";
    ctx.strokeStyle = projectile.color;
    ctx.lineWidth = Math.max(2, projectile.radius * 0.18);
    ctx.beginPath();
    ctx.moveTo(0, -bladeLength * 0.78);
    ctx.lineTo(bladeWidth, -bladeLength * 0.12);
    ctx.lineTo(bladeWidth * 0.56, bladeLength * 0.24);
    ctx.lineTo(0, bladeLength * 0.38);
    ctx.lineTo(-bladeWidth * 0.56, bladeLength * 0.24);
    ctx.lineTo(-bladeWidth, -bladeLength * 0.12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = projectile.color;
    ctx.fillRect(-guardWidth / 2, bladeLength * 0.26, guardWidth, Math.max(4, bladeWidth * 0.55));

    ctx.fillStyle = projectile.giant ? "#8d5c20" : "#6b84b0";
    ctx.fillRect(-bladeWidth * 0.25, bladeLength * 0.28, bladeWidth * 0.5, handleLength);

    ctx.beginPath();
    ctx.arc(0, bladeLength * 0.28 + handleLength, Math.max(3, bladeWidth * 0.42), 0, Math.PI * 2);
    ctx.fill();

    if (projectile.tracking) {
      ctx.strokeStyle = "rgba(255, 255, 255, 0.65)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, bladeLength * 0.9, -0.8, 0.8);
      ctx.stroke();
    }

    ctx.restore();
  }

  drawEnemyProjectiles(ctx) {
    for (const projectile of this.enemyProjectiles) {
      ctx.save();
      ctx.translate(projectile.x, projectile.y);
      ctx.rotate(Math.atan2(projectile.vy, projectile.vx) + Math.PI / 2);
      ctx.fillStyle = projectile.color;
      ctx.strokeStyle = projectile.accentColor;
      ctx.lineWidth = 2;

      if (projectile.kind === "petal") {
        tracePetal(ctx, projectile.radius * 2.8, projectile.radius * 0.6);
        ctx.fill();
      } else if (projectile.kind === "seed") {
        ctx.beginPath();
        ctx.arc(0, 0, projectile.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (projectile.kind === "shard" || projectile.kind === "prism") {
        traceDiamond(ctx, projectile.radius * 1.3, projectile.radius * 2.4);
        ctx.fill();
        ctx.stroke();
      } else if (projectile.kind === "moth") {
        ctx.beginPath();
        ctx.ellipse(-projectile.radius * 0.45, 0, projectile.radius * 0.5, projectile.radius * 0.82, -0.45, 0, Math.PI * 2);
        ctx.ellipse(projectile.radius * 0.45, 0, projectile.radius * 0.5, projectile.radius * 0.82, 0.45, 0, Math.PI * 2);
        ctx.fill();
      } else if (projectile.kind === "spore" || projectile.kind === "sporeShard") {
        traceStar(ctx, projectile.radius * 1.15, projectile.radius * 0.54, 6);
        ctx.fill();
      } else if (projectile.kind === "gust") {
        ctx.beginPath();
        ctx.moveTo(-projectile.radius * 0.8, projectile.radius * 0.2);
        ctx.quadraticCurveTo(0, -projectile.radius * 1.15, projectile.radius * 0.82, projectile.radius * 0.1);
        ctx.quadraticCurveTo(projectile.radius * 0.22, projectile.radius * 0.72, -projectile.radius * 0.52, projectile.radius * 0.44);
        ctx.closePath();
        ctx.fill();
      } else if (projectile.kind === "eclipse") {
        traceCrescent(ctx, projectile.radius * 1.12, projectile.radius * 0.72, projectile.radius * 0.38);
        ctx.fill();
      } else if (projectile.kind === "lantern") {
        traceDiamond(ctx, projectile.radius * 1.7, projectile.radius * 1.9);
        ctx.fill();
        ctx.stroke();
        ctx.fillRect(-projectile.radius * 0.12, -projectile.radius * 1.18, projectile.radius * 0.24, projectile.radius * 0.38);
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, projectile.radius, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }
  }

  drawPulses(ctx) {
    for (const pulse of this.pulses) {
      if (pulse.delay > 0) {
        continue;
      }
      ctx.save();
      ctx.translate(pulse.x, pulse.y);
      ctx.strokeStyle = pulse.color;
      ctx.lineWidth = 4;
      ctx.globalAlpha = 0.68;
      for (let index = 0; index < 12; index += 1) {
        const angle = (Math.PI * 2 * index) / 12;
        const inner = pulse.radius * 0.72;
        const outer = pulse.radius * 1.06;
        ctx.beginPath();
        ctx.moveTo(Math.cos(angle) * inner, Math.sin(angle) * inner);
        ctx.lineTo(Math.cos(angle) * outer, Math.sin(angle) * outer);
        ctx.stroke();
      }
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, pulse.radius * 0.86, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, pulse.radius * 0.58, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  drawSkillEffects(ctx) {
    for (const effect of this.skillEffects) {
      const progress = 1 - effect.duration / Math.max(0.001, effect.maxDuration || effect.duration || 1);

      if (effect.kind === "frostBudZone") {
        ctx.save();
        ctx.translate(effect.x, effect.y);
        const pulse = Math.sin(performance.now() * 0.004 + effect.x * 0.01) * 0.04;
        const radius = effect.radius * (1 + pulse);
        ctx.fillStyle = "rgba(178, 238, 255, 0.13)";
        ctx.beginPath();
        ctx.arc(0, 0, radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = effect.color || "rgba(150, 226, 255, 0.72)";
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(0, 0, radius * 0.96, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = "rgba(255,255,255,0.76)";
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(0, 0, radius * 0.68, 0, Math.PI * 2);
        ctx.stroke();
        for (let index = 0; index < 10; index += 1) {
          const angle = (Math.PI * 2 * index) / 10 + progress * 1.2;
          ctx.save();
          ctx.rotate(angle);
          ctx.strokeStyle = index % 2 === 0 ? "rgba(232, 252, 255, 0.86)" : "rgba(142, 226, 255, 0.72)";
          ctx.beginPath();
          ctx.moveTo(radius * 0.24, 0);
          ctx.lineTo(radius * 0.82, 0);
          ctx.stroke();
          ctx.fillStyle = ctx.strokeStyle;
          tracePetal(ctx, radius * 0.24, radius * 0.07);
          ctx.fill();
          ctx.restore();
        }
        ctx.fillStyle = effect.accent || "rgba(245,253,255,0.92)";
        traceStar(ctx, radius * 0.22, radius * 0.09, 6);
        ctx.fill();
        ctx.restore();
        continue;
      }

      if (effect.kind === "vineWhip") {
        const controlX = (effect.x + effect.targetX) / 2 + (effect.targetY - effect.y) * 0.12;
        const controlY = (effect.y + effect.targetY) / 2 - (effect.targetX - effect.x) * 0.12;
        ctx.save();
        ctx.globalAlpha = 0.95 - progress * 0.65;
        ctx.strokeStyle = effect.color;
        ctx.lineWidth = effect.thickness * (1 - progress * 0.3);
        ctx.beginPath();
        ctx.moveTo(effect.x, effect.y);
        ctx.quadraticCurveTo(controlX, controlY, effect.targetX, effect.targetY);
        ctx.stroke();
        ctx.strokeStyle = effect.accent;
        ctx.lineWidth = 2;
        for (const ratio of [0.26, 0.5, 0.74]) {
          const x = lerp(lerp(effect.x, controlX, ratio), lerp(controlX, effect.targetX, ratio), ratio);
          const y = lerp(lerp(effect.y, controlY, ratio), lerp(controlY, effect.targetY, ratio), ratio);
          ctx.beginPath();
          ctx.moveTo(x - 5, y + 4);
          ctx.lineTo(x, y - 4);
          ctx.lineTo(x + 5, y + 4);
          ctx.stroke();
        }
        ctx.restore();
        continue;
      }

      if (effect.kind === "vineBloom") {
        ctx.save();
        ctx.translate(effect.x, effect.y);
        ctx.rotate(progress * 0.6);
        ctx.globalAlpha = 0.88 - progress * 0.5;
        for (let index = 0; index < 6; index += 1) {
          ctx.save();
          ctx.rotate((Math.PI * 2 * index) / 6);
          ctx.fillStyle = index % 2 === 0 ? effect.color : effect.accent;
          tracePetal(ctx, effect.radius * 0.82, effect.radius * 0.22);
          ctx.fill();
          ctx.restore();
        }
        ctx.fillStyle = "rgba(255,255,255,0.8)";
        ctx.beginPath();
        ctx.arc(0, 0, effect.radius * 0.16, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        continue;
      }

      if (effect.kind === "lotusBeam") {
        ctx.save();
        ctx.globalAlpha = 0.94 - progress * 0.72;
        ctx.strokeStyle = effect.color;
        ctx.shadowColor = effect.accent;
        ctx.shadowBlur = 12;
        ctx.lineWidth = effect.thickness;
        ctx.beginPath();
        ctx.moveTo(effect.x, effect.y);
        ctx.lineTo(effect.targetX, effect.targetY);
        ctx.stroke();
        ctx.strokeStyle = effect.accent;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(effect.x, effect.y);
        ctx.lineTo(effect.targetX, effect.targetY);
        ctx.stroke();
        ctx.fillStyle = effect.accent;
        ctx.beginPath();
        ctx.arc(effect.targetX, effect.targetY, 3.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        continue;
      }

      if (effect.kind === "meteorBurst") {
        ctx.save();
        ctx.translate(effect.x, effect.y);
        ctx.globalAlpha = 0.82 - progress * 0.5;
        ctx.strokeStyle = effect.color;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, effect.radius * (0.42 + progress * 0.4), 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = effect.accent;
        traceStar(ctx, effect.radius * (0.52 + progress * 0.16), effect.radius * 0.22, 6);
        ctx.fill();
        ctx.restore();
      }
    }
  }

  drawFields(ctx) {
    for (const field of this.fields) {
      ctx.save();
      ctx.translate(field.x, field.y);

      if (field.sourceSkillId === "dewGarden") {
        ctx.fillStyle = field.color;
        for (let index = 0; index < 8; index += 1) {
          ctx.save();
          ctx.rotate((Math.PI * 2 * index) / 8);
          ctx.beginPath();
          ctx.ellipse(0, field.radius * 0.42, field.radius * 0.24, field.radius * 0.52, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        ctx.fillStyle = "rgba(232, 255, 246, 0.24)";
        ctx.beginPath();
        ctx.arc(0, 0, field.radius * 0.46, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = field.edgeColor;
        ctx.setLineDash([10, 8]);
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, field.radius * 0.92, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      } else if (field.sourceSkillId === "stormBloom") {
        ctx.strokeStyle = field.edgeColor;
        ctx.lineWidth = 3;
        traceStar(ctx, field.radius * 0.78, field.radius * 0.36, 7);
        ctx.stroke();
        ctx.strokeStyle = field.color;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(-field.radius * 0.22, -field.radius * 0.66);
        ctx.lineTo(field.radius * 0.08, -field.radius * 0.18);
        ctx.lineTo(-field.radius * 0.08, -field.radius * 0.18);
        ctx.lineTo(field.radius * 0.22, field.radius * 0.54);
        ctx.stroke();
      } else if (field.sourceSkillId === "mushroomMine") {
        ctx.fillStyle = field.color;
        for (const [x, y, scale] of [[-0.32, -0.16, 0.42], [0.08, -0.24, 0.52], [0.34, 0.06, 0.38], [-0.08, 0.22, 0.46]]) {
          ctx.beginPath();
          ctx.arc(field.radius * x, field.radius * y, field.radius * scale, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.strokeStyle = field.edgeColor;
        ctx.lineWidth = 3;
        ctx.setLineDash([6, 7]);
        ctx.beginPath();
        ctx.arc(0, 0, field.radius * 0.86, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      } else if (field.sourceSkillId === "meteorSeed") {
        ctx.fillStyle = field.color;
        traceStar(ctx, field.radius * 0.68, field.radius * 0.28, 6);
        ctx.fill();
        ctx.strokeStyle = field.edgeColor;
        ctx.lineWidth = 3;
        ctx.setLineDash([8, 7]);
        ctx.beginPath();
        ctx.arc(0, 0, field.radius * 0.82, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.strokeStyle = "rgba(255, 190, 143, 0.72)";
        ctx.beginPath();
        ctx.moveTo(-field.radius * 0.38, -field.radius * 0.12);
        ctx.lineTo(field.radius * 0.18, field.radius * 0.1);
        ctx.lineTo(-field.radius * 0.08, field.radius * 0.34);
        ctx.lineTo(field.radius * 0.36, field.radius * 0.48);
        ctx.stroke();
      } else {
        ctx.fillStyle = field.color;
        ctx.beginPath();
        ctx.arc(0, 0, field.radius, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }
  }

  drawStrikes(ctx) {
    for (const strike of this.strikes) {
      ctx.save();
      ctx.translate(strike.x, strike.y);
      ctx.strokeStyle = strike.color;
      ctx.lineWidth = 3;
      traceDiamond(ctx, strike.radius * 0.95, strike.radius * 1.3);
      ctx.stroke();
      ctx.strokeStyle = "rgba(255, 255, 255, 0.7)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-strike.radius * 0.18, -strike.radius * 1.18);
      ctx.lineTo(strike.radius * 0.08, -strike.radius * 0.36);
      ctx.lineTo(-strike.radius * 0.04, -strike.radius * 0.36);
      ctx.lineTo(strike.radius * 0.22, strike.radius * 0.82);
      ctx.stroke();
      ctx.restore();
    }
  }

  drawMines(ctx) {
    for (const mine of this.mines) {
      ctx.save();
      ctx.translate(mine.x, mine.y);
      ctx.fillStyle = mine.armTime <= 0 ? "#e6c27e" : "#d9b27a";
      ctx.beginPath();
      ctx.arc(0, 0, mine.radius, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#8b5b39";
      ctx.fillRect(-3, -1, 6, 12);
      if (mine.armTime <= 0) {
        ctx.strokeStyle = "rgba(255, 242, 191, 0.86)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, -mine.radius * 0.2, mine.radius * 0.45, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  drawMeteors(ctx) {
    for (const meteor of this.meteors) {
      const progress = clamp(meteor.progress, 0, 1);
      const x = lerp(meteor.startX, meteor.targetX, progress);
      const y = lerp(meteor.startY, meteor.targetY, progress);
      const angle = Math.atan2(meteor.targetY - meteor.startY, meteor.targetX - meteor.startX) + Math.PI / 2;

      ctx.save();
      ctx.translate(meteor.targetX, meteor.targetY);
      ctx.globalAlpha = 0.28 + progress * 0.26;
      ctx.strokeStyle = meteor.color;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, meteor.radius * 0.72, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-meteor.radius * 0.42, 0);
      ctx.lineTo(meteor.radius * 0.42, 0);
      ctx.moveTo(0, -meteor.radius * 0.42);
      ctx.lineTo(0, meteor.radius * 0.42);
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle + meteor.spin * 0.08);
      ctx.strokeStyle = "rgba(255, 233, 205, 0.72)";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(0, meteor.radius * 0.3);
      ctx.lineTo(0, meteor.radius * 2.2);
      ctx.stroke();
      ctx.fillStyle = meteor.color;
      ctx.shadowColor = meteor.color;
      ctx.shadowBlur = 16;
      traceDiamond(ctx, meteor.radius * 0.48, meteor.radius * 0.9);
      ctx.fill();
      ctx.fillStyle = "rgba(255, 246, 231, 0.86)";
      traceStar(ctx, meteor.radius * 0.24, meteor.radius * 0.1, 5);
      ctx.fill();
      ctx.restore();
    }
  }

  drawBeacons(ctx) {
    for (const beacon of this.beacons) {
      const flash = clamp(1 - beacon.shotClock / beacon.shotInterval, 0, 1);
      ctx.save();
      ctx.translate(beacon.x, beacon.y);
      ctx.shadowColor = beacon.color;
      ctx.shadowBlur = 14;
      for (let index = 0; index < 6; index += 1) {
        ctx.save();
        ctx.rotate((Math.PI * 2 * index) / 6 + beacon.pulse * 0.06);
        ctx.fillStyle = index % 2 === 0 ? "rgba(255, 236, 189, 0.72)" : beacon.color;
        tracePetal(ctx, beacon.radius * 1.75, beacon.radius * 0.42);
        ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = "#fff5d8";
      ctx.beginPath();
      ctx.arc(0, 0, beacon.radius * 0.34, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#9a6d2d";
      ctx.fillRect(-2.5, beacon.radius * 0.1, 5, beacon.radius * 0.9);
      ctx.strokeStyle = `rgba(255, 247, 218, ${0.42 + flash * 0.34})`;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, beacon.radius * (0.72 + flash * 0.08), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  drawPickups(ctx) {
    for (const pickup of this.pickups) {
      const dx = pickup.x - this.player.x;
      const dy = pickup.y - this.player.y;
      const tailAngle = Math.atan2(dy, dx);
      const tailLength = Math.min(22, (pickup.pullSpeed || 0) * 0.03);
      ctx.save();
      ctx.translate(pickup.x, pickup.y);
      ctx.rotate(pickup.spin);
      if (tailLength > 0) {
        ctx.strokeStyle = "rgba(255, 247, 166, 0.42)";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(Math.cos(tailAngle) * 2, Math.sin(tailAngle) * 2);
        ctx.lineTo(Math.cos(tailAngle) * tailLength, Math.sin(tailAngle) * tailLength);
        ctx.stroke();
      }
      ctx.fillStyle = "#fff7a6";
      traceStar(ctx, pickup.radius * 1.45, pickup.radius * 0.72, 4);
      ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.9)";
      ctx.beginPath();
      ctx.arc(0, 0, pickup.radius * 0.32, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  drawOrbitals(ctx) {
    const state = this.skillStates.petalOrbit;
    if (!state) {
      return;
    }

    const definition = getSkillDefinition("petalOrbit");
    const stats = definition.statsByLevel[state.level - 1];
    const count = stats.count + (state.exclusives.petalCount || 0) + this.getSummonCountBonus("petalOrbit");
    const sizeScale = 1 + (state.exclusives.petalBloom || 0) * 0.2;
    const radius = stats.orbitRadius * this.player.rangeMultiplier * sizeScale;
    const petalRadius = stats.size * this.player.projectileSizeMultiplier * sizeScale;
    for (let index = 0; index < count; index += 1) {
      const angle = this.orbitAngle + (Math.PI * 2 * index) / count;
      const x = this.player.x + Math.cos(angle) * radius;
      const y = this.player.y + Math.sin(angle) * radius;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.fillStyle = definitionColor("petalOrbit");
      tracePetal(ctx, petalRadius * 2.3, petalRadius * 0.58);
      ctx.fill();
      ctx.strokeStyle = "rgba(255, 240, 247, 0.82)";
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(0, -petalRadius * 1.08);
      ctx.lineTo(0, petalRadius * 0.92);
      ctx.stroke();
      ctx.restore();
    }
  }
}

function definitionColor(skillId) {
  return getSkillDefinition(skillId)?.color || "#ffffff";
}
