import type {
  EnemyDefinition,
  ItemCatalog,
  ItemDefinition,
  NpcDefinition,
} from "../core/types.ts";

export const HAVEN_GATE_ZONE = {
  id: "haven_gate",
  name: "Haven Gate",
  radiation: 0,
  safe: true,
  width: 32,
  height: 32,
} as const;

export const HAVEN_GATE_RESPAWN_TILE = {
  x: Math.floor(HAVEN_GATE_ZONE.width / 2),
  z: Math.floor(HAVEN_GATE_ZONE.height / 2),
} as const;

export interface WorldMarkerDefinition {
  id: string;
  label: string;
  kind: "stash" | "npc" | "target" | "gravestone" | "ground_loot";
  tile: { x: number; z: number };
  color: number;
  npcId?: string;
  targetId?: string;
}

export const HAVEN_GATE_MARKERS: readonly WorldMarkerDefinition[] = [
  {
    id: "marker_stash",
    label: "Global Stash",
    kind: "stash",
    tile: { x: 14, z: 16 },
    color: 0xc4a15a,
  },
  {
    id: "marker_mara_venn",
    label: "Mara Venn",
    kind: "npc",
    tile: { x: 18, z: 14 },
    color: 0x7dba6a,
    npcId: "npc_general_trader",
  },
  {
    id: "marker_holt_bracer",
    label: "Holt Bracer",
    kind: "npc",
    tile: { x: 19, z: 18 },
    color: 0xd08a4c,
    npcId: "npc_weaponsmith",
  },
  {
    id: "marker_iri_sol",
    label: "Iri Sol",
    kind: "npc",
    tile: { x: 13, z: 18 },
    color: 0x6eb7c9,
    npcId: "npc_chem_filters",
  },
  {
    id: "marker_sable_quill",
    label: "Sable Quill",
    kind: "npc",
    tile: { x: 16, z: 12 },
    color: 0xb48ad6,
    npcId: "npc_contract_broker",
  },
  {
    id: "marker_scrap_dummy",
    label: "Scrap Dummy",
    kind: "target",
    tile: { x: 20, z: 16 },
    color: 0x8d8a78,
    targetId: "scrap_dummy",
  },
  {
    id: "marker_scav_hound",
    label: "Scav Hound",
    kind: "target",
    tile: { x: 22, z: 14 },
    color: 0xa34b3c,
    targetId: "scav_hound",
  },
  {
    id: "marker_stray_scavenger",
    label: "Stray Scavenger",
    kind: "target",
    tile: { x: 22, z: 20 },
    color: 0x4f7ea8,
    targetId: "stray_scavenger",
  },
];

export const HAVEN_GATE_TARGETS = [
  {
    id: "scrap_dummy",
    name: "Scrap Dummy",
    hp: 48,
    attack: 0,
    defence: 1,
    xp: 12,
    attackStyle: "impact" as const,
    attackSpeedTicks: 5,
  },
  {
    id: "scav_hound",
    name: "Scav Hound",
    hp: 12,
    attack: 4,
    defence: 2,
    xp: 18,
    attackStyle: "impact" as const,
    attackSpeedTicks: 4,
  },
  {
    id: "stray_scavenger",
    name: "Stray Scavenger",
    hp: 16,
    attack: 5,
    defence: 3,
    xp: 24,
    attackStyle: "projectile" as const,
    attackSpeedTicks: 5,
  },
];

export const STARTER_STASH_STACKS = [
  { itemId: "hunting_bow", quantity: 1 },
  { itemId: "BACK_QUIVER", quantity: 1 },
  { itemId: "scrap_filter", quantity: 3 },
  { itemId: "scrap_metal", quantity: 6 },
  { itemId: "canned_stew", quantity: 2 },
] as const;

