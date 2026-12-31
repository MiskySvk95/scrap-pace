import { levelForXp } from "./xp.ts";

export const CONTRACT_MIN_KILLS = 5;
export const CONTRACT_MAX_KILLS = 10;
export const CONTRACT_KILL_XP = 8;
export const CONTRACT_COMPLETE_XP_BASE = 40;
export const CONTRACT_COMPLETE_POINTS_BASE = 3;

export const CONTRACT_TARGETS = [
  "scav_hound",
  "stray_scavenger",
  "rust_stalker",
  "rivet_thrower",
] as const;
export type ContractTargetId = (typeof CONTRACT_TARGETS)[number];

export type ContractRng = () => number;

export interface ActiveContract {
  id: string;
  targetId: ContractTargetId;
  targetName: string;
  required: number;
  progress: number;
}

export interface ContractingState {
  xp: number;
  streak: number;
  points: number;
  active: ActiveContract | null;
  blocked: ContractTargetId[];
  nextSerial: number;
  log: string[];
}

export interface ContractKillResult {
  matched: boolean;
  completed: boolean;
  xpGained: number;
  pointsGained: number;
}

const TARGET_NAMES: Record<ContractTargetId, string> = {
  scav_hound: "Scav Hound",
  stray_scavenger: "Stray Scavenger",
  rust_stalker: "Rust Stalker",
  rivet_thrower: "Rivet Thrower",
};

function pushLog(state: ContractingState, message: string): void {
  state.log = [...state.log.slice(-7), message];
}

function isContractTarget(targetId: string): targetId is ContractTargetId {
  return (CONTRACT_TARGETS as readonly string[]).includes(targetId);
}

export function createContractingState(): ContractingState {
  return {
    xp: 0,
    streak: 0,
    points: 0,
    active: null,
    blocked: [],
    nextSerial: 1,
    log: ["No active contract."],
  };
}

export function contractTargetName(targetId: ContractTargetId): string {
  return TARGET_NAMES[targetId];
}

export function contractingLevel(state: ContractingState): number {
  return levelForXp(state.xp);
}

export function contractSummary(state: ContractingState): string {
  if (!state.active) {
    return `No contract · Streak ${state.streak} · ${state.points} pts · Lv ${contractingLevel(state)}`;
  }
  return `${state.active.targetName} ${state.active.progress}/${state.active.required} · Streak ${state.streak} · ${state.points} pts`;
}

function availableTargets(state: ContractingState): ContractTargetId[] {
  const open = CONTRACT_TARGETS.filter((target) => !state.blocked.includes(target));
  return open.length > 0 ? [...open] : [...CONTRACT_TARGETS];
}

function rollKillCount(rng: ContractRng): number {
  const span = CONTRACT_MAX_KILLS - CONTRACT_MIN_KILLS + 1;
  return CONTRACT_MIN_KILLS + Math.floor(rng() * span);
}

export function assignContract(
  state: ContractingState,
  rng: ContractRng = Math.random,
): { ok: boolean; reason?: string } {
  if (state.active) {
    return { ok: false, reason: "Finish, skip, or block the current contract first." };
  }

  const pool = availableTargets(state);
  const targetId = pool[Math.floor(rng() * pool.length)] ?? "scav_hound";
  const required = rollKillCount(rng);
  state.active = {
    id: `contract_${state.nextSerial}`,
    targetId,
    targetName: TARGET_NAMES[targetId],
    required,
    progress: 0,
  };
  state.nextSerial += 1;
  pushLog(
    state,
    `Assigned ${required}× ${TARGET_NAMES[targetId]}.`,
  );
  return { ok: true };
}

export function skipContract(state: ContractingState): { ok: boolean; reason?: string } {
  if (!state.active) {
    return { ok: false, reason: "No contract to skip." };
  }
  const name = state.active.targetName;
  state.active = null;
  state.streak = 0;
  pushLog(state, `Skipped ${name}. Streak reset.`);
  return { ok: true };
}

export function blockContract(state: ContractingState): { ok: boolean; reason?: string } {
  if (!state.active) {
    return { ok: false, reason: "No contract to block." };
  }
  const targetId = state.active.targetId;
  const name = state.active.targetName;
  if (!state.blocked.includes(targetId)) {
    state.blocked = [...state.blocked, targetId];
  }
  if (state.blocked.length >= CONTRACT_TARGETS.length) {
    state.blocked = [targetId];
  }
  state.active = null;
  state.streak = 0;
  pushLog(state, `Blocked ${name}. Streak reset.`);
  return { ok: true };
}

export function recordContractKill(
  state: ContractingState,
  targetId: string,
): ContractKillResult {
  const none: ContractKillResult = {
    matched: false,
    completed: false,
    xpGained: 0,
    pointsGained: 0,
  };
  if (!state.active || !isContractTarget(targetId) || state.active.targetId !== targetId) {
    return none;
  }

  state.active.progress += 1;
  let xpGained = CONTRACT_KILL_XP;
  let pointsGained = 0;
  let completed = false;
  state.xp += CONTRACT_KILL_XP;
  pushLog(
    state,
    `Contract: ${state.active.targetName} ${state.active.progress}/${state.active.required}.`,
  );

  if (state.active.progress >= state.active.required) {
    const bonusXp =
      CONTRACT_COMPLETE_XP_BASE + state.active.required * 4;
    pointsGained =
      CONTRACT_COMPLETE_POINTS_BASE + Math.floor(state.streak / 2);
    state.xp += bonusXp;
    state.points += pointsGained;
    state.streak += 1;
    xpGained += bonusXp;
    completed = true;
    pushLog(
      state,
      `Contract complete. +${bonusXp} Contracting XP, +${pointsGained} pts, streak ${state.streak}.`,
    );
    state.active = null;
  }

  return { matched: true, completed, xpGained, pointsGained };
}
