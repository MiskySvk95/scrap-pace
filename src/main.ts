import "./style.css";
import {
  createCombatState,
  createCombatTarget,
  disengage,
  engageTarget,
  forcePlayerDown,
} from "./core/combat.ts";
import {
  assignContract,
  blockContract,
  contractSummary,
  createContractingState,
  skipContract,
} from "./core/contracting.ts";
import {
  GRAVESTONE_MARKER_ID,
  applyDeath,
  createDeathState,
  deathKeepSummary,
  gravestoneSummary,
  reclaimGravestoneForFee,
  retrieveGravestoneItems,
} from "./core/death.ts";
import {
  createGroundLootState,
  findGroundLoot,
  groundLootLabel,
  pickupGroundLoot,
} from "./core/groundLoot.ts";
import {
  advanceTowardDestination,
  chebyshevDistance,
  isInInteractRange,
  nearestApproachTile,
  nearestTileInWeaponRange,
  tilesEqual,
  type TileCoord,
} from "./core/movement.ts";
import { computeInventoryCapacity, resolveCombatLoadout } from "./core/slots.ts";
import {
  addToInventory,
  createEmptyInventory,
  createEmptyStash,
  usedInventorySlots,
} from "./core/stash.ts";
import { TickEngine, tickWorld } from "./core/ticks.ts";
import { emptyEquipment } from "./core/types.ts";
import { levelForXp } from "./core/xp.ts";
import {
  HAVEN_GATE_MARKERS,
  HAVEN_GATE_NPCS,
  HAVEN_GATE_RESPAWN_TILE,
  HAVEN_GATE_TARGETS,
  HAVEN_GATE_ZONE,
  ITEM_CATALOG,
  KILL_LOOT_TABLE,
  STARTER_EQUIPMENT_IDS,
  STARTER_INVENTORY_STACKS,
  STARTER_STASH_STACKS,
  type WorldMarkerDefinition,
} from "./data/havenGate.ts";
import { createGridScene } from "./render/gridScene.ts";
import { createCombatHud } from "./ui/combatHud.ts";
import { createDrawer, type GameUiState } from "./ui/drawer.ts";
import { createInventoryPanel } from "./ui/inventoryPanel.ts";

const canvasEl = document.querySelector<HTMLCanvasElement>("#game-canvas");
const statsEl = document.querySelector<HTMLDListElement>("#hud-stats");
const npcListEl = document.querySelector<HTMLUListElement>("#hud-npcs");
const drawerEl = document.querySelector<HTMLElement>("#drawer");
const inventoryEl = document.querySelector<HTMLElement>("#inventory");
const combatEl = document.querySelector<HTMLElement>("#combat-hud");

if (!canvasEl || !statsEl || !npcListEl || !drawerEl || !inventoryEl || !combatEl) {
  throw new Error("ScrapPace HUD markup is missing");
}

const canvas = canvasEl;
const stats = statsEl;
const npcList = npcListEl;
const drawerRoot = drawerEl;
const inventoryRoot = inventoryEl;
const combatRoot = combatEl;

const equipment = emptyEquipment();
for (const [slot, itemId] of Object.entries(STARTER_EQUIPMENT_IDS)) {
  equipment[slot as keyof typeof equipment] = itemId;
}

const inventory = createEmptyInventory();
for (const stack of STARTER_INVENTORY_STACKS) {
  inventory.stacks.push({ itemId: stack.itemId, quantity: stack.quantity });
}

const stash = createEmptyStash();
for (const stack of STARTER_STASH_STACKS) {
  addToInventory(
    { stacks: stash.tabs[ITEM_CATALOG[stack.itemId]!.category] },
    ITEM_CATALOG,
    stack.itemId,
    stack.quantity,
    Number.POSITIVE_INFINITY,
  );
}

const uiState: GameUiState = {
  inventory,
  stash,
  equipment,
  ownedItemIds: new Set<string>(),
  catalog: ITEM_CATALOG,
  zoneRadiation: HAVEN_GATE_ZONE.radiation,
  beltOwned: true,
  instantInteract: false,
  status: "Click a marker or open Stash / Gear.",
  activeDrawerTab: "weapons_armor",
  drawerOpen: false,
  npc: null,
};

