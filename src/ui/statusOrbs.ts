import {
  SPECIAL_BAR_MAX,
  focusLabel,
  type CombatState,
} from "../core/combat.ts";
import { FILTER_CHARGE_MAX } from "../core/slots.ts";

export interface StatusOrbsHandle {
  render: () => void;
}

function setOrb(
  fill: HTMLElement,
  value: HTMLElement,
  ratio: number,
  text: string,
): void {
  fill.style.height = `${Math.max(0, Math.min(1, ratio)) * 100}%`;
  value.textContent = text;
}

export function createStatusOrbs(
  root: HTMLElement,
  getState: () => {
    combat: CombatState;
    zoneRadiation: number;
    filterCharges: number;
    filterEquipped: boolean;
    maskEquipped: boolean;
  },
): StatusOrbsHandle {
  const hpFill = root.querySelector<HTMLElement>("#orb-hp-fill");
  const hpValue = root.querySelector<HTMLElement>("#orb-hp-value");
  const radFill = root.querySelector<HTMLElement>("#orb-rad-fill");
  const radValue = root.querySelector<HTMLElement>("#orb-rad-value");
  const specFill = root.querySelector<HTMLElement>("#orb-spec-fill");
  const specValue = root.querySelector<HTMLElement>("#orb-spec-value");
  const focusFill = root.querySelector<HTMLElement>("#orb-focus-fill");
  const focusValue = root.querySelector<HTMLElement>("#orb-focus-value");
  const radOrb = root.querySelector<HTMLElement>("#orb-rad");

  if (
    !hpFill ||
    !hpValue ||
    !radFill ||
    !radValue ||
    !specFill ||
    !specValue ||
    !focusFill ||
    !focusValue ||
    !radOrb
  ) {
    throw new Error("Status orb markup is missing");
  }

  const hpFillNode = hpFill;
  const hpValueNode = hpValue;
  const radFillNode = radFill;
  const radValueNode = radValue;
  const specFillNode = specFill;
  const specValueNode = specValue;
  const focusFillNode = focusFill;
  const focusValueNode = focusValue;
  const radOrbNode = radOrb;

  function render(): void {
    const {
      combat,
      zoneRadiation,
      filterCharges,
      filterEquipped,
      maskEquipped,
    } = getState();
    setOrb(
      hpFillNode,
      hpValueNode,
      combat.playerHp / Math.max(combat.playerMaxHp, 1),
      `${combat.playerHp}/${combat.playerMaxHp}`,
    );
    const unprotected =
      zoneRadiation > 0 && (!maskEquipped || !filterEquipped || filterCharges <= 0);
    const radRatio = filterEquipped
      ? filterCharges / FILTER_CHARGE_MAX
      : zoneRadiation > 0
        ? 1
        : 0;
    setOrb(
      radFillNode,
      radValueNode,
      radRatio,
      unprotected
        ? "!"
        : filterEquipped
          ? String(filterCharges)
          : String(zoneRadiation),
    );
    radOrbNode.classList.toggle("warn", unprotected);
    radOrbNode.title = unprotected
      ? "Radiation warning: mask or filter missing/empty"
      : "Radiation / Filter";
    setOrb(
      specFillNode,
      specValueNode,
      combat.specialBar / SPECIAL_BAR_MAX,
      String(Math.round((combat.specialBar / SPECIAL_BAR_MAX) * 100)),
    );
    const focus = combat.pendingFocus ?? combat.focus;
    const focusShort =
      focus === "off"
        ? "OFF"
        : focus === "projectile_guard"
          ? "GRD"
          : focus === "impact_brace"
            ? "BRC"
            : "BRT";
    setOrb(focusFillNode, focusValueNode, focus === "off" ? 0.18 : 1, focusShort);
    const focusOrb = root.querySelector<HTMLElement>("#orb-focus");
    if (focusOrb) {
      focusOrb.title = `Tactical Focus: ${focusLabel(focus)}`;
    }
  }

  render();
  return { render };
}
