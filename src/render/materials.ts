import * as THREE from "three";

export const FLAT_ROUGHNESS = 0.85;
export const FLAT_METALNESS = 0.1;

export type SurfaceKind =
  | "paint"
  | "metal"
  | "rust"
  | "concrete"
  | "wood"
  | "cloth"
  | "dirt";

export interface SurfaceMaps {
  albedo: THREE.Texture;
  roughness: THREE.Texture;
  bump: THREE.Texture;
}

const SURFACE_SIZE = 128;
const surfaceCache = new Map<SurfaceKind, SurfaceMaps>();

function hash2(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

function clampByte(value: number): number {
  return Math.max(0, Math.min(255, Math.round(value)));
}

function canUseCanvas(): boolean {
  return typeof document !== "undefined";
}

function finishTexture(
  texture: THREE.Texture,
  colorSpace: THREE.ColorSpace,
): THREE.Texture {
  texture.colorSpace = colorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

function textureFromRgba(
  size: number,
  data: Uint8Array,
  colorSpace: THREE.ColorSpace,
): THREE.Texture {
  if (canUseCanvas()) {
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Could not create painted texture canvas");
    }
    const image = ctx.createImageData(size, size);
    image.data.set(data);
    ctx.putImageData(image, 0, 0);
    return finishTexture(new THREE.CanvasTexture(canvas), colorSpace);
  }

  const texture = new THREE.DataTexture(data, size, size);
  texture.flipY = true;
  return finishTexture(texture, colorSpace);
}

function edgeGrime(x: number, y: number, size: number): number {
  const u = x / (size - 1);
  const v = y / (size - 1);
  const edge = Math.min(u, v, 1 - u, 1 - v);
  const side = edge < 0.08 ? 0.72 + edge * 2.4 : 1;
  const foot = v > 0.82 ? 0.58 + (1 - v) * 1.8 : 1;
  return side * foot;
}

function paintSurface(
  kind: SurfaceKind,
  size: number,
): { albedo: Uint8Array; roughness: Uint8Array; bump: Uint8Array } {
  const albedo = new Uint8Array(size * size * 4);
  const roughness = new Uint8Array(size * size * 4);
  const bump = new Uint8Array(size * size * 4);

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const i = (y * size + x) * 4;
      const n = hash2(x * 0.17, y * 0.19);
      const blotch = hash2(Math.floor(x / 8) + n, Math.floor(y / 8));
      const grit = hash2(x * 0.53, y * 0.47);
      const grime = edgeGrime(x, y, size);
      let r = 214;
      let g = 208;
      let b = 196;
      let rough = 0.78;

      if (kind === "metal" || kind === "rust") {
        const ridge = 0.74 + 0.26 * Math.sin((x / size) * Math.PI * 16);
        const streak = hash2(Math.floor(x / 3), y * 0.08) > 0.72;
        const rustSpot = blotch > 0.55 || streak || (kind === "rust" && blotch > 0.32);
        r = (rustSpot ? 158 : 198) * ridge;
        g = (rustSpot ? 84 : 190) * ridge;
        b = (rustSpot ? 52 : 176) * ridge;
        rough = rustSpot ? 0.94 : 0.52 + grit * 0.2;
        if (grit > 0.9) {
          r *= 0.66;
          g *= 0.66;
          b *= 0.64;
        }
      } else if (kind === "concrete") {
        const crack =
          Math.abs(Math.sin((x + blotch * 20) * 0.19)) > 0.978 ||
          Math.abs(Math.sin((y + n * 16) * 0.15)) > 0.982;
        const patch = blotch > 0.7;
        r = (patch ? 176 : 198) + blotch * 22;
        g = (patch ? 168 : 192) + n * 18;
        b = (patch ? 154 : 180) + grit * 14;
        if (crack) {
          r *= 0.58;
          g *= 0.56;
          b *= 0.54;
        }
        rough = 0.9 + grit * 0.08;
      } else if (kind === "wood") {
        const grain = 0.7 + 0.3 * Math.sin((y + n * 6) * 0.46 + Math.sin(x * 0.09));
        const patch = blotch > 0.68;
        r = (patch ? 168 : 206) * grain;
        g = (patch ? 138 : 172) * grain;
        b = (patch ? 96 : 126) * grain;
        rough = 0.84 + blotch * 0.12;
      } else if (kind === "cloth") {
        const weave = ((x + y) % 4 === 0 ? 0.88 : 1) * (0.9 + n * 0.1);
        const wear = blotch > 0.74 ? 0.86 : 1;
        r = 206 * weave * wear;
        g = 198 * weave * wear;
        b = 182 * weave * wear;
        rough = 0.94 + grit * 0.05;
      } else if (kind === "dirt") {
        const pebble = grit > 0.93;
        r = 176 + blotch * 34;
        g = 142 + n * 26;
        b = 98 + grit * 18;
        if (pebble) {
          r *= 0.78;
          g *= 0.76;
          b *= 0.72;
        }
        rough = pebble ? 0.9 : 0.95;
      } else {
        r = 204 + n * 20;
        g = 194 + blotch * 18;
        b = 178 + grit * 14;
        rough = 0.86 + grit * 0.1;
      }

      r *= grime;
      g *= grime;
      b *= grime;
      albedo[i] = clampByte(r);
      albedo[i + 1] = clampByte(g);
      albedo[i + 2] = clampByte(b);
      albedo[i + 3] = 255;

      const roughByte = clampByte(rough * 255);
      roughness[i] = roughByte;
      roughness[i + 1] = roughByte;
      roughness[i + 2] = roughByte;
      roughness[i + 3] = 255;

      const height = clampByte(
        (kind === "metal" || kind === "rust"
          ? 118 + Math.sin((x / size) * Math.PI * 16) * 48
          : 132) +
          grit * 46 +
          blotch * 28 -
          (1 - grime) * 70,
      );
      bump[i] = height;
      bump[i + 1] = height;
      bump[i + 2] = height;
      bump[i + 3] = 255;
    }
  }

  return { albedo, roughness, bump };
}

