import { describe, expect, it } from "vitest";
import { ITEM_CATALOG } from "../data/havenGate.ts";
import { computeInventoryCapacity } from "./slots.ts";
import {
  addToInventory,
  countInInventory,
  countInStash,
  createEmptyInventory,
  createEmptyStash,
  depositAllExceptEquipped,
  transferStashToInventory,
  usedInventorySlots,
  withdrawItem,
} from "./stash.ts";
import { emptyEquipment } from "./types.ts";

describe("stash and inventory", () => {
  it("deposits inventory by tab and leaves equipped gear alone", () => {
    const inventory = createEmptyInventory();
    const stash = createEmptyStash();
    const equipment = emptyEquipment();
    equipment.MAIN_HAND = "pipe_club";
    equipment.HEAD = "patched_gas_mask";

    addToInventory(inventory, ITEM_CATALOG, "scrap_metal", 8, 28);
    addToInventory(inventory, ITEM_CATALOG, "canned_stew", 3, 28);
    addToInventory(inventory, ITEM_CATALOG, "pipe_club", 1, 28);

    const result = depositAllExceptEquipped(
      inventory,
      stash,
      ITEM_CATALOG,
      equipment,
    );

    expect(usedInventorySlots(inventory)).toBe(0);
    expect(countInStash(stash, "scrap_metal", "materials")).toBe(8);
    expect(countInStash(stash, "canned_stew", "consumables")).toBe(3);
    expect(countInStash(stash, "pipe_club", "weapons")).toBe(1);
    expect(equipment.MAIN_HAND).toBe("pipe_club");
    expect(result.skippedEquipped).toEqual(
      expect.arrayContaining(["pipe_club", "patched_gas_mask"]),
    );
  });

  it("rejects withdraws that would exceed inventory capacity", () => {
    const inventory = createEmptyInventory();
    const stash = createEmptyStash();
    const equipment = emptyEquipment();
    const capacity = computeInventoryCapacity(
      equipment,
      ITEM_CATALOG,
      new Set(),
    );

    for (let i = 0; i < capacity; i += 1) {
      addToInventory(inventory, ITEM_CATALOG, "pipe_club", 1, capacity);
    }
    stash.tabs.materials.push({ itemId: "scrap_metal", quantity: 4 });

    const blocked = withdrawItem(
      stash,
      inventory,
      ITEM_CATALOG,
      "materials",
      "scrap_metal",
      4,
      capacity,
    );
    expect(blocked).toEqual({ ok: false, reason: "capacity" });
    expect(countInInventory(inventory, "scrap_metal")).toBe(0);
    expect(countInStash(stash, "scrap_metal")).toBe(4);
  });

  it("withdraws stackables into an existing stack without a free slot", () => {
    const inventory = createEmptyInventory();
    const stash = createEmptyStash();
    addToInventory(inventory, ITEM_CATALOG, "scrap_metal", 2, 1);
    stash.tabs.materials.push({ itemId: "scrap_metal", quantity: 5 });

    const result = transferStashToInventory(
      stash,
      inventory,
      ITEM_CATALOG,
      "scrap_metal",
      5,
      1,
    );
    expect(result.ok).toBe(true);
    expect(countInInventory(inventory, "scrap_metal")).toBe(7);
    expect(usedInventorySlots(inventory)).toBe(1);
  });
});
