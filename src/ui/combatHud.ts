import {
  SPECIAL_BAR_MAX,
  focusLabel,
  requestTacticalFocus,
  specialLabel,
  toggleSpecialAttack,
  type CombatState,
  type TacticalFocus,
} from "../core/combat.ts";
import { resolveCombatLoadout } from "../core/slots.ts";
import type { EquipmentMap, ItemCatalog } from "../core/types.ts";
import { levelForXp } from "../core/xp.ts";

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
): CombatHudHandle {
  root.innerHTML = `
    <header>
      <h2>Combat</h2>
      <p id="combat-loadout"></p>
      <p id="combat-contract"></p>
    </header>
    <dl id="combat-stats"></dl>
    <div class="special-wrap">
      <div class="special-bar"><span id="special-fill"></span></div>
      <button type="button" id="special-toggle">Special</button>
    </div>
    <div class="focus-row" id="focus-row"></div>
    <ol id="combat-log"></ol>
  `;

  const loadoutEl = root.querySelector<HTMLElement>("#combat-loadout");
  const contractEl = root.querySelector<HTMLElement>("#combat-contract");
  const statsEl = root.querySelector<HTMLElement>("#combat-stats");
  const fillEl = root.querySelector<HTMLElement>("#special-fill");
  const specialBtn = root.querySelector<HTMLButtonElement>("#special-toggle");
  const focusRow = root.querySelector<HTMLElement>("#focus-row");
  const logEl = root.querySelector<HTMLOListElement>("#combat-log");

  if (!loadoutEl || !contractEl || !statsEl || !fillEl || !specialBtn || !focusRow || !logEl) {
    throw new Error("Combat HUD markup failed to mount");
  }

  const loadoutNode = loadoutEl;
  const contractNode = contractEl;
  const statsNode = statsEl;
  const fillNode = fillEl;
  const specialButton = specialBtn;
  const focusNode = focusRow;
  const logNode = logEl;

  function render(): void {
    const state = getState();
    const loadout = resolveCombatLoadout(getEquipment(), catalog);
    const target = state.targetId ? state.targets[state.targetId] : null;
    loadoutNode.textContent = loadout.ok
      ? `${loadout.main?.name ?? "Unarmed"} · ${loadout.attackSpeedTicks}t · ${specialLabel(loadout.specialId)}`
      : loadout.reason ?? "Invalid loadout";
    const meta = getMeta?.();
    contractNode.textContent = meta
      ? [meta.contract, meta.gravestone].filter(Boolean).join(" · ")
      : "";
    statsNode.innerHTML = `
      <dt>HP</dt><dd>${state.playerHp} / ${state.playerMaxHp}</dd>
      <dt>Level</dt><dd>${levelForXp(state.playerXp)}</dd>
      <dt>Target</dt><dd>${target ? `${target.name} ${target.hp}/${target.maxHp}` : "None"}</dd>
      <dt>Special</dt><dd>${state.specialBar} / ${SPECIAL_BAR_MAX}</dd>
      <dt>Focus</dt><dd>${focusLabel(state.pendingFocus ?? state.focus)}${state.pendingFocus ? " (next tick)" : ""}</dd>
    `;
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
      });
      focusNode.append(button);
    }

    logNode.innerHTML = "";
    for (const line of state.log) {
      const item = document.createElement("li");
      item.textContent = line;
      logNode.append(item);
    }
  }

  specialButton.addEventListener("click", () => {
    const result = toggleSpecialAttack(getState(), getEquipment(), catalog);
    if (!result.ok && result.reason) {
      getState().log = [...getState().log.slice(-7), result.reason];
    }
    render();
  });

  render();
  return { render };
}