const combat = createCombatState(
  HAVEN_GATE_TARGETS.map((target) => createCombatTarget(target)),
);
const contracting = createContractingState();
const death = createDeathState();
const groundLoot = createGroundLootState();
const lootMarkerIds = new Set<string>();

const bounds = {
  width: HAVEN_GATE_ZONE.width,
  height: HAVEN_GATE_ZONE.height,
};

let player: TileCoord = { ...HAVEN_GATE_RESPAWN_TILE };
let destination: TileCoord | null = null;
let pendingMarkerId: string | null = null;
let pendingTargetId: string | null = null;
let lastPlayerTile: TileCoord = { ...HAVEN_GATE_RESPAWN_TILE };

function refreshOwned(): void {
  uiState.ownedItemIds.clear();
  for (const itemId of Object.values(uiState.equipment)) {
    if (itemId) {
      uiState.ownedItemIds.add(itemId);
    }
  }
  for (const stack of uiState.inventory.stacks) {
    uiState.ownedItemIds.add(stack.itemId);
  }
  for (const tab of Object.values(uiState.stash.tabs)) {
    for (const stack of tab) {
      uiState.ownedItemIds.add(stack.itemId);
    }
  }
  if (uiState.beltOwned) {
    uiState.ownedItemIds.add("belt_pack");
  }
}

function currentCapacity(): number {
  refreshOwned();
  return computeInventoryCapacity(
    uiState.equipment,
    ITEM_CATALOG,
    uiState.ownedItemIds,
  );
}

function gravestoneMarker(): WorldMarkerDefinition | null {
  const grave = death.gravestone;
  if (!grave || grave.expired) {
    return null;
  }
  return {
    id: GRAVESTONE_MARKER_ID,
    label: `Gravestone (${grave.remainingTicks})`,
    kind: "gravestone",
    tile: grave.tile,
    color: 0xcfc6a8,
  };
}

function groundLootMarker(markerId: string): WorldMarkerDefinition | undefined {
  const pile = findGroundLoot(groundLoot, markerId);
  if (!pile) {
    return undefined;
  }
  return {
    id: pile.id,
    label: groundLootLabel(pile, ITEM_CATALOG),
    kind: "ground_loot",
    tile: pile.tile,
    color: 0xd8b15a,
  };
}

function findMarker(markerId: string): WorldMarkerDefinition | undefined {
  return (
    HAVEN_GATE_MARKERS.find((entry) => entry.id === markerId) ??
    (markerId === GRAVESTONE_MARKER_ID ? gravestoneMarker() ?? undefined : undefined) ??
    groundLootMarker(markerId)
  );
}

function lootTiles(): Record<string, TileCoord> {
  const tiles: Record<string, TileCoord> = {};
  for (const marker of HAVEN_GATE_MARKERS) {
    if (marker.targetId) {
      tiles[marker.targetId] = marker.tile;
    }
  }
  return tiles;
}

function targetTile(targetId: string): TileCoord | null {
  return HAVEN_GATE_MARKERS.find((marker) => marker.targetId === targetId)?.tile ?? null;
}

function combatRange(): number {
  const loadout = resolveCombatLoadout(uiState.equipment, ITEM_CATALOG);
  return loadout.ok ? loadout.range : 1;
}

function targetInRange(targetId: string): boolean {
  const tile = targetTile(targetId);
  const target = combat.targets[targetId];
  return (
    tile !== null &&
    Boolean(target && target.hp > 0) &&
    chebyshevDistance(player, tile) <= combatRange()
  );
}

function syncTargetMarkers(): void {
  for (const marker of HAVEN_GATE_MARKERS) {
    if (!marker.targetId) {
      continue;
    }
    const target = combat.targets[marker.targetId];
    scene.setMarkerVisible(marker.id, Boolean(target && target.hp > 0));
  }
}

