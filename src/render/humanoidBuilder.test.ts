import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { emptyEquipment } from "../core/types.ts";
import { ITEM_CATALOG } from "../data/havenGate.ts";
import {
  applyHumanoidEquipment,
  createArticulatedHumanoid,
  readHumanoidEquipmentVisual,
  tickHumanoid,
} from "./humanoidBuilder.ts";

describe("articulated humanoid equipment", () => {
  it("reads mask, filter, back XOR, belt, and 2H off-hand lock", () => {
    const equipment = emptyEquipment();
    equipment.HEAD = "patched_gas_mask";
    equipment.NECK = "scrap_filter";
    equipment.BACK = "BACK_QUIVER";
    equipment.BELT = "belt_pack";
    equipment.MAIN_HAND = "hunting_bow";
    equipment.OFF_HAND = "scrap_shield";
    const owned = new Set(["belt_pack"]);

    expect(readHumanoidEquipmentVisual(equipment, ITEM_CATALOG, owned)).toEqual({
      headMask: true,
      neckFilter: true,
      back: "quiver",
      beltPack: true,
      mainHand: "bow",
      twoHanded: true,
      offHand: false,
    });

    equipment.BACK = "BACK_PACK_10";
    equipment.MAIN_HAND = "pipe_club";
    equipment.OFF_HAND = "scrap_shield";
    expect(readHumanoidEquipmentVisual(equipment, ITEM_CATALOG, owned)).toMatchObject({
      back: "pack",
      mainHand: "melee",
      twoHanded: false,
      offHand: true,
    });

    expect(
      readHumanoidEquipmentVisual(equipment, ITEM_CATALOG, new Set()),
    ).toMatchObject({
      beltPack: false,
    });
  });

  it("builds named limbs and swaps quiver for pack on the back socket", () => {
    const rig = createArticulatedHumanoid({
      cloth: 0x6f8f72,
      skin: 0xc4a882,
      accent: 0x4d5c48,
    });
    expect(rig.root.getObjectByName("leftArm")).toBeTruthy();
    expect(rig.root.getObjectByName("rightLeg")).toBeTruthy();
    expect(rig.root.getObjectByName("socket_mainHand")).toBeTruthy();

    let sculpted = 0;
    let cubes = 0;
    rig.root.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) {
        return;
      }
      if (object.geometry instanceof THREE.BoxGeometry) {
        cubes += 1;
      }
      if (
        object.geometry instanceof THREE.CapsuleGeometry ||
        object.geometry instanceof THREE.CylinderGeometry ||
        object.geometry instanceof THREE.SphereGeometry ||
        object.geometry instanceof THREE.LatheGeometry
      ) {
        sculpted += 1;
      }
    });
    expect(sculpted).toBeGreaterThan(12);
    expect(cubes).toBe(0);

    const equipment = emptyEquipment();
    equipment.BACK = "BACK_QUIVER";
    applyHumanoidEquipment(rig, equipment, ITEM_CATALOG);
    expect(rig.sockets.back.children.length).toBeGreaterThan(0);
    const quiverCount = rig.sockets.back.children.length;

    equipment.BACK = "BACK_PACK_10";
    applyHumanoidEquipment(rig, equipment, ITEM_CATALOG);
    expect(rig.sockets.back.children.length).toBeGreaterThan(0);
    expect(rig.sockets.back.children.length).not.toBe(quiverCount);

    tickHumanoid(rig, 0);
    tickHumanoid(rig, 300);
    expect(rig.leftLeg.rotation.x).toBe(0);
  });
});
