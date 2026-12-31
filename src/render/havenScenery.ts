import * as THREE from "three";
import type { TileCoord } from "../core/movement.ts";
import {
  havenReservedTiles,
  havenRoadTiles,
} from "../data/havenLayout.ts";
import { flatStandard } from "./materials.ts";

export type HavenPropKind =
  | "wall"
  | "barrier"
  | "sandbag"
  | "hazard"
  | "path"
  | "alley"
  | "stall"
  | "canopy"
  | "workshop"
  | "anvil"
  | "rack"
  | "chem"
  | "tank"
  | "fence"
  | "kiosk"
  | "shack"
  | "watchtower"
  | "mast"
  | "ammo"
  | "crate"
  | "container"
  | "barrel"
  | "pallet"
  | "scrap"
  | "wreck"
  | "rock"
  | "brush"
  | "tire"
  | "bin"
  | "light"
  | "flood";

export interface HavenPlacement {
  kind: HavenPropKind;
  tile: TileCoord;
  yaw?: number;
}

const TALL_KINDS = new Set<HavenPropKind>([
  "wall",
  "barrier",
  "sandbag",
  "hazard",
  "stall",
  "canopy",
  "workshop",
  "anvil",
  "rack",
  "chem",
  "tank",
  "fence",
  "kiosk",
  "shack",
  "watchtower",
  "mast",
  "ammo",
  "crate",
  "container",
  "barrel",
  "pallet",
  "scrap",
  "wreck",
  "rock",
  "brush",
  "tire",
  "bin",
  "light",
  "flood",
]);

function lambert(color: number): THREE.MeshStandardMaterial {
  return flatStandard(color);
}

function addMesh(
  root: THREE.Group,
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  position: [number, number, number],
  rotation?: [number, number, number],
  castShadow = true,
): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(...position);
  if (rotation) {
    mesh.rotation.set(...rotation);
  }
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  root.add(mesh);
  return mesh;
}

function tileKey(tile: TileCoord): string {
  return `${tile.x},${tile.z}`;
}

export function havenPathTiles(): TileCoord[] {
  return havenRoadTiles();
}

export function havenClearTiles(): TileCoord[] {
  return havenReservedTiles();
}

export function createCorrugatedWallProp(): THREE.Group {
  const root = new THREE.Group();
  const scrap = lambert(0x6a5a4a);
  const rust = lambert(0x8a4a32);
  const dark = lambert(0x3a322c);
  addMesh(root, new THREE.BoxGeometry(0.96, 1.18, 0.12), scrap, [0, 0.59, 0]);
  for (const x of [-0.32, -0.16, 0, 0.16, 0.32]) {
    addMesh(root, new THREE.BoxGeometry(0.05, 1.14, 0.04), rust, [x, 0.59, 0.07]);
  }
  addMesh(root, new THREE.BoxGeometry(1.0, 0.08, 0.16), dark, [0, 1.18, 0]);
  addMesh(root, new THREE.BoxGeometry(0.08, 1.22, 0.08), dark, [-0.46, 0.61, 0]);
  addMesh(root, new THREE.BoxGeometry(0.08, 1.22, 0.08), dark, [0.46, 0.61, 0]);
  return root;
}

export function createConcreteBarrierProp(): THREE.Group {
  const root = new THREE.Group();
  const concrete = lambert(0x8a8680);
  const stripe = lambert(0xc4a15a);
  addMesh(root, new THREE.BoxGeometry(1.12, 0.46, 0.3), concrete, [0, 0.23, 0]);
  addMesh(root, new THREE.BoxGeometry(1.14, 0.08, 0.32), stripe, [0, 0.3, 0]);
  return root;
}

export function createSandbagStackProp(): THREE.Group {
  const root = new THREE.Group();
  const bag = lambert(0x8a7a52);
  const dark = lambert(0x6a5c3c);
  const bags: Array<[number, number, number]> = [
    [-0.22, 0.1, 0],
    [0.22, 0.1, 0],
    [0, 0.1, 0.16],
    [-0.12, 0.28, 0.06],
    [0.14, 0.28, 0.04],
    [0.02, 0.44, 0.08],
  ];
  for (const [x, y, z] of bags) {
    addMesh(root, new THREE.BoxGeometry(0.38, 0.16, 0.22), y > 0.2 ? dark : bag, [x, y, z]);
  }
  return root;
}

