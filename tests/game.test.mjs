import { describe, test } from "node:test";
import assert from "node:assert/strict";

import { GENERAL_UPGRADES, getSkillDefinition } from "../src/data.js";
import { GameRuntime } from "../src/game.js";

// GameRuntime 的构造函数需要画布与渲染层；这里只测不依赖渲染的方法，直接借用原型。
function createRuntime(state = {}) {
  return Object.assign(Object.create(GameRuntime.prototype), {
    metaUnlocks: { skills: {}, exclusives: {}, disabledExclusives: {} },
    session: { allowedSkillIds: [], mode: "regionWar" },
    generalLevels: Object.fromEntries(GENERAL_UPGRADES.map((general) => [general.id, 0])),
    skillStates: {},
    specialBoonLevels: {},
    ...state,
  });
}

const OPENER = new Set(["cull", "gather", "altar"]);
const FINALE = new Set(["surge", "split", "raid"]);
const ALL_TYPES = new Set(["cull", "hunt", "purge", "gather", "hold", "raid", "altar", "sweep", "split", "surge"]);

describe("波次编排 rollWaveOrder", () => {
  const runtime = createRuntime();

  test("完整局：猎杀固定在第 2、6 波，开局与收尾各自取自限定池", () => {
    for (let round = 0; round < 2000; round += 1) {
      const order = runtime.rollWaveOrder(8, [2, 6]);
      assert.equal(order.length, 8);
      assert.equal(order[1], "hunt");
      assert.equal(order[5], "hunt");
      assert.ok(OPENER.has(order[0]), order.join(","));
      assert.ok(FINALE.has(order[7]), order.join(","));
      assert.ok(order.every((typeId) => ALL_TYPES.has(typeId)), order.join(","));
      assert.equal(order.filter((typeId) => typeId === "hunt").length, 2, order.join(","));
    }
  });

  test("中间槽位无放回抽取，彼此不重复", () => {
    for (let round = 0; round < 2000; round += 1) {
      const order = runtime.rollWaveOrder(8, [2, 6]);
      const body = [order[2], order[3], order[4], order[6]];
      assert.equal(new Set(body).size, body.length, order.join(","));
    }
  });

  test("短局：3 波，猎杀固定在第 2 波", () => {
    for (let round = 0; round < 500; round += 1) {
      const order = runtime.rollWaveOrder(3, [2]);
      assert.equal(order.length, 3);
      assert.equal(order[1], "hunt");
      assert.ok(OPENER.has(order[0]));
      assert.ok(FINALE.has(order[2]));
    }
  });
});

describe("升级池 buildAllUpgradeChoices", () => {
  const elfArrow = getSkillDefinition("elfArrow");
  const solarPulse = getSkillDefinition("solarPulse");
  const [firstSolar, secondSolar, thirdSolar] = solarPulse.exclusiveUpgrades;

  function loadoutRuntime(overrides = {}) {
    return createRuntime({
      metaUnlocks: {
        skills: { elfArrow: true, solarPulse: true, bubbleBurst: true },
        exclusives: { [firstSolar.id]: true, [secondSolar.id]: true, [thirdSolar.id]: false },
        disabledExclusives: { [secondSolar.id]: true },
      },
      session: { allowedSkillIds: ["elfArrow", "solarPulse"], mode: "regionWar" },
      skillStates: {
        elfArrow: { level: 1, exclusives: {} },
        solarPulse: { level: 1, exclusives: {} },
      },
      ...overrides,
    });
  }

  test("只有装配进本局的技能会出现", () => {
    const keys = loadoutRuntime().buildAllUpgradeChoices().map((choice) => choice.key);
    assert.ok(keys.includes("skill-level:elfArrow"));
    assert.ok(keys.includes("skill-level:solarPulse"));
    assert.equal(keys.some((key) => key.includes("bubbleBurst")), false);
  });

  test("未获得的已装配技能以「新技能」出现", () => {
    const runtime = loadoutRuntime({ skillStates: { elfArrow: { level: 1, exclusives: {} } } });
    const keys = runtime.buildAllUpgradeChoices().map((choice) => choice.key);
    assert.ok(keys.includes("skill-unlock:solarPulse"));
    assert.equal(keys.some((key) => key.startsWith("exclusive:solarPulse:")), false);
  });

  test("专属只出现已解锁且未禁用的", () => {
    const keys = loadoutRuntime().buildAllUpgradeChoices().map((choice) => choice.key);
    assert.ok(keys.includes(`exclusive:solarPulse:${firstSolar.id}`));
    assert.equal(keys.includes(`exclusive:solarPulse:${secondSolar.id}`), false);
    assert.equal(keys.includes(`exclusive:solarPulse:${thirdSolar.id}`), false);
  });

  test("满级技能不再出现升级项", () => {
    const runtime = loadoutRuntime();
    runtime.skillStates.elfArrow.level = elfArrow.maxLevel;
    const keys = runtime.buildAllUpgradeChoices().map((choice) => choice.key);
    assert.equal(keys.includes("skill-level:elfArrow"), false);
  });

  test("一次给 3 个不重复的选项；教程局保底精灵箭术升级", () => {
    const normal = loadoutRuntime().buildUpgradeChoices();
    assert.equal(normal.length, 3);
    assert.equal(new Set(normal.map((choice) => choice.key)).size, 3);

    for (let round = 0; round < 50; round += 1) {
      const tutorial = loadoutRuntime({ session: { allowedSkillIds: ["elfArrow", "solarPulse"], mode: "tutorial" } });
      assert.equal(tutorial.buildUpgradeChoices()[0].key, "skill-level:elfArrow");
    }
  });
});

