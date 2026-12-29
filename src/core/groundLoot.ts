import type { TileCoord } from "./movement.ts";
import { addToInventory, type Inventory } from "./stash.ts";
import type { ItemCatalog, ItemStack } from "./types.ts";

export const GROUND_LOOT_DESPAWN_TICKS = 120;
export const GROUND_LOOT_MARKER_PREFIX = "loot_";

export interface GroundLootPile {
  id: string;
  tile: TileCoord;
  items: ItemStack[];
  remainingTicks: number;
}

export interface GroundLootState {
  piles: GroundLootPile[];
  nextSerial: number;
}

export function createGroundLootState(): GroundLootState {
  return { piles: [], nextSerial: 1 };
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

export function groundLootLabel(
  pile: GroundLootPile,
  catalog: ItemCatalog,
): string {
  const names = pile.items
    .map((stack) => {
      const name = catalog[stack.itemId]?.name ?? stack.itemId;
      return stack.quantity > 1 ? `${name} ×${stack.quantity}` : name;
    })
    .join(", ");
  const count = pile.items.reduce((sum, stack) => sum + stack.quantity, 0);
  return `Loot ${count}: ${names} (${pile.remainingTicks})`;
}

export function spawnGroundLoot(
  state: GroundLootState,
  tile: TileCoord,
  drops: readonly ItemStack[],
): GroundLootPile | null {
  if (drops.length === 0) {
    return null;
  }
  const existing = state.piles.find(
    (pile) => pile.tile.x === tile.x && pile.tile.z === tile.z,
  );
  if (existing) {
    existing.items = mergeStacks([...existing.items, ...drops]);
    existing.remainingTicks = GROUND_LOOT_DESPAWN_TICKS;
    return existing;
  }
  const pile: GroundLootPile = {
    id: `${GROUND_LOOT_MARKER_PREFIX}${state.nextSerial}`,
    tile: { ...tile },
    items: mergeStacks(drops),
    remainingTicks: GROUND_LOOT_DESPAWN_TICKS,
  };
  state.nextSerial += 1;
  state.piles.push(pile);
  return pile;
}

export function tickGroundLoot(state: GroundLootState): GroundLootPile[] {
  const expired: GroundLootPile[] = [];
  for (const pile of state.piles) {
    pile.remainingTicks -= 1;
  }
  state.piles = state.piles.filter((pile) => {
    if (pile.remainingTicks > 0 && pile.items.length > 0) {
      return true;
    }
    expired.push(pile);
    return false;
  });
  return expired;
}

export function pickupGroundLoot(
  state: GroundLootState,
  pileId: string,
  inventory: Inventory,
  catalog: ItemCatalog,
  capacity: number,
): { taken: ItemStack[]; leftover: ItemStack[]; reason?: string } {
  const pile = state.piles.find((entry) => entry.id === pileId);
  if (!pile) {
    return { taken: [], leftover: [], reason: "No ground loot there." };
  }

  const taken: ItemStack[] = [];
  const leftover: ItemStack[] = [];
  for (const stack of pile.items) {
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

  pile.items = leftover;
  if (leftover.length === 0) {
    state.piles = state.piles.filter((entry) => entry.id !== pileId);
  }

  return {
    taken,
    leftover,
    reason:
      leftover.length > 0
        ? "Inventory full; remaining loot stays on the ground."
        : undefined,
  };
}

export function findGroundLoot(
  state: GroundLootState,
  pileId: string,
): GroundLootPile | undefined {
  return state.piles.find((pile) => pile.id === pileId);
}
