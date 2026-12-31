import { describe, expect, it } from "vitest";
import {
  CONTRACT_KILL_XP,
  assignContract,
  blockContract,
  createContractingState,
  recordContractKill,
  skipContract,
} from "./contracting.ts";
import { levelForXp } from "./xp.ts";

function sequence(values: number[]): () => number {
  let index = 0;
  return () => {
    const value = values[index] ?? 0;
    index += 1;
    return value;
  };
}

describe("contracting", () => {
  it("assigns a 5-10 kill hound or scavenger contract", () => {
    const state = createContractingState();
    const result = assignContract(state, sequence([0, 0]));
    expect(result.ok).toBe(true);
    expect(state.active?.targetId).toBe("scav_hound");
    expect(state.active?.required).toBe(5);
    expect(assignContract(state).ok).toBe(false);
  });

  it("can assign Rustyard targets from the expanded pool", () => {
    const state = createContractingState();
    assignContract(state, sequence([0.51, 0]));
    expect(state.active?.targetId).toBe("rust_stalker");
  });

  it("tracks kills, awards contracting XP, and pays points on completion", () => {
    const state = createContractingState();
    assignContract(state, sequence([0.26, 0]));
    expect(state.active?.targetId).toBe("stray_scavenger");
    expect(state.active?.required).toBe(5);

    for (let i = 0; i < 4; i += 1) {
      const progress = recordContractKill(state, "stray_scavenger");
      expect(progress.matched).toBe(true);
      expect(progress.completed).toBe(false);
    }
    expect(state.active?.progress).toBe(4);
    expect(recordContractKill(state, "scav_hound").matched).toBe(false);

    const done = recordContractKill(state, "stray_scavenger");
    expect(done.completed).toBe(true);
    expect(done.pointsGained).toBe(3);
    expect(state.points).toBe(3);
    expect(state.streak).toBe(1);
    expect(state.active).toBeNull();
    expect(state.xp).toBe(CONTRACT_KILL_XP * 5 + 40 + 5 * 4);
    expect(levelForXp(state.xp)).toBe(2);
  });

  it("skips and blocks as streak-resetting placeholders", () => {
    const state = createContractingState();
    assignContract(state, sequence([0, 0]));
    expect(skipContract(state).ok).toBe(true);
    expect(state.active).toBeNull();
    expect(state.streak).toBe(0);

    assignContract(state, sequence([0, 0]));
    expect(state.active?.targetId).toBe("scav_hound");
    expect(blockContract(state).ok).toBe(true);
    expect(state.blocked).toEqual(["scav_hound"]);
    assignContract(state, sequence([0, 0]));
    expect(state.active?.targetId).toBe("stray_scavenger");
  });
});