describe("波次计划 buildWavePlan", () => {
  const planFor = (session) => createRuntime({ session: { mode: "regionWar", ...session } }).buildWavePlan();

  test("20 分钟 8 波；8–10 分钟 5 波（猎杀在第 2、4 波）；3 分钟 3 波", () => {
    assert.equal(planFor({ roundDurationSeconds: 1200 }).length, 8);
    for (const seconds of [480, 600]) {
      const plan = planFor({ roundDurationSeconds: seconds });
      assert.equal(plan.length, 5, String(seconds));
      assert.equal(plan[1].typeId, "hunt");
      assert.equal(plan[3].typeId, "hunt");
      assert.ok(plan.every((entry) => entry.intermissionSeconds === 12));
    }
    assert.equal(planFor({ roundDurationSeconds: 180 }).length, 3);
  });

  test("普通局第 1 波平静、每波一个词条；挑战战每波两个不同的非平静词条", () => {
    for (let round = 0; round < 200; round += 1) {
      const normal = planFor({ roundDurationSeconds: 480 });
      assert.deepEqual(normal[0].modifierIds, ["calm"]);
      assert.ok(normal.every((entry) => entry.modifierIds.length === 1));

      const challenge = planFor({ roundDurationSeconds: 480, challenge: true });
      for (const entry of challenge) {
        assert.equal(entry.modifierIds.length, 2);
        assert.equal(new Set(entry.modifierIds).size, 2);
        assert.equal(entry.modifierIds.includes("calm"), false);
      }
    }
  });
});

describe("波次词条叠加", () => {
  test("多个词条的倍率相乘，名称拼接", () => {
    const runtime = createRuntime({ session: { waveModifierIds: ["tough", "swarm"] } });
    const modifier = runtime.getCurrentWaveModifier();
    assert.equal(modifier.name, "厚甲·虫群");
    assert.ok(Math.abs(modifier.healthScale - 1.5 * 0.68) < 1e-9);
    assert.equal(modifier.densityScale, 1.6);
    assert.equal(modifier.speedScale, 1);
  });

  test("只有平静或为空时返回平静", () => {
    assert.equal(createRuntime({ session: { waveModifierIds: ["calm"] } }).getCurrentWaveModifier().id, "calm");
    assert.equal(createRuntime({ session: { waveModifierIds: [] } }).getCurrentWaveModifier().id, "calm");
  });
});

