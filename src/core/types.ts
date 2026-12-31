export const EQUIP_SLOTS = [
  "HEAD",
  "NECK",
  "BODY",
  "LEGS",
  "HANDS",
  "FEET",
  "MAIN_HAND",
  "OFF_HAND",
  "BACK",
  "BELT",
  "RING",
] as const;

export type EquipSlot = (typeof EQUIP_SLOTS)[number];

export type WeaponClass =
  | "bow"
  | "crossbow"
  | "javelin"
  | "thrown"
  | "melee"
  | "firearm";

export type AmmoType = "arrow" | "bolt";

export type SpecialAttackId = "precise_shot" | "rapid_slash" | "shield_pierce";

export type AttackStyle = "projectile" | "impact" | "radiation";

export type BackAttachment = "BACK_QUIVER" | "BACK_PACK_10";

export type StashTab =
  | "weapons"
  | "armor"
  | "consumables"
  | "materials"
  | "misc";

export const STASH_TABS: readonly StashTab[] = [
  "weapons",
  "armor",
  "consumables",
  "materials",
  "misc",
];

export interface ItemDefinition {
  id: string;
  name: string;
  category: StashTab;
  stackable: boolean;
  slot?: EquipSlot;
  twoHanded?: boolean;
  dualWield?: boolean;
  weaponClass?: WeaponClass;
  ammoType?: AmmoType;
  attackSpeedTicks?: number;
  accuracy?: number;
  damage?: number;
  attackRange?: number;
  specialId?: SpecialAttackId;
  shield?: boolean;
  backAttachment?: BackAttachment;
  beltPack?: boolean;
  headMask?: boolean;
  neckFilter?: boolean;
  value?: number;
}

export type ItemCatalog = Readonly<Record<string, ItemDefinition>>;

export type EquipmentMap = Record<EquipSlot, string | null>;

export interface ItemStack {
  itemId: string;
  quantity: number;
}

export interface NpcDefinition {
  id: string;
  name: string;
  role:
    | "general_trader"
    | "weaponsmith_repair"
    | "chem_filters"
    | "contract_broker";
  summary: string;
}

export interface EnemyDefinition {
  id: string;
  name: string;
  level: number;
  hitpoints: number;
  attack: number;
  defence: number;
  xp: number;
  aggressive: boolean;
  attackStyle?: AttackStyle;
  attackSpeedTicks?: number;
}

export function emptyEquipment(): EquipmentMap {
  return {
    HEAD: null,
    NECK: null,
    BODY: null,
    LEGS: null,
    HANDS: null,
    FEET: null,
    MAIN_HAND: null,
    OFF_HAND: null,
    BACK: null,
    BELT: null,
    RING: null,
  };
}
