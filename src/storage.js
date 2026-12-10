import {
  TALENT_LIBRARY,
  createDefaultUnlockState,
  getSkillDefinition,
  normalizeDifficultyLevel,
  normalizeInitialSkillId,
} from "./data.js";
import {
  BRANCH_BOON_IDS,
  GARDEN_REGIONS,
  INNATE_SKILL_IDS,
  MAX_ESSENCE_SLOTS,
  MAX_SKILL_SLOTS,
  PROTAGONIST_BLESSING_ID,
  STARTER_BOON_IDS,
  WAR_DIFFICULTIES,
  createDefaultBlessingState,
  createDefaultLoadout,
  createDefaultWorldState,
  getBlessingDefinition,
  getBlessingEquippableSkillIds,
  getBlessingSkillIds,
  getLandscapeDefinition,
  getRegionDefinition,
  getResonanceMaxSeconds,
  getResonanceTier,
  getStarEnergyReward,
} from "./garden-data.js";

const STORAGE_KEY = "sunny-survival-progress-v1";
const PROGRESS_VERSION = 6;

function createTalentState() {
  return Object.fromEntries(TALENT_LIBRARY.map((talent) => [talent.id, 0]));
}

export function createDefaultProgress() {
  return {
    version: PROGRESS_VERSION,
    meta: {
      totalCoins: 0,
      runs: 0,
      wins: 0,
      bestTime: 0,
      bestLevel: 1,
    },
    settings: {
      difficultyLevel: 1,
      initialSkillId: "elfArrow",
      eyeComfortMode: false,
      muted: false,
      reducedMotion: false,
      perspectiveMode: false,
    },
    talents: createTalentState(),
    unlocks: createDefaultUnlockState(),
    codex: {
      monsters: [],
      skills: [],
    },
    world: createDefaultWorldState(),
  };
}

function clampInt(value, fallbackValue, min, max) {
  const parsed = Number.isFinite(Number(value)) ? Math.floor(Number(value)) : fallbackValue;
  return Math.max(min, Math.min(max, parsed));
}

function normalizeBlessings(rawWorld) {
  const blessings = createDefaultBlessingState();

  const rawBlessings = rawWorld?.blessings && typeof rawWorld.blessings === "object" ? rawWorld.blessings : {};
  for (const [blessingId, entry] of Object.entries(rawBlessings)) {
    const definition = getBlessingDefinition(blessingId);
    if (!definition || !entry || typeof entry !== "object") {
      continue;
    }
    const resonanceTime = clampInt(entry.resonanceTime, 0, 0, getResonanceMaxSeconds(blessingId));
    blessings[blessingId] = {
      granted: Boolean(entry.granted),
      resonanceTime,
      // 已深赐档数不能超过当前档位。
      deepCount: clampInt(entry.deepCount, 0, 0, getResonanceTier(blessingId, resonanceTime)),
      // 本源是 P3 内容；只有当该提供者确实定义了本源时才保留标记。
      essence: Boolean(entry.essence) && Boolean(definition.essence),
    };
  }

  // 主角赐福恒定已授予。
  blessings[PROTAGONIST_BLESSING_ID] = {
    ...(blessings[PROTAGONIST_BLESSING_ID] || { resonanceTime: 0, deepCount: 0, essence: false }),
    granted: true,
  };

  return blessings;
}

function collectEquippableSkillIds(blessings) {
  const skillIds = new Set();
  for (const [blessingId, entry] of Object.entries(blessings || {})) {
    if (!entry?.granted) {
      continue;
    }
    for (const skillId of getBlessingEquippableSkillIds(blessingId)) {
      skillIds.add(skillId);
    }
  }
  return skillIds;
}

function collectGrantedEssenceIds(blessings) {
  const essenceIds = new Set();
  for (const [blessingId, entry] of Object.entries(blessings || {})) {
    if (!entry?.granted || !entry.essence) {
      continue;
    }
    const essenceId = getBlessingDefinition(blessingId)?.essence?.id;
    if (essenceId) {
      essenceIds.add(essenceId);
    }
  }
  return essenceIds;
}