function syncGravestoneMarker(): void {
  const marker = gravestoneMarker();
  if (!marker) {
    scene.removeMarker(GRAVESTONE_MARKER_ID);
    return;
  }
  scene.upsertMarker({
    id: marker.id,
    label: marker.label,
    tile: marker.tile,
    color: marker.color,
  });
}

function syncGroundLootMarkers(): void {
  const liveIds = new Set(groundLoot.piles.map((pile) => pile.id));
  for (const id of lootMarkerIds) {
    if (!liveIds.has(id)) {
      scene.removeMarker(id);
      lootMarkerIds.delete(id);
    }
  }
  for (const pile of groundLoot.piles) {
    scene.upsertMarker({
      id: pile.id,
      label: groundLootLabel(pile, ITEM_CATALOG),
      tile: pile.tile,
      color: 0xd8b15a,
      shape: "crate",
    });
    lootMarkerIds.add(pile.id);
  }
}

function renderHud(tick: number): void {
  stats.innerHTML = `
    <dt>Zone</dt><dd>${HAVEN_GATE_ZONE.name}</dd>
    <dt>Tick</dt><dd>${tick}</dd>
    <dt>Level</dt><dd>${levelForXp(combat.playerXp)}</dd>
    <dt>Inventory</dt><dd>${usedInventorySlots(uiState.inventory)} / ${currentCapacity()}</dd>
    <dt>Radiation</dt><dd>${uiState.zoneRadiation}</dd>
    <dt>Tile</dt><dd>${player.x}, ${player.z}</dd>
  `;
}

function respawnInHaven(): void {
  player = { ...HAVEN_GATE_RESPAWN_TILE };
  lastPlayerTile = { ...player };
  destination = null;
  pendingMarkerId = null;
  pendingTargetId = null;
  scene.setPlayerTile(player);
  scene.setDestination(null);
}

function handleDeathIfNeeded(): boolean {
  if (!combat.playerDown && combat.playerHp > 0) {
    return false;
  }
  applyDeath({
    death,
    combat,
    equipment: uiState.equipment,
    inventory: uiState.inventory,
    catalog: ITEM_CATALOG,
    tile: player,
  });
  refreshOwned();
  respawnInHaven();
  syncGravestoneMarker();
  const summary = deathKeepSummary(death, ITEM_CATALOG);
  drawer.setStatus(
    death.gravestone
      ? `Died. Kept: ${summary.kept}. Gravestone: ${summary.lost}.`
      : `Died. Kept: ${summary.kept}. No items were lost.`,
  );
  return true;
}

function pickupLoot(pileId: string): void {
  const result = pickupGroundLoot(
    groundLoot,
    pileId,
    uiState.inventory,
    ITEM_CATALOG,
    currentCapacity(),
  );
  refreshOwned();
  syncGroundLootMarkers();
  inventoryPanel.render();
  if (result.taken.length === 0) {
    const message = result.reason ?? "Could not pick up ground loot.";
    drawer.setStatus(message);
    appendCombatLog([message]);
    return;
  }
  const names = result.taken
    .map((stack) => `${ITEM_CATALOG[stack.itemId]?.name ?? stack.itemId} ×${stack.quantity}`)
    .join(", ");
  const message =
    result.leftover.length > 0
      ? `Picked up ${names}. Inventory full; remaining loot stays on the ground.`
      : `Picked up ${names}.`;
  drawer.setStatus(message);
  appendCombatLog([message]);
}

function retrieveGrave(): void {
  const result = retrieveGravestoneItems(
    death,
    uiState.inventory,
    ITEM_CATALOG,
    currentCapacity(),
  );
  refreshOwned();
  syncGravestoneMarker();
  if (result.taken.length === 0) {
    drawer.setStatus(result.reason ?? "Could not retrieve gravestone items.");
    return;
  }
  const names = result.taken
    .map((stack) => `${ITEM_CATALOG[stack.itemId]?.name ?? stack.itemId} ×${stack.quantity}`)
    .join(", ");
  drawer.setStatus(
    result.leftover.length > 0
      ? `Retrieved ${names}. Inventory full; some items remain.`
      : `Retrieved ${names} from the gravestone.`,
  );
}