export function createHazardMarkerProp(): THREE.Group {
  const root = new THREE.Group();
  const post = lambert(0x3a322c);
  const hazard = lambert(0xc4a15a);
  const dark = lambert(0x2a2420);
  addMesh(root, new THREE.BoxGeometry(0.08, 0.72, 0.08), post, [0, 0.36, 0]);
  addMesh(root, new THREE.BoxGeometry(0.28, 0.18, 0.04), hazard, [0, 0.62, 0.05]);
  addMesh(root, new THREE.BoxGeometry(0.28, 0.05, 0.045), dark, [0, 0.62, 0.06]);
  return root;
}

export function createPathTileProp(alley = false): THREE.Group {
  const root = new THREE.Group();
  const packed = lambert(alley ? 0x7a5e3c : 0x8a6a42);
  const edge = lambert(0x6e5434);
  addMesh(root, new THREE.BoxGeometry(alley ? 0.7 : 0.92, 0.03, alley ? 0.7 : 0.92), packed, [0, 0.016, 0], undefined, false);
  addMesh(root, new THREE.BoxGeometry(0.96, 0.02, 0.08), edge, [0, 0.012, 0.44], undefined, false);
  addMesh(root, new THREE.BoxGeometry(0.96, 0.02, 0.08), edge, [0, 0.012, -0.44], undefined, false);
  return root;
}

export function createMaraStallProp(): THREE.Group {
  const root = new THREE.Group();
  const wood = lambert(0x7a5a38);
  const cloth = lambert(0x5f8f58);
  const awning = lambert(0xc4a15a);
  const crate = lambert(0x8a7048);
  addMesh(root, new THREE.BoxGeometry(0.08, 1.15, 0.08), wood, [-0.42, 0.58, -0.28]);
  addMesh(root, new THREE.BoxGeometry(0.08, 1.15, 0.08), wood, [0.42, 0.58, -0.28]);
  addMesh(root, new THREE.BoxGeometry(0.08, 0.95, 0.08), wood, [-0.42, 0.48, 0.28]);
  addMesh(root, new THREE.BoxGeometry(0.08, 0.95, 0.08), wood, [0.42, 0.48, 0.28]);
  addMesh(root, new THREE.BoxGeometry(0.98, 0.06, 0.72), cloth, [0, 1.18, 0], [0.12, 0, 0]);
  addMesh(root, new THREE.BoxGeometry(0.9, 0.04, 0.18), awning, [0, 1.02, 0.34], [0.35, 0, 0]);
  addMesh(root, new THREE.BoxGeometry(0.86, 0.08, 0.32), wood, [0, 0.52, 0.18]);
  addMesh(root, new THREE.BoxGeometry(0.86, 0.42, 0.08), wood, [0, 0.28, 0.32]);
  addMesh(root, new THREE.BoxGeometry(0.28, 0.22, 0.24), crate, [-0.28, 0.11, -0.18]);
  addMesh(root, new THREE.BoxGeometry(0.24, 0.18, 0.22), crate, [0.26, 0.09, -0.16]);
  return root;
}

export function createMarketCanopyProp(): THREE.Group {
  const root = new THREE.Group();
  const wood = lambert(0x6a4a30);
  const cloth = lambert(0x8a6a3a);
  addMesh(root, new THREE.BoxGeometry(0.07, 1.05, 0.07), wood, [-0.36, 0.52, -0.22]);
  addMesh(root, new THREE.BoxGeometry(0.07, 1.05, 0.07), wood, [0.36, 0.52, -0.22]);
  addMesh(root, new THREE.BoxGeometry(0.07, 0.9, 0.07), wood, [-0.36, 0.45, 0.22]);
  addMesh(root, new THREE.BoxGeometry(0.07, 0.9, 0.07), wood, [0.36, 0.45, 0.22]);
  addMesh(root, new THREE.BoxGeometry(0.88, 0.05, 0.62), cloth, [0, 1.08, 0], [0.1, 0, 0]);
  addMesh(root, new THREE.BoxGeometry(0.7, 0.06, 0.28), wood, [0, 0.48, 0.1]);
  return root;
}

