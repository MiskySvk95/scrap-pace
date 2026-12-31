import { hasBackQuiver } from "./slots.ts";
import {
  countInInventory,
  removeFromInventory,
  type Inventory,
} from "./stash.ts";
import type {
  EquipmentMap,
  ItemCatalog,
  ItemDefinition,
} from "./types.ts";

export const AMMO_LOW_THRESHOLD = 5;

export interface AmmoQuery {
  equipment: EquipmentMap;
  catalog: ItemCatalog;
  inventory: Inventory;
}

export interface AmmoStatus {
  needed: boolean;
  itemId: string | null;
  label: string;
  count: number;
  source: "quiver" | "inventory" | "stack" | "none";
}

export interface AmmoConsumeResult {
  ok: boolean;
  consumed: boolean;
  remaining: number;
  warning?: string;
  reason?: string;
}

function ammoItemForType(
  catalog: ItemCatalog,
  ammoType: "arrow" | "bolt",
): ItemDefinition | undefined {
  return Object.values(catalog).find((item) => item.ammoType === ammoType);
}

export function ammoLabelForWeapon(weapon: ItemDefinition | null | undefined): string {
  if (!weapon) {
    return "Ammo";
  }
  if (weapon.weaponClass === "bow") {
    return "Arrows";
  }
  if (weapon.weaponClass === "crossbow") {
    return "Bolts";
  }
  if (weapon.weaponClass === "javelin") {
    return "Javelins";
  }
  if (weapon.weaponClass === "thrown") {
    return "Thrown";
  }
  return "Ammo";
}

export function outOfAmmoMessage(weapon: ItemDefinition | null | undefined): string {
  if (weapon?.weaponClass === "bow") {
    return "Out of arrows.";
  }
  if (weapon?.weaponClass === "crossbow") {
    return "Out of bolts.";
  }
  if (weapon?.weaponClass === "javelin") {
    return "Out of javelins.";
  }
  if (weapon?.weaponClass === "thrown") {
    return "Out of thrown weapons.";
  }
  return "Out of ammo.";
}

export function weaponNeedsAmmo(weapon: ItemDefinition | null | undefined): boolean {
  if (!weapon?.weaponClass) {
    return false;
  }
  return (
    weapon.weaponClass === "bow" ||
    weapon.weaponClass === "crossbow" ||
    weapon.weaponClass === "javelin" ||
    weapon.weaponClass === "thrown"
  );
}

export function ammoItemIdForWeapon(
  weapon: ItemDefinition | null | undefined,
  catalog: ItemCatalog,
): string | null {
  if (!weapon) {
    return null;
  }
  if (weapon.weaponClass === "bow") {
    return ammoItemForType(catalog, "arrow")?.id ?? null;
  }
  if (weapon.weaponClass === "crossbow") {
    return ammoItemForType(catalog, "bolt")?.id ?? null;
  }
  if (weapon.weaponClass === "javelin" || weapon.weaponClass === "thrown") {
    return weapon.id;
  }
  return null;
}

export function getAmmoStatus(query: AmmoQuery): AmmoStatus {
  const weaponId = query.equipment.MAIN_HAND;
  const weapon = weaponId ? query.catalog[weaponId] : undefined;
  if (!weaponNeedsAmmo(weapon) || !weapon) {
    return {
      needed: false,
      itemId: null,
      label: "Ammo",
      count: 0,
      source: "none",
    };
  }

  const itemId = ammoItemIdForWeapon(weapon, query.catalog);
  const count = itemId ? countInInventory(query.inventory, itemId) : 0;
  const quiver =
    (weapon.weaponClass === "bow" || weapon.weaponClass === "crossbow") &&
    hasBackQuiver(query.equipment, query.catalog);

  return {
    needed: true,
    itemId,
    label: ammoLabelForWeapon(weapon),
    count,
    source: quiver
      ? "quiver"
      : weapon.weaponClass === "bow" || weapon.weaponClass === "crossbow"
        ? "inventory"
        : "stack",
  };
}

export function consumeAttackAmmo(query: AmmoQuery): AmmoConsumeResult {
  const status = getAmmoStatus(query);
  if (!status.needed) {
    return { ok: true, consumed: false, remaining: 0 };
  }
  if (!status.itemId || status.count <= 0) {
    const weapon = query.equipment.MAIN_HAND
      ? query.catalog[query.equipment.MAIN_HAND]
      : undefined;
    return {
      ok: false,
      consumed: false,
      remaining: 0,
      reason: outOfAmmoMessage(weapon),
    };
  }

  const removed = removeFromInventory(query.inventory, status.itemId, 1);
  if (!removed.ok) {
    const weapon = query.equipment.MAIN_HAND
      ? query.catalog[query.equipment.MAIN_HAND]
      : undefined;
    return {
      ok: false,
      consumed: false,
      remaining: 0,
      reason: outOfAmmoMessage(weapon),
    };
  }

  const remaining = countInInventory(query.inventory, status.itemId);

  let warning: string | undefined;
  if (remaining > 0 && remaining <= AMMO_LOW_THRESHOLD) {
    warning = `Low ${status.label.toLowerCase()}: ${remaining} left.`;
  }

  return {
    ok: true,
    consumed: true,
    remaining,
    warning,
  };
}
