import { describe, expect, it } from "vitest";
import { createCombatState, createCombatTarget } from "./combat.ts";
import {
  GRAVESTONE_DURATION_TICKS,
  KEPT_ITEM_COUNT,
  RECLAIM_FEE_SCRAP,
  applyDeath,
  collectCarriedItems,
  createDeathState,
  reclaimGravestoneForFee,
  retrieveGravestoneItems,
  selectKeptItems,
  tickGravestone,
} from "./death.ts";
import {
  addToInventory,
  countInInventory,
  countInStash,
  createEmptyInventory,
  createEmptyStash,
} from "./stash.ts";
import { emptyEquipment } from "./types.ts";
import { ITEM_CATALOG } from "../data/havenGate.ts";

function starterLoadout() {
  const equipment = emptyEquipment();
  equipment.HEAD = "patched_gas_mask";
  equipment.BODY = "rag_tunic";
  equipment.LEGS = "rag_pants";
  equipment.MAIN_HAND = "pipe_club";
  const inventory = createEmptyInventory();
  addToInventory(inventory, ITEM_CATALOG, "scrap_knife", 1, 28);
  addToInventory(inventory, ITEM_CATALOG, "scrap_shield", 1, 28);
  addToInventory(inventory, ITEM_CATALOG, "BACK_PACK_10", 1, 28);
  addToInventory(inventory, ITEM_CATALOG, "scrap_metal", 8, 28);
  return { equipment, inventory };
}

describe("death and gravestone", () => {
  it("keeps the three highest-value carried items", () => {
    const { equipment, inventory } = starterLoadout();
    const carried = collectCarriedItems(equipment, inventory, ITEM_CATALOG);
    const { kept, lost } = selectKeptItems(carried);
    expect(kept).toHaveLength(KEPT_ITEM_COUNT);
    expect(kept.map((item) => item.itemId)).toEqual([
      "patched_gas_mask",
      "pipe_club",
      "BACK_PACK_10",
    ]);
    expect(lost.some((item) => item.itemId === "scrap_shield")).toBe(true);
  });

  it("spawns a gravestone, respawns combat state, and restores items", () => {
    const { equipment, inventory } = starterLoadout();
    const combat = createCombatState([
      createCombatTarget({
        id: "scav_hound",
        name: "Scav Hound",
        hp: 12,
        attack: 4,
        defence: 2,
        xp: 18,
        attackStyle: "impact",
        attackSpeedTicks: 4,
      }),
    ]);
    combat.playerHp = 0;
    combat.targetId = "scav_hound";
    combat.focus = "impact_brace";
    const death = createDeathState();

    const result = applyDeath({
      death,
      combat,
      equipment,
      inventory,
      catalog: ITEM_CATALOG,
      tile: { x: 22, z: 14 },
    });

    expect(result.kept).toHaveLength(3);
    expect(equipment.HEAD).toBe("patched_gas_mask");
    expect(equipment.MAIN_HAND).toBe("pipe_club");
    expect(equipment.BODY).toBeNull();
    expect(countInInventory(inventory, "BACK_PACK_10")).toBe(1);
    expect(countInInventory(inventory, "scrap_shield")).toBe(0);
    expect(combat.playerHp).toBe(20);
    expect(combat.targetId).toBeNull();
    expect(combat.focus).toBe("off");
    expect(death.gravestone?.tile).toEqual({ x: 22, z: 14 });
    expect(death.gravestone?.remainingTicks).toBe(GRAVESTONE_DURATION_TICKS);
    expect(combat.log.some((line) => line.startsWith("Kept on death:"))).toBe(true);
    expect(combat.log.some((line) => line.startsWith("Gravestone holds:"))).toBe(true);

    const retrieved = retrieveGravestoneItems(
      death,
      inventory,
      ITEM_CATALOG,
      28,
    );
    expect(retrieved.taken.length).toBeGreaterThan(0);
    expect(countInInventory(inventory, "scrap_shield")).toBe(1);
    expect(death.gravestone).toBeNull();
  });

  it("expires the marker timer and allows a scrap-fee reclaim into stash", () => {
    const { equipment, inventory } = starterLoadout();
    const combat = createCombatState([]);
    const death = createDeathState();
    const stash = createEmptyStash();
    applyDeath({
      death,
      combat,
      equipment,
      inventory,
      catalog: ITEM_CATALOG,
      tile: { x: 18, z: 18 },
    });

    death.gravestone!.remainingTicks = 1;
    expect(tickGravestone(death)).toBe(true);
    expect(death.gravestone?.expired).toBe(true);

    addToInventory(inventory, ITEM_CATALOG, "scrap_metal", RECLAIM_FEE_SCRAP, 28);
    const reclaim = reclaimGravestoneForFee(
      death,
      inventory,
      stash,
      ITEM_CATALOG,
    );
    expect(reclaim.ok).toBe(true);
    expect(countInStash(stash, "scrap_shield")).toBe(1);
    expect(death.gravestone).toBeNull();
  });

  it("does not spawn an empty gravestone when nothing is lost", () => {
    const equipment = emptyEquipment();
    equipment.HEAD = "patched_gas_mask";
    equipment.MAIN_HAND = "pipe_club";
    const inventory = createEmptyInventory();
    addToInventory(inventory, ITEM_CATALOG, "wooden_javelin", 5, 28);
    const combat = createCombatState([]);
    const death = createDeathState();
    applyDeath({
      death,
      combat,
      equipment,
      inventory,
      catalog: ITEM_CATALOG,
      tile: { x: 12, z: 16 },
    });
    expect(death.lastKept).toHaveLength(3);
    expect(death.gravestone).toBeNull();
  });
});
