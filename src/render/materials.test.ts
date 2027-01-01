import { describe, expect, it } from "vitest";
import * as THREE from "three";
import {
  createCrackedDirtTexture,
  createPatchedWoodTexture,
  createRustedCorrugatedTexture,
  createWeatheredConcreteTexture,
  getSurfaceMaps,
  paintedStandard,
} from "./materials.ts";

describe("painted surface materials", () => {
  it("builds reusable albedo and roughness maps for weathered surfaces", () => {
    const metal = getSurfaceMaps("metal");
    const again = getSurfaceMaps("metal");
    expect(metal.albedo).toBe(again.albedo);
    expect(metal.roughness).toBe(again.roughness);
    expect(metal.albedo).toBeInstanceOf(THREE.Texture);
    expect(metal.roughness).toBeInstanceOf(THREE.Texture);
    expect(metal.bump).toBe(again.bump);
    expect(metal.bump).toBeInstanceOf(THREE.Texture);
  });

  it("exposes cached generators for dirt, corrugated metal, concrete, and wood", () => {
    expect(createCrackedDirtTexture().albedo).toBe(getSurfaceMaps("dirt").albedo);
    expect(createRustedCorrugatedTexture().roughness).toBe(
      getSurfaceMaps("metal").roughness,
    );
    expect(createWeatheredConcreteTexture().albedo).toBe(
      getSurfaceMaps("concrete").albedo,
    );
    expect(createPatchedWoodTexture().albedo).toBe(getSurfaceMaps("wood").albedo);
  });

  it("creates MeshStandardMaterials with maps and optional flat shading", () => {
    const smooth = paintedStandard(0x8a4a32, "rust");
    expect(smooth).toBeInstanceOf(THREE.MeshStandardMaterial);
    expect(smooth.map).toBeTruthy();
    expect(smooth.roughnessMap).toBeTruthy();
    expect(smooth.bumpMap).toBeTruthy();
    expect(smooth.flatShading).toBe(false);

    const faceted = paintedStandard(0x6f8f72, "cloth", { flatShading: true });
    expect(faceted.flatShading).toBe(true);
    expect(faceted.map).toBeTruthy();
  });
});
