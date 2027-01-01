import * as THREE from "three";
import type { TileCoord } from "../core/movement.ts";
import type { EquipmentMap, ItemCatalog } from "../core/types.ts";
import {
  applyHumanoidEquipment,
  humanoidRigFrom,
  setHumanoidMotion,
  tickHumanoid,
} from "./humanoidBuilder.ts";
import {
  swapWithHavenGateOverride,
  tagPickableMeshes,
} from "./modelLoader.ts";
import { havenPenFloorTiles } from "../data/havenPen.ts";
import {
  havenGroveTiles,
  havenPondShoreTiles,
  havenPondWaterTiles,
} from "../data/havenWilds.ts";
import {
  havenMainRoadTiles,
  havenPathTiles,
  havenStainTiles,
  placeHavenScenery,
  tickHavenWater,
} from "./havenScenery.ts";
import { createHavenFolk, type HavenFolkHandle } from "./havenFolk.ts";
import {
  createHavenAtmosphere,
  tickSwayingDetails,
} from "./atmosphere.ts";
import {
  createBarrelProp,
  createBarrierProp,
  createMarkerPlaceholder,
  createPlayerPlaceholder,
  createWreckProp,
  disposeObject3D,
  placeholderKindForMarker,
} from "./placeholders.ts";
import { createDirtTextures, type TerrainPalette } from "./terrain.ts";
import { flatStandard, isFlatShadedMaterial } from "./materials.ts";
import {
  contactShadowRadiusForKind,
  createContactShadow,
  disposeContactShadowResources,
} from "./contactShadow.ts";

export interface SceneMarker {
  id: string;
  label: string;
  tile: TileCoord;
  color: number;
  shape?: "pillar" | "crate";
}

export interface GridSceneOptions {
  canvas: HTMLCanvasElement;
  widthTiles?: number;
  heightTiles?: number;
  tileSize?: number;
  startTile?: TileCoord;
  markers?: readonly SceneMarker[];
  onTileClick?: (tile: TileCoord) => void;
  onMarkerClick?: (markerId: string) => void;
}

export interface GridSceneHandle {
  resize: () => void;
  dispose: () => void;
  getCameraState: () => CameraState;
  setPlayerTile: (tile: TileCoord) => void;
  setDestination: (tile: TileCoord | null) => void;
  setMarkerVisible: (markerId: string, visible: boolean) => void;
  upsertMarker: (marker: SceneMarker) => void;
  removeMarker: (markerId: string) => void;
  loadZone: (options: {
    markers: readonly SceneMarker[];
    mood: TerrainPalette;
    startTile: TileCoord;
  }) => void;
  setFollowCamera: (enabled: boolean) => void;
  getFollowCamera: () => boolean;
  playCombatFx: (fx: CombatFxPlay) => void;
  setMarkerHp: (markerId: string, hp: number | null, maxHp?: number) => void;
  setPlayerHp: (hp: number, maxHp: number) => void;
  setPlayerEquipment: (
    equipment: EquipmentMap,
    catalog: ItemCatalog,
    ownedItemIds?: ReadonlySet<string>,
  ) => void;
}

export type ProjectileKind = "arrow" | "bolt" | "javelin" | "thrown" | "enemy";

export interface CombatFxPlay {
  from: TileCoord;
  to: TileCoord;
  projectile: ProjectileKind | null;
  hit: boolean;
  damage: number;
  flash: "player" | "target";
  targetMarkerId?: string;
}

export interface CameraState {
  targetX: number;
  targetZ: number;
  yaw: number;
  pitch: number;
  distance: number;
}

const MIN_DISTANCE = 6;
const MAX_DISTANCE = 42;
const MIN_PITCH = 0.38;
const MAX_PITCH = 1.12;
const CLICK_THRESHOLD_PX = 5;
const HAVEN_SKY = 0x8d6a48;
const HAVEN_FOG = 0x6e5340;
const HAVEN_FOG_DENSITY = 0.009;
const RUSTYARD_SKY = 0xb88852;
const FOLLOW_RESUME_MS = 1800;
const FOLLOW_LERP = 0.14;

interface MarkerView {
  id: string;
  tile: TileCoord;
  root: THREE.Group;
  pickMeshes: THREE.Mesh[];
  materials: THREE.MeshStandardMaterial[];
  label: THREE.Sprite;
  contactShadow: THREE.Mesh;
  markerVisible: boolean;
  hpBar: THREE.Sprite | null;
  hp: number | null;
  maxHp: number | null;
}

function createLabelSprite(text: string): THREE.Sprite {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 40;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Could not create marker label canvas");
  }
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "rgba(16, 15, 12, 0.42)";
  ctx.beginPath();
  ctx.roundRect(6, 8, 244, 24, 5);
  ctx.fill();
  ctx.fillStyle = "rgba(214, 206, 184, 0.78)";
  ctx.font = "500 13px Consolas, monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, 128, 20, 232);

  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  const material = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthTest: false,
    opacity: 0.82,
  });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(1.85, 0.34, 1);
  sprite.center.set(0.5, 0);
  return sprite;
}

function setLabelShown(view: MarkerView, shown: boolean | "dim"): void {
  view.label.visible = view.markerVisible;
  const material = view.label.material;
  material.opacity = shown === true ? 0.78 : shown === "dim" ? 0.28 : 0;
  material.depthWrite = false;
}

function createHpBarSprite(hp: number, maxHp: number): THREE.Sprite {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 12;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Could not create HP bar canvas");
  }
  const ratio = Math.max(0, Math.min(1, hp / Math.max(maxHp, 1)));
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "rgba(12, 12, 10, 0.82)";
  ctx.fillRect(0, 2, 64, 8);
  ctx.fillStyle = ratio > 0.35 ? "#39ff14" : "#d44538";
  ctx.fillRect(1, 3, Math.round(62 * ratio), 6);
  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  const material = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthTest: false,
  });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(0.78, 0.14, 1);
  sprite.center.set(0.5, 0);
  return sprite;
}

function disposeSpriteMaps(sprite: THREE.Sprite): void {
  const material = sprite.material;
  material.map?.dispose();
  material.dispose();
}