export function createHoltWorkshopProp(): THREE.Group {
  const root = new THREE.Group();
  const wood = lambert(0x6a4a30);
  const iron = lambert(0x5a5854);
  const rust = lambert(0x8a4a32);
  addMesh(root, new THREE.BoxGeometry(0.08, 1.2, 0.08), wood, [-0.42, 0.6, -0.32]);
  addMesh(root, new THREE.BoxGeometry(0.08, 0.85, 0.08), wood, [0.42, 0.42, -0.32]);
  addMesh(root, new THREE.BoxGeometry(0.08, 1.05, 0.08), wood, [-0.42, 0.52, 0.28]);
  addMesh(root, new THREE.BoxGeometry(0.08, 0.72, 0.08), wood, [0.42, 0.36, 0.28]);
  addMesh(root, new THREE.BoxGeometry(1.02, 0.06, 0.78), rust, [0, 1.12, -0.02], [0.22, 0, 0]);
  addMesh(root, new THREE.BoxGeometry(0.7, 0.08, 0.36), wood, [-0.08, 0.46, 0.08]);
  addMesh(root, new THREE.BoxGeometry(0.08, 0.42, 0.08), wood, [-0.34, 0.21, 0.08]);
  addMesh(root, new THREE.BoxGeometry(0.08, 0.42, 0.08), wood, [0.18, 0.21, 0.08]);
  addMesh(root, new THREE.BoxGeometry(0.28, 0.12, 0.14), iron, [0.28, 0.28, -0.08]);
  return root;
}

export function createAnvilProp(): THREE.Group {
  const root = new THREE.Group();
  const iron = lambert(0x5a5854);
  const wood = lambert(0x6a4a30);
  addMesh(root, new THREE.BoxGeometry(0.28, 0.22, 0.22), wood, [0, 0.11, 0]);
  addMesh(root, new THREE.BoxGeometry(0.34, 0.1, 0.14), iron, [0, 0.28, 0]);
  addMesh(root, new THREE.BoxGeometry(0.12, 0.08, 0.2), iron, [0.16, 0.28, 0]);
  return root;
}

export function createWeaponRackProp(): THREE.Group {
  const root = new THREE.Group();
  const wood = lambert(0x6a4a30);
  const iron = lambert(0x6a6a62);
  const rust = lambert(0x8a4a32);
  addMesh(root, new THREE.BoxGeometry(0.06, 0.78, 0.06), wood, [-0.28, 0.39, 0]);
  addMesh(root, new THREE.BoxGeometry(0.06, 0.78, 0.06), wood, [0.28, 0.39, 0]);
  addMesh(root, new THREE.BoxGeometry(0.64, 0.04, 0.08), wood, [0, 0.7, 0]);
  addMesh(root, new THREE.BoxGeometry(0.04, 0.52, 0.04), wood, [-0.18, 0.42, 0.04]);
  addMesh(root, new THREE.BoxGeometry(0.03, 0.42, 0.02), iron, [-0.18, 0.42, 0.08]);
  addMesh(root, new THREE.CylinderGeometry(0.018, 0.018, 0.56, 6), wood, [0.02, 0.42, 0.05]);
  addMesh(root, new THREE.ConeGeometry(0.03, 0.08, 5), iron, [0.02, 0.72, 0.05]);
  addMesh(root, new THREE.BoxGeometry(0.05, 0.4, 0.05), rust, [0.2, 0.4, 0.04], [0, 0, -0.12]);
  return root;
}

export function createIriStationProp(): THREE.Group {
  const root = new THREE.Group();
  const metal = lambert(0x4a5a58);
  const crate = lambert(0x3f5a52);
  const chem = lambert(0x8fd0c8);
  const drum = lambert(0x3a4a42);
  addMesh(root, new THREE.BoxGeometry(0.78, 0.08, 0.42), metal, [0, 0.48, 0.04]);
  addMesh(root, new THREE.BoxGeometry(0.08, 0.44, 0.08), metal, [-0.32, 0.22, 0.04]);
  addMesh(root, new THREE.BoxGeometry(0.08, 0.44, 0.08), metal, [0.32, 0.22, 0.04]);
  addMesh(root, new THREE.CylinderGeometry(0.06, 0.06, 0.18, 8), chem, [-0.18, 0.61, 0.04]);
  addMesh(root, new THREE.CylinderGeometry(0.16, 0.16, 0.42, 10), drum, [-0.28, 0.21, -0.28]);
  addMesh(root, new THREE.BoxGeometry(0.26, 0.22, 0.22), crate, [0.28, 0.11, -0.26]);
  return root;
}

export function createChemTankProp(): THREE.Group {
  const root = new THREE.Group();
  const metal = lambert(0x4a5a58);
  const band = lambert(0xc4a15a);
  addMesh(root, new THREE.CylinderGeometry(0.22, 0.24, 0.7, 8), metal, [0, 0.35, 0]);
  addMesh(root, new THREE.CylinderGeometry(0.23, 0.23, 0.05, 8), band, [0, 0.5, 0]);
  addMesh(root, new THREE.CylinderGeometry(0.06, 0.06, 0.16, 6), metal, [0, 0.78, 0]);
  return root;
}

