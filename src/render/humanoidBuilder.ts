import * as THREE from "three";
import { beltPackGrantsCapacity } from "../core/slots.ts";
import { TICK_MS } from "../core/ticks.ts";
import type { EquipmentMap, ItemCatalog, WeaponClass } from "../core/types.ts";
import { flatStandard, isFlatShadedMaterial } from "./materials.ts";

export type HumanoidMotion = "idle" | "walk" | "attack";
export type HumanoidOutfit = "mara" | "holt" | "iri" | "sable";

export interface HumanoidPalette {
  cloth: number;
  skin: number;
  accent: number;
  pants?: number;
}

export interface HumanoidRig {
  root: THREE.Group;
  head: THREE.Group;
  torso: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  sockets: {
    head: THREE.Group;
    neck: THREE.Group;
    back: THREE.Group;
    belt: THREE.Group;
    mainHand: THREE.Group;
    offHand: THREE.Group;
  };
  materials: THREE.MeshStandardMaterial[];
  pickMeshes: THREE.Mesh[];
  motion: HumanoidMotion;
  attackStartedAt: number | null;
}

export interface HumanoidEquipmentVisual {
  headMask: boolean;
  neckFilter: boolean;
  back: "quiver" | "pack" | null;
  beltPack: boolean;
  mainHand: WeaponClass | null;
  twoHanded: boolean;
  offHand: boolean;
}

function lambert(color: number): THREE.MeshStandardMaterial {
  return flatStandard(color);
}

function addMesh(
  root: THREE.Object3D,
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  position: [number, number, number],
  rotation?: [number, number, number],
): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(...position);
  if (rotation) {
    mesh.rotation.set(...rotation);
  }
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  root.add(mesh);
  return mesh;
}

function namedGroup(name: string, position: [number, number, number]): THREE.Group {
  const group = new THREE.Group();
  group.name = name;
  group.position.set(...position);
  return group;
}

function collectRig(root: THREE.Group): {
  materials: THREE.MeshStandardMaterial[];
  pickMeshes: THREE.Mesh[];
} {
  const materials: THREE.MeshStandardMaterial[] = [];
  const pickMeshes: THREE.Mesh[] = [];
  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) {
      return;
    }
    pickMeshes.push(object);
    const mats = Array.isArray(object.material) ? object.material : [object.material];
    for (const mat of mats) {
      if (isFlatShadedMaterial(mat) && !materials.includes(mat)) {
        materials.push(mat);
      }
    }
  });
  return { materials, pickMeshes };
}

function clearSocket(socket: THREE.Group): void {
  for (const child of [...socket.children]) {
    socket.remove(child);
    child.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        object.geometry.dispose();
        const mats = Array.isArray(object.material) ? object.material : [object.material];
        for (const mat of mats) {
          mat.dispose();
        }
      }
    });
  }
}

export function readHumanoidEquipmentVisual(
  equipment: EquipmentMap,
  catalog: ItemCatalog,
  ownedItemIds?: ReadonlySet<string>,
): HumanoidEquipmentVisual {
  const head = equipment.HEAD ? catalog[equipment.HEAD] : undefined;
  const neck = equipment.NECK ? catalog[equipment.NECK] : undefined;
  const back = equipment.BACK ? catalog[equipment.BACK] : undefined;
  const belt = equipment.BELT ? catalog[equipment.BELT] : undefined;
  const main = equipment.MAIN_HAND ? catalog[equipment.MAIN_HAND] : undefined;
  const off = equipment.OFF_HAND ? catalog[equipment.OFF_HAND] : undefined;
  const twoHanded = Boolean(main?.twoHanded);
  const beltPackEquipped = Boolean(belt?.beltPack);
  const beltPackOwned = ownedItemIds
    ? beltPackGrantsCapacity(equipment, catalog, ownedItemIds)
    : beltPackEquipped;
  return {
    headMask: Boolean(head?.headMask),
    neckFilter: Boolean(neck?.neckFilter),
    back:
      back?.backAttachment === "BACK_QUIVER"
        ? "quiver"
        : back?.backAttachment === "BACK_PACK_10"
          ? "pack"
          : null,
    beltPack: beltPackOwned && beltPackEquipped,
    mainHand: main?.weaponClass && main.weaponClass !== "firearm" ? main.weaponClass : null,
    twoHanded,
    offHand: Boolean(off) && !twoHanded,
  };
}

