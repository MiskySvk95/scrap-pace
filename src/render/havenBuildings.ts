import * as THREE from "three";
import type { TileCoord } from "../core/movement.ts";
import {
  paintedStandard,
  type SurfaceKind,
} from "./materials.ts";

export type HavenBuildingKind =
  | "forge"
  | "vault"
  | "houseTin"
  | "houseConcrete"
  | "houseRust"
  | "guardhouse"
  | "bar"
  | "houseEast";

export type RoofStyle = "pitch" | "shed" | "corrugated";
export type OpeningStyle = "door" | "garage";

export interface BuildingSpec {
  width: number;
  depth: number;
  wallHeight: number;
  wallHeights: [number, number, number, number];
  wallColor: number;
  wallSurface: SurfaceKind;
  roofColor: number;
  roofSurface: SurfaceKind;
  roofStyle: RoofStyle;
  opening: OpeningStyle;
  windows: boolean;
  shutters: boolean;
  leanTo: boolean;
  ladder: boolean;
  chimney: boolean;
  pipe: boolean;
  accent: number;
}

export interface HavenBuildingPlacement {
  kind: HavenBuildingKind;
  tile: TileCoord;
  yaw: number;
  footprint: TileCoord[];
  zone: string;
}

const materialCache = new Map<string, THREE.MeshStandardMaterial>();
const geometryCache = new Map<string, THREE.BufferGeometry>();

