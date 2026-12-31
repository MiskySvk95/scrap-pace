import {
  FILTER_CHARGE_MAX,
  computeInventoryCapacity,
  equipItem,
  shouldConsumeNeckFilter,
  unequipSlot,
  validateEquipment,
} from "../core/slots.ts";
import {
  depositAllExceptEquipped,
  depositItem,
  usedInventorySlots,
  withdrawItem,
  type Inventory,
  type Stash,
} from "../core/stash.ts";
import {
  EQUIP_SLOTS,
  type EquipmentMap,
  type ItemCatalog,
  type NpcDefinition,
  type StashTab,
} from "../core/types.ts";
import { ITEM_CATALOG } from "../data/havenGate.ts";

export type DrawerTabId =
  | "weapons_armor"
  | "scrap_crafting"
  | "consumables_filters"
  | "loot";

export type DockTabId =
  | "combat"
  | "skills"
  | "inventory"
  | "gear"
  | "stash"
  | "contracts"
  | "controls";

const DRAWER_TABS: Array<{ id: DrawerTabId; label: string; stashTabs: StashTab[] }> =
  [
    { id: "weapons_armor", label: "Weapons & Armor", stashTabs: ["weapons", "armor"] },
    { id: "scrap_crafting", label: "Scrap & Crafting", stashTabs: ["materials"] },
    {
      id: "consumables_filters",
      label: "Consumables/Filters",
      stashTabs: ["consumables"],
    },
    { id: "loot", label: "Loot", stashTabs: ["misc"] },
  ];

export interface GameUiState {
  inventory: Inventory;
  stash: Stash;
  equipment: EquipmentMap;
  ownedItemIds: Set<string>;
  catalog: ItemCatalog;
  zoneRadiation: number;
  filterCharges: number;
  beltOwned: boolean;
  instantInteract: boolean;
  status: string;
  activeDrawerTab: DrawerTabId;
  activeDockTab: DockTabId | null;
  drawerOpen: boolean;
  npc: NpcDefinition | null;
}

export interface DrawerHandle {
  render: () => void;
  setStatus: (message: string) => void;
  openNpc: (npc: NpcDefinition) => void;
  openStash: () => void;
  closeNpc: () => void;
  openDockTab: (tab: DockTabId | null) => void;
}

export interface DrawerActions {
  assignContract: () => string;
  skipContract: () => string;
  blockContract: () => string;
  reclaimGravestone: () => string;
  simulateDeath: () => string;
  contractSummary: () => string;
  gravestoneSummary: () => string | null;
}

function itemName(itemId: string): string {
  return ITEM_CATALOG[itemId]?.name ?? itemId;
}

function refreshOwned(state: GameUiState): void {
  state.ownedItemIds.clear();
  for (const itemId of Object.values(state.equipment)) {
    if (itemId) {
      state.ownedItemIds.add(itemId);
    }
  }
  for (const stack of state.inventory.stacks) {
    state.ownedItemIds.add(stack.itemId);
  }
  for (const tab of Object.values(state.stash.tabs)) {
    for (const stack of tab) {
      state.ownedItemIds.add(stack.itemId);
    }
  }
  if (state.beltOwned) {
    state.ownedItemIds.add("belt_pack");
  } else {
    state.ownedItemIds.delete("belt_pack");
  }
}