function openMarker(markerId: string): void {
  const marker = findMarker(markerId);
  if (!marker) {
    return;
  }
  if (marker.kind === "gravestone") {
    retrieveGrave();
    return;
  }
  if (marker.kind === "ground_loot") {
    pickupLoot(marker.id);
    return;
  }
  if (marker.kind === "stash") {
    drawer.openStash();
    return;
  }
  const npc = HAVEN_GATE_NPCS.find((entry) => entry.id === marker.npcId);
  if (npc) {
    drawer.openNpc(npc);
  }
}

function tryEngagePendingTarget(): void {
  if (!pendingTargetId) {
    return;
  }
  if (uiState.instantInteract || targetInRange(pendingTargetId)) {
    engageTarget(combat, pendingTargetId);
    pendingTargetId = null;
    destination = null;
    scene.setDestination(null);
    combatHud.render();
  }
}

function tryPickupLootUnderfoot(): void {
  if (tilesEqual(player, lastPlayerTile)) {
    return;
  }
  lastPlayerTile = { ...player };
  const pile = groundLoot.piles.find((entry) => tilesEqual(player, entry.tile));
  if (pile) {
    pickupLoot(pile.id);
  }
}

function tryOpenPendingMarker(): void {
  if (!pendingMarkerId) {
    return;
  }
  const marker = findMarker(pendingMarkerId);
  if (!marker) {
    pendingMarkerId = null;
    return;
  }
  const reached =
    marker.kind === "ground_loot"
      ? uiState.instantInteract || tilesEqual(player, marker.tile)
      : uiState.instantInteract || isInInteractRange(player, marker.tile);
  if (reached) {
    openMarker(pendingMarkerId);
    pendingMarkerId = null;
  }
}

function appendCombatLog(lines: readonly string[]): void {
  for (const line of lines) {
    combat.log = [...combat.log.slice(-11), line];
  }
}

const drawer = createDrawer(
  drawerRoot,
  uiState,
  () => {
    drawer.render();
    combatHud.render();
    inventoryPanel.render();
    renderHud(engine.currentTick);
  },
  {
    assignContract: () => {
      const result = assignContract(contracting);
      return result.ok
        ? contracting.log.at(-1) ?? "Contract assigned."
        : result.reason ?? "Could not assign a contract.";
    },
    skipContract: () => {
      const result = skipContract(contracting);
      return result.ok
        ? contracting.log.at(-1) ?? "Contract skipped."
        : result.reason ?? "Could not skip.";
    },
    blockContract: () => {
      const result = blockContract(contracting);
      return result.ok
        ? contracting.log.at(-1) ?? "Contract blocked."
        : result.reason ?? "Could not block.";
    },
    reclaimGravestone: () => {
      const result = reclaimGravestoneForFee(
        death,
        uiState.inventory,
        uiState.stash,
        ITEM_CATALOG,
      );
      refreshOwned();
      syncGravestoneMarker();
      if (!result.ok) {
        return result.reason ?? "Could not reclaim gravestone.";
      }
      return `Reclaimed ${result.reclaimed.length} stack(s) to the Global Stash for 4 scrap metal.`;
    },
    simulateDeath: () => {
      forcePlayerDown(combat);
      handleDeathIfNeeded();
      const summary = deathKeepSummary(death, ITEM_CATALOG);
      return `Simulated death. Kept: ${summary.kept}. Gravestone: ${summary.lost}.`;
    },
    contractSummary: () => contractSummary(contracting),
    gravestoneSummary: () => gravestoneSummary(death),
  },
);

const inventoryPanel = createInventoryPanel(
  inventoryRoot,
  () => uiState.equipment,
  () => uiState.inventory,
  () => {
    refreshOwned();
    return uiState.ownedItemIds;
  },
  ITEM_CATALOG,
);

const combatHud = createCombatHud(
  combatRoot,
  () => combat,
  () => uiState.equipment,
  ITEM_CATALOG,
  () => ({
    contract: contractSummary(contracting),
    gravestone: gravestoneSummary(death),
  }),
);

