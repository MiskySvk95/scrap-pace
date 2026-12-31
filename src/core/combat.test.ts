import { describe, expect, it } from "vitest";
import {
  SPECIAL_COST,
  createCombatState,
  createCombatTarget,
  consumeRecentFx,
  engageTarget,
  mitigateIncoming,
  requestTacticalFocus,
  tickCombat,
  toggleSpecialAttack,
} from "./combat.ts";
import { resolveCombatLoadout } from "./slots.ts";
import { addToInventory, countInInventory, createEmptyInventory } from "./stash.ts";
import { TickEngine } from "./ticks.ts";
import { emptyEquipment } from "./types.ts";
import { ITEM_CATALOG } from "../data/havenGate.ts";
import { levelForXp, xpForLevel } from "./xp.ts";

function alwaysHit(): number {
  return 0;
}

function dummyTarget() {
  return createCombatTarget({
    id: "scrap_dummy",
    name: "Scrap Dummy",
    hp: 4,
    attack: 3,
    defence: 1,
    xp: 18,
    attackStyle: "impact",
    attackSpeedTicks: 4,
  });
}

describe("tick combat", () => {
  it("resolves silent loadouts and rejects 2H with an off-hand", () => {
    const melee = emptyEquipment();
    melee.MAIN_HAND = "pipe_club";
    expect(resolveCombatLoadout(melee, ITEM_CATALOG).ok).toBe(true);
    expect(resolveCombatLoadout(melee, ITEM_CATALOG).attackSpeedTicks).toBe(4);

    const dual = emptyEquipment();
    dual.MAIN_HAND = "scrap_knife";
    dual.OFF_HAND = "scrap_knife";
    expect(resolveCombatLoadout(dual, ITEM_CATALOG).dualWield).toBe(true);

    const blocked = emptyEquipment();
    blocked.MAIN_HAND = "hunting_bow";
    blocked.OFF_HAND = "scrap_shield";
    expect(resolveCombatLoadout(blocked, ITEM_CATALOG).ok).toBe(false);
  });

  it("attacks on weapon cooldown ticks and awards XP on kill", () => {
    const equipment = emptyEquipment();
    equipment.MAIN_HAND = "pipe_club";
    const state = createCombatState([dummyTarget()]);
    engageTarget(state, "scrap_dummy");

    const engine = new TickEngine();
    engine.subscribe(() => {
      tickCombat(state, {
        equipment,
        catalog: ITEM_CATALOG,
        zoneRadiation: 0,
        rng: alwaysHit,
      });
    });

    engine.stepMany(16);
    expect(state.targets.scrap_dummy?.hp).toBe(0);
    expect(state.playerXp).toBe(18);
    expect(levelForXp(state.playerXp)).toBe(1);
    expect(state.playerXp).toBeGreaterThanOrEqual(xpForLevel(1));
  });

  it("arms specials only with enough bar and applies focus on the next tick", () => {
    const equipment = emptyEquipment();
    equipment.MAIN_HAND = "hunting_bow";
    const state = createCombatState([dummyTarget()]);
    expect(toggleSpecialAttack(state, equipment, ITEM_CATALOG).ok).toBe(false);

    state.specialBar = SPECIAL_COST;
    expect(toggleSpecialAttack(state, equipment, ITEM_CATALOG).ok).toBe(true);
    expect(state.specialArmed).toBe(true);

    requestTacticalFocus(state, "impact_brace");
    expect(state.focus).toBe("off");
    tickCombat(state, {
      equipment,
      catalog: ITEM_CATALOG,
      zoneRadiation: 0,
      rng: alwaysHit,
    });
    expect(state.focus).toBe("impact_brace");
    expect(mitigateIncoming(10, "impact", "impact_brace")).toBe(4);
    expect(mitigateIncoming(10, "projectile", "projectile_guard")).toBe(4);
    expect(mitigateIncoming(3, "radiation", "breath_stabilizer")).toBe(0);
  });

  it("lets a training dummy deal no damage and respawns defeated targets", () => {
    const equipment = emptyEquipment();
    equipment.MAIN_HAND = "pipe_club";
    const dummy = createCombatTarget({
      id: "scrap_dummy",
      name: "Scrap Dummy",
      hp: 2,
      attack: 0,
      defence: 0,
      xp: 12,
      attackStyle: "impact",
      attackSpeedTicks: 5,
    });
    const state = createCombatState([dummy]);
    engageTarget(state, "scrap_dummy");

    tickCombat(state, {
      equipment,
      catalog: ITEM_CATALOG,
      zoneRadiation: 0,
      rng: alwaysHit,
    });
    expect(state.playerHp).toBe(20);

    state.targets.scrap_dummy!.hp = 0;
    state.targets.scrap_dummy!.respawnIn = 2;
    tickCombat(state, {
      equipment,
      catalog: ITEM_CATALOG,
      zoneRadiation: 0,
      rng: alwaysHit,
    });
    expect(state.targets.scrap_dummy?.hp).toBe(0);
    tickCombat(state, {
      equipment,
      catalog: ITEM_CATALOG,
      zoneRadiation: 0,
      rng: alwaysHit,
    });
    expect(state.targets.scrap_dummy?.hp).toBe(2);
    expect(state.log.at(-1)).toBe("Scrap Dummy respawned.");
  });

  it("consumes bow ammo on attack ticks and stops when arrows run out", () => {
    const equipment = emptyEquipment();
    equipment.MAIN_HAND = "hunting_bow";
    const inventory = createEmptyInventory();
    addToInventory(inventory, ITEM_CATALOG, "scrap_arrow", 1, 28);
    const dummy = createCombatTarget({
      id: "scrap_dummy",
      name: "Scrap Dummy",
      hp: 48,
      attack: 0,
      defence: 0,
      xp: 12,
      attackStyle: "impact",
      attackSpeedTicks: 5,
    });
    const state = createCombatState([dummy]);
    engageTarget(state, "scrap_dummy");

    tickCombat(state, {
      equipment,
      catalog: ITEM_CATALOG,
      zoneRadiation: 0,
      inventory,
      rng: alwaysHit,
    });
    expect(countInInventory(inventory, "scrap_arrow")).toBe(0);
    expect(state.targets.scrap_dummy?.hp).toBeLessThan(48);
    expect(state.targetId).toBeNull();
    expect(state.log).toContain("Out of arrows.");

    const hpAfterLastShot = state.targets.scrap_dummy?.hp ?? 0;
    tickCombat(state, {
      equipment,
      catalog: ITEM_CATALOG,
      zoneRadiation: 0,
      inventory,
      rng: alwaysHit,
    });
    expect(state.targets.scrap_dummy?.hp).toBe(hpAfterLastShot);
  });

  it("records ranged hit feedback without changing ammo or damage", () => {
    const equipment = emptyEquipment();
    equipment.MAIN_HAND = "hunting_bow";
    const inventory = createEmptyInventory();
    addToInventory(inventory, ITEM_CATALOG, "scrap_arrow", 2, 28);
    const dummy = createCombatTarget({
      id: "scrap_dummy",
      name: "Scrap Dummy",
      hp: 48,
      attack: 0,
      defence: 0,
      xp: 12,
      attackStyle: "impact",
      attackSpeedTicks: 5,
    });
    const state = createCombatState([dummy]);
    engageTarget(state, "scrap_dummy");

    tickCombat(state, {
      equipment,
      catalog: ITEM_CATALOG,
      zoneRadiation: 0,
      inventory,
      rng: alwaysHit,
    });

    expect(countInInventory(inventory, "scrap_arrow")).toBe(1);
    expect(state.recentFx).toHaveLength(1);
    expect(state.recentFx[0]).toMatchObject({
      source: "player",
      targetId: "scrap_dummy",
      weaponClass: "bow",
      hit: true,
    });
    expect(state.recentFx[0]?.damage).toBeGreaterThan(0);
    const consumed = consumeRecentFx(state);
    expect(consumed).toHaveLength(1);
    expect(state.recentFx).toHaveLength(0);
    expect(countInInventory(inventory, "scrap_arrow")).toBe(1);
  });
});