function normalizeLoadout(rawWorld, blessings) {
  const fallback = createDefaultLoadout();
  const raw = rawWorld?.loadout && typeof rawWorld.loadout === "object" ? rawWorld.loadout : {};

  const skillSlots = clampInt(raw.skillSlots, fallback.skillSlots, 1, MAX_SKILL_SLOTS);
  const essenceSlots = clampInt(raw.essenceSlots, fallback.essenceSlots, 0, MAX_ESSENCE_SLOTS);

  const equippable = collectEquippableSkillIds(blessings);
  const innate = new Set(INNATE_SKILL_IDS);
  const skillIds = [];
  for (const skillId of Array.isArray(raw.skillIds) ? raw.skillIds : []) {
    if (skillIds.length >= skillSlots) {
      break;
    }
    // 固有技能恒定可用，不占槽也不入列；未授予的技能一律剔除。
    if (innate.has(skillId) || !equippable.has(skillId) || skillIds.includes(skillId)) {
      continue;
    }
    skillIds.push(skillId);
  }

  const grantedEssences = collectGrantedEssenceIds(blessings);
  const essenceIds = [];
  for (const essenceId of Array.isArray(raw.essenceIds) ? raw.essenceIds : []) {
    if (essenceIds.length >= essenceSlots) {
      break;
    }
    if (!grantedEssences.has(essenceId) || essenceIds.includes(essenceId)) {
      continue;
    }
    essenceIds.push(essenceId);
  }

  return { skillIds, essenceIds, skillSlots, essenceSlots };
}

function uniqueValid(list, isValid, fallbackList) {
  return Array.isArray(list) ? [...new Set(list.filter(isValid))] : [...fallbackList];
}

function normalizeRegionStars(rawStars) {
  const stars = {};
  if (!rawStars || typeof rawStars !== "object") {
    return stars;
  }
  const difficultyIds = new Set(WAR_DIFFICULTIES.map((difficulty) => difficulty.id));
  for (const [regionId, cleared] of Object.entries(rawStars)) {
    if (!getRegionDefinition(regionId) || !Array.isArray(cleared)) {
      continue;
    }
    const valid = [...new Set(cleared.filter((difficultyId) => difficultyIds.has(difficultyId)))];
    if (valid.length > 0) {
      stars[regionId] = valid;
    }
  }
  return stars;
}

// 地图进度相关字段：只保留当前地图里存在的节点、景观与增益。
function normalizeWorldProgress(rawWorld, fallbackWorld) {
  const liberatedRegions = uniqueValid(rawWorld?.liberatedRegions, (id) => Boolean(getRegionDefinition(id)), fallbackWorld.liberatedRegions);
  if (!liberatedRegions.includes(GARDEN_REGIONS[0].id)) {
    liberatedRegions.unshift(GARDEN_REGIONS[0].id);
  }
  return {
    liberatedRegions,
    unlockedLandscapes: uniqueValid(rawWorld?.unlockedLandscapes, (id) => Boolean(getLandscapeDefinition(id)), fallbackWorld.unlockedLandscapes),
    unlockedBoons: uniqueValid(rawWorld?.unlockedBoons, (id) => BRANCH_BOON_IDS.includes(id), fallbackWorld.unlockedBoons),
    regionStars: normalizeRegionStars(rawWorld?.regionStars),
  };
}

function mergeProgress(raw) {
  const fallback = createDefaultProgress();
  // 第 3 阶段起地图结构整体重做，旧版本存档不做迁移，直接从新档开始。
  if (!raw || typeof raw !== "object" || raw.version !== PROGRESS_VERSION) {
    return fallback;
  }

  const meta = { ...fallback.meta, ...(raw.meta || {}) };
  const talents = { ...fallback.talents, ...(raw.talents || {}) };
  const defaultUnlocks = createDefaultUnlockState();
  const unlocks = {
    skills: { ...defaultUnlocks.skills, ...(raw.unlocks?.skills || {}) },
    exclusives: { ...defaultUnlocks.exclusives, ...(raw.unlocks?.exclusives || {}) },
    disabledExclusives: { ...defaultUnlocks.disabledExclusives, ...(raw.unlocks?.disabledExclusives || {}) },
  };
  const settings = {
    ...fallback.settings,
    ...(raw.settings || {}),
    difficultyLevel: normalizeDifficultyLevel(raw.settings?.difficultyLevel ?? fallback.settings.difficultyLevel),
    initialSkillId: normalizeInitialSkillId(raw.settings?.initialSkillId ?? fallback.settings.initialSkillId, unlocks),
    eyeComfortMode: Boolean(raw.settings?.eyeComfortMode ?? fallback.settings.eyeComfortMode),
    muted: Boolean(raw.settings?.muted ?? fallback.settings.muted),
    reducedMotion: Boolean(raw.settings?.reducedMotion ?? fallback.settings.reducedMotion),
    perspectiveMode: Boolean(raw.settings?.perspectiveMode ?? fallback.settings.perspectiveMode),
  };
  const codex = {
    monsters: Array.isArray(raw.codex?.monsters) ? [...new Set(raw.codex.monsters)] : [],
    skills: Array.isArray(raw.codex?.skills) ? [...new Set(raw.codex.skills)] : [],
  };
  const fallbackWorld = createDefaultWorldState();
  const blessings = normalizeBlessings(raw.world);
  const world = {
    ...fallbackWorld,
    ...(raw.world || {}),
    ...normalizeWorldProgress(raw.world, fallbackWorld),
    blessings,
    loadout: normalizeLoadout(raw.world, blessings),
  };

  return {
    version: PROGRESS_VERSION,
    meta,
    settings,
    talents,
    unlocks,
    codex,
    world,
  };
}

