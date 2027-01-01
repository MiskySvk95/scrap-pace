import * as THREE from "three";
import type { TileCoord } from "../core/movement.ts";

function hash2(x: number, z: number): number {
  const n = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return x * x * (3 - 2 * x);
}

function valueNoise(x: number, z: number): number {
  const x0 = Math.floor(x);
  const z0 = Math.floor(z);
  const fx = smoothstep(x - x0);
  const fz = smoothstep(z - z0);
  const n00 = hash2(x0, z0);
  const n10 = hash2(x0 + 1, z0);
  const n01 = hash2(x0, z0 + 1);
  const n11 = hash2(x0 + 1, z0 + 1);
  return lerp(lerp(n00, n10, fx), lerp(n01, n11, fx), fz);
}

function textureFromCanvasOrData(
  canvas: HTMLCanvasElement | null,
  data: Uint8Array,
  width: number,
  height: number,
  colorSpace: THREE.ColorSpace,
): THREE.Texture {
  let texture: THREE.Texture;
  if (canvas) {
    texture = new THREE.CanvasTexture(canvas);
  } else {
    texture = new THREE.DataTexture(data, width, height);
    texture.flipY = true;
  }
  texture.colorSpace = colorSpace;
  texture.anisotropy = 8;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Weathered packed dirt with subtle per-tile tint and packed-earth roads.
 * Tile coordinates stay readable without loud grid lines.
 */
export type TerrainPalette = "haven" | "rustyard";

export interface DirtTextures {
  albedo: THREE.Texture;
  roughness: THREE.Texture;
}

export type TerrainStainKind = "oil" | "soot" | "sand";

export interface TerrainStain {
  tile: TileCoord;
  kind: TerrainStainKind;
}

function roadInfluence(
  x: number,
  y: number,
  pixelsPerTile: number,
  widthTiles: number,
  heightTiles: number,
  roads: Uint8Array,
): number {
  const tx = x / pixelsPerTile;
  const tz = y / pixelsPerTile;
  let amount = 0;
  const minX = Math.max(0, Math.floor(tx) - 1);
  const maxX = Math.min(widthTiles - 1, Math.floor(tx) + 1);
  const minZ = Math.max(0, Math.floor(tz) - 1);
  const maxZ = Math.min(heightTiles - 1, Math.floor(tz) + 1);
  for (let tileZ = minZ; tileZ <= maxZ; tileZ += 1) {
    for (let tileX = minX; tileX <= maxX; tileX += 1) {
      const mark = roads[tileZ * widthTiles + tileX];
      if (!mark) {
        continue;
      }
      const dx = tx - (tileX + 0.5);
      const dz = tz - (tileZ + 0.5);
      const dist = Math.hypot(dx, dz);
      const reach = mark === 2 ? 0.86 : 0.72;
      amount = Math.max(amount, Math.max(0, 1 - dist / reach) * (mark === 2 ? 1.15 : 0.82));
    }
  }
  return smoothstep(amount);
}

function stainInfluence(
  x: number,
  y: number,
  pixelsPerTile: number,
  widthTiles: number,
  heightTiles: number,
  stains: readonly TerrainStain[],
): { oil: number; soot: number; sand: number } {
  const tx = x / pixelsPerTile;
  const tz = y / pixelsPerTile;
  let oil = 0;
  let soot = 0;
  let sand = 0;
  for (const stain of stains) {
    if (
      stain.tile.x < 0 ||
      stain.tile.z < 0 ||
      stain.tile.x >= widthTiles ||
      stain.tile.z >= heightTiles
    ) {
      continue;
    }
    const dx = tx - (stain.tile.x + 0.5);
    const dz = tz - (stain.tile.z + 0.5);
    const dist = Math.hypot(dx, dz);
    const radius = stain.kind === "sand" ? 1.15 : 0.92;
    const amount = smoothstep(Math.max(0, 1 - dist / radius));
    if (stain.kind === "oil") {
      oil = Math.max(oil, amount);
    } else if (stain.kind === "soot") {
      soot = Math.max(soot, amount);
    } else {
      sand = Math.max(sand, amount);
    }
  }
  return { oil, soot, sand };
}

export function createDirtTextures(
  widthTiles: number,
  heightTiles: number,
  palette: TerrainPalette = "haven",
  roadTiles: readonly TileCoord[] = [],
  stains: readonly TerrainStain[] = [],
  primaryRoadTiles: readonly TileCoord[] = [],
  penTiles: readonly TileCoord[] = [],
  waterTiles: readonly TileCoord[] = [],
  shoreTiles: readonly TileCoord[] = [],
  groveTiles: readonly TileCoord[] = [],
): DirtTextures {
  const pixelsPerTile = 32;
  const width = widthTiles * pixelsPerTile;
  const height = heightTiles * pixelsPerTile;
  const albedoData = new Uint8Array(width * height * 4);
  const roughnessData = new Uint8Array(width * height * 4);
  const roads = new Uint8Array(widthTiles * heightTiles);
  for (const tile of roadTiles) {
    if (
      tile.x >= 0 &&
      tile.z >= 0 &&
      tile.x < widthTiles &&
      tile.z < heightTiles
    ) {
      roads[tile.z * widthTiles + tile.x] = 1;
    }
  }
  for (const tile of primaryRoadTiles) {
    if (
      tile.x >= 0 &&
      tile.z >= 0 &&
      tile.x < widthTiles &&
      tile.z < heightTiles
    ) {
      roads[tile.z * widthTiles + tile.x] = 2;
    }
  }
  const pens = new Uint8Array(widthTiles * heightTiles);
  for (const tile of penTiles) {
    if (
      tile.x >= 0 &&
      tile.z >= 0 &&
      tile.x < widthTiles &&
      tile.z < heightTiles
    ) {
      pens[tile.z * widthTiles + tile.x] = 1;
    }
  }
  const waters = new Uint8Array(widthTiles * heightTiles);
  for (const tile of waterTiles) {
    if (
      tile.x >= 0 &&
      tile.z >= 0 &&
      tile.x < widthTiles &&
      tile.z < heightTiles
    ) {
      waters[tile.z * widthTiles + tile.x] = 1;
    }
  }
  const shores = new Uint8Array(widthTiles * heightTiles);
  for (const tile of shoreTiles) {
    if (
      tile.x >= 0 &&
      tile.z >= 0 &&
      tile.x < widthTiles &&
      tile.z < heightTiles
    ) {
      shores[tile.z * widthTiles + tile.x] = 1;
    }
  }
  const groves = new Uint8Array(widthTiles * heightTiles);
  for (const tile of groveTiles) {
    if (
      tile.x >= 0 &&
      tile.z >= 0 &&
      tile.x < widthTiles &&
      tile.z < heightTiles
    ) {
      groves[tile.z * widthTiles + tile.x] = 1;
    }
  }

  let canvas: HTMLCanvasElement | null = null;
  let roughCanvas: HTMLCanvasElement | null = null;
  let ctx: CanvasRenderingContext2D | null = null;
  let roughCtx: CanvasRenderingContext2D | null = null;
  if (typeof document !== "undefined") {
    canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    ctx = canvas.getContext("2d");
    roughCanvas = document.createElement("canvas");
    roughCanvas.width = width;
    roughCanvas.height = height;
    roughCtx = roughCanvas.getContext("2d");
    if (!ctx || !roughCtx) {
      throw new Error("Could not create dirt texture canvas");
    }
  }

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const tileX = Math.min(widthTiles - 1, Math.floor(x / pixelsPerTile));
      const tileZ = Math.min(heightTiles - 1, Math.floor(y / pixelsPerTile));
      const grain = valueNoise(x * 0.11, y * 0.13);
      const blotch = valueNoise(x * 0.022, y * 0.025);
      const dust = valueNoise(x * 0.055, y * 0.061);
      const warp = valueNoise(x * 0.017, y * 0.019);
      const pebble = hash2(x * 0.91, y * 0.73);
      const tileTint = hash2(tileX * 2.3, tileZ * 1.9);
      const nextX = Math.min(widthTiles - 1, tileX + 1);
      const nextZ = Math.min(heightTiles - 1, tileZ + 1);
      const localX = (x % pixelsPerTile) / pixelsPerTile;
      const localZ = (y % pixelsPerTile) / pixelsPerTile;
      const tint = lerp(
        lerp(tileTint, hash2(nextX * 2.3, tileZ * 1.9), localX),
        lerp(
          hash2(tileX * 2.3, nextZ * 1.9),
          hash2(nextX * 2.3, nextZ * 1.9),
          localX,
        ),
        localZ,
      );

      let r =
        palette === "rustyard"
          ? lerp(112, 154, blotch * 0.55 + dust * 0.45)
          : lerp(78, 112, blotch * 0.55 + dust * 0.45);
      let g =
        palette === "rustyard"
          ? lerp(66, 94, blotch * 0.4 + grain * 0.3)
          : lerp(58, 84, blotch * 0.4 + grain * 0.3);
      let b =
        palette === "rustyard"
          ? lerp(42, 62, dust)
          : lerp(38, 56, dust);

      r *= 0.97 + tint * 0.05;
      g *= 0.97 + tint * 0.04;
      b *= 0.96 + tint * 0.04;

      const crackField =
        Math.abs(Math.sin((x + blotch * 22 + warp * 30) * 0.13)) *
        Math.abs(Math.sin((y + dust * 18 - warp * 24) * 0.11));
      const crack = crackField > 0.972 && grain > 0.52;
      const road = roadInfluence(
        x,
        y,
        pixelsPerTile,
        widthTiles,
        heightTiles,
        roads,
      );
      const stain = stainInfluence(
        x,
        y,
        pixelsPerTile,
        widthTiles,
        heightTiles,
        stains,
      );

      if (crack && road < 0.45) {
        r *= 0.88;
        g *= 0.86;
        b *= 0.84;
      }

      if (pebble > 0.992) {
        r *= 0.9;
        g *= 0.88;
        b *= 0.86;
      }

      if (road > 0) {
        const gravel = pebble > 0.97 ? 0.94 : 1;
        const main = road > 0.85;
        r = lerp(r, (palette === "rustyard" ? 148 : main ? 118 : 146) * gravel, 0.74 * road);
        g = lerp(g, (palette === "rustyard" ? 104 : main ? 92 : 114) * gravel, 0.7 * road);
        b = lerp(b, (palette === "rustyard" ? 64 : main ? 62 : 76) * gravel, 0.64 * road);
        if (main) {
          const rut = Math.abs(Math.sin(x * 0.19 + y * 0.07 + grain * 5)) > 0.93;
          if (rut) {
            r *= 0.8;
            g *= 0.78;
            b *= 0.76;
          }
        }
      }

      if (stain.sand > 0) {
        r = lerp(r, 168, 0.34 * stain.sand);
        g = lerp(g, 142, 0.3 * stain.sand);
        b = lerp(b, 96, 0.26 * stain.sand);
      }
      if (stain.oil > 0) {
        r = lerp(r, 62, 0.42 * stain.oil);
        g = lerp(g, 52, 0.4 * stain.oil);
        b = lerp(b, 40, 0.38 * stain.oil);
      }
      if (stain.soot > 0) {
        r = lerp(r, 48, 0.5 * stain.soot);
        g = lerp(g, 42, 0.48 * stain.soot);
        b = lerp(b, 36, 0.46 * stain.soot);
      }

      if (pens[tileZ * widthTiles + tileX] === 1 && road < 0.2) {
        const packed = 0.62 + grain * 0.12;
        r = lerp(r, 72, packed);
        g = lerp(g, 54, packed);
        b = lerp(b, 36, packed);
      }

      if (groves[tileZ * widthTiles + tileX] === 1 && road < 0.2) {
        r = lerp(r, 58, 0.28);
        g = lerp(g, 62, 0.32);
        b = lerp(b, 38, 0.22);
      }
      if (shores[tileZ * widthTiles + tileX] === 1 && road < 0.2) {
        r = lerp(r, 52, 0.46);
        g = lerp(g, 50, 0.42);
        b = lerp(b, 36, 0.38);
      }
      if (waters[tileZ * widthTiles + tileX] === 1) {
        r = lerp(r, 28, 0.72);
        g = lerp(g, 62, 0.7);
        b = lerp(b, 60, 0.68);
      }

      const i = (y * width + x) * 4;
      albedoData[i] = r;
      albedoData[i + 1] = g;
      albedoData[i + 2] = b;
      albedoData[i + 3] = 255;

      const rough = stain.soot > 0.35 || stain.oil > 0.35
        ? 198
        : crack
          ? 232
          : pebble > 0.992
            ? 226
            : road > 0.4
              ? 204
              : 216 + Math.round(dust * 22);
      roughnessData[i] = rough;
      roughnessData[i + 1] = rough;
      roughnessData[i + 2] = rough;
      roughnessData[i + 3] = 255;
    }
  }

  if (ctx && roughCtx && canvas && roughCanvas) {
    const image = ctx.createImageData(width, height);
    image.data.set(albedoData);
    ctx.putImageData(image, 0, 0);
    const roughImage = roughCtx.createImageData(width, height);
    roughImage.data.set(roughnessData);
    roughCtx.putImageData(roughImage, 0, 0);
  }

  return {
    albedo: textureFromCanvasOrData(
      canvas,
      albedoData,
      width,
      height,
      THREE.SRGBColorSpace,
    ),
    roughness: textureFromCanvasOrData(
      roughCanvas,
      roughnessData,
      width,
      height,
      THREE.NoColorSpace,
    ),
  };
}

export function createDirtTexture(
  widthTiles: number,
  heightTiles: number,
  palette: TerrainPalette = "haven",
): THREE.Texture {
  return createDirtTextures(widthTiles, heightTiles, palette).albedo;
}
