import {
  collectCarriedItems,
  itemUnitValue,
  selectKeptItems,
  stackValue,
  type CarriedItem,
} from "../core/death.ts";
import { computeInventoryCapacity } from "../core/slots.ts";
import { usedInventorySlots, type Inventory } from "../core/stash.ts";
import {
  EQUIP_SLOTS,
  type EquipmentMap,
  type ItemCatalog,
} from "../core/types.ts";

export interface InventoryPanelHandle {
  render: () => void;
}

function itemName(catalog: ItemCatalog, itemId: string): string {
  return catalog[itemId]?.name ?? itemId;
}

function keptKey(item: CarriedItem, inventoryIndex?: number): string {
  if (item.source === "equipment" && item.slot) {
    return `eq:${item.slot}:${item.itemId}`;
  }
  return `inv:${inventoryIndex ?? -1}:${item.itemId}:${item.quantity}`;
}

export function createInventoryPanel(
  root: HTMLElement,
  getEquipment: () => EquipmentMap,
  getInventory: () => Inventory,
  getOwned: () => ReadonlySet<string>,
  catalog: ItemCatalog,
): InventoryPanelHandle {
  root.innerHTML = `
    <div class="inventory-toggle-row">
      <button type="button" id="inventory-toggle">Inventory</button>
    </div>
    <section id="inventory-panel" hidden>
      <header>
        <h2>Inventory</h2>
        <p id="inventory-capacity"></p>
        <p id="inventory-kept-note">Top 3 highest-value carried stacks are kept on death.</p>
      </header>
      <h3>Equipped</h3>
      <ul id="inventory-equipped"></ul>
      <h3>Pack</h3>
      <ul id="inventory-pack"></ul>
    </section>
  `;

  const toggleBtn = root.querySelector<HTMLButtonElement>("#inventory-toggle");
  const panel = root.querySelector<HTMLElement>("#inventory-panel");
  const capacityEl = root.querySelector<HTMLElement>("#inventory-capacity");
  const equippedEl = root.querySelector<HTMLUListElement>("#inventory-equipped");
  const packEl = root.querySelector<HTMLUListElement>("#inventory-pack");

  if (!toggleBtn || !panel || !capacityEl || !equippedEl || !packEl) {
    throw new Error("Inventory panel markup failed to mount");
  }

  const toggleButton = toggleBtn;
  const panelEl = panel;
  const capacityNode = capacityEl;
  const equippedNode = equippedEl;
  const packNode = packEl;
  let open = true;

  function keptKeys(): Set<string> {
    const equipment = getEquipment();
    const inventory = getInventory();
    const carried = collectCarriedItems(equipment, inventory, catalog);
    const { kept } = selectKeptItems(carried);
    const keys = new Set<string>();
    const usedInventory = new Set<number>();

    for (const item of kept) {
      if (item.source === "equipment" && item.slot) {
        keys.add(keptKey(item));
        continue;
      }
      const index = inventory.stacks.findIndex(
        (stack, stackIndex) =>
          !usedInventory.has(stackIndex) &&
          stack.itemId === item.itemId &&
          stack.quantity === item.quantity,
      );
      if (index !== -1) {
        usedInventory.add(index);
        keys.add(keptKey(item, index));
      }
    }
    return keys;
  }

  function appendRow(
    list: HTMLUListElement,
    options: {
      name: string;
      quantity: number;
      unitValue: number;
      stackValue: number;
      slotType: string;
      kept: boolean;
    },
  ): void {
    const item = document.createElement("li");
    item.className = options.kept ? "kept-item" : "";
    item.innerHTML = `
      <div>
        <strong>${options.name}</strong>
        <span class="item-meta">${options.slotType} · ×${options.quantity} · ${options.unitValue} ea · ${options.stackValue} total</span>
      </div>
      ${options.kept ? `<span class="kept-badge">KEPT ON DEATH</span>` : ""}
    `;
    list.append(item);
  }

  function render(): void {
    panelEl.hidden = !open;
    toggleButton.classList.toggle("active", open);
    const equipment = getEquipment();
    const inventory = getInventory();
    const capacity = computeInventoryCapacity(equipment, catalog, getOwned());
    capacityNode.textContent = `Pack ${usedInventorySlots(inventory)} / ${capacity}`;
    const kept = keptKeys();

    equippedNode.innerHTML = "";
    let equippedCount = 0;
    for (const slot of EQUIP_SLOTS) {
      const itemId = equipment[slot];
      if (!itemId) {
        continue;
      }
      equippedCount += 1;
      appendRow(equippedNode, {
        name: itemName(catalog, itemId),
        quantity: 1,
        unitValue: itemUnitValue(catalog, itemId),
        stackValue: stackValue(catalog, itemId, 1),
        slotType: slot,
        kept: kept.has(`eq:${slot}:${itemId}`),
      });
    }
    if (equippedCount === 0) {
      const empty = document.createElement("li");
      empty.textContent = "Nothing equipped.";
      equippedNode.append(empty);
    }

    packNode.innerHTML = "";
    if (inventory.stacks.length === 0) {
      const empty = document.createElement("li");
      empty.textContent = "Pack is empty.";
      packNode.append(empty);
    } else {
      inventory.stacks.forEach((stack, index) => {
        const def = catalog[stack.itemId];
        appendRow(packNode, {
          name: itemName(catalog, stack.itemId),
          quantity: stack.quantity,
          unitValue: itemUnitValue(catalog, stack.itemId),
          stackValue: stackValue(catalog, stack.itemId, stack.quantity),
          slotType: def?.slot ?? def?.category ?? "item",
          kept: kept.has(`inv:${index}:${stack.itemId}:${stack.quantity}`),
        });
      });
    }
  }

  toggleButton.addEventListener("click", () => {
    open = !open;
    render();
  });

  render();
  return { render };
}
