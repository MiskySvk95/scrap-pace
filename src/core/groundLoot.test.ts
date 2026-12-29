import { describe, expect, it } from "vitest";
import {
  GROUND_LOOT_DESPAWN_TICKS,
  createGroundLootState,
  pickupGroundLoot,
  spawnGroundLoot,
  tickGroundLoot,
} from "./groundLoot.ts";
import { computeInventoryCapacity } from "./slots.ts";
import {
  addToInventory,
  countInInventory,
  createEmptyInventory,
} from "./stash.ts";
import { emptyEquipment } from "./types.ts";
import { ITEM_CATALOG } from "../data/havenGate.ts";

describe("ground loot", () => {
  it("spawns a timed pile and merges later drops on the same tile", () => {
    const state = createGroundLootState();
    const first = spawnGroundLoot(state, { x: 22, z: 14 }, [
      { itemId: "hound_pelt", quantity: 1 },
      { itemId: "scrap_metal", quantity: 2 },
    ]);
    expect(first?.remainingTicks).toBe(GROUND_LOOT_DESPAWN_TICKS);
    spawnGroundLoot(state, { x: 22, z: 14 }, [
      { itemId: "scrap_metal", quantity: 1 },
    ]);
    expect(state.piles).toHaveLength(1);
    expect(state.piles[0]?.items.find((stack) => stack.itemId === "scrap_metal")?.quantity).toBe(3);
  });

  it("picks up what fits and leaves the rest when inventory is full", () => {
    const state = createGroundLootState();
    spawnGroundLoot(state, { x: 22, z: 14 }, [
      { itemId: "hound_pelt", quantity: 1 },
      { itemId: "scrap_metal", quantity: 2 },
    ]);
    const inventory = createEmptyInventory();
    const equipment = emptyEquipment();
    const capacity = computeInventoryCapacity(equipment, ITEM_CATALOG, new Set());
    for (let i = 0; i < capacity; i += 1) {
      addToInventory(inventory, ITEM_CATALOG, "pipe_club", 1, capacity);
    }

    const blocked = pickupGroundLoot(
      state,
      state.piles[0]!.id,
      inventory,
      ITEM_CATALOG,
      capacity,
    );
    expect(blocked.taken).toHaveLength(0);
    expect(blocked.leftover.length).toBeGreaterThan(0);
    expect(state.piles).toHaveLength(1);

    inventory.stacks = [];
    const taken = pickupGroundLoot(
      state,
      state.piles[0]!.id,
      inventory,
      ITEM_CATALOG,
      capacity,
    );
    expect(taken.taken.length).toBeGreaterThan(0);
    expect(countInInventory(inventory, "hound_pelt")).toBe(1);
    expect(state.piles).toHaveLength(0);
  });

  it("despawns piles when the tick timer runs out", () => {
    const state = createGroundLootState();
    spawnGroundLoot(state, { x: 22, z: 20 }, [
      { itemId: "scav_tag", quantity: 1 },
    ]);
    state.piles[0]!.remainingTicks = 1;
    const expired = tickGroundLoot(state);
    expect(expired).toHaveLength(1);
    expect(state.piles).toHaveLength(0);
  });
});