function createHitSplatSprite(text: string, hit: boolean): THREE.Sprite {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 96;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Could not create hit splat canvas");
  }
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = hit ? "rgba(92, 28, 18, 0.9)" : "rgba(28, 40, 62, 0.88)";
  ctx.strokeStyle = hit ? "#ff9900" : "#8aa0c4";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(18, 22, 220, 52, 8);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = hit ? "#ffb15a" : "#c5d4ea";
  ctx.font = "700 32px Consolas, monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, 128, 50, 220);

  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  const material = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthTest: false,
  });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(1.15, 0.42, 1);
  sprite.center.set(0.5, 0.5);
  return sprite;
}

function createProjectileMesh(kind: ProjectileKind): THREE.Group {
  const root = new THREE.Group();
  const shaftColor =
    kind === "enemy" ? 0x3a342c : kind === "bolt" ? 0x6a5a48 : 0x8a7048;
  const tipColor =
    kind === "enemy" ? 0xc4a15a : kind === "arrow" ? 0xe8d48a : 0xd8c48a;
  const shaftLen = kind === "javelin" || kind === "thrown" ? 0.86 : 0.64;
  const shaftRad = kind === "javelin" || kind === "thrown" ? 0.055 : 0.032;
  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(shaftRad, shaftRad, shaftLen, 6),
    flatStandard(shaftColor),
  );
  shaft.rotation.x = Math.PI / 2;
  root.add(shaft);

  const tip = new THREE.Mesh(
    new THREE.ConeGeometry(shaftRad * 1.8, kind === "thrown" ? 0.16 : 0.12, 6),
    flatStandard(tipColor, {
      emissive: kind === "enemy" ? 0x6a4a18 : 0x443311,
    }),
  );
  tip.rotation.x = Math.PI / 2;
  tip.position.z = shaftLen / 2 + 0.05;
  root.add(tip);

  if (kind === "arrow" || kind === "bolt") {
    const fletch = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.02, 0.16),
      flatStandard(kind === "arrow" ? 0xfff1b8 : 0xf0d48a, {
        emissive: 0x886633,
      }),
    );
    fletch.position.z = -shaftLen / 2 + 0.04;
    root.add(fletch);
  } else if (kind === "thrown") {
    const blade = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.02, 0.22),
      flatStandard(0x9a9080),
    );
    blade.position.z = shaftLen / 2 - 0.02;
    blade.rotation.z = 0.4;
    root.add(blade);
  }

  root.traverse((object) => {
    if (object instanceof THREE.Mesh) {
      object.castShadow = false;
      object.receiveShadow = false;
    }
  });
  return root;
}

function faceYaw(from: { x: number; z: number }, to: { x: number; z: number }): number | null {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  if (dx === 0 && dz === 0) {
    return null;
  }
  return Math.atan2(dx, dz);
}

/**
 * Placeholder tile-grid scene with free OSRS-style camera controls.
 * Left-click selects a tile or marker, left-drag pans, right/middle-drag orbits.
 */
