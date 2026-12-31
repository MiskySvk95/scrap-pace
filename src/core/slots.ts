import {
  emptyEquipment,
  type EquipmentMap,
  type EquipSlot,
  type ItemCatalog,
  type ItemDefinition,
  type SpecialAttackId,
  type WeaponClass,
} from "./types.ts";

export const BASE_INVENTORY_CAPACITY = 28;
export const BACK_PACK_BONUS = 10;
export const BELT_PACK_BONUS = 4;
export const FILTER_CHARGE_MAX = 40;

export const SILENT_WEAPON_CLASSES = [
  "bow",
  "crossbow",
  "javelin",
  "thrown",
  "melee",
] as const;

export interface EquipResult {
  ok: boolean;
  equipment: EquipmentMap;
  unequipped: string[];
  reason?: string;
}

export interface RadiationFilterQuery {
  equipment: EquipmentMap;
  catalog: ItemCatalog;
  zoneRadiation: number;
}

function cloneEquipment(equipment: EquipmentMap): EquipmentMap {
  return { ...equipment };
}

export function getItem(
  catalog: ItemCatalog,
  itemId: string | null | undefined,
): ItemDefinition | undefined {
  if (!itemId) {
    return undefined;
  }
  return catalog[itemId];
}

export function isSilentWeapon(item: ItemDefinition): boolean {
  if (!item.weaponClass) {
    return false;
  }
  return item.weaponClass !== "firearm";
}

export function isFirearm(item: ItemDefinition): boolean {
  return item.weaponClass === "firearm";
}

export function equippedItem(
  equipment: EquipmentMap,
  catalog: ItemCatalog,
  slot: EquipSlot,
): ItemDefinition | undefined {
  return getItem(catalog, equipment[slot]);
}

export function hasBackQuiver(
  equipment: EquipmentMap,
  catalog: ItemCatalog,
): boolean {
  return equippedItem(equipment, catalog, "BACK")?.backAttachment === "BACK_QUIVER";
}

export function hasBackPack10(
  equipment: EquipmentMap,
  catalog: ItemCatalog,
): boolean {
  return (
    equippedItem(equipment, catalog, "BACK")?.backAttachment === "BACK_PACK_10"
  );
}

/** True when both back attachments would be present at once. */
export function backAttachmentsConflict(
  equipment: EquipmentMap,
  catalog: ItemCatalog,
): boolean {
  return hasBackQuiver(equipment, catalog) && hasBackPack10(equipment, catalog);
}

export function hasHeadMask(
  equipment: EquipmentMap,
  catalog: ItemCatalog,
): boolean {
  return Boolean(equippedItem(equipment, catalog, "HEAD")?.headMask);
}

export function hasNeckFilter(
  equipment: EquipmentMap,
  catalog: ItemCatalog,
): boolean {
  return Boolean(equippedItem(equipment, catalog, "NECK")?.neckFilter);
}

/**
 * Neck filters tick down only when a head mask is worn and the zone is irradiated.
 */
export function shouldConsumeNeckFilter(query: RadiationFilterQuery): boolean {
  return (
    query.zoneRadiation > 0 &&
    hasHeadMask(query.equipment, query.catalog) &&
    hasNeckFilter(query.equipment, query.catalog)
  );
}

export function isRadiationProtected(
  query: RadiationFilterQuery & { filterCharges: number },
): boolean {
  return shouldConsumeNeckFilter(query) && query.filterCharges > 0;
}

export function consumeFilterCharge(charges: number): number {
  return Math.max(0, charges - 1);
}

export function ownsItem(
  ownedItemIds: ReadonlySet<string>,
  itemId: string | null,
): boolean {
  return itemId !== null && ownedItemIds.has(itemId);
}

export function beltPackGrantsCapacity(
  equipment: EquipmentMap,
  catalog: ItemCatalog,
  ownedItemIds: ReadonlySet<string>,
): boolean {
  const beltId = equipment.BELT;
  const beltItem = getItem(catalog, beltId);
  return Boolean(
    beltItem?.beltPack && ownsItem(ownedItemIds, beltId) && equipment.BELT === beltId,
  );
}

export function computeInventoryCapacity(
  equipment: EquipmentMap,
  catalog: ItemCatalog,
  ownedItemIds: ReadonlySet<string>,
): number {
  let capacity = BASE_INVENTORY_CAPACITY;
  if (hasBackPack10(equipment, catalog)) {
    capacity += BACK_PACK_BONUS;
  }
  if (beltPackGrantsCapacity(equipment, catalog, ownedItemIds)) {
    capacity += BELT_PACK_BONUS;
  }
  return capacity;
}

