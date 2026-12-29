import { describe, expect, it } from "vitest";
import { TickEngine, TICK_MS } from "./ticks.ts";

describe("TickEngine", () => {
  it("uses a fixed 600ms tick and a deterministic counter", () => {
    expect(TICK_MS).toBe(600);

    const engine = new TickEngine();
    expect(engine.currentTick).toBe(0);

    const first = engine.step();
    const second = engine.step();

    expect(first.tick).toBe(1);
    expect(second.tick).toBe(2);
    expect(second.elapsedMs).toBe(1200);
    expect(engine.currentTick).toBe(2);
  });

  it("runs scheduled actions on the due tick in insertion order", () => {
    const engine = new TickEngine();
    const log: string[] = [];

    engine.schedule(2, () => log.push("late"));
    engine.schedule(1, () => log.push("first"));
    engine.schedule(1, () => log.push("second"));

    engine.step();
    expect(log).toEqual(["first", "second"]);

    engine.step();
    expect(log).toEqual(["first", "second", "late"]);
  });

  it("treats delay 0 as the next tick and can cancel queued work", () => {
    const engine = new TickEngine();
    const log: string[] = [];
    const cancelled = engine.schedule(1, () => log.push("cancelled"));
    engine.schedule(0, () => log.push("soon"));

    expect(engine.cancel(cancelled)).toBe(true);
    engine.step();
    expect(log).toEqual(["soon"]);
  });

  it("notifies tick subscribers after each step", () => {
    const seen: number[] = [];
    const engine = new TickEngine();
    engine.subscribe((tick) => seen.push(tick));
    engine.stepMany(3);
    expect(seen).toEqual([1, 2, 3]);
  });

  it("emits a snapshot callback after every tick", () => {
    const snapshots: number[] = [];
    const engine = new TickEngine({
      onSnapshot: (snapshot) => snapshots.push(snapshot.tick),
    });

    engine.schedule(1, () => undefined);
    engine.stepMany(3);

    expect(snapshots).toEqual([1, 2, 3]);
    expect(engine.pendingCount).toBe(0);
  });
});
