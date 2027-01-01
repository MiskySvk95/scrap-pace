import { describe, expect, it } from "vitest";
import { TickEngine } from "./ticks.ts";
import {
  advanceTowardDestination,
  chebyshevDistance,
  isInInteractRange,
  isTileInBounds,
  nearestApproachTile,
  nearestTileInWeaponRange,
  nextPathStep,
  stepToward,
} from "./movement.ts";

const bounds = { width: 32, height: 32 };

describe("tile movement", () => {
  it("steps one tile toward the destination, including diagonals", () => {
    expect(stepToward({ x: 4, z: 4 }, { x: 7, z: 4 })).toEqual({ x: 5, z: 4 });
    expect(stepToward({ x: 4, z: 4 }, { x: 6, z: 7 })).toEqual({ x: 5, z: 5 });
    expect(chebyshevDistance({ x: 4, z: 4 }, { x: 6, z: 7 })).toBe(3);
  });

  it("rejects tiles outside the grid", () => {
    expect(isTileInBounds({ x: 0, z: 0 }, bounds)).toBe(true);
    expect(isTileInBounds({ x: 32, z: 0 }, bounds)).toBe(false);
    expect(isTileInBounds({ x: -1, z: 4 }, bounds)).toBe(false);
  });

  it("advances one tile per engine tick until arrival", () => {
    const engine = new TickEngine();
    let position = { x: 16, z: 16 };
    let destination: { x: number; z: number } | null = { x: 18, z: 17 };
    const path: Array<{ x: number; z: number }> = [];

    engine.onSnapshot(() => {
      const step = advanceTowardDestination(position, destination, bounds);
      position = step.position;
      destination = step.destination;
      path.push({ ...position });
    });

    engine.stepMany(3);

    expect(path).toEqual([
      { x: 17, z: 17 },
      { x: 18, z: 17 },
      { x: 18, z: 17 },
    ]);
    expect(destination).toBeNull();
  });

  it("walks to an adjacent approach tile for interaction", () => {
    const target = { x: 18, z: 16 };
    expect(isInInteractRange({ x: 17, z: 16 }, target)).toBe(true);
    expect(isInInteractRange({ x: 16, z: 16 }, target)).toBe(false);
    expect(nearestApproachTile({ x: 16, z: 16 }, target, bounds)).toEqual({
      x: 17,
      z: 16,
    });
    expect(nearestApproachTile({ x: 17, z: 15 }, target, bounds)).toEqual({
      x: 17,
      z: 15,
    });
  });

  it("walks into ranged weapon distance without standing on the target", () => {
    const target = { x: 22, z: 20 };
    const stand = nearestTileInWeaponRange({ x: 16, z: 16 }, target, 6, bounds);
    expect(stand).not.toBeNull();
    expect(stand).not.toEqual(target);
    expect(
      Math.max(Math.abs((stand?.x ?? 0) - target.x), Math.abs((stand?.z ?? 0) - target.z)),
    ).toBeLessThanOrEqual(6);
  });

  it("paths around blocked tiles instead of walking through them", () => {
    const blocked = new Set(["17,16"]);
    const step = nextPathStep(
      { x: 16, z: 16 },
      { x: 18, z: 16 },
      bounds,
      blocked,
    );
    expect(step.moved).toBe(true);
    expect(step.position).not.toEqual({ x: 17, z: 16 });
    expect(blocked.has(`${step.position.x},${step.position.z}`)).toBe(false);
  });
});