export function createCrackedDirtTexture(): SurfaceMaps {
  return getSurfaceMaps("dirt");
}

export function createRustedCorrugatedTexture(): SurfaceMaps {
  return getSurfaceMaps("metal");
}

export function createWeatheredConcreteTexture(): SurfaceMaps {
  return getSurfaceMaps("concrete");
}

export function createPatchedWoodTexture(): SurfaceMaps {
  return getSurfaceMaps("wood");
}

export function getSurfaceMaps(kind: SurfaceKind): SurfaceMaps {
  const cached = surfaceCache.get(kind);
  if (cached) {
    return cached;
  }
  const painted = paintSurface(kind, SURFACE_SIZE);
  const maps = {
    albedo: textureFromRgba(SURFACE_SIZE, painted.albedo, THREE.SRGBColorSpace),
    roughness: textureFromRgba(
      SURFACE_SIZE,
      painted.roughness,
      THREE.NoColorSpace,
    ),
    bump: textureFromRgba(SURFACE_SIZE, painted.bump, THREE.NoColorSpace),
  };
  surfaceCache.set(kind, maps);
  return maps;
}

export function flatStandard(
  color: number,
  extras?: THREE.MeshStandardMaterialParameters,
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    flatShading: true,
    roughness: FLAT_ROUGHNESS,
    metalness: FLAT_METALNESS,
    ...extras,
  });
}

export function paintedStandard(
  color: number,
  surface: SurfaceKind = "paint",
  extras?: THREE.MeshStandardMaterialParameters,
): THREE.MeshStandardMaterial {
  const maps = getSurfaceMaps(surface);
  const metal =
    surface === "metal" ? 0.32 : surface === "rust" ? 0.22 : FLAT_METALNESS;
  return new THREE.MeshStandardMaterial({
    color,
    map: maps.albedo,
    roughnessMap: maps.roughness,
    bumpMap: maps.bump,
    bumpScale: surface === "metal" || surface === "rust" ? 0.045 : 0.028,
    roughness: surface === "cloth" || surface === "paint" ? 0.96 : 1,
    metalness: metal,
    flatShading: false,
    ...extras,
  });
}

export function isFlatShadedMaterial(
  material: THREE.Material,
): material is THREE.MeshStandardMaterial {
  return material instanceof THREE.MeshStandardMaterial;
}
