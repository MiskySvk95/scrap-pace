import "./style.css";
import {
  consumeRecentFx,
  createCombatState,
  createCombatTarget,
  disengage,
  engageTarget,
  forcePlayerDown,
  type CombatFxEvent,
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
  nearestWalkableTile,
  nextPathStep,
  tilesEqual,
  type TileCoord,
} from "./core/movement.ts";
import {
  FILTER_CHARGE_MAX,
  computeInventoryCapacity,
  hasHeadMask,
  hasNeckFilter,
  resolveCombatLoadout,
} from "./core/slots.ts";
import {
  findZoneExit,
  getZone,
  type ZoneId,
} from "./core/zones.ts";
import { havenBlockedTileKeys } from "./render/havenScenery.ts";
import {
  addToInventory,
  createEmptyInventory,
  createEmptyStash,
  removeFromInventory,
} from "./core/stash.ts";
import { TickEngine, tickWorld } from "./core/ticks.ts";
import { levelForXp } from "./core/xp.ts";
import { emptyEquipment } from "./core/types.ts";
import {
  HAVEN_GATE_NPCS,
  HAVEN_GATE_RESPAWN_TILE,
  HAVEN_GATE_TARGETS,
  ITEM_CATALOG,
  KILL_LOOT_TABLE,
  STARTER_EQUIPMENT_IDS,
  STARTER_INVENTORY_STACKS,
  STARTER_STASH_STACKS,
  type WorldMarkerDefinition,
} from "./data/havenGate.ts";
import { RUSTYARD_ENEMIES, RUSTYARD_TARGETS } from "./data/rustyard.ts";
import {
  createGridScene,
  type ProjectileKind,
} from "./render/gridScene.ts";
import { createCombatHud } from "./ui/combatHud.ts";
import { createDrawer, type DockTabId, type GameUiState } from "./ui/drawer.ts";
import { createGameLog } from "./ui/gameLog.ts";
import { createInventoryPanel } from "./ui/inventoryPanel.ts";
import { createRadarHud, type RadarBlip } from "./ui/radarHud.ts";
import { createSkillsPanel } from "./ui/skillsPanel.ts";
import { createStatusOrbs } from "./ui/statusOrbs.ts";

const canvasEl = document.querySelector<HTMLCanvasElement>("#game-canvas");
const zoneEl = document.querySelector<HTMLElement>("#status-zone");
const plateLevelEl = document.querySelector<HTMLElement>("#plate-level");
const plateTickEl = document.querySelector<HTMLElement>("#plate-tick");
const xpBadgeEl = document.querySelector<HTMLElement>("#xp-badge");
const radarTileEl = document.querySelector<HTMLElement>("#radar-tile");
const radarCanvasEl = document.querySelector<HTMLCanvasElement>("#radar-canvas");
const orbsEl = document.querySelector<HTMLElement>("#status-orbs");
const drawerEl = document.querySelector<HTMLElement>("#drawer");
const inventoryEl = document.querySelector<HTMLElement>("#inventory");
const combatEl = document.querySelector<HTMLElement>("#combat-hud");
const skillsEl = document.querySelector<HTMLElement>("#skills-panel");
const logEl = document.querySelector<HTMLElement>("#game-log");
const dockDrawerEl = document.querySelector<HTMLElement>("#dock-drawer");
const dockTabsEl = document.querySelector<HTMLElement>("#icon-rail");
const dockResizeEl = document.querySelector<HTMLElement>("#dock-resize");

if (
  !canvasEl ||
  !zoneEl ||
  !plateLevelEl ||
  !plateTickEl ||
  !xpBadgeEl ||
  !radarTileEl ||
  !radarCanvasEl ||
  !orbsEl ||
  !drawerEl ||
  !inventoryEl ||
  !combatEl ||
  !skillsEl ||
  !logEl ||
  !dockDrawerEl ||
  !dockTabsEl ||
  !dockResizeEl
) {
  throw new Error("ScrapPace HUD markup is missing");
}