function attachWeapon(socket: THREE.Group, weaponClass: WeaponClass, twoHanded: boolean): void {
  const wood = lambert(0x7a5a38);
  const iron = lambert(0x6a6a68);
  const rust = lambert(0x8a4a32);
  if (weaponClass === "bow") {
    addMesh(socket, new THREE.BoxGeometry(0.04, 0.62, 0.04), wood, [0.02, -0.08, 0.08]);
    addMesh(socket, new THREE.BoxGeometry(0.03, 0.5, 0.02), iron, [0.02, -0.08, 0.12]);
    return;
  }
  if (weaponClass === "crossbow") {
    addMesh(socket, new THREE.BoxGeometry(0.08, 0.08, 0.42), wood, [0.02, -0.04, 0.16]);
    addMesh(socket, new THREE.BoxGeometry(0.36, 0.04, 0.04), iron, [0.02, -0.02, 0.28]);
    return;
  }
  if (weaponClass === "javelin") {
    addMesh(socket, new THREE.CylinderGeometry(0.018, 0.018, 0.72, 6), wood, [0.02, -0.02, 0.22], [Math.PI / 2, 0, 0]);
    addMesh(socket, new THREE.ConeGeometry(0.03, 0.1, 5), iron, [0.02, -0.02, 0.58], [Math.PI / 2, 0, 0]);
    return;
  }
  if (weaponClass === "thrown") {
    addMesh(socket, new THREE.BoxGeometry(0.04, 0.04, 0.22), iron, [0.02, -0.04, 0.12]);
    return;
  }
  addMesh(
    socket,
    new THREE.BoxGeometry(twoHanded ? 0.07 : 0.05, twoHanded ? 0.07 : 0.05, 0.42),
    rust,
    [0.02, -0.06, 0.16],
  );
}

function dressOutfit(
  outfit: HumanoidOutfit,
  torso: THREE.Group,
  head: THREE.Group,
  palette: HumanoidPalette,
): void {
  const cloth = lambert(palette.cloth);
  const accent = lambert(palette.accent);
  if (outfit === "mara") {
    addMesh(torso, new THREE.BoxGeometry(0.3, 0.28, 0.06), accent, [0, -0.08, 0.12]);
    addMesh(head, new THREE.BoxGeometry(0.28, 0.08, 0.22), cloth, [0, 0.12, 0]);
    return;
  }
  if (outfit === "holt") {
    addMesh(torso, new THREE.BoxGeometry(0.32, 0.34, 0.08), lambert(0x6a4a30), [0, -0.04, 0.12]);
    addMesh(torso, new THREE.BoxGeometry(0.38, 0.08, 0.22), accent, [0, 0.16, 0]);
    return;
  }
  if (outfit === "iri") {
    addMesh(torso, new THREE.BoxGeometry(0.08, 0.36, 0.18), accent, [-0.2, -0.02, 0]);
    addMesh(torso, new THREE.BoxGeometry(0.08, 0.36, 0.18), accent, [0.2, -0.02, 0]);
    addMesh(head, new THREE.BoxGeometry(0.2, 0.08, 0.16), lambert(0x8fd0c8), [0, 0.02, 0.08]);
    return;
  }
  addMesh(torso, new THREE.BoxGeometry(0.36, 0.22, 0.22), cloth, [0, -0.18, 0]);
  addMesh(head, new THREE.BoxGeometry(0.26, 0.08, 0.24), accent, [0, 0.12, 0]);
}

