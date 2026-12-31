import { describe, expect, it } from "vitest";
import { HAVEN_GATE_MARKERS, HAVEN_GATE_RESPAWN_TILE } from "../data/havenGate.ts";
import { HAVEN_GATE_DISTRICTS } from "../data/havenLayout.ts";
import * as THREE from "three";
import {
  createHavenProp,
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
      ]),
    );
  });

  it("uses flat-shaded standard materials", () => {
    const wall = createHavenProp("wall");
    let found = false;
    wall.traverse((object) => {
      if (
        object instanceof THREE.Mesh &&
        object.material instanceof THREE.MeshStandardMaterial
      ) {
        expect(object.material.flatShading).toBe(true);
        expect(object.material.roughness).toBeCloseTo(0.85);
        expect(object.material.metalness).toBeCloseTo(0.1);
        found = true;
      }
    });
    expect(found).toBe(true);
  });
});
