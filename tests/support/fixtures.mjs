import { BLESSING_LIBRARY, PROTAGONIST_BLESSING_ID } from "../../src/garden-data.js";

export { PROTAGONIST_BLESSING_ID };

// 一份普通（非主角）赐福，测试里反复用到。
export const providerBlessing = BLESSING_LIBRARY.find((blessing) => !blessing.innate);
export const otherProviderBlessing = BLESSING_LIBRARY.filter((blessing) => !blessing.innate)[1];

export function runResult(allowedSkillIds = [], survivalTime = 0, overrides = {}) {
  return {
    victory: false,
    abandoned: false,
    mode: "regionWar",
    coinsEarned: 0,
    level: 1,
    kills: 0,
    survivalTime,
    allowedSkillIds,
    discoveries: { monsters: [], skills: [] },
    ...overrides,
  };
}