const engine = new TickEngine({
  onSnapshot: (snapshot) => {
    if (combat.playerDown) {
      handleDeathIfNeeded();
    } else {
      const step = advanceTowardDestination(player, destination, bounds);
      player = step.position;
      destination = step.destination;
      scene.setPlayerTile(player);
      scene.setDestination(destination);
      tryOpenPendingMarker();
      tryEngagePendingTarget();
      tryPickupLootUnderfoot();
    }
    syncTargetMarkers();
    syncGravestoneMarker();
    syncGroundLootMarkers();
    renderHud(snapshot.tick);
    combatHud.render();
    inventoryPanel.render();
    if (uiState.drawerOpen) {
      drawer.render();
    }
  },
});

engine.subscribe(() => {
  refreshOwned();
  const activeId = combat.targetId;
  const result = tickWorld({
    combat,
    combatTick: {
      equipment: uiState.equipment,
      catalog: ITEM_CATALOG,
      zoneRadiation: uiState.zoneRadiation,
      inRange: activeId ? targetInRange(activeId) || uiState.instantInteract : false,
    },
    contracting,
    death,
    inventory: uiState.inventory,
    equipment: uiState.equipment,
    catalog: ITEM_CATALOG,
    ownedItemIds: uiState.ownedItemIds,
    playerTile: player,
    lootTable: KILL_LOOT_TABLE,
    lootTiles: lootTiles(),
    groundLoot,
  });
  if (result.log.length > 0) {
    appendCombatLog(result.log);
  }
  if (result.died) {
    refreshOwned();
    respawnInHaven();
  }
  syncTargetMarkers();
  syncGravestoneMarker();
  syncGroundLootMarkers();
});

for (const npc of HAVEN_GATE_NPCS) {
  const item = document.createElement("li");
  item.textContent = `${npc.name} — ${npc.summary}`;
  npcList.append(item);
}

renderHud(engine.currentTick);

const scene = createGridScene({
  canvas,
  widthTiles: HAVEN_GATE_ZONE.width,
  heightTiles: HAVEN_GATE_ZONE.height,
  startTile: player,
  markers: HAVEN_GATE_MARKERS,
  onTileClick: (tile) => {
    pendingMarkerId = null;
    pendingTargetId = null;
    if (combat.targetId) {
      disengage(combat);
    }
    destination = tile;
    scene.setDestination(destination);
  },
  onMarkerClick: (markerId) => {
    const marker = findMarker(markerId);
    if (!marker) {
      return;
    }

    if (marker.kind === "target" && marker.targetId) {
      pendingMarkerId = null;
      const live = combat.targets[marker.targetId];
      if (!live || live.hp <= 0) {
        drawer.setStatus(`${marker.label} is down and will respawn shortly.`);
        return;
      }
      const tile = marker.tile;
      if (uiState.instantInteract || targetInRange(marker.targetId)) {
        pendingTargetId = null;
        destination = null;
        scene.setDestination(null);
        engageTarget(combat, marker.targetId);
        combatHud.render();
        return;
      }
      pendingTargetId = marker.targetId;
      destination = nearestTileInWeaponRange(
        player,
        tile,
        combatRange(),
        bounds,
      );
      scene.setDestination(destination);
      drawer.setStatus(`Closing in on ${marker.label}...`);
      return;
    }

    pendingTargetId = null;
    if (combat.targetId) {
      disengage(combat);
    }
    const lootClick = marker.kind === "ground_loot";
    const inLootRange = lootClick
      ? tilesEqual(player, marker.tile)
      : isInInteractRange(player, marker.tile);
    if (uiState.instantInteract || inLootRange) {
      pendingMarkerId = null;
      destination = null;
      scene.setDestination(null);
      openMarker(markerId);
      return;
    }
    const approach = lootClick
      ? marker.tile
      : nearestApproachTile(player, marker.tile, bounds);
    pendingMarkerId = markerId;
    destination = approach;
    scene.setDestination(destination);
    drawer.setStatus(`Walking to ${marker.label}...`);
  },
});

syncTargetMarkers();
syncGroundLootMarkers();
inventoryPanel.render();
engine.start();

window.addEventListener("beforeunload", () => {
  engine.stop();
  scene.dispose();
});