export function createFenceProp(): THREE.Group {
  const root = new THREE.Group();
  const wood = lambert(0x6a5340);
  const scrap = lambert(0x6a5a4a);
  addMesh(root, new THREE.BoxGeometry(0.08, 0.85, 0.08), wood, [-0.4, 0.42, 0]);
  addMesh(root, new THREE.BoxGeometry(0.08, 0.85, 0.08), wood, [0.4, 0.42, 0]);
  addMesh(root, new THREE.BoxGeometry(0.88, 0.06, 0.05), scrap, [0, 0.62, 0]);
  addMesh(root, new THREE.BoxGeometry(0.88, 0.06, 0.05), scrap, [0, 0.32, 0]);
  return root;
}

export function createSableKioskProp(): THREE.Group {
  const root = new THREE.Group();
  const wood = lambert(0x5a4634);
  const board = lambert(0xd8c48a);
  const cloth = lambert(0x7a5a96);
  addMesh(root, new THREE.BoxGeometry(0.08, 1.15, 0.08), wood, [-0.28, 0.58, 0]);
  addMesh(root, new THREE.BoxGeometry(0.08, 1.15, 0.08), wood, [0.28, 0.58, 0]);
  addMesh(root, new THREE.BoxGeometry(0.7, 0.62, 0.06), board, [0, 0.78, 0.04]);
  addMesh(root, new THREE.BoxGeometry(0.74, 0.08, 0.1), cloth, [0, 1.12, 0.02]);
  addMesh(root, new THREE.BoxGeometry(0.62, 0.08, 0.28), wood, [0, 0.42, 0.16]);
  return root;
}

export function createShackProp(): THREE.Group {
  const root = new THREE.Group();
  const scrap = lambert(0x6a5a4a);
  const rust = lambert(0x8a4a32);
  const dark = lambert(0x3a322c);
  addMesh(root, new THREE.BoxGeometry(0.86, 0.72, 0.7), scrap, [0, 0.36, 0]);
  addMesh(root, new THREE.BoxGeometry(0.94, 0.08, 0.78), rust, [0, 0.78, 0], [0.12, 0, 0]);
  addMesh(root, new THREE.BoxGeometry(0.22, 0.4, 0.04), dark, [0.18, 0.28, 0.36]);
  return root;
}

export function createWatchtowerProp(): THREE.Group {
  const root = new THREE.Group();
  const wood = lambert(0x5a4634);
  const scrap = lambert(0x6a5a4a);
  const rust = lambert(0x8a4a32);
  addMesh(root, new THREE.BoxGeometry(0.08, 1.7, 0.08), wood, [-0.28, 0.85, -0.28]);
  addMesh(root, new THREE.BoxGeometry(0.08, 1.7, 0.08), wood, [0.28, 0.85, -0.28]);
  addMesh(root, new THREE.BoxGeometry(0.08, 1.7, 0.08), wood, [-0.28, 0.85, 0.28]);
  addMesh(root, new THREE.BoxGeometry(0.08, 1.7, 0.08), wood, [0.28, 0.85, 0.28]);
  addMesh(root, new THREE.BoxGeometry(0.72, 0.08, 0.72), scrap, [0, 1.72, 0]);
  addMesh(root, new THREE.BoxGeometry(0.78, 0.28, 0.08), rust, [0, 1.9, -0.32]);
  addMesh(root, new THREE.BoxGeometry(0.78, 0.28, 0.08), rust, [0, 1.9, 0.32]);
  addMesh(root, new THREE.BoxGeometry(0.08, 0.28, 0.72), rust, [-0.32, 1.9, 0]);
  addMesh(root, new THREE.BoxGeometry(0.08, 0.28, 0.72), rust, [0.32, 1.9, 0]);
  return root;
}

export function createRadioMastProp(): THREE.Group {
  const root = new THREE.Group();
  const metal = lambert(0x6a6a68);
  const rust = lambert(0x8a4a32);
  const wire = lambert(0x4a4038);
  addMesh(root, new THREE.CylinderGeometry(0.04, 0.06, 2.1, 6), metal, [0, 1.05, 0]);
  addMesh(root, new THREE.BoxGeometry(0.42, 0.04, 0.04), rust, [0, 1.85, 0]);
  addMesh(root, new THREE.BoxGeometry(0.02, 0.02, 0.7), wire, [0.28, 0.7, 0.28], [0.7, 0.6, 0]);
  addMesh(root, new THREE.BoxGeometry(0.02, 0.02, 0.7), wire, [-0.28, 0.7, 0.28], [0.7, -0.6, 0]);
  addMesh(root, new THREE.BoxGeometry(0.7, 0.02, 0.02), wire, [0, 0.7, -0.32], [0.7, 0, 0]);
  return root;
}