export function createArticulatedHumanoid(
  palette: HumanoidPalette,
  options?: { hood?: boolean; hunched?: boolean; outfit?: HumanoidOutfit },
): HumanoidRig {
  const root = new THREE.Group();
  root.name = "humanoid";
  const cloth = lambert(palette.cloth);
  const skin = lambert(palette.skin);
  const accent = lambert(palette.accent);
  const pants = lambert(palette.pants ?? palette.cloth);

  const leftLeg = namedGroup("leftLeg", [-0.09, 0.42, 0]);
  const rightLeg = namedGroup("rightLeg", [0.09, 0.42, 0]);
  addMesh(leftLeg, new THREE.BoxGeometry(0.12, 0.42, 0.14), pants, [0, -0.21, 0]);
  addMesh(rightLeg, new THREE.BoxGeometry(0.12, 0.42, 0.14), pants, [0, -0.21, 0]);

  const torso = namedGroup("torso", [0, 0.7, options?.hunched ? 0.04 : 0]);
  if (options?.hunched) {
    torso.rotation.x = 0.28;
  }
  addMesh(torso, new THREE.BoxGeometry(0.34, 0.4, 0.2), cloth, [0, 0, 0]);

  const leftArm = namedGroup("leftArm", [-0.24, 0.14, 0.02]);
  const rightArm = namedGroup("rightArm", [0.24, 0.14, 0.02]);
  addMesh(leftArm, new THREE.BoxGeometry(0.1, 0.36, 0.1), cloth, [0, -0.16, 0]);
  addMesh(rightArm, new THREE.BoxGeometry(0.1, 0.36, 0.1), cloth, [0, -0.16, 0]);

  const head = namedGroup("head", [0, 0.3, 0]);
  if (options?.hood) {
    addMesh(head, new THREE.SphereGeometry(0.16, 7, 5), accent, [0, 0.02, 0.02]);
    addMesh(head, new THREE.ConeGeometry(0.18, 0.22, 6), accent, [0, 0.14, -0.02]);
  } else {
    addMesh(head, new THREE.SphereGeometry(0.13, 7, 5), skin, [0, 0.02, 0]);
  }
  if (options?.outfit) {
    dressOutfit(options.outfit, torso, head, palette);
  }

  const sockets = {
    head: namedGroup("socket_head", [0, 0.04, 0.02]),
    neck: namedGroup("socket_neck", [0, -0.16, 0.1]),
    back: namedGroup("socket_back", [0, 0.02, -0.14]),
    belt: namedGroup("socket_belt", [0.16, -0.16, 0.04]),
    mainHand: namedGroup("socket_mainHand", [0.02, -0.32, 0.04]),
    offHand: namedGroup("socket_offHand", [-0.02, -0.32, 0.04]),
  };

  head.add(sockets.head, sockets.neck);
  torso.add(leftArm, rightArm, head, sockets.back, sockets.belt);
  rightArm.add(sockets.mainHand);
  leftArm.add(sockets.offHand);
  root.add(leftLeg, rightLeg, torso);

  const { materials, pickMeshes } = collectRig(root);
  const rig: HumanoidRig = {
    root,
    head,
    torso,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    sockets,
    materials,
    pickMeshes,
    motion: "idle",
    attackStartedAt: null,
  };
  root.userData.humanoidRig = rig;
  return rig;
}