export function createGridScene(options: GridSceneOptions): GridSceneHandle {
  const widthTiles = options.widthTiles ?? 32;
  const heightTiles = options.heightTiles ?? 32;
  const tileSize = options.tileSize ?? 1;
  const canvas = options.canvas;
  const startTile = options.startTile ?? {
    x: Math.floor(widthTiles / 2),
    z: Math.floor(heightTiles / 2),
  };

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setClearColor(HAVEN_SKY, 1);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.22;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(HAVEN_SKY);
  scene.fog = new THREE.FogExp2(HAVEN_FOG, HAVEN_FOG_DENSITY);

  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 200);
  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();

  const hemi = new THREE.HemisphereLight(0xa8b6c4, 0x2c221a, 0.48);
  const sun = new THREE.DirectionalLight(0xf0b45a, 1.88);
  sun.position.set(14, 24, 10);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.near = 2;
  sun.shadow.camera.far = 70;
  sun.shadow.camera.left = -24;
  sun.shadow.camera.right = 24;
  sun.shadow.camera.top = 24;
  sun.shadow.camera.bottom = -24;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  scene.add(hemi, sun);

  const ground = new THREE.Group();
  scene.add(ground);

  const tileGeo = new THREE.PlaneGeometry(tileSize * 0.96, tileSize * 0.96);
  tileGeo.rotateX(-Math.PI / 2);
  const pickMat = new THREE.MeshBasicMaterial({ visible: false });

  const hoverMat = new THREE.MeshBasicMaterial({
    color: 0xf0e2a8,
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
  });
  const destMat = new THREE.MeshBasicMaterial({
    color: 0xe0a14a,
    transparent: true,
    opacity: 0.62,
    depthWrite: false,
  });
  const markerHoverMat = new THREE.MeshBasicMaterial({
    color: 0xf0d48a,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
  });

  function tileToWorld(tile: TileCoord): { x: number; z: number } {
    return {
      x: (tile.x - widthTiles / 2 + 0.5) * tileSize,
      z: (tile.z - heightTiles / 2 + 0.5) * tileSize,
    };
  }

  let dirtTextures = createDirtTextures(
    widthTiles,
    heightTiles,
    "haven",
    havenPathTiles(),
    havenStainTiles(),
    havenMainRoadTiles(),
    havenPenFloorTiles(),
    havenPondWaterTiles(),
    havenPondShoreTiles(),
    havenGroveTiles(),
  );
  const terrainGeo = new THREE.PlaneGeometry(
    widthTiles * tileSize,
    heightTiles * tileSize,
  );
  const terrainMat = flatStandard(0xffffff, {
    map: dirtTextures.albedo,
    roughnessMap: dirtTextures.roughness,
    bumpMap: dirtTextures.roughness,
    bumpScale: 0.035,
    roughness: 1,
    flatShading: false,
  });
  const terrain = new THREE.Mesh(terrainGeo, terrainMat);
  terrain.rotation.x = -Math.PI / 2;
  terrain.receiveShadow = true;
  scene.add(terrain);

  function applyMood(mood: TerrainPalette): void {
    const sky = mood === "rustyard" ? RUSTYARD_SKY : HAVEN_SKY;
    renderer.setClearColor(sky, 1);
    scene.background = new THREE.Color(sky);
    scene.fog = new THREE.FogExp2(
      mood === "rustyard" ? sky : HAVEN_FOG,
      mood === "rustyard" ? 0.04 : HAVEN_FOG_DENSITY,
    );
    dirtTextures.albedo.dispose();
    dirtTextures.roughness.dispose();
    dirtTextures = createDirtTextures(
      widthTiles,
      heightTiles,
      mood,
      mood === "haven" ? havenPathTiles() : [{ x: 1, z: 16 }, { x: 2, z: 16 }],
      mood === "haven" ? havenStainTiles() : [],
      mood === "haven" ? havenMainRoadTiles() : [],
      mood === "haven" ? havenPenFloorTiles() : [],
      mood === "haven" ? havenPondWaterTiles() : [],
      mood === "haven" ? havenPondShoreTiles() : [],
      mood === "haven" ? havenGroveTiles() : [],
    );
    terrainMat.map = dirtTextures.albedo;
    terrainMat.roughnessMap = dirtTextures.roughness;
    terrainMat.bumpMap = dirtTextures.roughness;
    terrainMat.needsUpdate = true;
  }

  for (let z = 0; z < heightTiles; z += 1) {
    for (let x = 0; x < widthTiles; x += 1) {
      const tile = new THREE.Mesh(tileGeo, pickMat);
      const world = tileToWorld({ x, z });
      tile.position.set(world.x, 0.002, world.z);
      tile.userData.tile = { x, z } satisfies TileCoord;
      tile.visible = false;
      ground.add(tile);
    }
  }

  const scenery = new THREE.Group();
  scene.add(scenery);
  const sceneryRoots: THREE.Group[] = [];
  const contactShadows = new THREE.Group();
  scene.add(contactShadows);
  const sceneryShadows: THREE.Mesh[] = [];
  const pulseLights: Array<{ light: THREE.PointLight; base: number; phase: number }> =
    [];
  let folk: HavenFolkHandle | null = null;
  const atmosphere = createHavenAtmosphere(
    widthTiles * tileSize,
    heightTiles * tileSize,
  );
  scene.add(atmosphere.group);

  function collectPulseLights(root: THREE.Object3D): void {
    root.traverse((object) => {
      if (object instanceof THREE.PointLight && object.userData.pulseLight) {
        pulseLights.push({
          light: object,
          base: object.intensity,
          phase: pulseLights.length * 0.73,
        });
      }
    });
  }

  function placeContactShadow(
    x: number,
    z: number,
    kind: string | undefined,
  ): THREE.Mesh {
    const shadow = createContactShadow(contactShadowRadiusForKind(kind));
    shadow.position.x = x;
    shadow.position.z = z;
    contactShadows.add(shadow);
    return shadow;
  }

  function placeProp(root: THREE.Group, tile: TileCoord, yaw = 0): void {
    const world = tileToWorld(tile);
    const footprintOffset = root.userData.building ? 0.5 : 0;
    root.position.set(world.x + footprintOffset, 0, world.z + footprintOffset);
    root.rotation.y = yaw;
    scenery.add(root);
    sceneryRoots.push(root);
    const havenKind = root.userData.havenKind as string | undefined;
    if (
      havenKind &&
      havenKind !== "path" &&
      havenKind !== "alley" &&
      havenKind !== "plate" &&
      havenKind !== "plank" &&
      havenKind !== "water"
    ) {
      sceneryShadows.push(
        placeContactShadow(
          world.x + footprintOffset,
          world.z + footprintOffset,
          havenKind,
        ),
      );
      collectPulseLights(root);
      if (havenKind === "fire") {
        atmosphere.addFire(world.x, world.z);
      }
      void swapWithHavenGateOverride(root, havenKind);
    } else if (!havenKind) {
      sceneryShadows.push(placeContactShadow(world.x, world.z, "barrel"));
    }
  }

  function clearScenery(): void {
    if (folk) {
      scene.remove(folk.group);
      folk.dispose();
      folk = null;
    }
    for (const root of sceneryRoots) {
      scenery.remove(root);
      disposeObject3D(root);
    }
    sceneryRoots.length = 0;
    for (const shadow of sceneryShadows) {
      contactShadows.remove(shadow);
    }
    sceneryShadows.length = 0;
    pulseLights.length = 0;
    atmosphere.clearFires();
  }

  function dressHaven(): void {
    placeHavenScenery(placeProp);
    folk = createHavenFolk(tileToWorld, contactShadows);
    scene.add(folk.group);
  }

  function dressRustyard(): void {
    const wreckTiles: TileCoord[] = [
      { x: 3, z: 3 },
      { x: 28, z: 4 },
      { x: 4, z: 28 },
      { x: 27, z: 27 },
      { x: 12, z: 2 },
      { x: 24, z: 29 },
    ];
    for (const tile of wreckTiles) {
      placeProp(createWreckProp(), tile, 0.4);
    }
    for (const tile of [
      { x: 2, z: 8 },
      { x: 29, z: 10 },
      { x: 6, z: 29 },
      { x: 26, z: 2 },
    ] as TileCoord[]) {
      placeProp(createBarrelProp(), tile);
    }
    placeProp(createBarrierProp(), { x: 10, z: 1 }, 0);
    placeProp(createBarrierProp(), { x: 21, z: 30 }, 0);
    placeProp(createBarrierProp(), { x: 30, z: 22 }, Math.PI / 2);
  }

  function applyScenery(mood: TerrainPalette): void {
    clearScenery();
    if (mood === "rustyard") {
      dressRustyard();
    } else {
      dressHaven();
    }
  }

  applyScenery("haven");

  const markerViews: MarkerView[] = [];

  function disposeMarkerView(view: MarkerView): void {
    scene.remove(view.root);
    scene.remove(view.label);
    contactShadows.remove(view.contactShadow);
    if (view.hpBar) {
      scene.remove(view.hpBar);
      disposeSpriteMaps(view.hpBar);
    }
    disposeObject3D(view.root);
    const spriteMat = view.label.material;
    spriteMat.map?.dispose();
    spriteMat.dispose();
  }

  function refreshHpBar(view: MarkerView): void {
    if (view.hpBar) {
      scene.remove(view.hpBar);
      disposeSpriteMaps(view.hpBar);
      view.hpBar = null;
    }
    if (view.hp === null || view.maxHp === null || !view.markerVisible) {
      return;
    }
    const bar = createHpBarSprite(view.hp, view.maxHp);
    bar.position.set(view.label.position.x, view.label.position.y - 0.18, view.label.position.z);
    bar.userData.markerId = view.id;
    scene.add(bar);
    view.hpBar = bar;
  }

  function collectMarkerMaterials(root: THREE.Object3D): THREE.MeshStandardMaterial[] {
    const materials: THREE.MeshStandardMaterial[] = [];
    root.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) {
        return;
      }
      const mats = Array.isArray(object.material) ? object.material : [object.material];
      for (const mat of mats) {
        if (isFlatShadedMaterial(mat) && !materials.includes(mat)) {
          materials.push(mat);
        }
      }
    });
    return materials;
  }

  async function upgradeMarkerModel(view: MarkerView, marker: SceneMarker): Promise<void> {
    const kind = placeholderKindForMarker(marker);
    const fallback = kind === "loot" ? "ground_loot" : marker.id;
    const swapped = await swapWithHavenGateOverride(
      view.root,
      kind,
      marker.id,
      fallback,
    );
    if (!swapped || disposed) {
      return;
    }
    const live = markerViews.find((entry) => entry.id === view.id);
    if (!live || live.root !== view.root) {
      return;
    }
    live.pickMeshes = tagPickableMeshes(live.root, marker.id);
    live.materials = collectMarkerMaterials(live.root);
  }

  function upsertMarkerView(marker: SceneMarker): void {
    const existing = markerViews.find((view) => view.id === marker.id);
    if (existing) {
      disposeMarkerView(existing);
      const viewIndex = markerViews.indexOf(existing);
      if (viewIndex !== -1) {
        markerViews.splice(viewIndex, 1);
      }
    }

    const placeholder = createMarkerPlaceholder(marker);
    const world = tileToWorld(marker.tile);
    const crate = marker.shape === "crate" || marker.id.startsWith("loot_");
    const offsetX = crate ? 0.28 : 0;
    placeholder.root.position.set(world.x + offsetX, 0, world.z);
    for (const mesh of placeholder.pickMeshes) {
      mesh.userData.markerId = marker.id;
    }
    scene.add(placeholder.root);
    const contactShadow = placeContactShadow(
      world.x + offsetX,
      world.z,
      placeholderKindForMarker(marker),
    );
    collectPulseLights(placeholder.root);

    const label = createLabelSprite(marker.label);
    label.position.set(world.x + offsetX, placeholder.labelHeight, world.z);
    label.userData.markerId = marker.id;
    scene.add(label);

    const view: MarkerView = {
      id: marker.id,
      tile: { ...marker.tile },
      root: placeholder.root,
      pickMeshes: placeholder.pickMeshes,
      materials: placeholder.materials,
      label,
      contactShadow,
      markerVisible: true,
      hpBar: null,
      hp: null,
      maxHp: null,
    };
    markerViews.push(view);
    void upgradeMarkerModel(view, marker);
  }

  for (const marker of options.markers ?? []) {
    upsertMarkerView(marker);
  }

  const playerPlaceholder = createPlayerPlaceholder();
  const playerRoot = playerPlaceholder.root;
  playerRoot.traverse((object) => {
    if (object instanceof THREE.Mesh) {
      object.castShadow = true;
      object.receiveShadow = true;
    }
  });
  scene.add(playerRoot);
  const startShadowAt = tileToWorld(startTile);
  const playerShadow = placeContactShadow(startShadowAt.x, startShadowAt.z, "player");
  void swapWithHavenGateOverride(playerRoot, "player");
  let lastEquipmentKey = "";
  let playerHpBar: THREE.Sprite | null = null;
  let playerHp = 20;
  let playerMaxHp = 20;

  function refreshPlayerHpBar(): void {
    if (playerHpBar) {
      scene.remove(playerHpBar);
      disposeSpriteMaps(playerHpBar);
    }
    playerHpBar = createHpBarSprite(playerHp, playerMaxHp);
    playerHpBar.position.set(playerVisual.x, 2.05, playerVisual.z);
    scene.add(playerHpBar);
  }

  const highlightGeo = new THREE.PlaneGeometry(tileSize * 0.92, tileSize * 0.92);
  highlightGeo.rotateX(-Math.PI / 2);
  const hoverHighlight = new THREE.Mesh(highlightGeo, hoverMat);
  hoverHighlight.visible = false;
  hoverHighlight.position.y = 0.03;
  scene.add(hoverHighlight);

  const markerHighlight = new THREE.Mesh(highlightGeo, markerHoverMat);
  markerHighlight.visible = false;
  markerHighlight.position.y = 0.035;
  scene.add(markerHighlight);

  const destHighlight = new THREE.Mesh(highlightGeo, destMat);
  destHighlight.visible = false;
  destHighlight.position.y = 0.04;
  scene.add(destHighlight);

  const startWorld = tileToWorld(startTile);
  const state: CameraState = {
    targetX: startWorld.x,
    targetZ: startWorld.z,
    yaw: Math.PI / 4,
    pitch: 0.62,
    distance: 11,
  };
  let followCamera = true;
  let followPaused = false;
  let lastManualCameraAt = 0;

  interface LiveProjectile {
    root: THREE.Group;
    from: THREE.Vector3;
    to: THREE.Vector3;
    startedAt: number;
    durationMs: number;
    onArrive: () => void;
  }

  interface LiveSplat {
    sprite: THREE.Sprite;
    startedAt: number;
    originY: number;
  }

  interface LiveFlash {
    materials: THREE.MeshStandardMaterial[];
    until: number;
  }

  const projectiles: LiveProjectile[] = [];
  const splats: LiveSplat[] = [];
  const flashes: LiveFlash[] = [];
  const SPLAT_MS = 900;
  const FLASH_MS = 180;

  const keys = new Set<string>();
  let dragging: "pan" | "orbit" | null = null;
  let lastX = 0;
  let lastY = 0;
  let pointerDownX = 0;
  let pointerDownY = 0;
  let pointerButton: number | null = null;
  let pointerMoved = false;
  let frame = 0;
  let disposed = false;
  let playerTile: TileCoord = { ...startTile };
  let playerVisual = tileToWorld(playerTile);
  let destination: TileCoord | null = null;
  let playerYaw = 0;

  function placePlayerMesh(): void {
    playerRoot.position.set(playerVisual.x, 0, playerVisual.z);
    playerRoot.rotation.y = playerYaw;
    playerShadow.position.x = playerVisual.x;
    playerShadow.position.z = playerVisual.z;
    if (playerHpBar) {
      playerHpBar.position.set(playerVisual.x, 2.05, playerVisual.z);
    }
  }

  function setHighlight(
    mesh: THREE.Mesh,
    tile: TileCoord | null,
    visible: boolean,
  ): void {
    if (!tile || !visible) {
      mesh.visible = false;
      return;
    }
    const world = tileToWorld(tile);
    mesh.position.x = world.x;
    mesh.position.z = world.z;
    mesh.visible = true;
  }

  let hoveredMarkerId: string | null = null;

  function setMarkerHover(markerId: string | null): void {
    hoveredMarkerId = markerId;
    for (const view of markerViews) {
      const hovered = view.id === markerId;
      view.root.scale.setScalar(hovered ? 1.12 : 1);
      for (const material of view.materials) {
        material.emissive.setHex(hovered ? 0x443311 : 0x000000);
      }
    }
    const hovered = markerViews.find((view) => view.id === markerId);
    setHighlight(markerHighlight, hovered?.tile ?? null, Boolean(hovered));
  }

  function updateLabelVisibility(): void {
    camera.updateMatrixWorld();
    for (const view of markerViews) {
      if (!view.markerVisible || !view.root.visible) {
        setLabelShown(view, false);
        view.label.visible = false;
        if (view.hpBar) {
          view.hpBar.visible = false;
        }
        continue;
      }
      const hovered = view.id === hoveredMarkerId;
      const worldPos = view.label.position;
      const focusDist = Math.hypot(
        worldPos.x - state.targetX,
        worldPos.z - state.targetZ,
      );
      const nearby = focusDist <= Math.max(8, state.distance * 0.55);
      setLabelShown(view, hovered ? true : nearby ? "dim" : false);
      if (view.hpBar) {
        view.hpBar.visible = nearby || hovered;
        view.hpBar.material.opacity = nearby ? 0.95 : 0.45;
      }
    }
  }

  function applyCamera(): void {
    const cosPitch = Math.cos(state.pitch);
    camera.position.set(
      state.targetX + Math.sin(state.yaw) * cosPitch * state.distance,
      Math.sin(state.pitch) * state.distance,
      state.targetZ + Math.cos(state.yaw) * cosPitch * state.distance,
    );
    camera.lookAt(state.targetX, 0, state.targetZ);
  }

  function resize(): void {
    const width = canvas.clientWidth || window.innerWidth;
    const height = canvas.clientHeight || window.innerHeight;
    renderer.setSize(width, height, false);
    camera.aspect = width / Math.max(height, 1);
    camera.updateProjectionMatrix();
  }

  function noteManualCamera(): void {
    if (!followCamera) {
      return;
    }
    followPaused = true;
    lastManualCameraAt = performance.now();
  }

  function tickFollowCamera(): void {
    if (!followCamera) {
      return;
    }
    if (followPaused) {
      if (performance.now() - lastManualCameraAt < FOLLOW_RESUME_MS) {
        return;
      }
      followPaused = false;
    }
    state.targetX = THREE.MathUtils.lerp(state.targetX, playerVisual.x, FOLLOW_LERP);
    state.targetZ = THREE.MathUtils.lerp(state.targetZ, playerVisual.z, FOLLOW_LERP);
  }

  function panByPixels(dx: number, dy: number): void {
    noteManualCamera();
    const panScale = state.distance * 0.0018;
    const sin = Math.sin(state.yaw);
    const cos = Math.cos(state.yaw);
    state.targetX -= (dx * cos + dy * sin) * panScale;
    state.targetZ -= (-dx * sin + dy * cos) * panScale;
  }

  function panByWorld(forward: number, right: number): void {
    noteManualCamera();
    const sin = Math.sin(state.yaw);
    const cos = Math.cos(state.yaw);
    state.targetX += right * cos - forward * sin;
    state.targetZ += -right * sin - forward * cos;
  }

  function updatePointerNdc(event: PointerEvent): void {
    const rect = canvas.getBoundingClientRect();
    pointerNdc.x = ((event.clientX - rect.left) / Math.max(rect.width, 1)) * 2 - 1;
    pointerNdc.y = -((event.clientY - rect.top) / Math.max(rect.height, 1)) * 2 + 1;
  }

  function prepareRay(event: PointerEvent): void {
    updatePointerNdc(event);
    applyCamera();
    camera.updateMatrixWorld();
    raycaster.setFromCamera(pointerNdc, camera);
  }

  function markerOnTile(tile: TileCoord | null): MarkerView | null {
    if (!tile) {
      return null;
    }
    const onTile = markerViews.filter(
      (view) =>
        view.root.visible && view.tile.x === tile.x && view.tile.z === tile.z,
    );
    return (
      onTile.find((view) => view.id.startsWith("loot_")) ?? onTile[0] ?? null
    );
  }

  function visiblePickables(): THREE.Object3D[] {
    const objects: THREE.Object3D[] = [];
    for (const view of markerViews) {
      if (!view.root.visible) {
        continue;
      }
      for (const mesh of view.pickMeshes) {
        if (mesh.visible) {
          objects.push(mesh);
        }
      }
      if (view.markerVisible) {
        objects.push(view.label);
      }
      if (view.hpBar?.visible) {
        objects.push(view.hpBar);
      }
    }
    return objects;
  }

  function pickMarker(event: PointerEvent): MarkerView | null {
    prepareRay(event);
    const hits = raycaster.intersectObjects(visiblePickables(), false);
    for (const hit of hits) {
      const markerId = hit.object.userData.markerId as string | undefined;
      const byMesh = markerViews.find((view) => view.id === markerId);
      if (byMesh) {
        return byMesh;
      }
    }
    return markerOnTile(pickTile(event));
  }

  function pickTile(event: PointerEvent): TileCoord | null {
    prepareRay(event);
    const hits = raycaster.intersectObjects(ground.children, false);
    const tile = hits[0]?.object.userData.tile as TileCoord | undefined;
    if (!tile) {
      return null;
    }
    return { x: tile.x, z: tile.z };
  }

  function updateHover(event: PointerEvent): void {
    const marker = pickMarker(event);
    if (marker) {
      setMarkerHover(marker.id);
      setHighlight(hoverHighlight, marker.tile, true);
      canvas.style.cursor = "pointer";
      return;
    }

    setMarkerHover(null);
    const tile = pickTile(event);
    setHighlight(hoverHighlight, tile, tile !== null);
    canvas.style.cursor = tile ? "pointer" : "default";
  }

  function onPointerDown(event: PointerEvent): void {
    if (event.button !== 0 && event.button !== 1 && event.button !== 2) {
      return;
    }
    pointerButton = event.button;
    pointerDownX = event.clientX;
    pointerDownY = event.clientY;
    lastX = event.clientX;
    lastY = event.clientY;
    pointerMoved = false;
    dragging = null;
    try {
      canvas.setPointerCapture(event.pointerId);
    } catch {
      // Untrusted or already-released pointers can skip capture.
    }
  }

  function onPointerMove(event: PointerEvent): void {
    if (pointerButton === null) {
      updateHover(event);
      return;
    }

    const totalDx = event.clientX - pointerDownX;
    const totalDy = event.clientY - pointerDownY;
    if (!pointerMoved && Math.hypot(totalDx, totalDy) >= CLICK_THRESHOLD_PX) {
      pointerMoved = true;
      dragging = pointerButton === 0 ? "pan" : "orbit";
      hoverHighlight.visible = false;
      markerHighlight.visible = false;
    }

    if (!dragging) {
      updateHover(event);
      return;
    }

    const dx = event.clientX - lastX;
    const dy = event.clientY - lastY;
    lastX = event.clientX;
    lastY = event.clientY;

    if (dragging === "pan") {
      panByPixels(dx, dy);
    } else {
      noteManualCamera();
      state.yaw -= dx * 0.005;
      state.pitch = THREE.MathUtils.clamp(
        state.pitch + dy * 0.005,
        MIN_PITCH,
        MAX_PITCH,
      );
    }
  }

  function onPointerUp(event: PointerEvent): void {
    const wasClick =
      pointerButton === 0 &&
      !pointerMoved &&
      Math.hypot(event.clientX - pointerDownX, event.clientY - pointerDownY) <
        CLICK_THRESHOLD_PX;

    if (wasClick) {
      const marker = pickMarker(event);
      if (marker) {
        options.onMarkerClick?.(marker.id);
      } else {
        const tile = pickTile(event);
        if (tile) {
          options.onTileClick?.(tile);
        }
      }
    }

    dragging = null;
    pointerButton = null;
    pointerMoved = false;
    if (canvas.hasPointerCapture(event.pointerId)) {
      canvas.releasePointerCapture(event.pointerId);
    }
    updateHover(event);
  }

  function onPointerLeave(): void {
    if (pointerButton === null) {
      hoverHighlight.visible = false;
      markerHighlight.visible = false;
      setMarkerHover(null);
      canvas.style.cursor = "default";
    }
  }

  function onWheel(event: WheelEvent): void {
    event.preventDefault();
    const next = state.distance + event.deltaY * 0.02;
    state.distance = THREE.MathUtils.clamp(next, MIN_DISTANCE, MAX_DISTANCE);
  }

  function onContextMenu(event: Event): void {
    event.preventDefault();
  }

  function onKeyDown(event: KeyboardEvent): void {
    keys.add(event.code);
  }

  function onKeyUp(event: KeyboardEvent): void {
    keys.delete(event.code);
  }

  function tickKeyboard(): void {
    const panStep = 0.08;
    const orbitStep = 0.018;
    if (keys.has("KeyW")) {
      panByWorld(panStep, 0);
    }
    if (keys.has("KeyS")) {
      panByWorld(-panStep, 0);
    }
    if (keys.has("KeyA")) {
      panByWorld(0, -panStep);
    }
    if (keys.has("KeyD")) {
      panByWorld(0, panStep);
    }
    if (keys.has("ArrowLeft")) {
      noteManualCamera();
      state.yaw += orbitStep;
    }
    if (keys.has("ArrowRight")) {
      noteManualCamera();
      state.yaw -= orbitStep;
    }
    if (keys.has("ArrowUp")) {
      noteManualCamera();
      state.pitch = THREE.MathUtils.clamp(state.pitch + orbitStep, MIN_PITCH, MAX_PITCH);
    }
    if (keys.has("ArrowDown")) {
      noteManualCamera();
      state.pitch = THREE.MathUtils.clamp(state.pitch - orbitStep, MIN_PITCH, MAX_PITCH);
    }
  }

  function collectFlashMaterials(root: THREE.Object3D): THREE.MeshStandardMaterial[] {
    const materials: THREE.MeshStandardMaterial[] = [];
    root.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) {
        return;
      }
      const mats = Array.isArray(object.material) ? object.material : [object.material];
      for (const mat of mats) {
        if (isFlatShadedMaterial(mat) && !materials.includes(mat)) {
          materials.push(mat);
        }
      }
    });
    return materials;
  }

  function disposeSprite(sprite: THREE.Sprite): void {
    scene.remove(sprite);
    const material = sprite.material;
    material.map?.dispose();
    material.dispose();
  }

  function clearCombatFx(): void {
    for (const projectile of projectiles) {
      scene.remove(projectile.root);
      disposeObject3D(projectile.root);
    }
    projectiles.length = 0;
    for (const splat of splats) {
      disposeSprite(splat.sprite);
    }
    splats.length = 0;
    for (const flash of flashes) {
      for (const material of flash.materials) {
        material.emissive.setHex(0x000000);
      }
    }
    flashes.length = 0;
  }

  function spawnHitFeedback(
    tile: TileCoord,
    hit: boolean,
    damage: number,
    flash: "player" | "target",
    targetMarkerId?: string,
  ): void {
    const world = tileToWorld(tile);
    const sprite = createHitSplatSprite(hit ? String(damage) : "0 / Miss", hit);
    sprite.position.set(world.x, 2.35, world.z);
    scene.add(sprite);
    splats.push({
      sprite,
      startedAt: performance.now(),
      originY: 2.35,
    });

    const materials =
      flash === "player"
        ? collectFlashMaterials(playerRoot)
        : collectFlashMaterials(
            markerViews.find((view) => view.id === targetMarkerId)?.root ??
              new THREE.Group(),
          );
    if (hit && materials.length > 0) {
      for (const material of materials) {
        material.emissive.setHex(0x665533);
      }
      flashes.push({
        materials,
        until: performance.now() + FLASH_MS,
      });
    }
  }

  function playCombatFx(fx: CombatFxPlay): void {
    const playerRig = humanoidRigFrom(playerRoot);
    if (playerRig && fx.flash === "target") {
      setHumanoidMotion(playerRig, "attack");
    }
    if (fx.targetMarkerId) {
      const targetRig = humanoidRigFrom(
        markerViews.find((view) => view.id === fx.targetMarkerId)?.root ?? playerRoot,
      );
      if (targetRig && fx.flash === "player") {
        setHumanoidMotion(targetRig, "attack");
      }
    }
    const showImpact = () => {
      spawnHitFeedback(fx.to, fx.hit, fx.damage, fx.flash, fx.targetMarkerId);
    };

    if (!fx.projectile) {
      showImpact();
      return;
    }

    const fromWorld = tileToWorld(fx.from);
    const toWorld = tileToWorld(fx.to);
    const from = new THREE.Vector3(fromWorld.x, 1.15, fromWorld.z);
    const to = new THREE.Vector3(toWorld.x, 1.15, toWorld.z);
    const distance = from.distanceTo(to);
    const durationMs = THREE.MathUtils.clamp(250 + distance * 18, 250, 400);
    const root = createProjectileMesh(fx.projectile);
    root.position.copy(from);
    root.lookAt(to);
    scene.add(root);
    projectiles.push({
      root,
      from,
      to,
      startedAt: performance.now(),
      durationMs,
      onArrive: showImpact,
    });
  }

  function tickCombatFx(now: number): void {
    for (let i = projectiles.length - 1; i >= 0; i -= 1) {
      const projectile = projectiles[i]!;
      const t = Math.min(1, (now - projectile.startedAt) / projectile.durationMs);
      projectile.root.position.lerpVectors(projectile.from, projectile.to, t);
      projectile.root.lookAt(projectile.to);
      if (t >= 1) {
        scene.remove(projectile.root);
        disposeObject3D(projectile.root);
        projectiles.splice(i, 1);
        projectile.onArrive();
      }
    }

    for (let i = splats.length - 1; i >= 0; i -= 1) {
      const splat = splats[i]!;
      const t = Math.min(1, (now - splat.startedAt) / SPLAT_MS);
      splat.sprite.position.y = splat.originY + t * 0.45;
      splat.sprite.material.opacity = 1 - t;
      if (t >= 1) {
        disposeSprite(splat.sprite);
        splats.splice(i, 1);
      }
    }

    for (let i = flashes.length - 1; i >= 0; i -= 1) {
      const flash = flashes[i]!;
      if (now >= flash.until) {
        for (const material of flash.materials) {
          material.emissive.setHex(0x000000);
        }
        flashes.splice(i, 1);
      }
    }
  }

  function renderLoop(): void {
    if (disposed) {
      return;
    }
    tickKeyboard();
    const target = tileToWorld(playerTile);
    playerVisual = {
      x: THREE.MathUtils.lerp(playerVisual.x, target.x, 0.28),
      z: THREE.MathUtils.lerp(playerVisual.z, target.z, 0.28),
    };
    placePlayerMesh();
    tickFollowCamera();
    const now = performance.now();
    tickCombatFx(now);
    const playerRig = humanoidRigFrom(playerRoot);
    const playerProceduralVisible = playerRoot.children.some((child) => child.visible);
    if (playerRig && playerProceduralVisible) {
      const moving =
        Math.hypot(target.x - playerVisual.x, target.z - playerVisual.z) > 0.04;
      if (playerRig.motion !== "attack") {
        setHumanoidMotion(playerRig, moving ? "walk" : "idle", now);
      }
      tickHumanoid(playerRig, now);
    }
    for (const view of markerViews) {
      const rig = humanoidRigFrom(view.root);
      if (rig && view.root.children.some((child) => child.visible)) {
        tickHumanoid(rig, now);
        const dx = playerTile.x - view.tile.x;
        const dz = playerTile.z - view.tile.z;
        const near = Math.max(Math.abs(dx), Math.abs(dz)) <= 3;
        if (near && (dx !== 0 || dz !== 0)) {
          const look = Math.atan2(dx, dz);
          view.root.rotation.y = THREE.MathUtils.lerp(view.root.rotation.y, look, 0.16);
          rig.head.rotation.y = THREE.MathUtils.clamp(
            look - view.root.rotation.y,
            -0.65,
            0.65,
          );
        } else {
          rig.head.rotation.y = Math.sin(now * 0.0012 + view.tile.x) * 0.1;
        }
      } else if (
        view.root.userData.quadrupedIdle &&
        view.root.visible &&
        view.root.children.some((child) => child.visible)
      ) {
        const phase = now * 0.0024 + view.tile.x * 0.7 + view.tile.z * 0.35;
        view.root.position.y = Math.sin(phase) * 0.018;
        view.root.rotation.y = Math.sin(phase * 0.55) * 0.12;
        view.root.rotation.z = Math.sin(phase * 0.8) * 0.03;
      }
    }
    folk?.tick(now, playerTile);
    applyCamera();
    updateLabelVisibility();
    for (const entry of pulseLights) {
      const wave = 0.86 + Math.sin(now * 0.0042 + entry.phase) * 0.14;
      entry.light.intensity = entry.base * wave;
    }
    tickSwayingDetails(scenery, now);
    tickHavenWater(scenery, now);
    atmosphere.tick(now);
    renderer.render(scene, camera);
    frame = window.requestAnimationFrame(renderLoop);
  }

  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerup", onPointerUp);
  canvas.addEventListener("pointercancel", onPointerUp);
  canvas.addEventListener("pointerleave", onPointerLeave);
  canvas.addEventListener("wheel", onWheel, { passive: false });
  canvas.addEventListener("contextmenu", onContextMenu);
  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  window.addEventListener("resize", resize);

  placePlayerMesh();
  refreshPlayerHpBar();
  resize();
  applyCamera();
  renderLoop();

  return {
    resize,
    getCameraState: () => ({ ...state }),
    setPlayerTile: (tile: TileCoord) => {
      const yaw = faceYaw(playerTile, tile);
      if (yaw !== null) {
        playerYaw = yaw;
      }
      playerTile = { ...tile };
    },
    setDestination: (tile: TileCoord | null) => {
      destination = tile ? { ...tile } : null;
      if (destination) {
        const yaw = faceYaw(playerTile, destination);
        if (yaw !== null) {
          playerYaw = yaw;
        }
      }
      setHighlight(destHighlight, destination, destination !== null);
    },
    setMarkerVisible: (markerId: string, visible: boolean) => {
      const view = markerViews.find((entry) => entry.id === markerId);
      if (!view) {
        return;
      }
      view.markerVisible = visible;
      view.root.visible = visible;
      view.contactShadow.visible = visible;
      setLabelShown(view, visible);
      refreshHpBar(view);
    },
    upsertMarker: (marker: SceneMarker) => {
      upsertMarkerView(marker);
    },
    removeMarker: (markerId: string) => {
      const view = markerViews.find((entry) => entry.id === markerId);
      if (!view) {
        return;
      }
      disposeMarkerView(view);
      const viewIndex = markerViews.indexOf(view);
      if (viewIndex !== -1) {
        markerViews.splice(viewIndex, 1);
      }
    },
    loadZone: ({ markers, mood, startTile }) => {
      for (const view of [...markerViews]) {
        disposeMarkerView(view);
      }
      markerViews.length = 0;
      clearCombatFx();
      applyMood(mood);
      applyScenery(mood);
      for (const marker of markers) {
        upsertMarkerView(marker);
      }
      playerTile = { ...startTile };
      playerVisual = tileToWorld(playerTile);
      destination = null;
      hoverHighlight.visible = false;
      markerHighlight.visible = false;
      destHighlight.visible = false;
      state.targetX = playerVisual.x;
      state.targetZ = playerVisual.z;
      followPaused = false;
      applyCamera();
      placePlayerMesh();
    },
    setFollowCamera: (enabled: boolean) => {
      followCamera = enabled;
      followPaused = false;
      if (enabled) {
        state.targetX = playerVisual.x;
        state.targetZ = playerVisual.z;
        applyCamera();
      }
    },
    getFollowCamera: () => followCamera,
    playCombatFx,
    setMarkerHp: (markerId: string, hp: number | null, maxHp = 1) => {
      const view = markerViews.find((entry) => entry.id === markerId);
      if (!view) {
        return;
      }
      view.hp = hp;
      view.maxHp = hp === null ? null : maxHp;
      refreshHpBar(view);
    },
    setPlayerHp: (hp: number, maxHp: number) => {
      playerHp = hp;
      playerMaxHp = maxHp;
      refreshPlayerHpBar();
    },
    setPlayerEquipment: (
      equipment: EquipmentMap,
      catalog: ItemCatalog,
      ownedItemIds?: ReadonlySet<string>,
    ) => {
      const key = JSON.stringify({
        equipment,
        beltOwned: ownedItemIds ? ownedItemIds.has("belt_pack") : true,
      });
      if (key === lastEquipmentKey) {
        return;
      }
      lastEquipmentKey = key;
      const rig = humanoidRigFrom(playerRoot);
      if (!rig) {
        return;
      }
      applyHumanoidEquipment(rig, equipment, catalog, ownedItemIds);
    },
    dispose: () => {
      disposed = true;
      clearCombatFx();
      window.cancelAnimationFrame(frame);
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("pointercancel", onPointerUp);
      canvas.removeEventListener("pointerleave", onPointerLeave);
      canvas.removeEventListener("wheel", onWheel);
      canvas.removeEventListener("contextmenu", onContextMenu);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("resize", resize);
      tileGeo.dispose();
      pickMat.dispose();
      terrainGeo.dispose();
      terrainMat.dispose();
      dirtTextures.albedo.dispose();
      dirtTextures.roughness.dispose();
      highlightGeo.dispose();
      hoverMat.dispose();
      destMat.dispose();
      markerHoverMat.dispose();
      disposeObject3D(playerRoot);
      if (folk) {
        scene.remove(folk.group);
        folk.dispose();
        folk = null;
      }
      for (const root of sceneryRoots) {
        disposeObject3D(root);
      }
      if (playerHpBar) {
        scene.remove(playerHpBar);
        disposeSpriteMaps(playerHpBar);
      }
      for (const view of markerViews) {
        disposeObject3D(view.root);
        const spriteMat = view.label.material;
        spriteMat.map?.dispose();
        spriteMat.dispose();
        if (view.hpBar) {
          disposeSpriteMaps(view.hpBar);
        }
      }
      contactShadows.remove(playerShadow);
      disposeContactShadowResources();
      atmosphere.dispose();
      renderer.dispose();
    },
  };
}
