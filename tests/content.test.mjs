import { describe, test } from "node:test";
import assert from "node:assert/strict";

import { SKILL_LIBRARY, SPECIAL_BOON_LIBRARY, getExclusiveDefinition, getMonsterDefinition, getSkillDefinition } from "../src/data.js";
import {
  BLESSING_LIBRARY,
  BRANCH_BOON_IDS,
  CHARACTER_LIBRARY,
  GARDEN_REGIONS,
  INNATE_SKILL_IDS,
  LANDSCAPE_AURA_STRENGTH,
  LANDSCAPE_LIBRARY,
  PROTAGONIST_BLESSING_ID,
  STARTER_BOON_IDS,
  TRUNK_LENGTH,
  getBlessingDefinition,
  getBlessingSkillIds,
  getChildRegionIds,
  getLandscapeAuras,
  getLandscapeDefinition,
  getLandscapeHomeRegion,
  getNextResonanceThreshold,
  getRegionDefinition,
  getResonanceTier,
  getResonanceTiers,
  isRegionReachable,
} from "../src/garden-data.js";

const activeSkills = SKILL_LIBRARY.filter((skill) => !skill.retired);

describe("技能数据", () => {
  test("技能 id 唯一，专属 id 全局唯一", () => {
    assert.equal(new Set(SKILL_LIBRARY.map((skill) => skill.id)).size, SKILL_LIBRARY.length);
    const exclusiveIds = SKILL_LIBRARY.flatMap((skill) => (skill.exclusiveUpgrades || []).map((exclusive) => exclusive.id));
    assert.equal(new Set(exclusiveIds).size, exclusiveIds.length);
  });

  test("每个技能 5 级数值，至少 3 项专属，前置专属都存在于同一技能", () => {
    for (const skill of SKILL_LIBRARY) {
      assert.equal(skill.maxLevel, 5, skill.id);
      assert.equal(skill.statsByLevel.length, skill.maxLevel, skill.id);
      assert.ok(skill.exclusiveUpgrades.length >= 3, skill.id);
      const ownIds = new Set(skill.exclusiveUpgrades.map((exclusive) => exclusive.id));
      for (const exclusive of skill.exclusiveUpgrades) {
        if (exclusive.metaPrerequisite) {
          assert.ok(ownIds.has(exclusive.metaPrerequisite), `${skill.id}:${exclusive.id}`);
          assert.ok(getExclusiveDefinition(exclusive.metaPrerequisite));
        }
      }
    }
  });

  test("飞剑术已停用：不属于任何赐福，也不会初始解锁", () => {
    const flyingSword = getSkillDefinition("flyingSword");
    assert.equal(flyingSword.retired, true);
    assert.equal(flyingSword.startsUnlocked, false);
    assert.equal(BLESSING_LIBRARY.some((blessing) => getBlessingSkillIds(blessing.id).includes("flyingSword")), false);
  });
});

describe("赐福定义", () => {
  test("36 份赐福与角色一一对应，主角是唯一的固有赐福", () => {
    assert.equal(BLESSING_LIBRARY.length, CHARACTER_LIBRARY.length);
    assert.deepEqual(BLESSING_LIBRARY.filter((blessing) => blessing.innate).map((blessing) => blessing.id), [PROTAGONIST_BLESSING_ID]);
    assert.deepEqual(INNATE_SKILL_IDS, ["elfArrow"]);
  });

  test("每个未停用的技能恰好属于一份赐福", () => {
    for (const skill of activeSkills) {
      const owners = BLESSING_LIBRARY.filter((blessing) => getBlessingSkillIds(blessing.id).includes(skill.id));
      assert.equal(owners.length, 1, skill.id);
    }
  });

  test("每份非主角赐福恰好由一个节点授予，sourceRegionId 指向它", () => {
    for (const blessing of BLESSING_LIBRARY.filter((item) => !item.innate)) {
      const sources = GARDEN_REGIONS.filter((region) =>
        region.rewards.some((reward) => reward.type === "blessing" && reward.targetId === blessing.id),
      );
      assert.equal(sources.length, 1, blessing.id);
      assert.equal(blessing.sourceRegionId, sources[0].id, blessing.id);
    }
    assert.equal(getBlessingDefinition(PROTAGONIST_BLESSING_ID).sourceRegionId, null);
  });
  test("兑换价沿用签名技能的 unlockCost，主角为 0", () => {
    for (const blessing of BLESSING_LIBRARY) {
      const expected = blessing.innate ? 0 : getSkillDefinition(blessing.skillId).unlockCost;
      assert.equal(blessing.unlockCost, expected, blessing.id);
      if (!blessing.innate) {
        assert.ok(blessing.unlockCost > 0, blessing.id);
      }
    }
  });
});