export function validateEquipment(
  equipment: EquipmentMap,
  catalog: ItemCatalog,
): string[] {
  const errors: string[] = [];

  for (const slot of Object.keys(equipment) as EquipSlot[]) {
    const itemId = equipment[slot];
    if (!itemId) {
      continue;
    }
    const item = catalog[itemId];
    if (!item) {
      errors.push(`Unknown item ${itemId} in ${slot}`);
      continue;
    }
    if (item.slot && item.slot !== slot) {
      errors.push(`${item.name} cannot occupy ${slot}`);
    }
    if (isFirearm(item)) {
      errors.push(`${item.name} is a firearm and cannot be equipped`);
    }
    if (item.weaponClass && !isSilentWeapon(item) && !isFirearm(item)) {
      errors.push(`${item.name} is not a silent weapon`);
    }
  }

  const main = equippedItem(equipment, catalog, "MAIN_HAND");
  const off = equippedItem(equipment, catalog, "OFF_HAND");

  if (main?.twoHanded && off) {
    errors.push("Two-handed weapons block the off-hand slot");
  }

  if (off) {
    if (off.twoHanded) {
      errors.push("Two-handed weapons cannot be placed in the off-hand");
    }
    if (off.weaponClass && !off.dualWield && off.slot !== "OFF_HAND") {
      errors.push(`${off.name} cannot be dual-wielded`);
    }
    if (main?.twoHanded) {
      errors.push("Off-hand is blocked by a two-handed main weapon");
    }
  }

  if (backAttachmentsConflict(equipment, catalog)) {
    errors.push("BACK_QUIVER and BACK_PACK_10 are mutually exclusive");
  }

  return errors;
}

function resolveTargetSlot(item: ItemDefinition, requested?: EquipSlot): EquipSlot {
  if (requested) {
    return requested;
  }
  if (!item.slot) {
    throw new Error(`${item.name} is not equippable`);
  }
  return item.slot;
}

export function canEquip(
  item: ItemDefinition,
  equipment: EquipmentMap,
  catalog: ItemCatalog,
  slot?: EquipSlot,
): { ok: boolean; reason?: string } {
  if (isFirearm(item)) {
    return { ok: false, reason: "Firearms are forbidden; only silent weapons are allowed" };
  }
  if (item.weaponClass && !isSilentWeapon(item)) {
    return { ok: false, reason: "Only silent weapons may be equipped" };
  }
  if (!item.slot && !slot) {
    return { ok: false, reason: `${item.name} is not equippable` };
  }

  let target: EquipSlot;
  try {
    target = resolveTargetSlot(item, slot);
  } catch (error) {
    return { ok: false, reason: error instanceof Error ? error.message : "Invalid slot" };
  }

  if (item.slot && item.slot !== target) {
    if (!(item.dualWield && target === "OFF_HAND" && item.slot === "MAIN_HAND")) {
      return { ok: false, reason: `${item.name} cannot occupy ${target}` };
    }
  }

  if (target === "OFF_HAND") {
    const main = equippedItem(equipment, catalog, "MAIN_HAND");
    if (main?.twoHanded) {
      return { ok: false, reason: "Two-handed weapons block the off-hand slot" };
    }
    if (item.twoHanded) {
      return { ok: false, reason: "Two-handed weapons cannot be placed in the off-hand" };
    }
    if (item.weaponClass && !item.dualWield && item.slot !== "OFF_HAND") {
      return { ok: false, reason: `${item.name} cannot be dual-wielded` };
    }
  }

  if (target === "MAIN_HAND" && item.twoHanded === false && item.slot === "OFF_HAND") {
    return { ok: false, reason: `${item.name} belongs in the off-hand` };
  }

  return { ok: true };
}

