import type { TileCoord } from "../core/movement.ts";

export const HAVEN_PEN_BOUNDS = {
  minX: 24,
  maxX: 28,
  minZ: 26,
  maxZ: 29,
} as const;

export const HAVEN_PEN_GATE_TILE: TileCoord = { x: 24, z: 27 };

export const HAVEN_PEN_ANIMALS: ReadonlyArray<{
  id: string;
  markerId: string;
  name: string;
  tile: TileCoord;
}> = [
  {
    id: "pen_dust_hound",
    markerId: "marker_pen_dust_hound",
    name: "Dust Hound",
    tile: { x: 26, z: 27 },
  },
  {
    id: "pen_ash_jackal",
    markerId: "marker_pen_ash_jackal",
    name: "Ash Jackal",
    tile: { x: 27, z: 27 },
  },
  {
    id: "pen_scrap_beast",
    markerId: "marker_pen_scrap_beast",
    name: "Scrap Beast",
    tile: { x: 25, z: 28 },
  },
];

function tileKey(tile: TileCoord): string {
  return `${tile.x},${tile.z}`;
}

export function havenPenFenceTiles(): TileCoord[] {
  const tiles: TileCoord[] = [];
  for (let x = HAVEN_PEN_BOUNDS.minX; x <= HAVEN_PEN_BOUNDS.maxX; x += 1) {
    tiles.push({ x, z: HAVEN_PEN_BOUNDS.minZ }, { x, z: HAVEN_PEN_BOUNDS.maxZ });
  }
  for (let z = HAVEN_PEN_BOUNDS.minZ + 1; z < HAVEN_PEN_BOUNDS.maxZ; z += 1) {
    tiles.push({ x: HAVEN_PEN_BOUNDS.minX, z }, { x: HAVEN_PEN_BOUNDS.maxX, z });
  }
  return tiles;
}

export function havenPenInteriorTiles(): TileCoord[] {
  const tiles: TileCoord[] = [];
  for (let x = HAVEN_PEN_BOUNDS.minX + 1; x < HAVEN_PEN_BOUNDS.maxX; x += 1) {
    for (let z = HAVEN_PEN_BOUNDS.minZ + 1; z < HAVEN_PEN_BOUNDS.maxZ; z += 1) {
      tiles.push({ x, z });
    }
  }
  return tiles;
}

export function havenPenFloorTiles(): TileCoord[] {
  return [...havenPenFenceTiles(), ...havenPenInteriorTiles()];
}

export function havenPenTileKeys(): Set<string> {
  return new Set(havenPenFloorTiles().map(tileKey));
}