export function loadProgress() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return createDefaultProgress();
    }
    return mergeProgress(JSON.parse(raw));
  } catch {
    return createDefaultProgress();
  }
}

export function saveProgress(progress) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    return;
  }
}

export function applyRunResult(progress, result) {
  const next = mergeProgress(progress);
  next.meta.totalCoins += result.coinsEarned;
  next.meta.runs += 1;
  next.meta.wins += result.victory ? 1 : 0;
  next.meta.bestTime = Math.max(next.meta.bestTime, Math.floor(result.survivalTime));
  next.meta.bestLevel = Math.max(next.meta.bestLevel, result.level);

  for (const monsterId of result.discoveries.monsters) {
    if (!next.codex.monsters.includes(monsterId)) {
      next.codex.monsters.push(monsterId);
    }
  }

  for (const skillId of result.discoveries.skills) {
    if (!next.codex.skills.includes(skillId)) {
      next.codex.skills.push(skillId);
    }
  }

  accrueResonanceInPlace(next, result.allowedSkillIds, result.survivalTime);

  saveProgress(next);
  return next;
}

// 深赐候选：本局携带的该赐福技能中，尚未解锁且前置已满足的专属，取价格最高的一项。
function pickDeepBlessingExclusive(unlocks, skillIds) {
  let picked = null;
  for (const skillId of skillIds) {
    for (const exclusive of getSkillDefinition(skillId)?.exclusiveUpgrades || []) {
      if (unlocks.exclusives[exclusive.id]) {
        continue;
      }
      if (exclusive.metaPrerequisite && !unlocks.exclusives[exclusive.metaPrerequisite]) {
        continue;
      }
      if (!picked || (exclusive.unlockCost || 0) > (picked.unlockCost || 0)) {
        picked = exclusive;
      }
    }
  }
  return picked;
}

// 共鸣：本局携带了哪份赐福的技能，那份赐福就累计本局出战时间；每跨过一档深赐一项专属。
// 深赐只从本局携带的技能中挑；没挑到的档位留作待深赐（档位 − deepCount），下次携带时补发。
function accrueResonanceInPlace(progress, carriedSkillIds, survivalTime) {
  const seconds = Math.max(0, Math.floor(Number(survivalTime) || 0));
  const carried = new Set(Array.isArray(carriedSkillIds) ? carriedSkillIds : []);
  if (seconds === 0 || carried.size === 0) {
    return;
  }

  for (const [blessingId, entry] of Object.entries(progress.world.blessings)) {
    if (!entry?.granted) {
      continue;
    }
    const carriedSkills = getBlessingSkillIds(blessingId).filter((skillId) => carried.has(skillId));
    if (carriedSkills.length === 0) {
      continue;
    }

    entry.resonanceTime = Math.min(getResonanceMaxSeconds(blessingId), entry.resonanceTime + seconds);
    const tier = getResonanceTier(blessingId, entry.resonanceTime);

    while (entry.deepCount < tier) {
      const exclusive = pickDeepBlessingExclusive(progress.unlocks, carriedSkills);
      if (!exclusive) {
        break;
      }
      progress.unlocks.exclusives[exclusive.id] = true;
      progress.unlocks.disabledExclusives[exclusive.id] = false;
      entry.deepCount += 1;
    }
  }
}

