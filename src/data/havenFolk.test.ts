import { describe, expect, it } from "vitest";
import { havenRoadTiles } from "./havenLayout.ts";
import { HAVEN_FOLK } from "./havenFolk.ts";
import { havenBlockedTileKeys } from "../render/havenScenery.ts";

describe("Haven Gate folk", () => {
  it("keeps named NPCs stationed without patrol routes", () => {
    expect(HAVEN_FOLK.map((folk) => folk.role)).toEqual(
      expect.arrayContaining([
        "guard",
        "merchant",
        "mechanic",
        "stallhand",
        "resident",
      ]),
    );
    expect(HAVEN_FOLK.map((folk) => folk.name)).toEqual(
      expect.arrayContaining([
        "Rook Hale",
        "Pell Dun",
        "Nia Calder",
        "Gate Watch",
        "Yard Runner",
        "Stall Hand",
        "Sera Voss",
        "Joss Pike",
        "Hana Reed",
        "Oren Dusk",
        "Lila Moss",
        "Tov Brin",
        "Kesh Var",
        "Ryn Sol",
        "Dace Ivo",
        "Miri Chen",
        "Pavo Lin",
        "Edda Rusk",
      ]),
    );
    expect(HAVEN_FOLK.length).toBeGreaterThanOrEqual(14);
    expect(HAVEN_FOLK.length).toBeLessThanOrEqual(18);
    expect(HAVEN_FOLK.every((folk) => Number.isInteger(folk.tile.x))).toBe(true);
  });

  it("stations folk off walls, roads, and blocked tiles", () => {
    const blocked = havenBlockedTileKeys();
    const roads = new Set(havenRoadTiles().map((tile) => `${tile.x},${tile.z}`));
    const occupied = new Set<string>();
    for (const folk of HAVEN_FOLK) {
      const key = `${folk.tile.x},${folk.tile.z}`;
      expect(folk.tile.x).toBeGreaterThanOrEqual(2);
      expect(folk.tile.z).toBeGreaterThanOrEqual(2);
      expect(folk.tile.x).toBeLessThanOrEqual(29);
      expect(folk.tile.z).toBeLessThanOrEqual(29);
      expect(blocked.has(key)).toBe(false);
      expect(roads.has(key)).toBe(false);
      expect(occupied.has(key)).toBe(false);
      occupied.add(key);
    }
  });
});
