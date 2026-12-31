import { describe, expect, it } from "vitest";
import { havenGateModelUrl, modelUrl } from "./modelLoader.ts";

describe("local model override urls", () => {
  it("points Haven Gate overrides at /models/haven-gate and keeps the generic fallback", () => {
    expect(havenGateModelUrl("player")).toBe("/models/haven-gate/player.glb");
    expect(havenGateModelUrl("/stall.glb")).toBe("/models/haven-gate/stall.glb");
    expect(modelUrl("player")).toBe("/models/player.glb");
  });
});
