import { describe, expect, it } from "vitest";
import { HAVEN_GATE_MARKERS, HAVEN_GATE_RESPAWN_TILE } from "../data/havenGate.ts";
import { HAVEN_GATE_DISTRICTS } from "../data/havenLayout.ts";
import * as THREE from "three";
import { findTilePath } from "../core/movement.ts";
import { HAVEN_FOLK } from "../data/havenFolk.ts";
import { havenBuildingFootprintTiles } from "./havenBuildings.ts";
import {
  createHavenProp,
  havenBlockedTileKeys,
  havenClearTiles,
  havenPathTiles,
  havenSceneryPlacements,
  havenTallPlacementsOnClearTiles,
} from "./havenScenery.ts";

describe("Haven Gate scenery layout", () => {
  it("keeps tall props off spawn, markers, and hub paths", () => {
    expect(havenTallPlacementsOnClearTiles()).toEqual([]);
  });

  it("connects spawn, stash, NPCs, and the Rustyard gate with path tiles", () => {
    const paths = new Set(havenPathTiles().map((tile) => `${tile.x},${tile.z}`));
    for (const tile of [
      HAVEN_GATE_RESPAWN_TILE,
      ...HAVEN_GATE_MARKERS.filter((marker) =>
        ["stash", "npc", "gate"].includes(marker.kind),
      ).map((marker) => marker.tile),
    ]) {
      expect(paths.has(`${tile.x},${tile.z}`)).toBe(true);
    }
  });

  it("leaves the east gate opening unwalled", () => {
    const walls = havenSceneryPlacements().filter(
      (item) => item.kind === "wall" && item.tile.x === 31,
    );
    expect(walls.map((item) => item.tile.z)).not.toContain(15);
    expect(walls.map((item) => item.tile.z)).not.toContain(16);
    expect(walls.map((item) => item.tile.z)).not.toContain(17);
    expect(havenClearTiles().some((tile) => tile.x === 30 && tile.z === 16)).toBe(
      true,
    );
  });

  it("keeps district anchors on the existing marker tiles", () => {
    expect(HAVEN_GATE_DISTRICTS.map((district) => district.tile)).toEqual([
      HAVEN_GATE_RESPAWN_TILE,
      { x: 14, z: 16 },
      { x: 18, z: 14 },
      { x: 19, z: 18 },
      { x: 13, z: 18 },
      { x: 16, z: 12 },
      { x: 30, z: 16 },
    ]);
  });

  it("places watchtowers, stash containers, and district landmarks", () => {
    const kinds = havenSceneryPlacements().map((item) => item.kind);
    expect(kinds).toEqual(
      expect.arrayContaining([
        "watchtower",
        "container",
        "canopy",
        "anvil",
        "rack",
        "tank",
        "shack",
        "wreck",
        "flood",
        "tire",
        "bin",
        "fire",
        "tarpcontainer",
        "mast",
        "sheet",
        "forge",
        "vault",
        "houseTin",
        "houseConcrete",
        "houseRust",
        "guardhouse",
        "bar",
        "houseEast",
        "mesh",
        "plate",
        "plank",
        "pallet",
        "penMesh",
        "penGate",
        "trough",
        "bones",
        "water",
        "dock",
        "reed",
        "treeOlive",
        "treeDark",
        "treeDry",
        "stump",
      ]),
    );
  });

  it("spreads full buildings across town blocks and keeps the center open", () => {
    const buildings = havenSceneryPlacements().filter((item) =>
      [
        "forge",
        "vault",
        "houseTin",
        "houseConcrete",
        "houseRust",
        "guardhouse",
        "bar",
        "houseEast",
      ].includes(item.kind),
    );
    expect(buildings.length).toBeGreaterThanOrEqual(8);
    expect(buildings.some((item) => item.tile.x <= 4)).toBe(true);
    expect(buildings.some((item) => item.tile.x >= 26)).toBe(true);
    expect(buildings.some((item) => item.tile.z <= 4)).toBe(true);
    expect(buildings.some((item) => item.tile.z >= 26)).toBe(true);
    expect(
      buildings.filter((item) => item.tile.x <= 9 && item.tile.z <= 12).length,
    ).toBeGreaterThanOrEqual(3);
    expect(
      buildings.filter((item) => item.tile.x >= 25).length,
    ).toBeGreaterThanOrEqual(3);
    expect(
      buildings.every(
        (item) =>
          item.tile.x < 13 ||
          item.tile.x > 19 ||
          item.tile.z < 13 ||
          item.tile.z > 19,
      ),
    ).toBe(true);
  });

  it("keeps building collisions off roads and leaves the town connected", () => {
    const blocked = havenBlockedTileKeys();
    const reserved = new Set(havenClearTiles().map((tile) => `${tile.x},${tile.z}`));
    for (const key of blocked) {
      expect(reserved.has(key)).toBe(false);
    }
    expect(blocked.has("16,16")).toBe(false);
    expect(blocked.has("30,16")).toBe(false);
    for (const tile of havenBuildingFootprintTiles()) {
      expect(reserved.has(`${tile.x},${tile.z}`)).toBe(false);
      expect(blocked.has(`${tile.x},${tile.z}`)).toBe(true);
    }
    expect(
      findTilePath(
        HAVEN_GATE_RESPAWN_TILE,
        { x: 30, z: 16 },
        { width: 32, height: 32 },
        blocked,
      ).length,
    ).toBeGreaterThan(1);
    for (const folk of HAVEN_FOLK) {
      expect(blocked.has(`${folk.tile.x},${folk.tile.z}`)).toBe(false);
    }
  });

  it("seals the training pen while leaving interior animal tiles reachable by ranged fire", () => {
    const blocked = havenBlockedTileKeys();
    const placements = havenSceneryPlacements();
    expect(placements.some((item) => item.kind === "penGate")).toBe(true);
    expect(blocked.has("24,26")).toBe(true);
    expect(blocked.has("24,27")).toBe(true);
    expect(blocked.has("28,29")).toBe(true);
    expect(blocked.has("26,27")).toBe(false);
    expect(blocked.has("27,27")).toBe(false);
    expect(blocked.has("25,28")).toBe(false);
    expect(
      findTilePath(
        HAVEN_GATE_RESPAWN_TILE,
        { x: 26, z: 27 },
        { width: 32, height: 32 },
        blocked,
      ),
    ).toEqual([]);
    expect(
      findTilePath(
        HAVEN_GATE_RESPAWN_TILE,
        { x: 23, z: 25 },
        { width: 32, height: 32 },
        blocked,
      ).length,
    ).toBeGreaterThan(1);
  });

  it("fills wall-side yards, corner clusters, and a plated main road", () => {
    const placements = havenSceneryPlacements();
    const kindsNearWall = placements.filter(
      (item) =>
        (item.tile.x <= 3 || item.tile.x >= 28 || item.tile.z <= 3 || item.tile.z >= 28) &&
        ["fence", "mesh", "barrier", "sandbag", "sheet", "tire", "pallet", "wreck", "container", "tank", "light"].includes(
          item.kind,
        ),
    );
    expect(kindsNearWall.length).toBeGreaterThan(12);
    expect(placements.filter((item) => item.kind === "plate").length).toBeLessThan(6);
    expect(placements.some((item) => item.kind === "plate")).toBe(true);
    expect(placements.some((item) => item.kind === "plank")).toBe(true);
    expect(
      placements.some(
        (item) =>
          item.kind === "wreck" &&
          (item.tile.x <= 4 || item.tile.x >= 27) &&
          (item.tile.z <= 4 || item.tile.z >= 27),
      ),
    ).toBe(true);
  });

  it("blocks pond water and tree trunks while leaving the dock walkable", () => {
    const blocked = havenBlockedTileKeys();
    expect(blocked.has("5,23")).toBe(true);
    expect(blocked.has("3,22")).toBe(true);
    expect(blocked.has("7,22")).toBe(false);
    expect(blocked.has("8,22")).toBe(false);
    expect(blocked.has("2,21")).toBe(true);
    expect(blocked.has("22,4")).toBe(true);
    expect(blocked.has("16,16")).toBe(false);
    expect(
      findTilePath(
        HAVEN_GATE_RESPAWN_TILE,
        { x: 8, z: 22 },
        { width: 32, height: 32 },
        blocked,
      ).length,
    ).toBeGreaterThan(1);
    expect(
      findTilePath(
        HAVEN_GATE_RESPAWN_TILE,
        { x: 5, z: 23 },
        { width: 32, height: 32 },
        blocked,
      ),
    ).toEqual([]);
  });

  it("uses textured standard materials on weathered props", () => {
    const wall = createHavenProp("wall");
    let found = false;
    wall.traverse((object) => {
      if (
        object instanceof THREE.Mesh &&
        object.material instanceof THREE.MeshStandardMaterial
      ) {
        expect(object.material.map).toBeTruthy();
        expect(object.material.roughnessMap).toBeTruthy();
        expect(object.material.bumpMap).toBeTruthy();
        expect(typeof object.material.flatShading).toBe("boolean");
        found = true;
      }
    });
    expect(found).toBe(true);
  });
});