export function equipItem(
  equipment: EquipmentMap,
  item: ItemDefinition,
  catalog: ItemCatalog,
  slot?: EquipSlot,
): EquipResult {
  const check = canEquip(item, equipment, catalog, slot);
  const next = cloneEquipment(equipment);
  if (!check.ok) {
    return { ok: false, equipment: next, unequipped: [], reason: check.reason };
  }

  const target = resolveTargetSlot(item, slot);
  const unequipped: string[] = [];

  const displaced = next[target];
  if (displaced && displaced !== item.id) {
    unequipped.push(displaced);
  }

  if (target === "MAIN_HAND" && item.twoHanded && next.OFF_HAND) {
    unequipped.push(next.OFF_HAND);
    next.OFF_HAND = null;
  }

  if (target === "OFF_HAND") {
    const main = equippedItem(next, catalog, "MAIN_HAND");
    if (main?.twoHanded) {
      return {
        ok: false,
        equipment: cloneEquipment(equipment),
        unequipped: [],
        reason: "Two-handed weapons block the off-hand slot",
      };
    }
  }

  if (target === "BACK" && item.backAttachment) {
    const currentBack = equippedItem(next, catalog, "BACK");
    if (
      currentBack?.backAttachment &&
      currentBack.backAttachment !== item.backAttachment &&
      next.BACK
    ) {
      if (!unequipped.includes(next.BACK)) {
        unequipped.push(next.BACK);
      }
    }
  }

  next[target] = item.id;
  return { ok: true, equipment: next, unequipped };
}

export function unequipSlot(
  equipment: EquipmentMap,
  slot: EquipSlot,
): EquipResult {
  const next = cloneEquipment(equipment);
  const current = next[slot];
  next[slot] = null;
  return {
    ok: true,
    equipment: next,
    unequipped: current ? [current] : [],
  };
}

export function createEmptyLoadout(): EquipmentMap {
  return emptyEquipment();
}

export interface CombatLoadout {
  ok: boolean;
  reason?: string;
  main: ItemDefinition | null;
  off: ItemDefinition | null;
  dualWield: boolean;
  twoHanded: boolean;
  attackSpeedTicks: number;
  accuracy: number;
  damage: number;
  weaponClass: WeaponClass | "unarmed";
  specialId: SpecialAttackId | null;
  range: number;
}

function weaponSpeed(item: ItemDefinition | null, fallback: number): number {
  return item?.attackSpeedTicks ?? fallback;
}

export function resolveCombatLoadout(
  equipment: EquipmentMap,
  catalog: ItemCatalog,
): CombatLoadout {
  const main = equippedItem(equipment, catalog, "MAIN_HAND") ?? null;
  const off = equippedItem(equipment, catalog, "OFF_HAND") ?? null;
  const invalid: CombatLoadout = {
    ok: false,
    main,
    off,
    dualWield: false,
    twoHanded: Boolean(main?.twoHanded),
    attackSpeedTicks: 4,
    accuracy: 6,
    damage: 2,
    weaponClass: "unarmed",
    specialId: null,
    range: 1,
  };

  if (main && isFirearm(main)) {
    return { ...invalid, reason: "Firearms are forbidden; only silent weapons are allowed" };
  }
  if (off && isFirearm(off)) {
    return { ...invalid, reason: "Firearms are forbidden; only silent weapons are allowed" };
  }
  if (main?.twoHanded && off) {
    return { ...invalid, reason: "Two-handed weapons cannot use an off-hand shield or weapon" };
  }
  if (off?.weaponClass && !off.dualWield && !off.shield) {
    return { ...invalid, reason: "Off-hand weapon is not valid for dual wield" };
  }
  if (off?.dualWield && (!main || !main.dualWield || main.weaponClass !== "melee")) {
    return { ...invalid, reason: "Dual wield requires a valid silent main-hand and off-hand" };
  }

  if (!main) {
    return {
      ...invalid,
      ok: true,
      reason: undefined,
      specialId: "rapid_slash",
    };
  }

  if (!isSilentWeapon(main)) {
    return { ...invalid, reason: "Only silent weapons may be used in combat" };
  }

  const dualWield = Boolean(main.dualWield && off?.dualWield);
  const specialId =
    main.specialId ??
    (main.weaponClass === "bow" || main.weaponClass === "crossbow"
      ? "precise_shot"
      : main.weaponClass === "javelin" || main.weaponClass === "thrown"
        ? "shield_pierce"
        : "rapid_slash");

  return {
    ok: true,
    main,
    off,
    dualWield,
    twoHanded: Boolean(main.twoHanded),
    attackSpeedTicks: dualWield
      ? Math.min(weaponSpeed(main, 3), weaponSpeed(off, 3))
      : weaponSpeed(main, 4),
    accuracy: (main.accuracy ?? 8) + (dualWield ? 2 : 0),
    damage: (main.damage ?? 3) + (dualWield ? Math.floor((off?.damage ?? 2) / 2) : 0),
    weaponClass: main.weaponClass ?? "melee",
    specialId,
    range: main.attackRange ?? (main.weaponClass === "melee" ? 1 : 5),
  };
}
