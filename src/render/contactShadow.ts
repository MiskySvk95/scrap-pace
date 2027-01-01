import * as THREE from "three";

const SHADOW_SIZE = 64;

let sharedTexture: THREE.Texture | null = null;
let sharedGeometry: THREE.PlaneGeometry | null = null;
let sharedMaterial: THREE.MeshBasicMaterial | null = null;

function paintRadialShadow(size: number): Uint8Array {
  const data = new Uint8Array(size * size * 4);
  const center = (size - 1) / 2;
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const dx = (x - center) / center;
      const dy = (y - center) / center;
      const dist = Math.min(1, Math.hypot(dx, dy));
      const falloff = (1 - dist) * (1 - dist);
      const alpha = Math.round(falloff * 168);
      const i = (y * size + x) * 4;
      data[i] = 18;
      data[i + 1] = 12;
      data[i + 2] = 8;
      data[i + 3] = alpha;
    }
  }
  return data;
}

function textureFromShadow(data: Uint8Array): THREE.Texture {
  if (typeof document !== "undefined") {
    const canvas = document.createElement("canvas");
    canvas.width = SHADOW_SIZE;
    canvas.height = SHADOW_SIZE;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Could not create contact shadow canvas");
    }
    const image = ctx.createImageData(SHADOW_SIZE, SHADOW_SIZE);
    image.data.set(data);
    ctx.putImageData(image, 0, 0);
    const texture = new THREE.CanvasTexture(canvas);
    texture.needsUpdate = true;
    return texture;
  }
  const texture = new THREE.DataTexture(data, SHADOW_SIZE, SHADOW_SIZE);
  texture.needsUpdate = true;
  return texture;
}

export function getContactShadowTexture(): THREE.Texture {
  if (!sharedTexture) {
    sharedTexture = textureFromShadow(paintRadialShadow(SHADOW_SIZE));
  }
  return sharedTexture;
}

function getContactShadowMaterial(): THREE.MeshBasicMaterial {
  if (!sharedMaterial) {
    sharedMaterial = new THREE.MeshBasicMaterial({
      map: getContactShadowTexture(),
      transparent: true,
      depthWrite: false,
      opacity: 0.92,
    });
  }
  return sharedMaterial;
}

function getContactShadowGeometry(): THREE.PlaneGeometry {
  if (!sharedGeometry) {
    sharedGeometry = new THREE.PlaneGeometry(1, 1);
    sharedGeometry.rotateX(-Math.PI / 2);
  }
  return sharedGeometry;
}

export function createContactShadow(radius: number): THREE.Mesh {
  const mesh = new THREE.Mesh(getContactShadowGeometry(), getContactShadowMaterial());
  mesh.scale.set(radius * 2, 1, radius * 2);
  mesh.position.y = 0.018;
  mesh.renderOrder = -1;
  mesh.userData.contactShadow = true;
  mesh.raycast = () => undefined;
  return mesh;
}

export function contactShadowRadiusForKind(kind: string | undefined): number {
  switch (kind) {
    case "wall":
    case "watchtower":
    case "container":
    case "tarpcontainer":
    case "warehouse":
    case "workshopHall":
    case "wreck":
    case "gate":
    case "stash":
      return 0.52;
    case "forge":
    case "vault":
    case "houseTin":
    case "houseConcrete":
    case "houseRust":
    case "guardhouse":
    case "bar":
    case "houseEast":
      return 0.92;
    case "shack":
    case "workshop":
    case "stall":
    case "canopy":
    case "roadstall":
    case "barrier":
    case "fence":
    case "mesh":
    case "penMesh":
    case "penGate":
    case "penCorner":
    case "treeOlive":
    case "treeDark":
    case "treeDry":
      return 0.5;
    case "stump":
    case "pondRock":
    case "dock":
      return 0.28;
    case "barrel":
    case "fire":
    case "crate":
    case "bin":
    case "pallet":
      return 0.28;
    case "hound":
    case "stalker":
    case "penhound":
    case "penjackal":
    case "penbeast":
      return 0.36;
    case "player":
    case "mara":
    case "holt":
    case "iri":
    case "sable":
    case "scavenger":
    case "thrower":
    case "dummy":
      return 0.4;
    default:
      return 0.32;
  }
}

export function disposeContactShadowResources(): void {
  sharedTexture?.dispose();
  sharedGeometry?.dispose();
  sharedMaterial?.dispose();
  sharedTexture = null;
  sharedGeometry = null;
  sharedMaterial = null;
}
