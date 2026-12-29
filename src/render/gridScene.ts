import * as THREE from "three";
import type { TileCoord } from "../core/movement.ts";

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
}

export interface CameraState {
  targetX: number;
  targetZ: number;
  yaw: number;
  pitch: number;
  distance: number;
}

const MIN_DISTANCE = 8;
const MAX_DISTANCE = 48;
const MIN_PITCH = 0.35;
const MAX_PITCH = 1.35;
const CLICK_THRESHOLD_PX = 5;

interface MarkerView {
  id: string;
  tile: TileCoord;
  mesh: THREE.Mesh;
  label: THREE.Sprite;
  material: THREE.MeshLambertMaterial;
}

function createLabelSprite(text: string): THREE.Sprite {
  const canvas = document.createElement("canvas");
  canvas.width = 384;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Could not create marker label canvas");
  }
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "rgba(18, 20, 16, 0.82)";
  ctx.strokeStyle = "#c4a15a";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(8, 10, 368, 44, 8);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#e6ead8";
  ctx.font = "600 20px Segoe UI, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, 192, 33, 348);

  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  const material = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthTest: false,
  });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(3.1, 0.58, 1);
  sprite.center.set(0.5, 0);
  return sprite;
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
  renderer.setClearColor(0x1a1d16, 1);

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x1a1d16, 28, 70);

  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 200);
  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();

  const hemi = new THREE.HemisphereLight(0xdde6c8, 0x3a3328, 0.85);
  const sun = new THREE.DirectionalLight(0xffe2b0, 1.05);
  sun.position.set(12, 22, 8);
  scene.add(hemi, sun);

  const ground = new THREE.Group();
  scene.add(ground);

  const tileGeo = new THREE.PlaneGeometry(tileSize * 0.96, tileSize * 0.96);
  tileGeo.rotateX(-Math.PI / 2);

  const lightMat = new THREE.MeshLambertMaterial({ color: 0x4d5840 });
  const darkMat = new THREE.MeshLambertMaterial({ color: 0x3a4332 });
  const ruinMat = new THREE.MeshLambertMaterial({ color: 0x6a5a45 });
  const playerMat = new THREE.MeshLambertMaterial({ color: 0x7ec8a3 });
  const hoverMat = new THREE.MeshBasicMaterial({
    color: 0xd8e7a8,
    transparent: true,
    opacity: 0.38,
    depthWrite: false,
  });
  const destMat = new THREE.MeshBasicMaterial({
    color: 0xe0a14a,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
  });
  const markerHoverMat = new THREE.MeshBasicMaterial({
    color: 0xf0d48a,
    transparent: true,
    opacity: 0.5,
    depthWrite: false,
  });

  function tileToWorld(tile: TileCoord): { x: number; z: number } {
    return {
      x: (tile.x - widthTiles / 2 + 0.5) * tileSize,
      z: (tile.z - heightTiles / 2 + 0.5) * tileSize,
    };
  }

  for (let z = 0; z < heightTiles; z += 1) {
    for (let x = 0; x < widthTiles; x += 1) {
      const tile = new THREE.Mesh(tileGeo, (x + z) % 2 === 0 ? lightMat : darkMat);
      const world = tileToWorld({ x, z });
      tile.position.set(world.x, 0, world.z);
      tile.userData.tile = { x, z } satisfies TileCoord;
      ground.add(tile);
    }
  }

  const ruinGeo = new THREE.BoxGeometry(1.6, 1.4, 1.6);
  const ruins: Array<[number, number, number]> = [
    [-6, 0.7, -4],
    [5, 0.9, -7],
    [8, 0.5, 3],
    [-9, 1.1, 6],
  ];
  for (const [x, y, z] of ruins) {
    const block = new THREE.Mesh(ruinGeo, ruinMat);
    block.position.set(x, y, z);
    block.scale.y = y / 0.7;
    scene.add(block);
  }

  const markerGeo = new THREE.CylinderGeometry(0.38, 0.44, 1.2, 10);
  const crateGeo = new THREE.BoxGeometry(0.52, 0.28, 0.52);
  const markerViews: MarkerView[] = [];
  const markerMeshes: THREE.Mesh[] = [];

  function disposeMarkerView(view: MarkerView): void {
    scene.remove(view.mesh);
    scene.remove(view.label);
    view.material.dispose();
    const spriteMat = view.label.material;
    spriteMat.map?.dispose();
    spriteMat.dispose();
  }

  function upsertMarkerView(marker: SceneMarker): void {
    const existing = markerViews.find((view) => view.id === marker.id);
    if (existing) {
      disposeMarkerView(existing);
      const viewIndex = markerViews.indexOf(existing);
      if (viewIndex !== -1) {
        markerViews.splice(viewIndex, 1);
      }
      const meshIndex = markerMeshes.indexOf(existing.mesh);
      if (meshIndex !== -1) {
        markerMeshes.splice(meshIndex, 1);
      }
    }

    const material = new THREE.MeshLambertMaterial({ color: marker.color });
    const crate = marker.shape === "crate";
    const mesh = new THREE.Mesh(crate ? crateGeo : markerGeo, material);
    const world = tileToWorld(marker.tile);
    const offsetX = crate ? 0.28 : 0;
    mesh.position.set(world.x + offsetX, crate ? 0.16 : 0.58, world.z);
    mesh.userData.markerId = marker.id;
    scene.add(mesh);

    const label = createLabelSprite(marker.label);
    label.position.set(world.x + offsetX, crate ? 0.55 : 1.35, world.z);
    label.userData.markerId = marker.id;
    scene.add(label);

    markerViews.push({
      id: marker.id,
      tile: { ...marker.tile },
      mesh,
      label,
      material,
    });
    markerMeshes.push(mesh);
  }

  for (const marker of options.markers ?? []) {
    upsertMarkerView(marker);
  }

  const playerGeo = new THREE.CapsuleGeometry(0.22, 0.55, 4, 8);
  const playerMesh = new THREE.Mesh(playerGeo, playerMat);
  scene.add(playerMesh);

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

  const grid = new THREE.GridHelper(
    Math.max(widthTiles, heightTiles) * tileSize,
    Math.max(widthTiles, heightTiles),
    0x6d785c,
    0x2a3024,
  );
  grid.position.y = 0.01;
  scene.add(grid);

  const state: CameraState = {
    targetX: 0,
    targetZ: 0,
    yaw: Math.PI / 4,
    pitch: 0.95,
    distance: 22,
  };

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

  function placePlayerMesh(): void {
    playerMesh.position.set(playerVisual.x, 0.52, playerVisual.z);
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

  function setMarkerHover(markerId: string | null): void {
    for (const view of markerViews) {
      const hovered = view.id === markerId;
      view.mesh.scale.setScalar(hovered ? 1.18 : 1);
      view.material.emissive.setHex(hovered ? 0x443311 : 0x000000);
    }
    const hovered = markerViews.find((view) => view.id === markerId);
    setHighlight(markerHighlight, hovered?.tile ?? null, Boolean(hovered));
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

  function panByPixels(dx: number, dy: number): void {
    const panScale = state.distance * 0.0018;
    const sin = Math.sin(state.yaw);
    const cos = Math.cos(state.yaw);
    state.targetX -= (dx * cos + dy * sin) * panScale;
    state.targetZ -= (-dx * sin + dy * cos) * panScale;
  }

  function panByWorld(forward: number, right: number): void {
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
        view.mesh.visible && view.tile.x === tile.x && view.tile.z === tile.z,
    );
    return (
      onTile.find((view) => view.id.startsWith("loot_")) ?? onTile[0] ?? null
    );
  }

  function pickMarker(event: PointerEvent): MarkerView | null {
    prepareRay(event);
    const labelSprites = markerViews
      .filter((view) => view.label.visible)
      .map((view) => view.label);
    const hits = raycaster.intersectObjects(
      [...markerMeshes.filter((mesh) => mesh.visible), ...labelSprites],
      false,
    );
    const markerId = hits[0]?.object.userData.markerId as string | undefined;
    const byMesh = markerViews.find((view) => view.id === markerId);
    if (byMesh) {
      return byMesh;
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
      state.yaw += orbitStep;
    }
    if (keys.has("ArrowRight")) {
      state.yaw -= orbitStep;
    }
    if (keys.has("ArrowUp")) {
      state.pitch = THREE.MathUtils.clamp(state.pitch + orbitStep, MIN_PITCH, MAX_PITCH);
    }
    if (keys.has("ArrowDown")) {
      state.pitch = THREE.MathUtils.clamp(state.pitch - orbitStep, MIN_PITCH, MAX_PITCH);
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
    applyCamera();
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
  resize();
  applyCamera();
  renderLoop();

  return {
    resize,
    getCameraState: () => ({ ...state }),
    setPlayerTile: (tile: TileCoord) => {
      playerTile = { ...tile };
    },
    setDestination: (tile: TileCoord | null) => {
      destination = tile ? { ...tile } : null;
      setHighlight(destHighlight, destination, destination !== null);
    },
    setMarkerVisible: (markerId: string, visible: boolean) => {
      const view = markerViews.find((entry) => entry.id === markerId);
      if (!view) {
        return;
      }
      view.mesh.visible = visible;
      view.label.visible = visible;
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
      const meshIndex = markerMeshes.indexOf(view.mesh);
      if (meshIndex !== -1) {
        markerMeshes.splice(meshIndex, 1);
      }
    },
    dispose: () => {
      disposed = true;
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
      ruinGeo.dispose();
      markerGeo.dispose();
      crateGeo.dispose();
      playerGeo.dispose();
      highlightGeo.dispose();
      lightMat.dispose();
      darkMat.dispose();
      ruinMat.dispose();
      playerMat.dispose();
      hoverMat.dispose();
      destMat.dispose();
      markerHoverMat.dispose();
      for (const view of markerViews) {
        view.material.dispose();
        const spriteMat = view.label.material;
        spriteMat.map?.dispose();
        spriteMat.dispose();
      }
      renderer.dispose();
    },
  };
}