export function createDrawer(
  root: HTMLElement,
  state: GameUiState,
  onChange: () => void,
  actions: DrawerActions,
): DrawerHandle {
  root.innerHTML = `
    <section id="stash-panel">
      <header>
        <h2>Global Stash</h2>
        <p id="capacity-readout"></p>
      </header>
      <div class="tab-row" id="stash-tabs"></div>
      <section>
        <h3>Pack</h3>
        <ul id="inventory-list"></ul>
        <button type="button" id="deposit-all">Deposit All (except equipped gear)</button>
      </section>
      <section>
        <h3>Stash</h3>
        <ul id="stash-list"></ul>
      </section>
    </section>
    <section id="gear-panel" class="gear-panel">
      <h2>Equipment / Slots</h2>
      <div class="equip-board" id="equip-board"></div>
      <div class="toggle-grid" id="gear-toggles"></div>
      <p id="gear-readout"></p>
    </section>
    <section id="contracts-panel">
      <h2>Contracts</h2>
      <p id="contract-summary"></p>
      <div class="contract-actions">
        <button type="button" id="contract-assign">Assign Contract</button>
        <button type="button" id="contract-skip">Skip</button>
        <button type="button" id="contract-block">Block</button>
      </div>
      <section id="reclaim-panel" hidden>
        <h3>Gravestone Reclaim</h3>
        <p id="reclaim-readout"></p>
        <button type="button" id="reclaim-gravestone">Reclaim for 4 scrap</button>
      </section>
    </section>
    <section id="controls-panel">
      <h2>Help / Controls</h2>
      <p>Left-click move/interact/attack · Left-drag pan · Right-drag orbit · Wheel zoom · WASD pan · Arrows orbit</p>
      <h3 id="help-zone-heading">Haven Gate</h3>
      <ul id="help-zone-notes"></ul>
      <label class="debug-toggle">
        <input type="checkbox" id="instant-interact" />
        Instant interact
      </label>
      <button type="button" id="simulate-death">Simulate Death</button>
    </section>
    <section id="npc-card" hidden>
      <h3 id="npc-name"></h3>
      <p id="npc-role"></p>
      <p id="npc-summary"></p>
      <div class="npc-actions" id="npc-actions"></div>
      <p id="npc-contract"></p>
    </section>
    <p id="drawer-status"></p>
  `;

  const capacityReadout = root.querySelector<HTMLElement>("#capacity-readout");
  const tabRow = root.querySelector<HTMLElement>("#stash-tabs");
  const inventoryList = root.querySelector<HTMLUListElement>("#inventory-list");
  const stashList = root.querySelector<HTMLUListElement>("#stash-list");
  const depositAllBtn = root.querySelector<HTMLButtonElement>("#deposit-all");
  const gearToggles = root.querySelector<HTMLElement>("#gear-toggles");
  const gearReadout = root.querySelector<HTMLElement>("#gear-readout");
  const equipBoard = root.querySelector<HTMLElement>("#equip-board");
  const stashPanel = root.querySelector<HTMLElement>("#stash-panel");
  const gearPanel = root.querySelector<HTMLElement>("#gear-panel");
  const contractsPanel = root.querySelector<HTMLElement>("#contracts-panel");
  const controlsPanel = root.querySelector<HTMLElement>("#controls-panel");
  const contractSummaryEl = root.querySelector<HTMLElement>("#contract-summary");
  const assignBtn = root.querySelector<HTMLButtonElement>("#contract-assign");
  const skipBtn = root.querySelector<HTMLButtonElement>("#contract-skip");
  const blockBtn = root.querySelector<HTMLButtonElement>("#contract-block");
  const instant = root.querySelector<HTMLInputElement>("#instant-interact");
  const simulateBtn = root.querySelector<HTMLButtonElement>("#simulate-death");
  const npcCard = root.querySelector<HTMLElement>("#npc-card");
  const npcName = root.querySelector<HTMLElement>("#npc-name");
  const npcRole = root.querySelector<HTMLElement>("#npc-role");
  const npcSummary = root.querySelector<HTMLElement>("#npc-summary");
  const npcActions = root.querySelector<HTMLElement>("#npc-actions");
  const npcContract = root.querySelector<HTMLElement>("#npc-contract");
  const reclaimPanel = root.querySelector<HTMLElement>("#reclaim-panel");
  const reclaimReadout = root.querySelector<HTMLElement>("#reclaim-readout");
  const reclaimBtn = root.querySelector<HTMLButtonElement>("#reclaim-gravestone");
  const statusEl = root.querySelector<HTMLElement>("#drawer-status");

  if (
    !capacityReadout ||
    !tabRow ||
    !inventoryList ||
    !stashList ||
    !depositAllBtn ||
    !gearToggles ||
    !gearReadout ||
    !equipBoard ||
    !stashPanel ||
    !gearPanel ||
    !contractsPanel ||
    !controlsPanel ||
    !contractSummaryEl ||
    !assignBtn ||
    !skipBtn ||
    !blockBtn ||
    !instant ||
    !simulateBtn ||
    !npcCard ||
    !npcName ||
    !npcRole ||
    !npcSummary ||
    !npcActions ||
    !npcContract ||
    !reclaimPanel ||
    !reclaimReadout ||
    !reclaimBtn ||
    !statusEl
  ) {
    throw new Error("Drawer markup failed to mount");
  }

  const capacityEl = capacityReadout;
  const tabsEl = tabRow;
  const inventoryEl = inventoryList;
  const stashEl = stashList;
  const depositAllButton = depositAllBtn;
  const gearTogglesEl = gearToggles;
  const gearReadoutEl = gearReadout;
  const equipBoardEl = equipBoard;
  const stashPanelEl = stashPanel;
  const gearPanelEl = gearPanel;
  const contractsPanelEl = contractsPanel;
  const controlsPanelEl = controlsPanel;
  const contractSummaryNode = contractSummaryEl;
  const instantInput = instant;
  const simulateButton = simulateBtn;
  const npcCardEl = npcCard;
  const npcNameEl = npcName;
  const npcRoleEl = npcRole;
  const npcSummaryEl = npcSummary;
  const npcActionsEl = npcActions;
  const npcContractEl = npcContract;
  const reclaimPanelEl = reclaimPanel;
  const reclaimReadoutEl = reclaimReadout;
  const reclaimButton = reclaimBtn;
  const statusNode = statusEl;

  function currentCapacity(): number {
    refreshOwned(state);
    return computeInventoryCapacity(
      state.equipment,
      state.catalog,
      state.ownedItemIds,
    );
  }

  function setStatus(message: string): void {
    state.status = message;
    statusNode.textContent = message;
  }

  function applyEquipment(next: EquipmentMap): void {
    state.equipment = next;
    refreshOwned(state);
    onChange();
  }

  function openDockTab(tab: DockTabId | null): void {
    state.activeDockTab = tab;
    state.drawerOpen = tab !== null || state.npc !== null;
    if (tab !== null) {
      state.npc = null;
    }
    render();
    onChange();
  }

  function renderTabs(): void {
    tabsEl.innerHTML = "";
    for (const tab of DRAWER_TABS) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = tab.label;
      button.className = tab.id === state.activeDrawerTab ? "active" : "";
      button.addEventListener("click", () => {
        state.activeDrawerTab = tab.id;
        render();
      });
      tabsEl.append(button);
    }
  }

  function renderInventory(): void {
    inventoryEl.innerHTML = "";
    if (state.inventory.stacks.length === 0) {
      const empty = document.createElement("li");
      empty.textContent = "Inventory is empty.";
      inventoryEl.append(empty);
      return;
    }
    for (const stack of state.inventory.stacks) {
      const item = document.createElement("li");
      item.innerHTML = `<span>${itemName(stack.itemId)} ×${stack.quantity}</span>`;
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = "Deposit";
      button.addEventListener("click", () => {
        const result = depositItem(
          state.inventory,
          state.stash,
          state.catalog,
          stack.itemId,
          stack.quantity,
        );
        setStatus(
          result.ok
            ? `Deposited ${itemName(stack.itemId)}.`
            : `Could not deposit ${itemName(stack.itemId)} (${result.reason}).`,
        );
        onChange();
      });
      item.append(button);
      inventoryEl.append(item);
    }
  }

  function renderStash(): void {
    stashEl.innerHTML = "";
    const tab = DRAWER_TABS.find((entry) => entry.id === state.activeDrawerTab);
    const stacks = (tab?.stashTabs ?? []).flatMap((stashTab) =>
      state.stash.tabs[stashTab].map((stack) => ({ ...stack, stashTab })),
    );
    if (stacks.length === 0) {
      const empty = document.createElement("li");
      empty.textContent = "This stash tab is empty.";
      stashEl.append(empty);
      return;
    }
    for (const stack of stacks) {
      const item = document.createElement("li");
      item.innerHTML = `<span>${itemName(stack.itemId)} ×${stack.quantity}</span>`;
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = "Withdraw";
      button.addEventListener("click", () => {
        const result = withdrawItem(
          state.stash,
          state.inventory,
          state.catalog,
          stack.stashTab,
          stack.itemId,
          stack.quantity,
          currentCapacity(),
        );
        setStatus(
          result.ok
            ? `Withdrew ${itemName(stack.itemId)}.`
            : `Could not withdraw ${itemName(stack.itemId)} (${result.reason}).`,
        );
        onChange();
      });
      item.append(button);
      stashEl.append(item);
    }
  }

  function addToggle(
    label: string,
    checked: boolean,
    onToggle: (next: boolean) => void,
  ): void {
    const wrap = document.createElement("label");
    const input = document.createElement("input");
    input.type = "checkbox";
    input.checked = checked;
    input.addEventListener("change", () => onToggle(input.checked));
    wrap.append(input, document.createTextNode(label));
    gearTogglesEl.append(wrap);
  }

  function renderEquipBoard(): void {
    const main = state.equipment.MAIN_HAND
      ? state.catalog[state.equipment.MAIN_HAND]
      : undefined;
    const twoHandLock = Boolean(main?.twoHanded);
    equipBoardEl.innerHTML = "";
    for (const slot of EQUIP_SLOTS) {
      const cell = document.createElement("div");
      cell.className = "equip-slot";
      const itemId = state.equipment[slot];
      const locked = slot === "OFF_HAND" && twoHandLock;
      if (locked) {
        cell.classList.add("locked");
      }
      const backNote =
        slot === "BACK"
          ? state.equipment.BACK === "BACK_QUIVER"
            ? "XOR pack"
            : state.equipment.BACK === "BACK_PACK_10"
              ? "XOR quiver"
              : "quiver/pack"
          : slot === "HEAD" && state.equipment.HEAD
            ? "mask"
            : slot === "NECK" && state.equipment.NECK
              ? "filter"
              : slot === "BELT" && state.beltOwned && state.equipment.BELT === "belt_pack"
                ? "owned+equipped"
                : "";
      cell.innerHTML = `
        <strong>${slot}${locked ? " LOCK" : ""}</strong>
        <span>${itemId ? itemName(itemId) : "empty"}</span>
        ${backNote ? `<span class="item-meta">${backNote}</span>` : ""}
      `;
      equipBoardEl.append(cell);
    }
  }

  function renderGear(): void {
    renderEquipBoard();
    gearTogglesEl.innerHTML = "";

    addToggle("Equip Hunting Bow (2H)", state.equipment.MAIN_HAND === "hunting_bow", (on) => {
      if (on) {
        if (state.equipment.OFF_HAND !== "scrap_knife") {
          const knife = equipItem(
            state.equipment,
            state.catalog.scrap_knife!,
            state.catalog,
            "OFF_HAND",
          );
          if (knife.ok) {
            state.equipment = knife.equipment;
          }
        }
        const result = equipItem(
          state.equipment,
          state.catalog.hunting_bow!,
          state.catalog,
        );
        applyEquipment(result.equipment);
        setStatus(
          result.ok
            ? "Hunting Bow equipped; OFF_HAND cleared."
            : result.reason ?? "Could not equip bow.",
        );
      } else {
        applyEquipment(unequipSlot(state.equipment, "MAIN_HAND").equipment);
        setStatus("Unequipped main hand.");
      }
    });

    addToggle(
      "Equip Makeshift Crossbow (2H)",
      state.equipment.MAIN_HAND === "makeshift_crossbow",
      (on) => {
        if (on) {
          const result = equipItem(
            state.equipment,
            state.catalog.makeshift_crossbow!,
            state.catalog,
          );
          applyEquipment(result.equipment);
          setStatus(
            result.ok
              ? "Makeshift Crossbow equipped; OFF_HAND cleared."
              : result.reason ?? "Could not equip crossbow.",
          );
        } else {
          applyEquipment(unequipSlot(state.equipment, "MAIN_HAND").equipment);
          setStatus("Unequipped main hand.");
        }
      },
    );

    addToggle("Equip Wooden Javelin", state.equipment.MAIN_HAND === "wooden_javelin", (on) => {
      if (on) {
        const result = equipItem(
          state.equipment,
          state.catalog.wooden_javelin!,
          state.catalog,
        );
        applyEquipment(result.equipment);
        setStatus(result.ok ? "Wooden Javelin equipped." : result.reason ?? "Could not equip javelin.");
      } else {
        applyEquipment(unequipSlot(state.equipment, "MAIN_HAND").equipment);
        setStatus("Unequipped main hand.");
      }
    });

    addToggle("Equip Scrap Spike", state.equipment.MAIN_HAND === "scrap_spike", (on) => {
      if (on) {
        const result = equipItem(
          state.equipment,
          state.catalog.scrap_spike!,
          state.catalog,
        );
        applyEquipment(result.equipment);
        setStatus(result.ok ? "Scrap Spike equipped." : result.reason ?? "Could not equip spike.");
      } else {
        applyEquipment(unequipSlot(state.equipment, "MAIN_HAND").equipment);
        setStatus("Unequipped main hand.");
      }
    });

    addToggle("Try OFF_HAND Scrap Knife", state.equipment.OFF_HAND === "scrap_knife", (on) => {
      if (!on) {
        applyEquipment(unequipSlot(state.equipment, "OFF_HAND").equipment);
        setStatus("Cleared OFF_HAND.");
        return;
      }
      const result = equipItem(
        state.equipment,
        state.catalog.scrap_knife!,
        state.catalog,
        "OFF_HAND",
      );
      if (result.ok) {
        applyEquipment(result.equipment);
        setStatus("Scrap Knife equipped in OFF_HAND.");
      } else {
        setStatus(result.reason ?? "OFF_HAND blocked.");
        render();
      }
    });

    addToggle("Equip BACK_QUIVER", state.equipment.BACK === "BACK_QUIVER", (on) => {
      if (!on) {
        applyEquipment(unequipSlot(state.equipment, "BACK").equipment);
        setStatus("Unequipped BACK_QUIVER.");
        return;
      }
      const result = equipItem(
        state.equipment,
        state.catalog.BACK_QUIVER!,
        state.catalog,
      );
      applyEquipment(result.equipment);
      setStatus("BACK_QUIVER equipped; BACK_PACK_10 cleared if it was worn.");
    });

    addToggle("Equip BACK_PACK_10", state.equipment.BACK === "BACK_PACK_10", (on) => {
      if (!on) {
        applyEquipment(unequipSlot(state.equipment, "BACK").equipment);
        setStatus("Unequipped BACK_PACK_10.");
        return;
      }
      const result = equipItem(
        state.equipment,
        state.catalog.BACK_PACK_10!,
        state.catalog,
      );
      applyEquipment(result.equipment);
      setStatus("BACK_PACK_10 equipped; BACK_QUIVER cleared if it was worn.");
    });

    addToggle("Own Belt Pack", state.beltOwned, (on) => {
      state.beltOwned = on;
      if (!on && state.equipment.BELT === "belt_pack") {
        state.equipment = unequipSlot(state.equipment, "BELT").equipment;
      }
      refreshOwned(state);
      setStatus(on ? "Belt Pack marked owned." : "Belt Pack marked unowned.");
      onChange();
    });

    addToggle("Equip Belt Pack", state.equipment.BELT === "belt_pack", (on) => {
      if (!on) {
        applyEquipment(unequipSlot(state.equipment, "BELT").equipment);
        setStatus("Unequipped Belt Pack.");
        return;
      }
      const result = equipItem(
        state.equipment,
        state.catalog.belt_pack!,
        state.catalog,
      );
      applyEquipment(result.equipment);
      setStatus(
        state.beltOwned
          ? "Belt Pack equipped."
          : "Belt Pack equipped, but it is not owned so capacity stays unchanged.",
      );
    });

    addToggle("HEAD mask", state.equipment.HEAD === "patched_gas_mask", (on) => {
      applyEquipment(
        on
          ? equipItem(state.equipment, state.catalog.patched_gas_mask!, state.catalog)
              .equipment
          : unequipSlot(state.equipment, "HEAD").equipment,
      );
      setStatus(on ? "Gas mask equipped." : "Gas mask removed.");
    });

    addToggle("NECK filter", state.equipment.NECK === "scrap_filter", (on) => {
      applyEquipment(
        on
          ? equipItem(state.equipment, state.catalog.scrap_filter!, state.catalog)
              .equipment
          : unequipSlot(state.equipment, "NECK").equipment,
      );
      if (on && state.filterCharges <= 0) {
        state.filterCharges = FILTER_CHARGE_MAX;
      }
      setStatus(on ? "Filter equipped." : "Filter removed.");
    });

    addToggle("Zone radiation > 0", state.zoneRadiation > 0, (on) => {
      state.zoneRadiation = on ? 4 : 0;
      setStatus(on ? "Zone radiation set to 4." : "Zone radiation set to 0.");
      onChange();
    });

    const firearmBtn = document.createElement("button");
    firearmBtn.type = "button";
    firearmBtn.textContent = "Try equip Rusted Pistol";
    firearmBtn.addEventListener("click", () => {
      const result = equipItem(
        state.equipment,
        state.catalog.rusted_pistol!,
        state.catalog,
      );
      setStatus(result.reason ?? "Firearm equip should have been rejected.");
      render();
    });
    gearTogglesEl.append(firearmBtn);

    const capacity = currentCapacity();
    const filterUse = shouldConsumeNeckFilter({
      equipment: state.equipment,
      catalog: state.catalog,
      zoneRadiation: state.zoneRadiation,
    });
    const errors = validateEquipment(state.equipment, state.catalog);
    gearReadoutEl.textContent = [
      `MAIN ${state.equipment.MAIN_HAND ?? "empty"} · OFF ${state.equipment.OFF_HAND ?? "empty"}`,
      `BACK ${state.equipment.BACK ?? "empty"} · BELT ${state.equipment.BELT ?? "empty"}`,
      `Capacity ${usedInventorySlots(state.inventory)} / ${capacity}`,
      `Belt bonus: ${state.beltOwned && state.equipment.BELT === "belt_pack" ? "+4" : "none"}`,
      `Filter consumption: ${filterUse ? "yes" : "no"}`,
      errors.length > 0 ? `Validator: ${errors.join("; ")}` : "Validator: loadout OK",
    ].join(" · ");
  }

  function npcButtons(
    npc: NpcDefinition,
  ): Array<{ label: string; run: () => string }> {
    switch (npc.role) {
      case "general_trader":
        return [
          {
            label: "Buy",
            run: () => `${npc.name}: Buy stock is a placeholder in this slice.`,
          },
          {
            label: "Sell",
            run: () => `${npc.name}: Sell offers are a placeholder in this slice.`,
          },
          { label: "Reclaim Gravestone", run: () => actions.reclaimGravestone() },
        ];
      case "weaponsmith_repair":
        return [
          {
            label: "Repair",
            run: () => `${npc.name}: Repair bench is a placeholder in this slice.`,
          },
          {
            label: "Buy",
            run: () => `${npc.name}: Silent weapon stock is a placeholder in this slice.`,
          },
        ];
      case "chem_filters":
        return [
          {
            label: "Buy Filters",
            run: () => `${npc.name}: Filter restock is a placeholder in this slice.`,
          },
          {
            label: "Sell Chems",
            run: () => `${npc.name}: Chem trade is a placeholder in this slice.`,
          },
        ];
      case "contract_broker":
        return [
          { label: "Assign Contract", run: () => actions.assignContract() },
          { label: "Skip", run: () => actions.skipContract() },
          { label: "Block", run: () => actions.blockContract() },
        ];
    }
  }

  function renderNpc(): void {
    if (!state.npc) {
      npcCardEl.hidden = true;
      return;
    }
    npcCardEl.hidden = false;
    npcNameEl.textContent = state.npc.name;
    npcRoleEl.textContent = state.npc.role.replaceAll("_", " ");
    npcSummaryEl.textContent = state.npc.summary;
    npcActionsEl.innerHTML = "";
    for (const action of npcButtons(state.npc)) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = action.label;
      button.addEventListener("click", () => {
        setStatus(action.run());
        onChange();
      });
      npcActionsEl.append(button);
    }
    npcContractEl.textContent =
      state.npc.role === "contract_broker" ? actions.contractSummary() : "";
  }

  function renderReclaim(): void {
    const summary = actions.gravestoneSummary();
    const show =
      Boolean(summary) &&
      state.drawerOpen &&
      (state.npc === null || state.npc.role === "general_trader");
    reclaimPanelEl.hidden = !show;
    reclaimReadoutEl.textContent = summary ?? "";
  }

  function render(): void {
    refreshOwned(state);
    const npcOpen = state.npc !== null;
    stashPanelEl.hidden = npcOpen || state.activeDockTab !== "stash";
    gearPanelEl.hidden = npcOpen || state.activeDockTab !== "gear";
    contractsPanelEl.hidden = npcOpen || state.activeDockTab !== "contracts";
    controlsPanelEl.hidden = npcOpen || state.activeDockTab !== "controls";
    const drawerTabs = new Set(["stash", "gear", "contracts", "controls"]);
    root.hidden =
      !state.drawerOpen ||
      (!npcOpen && !drawerTabs.has(state.activeDockTab ?? ""));
    instantInput.checked = state.instantInteract;
    const capacity = currentCapacity();
    capacityEl.textContent = `Inventory ${usedInventorySlots(state.inventory)} / ${capacity}`;
    contractSummaryNode.textContent = actions.contractSummary();
    renderTabs();
    renderInventory();
    renderStash();
    renderGear();
    renderNpc();
    renderReclaim();
    statusNode.textContent = state.status;
  }

  simulateButton.addEventListener("click", () => {
    setStatus(actions.simulateDeath());
    onChange();
  });

  reclaimButton.addEventListener("click", () => {
    setStatus(actions.reclaimGravestone());
    onChange();
  });

  assignBtn.addEventListener("click", () => {
    setStatus(actions.assignContract());
    onChange();
  });
  skipBtn.addEventListener("click", () => {
    setStatus(actions.skipContract());
    onChange();
  });
  blockBtn.addEventListener("click", () => {
    setStatus(actions.blockContract());
    onChange();
  });

  instantInput.addEventListener("change", () => {
    state.instantInteract = instantInput.checked;
    setStatus(
      instantInput.checked
        ? "Instant interact enabled for quick testing."
        : "Instant interact disabled; walk into range to open panels.",
    );
  });

  depositAllButton.addEventListener("click", () => {
    const result = depositAllExceptEquipped(
      state.inventory,
      state.stash,
      state.catalog,
      state.equipment,
    );
    setStatus(
      `Deposited ${result.deposited.length} stack(s). Equipped gear stayed on the player.`,
    );
    onChange();
  });

  render();

  return {
    render,
    setStatus,
    openDockTab,
    openNpc: (npc) => {
      state.npc = npc;
      state.activeDockTab = null;
      state.drawerOpen = true;
      setStatus(`${npc.name} is ready to talk.`);
      render();
    },
    openStash: () => {
      state.npc = null;
      state.activeDockTab = "stash";
      state.drawerOpen = true;
      setStatus("Global Stash opened.");
      render();
    },
    closeNpc: () => {
      state.npc = null;
      state.drawerOpen = state.activeDockTab !== null;
      render();
    },
  };
}