describe("共鸣档位", () => {
  test("普通赐福 3 档，主角 4 档", () => {
    assert.deepEqual(getResonanceTiers("sunblossom"), [600, 1800, 3600]);
    assert.deepEqual(getResonanceTiers(PROTAGONIST_BLESSING_ID), [600, 1800, 3600, 5400]);
  });

  test("档位换算与下一档阈值", () => {
    assert.equal(getResonanceTier("sunblossom", 599), 0);
    assert.equal(getResonanceTier("sunblossom", 600), 1);
    assert.equal(getResonanceTier("sunblossom", 9999), 3);
    assert.equal(getNextResonanceThreshold("sunblossom", 700), 1800);
    assert.equal(getNextResonanceThreshold("sunblossom", 3600), null);
    assert.equal(getResonanceTier(PROTAGONIST_BLESSING_ID, 5400), 4);
  });

  test("主角档数等于精灵箭术的非初始专属数", () => {
    const locked = getSkillDefinition("elfArrow").exclusiveUpgrades.filter((exclusive) => !exclusive.startsUnlocked);
    assert.equal(getResonanceTiers(PROTAGONIST_BLESSING_ID).length, locked.length);
  });
});

describe("战役地图", () => {
  const trunk = GARDEN_REGIONS.filter((region) => region.kind !== "branch");
  const branches = GARDEN_REGIONS.filter((region) => region.kind === "branch");
  const rewardsOf = (type) => GARDEN_REGIONS.flatMap((region) => region.rewards.filter((reward) => reward.type === type));

  test("主干 34 关 + 33 条分支 × 2 节 = 100 个节点，id 唯一", () => {
    assert.equal(TRUNK_LENGTH, 34);
    assert.equal(trunk.length, 34);
    assert.equal(branches.length, 66);
    assert.equal(new Set(GARDEN_REGIONS.map((region) => region.id)).size, 100);
    assert.equal(GARDEN_REGIONS[0].id, "trunk-1");
    assert.equal(GARDEN_REGIONS[0].tutorialRegion, true);
  });

  test("主干 Boss 关在第 3、6 … 33 关并各给 1 份赐福，第 34 关是虫王且没有赐福", () => {
    const bossStages = trunk.filter((region) => region.kind === "trunkBoss").map((region) => region.trunkIndex);
    assert.deepEqual(bossStages, [3, 6, 9, 12, 15, 18, 21, 24, 27, 30, 33, 34]);
    for (const region of trunk) {
      const blessings = region.rewards.filter((reward) => reward.type === "blessing").length;
      assert.equal(blessings, region.kind === "trunkBoss" && !region.final ? 1 : 0, region.id);
    }
    const final = getRegionDefinition("trunk-34");
    assert.equal(final.final, true);
    assert.equal(final.bossId, "heartcoreDevourer");
  });

  test("分支类型数量：技能 12、景观 12、增益 9", () => {
    const count = (type) => branches.filter((region) => region.step === 1 && region.branchType === type).length;
    assert.equal(count("skill"), 12);
    assert.equal(count("landscape"), 12);
    assert.equal(count("boon"), 9);
  });

  test("奖励刚好分完：35 份赐福、12 个景观、9 个增益，互不重复", () => {
    const check = (type, expected) => {
      const ids = rewardsOf(type).map((reward) => reward.targetId);
      assert.equal(ids.length, expected, type);
      assert.equal(new Set(ids).size, expected, type);
      assert.ok(ids.every(Boolean), type);
    };
    check("blessing", 35);
    check("landscape", LANDSCAPE_LIBRARY.length);
    check("boon", BRANCH_BOON_IDS.length);
  });

  test("特殊增益：开局 3 个 + 分支 9 个，正好覆盖全部 12 个且不重叠", () => {
    const all = SPECIAL_BOON_LIBRARY.map((boon) => boon.id).sort();
    assert.deepEqual([...STARTER_BOON_IDS, ...BRANCH_BOON_IDS].sort(), all);
  });

  test("36 名 Boss 各出现一次：主干 12 + 技能 / 景观分支末端 24，增益分支末端是挑战战", () => {
    const bossNodes = GARDEN_REGIONS.filter((region) => region.finale === "boss");
    assert.equal(bossNodes.length, 36);
    assert.equal(new Set(bossNodes.map((region) => region.bossId)).size, 36);
    assert.ok(bossNodes.every((region) => getMonsterDefinition(region.bossId)));
    for (const region of branches.filter((item) => item.step === 2)) {
      assert.equal(region.finale, region.branchType === "boon" ? "leader" : "boss", region.id);
      assert.equal(region.challenge, region.branchType === "boon", region.id);
    }
    assert.ok(branches.filter((region) => region.step === 1).every((region) => region.finale === "leader"));
  });

  test("节点时长：教学 3 分钟、主干 10 分钟、主干 Boss 关 20 分钟、分支 8 分钟", () => {
    for (const region of GARDEN_REGIONS) {
      const expected = region.tutorialRegion
        ? 180
        : region.kind === "trunkBoss"
          ? 1200
          : region.kind === "trunk"
            ? 600
            : 480;
      assert.equal(region.durationSeconds, expected, region.id);
    }
  });

  test("父节点关系：主干串成一条线，分支第 1 节挂在主干上，第 2 节挂在第 1 节上", () => {
    for (const region of GARDEN_REGIONS) {
      if (region.id === "trunk-1") {
        assert.equal(region.parentId, null);
        continue;
      }
      const parent = getRegionDefinition(region.parentId);
      assert.ok(parent, region.id);
      if (region.kind !== "branch") {
        assert.equal(parent.trunkIndex, region.trunkIndex - 1, region.id);
      } else if (region.step === 1) {
        assert.equal(parent.id, `trunk-${region.trunkIndex}`, region.id);
      } else {
        assert.equal(parent.branchId, region.branchId, region.id);
      }
    }
    assert.deepEqual(getChildRegionIds("trunk-33").includes("trunk-34"), true);
  });

  test("只有父节点已解放的节点可推进；第 1 关恒可进入", () => {
    assert.equal(isRegionReachable("trunk-1", []), true);
    assert.equal(isRegionReachable("trunk-2", ["trunk-1"]), true);
    assert.equal(isRegionReachable("trunk-3", ["trunk-1"]), false);
    assert.equal(isRegionReachable("branch-1-1", ["trunk-1", "trunk-2"]), true);
    assert.equal(isRegionReachable("branch-1-2", ["trunk-1", "trunk-2"]), false);
    assert.equal(isRegionReachable("nope", ["trunk-1"]), false);
  });

  test("难度档位沿主干从 1 升到 10，分支沿用挂载点", () => {
    assert.equal(getRegionDefinition("trunk-1").difficultyLevel, 1);
    assert.equal(getRegionDefinition("trunk-34").difficultyLevel, 10);
    for (let index = 2; index <= TRUNK_LENGTH; index += 1) {
      assert.ok(getRegionDefinition(`trunk-${index}`).difficultyLevel >= getRegionDefinition(`trunk-${index - 1}`).difficultyLevel);
    }
    for (const region of branches) {
      assert.equal(region.difficultyLevel, getRegionDefinition(`trunk-${region.trunkIndex}`).difficultyLevel, region.id);
    }
  });

  test("每个节点都有存在的亲族怪", () => {
    for (const region of GARDEN_REGIONS) {
      assert.ok(getMonsterDefinition(region.specialMonsterId), region.id);
    }
  });
});