export function createAmmoCrateProp(): THREE.Group {
  const root = new THREE.Group();
  const crate = lambert(0x6a5a38);
  const hazard = lambert(0xc4a15a);
  addMesh(root, new THREE.BoxGeometry(0.42, 0.26, 0.3), crate, [0, 0.13, 0]);
  addMesh(root, new THREE.BoxGeometry(0.16, 0.04, 0.04), hazard, [0, 0.14, 0.16]);
  return root;
}

export function createTradeCrateProp(): THREE.Group {
  const root = new THREE.Group();
  addMesh(root, new THREE.BoxGeometry(0.36, 0.24, 0.3), lambert(0x8a7048), [0, 0.12, 0]);
  addMesh(root, new THREE.BoxGeometry(0.38, 0.04, 0.32), lambert(0x6a5340), [0, 0.25, 0]);
  return root;
}

export function createContainerProp(): THREE.Group {
  const root = new THREE.Group();
  const metal = lambert(0x4a463f);
  const rust = lambert(0x7a4a32);
  const trim = lambert(0x8a8680);
  addMesh(root, new THREE.BoxGeometry(0.92, 0.7, 0.5), metal, [0, 0.38, 0]);
  addMesh(root, new THREE.BoxGeometry(0.96, 0.06, 0.54), rust, [0, 0.74, 0]);
  addMesh(root, new THREE.BoxGeometry(0.04, 0.66, 0.52), trim, [-0.44, 0.38, 0]);
  addMesh(root, new THREE.BoxGeometry(0.04, 0.66, 0.52), trim, [0.44, 0.38, 0]);
  return root;
}

export function createBarrelDressingProp(): THREE.Group {
  const root = new THREE.Group();
  addMesh(root, new THREE.CylinderGeometry(0.2, 0.22, 0.46, 8), lambert(0x8a4a32), [0, 0.23, 0]);
  addMesh(root, new THREE.CylinderGeometry(0.21, 0.21, 0.04, 8), lambert(0x4a4038), [0, 0.34, 0]);
  return root;
}

export function createPalletProp(): THREE.Group {
  const root = new THREE.Group();
  const wood = lambert(0x7a5a38);
  addMesh(root, new THREE.BoxGeometry(0.7, 0.04, 0.12), wood, [0, 0.08, -0.18]);
  addMesh(root, new THREE.BoxGeometry(0.7, 0.04, 0.12), wood, [0, 0.08, 0.18]);
  addMesh(root, new THREE.BoxGeometry(0.1, 0.08, 0.52), wood, [-0.26, 0.04, 0]);
  addMesh(root, new THREE.BoxGeometry(0.1, 0.08, 0.52), wood, [0.26, 0.04, 0]);
  return root;
}

export function createScrapPileProp(): THREE.Group {
  const root = new THREE.Group();
  addMesh(root, new THREE.BoxGeometry(0.42, 0.12, 0.28), lambert(0x8a4630), [0, 0.08, 0], [0, 0.4, 0.1]);
  addMesh(root, new THREE.BoxGeometry(0.22, 0.1, 0.34), lambert(0x3a322c), [0.12, 0.14, 0.06], [0.1, -0.3, 0]);
  return root;
}

export function createWreckProp(): THREE.Group {
  const root = new THREE.Group();
  const rust = lambert(0x8a4630);
  const dark = lambert(0x3a322c);
  addMesh(root, new THREE.BoxGeometry(0.95, 0.28, 0.48), rust, [0, 0.2, 0], [0, 0.35, 0.06]);
  addMesh(root, new THREE.BoxGeometry(0.4, 0.22, 0.42), dark, [0.18, 0.38, 0.04]);
  addMesh(root, new THREE.CylinderGeometry(0.12, 0.12, 0.1, 8), dark, [-0.28, 0.12, 0.22], [Math.PI / 2, 0, 0]);
  addMesh(root, new THREE.CylinderGeometry(0.12, 0.12, 0.1, 8), dark, [0.3, 0.12, -0.2], [Math.PI / 2, 0, 0]);
  return root;
}

export function createRockProp(): THREE.Group {
  const root = new THREE.Group();
  addMesh(root, new THREE.DodecahedronGeometry(0.18, 0), lambert(0x7a7468), [0, 0.12, 0]);
  addMesh(root, new THREE.DodecahedronGeometry(0.12, 0), lambert(0x5a564c), [0.16, 0.08, 0.08]);
  return root;
}

