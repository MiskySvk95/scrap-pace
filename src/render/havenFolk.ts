import * as THREE from "three";
import { chebyshevDistance, type TileCoord } from "../core/movement.ts";
import { TICK_MS } from "../core/ticks.ts";
import {
  HAVEN_FOLK,
  type HavenFolkDefinition,
  type HavenFolkHeld,
} from "../data/havenFolk.ts";
import {
  createContactShadow,
  contactShadowRadiusForKind,
} from "./contactShadow.ts";
import {
  createArticulatedHumanoid,
  humanoidRigFrom,
  setHumanoidMotion,
  tickHumanoid,
} from "./humanoidBuilder.ts";
import { paintedStandard } from "./materials.ts";

export interface HavenFolkHandle {
  group: THREE.Group;
  tick: (now: number, playerTile: TileCoord) => void;
  dispose: () => void;
}

interface FolkActor {
  def: HavenFolkDefinition;
  root: THREE.Group;
  shadow: THREE.Mesh;
  indicator: THREE.Mesh;
  label: THREE.Sprite;
  yaw: number;
}

function faceYaw(from: TileCoord, to: TileCoord): number | null {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  if (dx === 0 && dz === 0) {
    return null;
  }
  return Math.atan2(dx, dz);
}

function folkMaterial(
  color: number,
  surface: "cloth" | "metal" | "wood" | "rust" | "paint",
): THREE.MeshStandardMaterial {
  return paintedStandard(color, surface);
}

function addFolkMesh(
  root: THREE.Object3D,
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  position: [number, number, number],
  rotation?: [number, number, number],
): void {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(...position);
  if (rotation) {
    mesh.rotation.set(...rotation);
  }
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  root.add(mesh);
}

function dressFolkHead(rigRoot: THREE.Group, def: HavenFolkDefinition): void {
  const rig = humanoidRigFrom(rigRoot);
  if (!rig || def.headwear === "none" || def.headwear === "hood") {
    return;
  }
  if (def.headwear === "hat") {
    addFolkMesh(
      rig.head,
      new THREE.CylinderGeometry(0.15, 0.16, 0.05, 8),
      folkMaterial(def.accent, "cloth"),
      [0, 0.04, 0],
    );
    addFolkMesh(
      rig.head,
      new THREE.CylinderGeometry(0.1, 0.11, 0.1, 8),
      folkMaterial(def.cloth, "cloth"),
      [0, 0.11, 0],
    );
    return;
  }
  addFolkMesh(
    rig.sockets.head,
    new THREE.SphereGeometry(0.11, 8, 6),
    folkMaterial(0x5a6a58, "cloth"),
    [0, 0.0, 0.07],
  );
  addFolkMesh(
    rig.sockets.head,
    new THREE.CylinderGeometry(0.034, 0.034, 0.03, 8),
    folkMaterial(0x8fd0c8, "metal"),
    [-0.04, 0.03, 0.16],
    [Math.PI / 2, 0, 0],
  );
  addFolkMesh(
    rig.sockets.head,
    new THREE.CylinderGeometry(0.034, 0.034, 0.03, 8),
    folkMaterial(0x8fd0c8, "metal"),
    [0.04, 0.03, 0.16],
    [Math.PI / 2, 0, 0],
  );
}

function dressFolkHeld(rigRoot: THREE.Group, held: HavenFolkHeld): void {
  const rig = humanoidRigFrom(rigRoot);
  if (!rig || held === "none") {
    return;
  }
  if (held === "spear") {
    addFolkMesh(
      rig.sockets.mainHand,
      new THREE.CylinderGeometry(0.016, 0.02, 0.78, 6),
      folkMaterial(0x6a4a30, "wood"),
      [0.02, -0.02, 0.22],
      [Math.PI / 2, 0, 0],
    );
    addFolkMesh(
      rig.sockets.mainHand,
      new THREE.ConeGeometry(0.03, 0.1, 5),
      folkMaterial(0x6a6a68, "metal"),
      [0.02, -0.02, 0.62],
      [Math.PI / 2, 0, 0],
    );
    return;
  }
  if (held === "club") {
    addFolkMesh(
      rig.sockets.mainHand,
      new THREE.CylinderGeometry(0.022, 0.03, 0.42, 6),
      folkMaterial(0x8a4a32, "rust"),
      [0.02, -0.06, 0.16],
      [Math.PI / 2, 0, 0],
    );
    return;
  }
  if (held === "tool") {
    addFolkMesh(
      rig.sockets.mainHand,
      new THREE.BoxGeometry(0.05, 0.05, 0.28),
      folkMaterial(0x6a6a62, "metal"),
      [0.02, -0.04, 0.12],
    );
    addFolkMesh(
      rig.sockets.mainHand,
      new THREE.BoxGeometry(0.12, 0.04, 0.06),
      folkMaterial(0x8a4a32, "rust"),
      [0.02, -0.04, 0.26],
    );
    return;
  }
  addFolkMesh(
    rig.sockets.mainHand,
    new THREE.BoxGeometry(0.16, 0.12, 0.14),
    folkMaterial(0x8a7048, "wood"),
    [0.02, -0.08, 0.1],
  );
}

