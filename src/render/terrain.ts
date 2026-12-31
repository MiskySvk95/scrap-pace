import * as THREE from "three";

function hash2(x: number, z: number): number {
  const n = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Dry cracked dirt with faint tile seams so the OSRS grid stays readable
 * without looking like a checkerboard.
 */
export type TerrainPalette = "haven" | "rustyard";

export function createDirtTexture(
  widthTiles: number,
  heightTiles: number,
  palette: TerrainPalette = "haven",
): THREE.CanvasTexture {
  const pixelsPerTile = 32;
  const canvas = document.createElement("canvas");
  canvas.width = widthTiles * pixelsPerTile;
  canvas.height = heightTiles * pixelsPerTile;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Could not create dirt texture canvas");
  }

  const image = ctx.createImageData(canvas.width, canvas.height);
  const data = image.data;

  for (let y = 0; y < canvas.height; y += 1) {
    for (let x = 0; x < canvas.width; x += 1) {
      const tileX = Math.floor(x / pixelsPerTile);
      const tileZ = Math.floor(y / pixelsPerTile);
      const localX = x % pixelsPerTile;
      const localZ = y % pixelsPerTile;
      const grain = hash2(x * 0.37, y * 0.41);
      const blotch = hash2(tileX * 1.7 + grain, tileZ * 1.3);
      const dust = hash2(x * 0.11, y * 0.19);

      let r =
        palette === "rustyard"
          ? lerp(132, 168, blotch * 0.55 + dust * 0.45)
          : lerp(118, 148, blotch * 0.55 + dust * 0.45);
      let g =
        palette === "rustyard"
          ? lerp(78, 104, blotch * 0.4 + grain * 0.3)
          : lerp(92, 118, blotch * 0.4 + grain * 0.3);
      let b =
        palette === "rustyard"
          ? lerp(48, 68, dust)
          : lerp(62, 82, dust);

      const crack =
        Math.abs(Math.sin((x + hash2(tileX, tileZ) * 18) * 0.21)) > 0.985 ||
        Math.abs(Math.sin((y + hash2(tileZ, tileX) * 14) * 0.17)) > 0.988;
      if (crack && grain > 0.35) {
        r *= 0.62;
        g *= 0.6;
        b *= 0.58;
      }

      const seam = localX === 0 || localZ === 0 || localX === pixelsPerTile - 1 || localZ === pixelsPerTile - 1;
      if (seam) {
        r *= 0.78;
        g *= 0.76;
        b *= 0.72;
      }

      const i = (y * canvas.width + x) * 4;
      data[i] = r;
      data[i + 1] = g;
      data[i + 2] = b;
      data[i + 3] = 255;
    }
  }

  ctx.putImageData(image, 0, 0);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.needsUpdate = true;
  return texture;
}
