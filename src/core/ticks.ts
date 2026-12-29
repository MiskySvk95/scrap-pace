import { consumeRecentKills, tickCombat, type CombatState, type CombatTickContext } from "./combat.ts";
import { recordContractKill, type ContractingState } from "./contracting.ts";
import { applyDeath, tickGravestone, type DeathState } from "./death.ts";
import {
  spawnGroundLoot,
  tickGroundLoot,
  type GroundLootState,
} from "./groundLoot.ts";
import type { TileCoord } from "./movement.ts";
import type { Inventory } from "./stash.ts";
import type { EquipmentMap, ItemCatalog, ItemStack } from "./types.ts";

export const TICK_MS = 600;

export interface TickSnapshot {
  tick: number;
  elapsedMs: number;
  pendingActions: number;
  ranActionIds: readonly string[];
}

export type TickAction = (tick: number) => void;

export type SnapshotCallback = (snapshot: TickSnapshot) => void;

export type TickListener = (tick: number) => void;

interface QueuedAction {
  id: string;
  executeAtTick: number;
  sequence: number;
  run: TickAction;
}

export interface TickEngineOptions {
  onSnapshot?: SnapshotCallback;
  startTick?: number;
}

/**
 * Deterministic 600ms tick engine.
 * Wall-clock `start()` only decides when `step()` is invoked; the tick
 * counter itself always advances by exactly one per step.
 */
export class TickEngine {
  private tick: number;
  private readonly queue: QueuedAction[] = [];
  private nextActionSeq = 1;
  private snapshotCallback: SnapshotCallback | undefined;
  private readonly tickListeners: TickListener[] = [];
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(options: TickEngineOptions = {}) {
    this.tick = options.startTick ?? 0;
    this.snapshotCallback = options.onSnapshot;
  }

  get currentTick(): number {
    return this.tick;
  }

  get pendingCount(): number {
    return this.queue.length;
  }

  get running(): boolean {
    return this.timer !== null;
  }

  onSnapshot(callback: SnapshotCallback | undefined): void {
    this.snapshotCallback = callback;
  }

  /** Subscribe to each completed tick after queued actions run. */
  subscribe(listener: TickListener): () => void {
    this.tickListeners.push(listener);
    return () => {
      const index = this.tickListeners.indexOf(listener);
      if (index !== -1) {
        this.tickListeners.splice(index, 1);
      }
    };
  }

  /**
   * Queue an action to run `delayTicks` ticks from now.
   * Delay 0 is treated as the next tick, because actions only fire on tick
   * boundaries.
   */
  schedule(delayTicks: number, run: TickAction): string {
    if (!Number.isInteger(delayTicks) || delayTicks < 0) {
      throw new Error("delayTicks must be a non-negative integer");
    }

    const wait = delayTicks === 0 ? 1 : delayTicks;
    const id = `act_${this.nextActionSeq}`;
    this.queue.push({
      id,
      executeAtTick: this.tick + wait,
      sequence: this.nextActionSeq,
      run,
    });
    this.nextActionSeq += 1;
    return id;
  }

  cancel(actionId: string): boolean {
    const index = this.queue.findIndex((action) => action.id === actionId);
    if (index === -1) {
      return false;
    }
    this.queue.splice(index, 1);
    return true;
  }

  /** Advance exactly one tick, run due actions, then emit a snapshot. */
  step(): TickSnapshot {
    this.tick += 1;

    const due = this.queue
      .filter((action) => action.executeAtTick <= this.tick)
      .sort((a, b) => {
        if (a.executeAtTick !== b.executeAtTick) {
          return a.executeAtTick - b.executeAtTick;
        }
        return a.sequence - b.sequence;
      });

    const ranActionIds: string[] = [];
    for (const action of due) {
      const index = this.queue.indexOf(action);
      if (index !== -1) {
        this.queue.splice(index, 1);
      }
      action.run(this.tick);
      ranActionIds.push(action.id);
    }

    for (const listener of this.tickListeners) {
      listener(this.tick);
    }

    const snapshot: TickSnapshot = {
      tick: this.tick,
      elapsedMs: this.tick * TICK_MS,
      pendingActions: this.queue.length,
      ranActionIds,
    };
    this.snapshotCallback?.(snapshot);
    return snapshot;
  }