const canvas = canvasEl;
const zoneHeading = zoneEl;
const plateLevel = plateLevelEl;
const plateTick = plateTickEl;
const xpBadge = xpBadgeEl;
const radarTile = radarTileEl;
const radarCanvas = radarCanvasEl;
const orbsRoot = orbsEl;
const drawerRoot = drawerEl;
const inventoryRoot = inventoryEl;
const combatRoot = combatEl;
const skillsRoot = skillsEl;
const logRoot = logEl;
const dockDrawer = dockDrawerEl;
const dockTabs = dockTabsEl;
const dockResize = dockResizeEl;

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
  zoneRadiation: 0,
  filterCharges: 0,
  beltOwned: true,
  instantInteract: false,
  status: "Click a marker or open a panel tab.",
  activeDrawerTab: "weapons_armor",
  activeDockTab: null,
  drawerOpen: false,
  npc: null,
};

const combat = createCombatState(
  [...HAVEN_GATE_TARGETS, ...RUSTYARD_TARGETS].map((target) =>
    createCombatTarget(target),
  ),
);
const contracting = createContractingState();
const death = createDeathState();
const lootByZone = {
  haven_gate: createGroundLootState(),
  rustyard: createGroundLootState(),
};
let currentZoneId: ZoneId = "haven_gate";
let groundLoot = lootByZone.haven_gate;
const radiation = { filterCharges: 0 };
const lootMarkerIds = new Set<string>();

const bounds = {
  width: getZone(currentZoneId).width,
  height: getZone(currentZoneId).height,
};

function currentZone() {
  return getZone(currentZoneId);
}

function currentMarkers(): readonly WorldMarkerDefinition[] {
  return currentZone().markers;
}

let player: TileCoord = { ...HAVEN_GATE_RESPAWN_TILE };
let destination: TileCoord | null = null;
let pendingMarkerId: string | null = null;
let pendingTargetId: string | null = null;
let lastPlayerTile: TileCoord = { ...HAVEN_GATE_RESPAWN_TILE };
const havenBlocked = havenBlockedTileKeys();

function zoneBlockedTiles(): ReadonlySet<string> | undefined {
  return currentZoneId === "haven_gate" ? havenBlocked : undefined;
}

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
  if (grave.zoneId && grave.zoneId !== currentZoneId) {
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
    currentMarkers().find((entry) => entry.id === markerId) ??
    (markerId === GRAVESTONE_MARKER_ID ? gravestoneMarker() ?? undefined : undefined) ??
    groundLootMarker(markerId)
  );
}

function lootTiles(): Record<string, TileCoord> {
  const tiles: Record<string, TileCoord> = {};
  for (const marker of currentMarkers()) {
    if (marker.targetId) {
      tiles[marker.targetId] = marker.tile;
    }
  }
  return tiles;
}

function targetTile(targetId: string): TileCoord | null {
  return currentMarkers().find((marker) => marker.targetId === targetId)?.tile ?? null;
}

function targetMarkerId(targetId: string): string | undefined {
  return currentMarkers().find((marker) => marker.targetId === targetId)?.id;
}

function projectileForWeapon(
  weaponClass: CombatFxEvent["weaponClass"],
): ProjectileKind | null {
  if (weaponClass === "bow") {
    return "arrow";
  }
  if (weaponClass === "crossbow") {
    return "bolt";
  }
  if (weaponClass === "javelin") {
    return "javelin";
  }
  if (weaponClass === "thrown") {
    return "thrown";
  }
  return null;
}

