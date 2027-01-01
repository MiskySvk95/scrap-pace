import * as THREE from "three";
import { beltPackGrantsCapacity } from "../core/slots.ts";
import { TICK_MS } from "../core/ticks.ts";
import type { EquipmentMap, ItemCatalog, WeaponClass } from "../core/types.ts";
import {
  isFlatShadedMaterial,
  paintedStandard,
  type SurfaceKind,
} from "./materials.ts";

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

function clothMat(
  color: number,
  surface: SurfaceKind = "cloth",
): THREE.MeshStandardMaterial {
  return paintedStandard(color, surface, {
    flatShading: false,
    roughness: 0.96,
    metalness: surface === "rust" ? 0.1 : 0.05,
  });
}

function hardMat(
  color: number,
  surface: SurfaceKind = "metal",
): THREE.MeshStandardMaterial {
  return paintedStandard(color, surface, {
    flatShading: true,
    roughness: surface === "metal" ? 0.78 : 0.9,
    metalness: surface === "metal" ? 0.22 : surface === "rust" ? 0.14 : 0.06,
  });
}

function addMesh(
  root: THREE.Object3D,
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  position: [number, number, number],
  rotation?: [number, number, number],
  scale?: [number, number, number],
): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(...position);
  if (rotation) {
    mesh.rotation.set(...rotation);
  }
  if (scale) {
    mesh.scale.set(...scale);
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

function lathe(
  points: Array<[number, number]>,
  segments = 8,
): THREE.LatheGeometry {
  return new THREE.LatheGeometry(
    points.map(([x, y]) => new THREE.Vector2(x, y)),
    segments,
  );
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
  const wood = hardMat(0x7a5a38, "wood");
  const iron = hardMat(0x6a6a68, "metal");
  const rust = hardMat(0x8a4a32, "rust");
  if (weaponClass === "bow") {
    addMesh(socket, new THREE.CylinderGeometry(0.016, 0.02, 0.62, 6), wood, [0.02, -0.08, 0.08]);
    addMesh(socket, new THREE.CylinderGeometry(0.008, 0.008, 0.5, 5), iron, [0.02, -0.08, 0.12]);
    return;
  }
  if (weaponClass === "crossbow") {
    addMesh(socket, new THREE.CylinderGeometry(0.028, 0.034, 0.42, 6), wood, [0.02, -0.04, 0.16], [Math.PI / 2, 0, 0]);
    addMesh(socket, new THREE.BoxGeometry(0.36, 0.035, 0.035), iron, [0.02, -0.02, 0.28]);
    return;
  }
  if (weaponClass === "javelin") {
    addMesh(socket, new THREE.CylinderGeometry(0.016, 0.02, 0.72, 6), wood, [0.02, -0.02, 0.22], [Math.PI / 2, 0, 0]);
    addMesh(socket, new THREE.ConeGeometry(0.03, 0.1, 5), iron, [0.02, -0.02, 0.58], [Math.PI / 2, 0, 0]);
    return;
  }
  if (weaponClass === "thrown") {
    addMesh(socket, new THREE.CylinderGeometry(0.018, 0.022, 0.22, 5), iron, [0.02, -0.04, 0.12], [Math.PI / 2, 0, 0]);
    return;
  }
  addMesh(
    socket,
    new THREE.CylinderGeometry(
      twoHanded ? 0.028 : 0.022,
      twoHanded ? 0.034 : 0.028,
      0.42,
      6,
    ),
    rust,
    [0.02, -0.06, 0.16],
    [Math.PI / 2, 0, 0],
  );
  addMesh(
    socket,
    new THREE.CylinderGeometry(0.03, 0.03, 0.08, 6),
    clothMat(0x6a5340, "cloth"),
    [0.02, -0.06, 0.02],
    [Math.PI / 2, 0, 0],
  );
}

function dressArm(
  arm: THREE.Group,
  cloth: THREE.Material,
  skin: THREE.Material,
): void {
  addMesh(arm, new THREE.SphereGeometry(0.058, 7, 5), cloth, [0, 0.01, 0]);
  addMesh(arm, new THREE.CylinderGeometry(0.05, 0.042, 0.16, 7), cloth, [0, -0.09, 0]);
  addMesh(arm, new THREE.SphereGeometry(0.042, 6, 5), cloth, [0, -0.18, 0]);
  addMesh(arm, new THREE.CylinderGeometry(0.04, 0.034, 0.13, 7), cloth, [0, -0.255, 0]);
  addMesh(arm, new THREE.SphereGeometry(0.036, 6, 5), skin, [0, -0.335, 0.012], undefined, [1, 0.85, 1.15]);
}

function dressLeg(
  leg: THREE.Group,
  pants: THREE.Material,
  boot: THREE.Material,
  wear: THREE.Material,
): void {
  addMesh(leg, new THREE.SphereGeometry(0.062, 7, 5), pants, [0, 0.01, 0]);
  addMesh(leg, new THREE.CylinderGeometry(0.062, 0.05, 0.2, 7), pants, [0, -0.11, 0]);
  addMesh(leg, new THREE.SphereGeometry(0.048, 6, 5), wear, [0, -0.22, 0.01]);
  addMesh(leg, new THREE.CylinderGeometry(0.046, 0.04, 0.16, 7), pants, [0, -0.31, 0]);
  addMesh(leg, new THREE.CylinderGeometry(0.05, 0.058, 0.08, 7), boot, [0, -0.42, 0.02]);
  addMesh(leg, new THREE.SphereGeometry(0.05, 6, 4), boot, [0, -0.45, 0.05], undefined, [1, 0.55, 1.25]);
}

function dressHead(
  head: THREE.Group,
  skin: THREE.Material,
  accent: THREE.Material,
  cloth: THREE.Material,
  options?: { hood?: boolean; outfit?: HumanoidOutfit },
): void {
  addMesh(head, new THREE.SphereGeometry(0.125, 8, 6), skin, [0, 0.03, 0], undefined, [1, 1.08, 0.96]);
  addMesh(head, new THREE.SphereGeometry(0.038, 6, 4), skin, [0, 0.01, 0.11], undefined, [0.7, 0.55, 0.9]);

  if (options?.hood || options?.outfit === "iri" || options?.outfit === "sable") {
    addMesh(
      head,
      new THREE.SphereGeometry(0.155, 8, 6),
      accent,
      [0, 0.05, -0.01],
      undefined,
      [1.05, 1.02, 1.12],
    );
    addMesh(head, new THREE.ConeGeometry(0.12, 0.16, 6), accent, [0, 0.18, -0.04], [0.25, 0, 0]);
    return;
  }

  if (options?.outfit === "mara") {
    addMesh(
      head,
      new THREE.SphereGeometry(0.138, 8, 5),
      cloth,
      [0, 0.07, -0.01],
      undefined,
      [1.08, 0.72, 1.05],
    );
    addMesh(head, new THREE.CylinderGeometry(0.14, 0.15, 0.05, 8), accent, [0, 0.02, 0]);
    return;
  }

  if (options?.outfit === "holt") {
    addMesh(
      head,
      new THREE.SphereGeometry(0.132, 8, 5),
      clothMat(0x3f3830, "cloth"),
      [0, 0.08, -0.01],
      undefined,
      [1.02, 0.55, 1.02],
    );
    addMesh(head, hardPlate(0.2, 0.04, 0.16), hardMat(0x6a6a68, "metal"), [0, 0.12, 0.02]);
    return;
  }

  addMesh(
    head,
    new THREE.SphereGeometry(0.128, 7, 5),
    clothMat(0x3a322c, "cloth"),
    [0, 0.08, -0.02],
    undefined,
    [1.02, 0.62, 1.04],
  );
}

function hardPlate(width: number, height: number, depth: number): THREE.BoxGeometry {
  return new THREE.BoxGeometry(width, height, depth);
}

function dressOutfit(
  outfit: HumanoidOutfit,
  torso: THREE.Group,
  palette: HumanoidPalette,
): void {
  const cloth = clothMat(palette.cloth);
  const accent = clothMat(palette.accent);
  if (outfit === "mara") {
    addMesh(
      torso,
      lathe(
        [
          [0.2, 0.16],
          [0.24, 0.08],
          [0.22, -0.04],
          [0.18, -0.16],
        ],
        8,
      ),
      accent,
      [0, 0, 0],
    );
    addMesh(torso, new THREE.CylinderGeometry(0.17, 0.19, 0.08, 8), cloth, [0, -0.18, 0]);
    return;
  }
  if (outfit === "holt") {
    addMesh(
      torso,
      lathe(
        [
          [0.15, 0.08],
          [0.17, -0.02],
          [0.16, -0.2],
          [0.14, -0.28],
        ],
        8,
      ),
      clothMat(0x6a4a30, "cloth"),
      [0, 0, 0.02],
    );
    addMesh(torso, hardPlate(0.18, 0.1, 0.04), hardMat(palette.accent, "metal"), [0, 0.1, 0.12]);
    addMesh(torso, new THREE.CylinderGeometry(0.2, 0.18, 0.06, 8), accent, [0, 0.16, 0]);
    return;
  }
  if (outfit === "iri") {
    addMesh(torso, new THREE.CapsuleGeometry(0.055, 0.16, 3, 6), accent, [-0.18, -0.02, 0.02], [0, 0, 0.2]);
    addMesh(
      torso,
      new THREE.SphereGeometry(0.08, 7, 5),
      clothMat(0x3f5a52, "cloth"),
      [0.16, -0.12, 0.08],
      undefined,
      [1.1, 0.85, 0.8],
    );
    addMesh(torso, new THREE.CylinderGeometry(0.035, 0.04, 0.08, 7), hardMat(0x8fd0c8, "metal"), [0.16, -0.04, 0.1]);
    return;
  }
  addMesh(
    torso,
    lathe(
      [
        [0.18, 0.14],
        [0.2, 0.02],
        [0.19, -0.16],
        [0.17, -0.32],
      ],
      8,
    ),
    cloth,
    [0, -0.04, 0],
  );
  addMesh(torso, new THREE.CylinderGeometry(0.16, 0.18, 0.1, 8), accent, [0, -0.28, 0]);
}

export function createArticulatedHumanoid(
  palette: HumanoidPalette,
  options?: { hood?: boolean; hunched?: boolean; outfit?: HumanoidOutfit },
): HumanoidRig {
  const root = new THREE.Group();
  root.name = "humanoid";
  const cloth = clothMat(palette.cloth, "cloth");
  const skin = clothMat(palette.skin, "paint");
  const accent = clothMat(palette.accent, "cloth");
  const pants = clothMat(palette.pants ?? palette.cloth, "cloth");
  const wear = clothMat(0x5a4a38, "cloth");
  const boot = clothMat(0x3f3830, "paint");

  const leftLeg = namedGroup("leftLeg", [-0.085, 0.48, 0]);
  const rightLeg = namedGroup("rightLeg", [0.085, 0.48, 0]);
  dressLeg(leftLeg, pants, boot, wear);
  dressLeg(rightLeg, pants, boot, wear);

  const torso = namedGroup("torso", [0, 0.7, options?.hunched ? 0.04 : 0]);
  if (options?.hunched) {
    torso.rotation.x = 0.28;
  }
  addMesh(
    torso,
    lathe(
      [
        [0.1, 0.2],
        [0.17, 0.14],
        [0.175, 0.04],
        [0.145, -0.08],
        [0.125, -0.18],
        [0.14, -0.22],
      ],
      8,
    ),
    cloth,
    [0, 0, 0],
  );
  addMesh(torso, new THREE.CylinderGeometry(0.15, 0.16, 0.05, 8), wear, [0, -0.16, 0]);
  addMesh(torso, new THREE.SphereGeometry(0.07, 7, 5), cloth, [-0.16, 0.14, 0], undefined, [1.15, 0.8, 0.9]);
  addMesh(torso, new THREE.SphereGeometry(0.07, 7, 5), cloth, [0.16, 0.14, 0], undefined, [1.15, 0.8, 0.9]);

  const leftArm = namedGroup("leftArm", [-0.23, 0.14, 0.02]);
  const rightArm = namedGroup("rightArm", [0.23, 0.14, 0.02]);
  dressArm(leftArm, cloth, skin);
  dressArm(rightArm, cloth, skin);

  const head = namedGroup("head", [0, 0.3, 0]);
  dressHead(head, skin, accent, cloth, options);
  if (options?.outfit) {
    dressOutfit(options.outfit, torso, palette);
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
    const mask = clothMat(0x5a6a58, "cloth");
    const lens = hardMat(0x8fd0c8, "metal");
    const wornPaint = clothMat(0x8a7a52, "dirt");
    addMesh(
      rig.sockets.head,
      new THREE.SphereGeometry(0.11, 8, 6),
      mask,
      [0, 0.0, 0.07],
      undefined,
      [1.05, 0.82, 0.9],
    );
    addMesh(rig.sockets.head, new THREE.CylinderGeometry(0.038, 0.038, 0.03, 8), lens, [-0.04, 0.03, 0.16], [Math.PI / 2, 0, 0]);
    addMesh(rig.sockets.head, new THREE.CylinderGeometry(0.038, 0.038, 0.03, 8), lens, [0.04, 0.03, 0.16], [Math.PI / 2, 0, 0]);
    addMesh(rig.sockets.head, new THREE.SphereGeometry(0.028, 6, 4), wornPaint, [0.07, -0.03, 0.14]);
    addMesh(
      rig.sockets.head,
      new THREE.CylinderGeometry(0.028, 0.032, 0.08, 7),
      hardMat(0x6a6a62, "metal"),
      [0.09, -0.04, 0.08],
      [0.4, 0, 0.8],
    );
  }
  if (visual.neckFilter) {
    addMesh(
      rig.sockets.neck,
      new THREE.CylinderGeometry(0.038, 0.042, 0.12, 8),
      hardMat(0x8a8478, "metal"),
      [0, -0.02, 0.04],
      [Math.PI / 2, 0, 0],
    );
    addMesh(
      rig.sockets.neck,
      new THREE.CylinderGeometry(0.012, 0.012, 0.1, 6),
      clothMat(0x3f3830, "cloth"),
      [0.04, 0.04, 0.02],
      [0.6, 0, 0.4],
    );
  }
  if (visual.back === "quiver") {
    addMesh(
      rig.sockets.back,
      new THREE.CylinderGeometry(0.038, 0.046, 0.38, 7),
      clothMat(0x8a7048, "cloth"),
      [0.08, 0.04, -0.02],
    );
    addMesh(rig.sockets.back, new THREE.CylinderGeometry(0.016, 0.016, 0.16, 5), clothMat(0x6a5340, "wood"), [0.08, 0.26, -0.02]);
  } else if (visual.back === "pack") {
    addMesh(
      rig.sockets.back,
      new THREE.SphereGeometry(0.13, 7, 5),
      clothMat(0x6a5340, "cloth"),
      [0, 0.02, -0.05],
      undefined,
      [1.05, 1.15, 0.7],
    );
    addMesh(
      rig.sockets.back,
      new THREE.SphereGeometry(0.09, 6, 4),
      clothMat(0x8a7a52, "dirt"),
      [0, 0.12, -0.05],
      undefined,
      [1.05, 0.45, 0.75],
    );
    addMesh(rig.sockets.back, new THREE.CapsuleGeometry(0.018, 0.16, 3, 6), clothMat(0x5a4634, "cloth"), [0.08, 0.02, -0.04]);
  }
  if (visual.beltPack) {
    addMesh(
      rig.sockets.belt,
      new THREE.SphereGeometry(0.06, 6, 5),
      clothMat(0x7a5a38, "cloth"),
      [0, 0, 0],
      undefined,
      [1.15, 0.9, 0.8],
    );
  }
  if (visual.mainHand) {
    attachWeapon(rig.sockets.mainHand, visual.mainHand, visual.twoHanded);
  }
  if (visual.offHand) {
    addMesh(
      rig.sockets.offHand,
      hardPlate(0.16, 0.2, 0.035),
      hardMat(0x8a8478, "rust"),
      [0, -0.02, 0.04],
    );
    addMesh(
      rig.sockets.offHand,
      new THREE.CylinderGeometry(0.03, 0.03, 0.04, 6),
      hardMat(0x4a4038, "metal"),
      [0, -0.02, 0.06],
      [Math.PI / 2, 0, 0],
    );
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

export function tickHumanoid(
  rig: HumanoidRig,
  now: number,
  phaseOffset = 0,
): void {
  const phase = ((now + phaseOffset) % TICK_MS) / TICK_MS;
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