export const STARTER_ITEMS: readonly ItemDefinition[] = [
  {
    id: "scrap_knife",
    name: "Scrap Knife",
    category: "weapons",
    stackable: false,
    slot: "MAIN_HAND",
    weaponClass: "melee",
    dualWield: true,
    attackSpeedTicks: 3,
    accuracy: 12,
    damage: 4,
    attackRange: 1,
    specialId: "rapid_slash",
    value: 25,
  },
  {
    id: "pipe_club",
    name: "Pipe Club",
    category: "weapons",
    stackable: false,
    slot: "MAIN_HAND",
    weaponClass: "melee",
    attackSpeedTicks: 4,
    accuracy: 10,
    damage: 6,
    attackRange: 1,
    specialId: "rapid_slash",
    value: 40,
  },
  {
    id: "hunting_bow",
    name: "Hunting Bow",
    category: "weapons",
    stackable: false,
    slot: "MAIN_HAND",
    twoHanded: true,
    weaponClass: "bow",
    attackSpeedTicks: 5,
    accuracy: 14,
    damage: 7,
    attackRange: 6,
    specialId: "precise_shot",
    value: 80,
  },
  {
    id: "makeshift_crossbow",
    name: "Makeshift Crossbow",
    category: "weapons",
    stackable: false,
    slot: "MAIN_HAND",
    twoHanded: true,
    weaponClass: "crossbow",
    attackSpeedTicks: 5,
    accuracy: 13,
    damage: 8,
    attackRange: 6,
    specialId: "precise_shot",
    value: 85,
  },
  {
    id: "wooden_javelin",
    name: "Wooden Javelin",
    category: "weapons",
    stackable: true,
    slot: "MAIN_HAND",
    weaponClass: "javelin",
    attackSpeedTicks: 4,
    accuracy: 11,
    damage: 6,
    attackRange: 4,
    specialId: "shield_pierce",
    value: 8,
  },
  {
    id: "scrap_shield",
    name: "Scrap Shield",
    category: "armor",
    stackable: false,
    slot: "OFF_HAND",
    shield: true,
    value: 30,
  },
  {
    id: "rusted_pistol",
    name: "Rusted Pistol",
    category: "weapons",
    stackable: false,
    slot: "MAIN_HAND",
    weaponClass: "firearm",
    value: 1,
  },
  {
    id: "BACK_QUIVER",
    name: "Hide Quiver",
    category: "armor",
    stackable: false,
    slot: "BACK",
    backAttachment: "BACK_QUIVER",
    value: 20,
  },
  {
    id: "BACK_PACK_10",
    name: "Canvas Pack",
    category: "armor",
    stackable: false,
    slot: "BACK",
    backAttachment: "BACK_PACK_10",
    value: 35,
  },
  {
    id: "belt_pack",
    name: "Belt Pack",
    category: "armor",
    stackable: false,
    slot: "BELT",
    beltPack: true,
    value: 28,
  },
  {
    id: "patched_gas_mask",
    name: "Patched Gas Mask",
    category: "armor",
    stackable: false,
    slot: "HEAD",
    headMask: true,
    value: 45,
  },
  {
    id: "scrap_filter",
    name: "Scrap Filter",
    category: "consumables",
    stackable: true,
    slot: "NECK",
    neckFilter: true,
    value: 6,
  },
  {
    id: "rag_tunic",
    name: "Rag Tunic",
    category: "armor",
    stackable: false,
    slot: "BODY",
    value: 12,
  },
  {
    id: "rag_pants",
    name: "Rag Pants",
    category: "armor",
    stackable: false,
    slot: "LEGS",
    value: 10,
  },
  {
    id: "canned_stew",
    name: "Canned Stew",
    category: "consumables",
    stackable: true,
    value: 5,
  },
  {
    id: "dirty_water",
    name: "Dirty Water",
    category: "consumables",
    stackable: true,
    value: 2,
  },
  {
    id: "scrap_metal",
    name: "Scrap Metal",
    category: "materials",
    stackable: true,
    value: 3,
  },
  {
    id: "cloth_scrap",
    name: "Cloth Scrap",
    category: "materials",
    stackable: true,
    value: 2,
  },
  {
    id: "hound_pelt",
    name: "Hound Pelt",
    category: "misc",
    stackable: true,
    value: 15,
  },
  {
    id: "scav_tag",
    name: "Scav Tag",
    category: "misc",
    stackable: true,
    value: 10,
  },
];

export const ITEM_CATALOG: ItemCatalog = Object.fromEntries(
  STARTER_ITEMS.map((item) => [item.id, item]),
);

export const HAVEN_GATE_NPCS: readonly NpcDefinition[] = [
  {
    id: "npc_general_trader",
    name: "Mara Venn",
    role: "general_trader",
    summary: "Buys scrap and sells basic food, water, and travel goods.",
  },
  {
    id: "npc_weaponsmith",
    name: "Holt Bracer",
    role: "weaponsmith_repair",
    summary: "Repairs silent weapons and sells bows, javelins, and melee kits.",
  },
  {
    id: "npc_chem_filters",
    name: "Iri Sol",
    role: "chem_filters",
    summary: "Mixes chems and restocks radiation filters for masked runners.",
  },
  {
    id: "npc_contract_broker",
    name: "Sable Quill",
    role: "contract_broker",
    summary: "Posts Haven Gate contracts for salvage, hunts, and escort runs.",
  },
];

export const HAVEN_GATE_ENEMIES: readonly EnemyDefinition[] = [
  {
    id: "scav_hound",
    name: "Scav Hound",
    level: 2,
    hitpoints: 12,
    attack: 4,
    defence: 2,
    xp: 18,
    aggressive: true,
    attackStyle: "impact",
    attackSpeedTicks: 4,
  },
  {
    id: "stray_scavenger",
    name: "Stray Scavenger",
    level: 3,
    hitpoints: 16,
    attack: 5,
    defence: 3,
    xp: 24,
    aggressive: false,
    attackStyle: "projectile",
    attackSpeedTicks: 5,
  },
];

export const KILL_LOOT_TABLE: Readonly<
  Record<string, readonly { itemId: string; quantity: number }[]>
> = {
  scav_hound: [
    { itemId: "hound_pelt", quantity: 1 },
    { itemId: "scrap_metal", quantity: 2 },
  ],
  stray_scavenger: [
    { itemId: "scav_tag", quantity: 1 },
    { itemId: "cloth_scrap", quantity: 2 },
  ],
};

export const STARTER_EQUIPMENT_IDS = {
  HEAD: "patched_gas_mask",
  BODY: "rag_tunic",
  LEGS: "rag_pants",
  MAIN_HAND: "pipe_club",
} as const;

export const STARTER_INVENTORY_STACKS = [
  { itemId: "scrap_knife", quantity: 1 },
  { itemId: "scrap_shield", quantity: 1 },
  { itemId: "wooden_javelin", quantity: 5 },
  { itemId: "BACK_PACK_10", quantity: 1 },
  { itemId: "belt_pack", quantity: 1 },
  { itemId: "scrap_filter", quantity: 2 },
  { itemId: "canned_stew", quantity: 3 },
  { itemId: "dirty_water", quantity: 2 },
  { itemId: "scrap_metal", quantity: 8 },
  { itemId: "cloth_scrap", quantity: 5 },
] as const;