function playTickCombatFx(
  events: readonly CombatFxEvent[],
  playerTile: TileCoord,
  tilesByTarget: Record<string, TileCoord>,
): void {
  for (const event of events) {
    const enemyTile = tilesByTarget[event.targetId];
    if (!enemyTile) {
      continue;
    }
    if (event.source === "player") {
      scene.playCombatFx({
        from: playerTile,
        to: enemyTile,
        projectile: projectileForWeapon(event.weaponClass),
        hit: event.hit,
        damage: event.damage,
        flash: "target",
        targetMarkerId: targetMarkerId(event.targetId),
      });
      continue;
    }
    scene.playCombatFx({
      from: enemyTile,
      to: playerTile,
      projectile: event.attackStyle === "projectile" ? "enemy" : null,
      hit: event.hit,
      damage: event.damage,
      flash: "player",
    });
  }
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
  for (const marker of currentMarkers()) {
    if (!marker.targetId) {
      continue;
    }
    const target = combat.targets[marker.targetId];
    const alive = Boolean(target && target.hp > 0);
    scene.setMarkerVisible(marker.id, alive);
    scene.setMarkerHp(marker.id, alive && target ? target.hp : null, target?.maxHp);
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
  zoneHeading.textContent = currentZone().name.toUpperCase();
  plateLevel.textContent = `LV ${levelForXp(combat.playerXp)}`;
  plateTick.textContent = `0.6s TICK ${tick}`;
  xpBadge.textContent = `XP ${combat.playerXp}`;
  radarTile.textContent = `${player.x}, ${player.z}`;
  statusOrbs.render();
  scene.setPlayerHp(combat.playerHp, combat.playerMaxHp);
  scene.setPlayerEquipment(
    uiState.equipment,
    ITEM_CATALOG,
    uiState.ownedItemIds,
  );
}

function renderDock(): void {
  dockDrawer.hidden = !uiState.drawerOpen;
  combatRoot.hidden = uiState.activeDockTab !== "combat" || uiState.npc !== null;
  skillsRoot.hidden = uiState.activeDockTab !== "skills" || uiState.npc !== null;
  inventoryRoot.hidden = uiState.activeDockTab !== "inventory" || uiState.npc !== null;
  for (const button of dockTabs.querySelectorAll<HTMLButtonElement>("[data-dock-tab]")) {
    const tab = button.dataset.dockTab as DockTabId | undefined;
    button.classList.toggle("active", tab === uiState.activeDockTab && uiState.npc === null);
    button.setAttribute("aria-selected", tab === uiState.activeDockTab ? "true" : "false");
  }
}

function renderZoneChrome(): void {
  const zone = currentZone();
  zoneHeading.textContent = zone.name.toUpperCase();
  const helpZoneHeading = document.querySelector<HTMLElement>("#help-zone-heading");
  const helpZoneNotes = document.querySelector<HTMLUListElement>("#help-zone-notes");
  if (!helpZoneHeading || !helpZoneNotes) {
    return;
  }
  helpZoneHeading.textContent = zone.name;
  helpZoneNotes.innerHTML = "";
  if (currentZoneId === "haven_gate") {
    for (const npc of HAVEN_GATE_NPCS) {
      const item = document.createElement("li");
      item.textContent = `${npc.name} — ${npc.summary}`;
      item.title = npc.summary;
      helpZoneNotes.append(item);
    }
    return;
  }
  for (const enemy of RUSTYARD_ENEMIES) {
    const item = document.createElement("li");
    item.textContent = `${enemy.name} — Lv ${enemy.level} · ${enemy.hitpoints} HP · radiation ${zone.radiation}`;
    item.title = item.textContent;
    helpZoneNotes.append(item);
  }
}

function radarBlips(): RadarBlip[] {
  const blips: RadarBlip[] = currentMarkers().map((marker) => ({
    id: marker.id,
    tile: marker.tile,
    kind:
      marker.kind === "npc" ||
      marker.kind === "target" ||
      marker.kind === "gate" ||
      marker.kind === "stash"
        ? marker.kind
        : "other",
    visible: marker.targetId ? (combat.targets[marker.targetId]?.hp ?? 0) > 0 : true,
  }));
  const grave = gravestoneMarker();
  if (grave) {
    blips.push({ id: grave.id, tile: grave.tile, kind: "other" });
  }
  for (const pile of groundLoot.piles) {
    blips.push({ id: pile.id, tile: pile.tile, kind: "other" });
  }
  return blips;
}

function maybeSeatFilter(): void {
  if (uiState.zoneRadiation <= 0) {
    return;
  }
  if (!hasHeadMask(uiState.equipment, ITEM_CATALOG)) {
    return;
  }
  if (uiState.equipment.NECK === "scrap_filter" && radiation.filterCharges > 0) {
    uiState.filterCharges = radiation.filterCharges;
    return;
  }
  const removed = removeFromInventory(uiState.inventory, "scrap_filter", 1);
  if (!removed.ok) {
    if (uiState.equipment.NECK === "scrap_filter") {
      uiState.equipment.NECK = null;
    }
    radiation.filterCharges = 0;
    uiState.filterCharges = 0;
    refreshOwned();
    return;
  }
  uiState.equipment.NECK = "scrap_filter";
  radiation.filterCharges = FILTER_CHARGE_MAX;
  uiState.filterCharges = radiation.filterCharges;
  refreshOwned();
}

function applyZone(zoneId: ZoneId, arriveTile: TileCoord): void {
  currentZoneId = zoneId;
  groundLoot = lootByZone[zoneId];
  const zone = currentZone();
  bounds.width = zone.width;
  bounds.height = zone.height;
  uiState.zoneRadiation = zone.radiation;
  player = { ...arriveTile };
  lastPlayerTile = { ...player };
  destination = null;
  pendingMarkerId = null;
  pendingTargetId = null;
  if (combat.targetId) {
    disengage(combat);
  }
  lootMarkerIds.clear();
  maybeSeatFilter();
  scene.loadZone({
    markers: zone.markers,
    mood: zone.mood,
    startTile: player,
  });
  scene.setDestination(null);
  renderZoneChrome();
  syncTargetMarkers();
  syncGravestoneMarker();
  syncGroundLootMarkers();
}

function tryUseGate(markerId: string): boolean {
  const exit = findZoneExit(markerId);
  if (!exit || exit.from !== currentZoneId) {
    return false;
  }
  applyZone(exit.to, exit.arriveTile);
  const next = currentZone();
  const message =
    next.radiation > 0
      ? `Entered ${next.name}. Radiation ${next.radiation}.`
      : `Returned to ${next.name}.`;
  drawer.setStatus(message);
  appendCombatLog([message]);
  return true;
}

function respawnInHaven(): void {
  applyZone("haven_gate", HAVEN_GATE_RESPAWN_TILE);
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
    zoneId: currentZoneId,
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
    renderDock();
    return;
  }
  if (marker.kind === "gate") {
    tryUseGate(marker.id);
    return;
  }
  const npc = HAVEN_GATE_NPCS.find((entry) => entry.id === marker.npcId);
  if (npc) {
    drawer.openNpc(npc);
    renderDock();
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

function tryUseGateUnderfoot(): void {
  const gate = currentMarkers().find(
    (marker) => marker.kind === "gate" && tilesEqual(player, marker.tile),
  );
  if (gate) {
    tryUseGate(gate.id);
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
    marker.kind === "ground_loot" || marker.kind === "gate"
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
    renderDock();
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
  () => uiState.inventory,
  () => {
    statusOrbs.render();
    gameLog.render(combat.log);
  },
);

const skillsPanel = createSkillsPanel(skillsRoot, () => ({
  combatXp: combat.playerXp,
  contractingXp: contracting.xp,
}));
const gameLog = createGameLog(logRoot);
const statusOrbs = createStatusOrbs(orbsRoot, () => ({
  combat,
  zoneRadiation: uiState.zoneRadiation,
  filterCharges: radiation.filterCharges,
  filterEquipped: hasNeckFilter(uiState.equipment, ITEM_CATALOG),
  maskEquipped: hasHeadMask(uiState.equipment, ITEM_CATALOG),
}));

const followCameraBtn = document.querySelector<HTMLButtonElement>(
  "#follow-camera-toggle",
);

const engine = new TickEngine({
  onSnapshot: (snapshot) => {
    if (combat.playerDown) {
      handleDeathIfNeeded();
    } else {
      const step =
        currentZoneId === "haven_gate"
          ? nextPathStep(player, destination, bounds, havenBlocked)
          : advanceTowardDestination(player, destination, bounds);
      player = step.position;
      destination = step.destination;
      scene.setPlayerTile(player);
      scene.setDestination(destination);
      tryOpenPendingMarker();
      tryEngagePendingTarget();
      tryPickupLootUnderfoot();
      tryUseGateUnderfoot();
    }
    syncTargetMarkers();
    syncGravestoneMarker();
    syncGroundLootMarkers();
    renderHud(snapshot.tick);
    combatHud.render();
    inventoryPanel.render();
    skillsPanel.render();
    drawer.render();
    gameLog.render(combat.log);
    renderDock();
  },
});

engine.subscribe(() => {
  refreshOwned();
  radiation.filterCharges = uiState.filterCharges;
  const activeId = combat.targetId;
  const playerTileAtTick = { ...player };
  const tilesByTarget = lootTiles();
  const result = tickWorld({
    combat,
    combatTick: {
      equipment: uiState.equipment,
      catalog: ITEM_CATALOG,
      zoneRadiation: uiState.zoneRadiation,
      inRange: activeId ? targetInRange(activeId) || uiState.instantInteract : false,
      inventory: uiState.inventory,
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
    radiation,
    zoneId: currentZoneId,
  });
  uiState.filterCharges = radiation.filterCharges;
  if (result.log.length > 0) {
    appendCombatLog(result.log);
  }
  playTickCombatFx(consumeRecentFx(combat), playerTileAtTick, tilesByTarget);
  if (result.died) {
    refreshOwned();
    respawnInHaven();
  }
  syncTargetMarkers();
  syncGravestoneMarker();
  syncGroundLootMarkers();
});

const scene = createGridScene({
  canvas,
  widthTiles: currentZone().width,
  heightTiles: currentZone().height,
  startTile: player,
  markers: currentMarkers(),
  onTileClick: (tile) => {
    pendingMarkerId = null;
    pendingTargetId = null;
    if (combat.targetId) {
      disengage(combat);
    }
    destination =
      currentZoneId === "haven_gate"
        ? (nearestWalkableTile(player, tile, bounds, havenBlocked) ?? tile)
        : tile;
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
        zoneBlockedTiles(),
      );
      scene.setDestination(destination);
      drawer.setStatus(`Closing in on ${marker.label}...`);
      return;
    }

    pendingTargetId = null;
    if (combat.targetId) {
      disengage(combat);
    }
    const standOnTile = marker.kind === "ground_loot" || marker.kind === "gate";
    const inLootRange = standOnTile
      ? tilesEqual(player, marker.tile)
      : isInInteractRange(player, marker.tile);
    if (uiState.instantInteract || inLootRange) {
      pendingMarkerId = null;
      destination = null;
      scene.setDestination(null);
      openMarker(markerId);
      return;
    }
    const approach = standOnTile
      ? marker.tile
      : nearestApproachTile(player, marker.tile, bounds, zoneBlockedTiles());
    pendingMarkerId = markerId;
    destination = approach;
    scene.setDestination(destination);
    drawer.setStatus(`Walking to ${marker.label}...`);
  },
});

function renderFollowCameraButton(): void {
  if (!followCameraBtn) {
    return;
  }
  const on = scene.getFollowCamera();
  followCameraBtn.textContent = on ? "Follow Cam" : "Free Cam";
  followCameraBtn.classList.toggle("active", on);
}

followCameraBtn?.addEventListener("click", () => {
  scene.setFollowCamera(!scene.getFollowCamera());
  renderFollowCameraButton();
});
renderFollowCameraButton();

dockTabs.addEventListener("click", (event) => {
  const button = (event.target as HTMLElement | null)?.closest<HTMLButtonElement>(
    "[data-dock-tab]",
  );
  const tab = button?.dataset.dockTab as DockTabId | undefined;
  if (!tab) {
    return;
  }
  drawer.openDockTab(uiState.activeDockTab === tab && uiState.npc === null ? null : tab);
  inventoryPanel.render();
  skillsPanel.render();
  combatHud.render();
  renderDock();
});

let dockWidth = 300;
function applyDockWidth(width: number): void {
  dockWidth = Math.min(320, Math.max(280, width));
  document.documentElement.style.setProperty("--dock-width", `${dockWidth}px`);
}

dockResize.addEventListener("pointerdown", (event) => {
  event.preventDefault();
  const startX = event.clientX;
  const startWidth = dockWidth;
  const onMove = (moveEvent: PointerEvent) => {
    applyDockWidth(startWidth + (startX - moveEvent.clientX));
  };
  const onUp = () => {
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", onUp);
  };
  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", onUp);
});

const radar = createRadarHud(radarCanvas, () => ({
  player,
  yaw: scene.getCameraState().yaw,
  width: currentZone().width,
  height: currentZone().height,
  blips: radarBlips(),
}));

renderZoneChrome();
syncTargetMarkers();
syncGroundLootMarkers();
inventoryPanel.render();
skillsPanel.render();
combatHud.render();
drawer.render();
gameLog.render(combat.log);
renderHud(engine.currentTick);
renderDock();
engine.start();

window.addEventListener("beforeunload", () => {
  engine.stop();
  radar.dispose();
  scene.dispose();
});
