import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

export const MODELS_BASE_PATH = "/models";
export const HAVEN_GATE_MODELS_PATH = `${MODELS_BASE_PATH}/haven-gate`;

const loader = new GLTFLoader();
const availability = new Map<string, Promise<boolean>>();

function normalizeModelName(name: string): string {
  return name.replace(/^\/+/, "").replace(/\.glb$/i, "");
}

export function modelUrl(name: string): string {
  return `${MODELS_BASE_PATH}/${normalizeModelName(name)}.glb`;
}

export function havenGateModelUrl(name: string): string {
  return `${HAVEN_GATE_MODELS_PATH}/${normalizeModelName(name)}.glb`;
}

function isGlbMagic(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 4 &&
    bytes[0] === 0x67 &&
    bytes[1] === 0x6c &&
    bytes[2] === 0x54 &&
    bytes[3] === 0x46
  );
}

async function probeModel(url: string): Promise<boolean> {
  const cached = availability.get(url);
  if (cached) {
    return cached;
  }
  const pending = fetch(url, { headers: { Range: "bytes=0-11" } })
    .then(async (response) => {
      if (!response.ok && response.status !== 206) {
        return false;
      }
      const type = response.headers.get("content-type") ?? "";
      if (type.includes("text/html")) {
        return false;
      }
      const bytes = new Uint8Array(await response.arrayBuffer());
      return isGlbMagic(bytes);
    })
    .catch(() => false);
  availability.set(url, pending);
  return pending;
}

/**
 * Load a GLB from /public/models when the file exists.
 * Missing files and empty folders resolve to null so placeholders stay in place.
 */
export async function loadGltfIfPresent(
  url: string,
): Promise<THREE.Group | null> {
  if (!(await probeModel(url))) {
    return null;
  }
  try {
    const gltf = await loader.loadAsync(url);
    const root = gltf.scene;
    root.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        object.castShadow = true;
        object.receiveShadow = true;
      }
    });
    return root;
  } catch {
    return null;
  }
}

export function tagPickableMeshes(
  root: THREE.Object3D,
  markerId: string,
): THREE.Mesh[] {
  const meshes: THREE.Mesh[] = [];
  root.traverse((object) => {
    if (object instanceof THREE.Mesh) {
      object.userData.markerId = markerId;
      meshes.push(object);
    }
  });
  return meshes;
}

/**
 * Hide placeholder children and attach a loaded model under the same root.
 * Returns false when the GLB is absent so the placeholder remains visible.
 */
export async function swapPlaceholderWithModel(
  placeholderRoot: THREE.Object3D,
  url: string,
  markerId?: string,
  fallbackUrl?: string,
): Promise<boolean> {
  const model =
    (await loadGltfIfPresent(url)) ??
    (fallbackUrl ? await loadGltfIfPresent(fallbackUrl) : null);
  if (!model) {
    return false;
  }
  for (const child of placeholderRoot.children) {
    child.visible = false;
  }
  if (markerId) {
    tagPickableMeshes(model, markerId);
  }
  placeholderRoot.add(model);
  return true;
}

/**
 * Prefer optional local /models/haven-gate overrides, then /models, then the
 * procedural placeholder already attached to the root.
 */
export async function swapWithHavenGateOverride(
  placeholderRoot: THREE.Object3D,
  name: string,
  markerId?: string,
  fallbackName?: string,
): Promise<boolean> {
  return swapPlaceholderWithModel(
    placeholderRoot,
    havenGateModelUrl(name),
    markerId,
    modelUrl(fallbackName ?? name),
  );
}
