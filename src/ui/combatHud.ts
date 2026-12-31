import {
  SPECIAL_BAR_MAX,
  focusLabel,
  requestTacticalFocus,
  specialLabel,
  toggleSpecialAttack,
  type CombatState,
  type TacticalFocus,
} from "../core/combat.ts";
import { getAmmoStatus } from "../core/ammo.ts";
import { resolveCombatLoadout } from "../core/slots.ts";
import type { Inventory } from "../core/stash.ts";
import type { EquipmentMap, ItemCatalog } from "../core/types.ts";

const FOCUSES: TacticalFocus[] = [
  "off",
  "projectile_guard",
  "impact_brace",
  "breath_stabilizer",
];

export interface CombatHudHandle {
  render: () => void;
}

export function createCombatHud(
  root: HTMLElement,
  getState: () => CombatState,
  getEquipment: () => EquipmentMap,
  catalog: ItemCatalog,
  getMeta?: () => { contract: string; gravestone: string | null },
  getInventory?: () => Inventory,
  onChange?: () => void,
): CombatHudHandle {
  root.innerHTML = `
    <h2>Combat</h2>
    <p id="combat-loadout"></p>
    <p id="combat-target"></p>
    <p id="combat-contract"></p>
    <div class="special-wrap">
      <div class="special-bar"><span id="special-fill"></span></div>
      <button type="button" id="special-toggle">Special</button>
    </div>
    <div class="focus-row" id="focus-row"></div>
  `;

  const loadoutEl = root.querySelector<HTMLElement>("#combat-loadout");
  const targetEl = root.querySelector<HTMLElement>("#combat-target");
  const contractEl = root.querySelector<HTMLElement>("#combat-contract");
  const fillEl = root.querySelector<HTMLElement>("#special-fill");
  const specialBtn = root.querySelector<HTMLButtonElement>("#special-toggle");
  const focusRow = root.querySelector<HTMLElement>("#focus-row");

  if (!loadoutEl || !targetEl || !contractEl || !fillEl || !specialBtn || !focusRow) {
    throw new Error("Combat HUD markup failed to mount");
  }

  const loadoutNode = loadoutEl;
  const targetNode = targetEl;
  const contractNode = contractEl;
  const fillNode = fillEl;
  const specialButton = specialBtn;
  const focusNode = focusRow;

  function render(): void {
    const state = getState();
    const equipment = getEquipment();
    const loadout = resolveCombatLoadout(equipment, catalog);
    const target = state.targetId ? state.targets[state.targetId] : null;
    const ammo = getInventory
      ? getAmmoStatus({
          equipment,
          catalog,
          inventory: getInventory(),
        })
      : null;
    const ammoText = ammo?.needed ? ` · ${ammo.label} ${ammo.count}` : "";
    loadoutNode.textContent = loadout.ok
      ? `${loadout.main?.name ?? "Unarmed"} · ${loadout.attackSpeedTicks}t · ${specialLabel(loadout.specialId)}${ammoText}`
      : loadout.reason ?? "Invalid loadout";
    targetNode.textContent = target
      ? `${target.name} ${target.hp}/${target.maxHp}`
      : "No target";
    const meta = getMeta?.();
    contractNode.textContent = meta
      ? [meta.contract, meta.gravestone].filter(Boolean).join(" · ")
      : "";
    fillNode.style.width = `${(state.specialBar / SPECIAL_BAR_MAX) * 100}%`;
    specialButton.textContent = state.specialArmed
      ? `Cancel ${specialLabel(loadout.specialId)}`
      : `Arm ${specialLabel(loadout.specialId)}`;
    specialButton.classList.toggle("active", state.specialArmed);

    focusNode.innerHTML = "";
    for (const focus of FOCUSES) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = focusLabel(focus);
      button.className =
        (state.pendingFocus ?? state.focus) === focus ? "active" : "";
      button.addEventListener("click", () => {
        requestTacticalFocus(state, focus);
        render();
        onChange?.();
      });
      focusNode.append(button);
    }
  }

  specialButton.addEventListener("click", () => {
    const result = toggleSpecialAttack(getState(), getEquipment(), catalog);
    if (!result.ok && result.reason) {
      getState().log = [...getState().log.slice(-7), result.reason];
    }
    render();
    onChange?.();
  });

  render();
  return { render };
}
