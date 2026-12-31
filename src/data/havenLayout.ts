import type { TileCoord } from "../core/movement.ts";
import {
  HAVEN_GATE_MARKERS,
  HAVEN_GATE_RESPAWN_TILE,
  HAVEN_GATE_ZONE,
} from "./havenGate.ts";

export interface HavenDistrict {
  id: "stash" | "mara" | "holt" | "iri" | "sable" | "gate" | "spawn";
  label: string;
  tile: TileCoord;
}

function tileKey(tile: TileCoord): string {
  return `${tile.x},${tile.z}`;
}

function addSegment(tiles: TileCoord[], from: TileCoord, to: TileCoord): void {
  let x = from.x;
  let z = from.z;
  tiles.push({ x, z });
  while (x !== to.x || z !== to.z) {
    if (x !== to.x) {
      x += Math.sign(to.x - x);
    } else {
      z += Math.sign(to.z - z);
    }
    tiles.push({ x, z });
  }
}

function uniqueTiles(tiles: TileCoord[]): TileCoord[] {
  const unique = new Map<string, TileCoord>();
  for (const tile of tiles) {
    unique.set(tileKey(tile), tile);
  }
  return [...unique.values()];
}

export const HAVEN_GATE_DISTRICTS: readonly HavenDistrict[] = [
  { id: "spawn", label: "Haven Yard", tile: HAVEN_GATE_RESPAWN_TILE },
  { id: "stash", label: "Global Stash Compound", tile: { x: 14, z: 16 } },
  { id: "mara", label: "Mara Market Plaza", tile: { x: 18, z: 14 } },
  { id: "holt", label: "Holt Workshop Yard", tile: { x: 19, z: 18 } },
  { id: "iri", label: "Iri Filter Compound", tile: { x: 13, z: 18 } },
  { id: "sable", label: "Sable Command Post", tile: { x: 16, z: 12 } },
  { id: "gate", label: "Rustyard Gatehouse", tile: { x: 30, z: 16 } },
];

export function havenPrimaryRoadTiles(): TileCoord[] {
  const tiles: TileCoord[] = [];
  addSegment(tiles, { x: 12, z: 16 }, { x: 30, z: 16 });
  addSegment(tiles, { x: 16, z: 10 }, { x: 16, z: 20 });
  return uniqueTiles(tiles);
}

export function havenAlleyTiles(): TileCoord[] {
  const tiles: TileCoord[] = [];
  addSegment(tiles, { x: 16, z: 14 }, { x: 19, z: 14 });
  addSegment(tiles, { x: 18, z: 14 }, { x: 18, z: 16 });
  addSegment(tiles, { x: 13, z: 16 }, { x: 13, z: 18 });
  addSegment(tiles, { x: 13, z: 18 }, { x: 16, z: 18 });
  addSegment(tiles, { x: 16, z: 18 }, { x: 19, z: 18 });
  addSegment(tiles, { x: 19, z: 16 }, { x: 19, z: 18 });
  addSegment(tiles, { x: 14, z: 15 }, { x: 14, z: 17 });
  addSegment(tiles, { x: 16, z: 12 }, { x: 16, z: 16 });
  addSegment(tiles, { x: 28, z: 16 }, { x: 30, z: 16 });
  return uniqueTiles(tiles);
}

export function havenRoadTiles(): TileCoord[] {
  return uniqueTiles([...havenPrimaryRoadTiles(), ...havenAlleyTiles()]);
}

export function havenReservedTiles(): TileCoord[] {
  return uniqueTiles([
    HAVEN_GATE_RESPAWN_TILE,
    ...HAVEN_GATE_MARKERS.map((marker) => marker.tile),
    ...havenRoadTiles(),
  ]);
}

export const HAVEN_GATE_LAYOUT = {
  width: HAVEN_GATE_ZONE.width,
  height: HAVEN_GATE_ZONE.height,
  spawn: HAVEN_GATE_RESPAWN_TILE,
  districts: HAVEN_GATE_DISTRICTS,
  roads: havenRoadTiles(),
  reserved: havenReservedTiles(),
} as const;
