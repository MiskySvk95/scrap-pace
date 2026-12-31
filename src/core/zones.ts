import type { TileCoord } from "./movement.ts";
import {
  HAVEN_GATE_MARKERS,
  HAVEN_GATE_RESPAWN_TILE,
  HAVEN_GATE_ZONE,
  type WorldMarkerDefinition,
} from "../data/havenGate.ts";
import {
  RUSTYARD_ENTRY_TILE,
  RUSTYARD_MARKERS,
  RUSTYARD_ZONE,
} from "../data/rustyard.ts";

export type ZoneId = "haven_gate" | "rustyard";
export type ZoneMood = "haven" | "rustyard";

export interface ZoneDefinition {
  id: ZoneId;
  name: string;
  radiation: number;
  safe: boolean;
  width: number;
  height: number;
  mood: ZoneMood;
  entryTile: TileCoord;
  markers: readonly WorldMarkerDefinition[];
}

export interface ZoneExit {
  markerId: string;
  from: ZoneId;
  to: ZoneId;
  arriveTile: TileCoord;
}

export const HAVEN_GATE_EXIT_TILE = { x: 30, z: 16 } as const;

export const ZONES: Record<ZoneId, ZoneDefinition> = {
  haven_gate: {
    id: "haven_gate",
    name: HAVEN_GATE_ZONE.name,
    radiation: HAVEN_GATE_ZONE.radiation,
    safe: HAVEN_GATE_ZONE.safe,
    width: HAVEN_GATE_ZONE.width,
    height: HAVEN_GATE_ZONE.height,
    mood: "haven",
    entryTile: { ...HAVEN_GATE_RESPAWN_TILE },
    markers: HAVEN_GATE_MARKERS,
  },
  rustyard: {
    id: "rustyard",
    name: RUSTYARD_ZONE.name,
    radiation: RUSTYARD_ZONE.radiation,
    safe: RUSTYARD_ZONE.safe,
    width: RUSTYARD_ZONE.width,
    height: RUSTYARD_ZONE.height,
    mood: "rustyard",
    entryTile: { ...RUSTYARD_ENTRY_TILE },
    markers: RUSTYARD_MARKERS,
  },
};

export const ZONE_EXITS: readonly ZoneExit[] = [
  {
    markerId: "marker_gate_rustyard",
    from: "haven_gate",
    to: "rustyard",
    arriveTile: { ...RUSTYARD_ENTRY_TILE },
  },
  {
    markerId: "marker_gate_haven",
    from: "rustyard",
    to: "haven_gate",
    arriveTile: { x: 29, z: 16 },
  },
];

export function getZone(zoneId: ZoneId): ZoneDefinition {
  return ZONES[zoneId];
}

export function findZoneExit(markerId: string): ZoneExit | undefined {
  return ZONE_EXITS.find((exit) => exit.markerId === markerId);
}

export function zoneMarkers(zoneId: ZoneId): readonly WorldMarkerDefinition[] {
  return ZONES[zoneId].markers;
}
