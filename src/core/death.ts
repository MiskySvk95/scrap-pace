import {
  EQUIP_SLOTS,
  emptyEquipment,
  type EquipmentMap,
  type EquipSlot,
  type ItemCatalog,
  type ItemStack,
} from "./types.ts";
import {
  addToInventory,
  cloneInventory,
  type Inventory,
  type Stash,
} from "./stash.ts";
import type { TileCoord } from "./movement.ts";
import type { CombatState } from "./combat.ts";

export const KEPT_ITEM_COUNT = 3;
export const GRAVESTONE_DURATION_TICKS = 40;
export const RECLAIM_FEE_SCRAP = 4;
export const GRAVESTONE_MARKER_ID = "marker_gravestone";

export interface CarriedItem {
  itemId: string;
  quantity: number;
  source: "equipment" | "inventory";
  slot?: EquipSlot;
  value: number;
}

export interface Gravestone {
  tile: TileCoord;
  items: ItemStack[];
  remainingTicks: number;
  expired: boolean;
  zoneId?: string;
}

export interface DeathState {
  gravestone: Gravestone | null;
  lastKept: ItemStack[];
  lastLost: ItemStack[];
}

export interface DeathApplyResult {
  kept: ItemStack[];
  lost: ItemStack[];
  tile: TileCoord;
}

export function createDeathState(): DeathState {
  return {
    gravestone: null,
    lastKept: [],
    lastLost: [],
  };
}

export function itemUnitValue(catalog: ItemCatalog, itemId: string): number {
  return catalog[itemId]?.value ?? 1;
}

export function stackValue(
  catalog: ItemCatalog,
  itemId: string,
  quantity: number,
): number {
  return itemUnitValue(catalog, itemId) * Math.max(1, quantity);
}

export function collectCarriedItems(
  equipment: EquipmentMap,
  inventory: Inventory,
  catalog: ItemCatalog,
): CarriedItem[] {
  const carried: CarriedItem[] = [];
  for (const slot of EQUIP_SLOTS) {
    const itemId = equipment[slot];
    if (!itemId) {
      continue;
    }
    carried.push({
      itemId,
      quantity: 1,
      source: "equipment",
      slot,
      value: stackValue(catalog, itemId, 1),
    });
  }
  for (const stack of inventory.stacks) {
    carried.push({
      itemId: stack.itemId,
      quantity: stack.quantity,
      source: "inventory",
      value: stackValue(catalog, stack.itemId, stack.quantity),
    });
  }
  return carried;
}

export function selectKeptItems(
  carried: readonly CarriedItem[],
  keepCount = KEPT_ITEM_COUNT,
): { kept: CarriedItem[]; lost: CarriedItem[] } {
  const ranked = [...carried].sort((a, b) => {
    if (b.value !== a.value) {
      return b.value - a.value;
    }
    return a.itemId.localeCompare(b.itemId);
  });
  return {
    kept: ranked.slice(0, keepCount),
    lost: ranked.slice(keepCount),
  };
}

function mergeStacks(stacks: readonly ItemStack[]): ItemStack[] {
  const merged: ItemStack[] = [];
  for (const stack of stacks) {
    const existing = merged.find((entry) => entry.itemId === stack.itemId);
    if (existing) {
      existing.quantity += stack.quantity;
    } else {
      merged.push({ itemId: stack.itemId, quantity: stack.quantity });
    }
  }
  return merged;
}

function toStacks(items: readonly CarriedItem[]): ItemStack[] {
  return mergeStacks(
    items.map((item) => ({ itemId: item.itemId, quantity: item.quantity })),
  );
}

export function applyDeath(options: {
  death: DeathState;
  combat: CombatState;
  equipment: EquipmentMap;
  inventory: Inventory;
  catalog: ItemCatalog;
  tile: TileCoord;
  zoneId?: string;
}): DeathApplyResult {
  const carried = collectCarriedItems(
    options.equipment,
    options.inventory,
    options.catalog,
  );
  const { kept, lost } = selectKeptItems(carried);

  const nextEquipment = emptyEquipment();
  const nextInventory = cloneInventory({ stacks: [] });
  for (const item of kept) {
    if (item.source === "equipment" && item.slot) {
      nextEquipment[item.slot] = item.itemId;
    } else {
      nextInventory.stacks.push({
        itemId: item.itemId,
        quantity: item.quantity,
      });
    }
  }

  for (const slot of EQUIP_SLOTS) {
    options.equipment[slot] = nextEquipment[slot];
  }
  options.inventory.stacks = nextInventory.stacks;

  const lostStacks = toStacks(lost);
  const previous = options.death.gravestone?.items ?? [];
  const graveItems = mergeStacks([...previous, ...lostStacks]);
  options.death.gravestone =
    graveItems.length === 0
      ? null
      : {
          tile: { ...options.tile },
          items: graveItems,
          remainingTicks: GRAVESTONE_DURATION_TICKS,
          expired: false,
          zoneId: options.zoneId,
        };
  options.death.lastKept = toStacks(kept);
  options.death.lastLost = lostStacks;

  options.combat.playerHp = options.combat.playerMaxHp;
  options.combat.targetId = null;
  options.combat.focus = "off";
  options.combat.pendingFocus = null;
  options.combat.specialArmed = false;
  options.combat.playerCooldown = 0;
  options.combat.bleedTicks = 0;
  options.combat.playerDown = false;
  const keptText = formatStackList(options.death.lastKept, options.catalog);
  const lostText = formatStackList(lostStacks, options.catalog);
  options.combat.log = [
    ...options.combat.log.slice(-5),
    graveItems.length === 0
      ? `You died. Kept ${kept.length} item(s); nothing left for a gravestone.`
      : `You died. Kept ${kept.length} item(s); gravestone at ${options.tile.x}, ${options.tile.z}.`,
    `Kept on death: ${keptText}.`,
    `Gravestone holds: ${lostText}.`,
  ];

  return {
    kept: options.death.lastKept,
    lost: lostStacks,
    tile: { ...options.tile },
  };
}