export function createDeadBrushProp(): THREE.Group {
  const root = new THREE.Group();
  addMesh(root, new THREE.ConeGeometry(0.16, 0.42, 5), lambert(0x6a5a38), [0, 0.22, 0]);
  addMesh(root, new THREE.ConeGeometry(0.1, 0.28, 5), lambert(0x4a3c28), [0.12, 0.16, 0.06], [0.2, 0.4, 0]);
  return root;
}

export function createTireProp(): THREE.Group {
  const root = new THREE.Group();
  const rubber = lambert(0x2a2824);
  const rim = lambert(0x6a6a62);
  addMesh(root, new THREE.TorusGeometry(0.16, 0.06, 6, 10), rubber, [0, 0.16, 0], [Math.PI / 2, 0, 0]);
  addMesh(root, new THREE.CylinderGeometry(0.08, 0.08, 0.05, 8), rim, [0, 0.16, 0], [Math.PI / 2, 0, 0]);
  addMesh(root, new THREE.TorusGeometry(0.14, 0.05, 6, 10), rubber, [0.22, 0.14, 0.08], [1.2, 0.3, 0.2]);
  return root;
}

export function createScrapBinProp(): THREE.Group {
  const root = new THREE.Group();
  const metal = lambert(0x4a463f);
  const rust = lambert(0x8a4a32);
  addMesh(root, new THREE.BoxGeometry(0.38, 0.32, 0.3), metal, [0, 0.16, 0]);
  addMesh(root, new THREE.BoxGeometry(0.4, 0.04, 0.32), rust, [0, 0.33, 0]);
  addMesh(root, new THREE.BoxGeometry(0.16, 0.08, 0.12), rust, [0.04, 0.38, 0.02], [0.2, 0.3, 0]);
  return root;
}

export function createHubLightProp(): THREE.Group {
  const root = new THREE.Group();
  addMesh(root, new THREE.CylinderGeometry(0.04, 0.05, 1.45, 6), lambert(0x3a322c), [0, 0.72, 0]);
  addMesh(root, new THREE.BoxGeometry(0.12, 0.1, 0.12), lambert(0xe8c878), [0, 1.38, 0]);
  const light = new THREE.PointLight(0xffc07a, 1.7, 7.5, 2);
  light.position.set(0, 1.4, 0);
  root.add(light);
  return root;
}

export function createFloodLightProp(): THREE.Group {
  const root = new THREE.Group();
  addMesh(root, new THREE.CylinderGeometry(0.05, 0.06, 1.7, 6), lambert(0x3a322c), [0, 0.85, 0]);
  addMesh(root, new THREE.BoxGeometry(0.22, 0.12, 0.16), lambert(0xe8c878), [0.08, 1.68, 0]);
  const light = new THREE.PointLight(0xffd8a0, 2.1, 8.5, 2);
  light.position.set(0.1, 1.66, 0);
  root.add(light);
  return root;
}

export function createHavenProp(kind: HavenPropKind): THREE.Group {
  const root = createProp(kind);
  root.userData.havenKind = kind;
  return root;
}

function createProp(kind: HavenPropKind): THREE.Group {
  switch (kind) {
    case "wall":
      return createCorrugatedWallProp();
    case "barrier":
      return createConcreteBarrierProp();
    case "sandbag":
      return createSandbagStackProp();
    case "hazard":
      return createHazardMarkerProp();
    case "path":
      return createPathTileProp(false);
    case "alley":
      return createPathTileProp(true);
    case "stall":
      return createMaraStallProp();
    case "canopy":
      return createMarketCanopyProp();
    case "workshop":
      return createHoltWorkshopProp();
    case "anvil":
      return createAnvilProp();
    case "rack":
      return createWeaponRackProp();
    case "chem":
      return createIriStationProp();
    case "tank":
      return createChemTankProp();
    case "fence":
      return createFenceProp();
    case "kiosk":
      return createSableKioskProp();
    case "shack":
      return createShackProp();
    case "watchtower":
      return createWatchtowerProp();
    case "mast":
      return createRadioMastProp();
    case "ammo":
      return createAmmoCrateProp();
    case "crate":
      return createTradeCrateProp();
    case "container":
      return createContainerProp();
    case "barrel":
      return createBarrelDressingProp();
    case "pallet":
      return createPalletProp();
    case "scrap":
      return createScrapPileProp();
    case "wreck":
      return createWreckProp();
    case "rock":
      return createRockProp();
    case "brush":
      return createDeadBrushProp();
    case "tire":
      return createTireProp();
    case "bin":
      return createScrapBinProp();
    case "light":
      return createHubLightProp();
    case "flood":
      return createFloodLightProp();
  }
}

