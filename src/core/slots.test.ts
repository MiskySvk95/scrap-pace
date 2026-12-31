import { describe, expect, it } from "vitest";
import { ITEM_CATALOG } from "../data/havenGate.ts";
import {
  BASE_INVENTORY_CAPACITY,
  canEquip,
  computeInventoryCapacity,
  equipItem,
  isSilentWeapon,
  consumeFilterCharge,
  isRadiationProtected,
  shouldConsumeNeckFilter,
  validateEquipment,
} from "./slots.ts";
import { emptyEquipment } from "./types.ts";

const ownedAll = new Set(Object.keys(ITEM_CATALOG));

describe("equipment and slots", () => {
  it("allows silent weapons and rejects firearms", () => {
    expect(isSilentWeapon(ITEM_CATALOG.hunting_bow!)).toBe(true);
    expect(isSilentWeapon(ITEM_CATALOG.makeshift_crossbow!)).toBe(true);
    expect(isSilentWeapon(ITEM_CATALOG.wooden_javelin!)).toBe(true);
    expect(isSilentWeapon(ITEM_CATALOG.scrap_spike!)).toBe(true);
    expect(isSilentWeapon(ITEM_CATALOG.pipe_club!)).toBe(true);
    expect(isSilentWeapon(ITEM_CATALOG.rusted_pistol!)).toBe(false);

    const equipment = emptyEquipment();
    expect(canEquip(ITEM_CATALOG.rusted_pistol!, equipment, ITEM_CATALOG).ok).toBe(
      false,
    );
    expect(canEquip(ITEM_CATALOG.scrap_knife!, equipment, ITEM_CATALOG).ok).toBe(
      true,
    );
  });

  it("lets dual-wield melee occupy the off-hand", () => {
    let equipment = emptyEquipment();
    equipment = equipItem(
      equipment,
      ITEM_CATALOG.scrap_knife!,
      ITEM_CATALOG,
    ).equipment;
    const off = equipItem(
      equipment,
      ITEM_CATALOG.scrap_knife!,
      ITEM_CATALOG,
      "OFF_HAND",
    );
    expect(off.ok).toBe(true);
    expect(off.equipment.OFF_HAND).toBe("scrap_knife");
  });

  it("clears and blocks OFF_HAND when a 2H weapon is equipped", () => {
    let equipment = emptyEquipment();
    equipment = equipItem(
      equipment,
      ITEM_CATALOG.scrap_knife!,
      ITEM_CATALOG,
    ).equipment;
    equipment = equipItem(
      equipment,
      ITEM_CATALOG.scrap_knife!,
      ITEM_CATALOG,
      "OFF_HAND",
    ).equipment;

    const twoHand = equipItem(
      equipment,
      ITEM_CATALOG.hunting_bow!,
      ITEM_CATALOG,
    );
    expect(twoHand.ok).toBe(true);
    expect(twoHand.equipment.MAIN_HAND).toBe("hunting_bow");
    expect(twoHand.equipment.OFF_HAND).toBeNull();
    expect(twoHand.unequipped).toContain("scrap_knife");

    const blocked = canEquip(
      ITEM_CATALOG.scrap_knife!,
      twoHand.equipment,
      ITEM_CATALOG,
      "OFF_HAND",
    );
    expect(blocked.ok).toBe(false);
  });

  it("keeps BACK_QUIVER and BACK_PACK_10 mutually exclusive", () => {
    let equipment = emptyEquipment();
    equipment = equipItem(
      equipment,
      ITEM_CATALOG.BACK_QUIVER!,
      ITEM_CATALOG,
    ).equipment;
    expect(equipment.BACK).toBe("BACK_QUIVER");

    const swapped = equipItem(
      equipment,
      ITEM_CATALOG.BACK_PACK_10!,
      ITEM_CATALOG,
    );
    expect(swapped.ok).toBe(true);
    expect(swapped.equipment.BACK).toBe("BACK_PACK_10");
    expect(swapped.unequipped).toContain("BACK_QUIVER");

    const invalid = emptyEquipment();
    invalid.BACK = "BACK_QUIVER";
    expect(validateEquipment(invalid, ITEM_CATALOG)).toEqual([]);
  });

  it("computes capacity from base 28, pack +10, and owned equipped belt +4", () => {
    const equipment = emptyEquipment();
    expect(
      computeInventoryCapacity(equipment, ITEM_CATALOG, ownedAll),
    ).toBe(BASE_INVENTORY_CAPACITY);

    equipment.BACK = "BACK_PACK_10";
    expect(computeInventoryCapacity(equipment, ITEM_CATALOG, ownedAll)).toBe(38);

    equipment.BELT = "belt_pack";
    expect(computeInventoryCapacity(equipment, ITEM_CATALOG, ownedAll)).toBe(42);

    const notOwned = new Set(["BACK_PACK_10"]);
    expect(computeInventoryCapacity(equipment, ITEM_CATALOG, notOwned)).toBe(38);

    equipment.BELT = null;
    const ownedBeltOnly = new Set(["belt_pack", "BACK_PACK_10"]);
    expect(
      computeInventoryCapacity(equipment, ITEM_CATALOG, ownedBeltOnly),
    ).toBe(38);
  });

  it("consumes a neck filter only with a head mask in irradiated zones", () => {
    const equipment = emptyEquipment();
    equipment.NECK = "scrap_filter";

    expect(
      shouldConsumeNeckFilter({
        equipment,
        catalog: ITEM_CATALOG,
        zoneRadiation: 4,
      }),
    ).toBe(false);

    equipment.HEAD = "patched_gas_mask";
    expect(
      shouldConsumeNeckFilter({
        equipment,
        catalog: ITEM_CATALOG,
        zoneRadiation: 0,
      }),
    ).toBe(false);
    expect(
      shouldConsumeNeckFilter({
        equipment,
        catalog: ITEM_CATALOG,
        zoneRadiation: 3,
      }),
    ).toBe(true);
    expect(
      isRadiationProtected({
        equipment,
        catalog: ITEM_CATALOG,
        zoneRadiation: 3,
        filterCharges: 4,
      }),
    ).toBe(true);
    expect(
      isRadiationProtected({
        equipment,
        catalog: ITEM_CATALOG,
        zoneRadiation: 3,
        filterCharges: 0,
      }),
    ).toBe(false);
    expect(consumeFilterCharge(2)).toBe(1);
  });
});
