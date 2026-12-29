import {
  STASH_TABS,
  type EquipmentMap,
  type ItemCatalog,
  type ItemStack,
  type StashTab,
} from "./types.ts";

export interface Inventory {
  stacks: ItemStack[];
}

export interface Stash {
  tabs: Record<StashTab, ItemStack[]>;
}

export type TransferOk = { ok: true };
export type TransferErr = {
  ok: false;
  reason: "capacity" | "missing" | "invalid" | "unknown_item";
};
export type TransferResult = TransferOk | TransferErr;

export function createEmptyInventory(): Inventory {
  return { stacks: [] };
}

export function createEmptyStash(): Stash {
  return {
    tabs: {
      weapons: [],
      armor: [],
      consumables: [],
      materials: [],
      misc: [],
    },
  };
}

export function usedInventorySlots(inventory: Inventory): number {
  return inventory.stacks.length;
}

export function remainingInventorySlots(
  inventory: Inventory,
  capacity: number,
): number {
  return Math.max(0, capacity - usedInventorySlots(inventory));
}

function cloneStacks(stacks: readonly ItemStack[]): ItemStack[] {
  return stacks.map((stack) => ({ ...stack }));
}

export function cloneInventory(inventory: Inventory): Inventory {
  return { stacks: cloneStacks(inventory.stacks) };
}

export function cloneStash(stash: Stash): Stash {
  const tabs = createEmptyStash().tabs;
  for (const tab of STASH_TABS) {
    tabs[tab] = cloneStacks(stash.tabs[tab]);
  }
  return { tabs };
}

function findStackIndex(stacks: readonly ItemStack[], itemId: string): number {
  return stacks.findIndex((stack) => stack.itemId === itemId);
}

function tabForItem(catalog: ItemCatalog, itemId: string): StashTab | undefined {
  return catalog[itemId]?.category;
}

function slotsNeededForAdd(
  inventory: Inventory,
  catalog: ItemCatalog,
  itemId: string,
  quantity: number,
): number {
  const item = catalog[itemId];
  if (!item || quantity <= 0) {
    return 0;
  }
  if (item.stackable) {
    return findStackIndex(inventory.stacks, itemId) === -1 ? 1 : 0;
  }
  return quantity;
}

export function canAddToInventory(
  inventory: Inventory,
  catalog: ItemCatalog,
  itemId: string,
  quantity: number,
  capacity: number,
): boolean {
  if (!catalog[itemId] || quantity <= 0) {
    return false;
  }
  return (
    usedInventorySlots(inventory) +
      slotsNeededForAdd(inventory, catalog, itemId, quantity) <=
    capacity
  );
}

export function addToInventory(
  inventory: Inventory,
  catalog: ItemCatalog,
  itemId: string,
  quantity: number,
  capacity: number,
): TransferResult {
  if (!Number.isInteger(quantity) || quantity <= 0) {
    return { ok: false, reason: "invalid" };
  }
  const item = catalog[itemId];
  if (!item) {
    return { ok: false, reason: "unknown_item" };
  }
  if (!canAddToInventory(inventory, catalog, itemId, quantity, capacity)) {
    return { ok: false, reason: "capacity" };
  }

  if (item.stackable) {
    const index = findStackIndex(inventory.stacks, itemId);
    if (index === -1) {
      inventory.stacks.push({ itemId, quantity });
    } else {
      inventory.stacks[index] = {
        itemId,
        quantity: inventory.stacks[index]!.quantity + quantity,
      };
    }
    return { ok: true };
  }

  for (let i = 0; i < quantity; i += 1) {
    inventory.stacks.push({ itemId, quantity: 1 });
  }
  return { ok: true };
}

export function removeFromInventory(
  inventory: Inventory,
  itemId: string,
  quantity: number,
): TransferResult {
  if (!Number.isInteger(quantity) || quantity <= 0) {
    return { ok: false, reason: "invalid" };
  }

  let remaining = quantity;
  for (let i = inventory.stacks.length - 1; i >= 0 && remaining > 0; i -= 1) {
    const stack = inventory.stacks[i]!;
    if (stack.itemId !== itemId) {
      continue;
    }
    if (stack.quantity > remaining) {
      stack.quantity -= remaining;
      remaining = 0;
    } else {
      remaining -= stack.quantity;
      inventory.stacks.splice(i, 1);
    }
  }

  if (remaining > 0) {
    return { ok: false, reason: "missing" };
  }
  return { ok: true };
}

export function countInInventory(inventory: Inventory, itemId: string): number {
  return inventory.stacks
    .filter((stack) => stack.itemId === itemId)
    .reduce((sum, stack) => sum + stack.quantity, 0);
}

export function countInStash(stash: Stash, itemId: string, tab?: StashTab): number {
  const tabs = tab ? [tab] : STASH_TABS;
  return tabs.reduce((sum, current) => {
    return (
      sum +
      stash.tabs[current]
        .filter((stack) => stack.itemId === itemId)
        .reduce((inner, stack) => inner + stack.quantity, 0)
    );
  }, 0);
}