export function havenSceneryPlacements(): HavenPlacement[] {
  const placements: HavenPlacement[] = [];
  const clear = new Set(havenClearTiles().map(tileKey));
  const primary = new Set(
    havenRoadTiles()
      .filter((tile) => tile.z === 16 || tile.x === 16)
      .map(tileKey),
  );

  for (const tile of havenRoadTiles()) {
    placements.push({
      kind: primary.has(tileKey(tile)) ? "path" : "alley",
      tile,
    });
  }

  for (let x = 0; x < 32; x += 1) {
    placements.push({ kind: "wall", tile: { x, z: 0 }, yaw: 0 });
    placements.push({ kind: "wall", tile: { x, z: 31 }, yaw: 0 });
  }
  for (let z = 1; z < 31; z += 1) {
    placements.push({ kind: "wall", tile: { x: 0, z }, yaw: Math.PI / 2 });
    if (z < 15 || z > 17) {
      placements.push({ kind: "wall", tile: { x: 31, z }, yaw: Math.PI / 2 });
    }
  }

  for (const x of [4, 8, 12, 20, 24, 28]) {
    placements.push({ kind: "barrier", tile: { x, z: 1 }, yaw: 0 });
    placements.push({ kind: "barrier", tile: { x, z: 30 }, yaw: 0 });
  }
  for (const z of [6, 10, 20, 24]) {
    placements.push({ kind: "barrier", tile: { x: 1, z }, yaw: Math.PI / 2 });
  }
  for (const z of [8, 12, 20, 24]) {
    placements.push({ kind: "barrier", tile: { x: 29, z }, yaw: Math.PI / 2 });
  }

  placements.push(
    { kind: "watchtower", tile: { x: 2, z: 2 } },
    { kind: "watchtower", tile: { x: 29, z: 2 } },
    { kind: "watchtower", tile: { x: 2, z: 29 } },
    { kind: "watchtower", tile: { x: 29, z: 29 } },
    { kind: "watchtower", tile: { x: 28, z: 13 } },
    { kind: "watchtower", tile: { x: 28, z: 19 } },
    { kind: "sandbag", tile: { x: 28, z: 14 }, yaw: Math.PI / 2 },
    { kind: "sandbag", tile: { x: 28, z: 18 }, yaw: Math.PI / 2 },
    { kind: "sandbag", tile: { x: 29, z: 14 }, yaw: 0 },
    { kind: "sandbag", tile: { x: 29, z: 18 }, yaw: 0 },
    { kind: "hazard", tile: { x: 29, z: 15 } },
    { kind: "hazard", tile: { x: 29, z: 17 } },
    { kind: "hazard", tile: { x: 30, z: 14 } },
    { kind: "hazard", tile: { x: 30, z: 18 } },
    { kind: "fence", tile: { x: 13, z: 15 }, yaw: Math.PI / 2 },
    { kind: "fence", tile: { x: 15, z: 15 }, yaw: Math.PI / 2 },
    { kind: "fence", tile: { x: 13, z: 17 }, yaw: Math.PI / 2 },
    { kind: "container", tile: { x: 13, z: 14 } },
    { kind: "container", tile: { x: 15, z: 14 } },
    { kind: "flood", tile: { x: 15, z: 17 } },
    { kind: "stall", tile: { x: 18, z: 13 }, yaw: Math.PI },
    { kind: "canopy", tile: { x: 17, z: 13 }, yaw: Math.PI },
    { kind: "canopy", tile: { x: 19, z: 13 }, yaw: Math.PI },
    { kind: "crate", tile: { x: 19, z: 15 } },
    { kind: "crate", tile: { x: 17, z: 15 } },
    { kind: "light", tile: { x: 17, z: 15 } },
    { kind: "workshop", tile: { x: 19, z: 19 }, yaw: Math.PI },
    { kind: "workshop", tile: { x: 20, z: 19 }, yaw: Math.PI },
    { kind: "anvil", tile: { x: 18, z: 19 } },
    { kind: "rack", tile: { x: 20, z: 18 } },
    { kind: "bin", tile: { x: 21, z: 18 } },
    { kind: "scrap", tile: { x: 21, z: 19 } },
    { kind: "barrel", tile: { x: 18, z: 20 } },
    { kind: "light", tile: { x: 20, z: 20 } },
    { kind: "chem", tile: { x: 12, z: 18 }, yaw: Math.PI / 2 },
    { kind: "tank", tile: { x: 11, z: 18 } },
    { kind: "tank", tile: { x: 11, z: 19 } },
    { kind: "fence", tile: { x: 11, z: 17 }, yaw: Math.PI / 2 },
    { kind: "fence", tile: { x: 12, z: 19 } },
    { kind: "barrel", tile: { x: 12, z: 17 } },
    { kind: "crate", tile: { x: 12, z: 20 } },
    { kind: "kiosk", tile: { x: 17, z: 12 }, yaw: Math.PI },
    { kind: "shack", tile: { x: 17, z: 11 } },
    { kind: "watchtower", tile: { x: 15, z: 10 } },
    { kind: "mast", tile: { x: 15, z: 11 } },
    { kind: "ammo", tile: { x: 17, z: 10 } },
    { kind: "light", tile: { x: 15, z: 15 } },
    { kind: "light", tile: { x: 18, z: 17 } },
    { kind: "light", tile: { x: 14, z: 19 } },
    { kind: "light", tile: { x: 15, z: 12 } },
    { kind: "light", tile: { x: 27, z: 15 } },
    { kind: "flood", tile: { x: 27, z: 17 } },
  );

  const dressing: HavenPlacement[] = [
    { kind: "wreck", tile: { x: 5, z: 4 }, yaw: 0.4 },
    { kind: "shack", tile: { x: 6, z: 7 } },
    { kind: "barrel", tile: { x: 3, z: 3 } },
    { kind: "pallet", tile: { x: 5, z: 3 } },
    { kind: "scrap", tile: { x: 3, z: 6 } },
    { kind: "rock", tile: { x: 6, z: 5 } },
    { kind: "brush", tile: { x: 4, z: 8 } },
    { kind: "wreck", tile: { x: 26, z: 5 }, yaw: -0.5 },
    { kind: "shack", tile: { x: 25, z: 7 } },
    { kind: "barrel", tile: { x: 28, z: 3 } },
    { kind: "scrap", tile: { x: 27, z: 4 } },
    { kind: "rock", tile: { x: 26, z: 6 } },
    { kind: "brush", tile: { x: 25, z: 3 } },
    { kind: "wreck", tile: { x: 5, z: 26 }, yaw: 0.8 },
    { kind: "shack", tile: { x: 7, z: 27 } },
    { kind: "pallet", tile: { x: 3, z: 27 } },
    { kind: "barrel", tile: { x: 4, z: 28 } },
    { kind: "rock", tile: { x: 6, z: 26 } },
    { kind: "brush", tile: { x: 5, z: 24 } },
    { kind: "wreck", tile: { x: 26, z: 26 }, yaw: -0.3 },
    { kind: "scrap", tile: { x: 27, z: 28 } },
    { kind: "barrel", tile: { x: 28, z: 27 } },
    { kind: "rock", tile: { x: 25, z: 26 } },
    { kind: "brush", tile: { x: 26, z: 24 } },
    { kind: "pallet", tile: { x: 8, z: 12 } },
    { kind: "scrap", tile: { x: 9, z: 21 } },
    { kind: "rock", tile: { x: 24, z: 10 } },
    { kind: "brush", tile: { x: 23, z: 22 } },
    { kind: "barrel", tile: { x: 26, z: 18 } },
    { kind: "scrap", tile: { x: 25, z: 14 } },
    { kind: "rock", tile: { x: 10, z: 8 } },
    { kind: "brush", tile: { x: 11, z: 24 } },
    { kind: "pallet", tile: { x: 21, z: 8 } },
    { kind: "rock", tile: { x: 22, z: 26 } },
    { kind: "shack", tile: { x: 23, z: 12 } },
    { kind: "wreck", tile: { x: 8, z: 22 }, yaw: 0.2 },
    { kind: "tire", tile: { x: 4, z: 5 } },
    { kind: "tire", tile: { x: 27, z: 6 } },
    { kind: "tire", tile: { x: 4, z: 25 } },
    { kind: "tire", tile: { x: 27, z: 25 } },
    { kind: "bin", tile: { x: 7, z: 6 } },
  ];

  for (const item of dressing) {
    if (!clear.has(tileKey(item.tile))) {
      placements.push(item);
    }
  }

  return placements.filter((item) => {
    if (item.kind === "path" || item.kind === "alley" || item.kind === "wall") {
      return true;
    }
    return !clear.has(tileKey(item.tile));
  });
}

export function havenTallPlacementsOnClearTiles(): HavenPlacement[] {
  const clear = new Set(havenClearTiles().map(tileKey));
  return havenSceneryPlacements().filter(
    (item) => TALL_KINDS.has(item.kind) && clear.has(tileKey(item.tile)),
  );
}

export function placeHavenScenery(
  place: (root: THREE.Group, tile: TileCoord, yaw?: number) => void,
): void {
  for (const item of havenSceneryPlacements()) {
    place(createHavenProp(item.kind), item.tile, item.yaw ?? 0);
  }
}
