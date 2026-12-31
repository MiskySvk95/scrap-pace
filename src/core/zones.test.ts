import { describe, expect, it } from "vitest";
import { findZoneExit, getZone, zoneMarkers } from "./zones.ts";

describe("zone transitions", () => {
  it("keeps Haven Gate safe and links both gates", () => {
    expect(getZone("haven_gate").radiation).toBe(0);
    expect(getZone("rustyard").radiation).toBe(2);
    expect(zoneMarkers("haven_gate").some((marker) => marker.id === "marker_gate_rustyard")).toBe(
      true,
    );
    expect(findZoneExit("marker_gate_rustyard")?.arriveTile).toEqual({ x: 2, z: 16 });
    expect(findZoneExit("marker_gate_haven")?.arriveTile).toEqual({ x: 29, z: 16 });
  });
});
