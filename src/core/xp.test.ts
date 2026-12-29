import { describe, expect, it } from "vitest";
import {
  MAX_LEVEL,
  MIN_LEVEL,
  XP_GROWTH,
  XP_TABLE,
  levelForXp,
  progressToNextLevel,
  xpForLevel,
  xpRemainingToNext,
  xpToAdvance,
} from "./xp.ts";

describe("XP curve", () => {
  it("covers levels 1 through 90 with a cumulative table", () => {
    expect(MIN_LEVEL).toBe(1);
    expect(MAX_LEVEL).toBe(90);
    expect(XP_TABLE).toHaveLength(91);
    expect(xpForLevel(1)).toBe(0);
    expect(XP_TABLE[90]).toBe(xpForLevel(90));
  });

  it("grows by 2^(1/6) and doubles every 6 levels", () => {
    expect(XP_GROWTH).toBeCloseTo(2 ** (1 / 6), 10);
    expect(xpToAdvance(1)).toBe(100);
    expect(xpToAdvance(7)).toBe(200);
    expect(xpToAdvance(13)).toBe(400);
    expect(xpToAdvance(7) / xpToAdvance(1)).toBe(2);
    expect(xpToAdvance(19) / xpToAdvance(13)).toBe(2);
  });

  it("maps cumulative XP back to levels and remaining progress", () => {
    const level10Xp = xpForLevel(10);
    expect(levelForXp(0)).toBe(1);
    expect(levelForXp(level10Xp)).toBe(10);
    expect(levelForXp(level10Xp - 1)).toBe(9);
    expect(levelForXp(xpForLevel(90) + 50_000)).toBe(90);
    expect(xpRemainingToNext(0)).toBe(xpToAdvance(1));
    expect(xpRemainingToNext(xpForLevel(90))).toBe(0);
    expect(progressToNextLevel(xpForLevel(90))).toBe(1);
  });
});