  stepMany(count: number): TickSnapshot {
    if (!Number.isInteger(count) || count < 1) {
      throw new Error("count must be a positive integer");
    }
    let snapshot = this.step();
    for (let i = 1; i < count; i += 1) {
      snapshot = this.step();
    }
    return snapshot;
  }

  start(): void {
    if (this.timer !== null) {
      return;
    }
    this.timer = setInterval(() => {
      this.step();
    }, TICK_MS);
  }

  stop(): void {
    if (this.timer === null) {
      return;
    }
    clearInterval(this.timer);
    this.timer = null;
  }
}

export interface WorldTickContext {
  combat: CombatState;
  combatTick: CombatTickContext;
  contracting: ContractingState;
  death: DeathState;
  inventory: Inventory;
  equipment: EquipmentMap;
  catalog: ItemCatalog;
  ownedItemIds: ReadonlySet<string>;
  playerTile: TileCoord;
  lootTable: Readonly<Record<string, readonly ItemStack[]>>;
  lootTiles: Readonly<Record<string, TileCoord>>;
  groundLoot: GroundLootState;
}

export interface WorldTickResult {
  kills: string[];
  lootAdded: ItemStack[];
  lootOverflow: ItemStack[];
  groundLootSpawned: string[];
  groundLootExpired: string[];
  died: boolean;
  gravestoneExpired: boolean;
  log: string[];
}

function itemLabel(catalog: ItemCatalog, itemId: string): string {
  return catalog[itemId]?.name ?? itemId;
}

/** Combat, kill loot/contracts, death, then gravestone countdown. */
export function tickWorld(context: WorldTickContext): WorldTickResult {
  const log: string[] = [];
  tickCombat(context.combat, context.combatTick);

  const kills = consumeRecentKills(context.combat);
  const lootAdded: ItemStack[] = [];
  const lootOverflow: ItemStack[] = [];
  const groundLootSpawned: string[] = [];

  for (const killId of kills) {
    const drops = context.lootTable[killId] ?? [];
    const tile = context.lootTiles[killId];
    if (drops.length > 0 && tile) {
      const pile = spawnGroundLoot(context.groundLoot, tile, drops);
      if (pile) {
        groundLootSpawned.push(pile.id);
        const names = drops
          .map(
            (drop) =>
              `${itemLabel(context.catalog, drop.itemId)} ×${drop.quantity}`,
          )
          .join(", ");
        log.push(`Ground loot at ${tile.x}, ${tile.z}: ${names}.`);
      }
    }
    const contract = recordContractKill(context.contracting, killId);
    if (contract.matched) {
      log.push(...context.contracting.log.slice(-2));
    }
  }

  let died = false;
  if (context.combat.playerDown || context.combat.playerHp <= 0) {
    applyDeath({
      death: context.death,
      combat: context.combat,
      equipment: context.equipment,
      inventory: context.inventory,
      catalog: context.catalog,
      tile: context.playerTile,
    });
    died = true;
    log.push("Respawned at Haven Gate.");
  }

  const gravestoneExpired = died ? false : tickGravestone(context.death);
  if (gravestoneExpired) {
    log.push("Gravestone timer expired. Reclaim for a scrap fee.");
  }

  const expiredPiles = tickGroundLoot(context.groundLoot);
  const groundLootExpired = expiredPiles.map((pile) => pile.id);
  for (const pile of expiredPiles) {
    log.push(`Ground loot despawned at ${pile.tile.x}, ${pile.tile.z}.`);
  }

  return {
    kills,
    lootAdded,
    lootOverflow,
    groundLootSpawned,
    groundLootExpired,
    died,
    gravestoneExpired,
    log,
  };
}