describe("特殊增益池", () => {
  test("只从本局允许的增益里抽", () => {
    const runtime = createRuntime({
      session: { allowedBoonIds: new Set(["multicast", "phaseFade", "chargedStrike"]) },
      skillStates: { elfArrow: { level: 1, exclusives: {} } },
    });
    for (let round = 0; round < 50; round += 1) {
      const ids = runtime.buildSpecialBoonChoices().map((choice) => choice.id);
      assert.ok(ids.length > 0);
      assert.ok(ids.every((id) => ["multicast", "phaseFade", "chargedStrike"].includes(id)), ids.join(","));
    }
  });

  test("已拿到的增益不再出现", () => {
    const runtime = createRuntime({
      session: { allowedBoonIds: new Set(["multicast", "phaseFade"]) },
      specialBoonLevels: { multicast: 1 },
    });
    assert.deepEqual(runtime.buildSpecialBoonChoices().map((choice) => choice.id), ["phaseFade"]);
  });
});

describe("收尾", () => {
  test("精英首领数量随难度档位增加，教学关只有 1 只", () => {
    assert.equal(createRuntime({ session: { difficultyLevel: 1, mode: "regionWar" } }).getFinaleLeaderCount(), 2);
    assert.equal(createRuntime({ session: { difficultyLevel: 8, mode: "regionWar" } }).getFinaleLeaderCount(), 4);
    assert.equal(createRuntime({ session: { difficultyLevel: 10, mode: "tutorial" } }).getFinaleLeaderCount(), 1);
  });

  test("收尾文案区分 Boss 与首领", () => {
    assert.equal(createRuntime({ session: { finale: "boss" } }).getFinaleLabel(), "Boss 战");
    assert.equal(createRuntime({ session: { finale: "leader", finaleLeadersRemaining: 3 } }).getFinaleLabel(), "首领战 剩余 3");
  });
});

describe("日晷花坛光环", () => {
  test("没有光环时冷却正常流逝", () => {
    assert.equal(createRuntime({ session: { landscapeAuras: {}, noonActiveTimer: 0 } }).getCooldownTickScale(), 1);
  });

  test("正午期间按光环强度加快冷却，最高 +50%", () => {
    assert.equal(createRuntime({ session: { landscapeAuras: { sunDial: 1 }, noonActiveTimer: 3 } }).getCooldownTickScale(), 1.5);
    assert.equal(createRuntime({ session: { landscapeAuras: { sunDial: 0.3 }, noonActiveTimer: 3 } }).getCooldownTickScale(), 1.15);
    assert.equal(createRuntime({ session: { landscapeAuras: { sunDial: 1 }, noonActiveTimer: 0 } }).getCooldownTickScale(), 1);
  });

  test("每 60 秒触发一次正午并吸取全图经验", () => {
    let pulls = 0;
    const runtime = createRuntime({
      session: { landscapeAuras: { sunDial: 0.6 }, noonTimer: 60, noonActiveTimer: 0 },
      skillEffects: [],
      callbacks: {},
    });
    runtime.pullAllExpPickups = () => {
      pulls += 1;
    };
    for (let second = 0; second < 125; second += 1) {
      runtime.updateLandscapeAuras(1);
    }
    assert.equal(pulls, 2);
  });
});

