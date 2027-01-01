import * as THREE from "three";

const DUST_COUNT = 90;
const SMOKE_PER_FIRE = 5;
const SPARK_PER_FIRE = 4;

interface FireFx {
  origin: THREE.Vector3;
  smoke: THREE.Sprite[];
  sparks: THREE.Sprite[];
  phase: number;
}

function paintPuff(size: number, inner: string, outer: string): THREE.Texture {
  if (typeof document === "undefined") {
    const data = new Uint8Array(size * size * 4);
    const texture = new THREE.DataTexture(data, size, size);
    texture.needsUpdate = true;
    return texture;
  }
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Could not create atmosphere canvas");
  }
  const gradient = ctx.createRadialGradient(
    size / 2,
    size / 2,
    2,
    size / 2,
    size / 2,
    size / 2,
  );
  gradient.addColorStop(0, inner);
  gradient.addColorStop(1, outer);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  return texture;
}

export interface HavenAtmosphere {
  group: THREE.Group;
  addFire: (x: number, z: number) => void;
  clearFires: () => void;
  tick: (now: number) => void;
  dispose: () => void;
}

export function createHavenAtmosphere(
  mapWidth = 32,
  mapHeight = 32,
): HavenAtmosphere {
  const group = new THREE.Group();
  group.name = "havenAtmosphere";
  const smokeMap = paintPuff(48, "rgba(168,156,140,0.55)", "rgba(168,156,140,0)");
  const sparkMap = paintPuff(16, "rgba(255,186,92,0.95)", "rgba(255,120,40,0)");
  const dustMap = paintPuff(16, "rgba(214,190,150,0.7)", "rgba(214,190,150,0)");
  const smokeMat = new THREE.SpriteMaterial({
    map: smokeMap,
    transparent: true,
    depthWrite: false,
    opacity: 0.58,
  });
  const sparkMat = new THREE.SpriteMaterial({
    map: sparkMap,
    transparent: true,
    depthWrite: false,
    opacity: 0.85,
  });
  const dustMat = new THREE.PointsMaterial({
    map: dustMap,
    color: 0xd6be96,
    size: 0.09,
    transparent: true,
    depthWrite: false,
    opacity: 0.42,
    sizeAttenuation: true,
  });

  const box = {
    minX: -mapWidth / 2,
    maxX: mapWidth / 2,
    minY: 0.35,
    maxY: 3.4,
    minZ: -mapHeight / 2,
    maxZ: mapHeight / 2,
  };
  const dustPositions = new Float32Array(DUST_COUNT * 3);
  const dustDrift = new Float32Array(DUST_COUNT * 3);
  for (let i = 0; i < DUST_COUNT; i += 1) {
    const i3 = i * 3;
    dustPositions[i3] = box.minX + ((i * 17) % 100) / 100 * mapWidth;
    dustPositions[i3 + 1] = box.minY + ((i * 13) % 100) / 100 * (box.maxY - box.minY);
    dustPositions[i3 + 2] = box.minZ + ((i * 29) % 100) / 100 * mapHeight;
    dustDrift[i3] = 0.18 + ((i * 7) % 10) * 0.012;
    dustDrift[i3 + 1] = 0.015 + ((i * 5) % 7) * 0.004;
    dustDrift[i3 + 2] = 0.05 + ((i * 11) % 9) * 0.008;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute("position", new THREE.BufferAttribute(dustPositions, 3));
  const dustPoints = new THREE.Points(dustGeo, dustMat);
  dustPoints.name = "havenDust";
  dustPoints.frustumCulled = false;
  dustPoints.raycast = () => undefined;
  group.add(dustPoints);

  const fires: FireFx[] = [];
  let lastTick = 0;

  function addFire(x: number, z: number): void {
    const smoke: THREE.Sprite[] = [];
    const sparks: THREE.Sprite[] = [];
    for (let i = 0; i < SMOKE_PER_FIRE; i += 1) {
      const sprite = new THREE.Sprite(smokeMat.clone());
      sprite.raycast = () => undefined;
      group.add(sprite);
      smoke.push(sprite);
    }
    for (let i = 0; i < SPARK_PER_FIRE; i += 1) {
      const sprite = new THREE.Sprite(sparkMat.clone());
      sprite.raycast = () => undefined;
      group.add(sprite);
      sparks.push(sprite);
    }
    fires.push({
      origin: new THREE.Vector3(x, 0.62, z),
      smoke,
      sparks,
      phase: fires.length * 0.8,
    });
  }

  function clearFires(): void {
    for (const fire of fires) {
      for (const sprite of [...fire.smoke, ...fire.sparks]) {
        group.remove(sprite);
        sprite.material.dispose();
      }
    }
    fires.length = 0;
  }

  function wrap(value: number, min: number, max: number): number {
    const span = max - min;
    if (value > max) {
      return min + ((value - min) % span);
    }
    if (value < min) {
      return max - ((min - value) % span);
    }
    return value;
  }

  function tick(now: number): void {
    const t = now * 0.001;
    const dt = lastTick === 0 ? 0.016 : Math.min(0.05, (now - lastTick) / 1000);
    lastTick = now;
    for (const fire of fires) {
      fire.smoke.forEach((sprite, index) => {
        const cycle = (t * 0.28 + fire.phase + index * 0.18) % 1;
        sprite.position.set(
          fire.origin.x + Math.sin(t * 0.7 + index) * 0.08,
          fire.origin.y + cycle * 1.15,
          fire.origin.z + Math.cos(t * 0.6 + index) * 0.08,
        );
        const size = 0.26 + cycle * 0.38;
        sprite.scale.set(size, size * 1.15, 1);
        sprite.material.opacity = 0.52 * (1 - cycle);
      });
      fire.sparks.forEach((sprite, index) => {
        const cycle = (t * 0.9 + fire.phase + index * 0.23) % 1;
        sprite.position.set(
          fire.origin.x + Math.sin(t * 3 + index) * 0.1,
          fire.origin.y + cycle * 0.55,
          fire.origin.z + Math.cos(t * 2.4 + index) * 0.1,
        );
        sprite.scale.setScalar(0.05 + (1 - cycle) * 0.03);
        sprite.material.opacity = 0.8 * (1 - cycle);
      });
    }

    for (let i = 0; i < DUST_COUNT; i += 1) {
      const i3 = i * 3;
      dustPositions[i3] = wrap(
        dustPositions[i3] + dustDrift[i3] * dt,
        box.minX,
        box.maxX,
      );
      dustPositions[i3 + 1] = wrap(
        dustPositions[i3 + 1] + Math.sin(t * 0.7 + i) * dustDrift[i3 + 1] * dt,
        box.minY,
        box.maxY,
      );
      dustPositions[i3 + 2] = wrap(
        dustPositions[i3 + 2] + dustDrift[i3 + 2] * dt,
        box.minZ,
        box.maxZ,
      );
    }
    dustGeo.attributes.position.needsUpdate = true;
  }

  function dispose(): void {
    clearFires();
    smokeMap.dispose();
    sparkMap.dispose();
    dustMap.dispose();
    dustGeo.dispose();
    smokeMat.dispose();
    sparkMat.dispose();
    dustMat.dispose();
  }

  return { group, addFire, clearFires, tick, dispose };
}

export function tickSwayingDetails(root: THREE.Object3D, now: number): void {
  const t = now * 0.001;
  root.traverse((object) => {
    const sway = object.userData.sway as
      | { amp: number; phase: number; axis: "x" | "z" }
      | undefined;
    if (!sway) {
      return;
    }
    const wave = Math.sin(t * 1.6 + sway.phase) * sway.amp;
    if (sway.axis === "z") {
      object.rotation.z = wave;
    } else {
      object.rotation.x = wave;
    }
  });
}
