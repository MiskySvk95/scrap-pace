import {
  collectCarriedItems,
  selectKeptItems,
  type CarriedItem,
} from "../core/death.ts";
import { computeInventoryCapacity } from "../core/slots.ts";
import { usedInventorySlots, type Inventory } from "../core/stash.ts";
import type { EquipmentMap, ItemCatalog } from "../core/types.ts";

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
    <section id="inventory-panel">
      <header>
        <h2>Inventory</h2>
        <p id="inventory-capacity"></p>
        <p id="inventory-kept-note">Top 3 highest-value carried stacks are kept on death.</p>
      </header>
      <div class="inv-grid" id="inventory-grid"></div>
    </section>
  `;

  const panel = root.querySelector<HTMLElement>("#inventory-panel");
  const capacityEl = root.querySelector<HTMLElement>("#inventory-capacity");
  const gridEl = root.querySelector<HTMLElement>("#inventory-grid");

  if (!panel || !capacityEl || !gridEl) {
    throw new Error("Inventory panel markup failed to mount");
  }

  const capacityNode = capacityEl;
  const gridNode = gridEl;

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

  function render(): void {
    const equipment = getEquipment();
    const inventory = getInventory();
    const capacity = computeInventoryCapacity(equipment, catalog, getOwned());
    capacityNode.textContent = `Pack ${usedInventorySlots(inventory)} / ${capacity}`;
    const kept = keptKeys();
    gridNode.innerHTML = "";

    for (let index = 0; index < capacity; index += 1) {
      const slot = document.createElement("div");
      slot.className = "inv-slot";
      const stack = inventory.stacks[index];
      if (!stack) {
        slot.innerHTML = `<strong>${index + 1}</strong>`;
        gridNode.append(slot);
        continue;
      }
      const isKept = kept.has(`inv:${index}:${stack.itemId}:${stack.quantity}`);
      slot.classList.add("filled");
      if (isKept) {
        slot.classList.add("kept");
      }
      slot.title = itemName(catalog, stack.itemId);
      slot.innerHTML = `
        <strong>${itemName(catalog, stack.itemId)}</strong>
        <span class="inv-qty">×${stack.quantity}</span>
        ${isKept ? `<span class="kept-mark">KEPT ON DEATH</span>` : ""}
      `;
      gridNode.append(slot);
    }
  }

  render();
  return { render };
}
