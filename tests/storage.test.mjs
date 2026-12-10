import { describe, test } from "node:test";
import assert from "node:assert/strict";

import { getSkillDefinition, normalizeInitialSkillId } from "../src/data.js";
import {
  BLESSING_LIBRARY,
  DEFAULT_SKILL_SLOTS,
  GARDEN_REGIONS,
  MAX_SKILL_SLOTS,
  STARTER_BOON_IDS,
  getBlessingDefinition,
  getResonanceMaxSeconds,
  getSkillSlotCost,
  getStarEnergyReward,
} from "../src/garden-data.js";
import {
  applyRunResult,
  awardRegionStar,
  createDefaultProgress,
  expandSkillSlots,
  getAllowedBoonIds,
  getGrantedSkillIds,
  getPendingDeepCount,
  getRegionStarCount,
  getResonanceGains,
  getTotalStarCount,
  grantBlessing,
  isBlessingGranted,
  liberateRegion,
  loadProgress,
  setLoadoutSkills,
  updateWorldState,
} from "../src/storage.js";
import { PROTAGONIST_BLESSING_ID, otherProviderBlessing, providerBlessing, runResult } from "./support/fixtures.mjs";

// applyRunResult 会先走一遍 mergeProgress，空结算即可当作「读档」使用。
const load = (raw) => applyRunResult({ version: 6, ...raw }, runResult());
const exclusiveIdsOf = (skillId) => getSkillDefinition(skillId).exclusiveUpgrades.map((exclusive) => exclusive.id);
const lockedCount = (progress, skillId) =>
  exclusiveIdsOf(skillId).filter((exclusiveId) => !progress.unlocks.exclusives[exclusiveId]).length;
const regionWith = (type) => GARDEN_REGIONS.find((region) => region.rewards.some((reward) => reward.type === type));

describe("默认存档", () => {
  test("版本 6，主角已获赐福，开局只有精灵箭术，只解放了第 1 关", () => {
    const progress = createDefaultProgress();
    assert.equal(progress.version, 6);
    assert.equal(progress.settings.initialSkillId, "elfArrow");
    assert.deepEqual(progress.world.loadout.skillIds, []);
    assert.equal(progress.world.loadout.skillSlots, DEFAULT_SKILL_SLOTS);
    assert.deepEqual(progress.world.blessings[PROTAGONIST_BLESSING_ID], {
      granted: true,
      resonanceTime: 0,
      deepCount: 0,
      essence: false,
    });
    assert.deepEqual(getGrantedSkillIds(progress.world), ["elfArrow"]);
    assert.deepEqual(progress.world.liberatedRegions, ["trunk-1"]);
    assert.deepEqual(progress.world.unlockedBoons, []);
    assert.deepEqual(progress.world.regionStars, {});
  });

  test("没有 localStorage 时 loadProgress 回落到默认存档", () => {
    assert.deepEqual(loadProgress(), createDefaultProgress());
  });
});

