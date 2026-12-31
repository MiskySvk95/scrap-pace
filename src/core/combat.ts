import { consumeAttackAmmo, outOfAmmoMessage } from "./ammo.ts";
import { resolveCombatLoadout } from "./slots.ts";
import type { Inventory } from "./stash.ts";
import type {
  AttackStyle,
  EquipmentMap,
  ItemCatalog,
  SpecialAttackId,
  WeaponClass,
} from "./types.ts";
import { levelForXp } from "./xp.ts";

export const SPECIAL_BAR_MAX = 100;
export const SPECIAL_COST = 50;
export const SPECIAL_REGEN_PER_TICK = 2;
export const SPECIAL_REGEN_ON_HIT = 8;
export const RESPAWN_TICKS = 6;

export type TacticalFocus =
  | "off"
  | "projectile_guard"
  | "impact_brace"
  | "breath_stabilizer";

export type CombatRng = () => number;

export interface CombatTarget {
  id: string;
  name: string;
  hp: number;
  maxHp: number;
  attack: number;
  defence: number;
  xp: number;
  attackStyle: AttackStyle;
  attackSpeedTicks: number;
  cooldown: number;
  respawnIn: number;
}

export interface CombatState {
  playerHp: number;
  playerMaxHp: number;
  playerXp: number;
  specialBar: number;
  specialArmed: boolean;
  focus: TacticalFocus;
  pendingFocus: TacticalFocus | null;
  targetId: string | null;
  playerCooldown: number;
  bleedTicks: number;
  targets: Record<string, CombatTarget>;
  log: string[];
  recentKills: string[];
  recentFx: CombatFxEvent[];
  playerDown: boolean;
}

export interface CombatFxEvent {
  source: "player" | "enemy";
  targetId: string;
  weaponClass?: WeaponClass | "unarmed";
  attackStyle?: AttackStyle;
  hit: boolean;
  damage: number;
}

export interface CombatTickContext {
  equipment: EquipmentMap;
  catalog: ItemCatalog;
  zoneRadiation: number;
  inventory?: Inventory;
  inRange?: boolean;
  rng?: CombatRng;
}

const FOCUS_LABELS: Record<TacticalFocus, string> = {
  off: "Off",
  projectile_guard: "Projectile Guard",
  impact_brace: "Impact Brace",
  breath_stabilizer: "Breath Stabilizer",
};

export function focusLabel(focus: TacticalFocus): string {
  return FOCUS_LABELS[focus];
}

