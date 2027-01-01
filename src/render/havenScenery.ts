import * as THREE from "three";
import type { TileCoord } from "../core/movement.ts";
import {
  havenPrimaryRoadTiles,
  havenReservedTiles,
  havenRoadTiles,
} from "../data/havenLayout.ts";
import {
  HAVEN_PEN_GATE_TILE,
  havenPenFenceTiles,
  havenPenTileKeys,
} from "../data/havenPen.ts";
import {
  HAVEN_POND_DOCK_TILES,
  HAVEN_POND_WATER_TILES,
  HAVEN_TREE_TILES,
  HAVEN_WILD_DRESSING,
  havenWildsBlockedTiles,
  havenWildsTileKeys,
} from "../data/havenWilds.ts";
import {
  HAVEN_BUILDINGS,
  createHavenBuilding,
  havenBuildingFootprintTiles,
  isHavenBuildingKind,
  type HavenBuildingKind,
} from "./havenBuildings.ts";
import {
  paintedStandard,
  type SurfaceKind,
} from "./materials.ts";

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
  | "flood"
  | "fire"
  | "sheet"
  | "tarpcontainer"
  | "workshopHall"
  | "warehouse"
  | "roadstall"
  | "mesh"
  | "plate"
  | "plank"
  | "penMesh"
  | "penGate"
  | "penCorner"
  | "trough"
  | "bones"
  | "water"
  | "dock"
  | "reed"
  | "pondRock"
  | "treeOlive"
  | "treeDark"
  | "treeDry"
  | "stump"
  | "branch"
  | HavenBuildingKind;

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
  "tarpcontainer",
  "workshopHall",
  "warehouse",
  "roadstall",
  "mesh",
  "penMesh",
  "penGate",
  "penCorner",
  "trough",
  "bones",
  "reed",
  "pondRock",
  "treeOlive",
  "treeDark",
  "treeDry",
  "stump",
  "branch",
  "dock",
  "forge",
  "vault",
  "houseTin",
  "houseConcrete",
  "houseRust",
  "guardhouse",
  "bar",
  "houseEast",
]);

const BLOCKING_KINDS = new Set<HavenPropKind>([
  "wall",
  "barrier",
  "sandbag",
  "stall",
  "canopy",
  "workshop",
  "workshopHall",
  "warehouse",
  "roadstall",
  "chem",
  "tank",
  "fence",
  "mesh",
  "penMesh",
  "penGate",
  "penCorner",
  "water",
  "treeOlive",
  "treeDark",
  "treeDry",
  "kiosk",
  "shack",
  "watchtower",
  "mast",
  "container",
  "tarpcontainer",
  "wreck",
  "forge",
  "vault",
  "houseTin",
  "houseConcrete",
  "houseRust",
  "guardhouse",
  "bar",
  "houseEast",
]);

const materialCache = new Map<string, THREE.MeshStandardMaterial>();
const geometryCache = new Map<string, THREE.BufferGeometry>();

function lambert(
  color: number,
  surface: SurfaceKind = "paint",
): THREE.MeshStandardMaterial {
  const key = `${color}:${surface}`;
  const cached = materialCache.get(key);
  if (cached) {
    return cached;
  }
  const material = paintedStandard(color, surface);
  material.userData.shared = true;
  materialCache.set(key, material);
  return material;
}

function sharedGeometry<T extends THREE.BufferGeometry>(
  key: string,
  create: () => T,
): T {
  const cached = geometryCache.get(key);
  if (cached) {
    return cached as T;
  }
  const geometry = create();
  geometry.userData.shared = true;
  geometryCache.set(key, geometry);
  return geometry;
}

