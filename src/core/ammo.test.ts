import { describe, expect, it } from "vitest";
import { ITEM_CATALOG } from "../data/havenGate.ts";
import {
  consumeAttackAmmo,
  getAmmoStatus,
  outOfAmmoMessage,
} from "./ammo.ts";
import { addToInventory, countInInventory, createEmptyInventory } from "./stash.ts";
import { emptyEquipment } from "./types.ts";

describe("ranged and thrown ammo", () => {
  it("counts bow arrows from inventory and prefers the quiver source label", () => {
    const equipment = emptyEquipment();
    equipment.MAIN_HAND = "hunting_bow";
    const inventory = createEmptyInventory();
    addToInventory(inventory, ITEM_CATALOG, "scrap_arrow", 8, 28);

    expect(getAmmoStatus({ equipment, catalog: ITEM_CATALOG, inventory })).toMatchObject({
      needed: true,
      label: "Arrows",
      count: 8,
      source: "inventory",
    });

    equipment.BACK = "BACK_QUIVER";
    expect(getAmmoStatus({ equipment, catalog: ITEM_CATALOG, inventory }).source).toBe(
      "quiver",
    );
  });

  it("consumes one matching shot and warns when ammo runs low", () => {
    const equipment = emptyEquipment();
    equipment.MAIN_HAND = "makeshift_crossbow";
    const inventory = createEmptyInventory();
    addToInventory(inventory, ITEM_CATALOG, "scrap_bolt", 6, 28);

    const first = consumeAttackAmmo({
      equipment,
      catalog: ITEM_CATALOG,
      inventory,
    });
    expect(first.ok).toBe(true);
    expect(first.remaining).toBe(5);
    expect(first.warning).toBe("Low bolts: 5 left.");
    expect(countInInventory(inventory, "scrap_bolt")).toBe(5);
  });

  it("stops javelin attacks at zero and unequips the empty stack", () => {
    const equipment = emptyEquipment();
    equipment.MAIN_HAND = "wooden_javelin";
    const inventory = createEmptyInventory();
    addToInventory(inventory, ITEM_CATALOG, "wooden_javelin", 1, 28);

    const last = consumeAttackAmmo({
      equipment,
      catalog: ITEM_CATALOG,
      inventory,
    });
    expect(last.ok).toBe(true);
    expect(last.remaining).toBe(0);
    expect(equipment.MAIN_HAND).toBe("wooden_javelin");

    const empty = consumeAttackAmmo({
      equipment: { ...equipment, MAIN_HAND: "wooden_javelin" },
      catalog: ITEM_CATALOG,
      inventory,
    });
    expect(empty.ok).toBe(false);
    expect(empty.reason).toBe(outOfAmmoMessage(ITEM_CATALOG.wooden_javelin));
  });
});