describe("存档读取", () => {
  test("旧版本存档（v5 及以前）不迁移，直接从新档开始", () => {
    for (const version of [undefined, 3, 4, 5]) {
      const progress = applyRunResult(
        { version, meta: { totalCoins: 999 }, world: { liberatedRegions: ["region-2"] } },
        runResult(),
      );
      assert.equal(progress.meta.totalCoins, 0, String(version));
      assert.deepEqual(progress.world.liberatedRegions, ["trunk-1"], String(version));
    }
  });

  test("地图进度只保留当前地图里存在的节点、景观、增益与难度", () => {
    const progress = load({
      world: {
        liberatedRegions: ["trunk-2", "trunk-2", "region-5"],
        unlockedLandscapes: ["sunDial", "nope"],
        unlockedBoons: ["chainTrigger", "multicast", "nope"],
        regionStars: { "trunk-2": ["easy", "easy", "bogus"], "region-5": ["easy"], "trunk-3": [] },
      },
    });
    assert.deepEqual(progress.world.liberatedRegions, ["trunk-1", "trunk-2"]);
    assert.deepEqual(progress.world.unlockedLandscapes, ["sunDial"]);
    assert.deepEqual(progress.world.unlockedBoons, ["chainTrigger"]);
    assert.deepEqual(progress.world.regionStars, { "trunk-2": ["easy"] });
  });
  test("坏数据被钳制：共鸣时间不超过上限，deepCount 不超过当前档位", () => {
    const progress = load({
      world: {
        blessings: {
          [providerBlessing.id]: { granted: true, resonanceTime: 700, deepCount: 9 },
          [otherProviderBlessing.id]: { granted: true, resonanceTime: -5 },
          [PROTAGONIST_BLESSING_ID]: { granted: false, resonanceTime: 1e9 },
        },
      },
    });
    assert.equal(progress.world.blessings[providerBlessing.id].deepCount, 1);
    assert.equal(progress.world.blessings[otherProviderBlessing.id].resonanceTime, 0);
    assert.equal(progress.world.blessings[PROTAGONIST_BLESSING_ID].granted, true);
    assert.equal(progress.world.blessings[PROTAGONIST_BLESSING_ID].resonanceTime, getResonanceMaxSeconds(PROTAGONIST_BLESSING_ID));
  });

  test("旧存档里装配的飞剑术被卸下，初始技能回落到精灵箭术", () => {
    const progress = load({
      world: { loadout: { skillIds: ["flyingSword"], skillSlots: 2 } },
      settings: { initialSkillId: "flyingSword" },
    });
    assert.deepEqual(progress.world.loadout.skillIds, []);
    assert.equal(progress.settings.initialSkillId, "elfArrow");
    assert.equal(normalizeInitialSkillId("flyingSword", progress.unlocks), "elfArrow");
  });

  test("本源标记只在提供者定义了本源时保留", () => {
    const withEssence = BLESSING_LIBRARY.find((blessing) => !blessing.innate && blessing.essence);
    const withoutEssence = BLESSING_LIBRARY.find((blessing) => !blessing.innate && !blessing.essence);
    const progress = load({
      world: {
        blessings: {
          [withEssence.id]: { granted: true, essence: true },
          [withoutEssence.id]: { granted: true, essence: true },
        },
      },
    });
    assert.equal(progress.world.blessings[withEssence.id].essence, true);
    assert.equal(progress.world.blessings[withoutEssence.id].essence, false);
  });
});

describe("赐福与装配", () => {
  test("授予赐福时有空槽就自动装配，满槽不顶替", () => {
    let progress = createDefaultProgress();
    progress = grantBlessing(progress, providerBlessing.id);
    progress = grantBlessing(progress, otherProviderBlessing.id);
    assert.deepEqual(progress.world.loadout.skillIds, [providerBlessing.skillId, otherProviderBlessing.skillId]);

    const third = getBlessingDefinition("cometseed");
    progress = grantBlessing(progress, third.id);
    assert.equal(isBlessingGranted(progress.world, third.id), true);
    assert.deepEqual(progress.world.loadout.skillIds, [providerBlessing.skillId, otherProviderBlessing.skillId]);
  });

  test("装配只接受已授予、非固有、不重复的技能，并受槽位限制", () => {
    let progress = grantBlessing(createDefaultProgress(), providerBlessing.id);
    progress = setLoadoutSkills(progress, [
      "elfArrow",
      providerBlessing.skillId,
      providerBlessing.skillId,
      otherProviderBlessing.skillId,
      "flyingSword",
    ]);
    assert.deepEqual(progress.world.loadout.skillIds, [providerBlessing.skillId]);
  });

  test("已兑换过的赐福在解放来源节点时不会重复装配", () => {
    let progress = grantBlessing(createDefaultProgress(), providerBlessing.id);
    progress = liberateRegion(progress, providerBlessing.sourceRegionId);
    assert.ok(progress.world.liberatedRegions.includes(providerBlessing.sourceRegionId));
    assert.equal(progress.world.loadout.skillIds.filter((skillId) => skillId === providerBlessing.skillId).length, 1);
  });

  test("技能槽扩充到上限为止", () => {
    let progress = createDefaultProgress();
    for (let index = 0; index < 10; index += 1) {
      progress = expandSkillSlots(progress, 1);
    }
    assert.equal(progress.world.loadout.skillSlots, MAX_SKILL_SLOTS);
    assert.equal(getSkillSlotCost(MAX_SKILL_SLOTS), null);
    assert.equal(getSkillSlotCost(DEFAULT_SKILL_SLOTS), 240);
    assert.equal(getSkillSlotCost(DEFAULT_SKILL_SLOTS + 1), 460);
  });

  test("updateWorldState 改动赐福后会重新校验装配", () => {
    let progress = grantBlessing(createDefaultProgress(), providerBlessing.id);
    progress = updateWorldState(progress, { blessings: { [PROTAGONIST_BLESSING_ID]: { granted: true } } });
    assert.deepEqual(progress.world.loadout.skillIds, []);
  });
});