describe("其余景观光环", () => {
  // 带光环与玩家状态的最小运行时；toast / 震屏 / 特效只做记录。
  function auraRuntime(auras, overrides = {}) {
    const runtime = createRuntime({
      session: { landscapeAuras: auras, aura: undefined, level: 5, difficultyLevel: 4, noonTimer: 60, noonActiveTimer: 0 },
      player: { x: 1000, y: 1000, radius: 16, health: 100, maxHealth: 100, invulnerableFor: 0, critChance: 0.05 },
      enemies: [],
      enemyProjectiles: [],
      skillEffects: [],
      callbacks: {},
      ...overrides,
    });
    runtime.addScreenShake = () => {};
    runtime.damaged = [];
    runtime.damageEnemy = (enemy, damage) => runtime.damaged.push({ id: enemy.id, damage });
    runtime.updateLandscapeAuras(0);
    return runtime;
  }
  const enemyAt = (id, x, y, extra = {}) => ({ id, x, y, radius: 12, health: 50, slowTimer: 0, ...extra });
  const tick = (runtime, seconds) => {
    for (let elapsed = 0; elapsed < seconds; elapsed += 1) {
      runtime.updateLandscapeAuras(1);
    }
  };

  test("镜露池：闪现起点留下倒影，范围内的非 Boss 害虫改追倒影，4 秒后消失", () => {
    const runtime = auraRuntime({ glassPond: 1 });
    runtime.spawnMirrorDecoy(500, 500);
    const near = enemyAt("near", 560, 500);
    const boss = enemyAt("boss", 560, 500, { boss: true });
    const far = enemyAt("far", 1500, 500);
    assert.equal(runtime.getEnemyChaseTarget(near), runtime.session.aura.decoy);
    assert.equal(runtime.getEnemyChaseTarget(boss), runtime.player);
    assert.equal(runtime.getEnemyChaseTarget(far), runtime.player);
    tick(runtime, 5);
    assert.equal(runtime.getEnemyChaseTarget(near), runtime.player);
  });

  test("镜露池：没有光环时闪现不留倒影", () => {
    const runtime = auraRuntime({});
    runtime.spawnMirrorDecoy(500, 500);
    assert.equal(runtime.session.aura.decoy, null);
  });

  test("风拱廊：每 20 秒推开非 Boss 害虫并减速", () => {
    const runtime = auraRuntime({ windArch: 1 });
    runtime.enemies = [enemyAt("a", 1000, 1000), enemyAt("boss", 1000, 1000, { boss: true })];
    tick(runtime, 20);
    const [pushed, boss] = runtime.enemies;
    assert.ok(Math.hypot(pushed.x - 1000, pushed.y - 1000) > 100);
    assert.ok(pushed.slowTimer > 0);
    assert.equal(boss.x, 1000);
  });

  test("月桥石径：入夜期间害虫变慢、暴击率提高，结束后恢复", () => {
    const runtime = auraRuntime({ moonBridge: 1 });
    assert.equal(runtime.getEnemyAuraSpeedScale(), 1);
    tick(runtime, 90);
    assert.ok(Math.abs(runtime.getEnemyAuraSpeedScale() - 0.7) < 1e-9);
    assert.ok(Math.abs(runtime.getAuraCritBonus() - 0.15) < 1e-9);
    tick(runtime, 13);
    assert.equal(runtime.getEnemyAuraSpeedScale(), 1);
    assert.equal(runtime.getAuraCritBonus(), 0);
  });

  test("蕨影迷宫：只让身边的非 Boss 害虫打转", () => {
    const runtime = auraRuntime({ fernMaze: 1 });
    const originalRandom = Math.random;
    Math.random = () => 0;
    try {
      runtime.enemies = [enemyAt("near", 1050, 1000), enemyAt("far", 2000, 1000), enemyAt("boss", 1050, 1000, { boss: true })];
      tick(runtime, 3);
    } finally {
      Math.random = originalRandom;
    }
    const [near, far, boss] = runtime.enemies;
    assert.ok(near.confuseTimer > 0);
    assert.equal(far.confuseTimer, undefined);
    assert.equal(boss.confuseTimer, undefined);
  });

  test("琥珀凉亭：每 40 秒清掉身边的敌方弹幕，远处的保留", () => {
    const runtime = auraRuntime({ amberGazebo: 1 });
    runtime.enemyProjectiles = [{ x: 1100, y: 1000 }, { x: 2000, y: 1000 }];
    tick(runtime, 40);
    assert.deepEqual(runtime.enemyProjectiles, [{ x: 2000, y: 1000 }]);
  });

  test("孢风塔：孢雨期间每秒给全场害虫叠孢毒，雨停后不再叠", () => {
    const runtime = auraRuntime({ sporeTower: 0.5 });
    const enemy = enemyAt("a", 3000, 3000);
    runtime.enemies = [enemy];
    tick(runtime, 29);
    assert.equal(enemy.sporeStacks, undefined);
    tick(runtime, 9);
    const stacksDuringRain = enemy.sporeStacks;
    assert.ok(stacksDuringRain >= 7, String(stacksDuringRain));
    assert.ok(enemy.sporeTickDamage > 0);
    tick(runtime, 10);
    assert.equal(enemy.sporeStacks, stacksDuringRain);
  });

  test("常春门：低血时立起藤墙，一局最多 2 次，墙内的害虫被推开", () => {
    const runtime = auraRuntime({ ivyGate: 1 });
    runtime.player.health = 20;
    runtime.tryRaiseIvyWall();
    assert.equal(runtime.isIvyWallUp(), true);
    const enemy = enemyAt("a", 1010, 1000);
    runtime.pushEnemyOutOfIvyWall(enemy);
    assert.ok(Math.hypot(enemy.x - 1000, enemy.y - 1000) >= 96);

    tick(runtime, 6);
    runtime.tryRaiseIvyWall();
    tick(runtime, 6);
    runtime.tryRaiseIvyWall();
    assert.equal(runtime.session.aura.ivyCharges, 0);
    assert.equal(runtime.isIvyWallUp(), false);
  });

  test("常春门：生命高于 30% 时不触发", () => {
    const runtime = auraRuntime({ ivyGate: 1 });
    runtime.player.health = 80;
    runtime.tryRaiseIvyWall();
    assert.equal(runtime.isIvyWallUp(), false);
  });

  test("星泉井：每 25 秒砸向害虫最密集处", () => {
    const runtime = auraRuntime({ starWell: 1 });
    runtime.enemies = [enemyAt("lone", 100, 100), enemyAt("p1", 3000, 3000), enemyAt("p2", 3020, 3000), enemyAt("p3", 3000, 3030)];
    tick(runtime, 25);
    const hit = runtime.damaged.map((entry) => entry.id).sort();
    assert.deepEqual(hit, ["p1", "p2", "p3"]);
    assert.equal(runtime.damaged[0].damage, 60 + 14 * 5);
  });

  test("苔光实验台：按光环强度给商店加货、降刷新价、首刷免费", () => {
    assert.equal(auraRuntime({}).getShopOfferCount(), 3);
    assert.equal(auraRuntime({}).getShopRefreshCost(), 5);
    assert.equal(auraRuntime({ mossLab: 0.15 }).getShopRefreshCost(), 4);
    assert.equal(auraRuntime({ mossLab: 0.15 }).getShopOfferCount(), 3);
    assert.equal(auraRuntime({ mossLab: 0.3 }).getShopOfferCount(), 4);
    const home = auraRuntime({ mossLab: 1 });
    assert.equal(home.getShopRefreshCost(), 0);
    home.session.aura.shopFreeRefreshUsed = true;
    assert.equal(home.getShopRefreshCost(), 4);
  });

  test("授粉回廊：拾取经验按几率开花，2 秒后炸开", () => {
    const runtime = auraRuntime({ pollinatorGate: 1 });
    const originalRandom = Math.random;
    Math.random = () => 0;
    try {
      runtime.tryPollinate(1200, 1200);
    } finally {
      Math.random = originalRandom;
    }
    runtime.enemies = [enemyAt("a", 1230, 1200)];
    tick(runtime, 1);
    assert.equal(runtime.damaged.length, 0);
    tick(runtime, 1);
    assert.deepEqual(runtime.damaged.map((entry) => entry.id), ["a"]);
  });

  test("晶露露台：每 120 杀结出晶露，捡到后回血并短暂无敌", () => {
    const runtime = auraRuntime({ crystalTerrace: 1 });
    runtime.player.health = 50;
    for (let kill = 0; kill < 120; kill += 1) {
      runtime.countCrystalKill(enemyAt(`k${kill}`, 1005, 1000));
    }
    assert.equal(runtime.session.aura.crystals.length, 1);
    tick(runtime, 1);
    assert.equal(runtime.session.aura.crystals.length, 0);
    assert.equal(runtime.player.health, 65);
    assert.equal(runtime.player.invulnerableFor, 3);
  });

  test("跟随角色的光罩每帧对齐到角色位置", () => {
    const runtime = auraRuntime({ moonBridge: 1 });
    tick(runtime, 90);
    runtime.player.x = 1500;
    runtime.updateLandscapeAuras(0);
    const zone = runtime.skillEffects.find((effect) => effect.followPlayer);
    assert.equal(zone.x, 1500);
  });
});