export function tickGravestone(death: DeathState): boolean {
  const grave = death.gravestone;
  if (!grave || grave.expired) {
    return false;
  }
  grave.remainingTicks -= 1;
  if (grave.remainingTicks <= 0) {
    grave.remainingTicks = 0;
    grave.expired = true;
    return true;
  }
  return false;
}

export function retrieveGravestoneItems(
  death: DeathState,
  inventory: Inventory,
  catalog: ItemCatalog,
  capacity: number,
): { taken: ItemStack[]; leftover: ItemStack[]; reason?: string } {
  const grave = death.gravestone;
  if (!grave || grave.expired || grave.items.length === 0) {
    return { taken: [], leftover: [], reason: "No recoverable gravestone." };
  }

  const taken: ItemStack[] = [];
  const leftover: ItemStack[] = [];
  for (const stack of grave.items) {
    const result = addToInventory(
      inventory,
      catalog,
      stack.itemId,
      stack.quantity,
      capacity,
    );
    if (result.ok) {
      taken.push({ ...stack });
    } else {
      leftover.push({ ...stack });
    }
  }

  grave.items = leftover;
  if (leftover.length === 0) {
    death.gravestone = null;
  }
  return {
    taken,
    leftover,
    reason: leftover.length > 0 ? "Inventory full; some items remain." : undefined,
  };
}

function countScrap(inventory: Inventory, stash: Stash): number {
  const inv = inventory.stacks
    .filter((stack) => stack.itemId === "scrap_metal")
    .reduce((sum, stack) => sum + stack.quantity, 0);
  const bank = stash.tabs.materials
    .filter((stack) => stack.itemId === "scrap_metal")
    .reduce((sum, stack) => sum + stack.quantity, 0);
  return inv + bank;
}

function spendScrap(inventory: Inventory, stash: Stash, amount: number): boolean {
  if (countScrap(inventory, stash) < amount) {
    return false;
  }
  let remaining = amount;
  for (let i = inventory.stacks.length - 1; i >= 0 && remaining > 0; i -= 1) {
    const stack = inventory.stacks[i]!;
    if (stack.itemId !== "scrap_metal") {
      continue;
    }
    const used = Math.min(stack.quantity, remaining);
    stack.quantity -= used;
    remaining -= used;
    if (stack.quantity <= 0) {
      inventory.stacks.splice(i, 1);
    }
  }
  for (let i = stash.tabs.materials.length - 1; i >= 0 && remaining > 0; i -= 1) {
    const stack = stash.tabs.materials[i]!;
    if (stack.itemId !== "scrap_metal") {
      continue;
    }
    const used = Math.min(stack.quantity, remaining);
    stack.quantity -= used;
    remaining -= used;
    if (stack.quantity <= 0) {
      stash.tabs.materials.splice(i, 1);
    }
  }
  return remaining === 0;
}

function addStacksToStash(
  stash: Stash,
  catalog: ItemCatalog,
  stacks: readonly ItemStack[],
): void {
  for (const stack of stacks) {
    const tab = catalog[stack.itemId]?.category;
    if (!tab) {
      continue;
    }
    const item = catalog[stack.itemId]!;
    const target = stash.tabs[tab];
    if (item.stackable) {
      const existing = target.find((entry) => entry.itemId === stack.itemId);
      if (existing) {
        existing.quantity += stack.quantity;
      } else {
        target.push({ ...stack });
      }
    } else {
      for (let i = 0; i < stack.quantity; i += 1) {
        target.push({ itemId: stack.itemId, quantity: 1 });
      }
    }
  }
}

export function reclaimGravestoneForFee(
  death: DeathState,
  inventory: Inventory,
  stash: Stash,
  catalog: ItemCatalog,
): { ok: boolean; reason?: string; reclaimed: ItemStack[] } {
  const grave = death.gravestone;
  if (!grave || grave.items.length === 0) {
    return { ok: false, reason: "No gravestone items to reclaim.", reclaimed: [] };
  }
  if (!spendScrap(inventory, stash, RECLAIM_FEE_SCRAP)) {
    return {
      ok: false,
      reason: `Need ${RECLAIM_FEE_SCRAP} scrap metal to reclaim.`,
      reclaimed: [],
    };
  }
  const reclaimed = grave.items.map((stack) => ({ ...stack }));
  addStacksToStash(stash, catalog, reclaimed);
  death.gravestone = null;
  return { ok: true, reclaimed };
}

export function formatStackList(
  stacks: readonly ItemStack[],
  catalog: ItemCatalog,
): string {
  if (stacks.length === 0) {
    return "none";
  }
  return stacks
    .map((stack) => {
      const name = catalog[stack.itemId]?.name ?? stack.itemId;
      return stack.quantity > 1 ? `${name} ×${stack.quantity}` : name;
    })
    .join(", ");
}

export function deathKeepSummary(
  death: DeathState,
  catalog: ItemCatalog,
): { kept: string; lost: string } {
  return {
    kept: formatStackList(death.lastKept, catalog),
    lost: formatStackList(death.lastLost, catalog),
  };
}

export function gravestoneSummary(death: DeathState): string | null {
  const grave = death.gravestone;
  if (!grave) {
    return null;
  }
  if (grave.expired) {
    return `Gravestone expired at ${grave.tile.x}, ${grave.tile.z} · reclaim for ${RECLAIM_FEE_SCRAP} scrap`;
  }
  return `Gravestone ${grave.tile.x}, ${grave.tile.z} · ${grave.remainingTicks} ticks`;
}