function createLabel(text: string): THREE.Sprite {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 40;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Could not create folk label canvas");
  }
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.font = "600 22px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "rgba(18,14,10,0.72)";
  ctx.fillRect(16, 6, 224, 28);
  ctx.fillStyle = "#f0e2c4";
  ctx.fillText(text, 128, 21);
  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  const material = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(1.7, 0.28, 1);
  sprite.position.y = 1.72;
  sprite.visible = false;
  sprite.raycast = () => undefined;
  return sprite;
}

function createIndicator(): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.RingGeometry(0.16, 0.22, 16),
    new THREE.MeshBasicMaterial({
      color: 0xe8c878,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.04;
  mesh.visible = false;
  mesh.raycast = () => undefined;
  return mesh;
}

export function createHavenFolk(
  tileToWorld: (tile: TileCoord) => { x: number; z: number },
  contactShadows: THREE.Group,
): HavenFolkHandle {
  const group = new THREE.Group();
  group.name = "havenFolk";
  const actors: FolkActor[] = [];

  for (const def of HAVEN_FOLK) {
    const rig = createArticulatedHumanoid(
      {
        cloth: def.cloth,
        skin: def.skin,
        accent: def.accent,
        pants: def.pants,
      },
      { hood: def.headwear === "hood" },
    );
    dressFolkHead(rig.root, def);
    dressFolkHeld(rig.root, def.held);
    const world = tileToWorld(def.tile);
    rig.root.position.set(world.x, 0, world.z);
    rig.root.rotation.y = def.yaw;
    const label = createLabel(def.name);
    rig.root.add(label);
    const indicator = createIndicator();
    rig.root.add(indicator);
    group.add(rig.root);
    const shadow = createContactShadow(contactShadowRadiusForKind("player"));
    shadow.position.set(world.x, 0, world.z);
    contactShadows.add(shadow);
    actors.push({
      def,
      root: rig.root,
      shadow,
      indicator,
      label,
      yaw: def.yaw,
    });
  }

  function tick(now: number, playerTile: TileCoord): void {
    for (const actor of actors) {
      const near = chebyshevDistance(actor.def.tile, playerTile) <= 3;
      const look = near ? faceYaw(actor.def.tile, playerTile) : actor.yaw;
      if (look !== null) {
        actor.root.rotation.y = THREE.MathUtils.lerp(
          actor.root.rotation.y,
          look,
          near ? 0.18 : 0.08,
        );
      }
      actor.indicator.visible = chebyshevDistance(actor.def.tile, playerTile) <= 1;
      actor.label.visible = near;

      const rig = humanoidRigFrom(actor.root);
      if (rig) {
        setHumanoidMotion(rig, "idle", now);
        tickHumanoid(rig, now, actor.def.phase * TICK_MS);
        if (near) {
          const localYaw = (look ?? actor.yaw) - actor.root.rotation.y;
          rig.head.rotation.y = THREE.MathUtils.clamp(localYaw, -0.7, 0.7);
        } else {
          rig.head.rotation.y =
            Math.sin(now * 0.0014 + actor.def.phase * 8) * 0.12;
        }
      }
    }
  }

  function dispose(): void {
    for (const actor of actors) {
      group.remove(actor.root);
      contactShadows.remove(actor.shadow);
      actor.root.traverse((object) => {
        if (object instanceof THREE.Sprite) {
          object.material.map?.dispose();
          object.material.dispose();
        }
        if (object instanceof THREE.Mesh && object.userData.contactShadow !== true) {
          object.geometry.dispose();
          const mats = Array.isArray(object.material)
            ? object.material
            : [object.material];
          for (const mat of mats) {
            mat.dispose();
          }
        }
      });
    }
    actors.length = 0;
  }

  return { group, tick, dispose };
}