// 待深赐档数：只在名下技能还有可深赐的专属时才算数，避免显示永远领不到的档位。
export function getPendingDeepCount(progress, blessingId) {
  const entry = progress?.world?.blessings?.[blessingId];
  if (!entry?.granted) {
    return 0;
  }
  const owed = getResonanceTier(blessingId, entry.resonanceTime) - entry.deepCount;
  if (owed <= 0 || !pickDeepBlessingExclusive(progress.unlocks, getBlessingSkillIds(blessingId))) {
    return 0;
  }
  return owed;
}

// 对比结算前后的存档，得出本局的共鸣升档与深赐专属，供结算界面展示。
export function getResonanceGains(before, after) {
  const tierUps = [];
  for (const [blessingId, entry] of Object.entries(after?.world?.blessings || {})) {
    const fromTier = getResonanceTier(blessingId, before?.world?.blessings?.[blessingId]?.resonanceTime || 0);
    const toTier = getResonanceTier(blessingId, entry?.resonanceTime || 0);
    if (toTier > fromTier) {
      tierUps.push({ blessingId, tier: toTier });
    }
  }
  const exclusiveIds = Object.keys(after?.unlocks?.exclusives || {}).filter(
    (exclusiveId) => after.unlocks.exclusives[exclusiveId] && !before?.unlocks?.exclusives?.[exclusiveId],
  );
  return { tierUps, exclusiveIds };
}

export function purchaseTalent(progress, talent, currentLevel) {
  const next = mergeProgress(progress);
  next.talents[talent.id] = currentLevel + 1;
  return next;
}

export function updateSettings(progress, partialSettings) {
  const next = mergeProgress(progress);
  next.settings = {
    ...next.settings,
    ...partialSettings,
    difficultyLevel: normalizeDifficultyLevel(partialSettings?.difficultyLevel ?? next.settings.difficultyLevel),
    initialSkillId: normalizeInitialSkillId(partialSettings?.initialSkillId ?? next.settings.initialSkillId, next.unlocks),
    eyeComfortMode: Boolean(partialSettings?.eyeComfortMode ?? next.settings.eyeComfortMode),
    muted: Boolean(partialSettings?.muted ?? next.settings.muted),
    reducedMotion: Boolean(partialSettings?.reducedMotion ?? next.settings.reducedMotion),
    perspectiveMode: Boolean(partialSettings?.perspectiveMode ?? next.settings.perspectiveMode),
  };
  return next;
}

export function purchaseSkillUnlock(progress, skill) {
  const next = mergeProgress(progress);
  next.unlocks.skills[skill.id] = true;
  if (skill.starterExclusiveId) {
    next.unlocks.exclusives[skill.starterExclusiveId] = true;
    next.unlocks.disabledExclusives[skill.starterExclusiveId] = false;
  }
  return next;
}

export function purchaseExclusiveUnlock(progress, exclusiveId) {
  const next = mergeProgress(progress);
  next.unlocks.exclusives[exclusiveId] = true;
  next.unlocks.disabledExclusives[exclusiveId] = false;
  return next;
}

export function setExclusiveEnabled(progress, exclusiveId, enabled) {
  const next = mergeProgress(progress);
  next.unlocks.disabledExclusives[exclusiveId] = !enabled;
  return next;
}

export function updateWorldState(progress, partialWorld) {
  const next = mergeProgress(progress);
  const merged = { ...next.world, ...partialWorld };
  next.world = {
    ...merged,
    ...normalizeWorldProgress(merged, next.world),
    blessings: partialWorld?.blessings && typeof partialWorld.blessings === "object"
      ? normalizeBlessings({ blessings: partialWorld.blessings })
      : next.world.blessings,
  };
  // 赐福或槽位可能被一并改动，统一过一遍装配校验。
  next.world.loadout = normalizeLoadout(next.world, next.world.blessings);
  return next;
}

// 已授予的赐福（含主角固有技能）中，当前可供装备的技能 id。
export function getGrantedSkillIds(world) {
  return [...new Set([...INNATE_SKILL_IDS, ...collectEquippableSkillIds(world?.blessings)])];
}

export function isBlessingGranted(world, blessingId) {
  return Boolean(world?.blessings?.[blessingId]?.granted);
}

