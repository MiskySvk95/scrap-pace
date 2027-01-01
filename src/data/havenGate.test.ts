import { describe, expect, it } from "vitest";
import {
  HAVEN_GATE_ENEMIES,
  HAVEN_GATE_MARKERS,
  HAVEN_GATE_NPCS,
  HAVEN_GATE_ZONE,
  STARTER_ITEMS,
} from "./havenGate.ts";

describe("Haven Gate starter data", () => {
  it("defines the four settlement NPCs and two starter enemies", () => {
    expect(HAVEN_GATE_ZONE.id).toBe("haven_gate");
    expect(HAVEN_GATE_NPCS.map((npc) => npc.role)).toEqual([
      "general_trader",
      "weaponsmith_repair",
      "chem_filters",
      "contract_broker",
    ]);
    expect(HAVEN_GATE_ENEMIES.map((enemy) => enemy.name)).toEqual([
      "Scav Hound",
      "Stray Scavenger",
    ]);
    expect(HAVEN_GATE_MARKERS.map((marker) => marker.label)).toEqual([
      "Global Stash",
      "Mara Venn",
      "Holt Bracer",
      "Iri Sol",
      "Sable Quill",
      "Scrap Dummy",
      "Scav Hound",
      "Stray Scavenger",
      "Gate to Rustyard",
      "Dust Hound",
      "Ash Jackal",
      "Scrap Beast",
    ]);
    expect(
      HAVEN_GATE_MARKERS.filter((marker) => marker.kind === "target").map(
        (marker) => marker.tile,
      ),
    ).toEqual([
      { x: 20, z: 16 },
      { x: 22, z: 14 },
      { x: 22, z: 20 },
      { x: 26, z: 27 },
      { x: 27, z: 27 },
      { x: 25, z: 28 },
    ]);
  });

  it("includes silent starter weapons and radiation kit pieces", () => {
    const ids = STARTER_ITEMS.map((item) => item.id);
    expect(ids).toEqual(
      expect.arrayContaining([
        "hunting_bow",
        "makeshift_crossbow",
        "wooden_javelin",
        "scrap_spike",
        "scrap_arrow",
        "scrap_bolt",
        "scrap_knife",
        "scrap_shield",
        "BACK_QUIVER",
        "BACK_PACK_10",
        "belt_pack",
        "patched_gas_mask",
        "scrap_filter",
      ]),
    );
  });
});