function mat(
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

function box(width: number, height: number, depth: number): THREE.BoxGeometry {
  const key = `box:${width}:${height}:${depth}`;
  const cached = geometryCache.get(key);
  if (cached) {
    return cached as THREE.BoxGeometry;
  }
  const geometry = new THREE.BoxGeometry(width, height, depth);
  geometry.userData.shared = true;
  geometryCache.set(key, geometry);
  return geometry;
}

function addMesh(
  root: THREE.Group,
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

function addLantern(root: THREE.Group, x: number, y: number, z: number): void {
  addMesh(root, box(0.05, 0.2, 0.05), mat(0x3a322c, "metal"), [x, y, z]);
  addMesh(root, box(0.11, 0.11, 0.11), mat(0xe8c878, "paint"), [x, y - 0.14, z]);
  const light = new THREE.PointLight(0xffc07a, 0.88, 5.2, 2);
  light.position.set(x, y - 0.14, z);
  light.userData.pulseLight = true;
  root.add(light);
}

function addLadder(root: THREE.Group, x: number, z: number, height: number): void {
  const wood = mat(0x5a4634, "wood");
  addMesh(root, box(0.04, height, 0.04), wood, [x - 0.09, height / 2, z]);
  addMesh(root, box(0.04, height, 0.04), wood, [x + 0.09, height / 2, z]);
  const rungs = Math.max(4, Math.floor(height / 0.24));
  for (let i = 0; i < rungs; i += 1) {
    addMesh(root, box(0.22, 0.03, 0.03), wood, [x, 0.18 + i * (height / rungs), z]);
  }
}

function addWalls(root: THREE.Group, spec: BuildingSpec): void {
  const wall = mat(spec.wallColor, spec.wallSurface);
  const dark = mat(0x2a2420, "metal");
  const [hN, hE, hS, hW] = spec.wallHeights;
  const w = spec.width;
  const d = spec.depth;
  const t = 0.08;
  addMesh(root, box(w, hN, t), wall, [0, hN / 2, -d / 2]);
  addMesh(root, box(t, hE, d), wall, [w / 2, hE / 2, 0]);
  addMesh(root, box(t, hW, d), wall, [-w / 2, hW / 2, 0]);

  const openingW = spec.opening === "garage" ? 0.72 : 0.38;
  const openingH = spec.opening === "garage" ? Math.min(1.05, hS - 0.12) : 0.78;
  const side = (w - openingW) / 2;
  addMesh(root, box(side, hS, t), wall, [-(openingW / 2 + side / 2), hS / 2, d / 2]);
  addMesh(root, box(side, hS, t), wall, [openingW / 2 + side / 2, hS / 2, d / 2]);
  addMesh(
    root,
    box(openingW, Math.max(0.12, hS - openingH), t),
    wall,
    [0, openingH + (hS - openingH) / 2, d / 2],
  );
  addMesh(root, box(openingW - 0.04, openingH - 0.04, 0.04), dark, [0, openingH / 2, d / 2 - 0.02]);
  if (spec.opening === "garage") {
    addMesh(root, box(openingW, 0.04, 0.05), mat(spec.accent, "rust"), [0, openingH, d / 2 + 0.02]);
  } else {
    addMesh(root, box(0.04, openingH, 0.05), mat(spec.accent, "wood"), [openingW / 2 - 0.04, openingH / 2, d / 2 + 0.02]);
  }
}

function addWindows(root: THREE.Group, spec: BuildingSpec): void {
  if (!spec.windows) {
    return;
  }
  const glass = mat(0x8aa0a8, "metal");
  const shutter = mat(spec.accent, "wood");
  const spots: Array<[number, number, number, number]> = [
    [-spec.width / 2 - 0.01, 0.72, -0.28, Math.PI / 2],
    [spec.width / 2 + 0.01, 0.78, 0.22, Math.PI / 2],
    [-0.42, 0.74, -spec.depth / 2 - 0.01, 0],
  ];
  for (const [x, y, z, yaw] of spots) {
    const pane = addMesh(root, box(0.28, 0.26, 0.04), glass, [x, y, z], [0, yaw, 0]);
    pane.castShadow = false;
    if (spec.shutters) {
      addMesh(root, box(0.08, 0.28, 0.03), shutter, [x - 0.16, y, z], [0, yaw, 0]);
      addMesh(root, box(0.08, 0.28, 0.03), shutter, [x + 0.16, y, z], [0, yaw, 0]);
    }
  }
}

function addRoof(root: THREE.Group, spec: BuildingSpec): void {
  const roof = mat(spec.roofColor, spec.roofSurface);
  const ridge = mat(0x3a322c, "metal");
  const w = spec.width + 0.28;
  const d = spec.depth + 0.28;
  const y = Math.max(...spec.wallHeights) + 0.04;
  if (spec.roofStyle === "pitch") {
    addMesh(root, box(w, 0.06, d / 2 + 0.04), roof, [0, y + 0.16, -d / 4], [0.38, 0, 0]);
    addMesh(root, box(w, 0.06, d / 2 + 0.04), roof, [0, y + 0.16, d / 4], [-0.38, 0, 0]);
    addMesh(root, box(w + 0.04, 0.05, 0.08), ridge, [0, y + 0.34, 0]);
    return;
  }
  const tilt = spec.roofStyle === "corrugated" ? 0.16 : 0.22;
  addMesh(root, box(w, 0.06, d), roof, [0, y + 0.1, 0], [tilt, 0, 0]);
  if (spec.roofStyle === "corrugated") {
    for (const x of [-0.55, -0.28, 0, 0.28, 0.55]) {
      addMesh(root, box(0.04, 0.05, d - 0.04), ridge, [x, y + 0.14, 0], [tilt, 0, 0]);
    }
  }
}

function addLeanTo(root: THREE.Group, spec: BuildingSpec): void {
  if (!spec.leanTo) {
    return;
  }
  const wood = mat(0x6a4a30, "wood");
  const cloth = mat(spec.accent, "cloth");
  const x = spec.width / 2 + 0.28;
  addMesh(root, box(0.06, 0.92, 0.06), wood, [x, 0.46, -0.42]);
  addMesh(root, box(0.06, 0.82, 0.06), wood, [x, 0.41, 0.42]);
  addMesh(root, box(0.62, 0.05, 1.05), cloth, [x - 0.08, 0.92, 0], [0, 0, -0.18]);
}

function addStack(root: THREE.Group, spec: BuildingSpec): void {
  if (spec.chimney) {
    addMesh(root, box(0.16, 0.55, 0.16), mat(0x6a6258, "concrete"), [0.42, spec.wallHeight + 0.42, -0.28]);
    addMesh(root, box(0.2, 0.05, 0.2), mat(0x3a322c, "metal"), [0.42, spec.wallHeight + 0.7, -0.28]);
  }
  if (spec.pipe) {
    addMesh(root, box(0.08, 0.7, 0.08), mat(0x6a6a68, "metal"), [-0.46, spec.wallHeight + 0.28, 0.18]);
    addMesh(root, box(0.22, 0.08, 0.08), mat(0x8a4a32, "rust"), [-0.36, spec.wallHeight + 0.58, 0.18]);
  }
}

export function createPostApoBuilding(spec: BuildingSpec): THREE.Group {
  const root = new THREE.Group();
  addMesh(
    root,
    box(spec.width + 0.12, 0.1, spec.depth + 0.12),
    mat(0x3a2e24, "dirt"),
    [0, 0.05, 0],
  );
  addMesh(
    root,
    box(spec.width + 0.04, 0.12, spec.depth + 0.04),
    mat(0x5a564c, "concrete"),
    [0, 0.12, 0],
  );
  addWalls(root, spec);
  addWindows(root, spec);
  addRoof(root, spec);
  addLeanTo(root, spec);
  addStack(root, spec);
  if (spec.ladder) {
    addLadder(root, -spec.width / 2 + 0.16, spec.depth / 2 + 0.06, spec.wallHeight);
  }
  addLantern(root, spec.width / 2 - 0.18, 1.12, spec.depth / 2 + 0.08);
  return root;
}

const BUILDING_SPECS: Record<HavenBuildingKind, BuildingSpec> = {
  forge: {
    width: 1.72,
    depth: 1.72,
    wallHeight: 1.28,
    wallHeights: [1.28, 1.18, 1.34, 1.22],
    wallColor: 0x7a5e4c,
    wallSurface: "metal",
    roofColor: 0x8a4a32,
    roofSurface: "rust",
    roofStyle: "corrugated",
    opening: "garage",
    windows: true,
    shutters: false,
    leanTo: true,
    ladder: true,
    chimney: true,
    pipe: true,
    accent: 0xc4a15a,
  },
  vault: {
    width: 1.78,
    depth: 1.7,
    wallHeight: 1.42,
    wallHeights: [1.42, 1.42, 1.38, 1.46],
    wallColor: 0x7c7972,
    wallSurface: "concrete",
    roofColor: 0x4a463f,
    roofSurface: "metal",
    roofStyle: "shed",
    opening: "garage",
    windows: true,
    shutters: true,
    leanTo: false,
    ladder: true,
    chimney: false,
    pipe: true,
    accent: 0xc4a15a,
  },
  houseTin: {
    width: 1.62,
    depth: 1.58,
    wallHeight: 1.16,
    wallHeights: [1.16, 1.08, 1.2, 1.12],
    wallColor: 0x9a9488,
    wallSurface: "metal",
    roofColor: 0x6a7a62,
    roofSurface: "rust",
    roofStyle: "pitch",
    opening: "door",
    windows: true,
    shutters: true,
    leanTo: true,
    ladder: false,
    chimney: true,
    pipe: false,
    accent: 0x7a5a38,
  },
  houseConcrete: {
    width: 1.66,
    depth: 1.6,
    wallHeight: 1.24,
    wallHeights: [1.24, 1.18, 1.28, 1.2],
    wallColor: 0x8a8680,
    wallSurface: "concrete",
    roofColor: 0x5a4634,
    roofSurface: "wood",
    roofStyle: "shed",
    opening: "door",
    windows: true,
    shutters: true,
    leanTo: false,
    ladder: true,
    chimney: false,
    pipe: true,
    accent: 0x6a5340,
  },
  houseRust: {
    width: 1.6,
    depth: 1.56,
    wallHeight: 1.12,
    wallHeights: [1.12, 1.04, 1.18, 1.08],
    wallColor: 0x8a5640,
    wallSurface: "rust",
    roofColor: 0x4a4038,
    roofSurface: "metal",
    roofStyle: "corrugated",
    opening: "door",
    windows: true,
    shutters: false,
    leanTo: true,
    ladder: true,
    chimney: true,
    pipe: false,
    accent: 0x8a6a3a,
  },
  guardhouse: {
    width: 1.7,
    depth: 1.64,
    wallHeight: 1.36,
    wallHeights: [1.36, 1.48, 1.32, 1.4],
    wallColor: 0x6c6a62,
    wallSurface: "concrete",
    roofColor: 0x6a5a38,
    roofSurface: "metal",
    roofStyle: "shed",
    opening: "door",
    windows: true,
    shutters: true,
    leanTo: false,
    ladder: true,
    chimney: false,
    pipe: true,
    accent: 0xc4a15a,
  },
  bar: {
    width: 1.84,
    depth: 1.7,
    wallHeight: 1.3,
    wallHeights: [1.3, 1.22, 1.34, 1.26],
    wallColor: 0x7a5640,
    wallSurface: "wood",
    roofColor: 0x8a5a32,
    roofSurface: "rust",
    roofStyle: "pitch",
    opening: "door",
    windows: true,
    shutters: true,
    leanTo: true,
    ladder: false,
    chimney: true,
    pipe: false,
    accent: 0xc4a15a,
  },
  houseEast: {
    width: 1.64,
    depth: 1.58,
    wallHeight: 1.18,
    wallHeights: [1.18, 1.1, 1.22, 1.14],
    wallColor: 0x7c7468,
    wallSurface: "metal",
    roofColor: 0x7a5a48,
    roofSurface: "rust",
    roofStyle: "pitch",
    opening: "door",
    windows: true,
    shutters: true,
    leanTo: false,
    ladder: true,
    chimney: false,
    pipe: true,
    accent: 0x5a6a58,
  },
};

function footprint2x2(x: number, z: number): TileCoord[] {
  return [
    { x, z },
    { x: x + 1, z },
    { x, z: z + 1 },
    { x: x + 1, z: z + 1 },
  ];
}

export const HAVEN_BUILDINGS: readonly HavenBuildingPlacement[] = [
  {
    kind: "houseTin",
    tile: { x: 3, z: 4 },
    yaw: Math.PI / 2,
    footprint: footprint2x2(3, 4),
    zone: "west block",
  },
  {
    kind: "vault",
    tile: { x: 3, z: 7 },
    yaw: Math.PI / 2,
    footprint: footprint2x2(3, 7),
    zone: "west block",
  },
  {
    kind: "houseConcrete",
    tile: { x: 3, z: 10 },
    yaw: Math.PI / 2,
    footprint: footprint2x2(3, 10),
    zone: "west block",
  },
  {
    kind: "houseRust",
    tile: { x: 8, z: 3 },
    yaw: Math.PI,
    footprint: footprint2x2(8, 3),
    zone: "west block",
  },
  {
    kind: "houseEast",
    tile: { x: 26, z: 5 },
    yaw: -Math.PI / 2,
    footprint: footprint2x2(26, 5),
    zone: "east block",
  },
  {
    kind: "guardhouse",
    tile: { x: 26, z: 19 },
    yaw: -Math.PI / 2,
    footprint: footprint2x2(26, 19),
    zone: "east block",
  },
  {
    kind: "bar",
    tile: { x: 26, z: 22 },
    yaw: -Math.PI / 2,
    footprint: footprint2x2(26, 22),
    zone: "east block",
  },
  {
    kind: "forge",
    tile: { x: 21, z: 26 },
    yaw: Math.PI,
    footprint: footprint2x2(21, 26),
    zone: "south workshop block",
  },
];

export function isHavenBuildingKind(kind: string): kind is HavenBuildingKind {
  return kind in BUILDING_SPECS;
}

export function createHavenBuilding(kind: HavenBuildingKind): THREE.Group {
  const root = createPostApoBuilding(BUILDING_SPECS[kind]);
  root.userData.havenKind = kind;
  root.userData.building = true;
  return root;
}

export function havenBuildingFootprintTiles(): TileCoord[] {
  const tiles = new Map<string, TileCoord>();
  for (const building of HAVEN_BUILDINGS) {
    for (const tile of building.footprint) {
      tiles.set(`${tile.x},${tile.z}`, tile);
    }
  }
  return [...tiles.values()];
}
