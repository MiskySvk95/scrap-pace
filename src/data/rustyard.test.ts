import { describe, expect, it } from "vitest";
import { CONTRACT_TARGETS } from "../core/contracting.ts";
import { findZoneExit, getZone } from "../core/zones.ts";
import { KILL_LOOT_TABLE } from "./havenGate.ts";
import {
  RUSTYARD_ENEMIES,
  RUSTYARD_MARKERS,
  RUSTYARD_ZONE,
} from "./rustyard.ts";

describe("Rustyard Outskirts", () => {
  it("is an irradiated second zone with a return gate and two tougher enemies", () => {
    expect(RUSTYARD_ZONE.id).toBe("rustyard");
    expect(RUSTYARD_ZONE.radiation).toBeGreaterThan(0);
    expect(getZone("rustyard").name).toBe("Rustyard Outskirts");
    expect(RUSTYARD_MARKERS.some((marker) => marker.label === "Return to Haven Gate")).toBe(
      true,
    );
    expect(RUSTYARD_ENEMIES.map((enemy) => enemy.name)).toEqual([
      "Rust Stalker",
      "Rivet Thrower",
    ]);
    expect(RUSTYARD_ENEMIES[0]!.hitpoints).toBeGreaterThan(16);
    expect(KILL_LOOT_TABLE.rust_stalker?.some((drop) => drop.itemId === "scrap_metal")).toBe(
      true,
    );
    expect(KILL_LOOT_TABLE.rivet_thrower?.some((drop) => drop.itemId === "scrap_bolt")).toBe(
      true,
    );
    expect(CONTRACT_TARGETS).toEqual(
      expect.arrayContaining(["rust_stalker", "rivet_thrower"]),
    );
    expect(findZoneExit("marker_gate_rustyard")?.to).toBe("rustyard");
    expect(findZoneExit("marker_gate_haven")?.to).toBe("haven_gate");
  });
});