function addToStashTab(
  stash: Stash,
  catalog: ItemCatalog,
  itemId: string,
  quantity: number,
): TransferResult {
  const item = catalog[itemId];
  const tab = tabForItem(catalog, itemId);
  if (!item || !tab) {
    return { ok: false, reason: "unknown_item" };
  }

  const stacks = stash.tabs[tab];
  if (item.stackable) {
    const index = findStackIndex(stacks, itemId);
    if (index === -1) {
      stacks.push({ itemId, quantity });
    } else {
      stacks[index] = {
        itemId,
        quantity: stacks[index]!.quantity + quantity,
      };
    }
    return { ok: true };
  }

  for (let i = 0; i < quantity; i += 1) {
    stacks.push({ itemId, quantity: 1 });
  }
  return { ok: true };
}

function removeFromStashTab(
  stash: Stash,
  tab: StashTab,
  itemId: string,
  quantity: number,
): TransferResult {
  const stacks = stash.tabs[tab];
  let remaining = quantity;
  for (let i = stacks.length - 1; i >= 0 && remaining > 0; i -= 1) {
    const stack = stacks[i]!;
    if (stack.itemId !== itemId) {
      continue;
    }
    if (stack.quantity > remaining) {
      stack.quantity -= remaining;
      remaining = 0;
    } else {
      remaining -= stack.quantity;
      stacks.splice(i, 1);
    }
  }
  if (remaining > 0) {
    return { ok: false, reason: "missing" };
  }
  return { ok: true };
}

export function depositItem(
  inventory: Inventory,
  stash: Stash,
  catalog: ItemCatalog,
  itemId: string,
  quantity: number,
): TransferResult {
  const removed = removeFromInventory(inventory, itemId, quantity);
  if (!removed.ok) {
    return removed;
  }
  const added = addToStashTab(stash, catalog, itemId, quantity);
  if (!added.ok) {
    addToInventory(inventory, catalog, itemId, quantity, Number.POSITIVE_INFINITY);
    return added;
  }
  return { ok: true };
}

/**
 * Deposit every inventory stack into the global stash.
 * Equipped gear is left untouched because it is not stored in inventory.
 */
export function depositAllExceptEquipped(
  inventory: Inventory,
  stash: Stash,
  catalog: ItemCatalog,
  equipment: EquipmentMap,
): { deposited: ItemStack[]; skippedEquipped: string[] } {
  const skippedEquipped = Object.values(equipment).filter(
    (itemId): itemId is string => itemId !== null,
  );
  const deposited: ItemStack[] = [];

  const snapshot = cloneStacks(inventory.stacks);
  for (const stack of snapshot) {
    const result = depositItem(
      inventory,
      stash,
      catalog,
      stack.itemId,
      stack.quantity,
    );
    if (result.ok) {
      deposited.push({ ...stack });
    }
  }

  return { deposited, skippedEquipped };
}

export function withdrawItem(
  stash: Stash,
  inventory: Inventory,
  catalog: ItemCatalog,
  tab: StashTab,
  itemId: string,
  quantity: number,
  capacity: number,
): TransferResult {
  if (!Number.isInteger(quantity) || quantity <= 0) {
    return { ok: false, reason: "invalid" };
  }
  if (!catalog[itemId]) {
    return { ok: false, reason: "unknown_item" };
  }
  if (countInStash(stash, itemId, tab) < quantity) {
    return { ok: false, reason: "missing" };
  }
  if (!canAddToInventory(inventory, catalog, itemId, quantity, capacity)) {
    return { ok: false, reason: "capacity" };
  }

  const removed = removeFromStashTab(stash, tab, itemId, quantity);
  if (!removed.ok) {
    return removed;
  }
  return addToInventory(inventory, catalog, itemId, quantity, capacity);
}

export function transferInventoryToStash(
  inventory: Inventory,
  stash: Stash,
  catalog: ItemCatalog,
  itemId: string,
  quantity: number,
): TransferResult {
  return depositItem(inventory, stash, catalog, itemId, quantity);
}

export function transferStashToInventory(
  stash: Stash,
  inventory: Inventory,
  catalog: ItemCatalog,
  itemId: string,
  quantity: number,
  capacity: number,
): TransferResult {
  const tab = tabForItem(catalog, itemId);
  if (!tab) {
    return { ok: false, reason: "unknown_item" };
  }
  return withdrawItem(stash, inventory, catalog, tab, itemId, quantity, capacity);
}

export interface LootGrantResult {
  added: ItemStack[];
  overflow: ItemStack[];
}

/** Add kill loot to inventory, leaving any capacity overflow unclaimed. */
export function grantLootToInventory(
  inventory: Inventory,
  catalog: ItemCatalog,
  drops: readonly ItemStack[],
  capacity: number,
): LootGrantResult {
  const added: ItemStack[] = [];
  const overflow: ItemStack[] = [];
  for (const drop of drops) {
    const result = addToInventory(
      inventory,
      catalog,
      drop.itemId,
      drop.quantity,
      capacity,
    );
    if (result.ok) {
      added.push({ ...drop });
    } else {
      overflow.push({ ...drop });
    }
  }
  return { added, overflow };
}