export function specialLabel(specialId: SpecialAttackId | null): string {
  switch (specialId) {
    case "precise_shot":
      return "Precise Shot";
    case "rapid_slash":
      return "Rapid Slash";
    case "shield_pierce":
      return "Shield Pierce";
    default:
      return "None";
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function pushLog(state: CombatState, message: string): void {
  state.log = [...state.log.slice(-7), message];
}

function roll(rng: CombatRng): number {
  return rng();
}

export function createCombatTarget(
  partial: Omit<CombatTarget, "cooldown" | "maxHp" | "respawnIn"> & {
    maxHp?: number;
  },
): CombatTarget {
  return {
    ...partial,
    maxHp: partial.maxHp ?? partial.hp,
    cooldown: 0,
    respawnIn: 0,
  };
}

export function createCombatState(
  targets: readonly CombatTarget[],
  playerXp = 0,
): CombatState {
  return {
    playerHp: 20,
    playerMaxHp: 20,
    playerXp,
    specialBar: 0,
    specialArmed: false,
    focus: "off",
    pendingFocus: null,
    targetId: null,
    playerCooldown: 0,
    bleedTicks: 0,
    targets: Object.fromEntries(targets.map((target) => [target.id, { ...target }])),
    log: ["Combat ready."],
    recentKills: [],
    recentFx: [],
    playerDown: false,
  };
}

function pushFx(state: CombatState, event: CombatFxEvent): void {
  state.recentFx = [...state.recentFx, event];
}

export function engageTarget(state: CombatState, targetId: string): boolean {
  const target = state.targets[targetId];
  if (!target || target.hp <= 0) {
    pushLog(state, "No valid target.");
    return false;
  }
  state.targetId = targetId;
  state.playerCooldown = 0;
  pushLog(state, `Engaged ${target.name}.`);
  return true;
}

export function disengage(state: CombatState): void {
  state.targetId = null;
  pushLog(state, "Disengaged.");
}

export function requestTacticalFocus(
  state: CombatState,
  focus: TacticalFocus,
): void {
  state.pendingFocus = focus;
}

export function toggleSpecialAttack(
  state: CombatState,
  equipment: EquipmentMap,
  catalog: ItemCatalog,
): { ok: boolean; reason?: string } {
  const loadout = resolveCombatLoadout(equipment, catalog);
  if (!loadout.ok) {
    return { ok: false, reason: loadout.reason };
  }
  if (state.specialArmed) {
    state.specialArmed = false;
    pushLog(state, "Special attack cancelled.");
    return { ok: true };
  }
  if (state.specialBar < SPECIAL_COST) {
    return { ok: false, reason: `Need ${SPECIAL_COST} special energy.` };
  }
  state.specialArmed = true;
  pushLog(state, `${specialLabel(loadout.specialId)} armed.`);
  return { ok: true };
}

export function mitigateIncoming(
  amount: number,
  style: AttackStyle,
  focus: TacticalFocus,
): number {
  if (amount <= 0) {
    return 0;
  }
  if (style === "projectile" && focus === "projectile_guard") {
    return Math.max(0, Math.floor(amount * 0.4));
  }
  if (style === "impact" && focus === "impact_brace") {
    return Math.max(0, Math.floor(amount * 0.4));
  }
  if (style === "radiation" && focus === "breath_stabilizer") {
    return 0;
  }
  return amount;
}

function hitChance(accuracy: number, defence: number, bonus: number): number {
  return clamp(0.2 + (accuracy + bonus - defence) * 0.05, 0.15, 0.95);
}

function defeatTarget(state: CombatState, target: CombatTarget): void {
  target.hp = 0;
  target.respawnIn = RESPAWN_TICKS;
  state.playerXp += target.xp;
  if (state.targetId === target.id) {
    state.targetId = null;
  }
  state.specialArmed = false;
  state.bleedTicks = 0;
  state.recentKills = [...state.recentKills, target.id];
  pushLog(
    state,
    `${target.name} down. +${target.xp} XP (level ${levelForXp(state.playerXp)}).`,
  );
}

function markPlayerDown(state: CombatState): void {
  if (state.playerHp > 0 || state.playerDown) {
    return;
  }
  state.playerDown = true;
  state.targetId = null;
  state.specialArmed = false;
  pushLog(state, "You collapse.");
}

function applyPlayerHit(
  state: CombatState,
  target: CombatTarget,
  damage: number,
  label: string,
): void {
  target.hp = Math.max(0, target.hp - damage);
  state.specialBar = clamp(state.specialBar + SPECIAL_REGEN_ON_HIT, 0, SPECIAL_BAR_MAX);
  pushLog(state, `${label} hit ${target.name} for ${damage}.`);
  if (target.hp <= 0) {
    defeatTarget(state, target);
  }
}

function playerAttack(
  state: CombatState,
  target: CombatTarget,
  context: CombatTickContext,
  rng: CombatRng,
): void {
  const loadout = resolveCombatLoadout(context.equipment, context.catalog);
  if (!loadout.ok) {
    pushLog(state, loadout.reason ?? "Cannot attack with this loadout.");
    state.targetId = null;
    return;
  }

  let ammoRemaining: number | null = null;
  if (context.inventory) {
    const ammo = consumeAttackAmmo({
      equipment: context.equipment,
      catalog: context.catalog,
      inventory: context.inventory,
    });
    if (!ammo.ok) {
      pushLog(state, ammo.reason ?? "Out of ammo.");
      state.targetId = null;
      state.specialArmed = false;
      return;
    }
    if (ammo.consumed) {
      ammoRemaining = ammo.remaining;
    }
    if (ammo.warning) {
      pushLog(state, ammo.warning);
    }
  }

  const useSpecial = state.specialArmed && state.specialBar >= SPECIAL_COST;
  if (state.specialArmed && !useSpecial) {
    state.specialArmed = false;
    pushLog(state, "Special fizzled: not enough energy.");
  }

  let accuracyBonus = 0;
  let defence = target.defence;
  let crit = false;
  if (useSpecial && loadout.specialId === "precise_shot") {
    accuracyBonus += 8;
    crit = roll(rng) < 0.45;
  }
  if (useSpecial && loadout.specialId === "shield_pierce") {
    defence = Math.floor(defence * 0.35);
  }

  const hits = useSpecial && loadout.specialId === "rapid_slash" ? 2 : 1;
  for (let i = 0; i < hits; i += 1) {
    if (target.hp <= 0) {
      break;
    }
    if (roll(rng) > hitChance(loadout.accuracy, defence, accuracyBonus)) {
      pushLog(state, `Missed ${target.name}.`);
      pushFx(state, {
        source: "player",
        targetId: target.id,
        weaponClass: loadout.weaponClass,
        hit: false,
        damage: 0,
      });
      continue;
    }
    const base = 1 + Math.floor(roll(rng) * Math.max(1, loadout.damage));
    const damage = crit ? base * 2 : base;
    applyPlayerHit(
      state,
      target,
      damage,
      useSpecial ? specialLabel(loadout.specialId) : loadout.main?.name ?? "Unarmed",
    );
    pushFx(state, {
      source: "player",
      targetId: target.id,
      weaponClass: loadout.weaponClass,
      hit: true,
      damage,
    });
  }

  if (useSpecial) {
    state.specialBar = Math.max(0, state.specialBar - SPECIAL_COST);
    state.specialArmed = false;
    if (loadout.specialId === "rapid_slash") {
      state.bleedTicks = 3;
      pushLog(state, `${target.name} is bleeding.`);
    }
  }

  state.playerCooldown = loadout.attackSpeedTicks;

  if (ammoRemaining !== null && ammoRemaining <= 0) {
    const weapon = loadout.main;
    if (
      weapon &&
      (weapon.weaponClass === "javelin" || weapon.weaponClass === "thrown") &&
      context.equipment.MAIN_HAND === weapon.id
    ) {
      context.equipment.MAIN_HAND = null;
    }
    pushLog(state, outOfAmmoMessage(weapon));
    state.targetId = null;
    state.specialArmed = false;
  }
}

function tickRespawns(state: CombatState): void {
  for (const target of Object.values(state.targets)) {
    if (target.hp > 0 || target.respawnIn <= 0) {
      continue;
    }
    target.respawnIn -= 1;
    if (target.respawnIn === 0) {
      target.hp = target.maxHp;
      target.cooldown = 0;
      pushLog(state, `${target.name} respawned.`);
    }
  }
}

function targetAttack(
  state: CombatState,
  target: CombatTarget,
  rng: CombatRng,
): void {
  if (target.attack <= 0) {
    return;
  }
  if (roll(rng) > hitChance(target.attack + 6, 8, 0)) {
    pushLog(state, `${target.name} missed.`);
    pushFx(state, {
      source: "enemy",
      targetId: target.id,
      attackStyle: target.attackStyle,
      hit: false,
      damage: 0,
    });
    return;
  }
  const raw = 1 + Math.floor(roll(rng) * Math.max(1, target.attack));
  const damage = mitigateIncoming(raw, target.attackStyle, state.focus);
  state.playerHp = Math.max(0, state.playerHp - damage);
  pushLog(
    state,
    `${target.name} hit you for ${damage}${damage < raw ? " (guarded)" : ""}.`,
  );
  pushFx(state, {
    source: "enemy",
    targetId: target.id,
    attackStyle: target.attackStyle,
    hit: true,
    damage,
  });
}

export function tickCombat(
  state: CombatState,
  context: CombatTickContext,
): CombatState {
  const rng = context.rng ?? Math.random;
  state.recentFx = [];

  if (state.pendingFocus !== null) {
    state.focus = state.pendingFocus;
    state.pendingFocus = null;
    pushLog(state, `Tactical Focus: ${focusLabel(state.focus)}.`);
  }

  state.specialBar = clamp(
    state.specialBar + SPECIAL_REGEN_PER_TICK,
    0,
    SPECIAL_BAR_MAX,
  );

  if (state.playerCooldown > 0) {
    state.playerCooldown -= 1;
  }

  const target = state.targetId ? state.targets[state.targetId] : undefined;
  if (target && target.hp > 0 && state.bleedTicks > 0) {
    target.hp = Math.max(0, target.hp - 1);
    state.bleedTicks -= 1;
    pushLog(state, `${target.name} bleeds for 1.`);
    if (target.hp <= 0) {
      defeatTarget(state, target);
    }
  }

  tickRespawns(state);

  markPlayerDown(state);

  if (target && target.hp > 0 && state.playerHp > 0 && context.inRange !== false) {
    if (state.playerCooldown <= 0) {
      playerAttack(state, target, context, rng);
    }
    if (target.hp > 0) {
      if (target.cooldown > 0) {
        target.cooldown -= 1;
      } else {
        targetAttack(state, target, rng);
        target.cooldown = Math.max(0, target.attackSpeedTicks - 1);
      }
    }
  }

  markPlayerDown(state);
  return state;
}

export function consumeRecentKills(state: CombatState): string[] {
  const kills = [...state.recentKills];
  state.recentKills = [];
  return kills;
}

export function consumeRecentFx(state: CombatState): CombatFxEvent[] {
  const events = [...state.recentFx];
  state.recentFx = [];
  return events;
}

export function forcePlayerDown(state: CombatState): void {
  state.playerHp = 0;
  markPlayerDown(state);
}
