import * as THREE from "three";

export const FLAT_ROUGHNESS = 0.85;
export const FLAT_METALNESS = 0.1;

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

export function isFlatShadedMaterial(
  material: THREE.Material,
): material is THREE.MeshStandardMaterial {
  return material instanceof THREE.MeshStandardMaterial;
}