describe("景观光环", () => {
  const home = getLandscapeHomeRegion("sunDial");
  const branchEntry = getRegionDefinition(home.parentId);
  const trunkAnchor = getRegionDefinition(branchEntry.parentId);

  test("景观节点 100%，同分支前一节 60%，挂载主干关 30%，其他地方 15%", () => {
    const strength = (regionId) => getLandscapeAuras(regionId, ["sunDial"])[0].strength;
    assert.equal(strength(home.id), LANDSCAPE_AURA_STRENGTH.home);
    assert.equal(strength(branchEntry.id), LANDSCAPE_AURA_STRENGTH.branch);
    assert.equal(strength(trunkAnchor.id), LANDSCAPE_AURA_STRENGTH.trunk);
    assert.equal(strength("trunk-30"), LANDSCAPE_AURA_STRENGTH.carried);
  });

  test("未解锁的景观没有光环", () => {
    assert.deepEqual(getLandscapeAuras(home.id, []), []);
  });

  test("每个景观都有唯一的所在节点，且都定义了光环", () => {
    for (const landscape of LANDSCAPE_LIBRARY) {
      assert.ok(getLandscapeHomeRegion(landscape.id), landscape.id);
      assert.ok(landscape.aura?.name && landscape.aura?.text, landscape.id);
    }
  });
});