// 授予初赐。若技能槽尚有空位，顺手装备上去——避免玩家刚拿到赐福却带不出场。
function grantBlessingInPlace(world, blessingId) {
  const definition = getBlessingDefinition(blessingId);
  if (!definition) {
    return false;
  }

  const existing = world.blessings[blessingId];
  if (existing?.granted) {
    return false;
  }

  world.blessings[blessingId] = {
    granted: true,
    resonanceTime: existing?.resonanceTime || 0,
    deepCount: existing?.deepCount || 0,
    essence: Boolean(existing?.essence) && Boolean(definition.essence),
  };

  const innate = new Set(INNATE_SKILL_IDS);
  for (const skillId of getBlessingEquippableSkillIds(blessingId)) {
    if (world.loadout.skillIds.length >= world.loadout.skillSlots) {
      break;
    }
    if (innate.has(skillId) || world.loadout.skillIds.includes(skillId)) {
      continue;
    }
    world.loadout.skillIds.push(skillId);
  }

  return true;
}

export function grantBlessing(progress, blessingId) {
  const next = mergeProgress(progress);
  grantBlessingInPlace(next.world, blessingId);
  return next;
}

export function setLoadoutSkills(progress, skillIds) {
  const next = mergeProgress(progress);
  const equippable = collectEquippableSkillIds(next.world.blessings);
  const innate = new Set(INNATE_SKILL_IDS);
  const resolved = [];

  for (const skillId of Array.isArray(skillIds) ? skillIds : []) {
    if (resolved.length >= next.world.loadout.skillSlots) {
      break;
    }
    if (innate.has(skillId) || !equippable.has(skillId) || resolved.includes(skillId)) {
      continue;
    }
    resolved.push(skillId);
  }

  next.world.loadout = { ...next.world.loadout, skillIds: resolved };
  return next;
}

export function expandSkillSlots(progress, amount = 1) {
  const next = mergeProgress(progress);
  next.world.loadout = {
    ...next.world.loadout,
    skillSlots: clampInt(next.world.loadout.skillSlots + amount, next.world.loadout.skillSlots, 1, MAX_SKILL_SLOTS),
  };
  return next;
}

// 首次解放节点：记为已解放并发放该节点的全部奖励（赐福 / 景观 / 特殊增益）。重复解放不会重复发放。
export function liberateRegion(progress, regionId) {
  const next = mergeProgress(progress);
  const region = getRegionDefinition(regionId);
  if (!region || next.world.liberatedRegions.includes(regionId)) {
    return next;
  }
  next.world.liberatedRegions.push(regionId);

  for (const reward of region.rewards) {
    if (reward.type === "blessing") {
      grantBlessingInPlace(next.world, reward.targetId);
    } else if (reward.type === "landscape" && !next.world.unlockedLandscapes.includes(reward.targetId)) {
      next.world.unlockedLandscapes.push(reward.targetId);
    } else if (reward.type === "boon" && !next.world.unlockedBoons.includes(reward.targetId)) {
      next.world.unlockedBoons.push(reward.targetId);
    }
  }

  return next;
}

// 难度星：该节点该档难度首次通关时记 1 颗星，并一次性发放植物能量。
export function awardRegionStar(progress, regionId, difficultyId) {
  const next = mergeProgress(progress);
  if (!getRegionDefinition(regionId) || !WAR_DIFFICULTIES.some((difficulty) => difficulty.id === difficultyId)) {
    return next;
  }
  const cleared = next.world.regionStars[regionId] || [];
  if (cleared.includes(difficultyId)) {
    return next;
  }
  next.world.regionStars[regionId] = [...cleared, difficultyId];
  next.meta.totalCoins += getStarEnergyReward(regionId, difficultyId);
  return next;
}

export function getRegionStarCount(world, regionId) {
  return world?.regionStars?.[regionId]?.length || 0;
}

export function getTotalStarCount(world) {
  return Object.values(world?.regionStars || {}).reduce((sum, cleared) => sum + cleared.length, 0);
}

// 本局猎杀波可抽到的特殊增益：开局 3 个 + 增益分支解锁的。
export function getAllowedBoonIds(world) {
  return [...STARTER_BOON_IDS, ...(world?.unlockedBoons || []).filter((id) => !STARTER_BOON_IDS.includes(id))];
}