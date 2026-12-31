import { describe, expect, it } from "vitest";
import {
  createCombatState,
  createCombatTarget,
  engageTarget,
} from "./combat.ts";
import { assignContract, createContractingState } from "./contracting.ts";
import { createDeathState } from "./death.ts";
import { createGroundLootState } from "./groundLoot.ts";
import { computeInventoryCapacity } from "./slots.ts";
import {
  addToInventory,
  countInInventory,
  createEmptyInventory,
} from "./stash.ts";
import { tickWorld } from "./ticks.ts";
import { emptyEquipment } from "./types.ts";
import { ITEM_CATALOG, KILL_LOOT_TABLE } from "../data/havenGate.ts";

function alwaysHit(): number {
  return 0;
}

describe("world tick rewards and death", () => {
  it("spawns scav hound ground loot and contract progress on kill", () => {
    const equipment = emptyEquipment();
    equipment.MAIN_HAND = "pipe_club";
    const inventory = createEmptyInventory();
    const combat = createCombatState([
      createCombatTarget({
        id: "scav_hound",
        name: "Scav Hound",
        hp: 1,
        attack: 0,
        defence: 0,
        xp: 18,
        attackStyle: "impact",
        attackSpeedTicks: 4,
      }),
    ]);
    engageTarget(combat, "scav_hound");
    const contracting = createContractingState();
    assignContract(contracting, () => 0);

    const result = tickWorld({
      combat,
      combatTick: {
        equipment,
        catalog: ITEM_CATALOG,
        zoneRadiation: 0,
        rng: alwaysHit,
      },
      contracting,
      death: createDeathState(),
      inventory,
      equipment,
      catalog: ITEM_CATALOG,
      ownedItemIds: new Set(["pipe_club"]),
      playerTile: { x: 21, z: 14 },
      lootTable: KILL_LOOT_TABLE,
      lootTiles: { scav_hound: { x: 22, z: 14 } },
      groundLoot: createGroundLootState(),
    });

    expect(result.kills).toEqual(["scav_hound"]);
    expect(countInInventory(inventory, "hound_pelt")).toBe(0);
    expect(result.groundLootSpawned).toHaveLength(1);
    expect(contracting.active?.progress).toBe(1);
  });

  it("still drops ground loot when inventory is full", () => {
    const equipment = emptyEquipment();
    equipment.MAIN_HAND = "pipe_club";
    const inventory = createEmptyInventory();
    const capacity = computeInventoryCapacity(equipment, ITEM_CATALOG, new Set());
    for (let i = 0; i < capacity; i += 1) {
      addToInventory(inventory, ITEM_CATALOG, "pipe_club", 1, capacity);
    }
    const combat = createCombatState([
      createCombatTarget({
        id: "scav_hound",
        name: "Scav Hound",
        hp: 1,
        attack: 0,
        defence: 0,
        xp: 18,
        attackStyle: "impact",
        attackSpeedTicks: 4,
      }),
    ]);
    engageTarget(combat, "scav_hound");
    const groundLoot = createGroundLootState();

    const result = tickWorld({
      combat,
      combatTick: {
        equipment,
        catalog: ITEM_CATALOG,
        zoneRadiation: 0,
        rng: alwaysHit,
      },
      contracting: createContractingState(),
      death: createDeathState(),
      inventory,
      equipment,
      catalog: ITEM_CATALOG,
      ownedItemIds: new Set(["pipe_club"]),
      playerTile: { x: 21, z: 14 },
      lootTable: KILL_LOOT_TABLE,
      lootTiles: { scav_hound: { x: 22, z: 14 } },
      groundLoot,
    });

    expect(result.groundLootSpawned).toHaveLength(1);
    expect(groundLoot.piles[0]?.tile).toEqual({ x: 22, z: 14 });
    expect(result.log.some((line) => line.includes("Ground loot"))).toBe(true);
  });

  it("applies death during the world tick and leaves a gravestone", () => {
    const equipment = emptyEquipment();
    equipment.HEAD = "patched_gas_mask";
    equipment.MAIN_HAND = "pipe_club";
    equipment.BODY = "rag_tunic";
    const inventory = createEmptyInventory();
    addToInventory(inventory, ITEM_CATALOG, "scrap_shield", 1, 28);
    const combat = createCombatState([]);
    combat.playerHp = 0;
    combat.playerDown = true;
    const death = createDeathState();

    const result = tickWorld({
      combat,
      combatTick: {
        equipment,
        catalog: ITEM_CATALOG,
        zoneRadiation: 0,
      },
      contracting: createContractingState(),
      death,
      inventory,
      equipment,
      catalog: ITEM_CATALOG,
      ownedItemIds: new Set(["patched_gas_mask", "pipe_club", "rag_tunic"]),
      playerTile: { x: 19, z: 19 },
      lootTable: KILL_LOOT_TABLE,
      lootTiles: {},
      groundLoot: createGroundLootState(),
    });

    expect(result.died).toBe(true);
    expect(combat.playerHp).toBe(20);
    expect(combat.focus).toBe("off");
    expect(death.gravestone?.tile).toEqual({ x: 19, z: 19 });
    expect(death.lastKept).toHaveLength(3);
  });

  it("drains filter charges in radiation and burns when unprotected", () => {
    const equipment = emptyEquipment();
    equipment.HEAD = "patched_gas_mask";
    equipment.NECK = "scrap_filter";
    const inventory = createEmptyInventory();
    const combat = createCombatState([]);
    const radiation = { filterCharges: 2 };

    tickWorld({
      combat,
      combatTick: {
        equipment,
        catalog: ITEM_CATALOG,
        zoneRadiation: 2,
      },
      contracting: createContractingState(),
      death: createDeathState(),
      inventory,
      equipment,
      catalog: ITEM_CATALOG,
      ownedItemIds: new Set(["patched_gas_mask", "scrap_filter"]),
      playerTile: { x: 4, z: 16 },
      lootTable: KILL_LOOT_TABLE,
      lootTiles: {},
      groundLoot: createGroundLootState(),
      radiation,
      zoneId: "rustyard",
    });
    expect(combat.playerHp).toBe(20);
    expect(radiation.filterCharges).toBe(1);

    equipment.NECK = null;
    tickWorld({
      combat,
      combatTick: {
        equipment,
        catalog: ITEM_CATALOG,
        zoneRadiation: 2,
      },
      contracting: createContractingState(),
      death: createDeathState(),
      inventory,
      equipment,
      catalog: ITEM_CATALOG,
      ownedItemIds: new Set(["patched_gas_mask"]),
      playerTile: { x: 4, z: 16 },
      lootTable: KILL_LOOT_TABLE,
      lootTiles: {},
      groundLoot: createGroundLootState(),
      radiation,
      zoneId: "rustyard",
    });
    expect(combat.playerHp).toBe(18);
  });
});