function boxGeo(width: number, height: number, depth: number): THREE.BoxGeometry {
  return sharedGeometry(
    `box:${width}:${height}:${depth}`,
    () => new THREE.BoxGeometry(width, height, depth),
  );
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

function markSway(
  mesh: THREE.Mesh,
  amp: number,
  phase: number,
  axis: "x" | "z" = "z",
): void {
  mesh.userData.sway = { amp, phase, axis };
}

function addBaseGrime(
  root: THREE.Group,
  width: number,
  depth: number,
): void {
  addMesh(
    root,
    boxGeo(width, 0.08, depth),
    lambert(0x3a2e24, "dirt"),
    [0, 0.04, 0],
    undefined,
    false,
  );
}

function addLadder(
  root: THREE.Group,
  x: number,
  z: number,
  height: number,
): void {
  const wood = lambert(0x5a4634, "wood");
  addMesh(root, boxGeo(0.04, height, 0.04), wood, [x - 0.08, height / 2, z]);
  addMesh(root, boxGeo(0.04, height, 0.04), wood, [x + 0.08, height / 2, z]);
  const rungs = Math.max(3, Math.floor(height / 0.22));
  for (let i = 0; i < rungs; i += 1) {
    addMesh(
      root,
      boxGeo(0.2, 0.03, 0.03),
      wood,
      [x, 0.16 + i * (height / rungs), z],
    );
  }
}

function addLantern(
  root: THREE.Group,
  x: number,
  y: number,
  z: number,
): void {
  addMesh(root, boxGeo(0.05, 0.18, 0.05), lambert(0x3a322c, "metal"), [x, y, z]);
  addMesh(
    root,
    boxGeo(0.1, 0.1, 0.1),
    lambert(0xe8c878, "paint"),
    [x, y - 0.12, z],
  );
  const light = new THREE.PointLight(0xffc07a, 0.72, 4.4, 2);
  light.position.set(x, y - 0.12, z);
  light.userData.pulseLight = true;
  root.add(light);
}

function addRoofFrame(
  root: THREE.Group,
  width: number,
  depth: number,
  y: number,
): void {
  const metal = lambert(0x4a4038, "metal");
  addMesh(root, boxGeo(width, 0.04, 0.04), metal, [0, y, -depth / 2]);
  addMesh(root, boxGeo(width, 0.04, 0.04), metal, [0, y, depth / 2]);
  addMesh(root, boxGeo(0.04, 0.04, depth), metal, [-width / 2, y, 0]);
  addMesh(root, boxGeo(0.04, 0.04, depth), metal, [width / 2, y, 0]);
}

function tileKey(tile: TileCoord): string {
  return `${tile.x},${tile.z}`;
}

export function havenPathTiles(): TileCoord[] {
  return havenRoadTiles();
}

export function havenMainRoadTiles(): TileCoord[] {
  return havenPrimaryRoadTiles();
}

export function havenStainTiles(): Array<{
  tile: TileCoord;
  kind: "oil" | "soot" | "sand";
}> {
  const stains: Array<{ tile: TileCoord; kind: "oil" | "soot" | "sand" }> = [];
  for (const item of havenSceneryPlacements()) {
    if (item.kind === "fire") {
      stains.push({ tile: item.tile, kind: "soot" });
    } else if (item.kind === "barrel" || item.kind === "workshop" || item.kind === "anvil") {
      stains.push({ tile: item.tile, kind: "oil" });
    } else if (item.kind === "stall" || item.kind === "canopy") {
      stains.push({ tile: item.tile, kind: "sand" });
    }
  }
  return stains;
}

export function havenClearTiles(): TileCoord[] {
  return havenReservedTiles();
}

export function createCorrugatedWallProp(): THREE.Group {
  const root = new THREE.Group();
  const scrap = lambert(0x6a5a4a, "metal");
  const rustMat = lambert(0x8a4a32, "rust");
  const dark = lambert(0x3a322c, "metal");
  addMesh(root, new THREE.BoxGeometry(0.96, 1.18, 0.12), scrap, [0, 0.59, 0]);
  for (const x of [-0.32, -0.16, 0, 0.16, 0.32]) {
    addMesh(root, new THREE.BoxGeometry(0.05, 1.14, 0.04), rustMat, [x, 0.59, 0.07]);
  }
  addMesh(root, new THREE.BoxGeometry(1.0, 0.08, 0.16), dark, [0, 1.18, 0]);
  addMesh(root, new THREE.BoxGeometry(0.08, 1.22, 0.08), dark, [-0.46, 0.61, 0]);
  addMesh(root, new THREE.BoxGeometry(0.08, 1.22, 0.08), dark, [0.46, 0.61, 0]);
  addBaseGrime(root, 1.02, 0.22);
  addLantern(root, 0.38, 1.08, 0.1);
  return root;
}

export function createConcreteBarrierProp(): THREE.Group {
  const root = new THREE.Group();
  const concreteMat = lambert(0x8a8680, "concrete");
  const stripe = lambert(0xc4a15a);
  addMesh(root, new THREE.BoxGeometry(1.12, 0.46, 0.3), concreteMat, [0, 0.23, 0]);
  addMesh(root, new THREE.BoxGeometry(1.14, 0.08, 0.32), stripe, [0, 0.3, 0]);
  addBaseGrime(root, 1.16, 0.36);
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
  const packed = lambert(alley ? 0x7a6244 : 0x866844, "dirt");
  addMesh(
    root,
    new THREE.BoxGeometry(alley ? 0.62 : 0.84, 0.012, alley ? 0.62 : 0.84),
    packed,
    [0, 0.008, 0],
    undefined,
    false,
  );
  return root;
}

export function createMaraStallProp(): THREE.Group {
  const root = new THREE.Group();
  const woodMat = lambert(0x7a5a38, "wood");
  const clothMat = lambert(0x5f8f58, "cloth");
  const awning = lambert(0xc4a15a, "cloth");
  const crate = lambert(0x8a7048, "wood");
  addMesh(root, new THREE.BoxGeometry(0.08, 1.15, 0.08), woodMat, [-0.42, 0.58, -0.28]);
  addMesh(root, new THREE.BoxGeometry(0.08, 1.15, 0.08), woodMat, [0.42, 0.58, -0.28]);
  addMesh(root, new THREE.BoxGeometry(0.08, 0.95, 0.08), woodMat, [-0.42, 0.48, 0.28]);
  addMesh(root, new THREE.BoxGeometry(0.08, 0.95, 0.08), woodMat, [0.42, 0.48, 0.28]);
  addMesh(root, new THREE.BoxGeometry(0.98, 0.06, 0.72), clothMat, [0, 1.18, 0], [0.12, 0, 0]);
  const flap = addMesh(root, new THREE.BoxGeometry(0.9, 0.04, 0.18), awning, [0, 1.02, 0.34], [0.35, 0, 0]);
  markSway(flap, 0.08, 0.4, "x");
  const flag = addMesh(root, new THREE.BoxGeometry(0.18, 0.12, 0.02), clothMat, [0.46, 1.22, -0.28]);
  markSway(flag, 0.16, 1.1, "z");
  addMesh(root, new THREE.BoxGeometry(0.86, 0.08, 0.32), woodMat, [0, 0.52, 0.18]);
  addMesh(root, new THREE.BoxGeometry(0.86, 0.42, 0.08), woodMat, [0, 0.28, 0.32]);
  addMesh(root, new THREE.BoxGeometry(0.28, 0.22, 0.24), crate, [-0.28, 0.11, -0.18]);
  addMesh(root, new THREE.BoxGeometry(0.24, 0.18, 0.22), crate, [0.26, 0.09, -0.16]);
  return root;
}

export function createMarketCanopyProp(): THREE.Group {
  const root = new THREE.Group();
  const woodMat = lambert(0x6a4a30, "wood");
  const clothMat = lambert(0x8a6a3a, "cloth");
  addMesh(root, new THREE.BoxGeometry(0.07, 1.05, 0.07), woodMat, [-0.36, 0.52, -0.22]);
  addMesh(root, new THREE.BoxGeometry(0.07, 1.05, 0.07), woodMat, [0.36, 0.52, -0.22]);
  addMesh(root, new THREE.BoxGeometry(0.07, 0.9, 0.07), woodMat, [-0.36, 0.45, 0.22]);
  addMesh(root, new THREE.BoxGeometry(0.07, 0.9, 0.07), woodMat, [0.36, 0.45, 0.22]);
  const tarp = addMesh(root, new THREE.BoxGeometry(0.88, 0.05, 0.62), clothMat, [0, 1.08, 0], [0.1, 0, 0]);
  markSway(tarp, 0.05, 0.7, "x");
  addMesh(root, new THREE.BoxGeometry(0.7, 0.06, 0.28), woodMat, [0, 0.48, 0.1]);
  return root;
}

export function createHoltWorkshopProp(): THREE.Group {
  const root = new THREE.Group();
  const wood = lambert(0x6a4a30, "wood");
  const iron = lambert(0x5a5854, "metal");
  const rust = lambert(0x8a4a32, "rust");
  addMesh(root, new THREE.BoxGeometry(0.08, 1.2, 0.08), wood, [-0.42, 0.6, -0.32]);
  addMesh(root, new THREE.BoxGeometry(0.08, 0.85, 0.08), wood, [0.42, 0.42, -0.32]);
  addMesh(root, new THREE.BoxGeometry(0.08, 1.05, 0.08), wood, [-0.42, 0.52, 0.28]);
  addMesh(root, new THREE.BoxGeometry(0.08, 0.72, 0.08), wood, [0.42, 0.36, 0.28]);
  const roof = addMesh(root, new THREE.BoxGeometry(1.02, 0.06, 0.78), rust, [0, 1.12, -0.02], [0.22, 0, 0]);
  markSway(roof, 0.03, 1.4, "x");
  addMesh(root, new THREE.BoxGeometry(0.7, 0.08, 0.36), wood, [-0.08, 0.46, 0.08]);
  addMesh(root, new THREE.BoxGeometry(0.08, 0.42, 0.08), wood, [-0.34, 0.21, 0.08]);
  addMesh(root, new THREE.BoxGeometry(0.08, 0.42, 0.08), wood, [0.18, 0.21, 0.08]);
  addMesh(root, new THREE.BoxGeometry(0.28, 0.12, 0.14), iron, [0.28, 0.28, -0.08]);
  addBaseGrime(root, 1.04, 0.82);
  addLantern(root, 0.4, 0.98, 0.3);
  addRoofFrame(root, 0.96, 0.72, 1.2);
  return root;
}

export function createAnvilProp(): THREE.Group {
  const root = new THREE.Group();
  const iron = lambert(0x5a5854, "metal");
  const wood = lambert(0x6a4a30, "wood");
  addMesh(root, new THREE.BoxGeometry(0.28, 0.22, 0.22), wood, [0, 0.11, 0]);
  addMesh(root, new THREE.BoxGeometry(0.34, 0.1, 0.14), iron, [0, 0.28, 0]);
  addMesh(root, new THREE.BoxGeometry(0.12, 0.08, 0.2), iron, [0.16, 0.28, 0]);
  return root;
}

export function createWeaponRackProp(): THREE.Group {
  const root = new THREE.Group();
  const wood = lambert(0x6a4a30, "wood");
  const iron = lambert(0x6a6a62, "metal");
  const rust = lambert(0x8a4a32, "rust");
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
  const metal = lambert(0x4a5a58, "metal");
  const crate = lambert(0x3f5a52, "wood");
  const chem = lambert(0x8fd0c8);
  const drum = lambert(0x3a4a42, "metal");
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
  const metal = lambert(0x4a5a58, "metal");
  const band = lambert(0xc4a15a, "rust");
  addMesh(root, new THREE.CylinderGeometry(0.22, 0.24, 0.7, 8), metal, [0, 0.35, 0]);
  addMesh(root, new THREE.CylinderGeometry(0.23, 0.23, 0.05, 8), band, [0, 0.5, 0]);
  addMesh(root, new THREE.CylinderGeometry(0.06, 0.06, 0.16, 6), metal, [0, 0.78, 0]);
  return root;
}

export function createFenceProp(): THREE.Group {
  const root = new THREE.Group();
  const wood = lambert(0x6a5340, "wood");
  const scrap = lambert(0x6a5a4a, "metal");
  addMesh(root, new THREE.BoxGeometry(0.08, 0.85, 0.08), wood, [-0.4, 0.42, 0]);
  addMesh(root, new THREE.BoxGeometry(0.08, 0.85, 0.08), wood, [0.4, 0.42, 0]);
  addMesh(root, new THREE.BoxGeometry(0.88, 0.06, 0.05), scrap, [0, 0.62, 0]);
  addMesh(root, new THREE.BoxGeometry(0.88, 0.06, 0.05), scrap, [0, 0.32, 0]);
  return root;
}

export function createMeshFenceProp(): THREE.Group {
  const root = new THREE.Group();
  const metal = lambert(0x6a6a62, "metal");
  const rust = lambert(0x8a4a32, "rust");
  addMesh(root, boxGeo(0.05, 0.92, 0.05), metal, [-0.42, 0.46, 0]);
  addMesh(root, boxGeo(0.05, 0.92, 0.05), metal, [0.42, 0.46, 0]);
  addMesh(root, boxGeo(0.9, 0.7, 0.03), rust, [0, 0.48, 0]);
  addMesh(root, boxGeo(0.9, 0.04, 0.04), metal, [0, 0.86, 0]);
  return root;
}

export function createPenMeshProp(): THREE.Group {
  const root = new THREE.Group();
  const rust = lambert(0x8a4a32, "rust");
  const metal = lambert(0x4a4038, "metal");
  const sheet = lambert(0x6a5344, "rust");
  addMesh(root, boxGeo(0.07, 1.08, 0.07), rust, [-0.44, 0.54, 0]);
  addMesh(root, boxGeo(0.07, 1.08, 0.07), rust, [0.44, 0.54, 0]);
  addMesh(root, boxGeo(0.92, 0.04, 0.04), metal, [0, 1.02, 0]);
  addMesh(root, boxGeo(0.92, 0.04, 0.04), metal, [0, 0.28, 0]);
  for (const x of [-0.28, -0.14, 0, 0.14, 0.28]) {
    addMesh(root, boxGeo(0.025, 0.78, 0.025), metal, [x, 0.62, 0]);
  }
  for (const y of [0.42, 0.62, 0.82]) {
    addMesh(root, boxGeo(0.86, 0.02, 0.02), metal, [0, y, 0.01]);
  }
  addMesh(root, boxGeo(0.34, 0.28, 0.03), sheet, [0.18, 0.5, 0.03], [0.08, 0.1, 0.04]);
  addBaseGrime(root, 0.96, 0.16);
  return root;
}

export function createPenGateProp(): THREE.Group {
  const root = createPenMeshProp();
  const rust = lambert(0x7a4030, "rust");
  const metal = lambert(0x3a322c, "metal");
  addMesh(root, boxGeo(0.08, 1.16, 0.08), rust, [-0.22, 0.58, 0.04]);
  addMesh(root, boxGeo(0.08, 1.16, 0.08), rust, [0.22, 0.58, 0.04]);
  addMesh(root, boxGeo(0.48, 0.86, 0.04), metal, [0, 0.52, 0.05]);
  addMesh(root, boxGeo(0.1, 0.08, 0.06), lambert(0xc4a15a, "paint"), [0.16, 0.52, 0.08]);
  return root;
}

export function createPenCornerProp(): THREE.Group {
  const root = createPenMeshProp();
  const metal = lambert(0x3a322c, "metal");
  addMesh(root, boxGeo(0.1, 1.22, 0.1), metal, [0.4, 0.61, 0.08]);
  addMesh(root, new THREE.CylinderGeometry(0.035, 0.045, 1.35, 6), metal, [-0.28, 0.68, 0.18]);
  addMesh(root, boxGeo(0.22, 0.12, 0.16), lambert(0xe8c878, "paint"), [-0.18, 1.32, 0.22]);
  const light = new THREE.PointLight(0xffd8a0, 1.15, 6.6, 2);
  light.position.set(-0.16, 1.3, 0.24);
  light.userData.pulseLight = true;
  root.add(light);
  return root;
}

export function createTroughProp(): THREE.Group {
  const root = new THREE.Group();
  const rust = lambert(0x6a4a38, "rust");
  const metal = lambert(0x4a4038, "metal");
  const water = lambert(0x3a4a52, "paint");
  addMesh(root, boxGeo(0.62, 0.16, 0.28), rust, [0, 0.1, 0]);
  addMesh(root, boxGeo(0.54, 0.04, 0.2), water, [0, 0.16, 0], undefined, false);
  addMesh(root, new THREE.CylinderGeometry(0.16, 0.18, 0.34, 8), metal, [0.28, 0.17, 0.18]);
  addBaseGrime(root, 0.7, 0.42);
  return root;
}

export function createBonesProp(): THREE.Group {
  const root = new THREE.Group();
  const bone = lambert(0xc8b89a, "paint");
  const scrap = lambert(0x5a5348, "metal");
  const rust = lambert(0x8a4a32, "rust");
  addMesh(root, boxGeo(0.28, 0.04, 0.06), bone, [-0.08, 0.04, 0.04], [0, 0.4, 0.1]);
  addMesh(root, boxGeo(0.22, 0.035, 0.05), bone, [0.1, 0.035, -0.06], [0.1, -0.5, 0]);
  addMesh(root, new THREE.SphereGeometry(0.05, 6, 4), bone, [-0.18, 0.05, -0.08]);
  addMesh(root, boxGeo(0.16, 0.05, 0.12), scrap, [0.16, 0.04, 0.1], [0, 0.3, 0]);
  addMesh(root, boxGeo(0.12, 0.03, 0.1), rust, [0.02, 0.03, 0.14], [0.2, -0.2, 0]);
  return root;
}

let waterMaterial: THREE.MeshStandardMaterial | null = null;
let waterHighlightMaterial: THREE.MeshStandardMaterial | null = null;

function pondWaterMaterial(): THREE.MeshStandardMaterial {
  if (!waterMaterial) {
    waterMaterial = paintedStandard(0x2a5a58, "paint", {
      transparent: true,
      opacity: 0.84,
      roughness: 0.28,
      metalness: 0.18,
    });
    waterMaterial.userData.shared = true;
  }
  return waterMaterial;
}

function pondHighlightMaterial(): THREE.MeshStandardMaterial {
  if (!waterHighlightMaterial) {
    waterHighlightMaterial = paintedStandard(0x4a8a82, "paint", {
      transparent: true,
      opacity: 0.28,
      roughness: 0.18,
      metalness: 0.22,
    });
    waterHighlightMaterial.userData.shared = true;
  }
  return waterHighlightMaterial;
}

function cylGeo(
  radiusTop: number,
  radiusBottom: number,
  height: number,
  radial = 6,
): THREE.CylinderGeometry {
  return sharedGeometry(
    `cyl:${radiusTop}:${radiusBottom}:${height}:${radial}`,
    () => new THREE.CylinderGeometry(radiusTop, radiusBottom, height, radial),
  );
}

function crownGeo(radius: number): THREE.IcosahedronGeometry {
  return sharedGeometry(
    `crown:${radius}`,
    () => new THREE.IcosahedronGeometry(radius, 0),
  );
}

export function createPondWaterProp(): THREE.Group {
  const root = new THREE.Group();
  const water = addMesh(
    root,
    boxGeo(0.98, 0.04, 0.98),
    pondWaterMaterial(),
    [0, 0.03, 0],
    undefined,
    false,
  );
  water.userData.waterRipple = { phase: 0.4, baseY: 0.03 };
  const highlight = addMesh(
    root,
    boxGeo(0.42, 0.01, 0.28),
    pondHighlightMaterial(),
    [0.12, 0.055, -0.08],
    undefined,
    false,
  );
  highlight.userData.waterRipple = { phase: 1.3, baseY: 0.055 };
  return root;
}

export function createDockProp(): THREE.Group {
  const root = new THREE.Group();
  const wood = lambert(0x6a5340, "wood");
  const dark = lambert(0x4a3a2c, "wood");
  addMesh(root, boxGeo(0.92, 0.05, 0.42), wood, [0, 0.08, 0], undefined, false);
  addMesh(root, boxGeo(0.08, 0.16, 0.08), dark, [-0.32, 0.04, 0.16]);
  addMesh(root, boxGeo(0.08, 0.16, 0.08), dark, [0.32, 0.04, 0.16]);
  addMesh(root, boxGeo(0.08, 0.16, 0.08), dark, [-0.32, 0.04, -0.16]);
  addMesh(root, boxGeo(0.08, 0.16, 0.08), dark, [0.32, 0.04, -0.16]);
  return root;
}

export function createReedProp(): THREE.Group {
  const root = new THREE.Group();
  const reed = lambert(0x5a6a3a, "cloth");
  const dry = lambert(0x6a5a38, "cloth");
  const a = addMesh(root, cylGeo(0.012, 0.018, 0.46, 4), reed, [-0.08, 0.23, 0.02]);
  const b = addMesh(root, cylGeo(0.01, 0.016, 0.38, 4), dry, [0.06, 0.19, -0.04], [0.12, 0, 0.08]);
  const c = addMesh(root, cylGeo(0.01, 0.015, 0.42, 4), reed, [0.02, 0.21, 0.08], [-0.08, 0, -0.1]);
  markSway(a, 0.08, 0.2, "z");
  markSway(b, 0.1, 0.7, "x");
  markSway(c, 0.07, 1.1, "z");
  return root;
}

export function createPondRockProp(): THREE.Group {
  const root = new THREE.Group();
  addMesh(root, crownGeo(0.16), lambert(0x5a564c, "concrete"), [0, 0.1, 0]);
  addMesh(root, crownGeo(0.1), lambert(0x4a463e, "concrete"), [0.14, 0.07, 0.06]);
  return root;
}

function createTreeProp(
  bark: number,
  leaf: number,
  lean: number,
  crownScale: number,
): THREE.Group {
  const root = new THREE.Group();
  const trunk = lambert(bark, "wood");
  const crown = lambert(leaf, "cloth");
  addMesh(root, cylGeo(0.06, 0.1, 0.92, 5), trunk, [0, 0.46, 0], [0, 0, lean]);
  addMesh(root, crownGeo(0.34 * crownScale), crown, [0.04, 1.02, 0.02]);
  addMesh(root, crownGeo(0.24 * crownScale), crown, [-0.16, 0.9, 0.08]);
  addMesh(root, crownGeo(0.2 * crownScale), crown, [0.14, 0.86, -0.1]);
  addBaseGrime(root, 0.28, 0.28);
  return root;
}

export function createOliveTreeProp(): THREE.Group {
  return createTreeProp(0x5a4634, 0x5a6840, 0.08, 1);
}

export function createDarkTreeProp(): THREE.Group {
  return createTreeProp(0x3f3428, 0x2f4634, -0.06, 1.08);
}

export function createDryTreeProp(): THREE.Group {
  return createTreeProp(0x6a5340, 0x7a6840, 0.12, 0.9);
}

export function createStumpProp(): THREE.Group {
  const root = new THREE.Group();
  addMesh(root, cylGeo(0.12, 0.14, 0.16, 6), lambert(0x5a4634, "wood"), [0, 0.08, 0]);
  addMesh(root, cylGeo(0.1, 0.1, 0.03, 6), lambert(0x6a5340, "wood"), [0, 0.17, 0]);
  return root;
}

export function createBranchProp(): THREE.Group {
  const root = new THREE.Group();
  const wood = lambert(0x5a4634, "wood");
  addMesh(root, cylGeo(0.025, 0.035, 0.62, 5), wood, [0, 0.04, 0], [0, 0.4, Math.PI / 2]);
  addMesh(root, cylGeo(0.016, 0.022, 0.28, 4), wood, [0.16, 0.05, 0.1], [0.4, 0.8, 1.1]);
  return root;
}

export function tickHavenWater(root: THREE.Object3D, now: number): void {
  const t = now * 0.001;
  root.traverse((object) => {
    const ripple = object.userData.waterRipple as
      | { phase: number; baseY: number }
      | undefined;
    if (!ripple) {
      return;
    }
    object.position.y = ripple.baseY + Math.sin(t * 1.5 + ripple.phase) * 0.012;
    object.rotation.z = Math.sin(t * 0.85 + ripple.phase) * 0.025;
  });
}

export function createRoadPlateProp(): THREE.Group {
  const root = new THREE.Group();
  addMesh(root, boxGeo(0.72, 0.03, 0.46), lambert(0x5a5854, "metal"), [0, 0.02, 0], undefined, false);
  addMesh(root, boxGeo(0.18, 0.035, 0.46), lambert(0x8a4a32, "rust"), [0.22, 0.025, 0], undefined, false);
  return root;
}

export function createRoadPlankProp(): THREE.Group {
  const root = new THREE.Group();
  const wood = lambert(0x6a4a30, "wood");
  addMesh(root, boxGeo(0.78, 0.03, 0.16), wood, [0, 0.02, -0.16], undefined, false);
  addMesh(root, boxGeo(0.78, 0.03, 0.16), wood, [0, 0.02, 0.16], undefined, false);
  return root;
}

export function createSableKioskProp(): THREE.Group {
  const root = new THREE.Group();
  const wood = lambert(0x5a4634, "wood");
  const board = lambert(0xd8c48a, "wood");
  const cloth = lambert(0x7a5a96, "cloth");
  addMesh(root, new THREE.BoxGeometry(0.08, 1.15, 0.08), wood, [-0.28, 0.58, 0]);
  addMesh(root, new THREE.BoxGeometry(0.08, 1.15, 0.08), wood, [0.28, 0.58, 0]);
  addMesh(root, new THREE.BoxGeometry(0.7, 0.62, 0.06), board, [0, 0.78, 0.04]);
  addMesh(root, new THREE.BoxGeometry(0.74, 0.08, 0.1), cloth, [0, 1.12, 0.02]);
  addMesh(root, new THREE.BoxGeometry(0.62, 0.08, 0.28), wood, [0, 0.42, 0.16]);
  return root;
}

export function createShackProp(): THREE.Group {
  const root = new THREE.Group();
  const scrap = lambert(0x6a5a4a, "metal");
  const rust = lambert(0x8a4a32, "rust");
  const dark = lambert(0x3a322c, "metal");
  addMesh(root, new THREE.BoxGeometry(0.86, 0.72, 0.7), scrap, [0, 0.36, 0]);
  addMesh(root, new THREE.BoxGeometry(0.94, 0.08, 0.78), rust, [0, 0.78, 0], [0.12, 0, 0]);
  addMesh(root, new THREE.BoxGeometry(0.22, 0.4, 0.04), dark, [0.18, 0.28, 0.36]);
  addBaseGrime(root, 0.92, 0.76);
  addLadder(root, -0.34, 0.38, 0.78);
  addLantern(root, 0.32, 0.7, 0.38);
  addRoofFrame(root, 0.9, 0.74, 0.86);
  return root;
}

export function createWatchtowerProp(): THREE.Group {
  const root = new THREE.Group();
  const wood = lambert(0x5a4634, "wood");
  const scrap = lambert(0x6a5a4a, "metal");
  const rust = lambert(0x8a4a32, "rust");
  addMesh(root, new THREE.BoxGeometry(0.08, 1.7, 0.08), wood, [-0.28, 0.85, -0.28]);
  addMesh(root, new THREE.BoxGeometry(0.08, 1.7, 0.08), wood, [0.28, 0.85, -0.28]);
  addMesh(root, new THREE.BoxGeometry(0.08, 1.7, 0.08), wood, [-0.28, 0.85, 0.28]);
  addMesh(root, new THREE.BoxGeometry(0.08, 1.7, 0.08), wood, [0.28, 0.85, 0.28]);
  addMesh(root, new THREE.BoxGeometry(0.72, 0.08, 0.72), scrap, [0, 1.72, 0]);
  addMesh(root, new THREE.BoxGeometry(0.78, 0.28, 0.08), rust, [0, 1.9, -0.32]);
  addMesh(root, new THREE.BoxGeometry(0.78, 0.28, 0.08), rust, [0, 1.9, 0.32]);
  addMesh(root, new THREE.BoxGeometry(0.08, 0.28, 0.72), rust, [-0.32, 1.9, 0]);
  addMesh(root, new THREE.BoxGeometry(0.08, 0.28, 0.72), rust, [0.32, 1.9, 0]);
  addBaseGrime(root, 0.78, 0.78);
  addLadder(root, 0, 0.34, 1.68);
  addLantern(root, 0.28, 1.62, 0.28);
  addRoofFrame(root, 0.76, 0.76, 2.08);
  const flag = addMesh(root, new THREE.BoxGeometry(0.22, 0.14, 0.02), lambert(0xc4a15a, "cloth"), [0.18, 2.08, 0]);
  markSway(flag, 0.18, 0.2, "z");
  return root;
}

export function createRadioMastProp(): THREE.Group {
  const root = new THREE.Group();
  const metal = lambert(0x6a6a68, "metal");
  const rust = lambert(0x8a4a32, "rust");
  const wire = lambert(0x4a4038, "metal");
  addMesh(root, new THREE.CylinderGeometry(0.04, 0.06, 2.1, 6), metal, [0, 1.05, 0]);
  addMesh(root, new THREE.BoxGeometry(0.42, 0.04, 0.04), rust, [0, 1.85, 0]);
  addMesh(root, new THREE.BoxGeometry(0.02, 0.02, 0.7), wire, [0.28, 0.7, 0.28], [0.7, 0.6, 0]);
  addMesh(root, new THREE.BoxGeometry(0.02, 0.02, 0.7), wire, [-0.28, 0.7, 0.28], [0.7, -0.6, 0]);
  addMesh(root, new THREE.BoxGeometry(0.7, 0.02, 0.02), wire, [0, 0.7, -0.32], [0.7, 0, 0]);
  const cable = addMesh(root, new THREE.BoxGeometry(0.015, 0.015, 0.9), wire, [0.12, 1.55, 0.1], [0.4, 0.2, 0]);
  markSway(cable, 0.06, 0.9, "x");
  return root;
}

export function createAmmoCrateProp(): THREE.Group {
  const root = new THREE.Group();
  const crate = lambert(0x6a5a38, "wood");
  const hazard = lambert(0xc4a15a);
  addMesh(root, new THREE.BoxGeometry(0.42, 0.26, 0.3), crate, [0, 0.13, 0]);
  addMesh(root, new THREE.BoxGeometry(0.16, 0.04, 0.04), hazard, [0, 0.14, 0.16]);
  return root;
}

export function createTradeCrateProp(): THREE.Group {
  const root = new THREE.Group();
  addMesh(root, new THREE.BoxGeometry(0.36, 0.24, 0.3), lambert(0x8a7048, "wood"), [0, 0.12, 0]);
  addMesh(root, new THREE.BoxGeometry(0.38, 0.04, 0.32), lambert(0x6a5340, "wood"), [0, 0.25, 0]);
  return root;
}

export function createContainerProp(): THREE.Group {
  const root = new THREE.Group();
  const metal = lambert(0x4a463f, "metal");
  const rust = lambert(0x7a4a32, "rust");
  const trim = lambert(0x8a8680, "concrete");
  addMesh(root, new THREE.BoxGeometry(0.92, 0.7, 0.5), metal, [0, 0.38, 0]);
  addMesh(root, new THREE.BoxGeometry(0.96, 0.06, 0.54), rust, [0, 0.74, 0]);
  addMesh(root, new THREE.BoxGeometry(0.04, 0.66, 0.52), trim, [-0.44, 0.38, 0]);
  addMesh(root, new THREE.BoxGeometry(0.04, 0.66, 0.52), trim, [0.44, 0.38, 0]);
  addBaseGrime(root, 0.98, 0.56);
  return root;
}

export function createBarrelDressingProp(): THREE.Group {
  const root = new THREE.Group();
  addMesh(root, new THREE.CylinderGeometry(0.2, 0.22, 0.46, 8), lambert(0x8a4a32, "rust"), [0, 0.23, 0]);
  addMesh(root, new THREE.CylinderGeometry(0.21, 0.21, 0.04, 8), lambert(0x4a4038, "metal"), [0, 0.34, 0]);
  return root;
}

export function createPalletProp(): THREE.Group {
  const root = new THREE.Group();
  const wood = lambert(0x7a5a38, "wood");
  addMesh(root, new THREE.BoxGeometry(0.7, 0.04, 0.12), wood, [0, 0.08, -0.18]);
  addMesh(root, new THREE.BoxGeometry(0.7, 0.04, 0.12), wood, [0, 0.08, 0.18]);
  addMesh(root, new THREE.BoxGeometry(0.1, 0.08, 0.52), wood, [-0.26, 0.04, 0]);
  addMesh(root, new THREE.BoxGeometry(0.1, 0.08, 0.52), wood, [0.26, 0.04, 0]);
  return root;
}

export function createScrapPileProp(): THREE.Group {
  const root = new THREE.Group();
  addMesh(root, new THREE.BoxGeometry(0.42, 0.12, 0.28), lambert(0x8a4630, "rust"), [0, 0.08, 0], [0, 0.4, 0.1]);
  addMesh(root, new THREE.BoxGeometry(0.22, 0.1, 0.34), lambert(0x3a322c, "metal"), [0.12, 0.14, 0.06], [0.1, -0.3, 0]);
  return root;
}

export function createWreckProp(): THREE.Group {
  const root = new THREE.Group();
  const rust = lambert(0x8a4630, "rust");
  const dark = lambert(0x3a322c, "metal");
  addMesh(root, new THREE.BoxGeometry(0.95, 0.28, 0.48), rust, [0, 0.2, 0], [0, 0.35, 0.06]);
  addMesh(root, new THREE.BoxGeometry(0.4, 0.22, 0.42), dark, [0.18, 0.38, 0.04]);
  addMesh(root, new THREE.CylinderGeometry(0.12, 0.12, 0.1, 8), dark, [-0.28, 0.12, 0.22], [Math.PI / 2, 0, 0]);
  addMesh(root, new THREE.CylinderGeometry(0.12, 0.12, 0.1, 8), dark, [0.3, 0.12, -0.2], [Math.PI / 2, 0, 0]);
  return root;
}

export function createRockProp(): THREE.Group {
  const root = new THREE.Group();
  addMesh(root, new THREE.DodecahedronGeometry(0.18, 0), lambert(0x7a7468, "concrete"), [0, 0.12, 0]);
  addMesh(root, new THREE.DodecahedronGeometry(0.12, 0), lambert(0x5a564c, "concrete"), [0.16, 0.08, 0.08]);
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
  const metal = lambert(0x4a463f, "metal");
  const rust = lambert(0x8a4a32, "rust");
  addMesh(root, new THREE.BoxGeometry(0.38, 0.32, 0.3), metal, [0, 0.16, 0]);
  addMesh(root, new THREE.BoxGeometry(0.4, 0.04, 0.32), rust, [0, 0.33, 0]);
  addMesh(root, new THREE.BoxGeometry(0.16, 0.08, 0.12), rust, [0.04, 0.38, 0.02], [0.2, 0.3, 0]);
  return root;
}

export function createHubLightProp(): THREE.Group {
  const root = new THREE.Group();
  addMesh(root, new THREE.CylinderGeometry(0.04, 0.05, 1.45, 6), lambert(0x3a322c), [0, 0.72, 0]);
  addMesh(root, new THREE.BoxGeometry(0.12, 0.1, 0.12), lambert(0xe8c878), [0, 1.38, 0]);
  const light = new THREE.PointLight(0xffc07a, 1.05, 6.2, 2);
  light.position.set(0, 1.4, 0);
  light.userData.pulseLight = true;
  root.add(light);
  addBaseGrime(root, 0.18, 0.18);
  return root;
}

export function createFloodLightProp(): THREE.Group {
  const root = new THREE.Group();
  addMesh(root, new THREE.CylinderGeometry(0.05, 0.06, 1.7, 6), lambert(0x3a322c), [0, 0.85, 0]);
  addMesh(root, new THREE.BoxGeometry(0.22, 0.12, 0.16), lambert(0xe8c878), [0.08, 1.68, 0]);
  const light = new THREE.PointLight(0xffd8a0, 1.25, 7.4, 2);
  light.position.set(0.1, 1.66, 0);
  light.userData.pulseLight = true;
  root.add(light);
  addBaseGrime(root, 0.2, 0.2);
  return root;
}

export function createFireBarrelProp(): THREE.Group {
  const root = new THREE.Group();
  const rust = lambert(0x8a4a32, "rust");
  const dark = lambert(0x3a322c, "metal");
  const ember = paintedStandard(0xff8a3a, "paint", {
    emissive: 0xaa3a10,
    emissiveIntensity: 0.85,
  });
  addMesh(root, new THREE.CylinderGeometry(0.2, 0.22, 0.46, 8), rust, [0, 0.23, 0]);
  addMesh(root, new THREE.CylinderGeometry(0.21, 0.21, 0.04, 8), dark, [0, 0.42, 0]);
  addMesh(root, new THREE.CylinderGeometry(0.12, 0.16, 0.1, 7), ember, [0, 0.48, 0]);
  addMesh(root, new THREE.ConeGeometry(0.08, 0.16, 6), ember, [0.03, 0.58, 0.01]);
  const light = new THREE.PointLight(0xff9a4a, 0.82, 4.6, 2);
  light.position.set(0, 0.62, 0);
  light.userData.pulseLight = true;
  root.add(light);
  addBaseGrime(root, 0.48, 0.48);
  return root;
}

export function createRustSheetProp(): THREE.Group {
  const root = new THREE.Group();
  addMesh(root, new THREE.BoxGeometry(0.62, 0.03, 0.4), lambert(0x8a4a32, "rust"), [0, 0.04, 0], [0.04, 0.3, 0.08]);
  addMesh(root, new THREE.BoxGeometry(0.34, 0.025, 0.28), lambert(0x4a4038, "metal"), [0.16, 0.06, 0.08], [0, -0.4, 0.1]);
  return root;
}

export function createTarpContainerProp(): THREE.Group {
  const root = createContainerProp();
  const tarp = addMesh(
    root,
    new THREE.BoxGeometry(0.98, 0.05, 0.58),
    lambert(0x6a5a38, "cloth"),
    [0.04, 0.82, 0.02],
    [0.08, 0.1, 0],
  );
  markSway(tarp, 0.05, 1.6, "x");
  addMesh(root, new THREE.BoxGeometry(0.18, 0.42, 0.04), lambert(0x3a322c, "metal"), [-0.28, 0.28, 0.28], [0.2, 0.3, 0]);
  return root;
}

export function createWorkshopHallProp(): THREE.Group {
  const root = new THREE.Group();
  const metal = lambert(0x6a5a4a, "metal");
  const rust = lambert(0x8a4a32, "rust");
  const wood = lambert(0x6a4a30, "wood");
  const concrete = lambert(0x7a7670, "concrete");
  const dark = lambert(0x3a322c, "metal");
  addMesh(root, boxGeo(1.18, 0.12, 1.02), concrete, [0, 0.06, 0]);
  addMesh(root, boxGeo(1.08, 0.92, 0.86), metal, [0, 0.58, -0.04]);
  addMesh(root, boxGeo(1.16, 0.08, 0.96), rust, [0, 1.08, -0.02], [0.1, 0, 0]);
  addMesh(root, boxGeo(0.28, 0.52, 0.04), dark, [0.22, 0.38, 0.4]);
  addMesh(root, boxGeo(0.7, 0.06, 0.42), wood, [-0.08, 0.42, 0.48]);
  addMesh(root, boxGeo(0.06, 0.7, 0.06), wood, [-0.48, 0.35, 0.62]);
  addMesh(root, boxGeo(0.06, 0.7, 0.06), wood, [0.32, 0.35, 0.62]);
  const awning = addMesh(
    root,
    boxGeo(0.92, 0.04, 0.46),
    lambert(0x6a5a38, "cloth"),
    [-0.08, 0.74, 0.62],
    [0.18, 0, 0],
  );
  markSway(awning, 0.04, 0.8, "x");
  addBaseGrime(root, 1.22, 1.08);
  addLadder(root, -0.5, 0.46, 1.02);
  addLantern(root, 0.42, 0.92, 0.42);
  addRoofFrame(root, 1.12, 0.92, 1.16);
  return root;
}

export function createWarehouseProp(): THREE.Group {
  const root = new THREE.Group();
  const concrete = lambert(0x8a8680, "concrete");
  const metal = lambert(0x4a463f, "metal");
  const rust = lambert(0x7a4a32, "rust");
  const wood = lambert(0x6a4a30, "wood");
  const dark = lambert(0x2a2824, "metal");
  addMesh(root, boxGeo(1.2, 0.14, 1.04), concrete, [0, 0.07, 0]);
  addMesh(root, boxGeo(1.08, 0.88, 0.9), metal, [0, 0.58, -0.04]);
  addMesh(root, boxGeo(1.14, 0.08, 0.96), rust, [0, 1.06, -0.04]);
  addMesh(root, boxGeo(0.46, 0.62, 0.05), dark, [0.18, 0.42, 0.42]);
  addMesh(root, boxGeo(0.5, 0.08, 0.42), wood, [0.18, 0.12, 0.62], [-0.28, 0, 0]);
  addMesh(root, boxGeo(0.08, 0.08, 0.42), wood, [-0.04, 0.1, 0.62]);
  addMesh(root, boxGeo(0.08, 0.08, 0.42), wood, [0.4, 0.1, 0.62]);
  addBaseGrime(root, 1.24, 1.1);
  addLadder(root, -0.5, 0.48, 1.0);
  addLantern(root, -0.28, 0.96, 0.44);
  addRoofFrame(root, 1.1, 0.92, 1.14);
  return root;
}

export function createRoadStallProp(): THREE.Group {
  const root = new THREE.Group();
  const wood = lambert(0x6a4a30, "wood");
  const cloth = lambert(0x8a6a3a, "cloth");
  const metal = lambert(0x6a5a4a, "metal");
  addMesh(root, boxGeo(0.07, 1.12, 0.07), wood, [-0.4, 0.56, -0.26]);
  addMesh(root, boxGeo(0.07, 1.12, 0.07), wood, [0.4, 0.56, -0.26]);
  addMesh(root, boxGeo(0.07, 1.02, 0.07), wood, [-0.4, 0.51, 0.26]);
  addMesh(root, boxGeo(0.07, 1.02, 0.07), wood, [0.4, 0.51, 0.26]);
  addMesh(root, boxGeo(0.96, 0.05, 0.7), metal, [0, 1.16, 0], [0.08, 0, 0]);
  const tarp = addMesh(
    root,
    boxGeo(0.9, 0.04, 0.22),
    cloth,
    [0, 1.04, 0.34],
    [0.32, 0, 0],
  );
  markSway(tarp, 0.07, 0.5, "x");
  addMesh(root, boxGeo(0.78, 0.08, 0.3), wood, [0, 0.5, 0.12]);
  addMesh(root, boxGeo(0.78, 0.38, 0.06), wood, [0, 0.28, 0.26]);
  addBaseGrime(root, 1.02, 0.78);
  addLantern(root, 0.4, 1.02, 0.28);
  addRoofFrame(root, 0.92, 0.66, 1.22);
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
    case "mesh":
      return createMeshFenceProp();
    case "penMesh":
      return createPenMeshProp();
    case "penGate":
      return createPenGateProp();
    case "penCorner":
      return createPenCornerProp();
    case "trough":
      return createTroughProp();
    case "bones":
      return createBonesProp();
    case "water":
      return createPondWaterProp();
    case "dock":
      return createDockProp();
    case "reed":
      return createReedProp();
    case "pondRock":
      return createPondRockProp();
    case "treeOlive":
      return createOliveTreeProp();
    case "treeDark":
      return createDarkTreeProp();
    case "treeDry":
      return createDryTreeProp();
    case "stump":
      return createStumpProp();
    case "branch":
      return createBranchProp();
    case "plate":
      return createRoadPlateProp();
    case "plank":
      return createRoadPlankProp();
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
    case "fire":
      return createFireBarrelProp();
    case "sheet":
      return createRustSheetProp();
    case "tarpcontainer":
      return createTarpContainerProp();
    case "workshopHall":
      return createWorkshopHallProp();
    case "warehouse":
      return createWarehouseProp();
    case "roadstall":
      return createRoadStallProp();
    case "forge":
    case "vault":
    case "houseTin":
    case "houseConcrete":
    case "houseRust":
    case "guardhouse":
    case "bar":
    case "houseEast":
      return createHavenBuilding(kind);
  }
}

