import * as THREE from "three";
import {
  createArticulatedHumanoid,
  type HumanoidRig,
} from "./humanoidBuilder.ts";
import {
  isFlatShadedMaterial,
  paintedStandard,
  type SurfaceKind,
} from "./materials.ts";

export type PlaceholderKind =
  | "player"
  | "stash"
  | "mara"
  | "holt"
  | "iri"
  | "sable"
  | "dummy"
  | "hound"
  | "penhound"
  | "penjackal"
  | "penbeast"
  | "scavenger"
  | "stalker"
  | "thrower"
  | "gate"
  | "gravestone"
  | "loot"
  | "generic";

export interface PlaceholderResult {
  root: THREE.Group;
  materials: THREE.MeshStandardMaterial[];
  pickMeshes: THREE.Mesh[];
  labelHeight: number;
}

function lambert(
  color: number,
  extras?: THREE.MeshStandardMaterialParameters & { surface?: SurfaceKind },
): THREE.MeshStandardMaterial {
  const { surface = "paint", ...params } = extras ?? {};
  return paintedStandard(color, surface, params);
}

function addMesh(
  root: THREE.Group,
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

function collect(root: THREE.Group): {
  materials: THREE.MeshStandardMaterial[];
  pickMeshes: THREE.Mesh[];
} {
  const materials: THREE.MeshStandardMaterial[] = [];
  const pickMeshes: THREE.Mesh[] = [];
  root.traverse((object) => {
    if (object instanceof THREE.Mesh) {
      pickMeshes.push(object);
      const mats = Array.isArray(object.material) ? object.material : [object.material];
      for (const mat of mats) {
        if (isFlatShadedMaterial(mat) && !materials.includes(mat)) {
          materials.push(mat);
        }
      }
    }
  });
  return { materials, pickMeshes };
}

function finish(root: THREE.Group, labelHeight: number): PlaceholderResult {
  const { materials, pickMeshes } = collect(root);
  return { root, materials, pickMeshes, labelHeight };
}

function placeholderFromRig(rig: HumanoidRig, labelHeight: number): PlaceholderResult {
  return {
    root: rig.root,
    materials: rig.materials,
    pickMeshes: rig.pickMeshes,
    labelHeight,
  };
}

export function createPlayerPlaceholder(): PlaceholderResult {
  const rig = createArticulatedHumanoid(
    { cloth: 0x6f8f72, skin: 0xc4a882, accent: 0x4d5c48, pants: 0x4d5c48 },
    { hood: true },
  );
  return placeholderFromRig(rig, 1.55);
}

export function createStashPlaceholder(): PlaceholderResult {
  const root = new THREE.Group();
  const metal = lambert(0x4a463f, { surface: "metal" });
  const rust = lambert(0x7a4a32, { surface: "rust" });
  const dark = lambert(0x2a2824, { surface: "metal" });
  const hazard = lambert(0xc4a15a, { surface: "paint" });
  const trim = lambert(0x8a8680, { surface: "concrete" });
  const lamp = lambert(0xe8c878, { emissive: 0x664418, surface: "metal" });
  addMesh(root, new THREE.BoxGeometry(1.12, 0.92, 0.62), metal, [0, 0.5, 0]);
  addMesh(root, new THREE.BoxGeometry(1.16, 0.08, 0.66), rust, [0, 0.98, 0]);
  addMesh(root, new THREE.BoxGeometry(1.16, 0.06, 0.66), trim, [0, 0.08, 0]);
  addMesh(root, new THREE.BoxGeometry(0.04, 0.86, 0.64), trim, [-0.54, 0.5, 0]);
  addMesh(root, new THREE.BoxGeometry(0.04, 0.86, 0.64), trim, [0.54, 0.5, 0]);
  addMesh(root, new THREE.BoxGeometry(0.08, 0.72, 0.04), dark, [0.42, 0.48, 0.32]);
  addMesh(root, new THREE.BoxGeometry(0.08, 0.72, 0.04), dark, [0.22, 0.48, 0.32]);
  addMesh(root, new THREE.BoxGeometry(0.42, 0.7, 0.04), rust, [0.32, 0.48, 0.33]);
  addMesh(root, new THREE.BoxGeometry(0.46, 0.78, 0.05), trim, [0.32, 0.48, 0.31]);
  addMesh(root, new THREE.BoxGeometry(0.38, 0.08, 0.03), hazard, [0.32, 0.62, 0.36]);
  addMesh(root, new THREE.BoxGeometry(0.38, 0.08, 0.03), dark, [0.32, 0.5, 0.36]);
  addMesh(root, new THREE.BoxGeometry(0.1, 0.1, 0.06), hazard, [0.46, 0.4, 0.37]);
  addMesh(root, new THREE.BoxGeometry(0.5, 0.06, 0.08), hazard, [0.32, 0.86, 0.36]);
  addMesh(root, new THREE.BoxGeometry(0.06, 0.42, 0.06), dark, [-0.42, 1.2, 0]);
  addMesh(root, new THREE.BoxGeometry(0.28, 0.06, 0.06), dark, [-0.28, 1.4, 0]);
  addMesh(root, new THREE.BoxGeometry(0.12, 0.1, 0.12), lamp, [-0.14, 1.34, 0]);
  const light = new THREE.PointLight(0xffc07a, 0.92, 5.2, 2);
  light.userData.pulseLight = true;
  light.position.set(-0.14, 1.32, 0);
  root.add(light);
  return finish(root, 1.55);
}

function collectPlaceholder(root: THREE.Group): {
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

function createTrader(
  clothColor: number,
  accentColor: number,
  buildProp: (root: THREE.Group, accent: THREE.MeshStandardMaterial) => void,
  outfit: "mara" | "holt" | "iri" | "sable",
): PlaceholderResult {
  const rig = createArticulatedHumanoid(
    {
      cloth: clothColor,
      skin: 0xc4a882,
      accent: accentColor,
    },
    { outfit },
  );
  buildProp(rig.root, lambert(accentColor));
  const collected = collectPlaceholder(rig.root);
  rig.pickMeshes = collected.pickMeshes;
  rig.materials = collected.materials;
  return { root: rig.root, ...collected, labelHeight: 1.7 };
}

export function createMaraPlaceholder(): PlaceholderResult {
  return createTrader(0x5f8f58, 0xc4a15a, (root, accent) => {
    const wood = lambert(0x7a5a38, { surface: "wood" });
    addMesh(root, new THREE.BoxGeometry(0.42, 0.22, 0.28), wood, [0.38, 0.12, 0.18]);
    addMesh(root, new THREE.BoxGeometry(0.5, 0.04, 0.34), accent, [0.38, 0.42, 0.18]);
    addMesh(root, new THREE.BoxGeometry(0.04, 0.38, 0.04), wood, [0.16, 0.22, 0.18]);
    addMesh(root, new THREE.BoxGeometry(0.04, 0.38, 0.04), wood, [0.6, 0.22, 0.18]);
  }, "mara");
}

export function createHoltPlaceholder(): PlaceholderResult {
  return createTrader(0xb06a38, 0x6a6a68, (root) => {
    const iron = lambert(0x5a5854, { surface: "metal" });
    const wood = lambert(0x6a4a30, { surface: "wood" });
    addMesh(root, new THREE.BoxGeometry(0.46, 0.08, 0.28), wood, [0.4, 0.28, 0.16]);
    addMesh(root, new THREE.BoxGeometry(0.08, 0.26, 0.08), wood, [0.4, 0.13, 0.16]);
    addMesh(root, new THREE.BoxGeometry(0.28, 0.1, 0.12), iron, [0.4, 0.38, 0.16]);
    addMesh(root, new THREE.BoxGeometry(0.1, 0.08, 0.18), iron, [0.52, 0.38, 0.16]);
  }, "holt");
}

export function createIriPlaceholder(): PlaceholderResult {
  return createTrader(0x4f8a96, 0x8fd0c8, (root, accent) => {
    const crate = lambert(0x3f5a52, { surface: "wood" });
    addMesh(root, new THREE.BoxGeometry(0.32, 0.28, 0.26), crate, [0.38, 0.14, 0.16]);
    addMesh(root, new THREE.CylinderGeometry(0.05, 0.05, 0.16, 8), accent, [0.32, 0.36, 0.16]);
    addMesh(root, new THREE.CylinderGeometry(0.045, 0.045, 0.14, 8), accent, [0.44, 0.35, 0.2]);
  }, "iri");
}

export function createSablePlaceholder(): PlaceholderResult {
  return createTrader(0x7a5a96, 0xd8c48a, (root, accent) => {
    const wood = lambert(0x5a4634, { surface: "wood" });
    addMesh(root, new THREE.BoxGeometry(0.36, 0.06, 0.24), wood, [0.36, 0.34, 0.16]);
    addMesh(root, new THREE.BoxGeometry(0.06, 0.32, 0.06), wood, [0.36, 0.16, 0.16]);
    addMesh(root, new THREE.BoxGeometry(0.22, 0.02, 0.16), accent, [0.36, 0.38, 0.16]);
  }, "sable");
}

export function createDummyPlaceholder(): PlaceholderResult {
  const root = new THREE.Group();
  const wood = lambert(0x8a7048, { surface: "wood" });
  const metal = lambert(0x8d8a78, { surface: "metal" });
  const cloth = lambert(0x6a5a45, { surface: "cloth" });
  addMesh(root, new THREE.CylinderGeometry(0.06, 0.08, 1.15, 7), wood, [0, 0.58, 0]);
  addMesh(root, new THREE.BoxGeometry(0.72, 0.08, 0.08), wood, [0, 0.92, 0]);
  addMesh(root, new THREE.BoxGeometry(0.28, 0.36, 0.08), cloth, [0, 0.7, 0.02]);
  addMesh(root, new THREE.CylinderGeometry(0.16, 0.16, 0.04, 10), metal, [0, 0.78, 0.08], [Math.PI / 2, 0, 0]);
  addMesh(root, new THREE.BoxGeometry(0.34, 0.08, 0.22), wood, [0, 0.04, 0]);
  return finish(root, 1.45);
}

function addQuadrupedLeg(
  root: THREE.Group,
  fur: THREE.Material,
  dark: THREE.Material,
  x: number,
  z: number,
): void {
  addMesh(root, new THREE.SphereGeometry(0.045, 6, 5), fur, [x, 0.24, z]);
  addMesh(root, new THREE.CylinderGeometry(0.038, 0.03, 0.12, 6), fur, [x, 0.17, z]);
  addMesh(root, new THREE.SphereGeometry(0.032, 6, 4), dark, [x, 0.1, z + 0.01]);
  addMesh(root, new THREE.CylinderGeometry(0.028, 0.024, 0.1, 6), dark, [x, 0.05, z + 0.015]);
}

export function createHoundPlaceholder(): PlaceholderResult {
  const root = new THREE.Group();
  const fur = lambert(0x8a4338, { surface: "cloth", flatShading: false });
  const dark = lambert(0x4a2824, { surface: "cloth", flatShading: false });
  addMesh(root, new THREE.CapsuleGeometry(0.11, 0.28, 4, 7), fur, [0, 0.3, -0.02], [Math.PI / 2, 0, 0]);
  addMesh(root, new THREE.SphereGeometry(0.12, 7, 5), fur, [0, 0.32, 0.16], undefined, [1.05, 0.9, 1.15]);
  addMesh(root, new THREE.SphereGeometry(0.1, 7, 5), fur, [0, 0.3, -0.2], undefined, [1, 0.85, 1.05]);
  addMesh(root, new THREE.SphereGeometry(0.09, 7, 5), fur, [0, 0.36, 0.3]);
  addMesh(root, new THREE.CylinderGeometry(0.035, 0.055, 0.14, 6), dark, [0, 0.32, 0.42], [Math.PI / 2, 0, 0]);
  addMesh(root, new THREE.SphereGeometry(0.028, 6, 4), dark, [0, 0.31, 0.5]);
  addMesh(root, new THREE.ConeGeometry(0.035, 0.1, 5), dark, [-0.06, 0.46, 0.28], [0.15, 0, 0.25]);
  addMesh(root, new THREE.ConeGeometry(0.035, 0.1, 5), dark, [0.06, 0.46, 0.28], [0.15, 0, -0.25]);
  addQuadrupedLeg(root, fur, dark, -0.09, 0.14);
  addQuadrupedLeg(root, fur, dark, 0.09, 0.14);
  addQuadrupedLeg(root, fur, dark, -0.09, -0.16);
  addQuadrupedLeg(root, fur, dark, 0.09, -0.16);
  addMesh(root, new THREE.SphereGeometry(0.035, 6, 4), fur, [0, 0.34, -0.3]);
  addMesh(root, new THREE.CylinderGeometry(0.022, 0.03, 0.12, 6), fur, [0, 0.38, -0.38], [0.9, 0, 0]);
  addMesh(root, new THREE.CylinderGeometry(0.016, 0.022, 0.1, 6), fur, [0, 0.44, -0.46], [1.25, 0, 0]);
  return finish(root, 0.85);
}

export function createPenBeastPlaceholder(
  variant: "penhound" | "penjackal" | "penbeast" = "penhound",
): PlaceholderResult {
  const root = new THREE.Group();
  const palette =
    variant === "penbeast"
      ? { fur: 0x3a322c, dark: 0x1e1a16, bulk: 1.12 }
      : variant === "penjackal"
        ? { fur: 0x3f342c, dark: 0x241e1a, bulk: 0.96 }
        : { fur: 0x4a3830, dark: 0x2a221c, bulk: 1 };
  const fur = lambert(palette.fur, { surface: "cloth", flatShading: false });
  const dark = lambert(palette.dark, { surface: "cloth", flatShading: false });
  const scrap = lambert(0x5a4a3c, { surface: "rust", flatShading: false });
  const bulk = palette.bulk;
  addMesh(root, new THREE.CapsuleGeometry(0.11 * bulk, 0.28 * bulk, 4, 7), fur, [0, 0.3, -0.02], [Math.PI / 2, 0, 0]);
  addMesh(root, new THREE.SphereGeometry(0.12 * bulk, 7, 5), fur, [0, 0.32, 0.16], undefined, [1.05, 0.9, 1.15]);
  addMesh(root, new THREE.SphereGeometry(0.1 * bulk, 7, 5), fur, [0, 0.3, -0.2], undefined, [1, 0.85, 1.05]);
  addMesh(root, new THREE.SphereGeometry(0.09 * bulk, 7, 5), fur, [0, 0.36, 0.3]);
  addMesh(root, new THREE.CylinderGeometry(0.035, 0.055, 0.14, 6), dark, [0, 0.32, 0.42], [Math.PI / 2, 0, 0]);
  addMesh(root, new THREE.SphereGeometry(0.028, 6, 4), dark, [0, 0.31, 0.5]);
  addMesh(root, new THREE.ConeGeometry(0.035, 0.1, 5), dark, [-0.06, 0.46, 0.28], [0.15, 0, 0.25]);
  addMesh(root, new THREE.ConeGeometry(0.035, 0.1, 5), dark, [0.06, 0.46, 0.28], [0.15, 0, -0.25]);
  addQuadrupedLeg(root, fur, dark, -0.09, 0.14);
  addQuadrupedLeg(root, fur, dark, 0.09, 0.14);
  addQuadrupedLeg(root, fur, dark, -0.09, -0.16);
  addQuadrupedLeg(root, fur, dark, 0.09, -0.16);
  addMesh(root, new THREE.SphereGeometry(0.035, 6, 4), fur, [0, 0.34, -0.3]);
  addMesh(root, new THREE.CylinderGeometry(0.022, 0.03, 0.12, 6), fur, [0, 0.38, -0.38], [0.9, 0, 0]);
  addMesh(root, new THREE.CylinderGeometry(0.016, 0.022, 0.1, 6), fur, [0, 0.44, -0.46], [1.25, 0, 0]);
  if (variant === "penbeast") {
    addMesh(root, new THREE.BoxGeometry(0.16, 0.05, 0.12), scrap, [0.02, 0.4, 0.02], [0.1, 0.3, 0]);
  }
  root.userData.quadrupedIdle = true;
  return finish(root, 0.85);
}

export function createScavengerPlaceholder(): PlaceholderResult {
  const rig = createArticulatedHumanoid(
    { cloth: 0x3f6284, skin: 0xb08968, accent: 0x2c4258 },
    { hood: true, hunched: true },
  );
  const scrap = lambert(0x6a5a45, { surface: "cloth", flatShading: false });
  addMesh(rig.root, new THREE.SphereGeometry(0.09, 6, 5), scrap, [0.2, 0.42, -0.12], undefined, [1.1, 0.9, 0.7]);
  addMesh(rig.root, new THREE.CylinderGeometry(0.025, 0.03, 0.42, 6), scrap, [-0.22, 0.4, 0.12], [0.4, 0, 0.3]);
  const collected = collectPlaceholder(rig.root);
  rig.pickMeshes = collected.pickMeshes;
  rig.materials = collected.materials;
  return { root: rig.root, ...collected, labelHeight: 1.45 };
}

export function createStalkerPlaceholder(): PlaceholderResult {
  const root = new THREE.Group();
  const rust = lambert(0xa34a2c, { surface: "rust", flatShading: false });
  const dark = lambert(0x4a2820, { surface: "cloth", flatShading: false });
  addMesh(root, new THREE.CapsuleGeometry(0.12, 0.32, 4, 7), rust, [0, 0.32, -0.02], [Math.PI / 2, 0, 0]);
  addMesh(root, new THREE.SphereGeometry(0.13, 7, 5), rust, [0, 0.34, 0.18], undefined, [1.05, 0.88, 1.1]);
  addMesh(root, new THREE.SphereGeometry(0.1, 7, 5), rust, [0, 0.4, 0.34]);
  addMesh(root, new THREE.CylinderGeometry(0.04, 0.06, 0.16, 6), dark, [0, 0.34, 0.46], [Math.PI / 2, 0, 0]);
  addMesh(root, new THREE.ConeGeometry(0.03, 0.12, 5), dark, [-0.07, 0.5, 0.32], [0.1, 0, 0.3]);
  addMesh(root, new THREE.ConeGeometry(0.03, 0.12, 5), dark, [0.07, 0.5, 0.32], [0.1, 0, -0.3]);
  addQuadrupedLeg(root, rust, dark, -0.1, 0.16);
  addQuadrupedLeg(root, rust, dark, 0.1, 0.16);
  addQuadrupedLeg(root, rust, dark, -0.1, -0.18);
  addQuadrupedLeg(root, rust, dark, 0.1, -0.18);
  addMesh(root, new THREE.SphereGeometry(0.08, 6, 4), dark, [0, 0.44, -0.08], undefined, [1.3, 0.45, 1.1]);
  addMesh(root, new THREE.CylinderGeometry(0.02, 0.03, 0.16, 6), rust, [0, 0.4, -0.4], [0.85, 0, 0]);
  addMesh(root, new THREE.CylinderGeometry(0.014, 0.02, 0.12, 6), rust, [0, 0.46, -0.5], [1.2, 0, 0]);
  return finish(root, 0.9);
}

export function createThrowerPlaceholder(): PlaceholderResult {
  const rig = createArticulatedHumanoid(
    { cloth: 0x7a5a32, skin: 0xb08968, accent: 0x5a4024 },
    { hood: true, hunched: true },
  );
  const metal = lambert(0x8a8478, { surface: "metal", flatShading: true });
  addMesh(rig.root, new THREE.SphereGeometry(0.07, 6, 5), metal, [0.22, 0.5, 0.08], undefined, [1.15, 0.85, 0.8]);
  addMesh(rig.root, new THREE.CylinderGeometry(0.02, 0.028, 0.28, 6), metal, [0.28, 0.62, 0.1], [0.2, 0, 0.4]);
  const collected = collectPlaceholder(rig.root);
  rig.pickMeshes = collected.pickMeshes;
  rig.materials = collected.materials;
  return { root: rig.root, ...collected, labelHeight: 1.45 };
}

export function createGatePlaceholder(): PlaceholderResult {
  const root = new THREE.Group();
  const rust = lambert(0x8a4a32, { surface: "rust" });
  const metal = lambert(0x4a4038, { surface: "metal" });
  const hazard = lambert(0xc4a15a, { surface: "paint" });
  const scrap = lambert(0x6a5a4a, { surface: "metal" });
  addMesh(root, new THREE.BoxGeometry(0.18, 1.7, 0.18), metal, [0, 0.85, -0.5]);
  addMesh(root, new THREE.BoxGeometry(0.18, 1.7, 0.18), metal, [0, 0.85, 0.5]);
  addMesh(root, new THREE.BoxGeometry(0.22, 0.16, 1.22), rust, [0, 1.68, 0]);
  addMesh(root, new THREE.BoxGeometry(0.1, 1.25, 0.1), scrap, [0.02, 0.72, -0.3]);
  addMesh(root, new THREE.BoxGeometry(0.1, 1.25, 0.1), scrap, [0.02, 0.72, 0.3]);
  addMesh(root, new THREE.BoxGeometry(0.08, 0.08, 0.7), hazard, [0.06, 1.28, 0]);
  addMesh(root, new THREE.BoxGeometry(0.08, 0.08, 0.7), metal, [0.06, 1.12, 0]);
  addMesh(root, new THREE.BoxGeometry(0.08, 0.08, 0.7), hazard, [0.06, 0.96, 0]);
  addMesh(root, new THREE.BoxGeometry(0.12, 0.2, 0.12), hazard, [0.1, 1.78, -0.5]);
  addMesh(root, new THREE.BoxGeometry(0.12, 0.2, 0.12), hazard, [0.1, 1.78, 0.5]);
  return finish(root, 1.9);
}

export function createGravestonePlaceholder(): PlaceholderResult {
  const root = new THREE.Group();
  const stone = lambert(0xb7b09a, { surface: "concrete" });
  const dark = lambert(0x6a6558, { surface: "concrete" });
  addMesh(root, new THREE.BoxGeometry(0.42, 0.62, 0.12), stone, [0, 0.4, 0]);
  addMesh(root, new THREE.CylinderGeometry(0.21, 0.21, 0.12, 10), stone, [0, 0.71, 0], [Math.PI / 2, 0, 0]);
  addMesh(root, new THREE.BoxGeometry(0.5, 0.08, 0.22), dark, [0, 0.04, 0]);
  return finish(root, 1.15);
}

export function createLootPlaceholder(): PlaceholderResult {
  const root = new THREE.Group();
  const crate = lambert(0xb08948, { surface: "wood" });
  const sack = lambert(0x8a7048, { surface: "cloth" });
  const scrap = lambert(0x6a6a62, { surface: "metal" });
  addMesh(root, new THREE.BoxGeometry(0.38, 0.24, 0.32), crate, [0, 0.12, 0]);
  addMesh(root, new THREE.BoxGeometry(0.4, 0.04, 0.34), sack, [0, 0.25, 0]);
  addMesh(root, new THREE.SphereGeometry(0.12, 7, 5), sack, [0.2, 0.1, 0.12]);
  addMesh(root, new THREE.BoxGeometry(0.16, 0.08, 0.12), scrap, [-0.18, 0.05, 0.14]);
  return finish(root, 0.7);
}

export function createGenericPlaceholder(color: number): PlaceholderResult {
  const rig = createArticulatedHumanoid({
    cloth: color,
    skin: 0xc4a882,
    accent: color,
  });
  return placeholderFromRig(rig, 1.5);
}

export function placeholderKindForMarker(marker: {
  id: string;
  shape?: "pillar" | "crate";
}): PlaceholderKind {
  if (marker.shape === "crate" || marker.id.startsWith("loot_")) {
    return "loot";
  }
  switch (marker.id) {
    case "marker_stash":
      return "stash";
    case "marker_mara_venn":
      return "mara";
    case "marker_holt_bracer":
      return "holt";
    case "marker_iri_sol":
      return "iri";
    case "marker_sable_quill":
      return "sable";
    case "marker_scrap_dummy":
      return "dummy";
    case "marker_scav_hound":
      return "hound";
    case "marker_pen_dust_hound":
      return "penhound";
    case "marker_pen_ash_jackal":
      return "penjackal";
    case "marker_pen_scrap_beast":
      return "penbeast";
    case "marker_stray_scavenger":
      return "scavenger";
    case "marker_rust_stalker":
      return "stalker";
    case "marker_rivet_thrower":
      return "thrower";
    case "marker_gate_rustyard":
    case "marker_gate_haven":
      return "gate";
    case "marker_gravestone":
      return "gravestone";
    default:
      return "generic";
  }
}

export function createMarkerPlaceholder(
  marker: { id: string; color: number; shape?: "pillar" | "crate" },
): PlaceholderResult {
  switch (placeholderKindForMarker(marker)) {
    case "stash":
      return createStashPlaceholder();
    case "mara":
      return createMaraPlaceholder();
    case "holt":
      return createHoltPlaceholder();
    case "iri":
      return createIriPlaceholder();
    case "sable":
      return createSablePlaceholder();
    case "dummy":
      return createDummyPlaceholder();
    case "hound":
      return createHoundPlaceholder();
    case "penhound":
      return createPenBeastPlaceholder("penhound");
    case "penjackal":
      return createPenBeastPlaceholder("penjackal");
    case "penbeast":
      return createPenBeastPlaceholder("penbeast");
    case "scavenger":
      return createScavengerPlaceholder();
    case "stalker":
      return createStalkerPlaceholder();
    case "thrower":
      return createThrowerPlaceholder();
    case "gate":
      return createGatePlaceholder();
    case "gravestone":
      return createGravestonePlaceholder();
    case "loot":
      return createLootPlaceholder();
    default:
      return createGenericPlaceholder(marker.color);
  }
}

export function createBarrelProp(): THREE.Group {
  const root = new THREE.Group();
  const rust = lambert(0x8a4a32, { surface: "rust" });
  const band = lambert(0x4a4038, { surface: "metal" });
  addMesh(root, new THREE.CylinderGeometry(0.22, 0.24, 0.48, 10), rust, [0, 0.24, 0]);
  addMesh(root, new THREE.CylinderGeometry(0.23, 0.23, 0.04, 10), band, [0, 0.36, 0]);
  addMesh(root, new THREE.CylinderGeometry(0.23, 0.23, 0.04, 10), band, [0, 0.14, 0]);
  return root;
}

export function createBarrierProp(): THREE.Group {
  const root = new THREE.Group();
  const concrete = lambert(0x8a8680, { surface: "concrete" });
  const stripe = lambert(0xc4a15a, { surface: "paint" });
  addMesh(root, new THREE.BoxGeometry(1.1, 0.42, 0.28), concrete, [0, 0.21, 0]);
  addMesh(root, new THREE.BoxGeometry(1.12, 0.08, 0.3), stripe, [0, 0.28, 0]);
  return root;
}

export function createWreckProp(): THREE.Group {
  const root = new THREE.Group();
  const rust = lambert(0x8a4630, { surface: "rust" });
  const dark = lambert(0x3a322c, { surface: "metal" });
  addMesh(root, new THREE.BoxGeometry(0.9, 0.28, 0.5), rust, [0, 0.16, 0], [0, 0.4, 0.08]);
  addMesh(root, new THREE.BoxGeometry(0.4, 0.22, 0.7), dark, [0.2, 0.28, 0.1], [0.1, -0.3, 0]);
  addMesh(root, new THREE.CylinderGeometry(0.16, 0.16, 0.5, 8), rust, [-0.28, 0.18, -0.12], [0, 0, 1.2]);
  return root;
}

export function createFencePostProp(): THREE.Group {
  const root = new THREE.Group();
  const wood = lambert(0x6a5340, { surface: "wood" });
  addMesh(root, new THREE.BoxGeometry(0.1, 0.9, 0.1), wood, [0, 0.45, 0]);
  addMesh(root, new THREE.BoxGeometry(0.7, 0.06, 0.05), wood, [0.3, 0.62, 0]);
  return root;
}

export function disposeObject3D(root: THREE.Object3D): void {
  root.traverse((object) => {
    if (object instanceof THREE.Mesh) {
      if (!object.geometry.userData.shared) {
        object.geometry.dispose();
      }
      const mats = Array.isArray(object.material) ? object.material : [object.material];
      for (const mat of mats) {
        if (!mat.userData.shared) {
          mat.dispose();
        }
      }
    }
  });
}