describe("结算", () => {
  test("植物能量、局数、胜场、最好成绩与图鉴被记录", () => {
    const progress = applyRunResult(
      createDefaultProgress(),
      runResult(["elfArrow"], 123.9, {
        victory: true,
        coinsEarned: 40,
        level: 7,
        discoveries: { monsters: ["m1", "m1"], skills: ["elfArrow"] },
      }),
    );
    assert.equal(progress.meta.totalCoins, 40);
    assert.equal(progress.meta.runs, 1);
    assert.equal(progress.meta.wins, 1);
    assert.equal(progress.meta.bestTime, 123);
    assert.equal(progress.meta.bestLevel, 7);
    assert.deepEqual(progress.codex.monsters, ["m1"]);
  });
});

describe("共鸣与深赐", () => {
  test("只有被携带出战、且已获赐福的技能累计时间", () => {
    let progress = grantBlessing(createDefaultProgress(), providerBlessing.id);
    progress = applyRunResult(progress, runResult(["elfArrow", providerBlessing.skillId, otherProviderBlessing.skillId], 300));
    assert.equal(progress.world.blessings[providerBlessing.id].resonanceTime, 300);
    assert.equal(progress.world.blessings[PROTAGONIST_BLESSING_ID].resonanceTime, 300);
    assert.equal(progress.world.blessings[otherProviderBlessing.id], undefined);

    progress = applyRunResult(progress, runResult(["elfArrow"], 300));
    assert.equal(progress.world.blessings[providerBlessing.id].resonanceTime, 300);
  });

  test("跨档时深赐研究价最高的可解锁专属，且不改动结算前的存档", () => {
    const before = grantBlessing(createDefaultProgress(), providerBlessing.id);
    const after = applyRunResult(before, runResult([providerBlessing.skillId], 650));
    const candidates = getSkillDefinition(providerBlessing.skillId).exclusiveUpgrades.filter(
      (exclusive) => !before.unlocks.exclusives[exclusive.id],
    );
    const expected = candidates.reduce((best, exclusive) =>
      (exclusive.unlockCost || 0) > (best.unlockCost || 0) ? exclusive : best,
    );
    assert.equal(after.unlocks.exclusives[expected.id], true);
    assert.equal(before.unlocks.exclusives[expected.id], false);
    assert.deepEqual(getResonanceGains(before, after), {
      tierUps: [{ blessingId: providerBlessing.id, tier: 1 }],
      exclusiveIds: [expected.id],
    });
  });

  test("跨局累计；单局跨多档会一次发完并封顶", () => {
    let progress = grantBlessing(createDefaultProgress(), providerBlessing.id);
    progress = applyRunResult(progress, runResult([providerBlessing.skillId], 400));
    progress = applyRunResult(progress, runResult([providerBlessing.skillId], 400));
    assert.equal(progress.world.blessings[providerBlessing.id].resonanceTime, 800);
    assert.equal(progress.world.blessings[providerBlessing.id].deepCount, 1);

    progress = applyRunResult(progress, runResult([providerBlessing.skillId], 99999));
    assert.equal(progress.world.blessings[providerBlessing.id].resonanceTime, getResonanceMaxSeconds(providerBlessing.id));
    assert.equal(lockedCount(progress, providerBlessing.skillId), 0);
    assert.deepEqual(getResonanceGains(progress, applyRunResult(progress, runResult([providerBlessing.skillId], 600))), {
      tierUps: [],
      exclusiveIds: [],
    });
  });

  test("主角 4 档刚好解锁精灵箭术的全部专属", () => {
    const progress = applyRunResult(createDefaultProgress(), runResult(["elfArrow"], getResonanceMaxSeconds(PROTAGONIST_BLESSING_ID)));
    assert.equal(lockedCount(progress, "elfArrow"), 0);
    assert.equal(progress.world.blessings[PROTAGONIST_BLESSING_ID].deepCount, 4);
    assert.equal(getPendingDeepCount(progress, PROTAGONIST_BLESSING_ID), 0);
  });

  test("专属都已研究时升档不发放，也不显示待深赐", () => {
    let progress = grantBlessing(createDefaultProgress(), providerBlessing.id);
    for (const exclusiveId of exclusiveIdsOf(providerBlessing.skillId)) {
      progress.unlocks.exclusives[exclusiveId] = true;
    }
    progress = applyRunResult(progress, runResult([providerBlessing.skillId], 3600));
    assert.equal(progress.world.blessings[providerBlessing.id].deepCount, 0);
    assert.equal(getPendingDeepCount(progress, providerBlessing.id), 0);
  });

  test("先研究掉一项后，欠下的档位在下次出战时补发", () => {
    let progress = grantBlessing(createDefaultProgress(), providerBlessing.id);
    const exclusiveIds = exclusiveIdsOf(providerBlessing.skillId);
    for (const exclusiveId of exclusiveIds) {
      progress.unlocks.exclusives[exclusiveId] = true;
    }
    progress = applyRunResult(progress, runResult([providerBlessing.skillId], 650));
    assert.equal(progress.world.blessings[providerBlessing.id].deepCount, 0);

    progress.unlocks.exclusives[exclusiveIds[0]] = false;
    assert.equal(getPendingDeepCount(progress, providerBlessing.id), 1);
    progress = applyRunResult(progress, runResult([providerBlessing.skillId], 1));
    assert.equal(progress.unlocks.exclusives[exclusiveIds[0]], true);
    assert.equal(progress.world.blessings[providerBlessing.id].deepCount, 1);
  });

  test("没有 allowedSkillIds 或时长为 0 时不累计", () => {
    const progress = applyRunResult(createDefaultProgress(), runResult(undefined, 900));
    assert.equal(progress.world.blessings[PROTAGONIST_BLESSING_ID].resonanceTime, 0);
    const zero = applyRunResult(createDefaultProgress(), runResult(["elfArrow"], 0));
    assert.equal(zero.world.blessings[PROTAGONIST_BLESSING_ID].resonanceTime, 0);
  });
});

