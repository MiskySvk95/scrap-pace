export const MIN_LEVEL = 1;
export const MAX_LEVEL = 90;
export const XP_DOUBLE_EVERY = 6;
export const XP_GROWTH = 2 ** (1 / XP_DOUBLE_EVERY);
export const BASE_XP_TO_ADVANCE = 100;

/**
 * XP required to advance from `level` to `level + 1`.
 * Doubles every 6 levels via 2^(1/6) growth.
 */
export function xpToAdvance(level: number): number {
  if (!Number.isInteger(level) || level < MIN_LEVEL) {
    throw new Error(`level must be an integer >= ${MIN_LEVEL}`);
  }
  if (level >= MAX_LEVEL) {
    return 0;
  }
  return Math.floor(BASE_XP_TO_ADVANCE * XP_GROWTH ** (level - 1));
}

function buildXpTable(): readonly number[] {
  const table = new Array<number>(MAX_LEVEL + 1).fill(0);
  table[MIN_LEVEL] = 0;
  for (let level = MIN_LEVEL; level < MAX_LEVEL; level += 1) {
    table[level + 1] = table[level] + xpToAdvance(level);
  }
  return table;
}

/** Cumulative XP required to *be* each level. Index equals level; level 1 is 0. */
export const XP_TABLE: readonly number[] = buildXpTable();

export function xpForLevel(level: number): number {
  if (!Number.isInteger(level) || level < MIN_LEVEL || level > MAX_LEVEL) {
    throw new Error(`level must be an integer from ${MIN_LEVEL} to ${MAX_LEVEL}`);
  }
  return XP_TABLE[level] ?? 0;
}

export function levelForXp(xp: number): number {
  if (!Number.isFinite(xp) || xp < 0) {
    throw new Error("xp must be a non-negative finite number");
  }

  let level = MIN_LEVEL;
  for (let candidate = MIN_LEVEL + 1; candidate <= MAX_LEVEL; candidate += 1) {
    if (xp >= (XP_TABLE[candidate] ?? Number.POSITIVE_INFINITY)) {
      level = candidate;
    } else {
      break;
    }
  }
  return level;
}

export function xpIntoLevel(xp: number): number {
  const level = levelForXp(xp);
  return xp - xpForLevel(level);
}

export function xpRemainingToNext(xp: number): number {
  const level = levelForXp(xp);
  if (level >= MAX_LEVEL) {
    return 0;
  }
  return xpForLevel(level + 1) - xp;
}

export function progressToNextLevel(xp: number): number {
  const level = levelForXp(xp);
  if (level >= MAX_LEVEL) {
    return 1;
  }
  const span = xpToAdvance(level);
  if (span <= 0) {
    return 1;
  }
  return xpIntoLevel(xp) / span;
}