export function havenSceneryPlacements(): HavenPlacement[] {
  const placements: HavenPlacement[] = [];
  const clear = new Set(havenClearTiles().map(tileKey));
  const primary = new Set(havenPrimaryRoadTiles().map(tileKey));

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
    { kind: "fence", tile: { x: 12, z: 14 }, yaw: Math.PI / 2 },
    { kind: "fence", tile: { x: 15, z: 13 }, yaw: Math.PI / 2 },
    { kind: "fence", tile: { x: 12, z: 18 }, yaw: Math.PI / 2 },
    { kind: "container", tile: { x: 13, z: 14 } },
    { kind: "container", tile: { x: 15, z: 14 } },
    { kind: "flood", tile: { x: 15, z: 19 } },
    { kind: "stall", tile: { x: 18, z: 13 }, yaw: Math.PI },
    { kind: "canopy", tile: { x: 17, z: 13 }, yaw: Math.PI },
    { kind: "canopy", tile: { x: 19, z: 13 }, yaw: Math.PI },
    { kind: "crate", tile: { x: 20, z: 13 } },
    { kind: "crate", tile: { x: 20, z: 12 } },
    { kind: "light", tile: { x: 19, z: 12 } },
    { kind: "workshop", tile: { x: 19, z: 19 }, yaw: Math.PI },
    { kind: "workshop", tile: { x: 20, z: 19 }, yaw: Math.PI },
    { kind: "anvil", tile: { x: 18, z: 19 } },
    { kind: "rack", tile: { x: 20, z: 18 } },
    { kind: "bin", tile: { x: 21, z: 18 } },
    { kind: "scrap", tile: { x: 21, z: 19 } },
    { kind: "fire", tile: { x: 18, z: 20 } },
    { kind: "light", tile: { x: 20, z: 20 } },
    { kind: "chem", tile: { x: 12, z: 18 }, yaw: Math.PI / 2 },
    { kind: "tank", tile: { x: 11, z: 18 } },
    { kind: "tank", tile: { x: 11, z: 19 } },
    { kind: "fence", tile: { x: 10, z: 18 }, yaw: Math.PI / 2 },
    { kind: "fence", tile: { x: 12, z: 19 } },
    { kind: "fire", tile: { x: 10, z: 17 } },
    { kind: "crate", tile: { x: 12, z: 20 } },
    { kind: "kiosk", tile: { x: 17, z: 12 }, yaw: Math.PI },
    { kind: "shack", tile: { x: 17, z: 11 } },
    { kind: "watchtower", tile: { x: 15, z: 10 } },
    { kind: "mast", tile: { x: 15, z: 11 } },
    { kind: "ammo", tile: { x: 17, z: 10 } },
    { kind: "light", tile: { x: 14, z: 14 } },
    { kind: "light", tile: { x: 17, z: 19 } },
    { kind: "light", tile: { x: 14, z: 19 } },
    { kind: "light", tile: { x: 15, z: 12 } },
    { kind: "light", tile: { x: 27, z: 14 } },
    { kind: "flood", tile: { x: 27, z: 19 } },
  );

  const dressing: HavenPlacement[] = [
    { kind: "shack", tile: { x: 6, z: 6 } },
    { kind: "shack", tile: { x: 24, z: 6 } },
    { kind: "shack", tile: { x: 19, z: 26 } },
    { kind: "wreck", tile: { x: 6, z: 3 }, yaw: 0.4 },
    { kind: "wreck", tile: { x: 28, z: 8 }, yaw: -0.4 },
    { kind: "wreck", tile: { x: 4, z: 28 }, yaw: 0.6 },
    { kind: "wreck", tile: { x: 4, z: 26 }, yaw: -0.3 },
    { kind: "tarpcontainer", tile: { x: 6, z: 14 }, yaw: 0.2 },
    { kind: "fire", tile: { x: 24, z: 18 } },
    { kind: "bin", tile: { x: 6, z: 9 } },
    { kind: "pallet", tile: { x: 24, z: 21 } },
    { kind: "scrap", tile: { x: 20, z: 26 } },
    { kind: "barrel", tile: { x: 23, z: 26 } },
    { kind: "sandbag", tile: { x: 14, z: 13 }, yaw: Math.PI / 2 },
    { kind: "sheet", tile: { x: 21, z: 13 } },
    { kind: "crate", tile: { x: 12, z: 13 } },
    { kind: "barrel", tile: { x: 12, z: 14 } },
    { kind: "mast", tile: { x: 24, z: 9 } },
    { kind: "watchtower", tile: { x: 2, z: 15 } },
    { kind: "watchtower", tile: { x: 2, z: 18 } },
    { kind: "watchtower", tile: { x: 15, z: 2 } },
    { kind: "watchtower", tile: { x: 17, z: 29 } },
    { kind: "light", tile: { x: 6, z: 10 } },
    { kind: "light", tile: { x: 24, z: 21 } },
    { kind: "light", tile: { x: 20, z: 25 } },
  ];

  const occupied = new Set([
    ...clear,
    ...havenBuildingFootprintTiles().map(tileKey),
  ]);

  for (const building of HAVEN_BUILDINGS) {
    placements.push({
      kind: building.kind,
      tile: building.tile,
      yaw: building.yaw,
    });
  }

  const used = new Set([
    ...occupied,
    ...placements.map((item) => tileKey(item.tile)),
  ]);
  for (const building of HAVEN_BUILDINGS) {
    const footprint = new Set(building.footprint.map(tileKey));
    for (const tile of building.footprint) {
      for (const [dx, dz, yaw] of [
        [0, -1, 0],
        [0, 1, 0],
        [-1, 0, Math.PI / 2],
        [1, 0, Math.PI / 2],
      ] as const) {
        const next = { x: tile.x + dx, z: tile.z + dz };
        const key = tileKey(next);
        if (
          next.x < 1 ||
          next.z < 1 ||
          next.x > 30 ||
          next.z > 30 ||
          footprint.has(key) ||
          used.has(key)
        ) {
          continue;
        }
        const wallFacing =
          (building.tile.x <= 8 && dx === -1) ||
          (building.tile.x >= 20 && dx === 1) ||
          (building.tile.z <= 6 && dz === -1) ||
          (building.tile.z >= 24 && dz === 1);
        if (!wallFacing) {
          continue;
        }
        used.add(key);
        placements.push({
          kind: building.tile.x <= 8 || building.tile.x >= 20 ? "mesh" : "fence",
          tile: next,
          yaw,
        });
      }
    }
  }

  const edgeClusters: HavenPlacement[] = [
    { kind: "tire", tile: { x: 3, z: 3 } },
    { kind: "pallet", tile: { x: 5, z: 3 } },
    { kind: "tank", tile: { x: 11, z: 3 } },
    { kind: "light", tile: { x: 6, z: 4 } },
    { kind: "tire", tile: { x: 5, z: 28 } },
    { kind: "pallet", tile: { x: 6, z: 28 } },
    { kind: "container", tile: { x: 8, z: 28 } },
    { kind: "light", tile: { x: 6, z: 27 } },
    { kind: "tire", tile: { x: 28, z: 3 } },
    { kind: "pallet", tile: { x: 24, z: 3 } },
    { kind: "tank", tile: { x: 23, z: 3 } },
    { kind: "light", tile: { x: 24, z: 8 } },
    { kind: "container", tile: { x: 23, z: 28 } },
    { kind: "scrap", tile: { x: 12, z: 28 } },
    { kind: "pallet", tile: { x: 18, z: 28 } },
    { kind: "tank", tile: { x: 17, z: 28 } },
    { kind: "barrier", tile: { x: 12, z: 2 } },
    { kind: "sandbag", tile: { x: 20, z: 2 } },
    { kind: "barrier", tile: { x: 12, z: 29 } },
    { kind: "sandbag", tile: { x: 22, z: 29 } },
  ];

  const penTiles = havenPenTileKeys();
  for (const tile of havenPenFenceTiles()) {
    const key = tileKey(tile);
    if (used.has(key) || clear.has(key)) {
      continue;
    }
    used.add(key);
    const corner =
      (tile.x === 24 || tile.x === 28) && (tile.z === 26 || tile.z === 29);
    const gate = tile.x === HAVEN_PEN_GATE_TILE.x && tile.z === HAVEN_PEN_GATE_TILE.z;
    const yaw = tile.x === 24 || tile.x === 28 ? Math.PI / 2 : 0;
    placements.push({
      kind: gate ? "penGate" : corner && tile.x === 28 && tile.z === 26 ? "penCorner" : "penMesh",
      tile,
      yaw,
    });
  }
  for (const item of [
    { kind: "trough" as const, tile: { x: 25, z: 27 } },
    { kind: "crate" as const, tile: { x: 26, z: 28 } },
    { kind: "bones" as const, tile: { x: 27, z: 28 } },
  ]) {
    const key = tileKey(item.tile);
    if (!used.has(key) && !clear.has(key)) {
      used.add(key);
      placements.push(item);
    }
  }

  const wildsTiles = havenWildsTileKeys();
  for (const tile of HAVEN_POND_WATER_TILES) {
    const key = tileKey(tile);
    if (used.has(key) || clear.has(key)) {
      continue;
    }
    used.add(key);
    placements.push({ kind: "water", tile: { ...tile } });
  }
  for (const tile of HAVEN_POND_DOCK_TILES) {
    const key = tileKey(tile);
    if (used.has(key) || clear.has(key)) {
      continue;
    }
    used.add(key);
    placements.push({ kind: "dock", tile: { ...tile }, yaw: 0 });
  }
  for (const item of HAVEN_TREE_TILES) {
    const key = tileKey(item.tile);
    if (used.has(key) || clear.has(key)) {
      continue;
    }
    used.add(key);
    placements.push({ kind: item.kind, tile: { ...item.tile }, yaw: item.yaw });
  }
  for (const item of HAVEN_WILD_DRESSING) {
    const key = tileKey(item.tile);
    if (used.has(key) || clear.has(key)) {
      continue;
    }
    used.add(key);
    placements.push({ kind: item.kind, tile: { ...item.tile }, yaw: item.yaw });
  }

  for (const item of [...dressing, ...edgeClusters]) {
    if (
      !used.has(tileKey(item.tile)) &&
      !penTiles.has(tileKey(item.tile)) &&
      !wildsTiles.has(tileKey(item.tile))
    ) {
      used.add(tileKey(item.tile));
      placements.push(item);
    }
  }

  placements.push(
    { kind: "plate", tile: { x: 28, z: 16 } },
    { kind: "plate", tile: { x: 29, z: 16 } },
    { kind: "plank", tile: { x: 26, z: 16 } },
    { kind: "plank", tile: { x: 27, z: 16 } },
  );

  return placements.filter((item) => {
    if (
      item.kind === "path" ||
      item.kind === "alley" ||
      item.kind === "wall" ||
      item.kind === "plate" ||
      item.kind === "plank"
    ) {
      return true;
    }
    return !clear.has(tileKey(item.tile));
  });
}