describe("节点解放与首通奖励", () => {
  test("解放节点发放全部首通奖励：赐福、景观、特殊增益", () => {
    let progress = createDefaultProgress();
    const blessingNode = regionWith("blessing");
    const landscapeNode = regionWith("landscape");
    const boonNode = regionWith("boon");
    progress = liberateRegion(progress, blessingNode.id);
    progress = liberateRegion(progress, landscapeNode.id);
    progress = liberateRegion(progress, boonNode.id);

    const blessingId = blessingNode.rewards.find((reward) => reward.type === "blessing").targetId;
    const landscapeId = landscapeNode.rewards.find((reward) => reward.type === "landscape").targetId;
    const boonId = boonNode.rewards.find((reward) => reward.type === "boon").targetId;
    assert.equal(isBlessingGranted(progress.world, blessingId), true);
    assert.deepEqual(progress.world.unlockedLandscapes, [landscapeId]);
    assert.deepEqual(progress.world.unlockedBoons, [boonId]);
    assert.deepEqual(getAllowedBoonIds(progress.world), [...STARTER_BOON_IDS, boonId]);
  });

  test("重复解放不会重复发放，未知节点被忽略", () => {
    const node = regionWith("boon");
    let progress = liberateRegion(createDefaultProgress(), node.id);
    progress = liberateRegion(progress, node.id);
    progress = liberateRegion(progress, "region-1");
    assert.equal(progress.world.unlockedBoons.length, 1);
    assert.equal(progress.world.liberatedRegions.filter((id) => id === node.id).length, 1);
    assert.equal(progress.world.liberatedRegions.includes("region-1"), false);
  });

  test("开局只有 3 个特殊增益可抽", () => {
    assert.deepEqual(getAllowedBoonIds(createDefaultProgress().world), [...STARTER_BOON_IDS]);
  });
});

describe("难度星", () => {
  test("每档难度首通得 1 颗星并发放一次性能量，重复通关不再给", () => {
    let progress = createDefaultProgress();
    progress = awardRegionStar(progress, "trunk-2", "hard");
    assert.equal(getRegionStarCount(progress.world, "trunk-2"), 1);
    assert.equal(progress.meta.totalCoins, getStarEnergyReward("trunk-2", "hard"));

    progress = awardRegionStar(progress, "trunk-2", "hard");
    assert.equal(getRegionStarCount(progress.world, "trunk-2"), 1);
    assert.equal(progress.meta.totalCoins, getStarEnergyReward("trunk-2", "hard"));

    progress = awardRegionStar(progress, "trunk-2", "easy");
    progress = awardRegionStar(progress, "trunk-5", "inferno");
    assert.equal(getTotalStarCount(progress.world), 3);
  });

  test("未知节点或难度不给星", () => {
    let progress = awardRegionStar(createDefaultProgress(), "region-3", "hard");
    progress = awardRegionStar(progress, "trunk-2", "nightmare");
    assert.equal(getTotalStarCount(progress.world), 0);
    assert.equal(progress.meta.totalCoins, 0);
  });

  test("更高难度、更靠后的节点星奖励更高", () => {
    assert.ok(getStarEnergyReward("trunk-2", "inferno") > getStarEnergyReward("trunk-2", "easy"));
    assert.ok(getStarEnergyReward("trunk-30", "easy") > getStarEnergyReward("trunk-2", "easy"));
  });
});
