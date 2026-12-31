import type { EnemyDefinition } from "../core/types.ts";
import type { WorldMarkerDefinition } from "./havenGate.ts";

export const RUSTYARD_ZONE = {
  id: "rustyard",
  name: "Rustyard Outskirts",
  radiation: 2,
  safe: false,
  width: 32,
  height: 32,
} as const;

export const RUSTYARD_ENTRY_TILE = { x: 2, z: 16 } as const;
export const RUSTYARD_RETURN_TILE = { x: 1, z: 16 } as const;

export const RUSTYARD_MARKERS: readonly WorldMarkerDefinition[] = [
  {
    id: "marker_gate_haven",
    label: "Return to Haven Gate",
    kind: "gate",
    tile: { x: 1, z: 16 },
    color: 0xc4a15a,
  },
  {
    id: "marker_rust_stalker",
    label: "Rust Stalker",
    kind: "target",
    tile: { x: 18, z: 14 },
    color: 0xb85a32,
    targetId: "rust_stalker",
  },
  {
    id: "marker_rivet_thrower",
    label: "Rivet Thrower",
    kind: "target",
    tile: { x: 22, z: 20 },
    color: 0x8a6a3a,
    targetId: "rivet_thrower",
  },
];

export const RUSTYARD_TARGETS = [
  {
    id: "rust_stalker",
    name: "Rust Stalker",
    hp: 22,
    attack: 6,
    defence: 4,
    xp: 32,
    attackStyle: "impact" as const,
    attackSpeedTicks: 4,
  },
  {
    id: "rivet_thrower",
    name: "Rivet Thrower",
    hp: 18,
    attack: 7,
    defence: 3,
    xp: 36,
    attackStyle: "projectile" as const,
    attackSpeedTicks: 5,
  },
];

export const RUSTYARD_ENEMIES: readonly EnemyDefinition[] = [
  {
    id: "rust_stalker",
    name: "Rust Stalker",
    level: 5,
    hitpoints: 22,
    attack: 6,
    defence: 4,
    xp: 32,
    aggressive: true,
    attackStyle: "impact",
    attackSpeedTicks: 4,
  },
  {
    id: "rivet_thrower",
    name: "Rivet Thrower",
    level: 6,
    hitpoints: 18,
    attack: 7,
    defence: 3,
    xp: 36,
    aggressive: false,
    attackStyle: "projectile",
    attackSpeedTicks: 5,
  },
];

export const RUSTYARD_LOOT_TABLE: Readonly<
  Record<string, readonly { itemId: string; quantity: number }[]>
> = {
  rust_stalker: [
    { itemId: "scrap_metal", quantity: 5 },
    { itemId: "rust_plate", quantity: 1 },
  ],
  rivet_thrower: [
    { itemId: "scrap_metal", quantity: 4 },
    { itemId: "rivet_cluster", quantity: 1 },
    { itemId: "scrap_bolt", quantity: 3 },
    { itemId: "cloth_scrap", quantity: 2 },
  ],
};