export function havenBuildingZones(): Array<{ kind: string; zone: string; tile: TileCoord }> {
  return HAVEN_BUILDINGS.map((building) => ({
    kind: building.kind,
    zone: building.zone,
    tile: building.tile,
  }));
}

export function havenBlockedTiles(): TileCoord[] {
  const reserved = new Set(havenReservedTiles().map(tileKey));
  const blocked = new Map<string, TileCoord>();
  for (const item of havenSceneryPlacements()) {
    if (!BLOCKING_KINDS.has(item.kind) || reserved.has(tileKey(item.tile))) {
      continue;
    }
    blocked.set(tileKey(item.tile), item.tile);
  }
  for (const tile of havenBuildingFootprintTiles()) {
    if (!reserved.has(tileKey(tile))) {
      blocked.set(tileKey(tile), tile);
    }
  }
  for (const tile of havenWildsBlockedTiles()) {
    if (!reserved.has(tileKey(tile))) {
      blocked.set(tileKey(tile), tile);
    }
  }
  return [...blocked.values()];
}

export function havenBlockedTileKeys(): Set<string> {
  return new Set(havenBlockedTiles().map(tileKey));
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
    if (item.kind === "path" || item.kind === "alley") {
      continue;
    }
    const root = isHavenBuildingKind(item.kind)
      ? createHavenBuilding(item.kind)
      : createHavenProp(item.kind);
    place(root, item.tile, item.yaw ?? 0);
  }
}
