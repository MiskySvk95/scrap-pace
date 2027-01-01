import type { TileCoord } from "../core/movement.ts";

function tileKey(tile: TileCoord): string {
  return `${tile.x},${tile.z}`;
}

export const HAVEN_POND_WATER_TILES: readonly TileCoord[] = [
  { x: 4, z: 21 },
  { x: 5, z: 21 },
  { x: 6, z: 21 },
  { x: 3, z: 22 },
  { x: 4, z: 22 },
  { x: 5, z: 22 },
  { x: 6, z: 22 },
  { x: 3, z: 23 },
  { x: 4, z: 23 },
  { x: 5, z: 23 },
  { x: 6, z: 23 },
  { x: 7, z: 23 },
  { x: 4, z: 24 },
  { x: 5, z: 24 },
  { x: 6, z: 24 },
  { x: 7, z: 24 },
  { x: 5, z: 25 },
  { x: 6, z: 25 },
];

export const HAVEN_POND_DOCK_TILES: readonly TileCoord[] = [
  { x: 7, z: 22 },
  { x: 8, z: 22 },
];

export const HAVEN_TREE_TILES: ReadonlyArray<{
  kind: "treeOlive" | "treeDark" | "treeDry";
  tile: TileCoord;
  yaw?: number;
}> = [
  { kind: "treeDark", tile: { x: 2, z: 21 }, yaw: 0.3 },
  { kind: "treeOlive", tile: { x: 2, z: 24 }, yaw: -0.4 },
  { kind: "treeDry", tile: { x: 9, z: 21 }, yaw: 0.8 },
  { kind: "treeOlive", tile: { x: 9, z: 24 }, yaw: 1.1 },
  { kind: "treeDark", tile: { x: 3, z: 26 }, yaw: 0.2 },
  { kind: "treeDry", tile: { x: 8, z: 26 }, yaw: -0.6 },
  { kind: "treeOlive", tile: { x: 10, z: 23 }, yaw: 0.5 },
  { kind: "treeOlive", tile: { x: 21, z: 3 }, yaw: 0.4 },
  { kind: "treeDark", tile: { x: 22, z: 4 }, yaw: -0.2 },
  { kind: "treeDry", tile: { x: 21, z: 5 }, yaw: 1.3 },
  { kind: "treeOlive", tile: { x: 22, z: 2 }, yaw: 0.7 },
  { kind: "treeDark", tile: { x: 24, z: 4 }, yaw: -0.9 },
  { kind: "treeDry", tile: { x: 20, z: 6 }, yaw: 0.15 },
];

export const HAVEN_WILD_DRESSING: ReadonlyArray<{
  kind: "reed" | "pondRock" | "stump" | "branch";
  tile: TileCoord;
  yaw?: number;
}> = [
  { kind: "reed", tile: { x: 3, z: 21 } },
  { kind: "reed", tile: { x: 7, z: 21 }, yaw: 0.4 },
  { kind: "reed", tile: { x: 2, z: 23 }, yaw: -0.3 },
  { kind: "reed", tile: { x: 8, z: 24 }, yaw: 0.6 },
  { kind: "reed", tile: { x: 4, z: 25 } },
  { kind: "pondRock", tile: { x: 3, z: 24 } },
  { kind: "pondRock", tile: { x: 7, z: 25 }, yaw: 0.5 },
  { kind: "pondRock", tile: { x: 8, z: 23 } },
  { kind: "stump", tile: { x: 2, z: 26 } },
  { kind: "stump", tile: { x: 10, z: 25 }, yaw: 0.4 },
  { kind: "stump", tile: { x: 20, z: 3 } },
  { kind: "stump", tile: { x: 23, z: 5 }, yaw: 0.7 },
  { kind: "branch", tile: { x: 9, z: 20 }, yaw: 0.8 },
  { kind: "branch", tile: { x: 4, z: 20 }, yaw: -0.4 },
  { kind: "branch", tile: { x: 24, z: 3 }, yaw: 1.1 },
];

export function havenPondWaterTiles(): TileCoord[] {
  return HAVEN_POND_WATER_TILES.map((tile) => ({ ...tile }));
}

export function havenPondDockTiles(): TileCoord[] {
  return HAVEN_POND_DOCK_TILES.map((tile) => ({ ...tile }));
}

export function havenPondShoreTiles(): TileCoord[] {
  const water = new Set(HAVEN_POND_WATER_TILES.map(tileKey));
  const dock = new Set(HAVEN_POND_DOCK_TILES.map(tileKey));
  const shore = new Map<string, TileCoord>();
  for (const tile of HAVEN_POND_WATER_TILES) {
    for (let dz = -1; dz <= 1; dz += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        if (dx === 0 && dz === 0) {
          continue;
        }
        const next = { x: tile.x + dx, z: tile.z + dz };
        const key = tileKey(next);
        if (
          next.x < 1 ||
          next.z < 1 ||
          next.x > 30 ||
          next.z > 30 ||
          water.has(key) ||
          dock.has(key)
        ) {
          continue;
        }
        shore.set(key, next);
      }
    }
  }
  return [...shore.values()];
}

export function havenGroveTiles(): TileCoord[] {
  return HAVEN_TREE_TILES.map((item) => ({ ...item.tile }));
}

export function havenWildsTileKeys(): Set<string> {
  return new Set(
    [
      ...HAVEN_POND_WATER_TILES,
      ...HAVEN_POND_DOCK_TILES,
      ...HAVEN_TREE_TILES.map((item) => item.tile),
      ...HAVEN_WILD_DRESSING.map((item) => item.tile),
    ].map(tileKey),
  );
}

export function havenWildsBlockedTiles(): TileCoord[] {
  return [
    ...havenPondWaterTiles(),
    ...HAVEN_TREE_TILES.map((item) => ({ ...item.tile })),
  ];
}