export function applyHumanoidEquipment(
  rig: HumanoidRig,
  equipment: EquipmentMap,
  catalog: ItemCatalog,
  ownedItemIds?: ReadonlySet<string>,
): void {
  const visual = readHumanoidEquipmentVisual(equipment, catalog, ownedItemIds);
  for (const socket of Object.values(rig.sockets)) {
    clearSocket(socket);
  }

  if (visual.headMask) {
    const mask = lambert(0x5a6a58);
    const lens = lambert(0x8fd0c8);
    addMesh(rig.sockets.head, new THREE.BoxGeometry(0.22, 0.16, 0.18), mask, [0, 0.02, 0.06]);
    addMesh(rig.sockets.head, new THREE.BoxGeometry(0.16, 0.06, 0.04), lens, [0, 0.04, 0.16]);
  }
  if (visual.neckFilter) {
    addMesh(
      rig.sockets.neck,
      new THREE.CylinderGeometry(0.045, 0.045, 0.1, 7),
      lambert(0x8a8478),
      [0, 0, 0.02],
      [Math.PI / 2, 0, 0],
    );
  }
  if (visual.back === "quiver") {
    addMesh(
      rig.sockets.back,
      new THREE.CylinderGeometry(0.04, 0.045, 0.38, 6),
      lambert(0x8a7048),
      [0.08, 0.04, -0.02],
    );
    addMesh(rig.sockets.back, new THREE.BoxGeometry(0.04, 0.16, 0.04), lambert(0x6a5340), [0.08, 0.26, -0.02]);
  } else if (visual.back === "pack") {
    addMesh(rig.sockets.back, new THREE.BoxGeometry(0.24, 0.28, 0.12), lambert(0x6a5340), [0, 0.02, -0.04]);
  }
  if (visual.beltPack) {
    addMesh(rig.sockets.belt, new THREE.BoxGeometry(0.12, 0.1, 0.08), lambert(0x7a5a38), [0, 0, 0]);
  }
  if (visual.mainHand) {
    attachWeapon(rig.sockets.mainHand, visual.mainHand, visual.twoHanded);
  }
  if (visual.offHand) {
    addMesh(rig.sockets.offHand, new THREE.BoxGeometry(0.16, 0.2, 0.04), lambert(0x8a8478), [0, -0.02, 0.04]);
  }

  const collected = collectRig(rig.root);
  rig.materials = collected.materials;
  rig.pickMeshes = collected.pickMeshes;
}

export function setHumanoidMotion(
  rig: HumanoidRig,
  motion: HumanoidMotion,
  now = performance.now(),
): void {
  rig.motion = motion;
  if (motion === "attack") {
    rig.attackStartedAt = now;
  }
}

export function tickHumanoid(rig: HumanoidRig, now: number): void {
  const phase = (now % TICK_MS) / TICK_MS;
  const wave = Math.sin(phase * Math.PI * 2);
  const attacking =
    rig.motion === "attack" &&
    rig.attackStartedAt !== null &&
    now - rig.attackStartedAt < TICK_MS;

  if (attacking) {
    const swing = Math.sin(((now - (rig.attackStartedAt ?? now)) / TICK_MS) * Math.PI);
    rig.rightArm.rotation.x = -1.15 * swing;
    rig.leftArm.rotation.x = 0.25 * swing;
    rig.torso.rotation.y = 0.18 * swing;
    rig.leftLeg.rotation.x = 0;
    rig.rightLeg.rotation.x = 0;
    return;
  }

  if (rig.motion === "attack") {
    rig.motion = "idle";
    rig.attackStartedAt = null;
  }

  rig.torso.rotation.y = 0;
  if (rig.motion === "walk") {
    rig.leftLeg.rotation.x = wave * 0.55;
    rig.rightLeg.rotation.x = -wave * 0.55;
    rig.leftArm.rotation.x = -wave * 0.4;
    rig.rightArm.rotation.x = wave * 0.4;
    rig.torso.position.y = 0.7 + Math.abs(wave) * 0.03;
    return;
  }

  rig.leftLeg.rotation.x = 0;
  rig.rightLeg.rotation.x = 0;
  rig.leftArm.rotation.x = wave * 0.06;
  rig.rightArm.rotation.x = -wave * 0.06;
  rig.torso.position.y = 0.7 + wave * 0.012;
}

export function humanoidRigFrom(root: THREE.Object3D): HumanoidRig | null {
  const rig = root.userData.humanoidRig as HumanoidRig | undefined;
  return rig ?? null;
}
