export interface TileCoord {
  x: number;
  z: number;
}

export interface GridBounds {
  width: number;
  height: number;
}

export function tilesEqual(a: TileCoord, b: TileCoord): boolean {
  return a.x === b.x && a.z === b.z;
}

export function cloneTile(tile: TileCoord): TileCoord {
  return { x: tile.x, z: tile.z };
}

export function isTileInBounds(tile: TileCoord, bounds: GridBounds): boolean {
  return (
    Number.isInteger(tile.x) &&
    Number.isInteger(tile.z) &&
    tile.x >= 0 &&
    tile.z >= 0 &&
    tile.x < bounds.width &&
    tile.z < bounds.height
  );
}

export function chebyshevDistance(a: TileCoord, b: TileCoord): number {
  return Math.max(Math.abs(a.x - b.x), Math.abs(a.z - b.z));
}

export function isInInteractRange(player: TileCoord, target: TileCoord): boolean {
  return chebyshevDistance(player, target) <= 1;
}

export function adjacentTiles(tile: TileCoord, bounds: GridBounds): TileCoord[] {
  const tiles: TileCoord[] = [];
  for (let dz = -1; dz <= 1; dz += 1) {
    for (let dx = -1; dx <= 1; dx += 1) {
      if (dx === 0 && dz === 0) {
        continue;
      }
      const next = { x: tile.x + dx, z: tile.z + dz };
      if (isTileInBounds(next, bounds)) {
        tiles.push(next);
      }
    }
  }
  return tiles;
}

export function tileKey(tile: TileCoord): string {
  return `${tile.x},${tile.z}`;
}

export function isWalkableTile(
  tile: TileCoord,
  bounds: GridBounds,
  blocked?: ReadonlySet<string>,
): boolean {
  return isTileInBounds(tile, bounds) && !blocked?.has(tileKey(tile));
}

export function nearestTileInWeaponRange(
  from: TileCoord,
  target: TileCoord,
  range: number,
  bounds: GridBounds,
  blocked?: ReadonlySet<string>,
): TileCoord | null {
  const clampedRange = Math.max(1, range);
  if (
    chebyshevDistance(from, target) <= clampedRange &&
    !tilesEqual(from, target) &&
    isWalkableTile(from, bounds, blocked)
  ) {
    return cloneTile(from);
  }

  let best: TileCoord | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (let z = 0; z < bounds.height; z += 1) {
    for (let x = 0; x < bounds.width; x += 1) {
      const tile = { x, z };
      if (tilesEqual(tile, target) || !isWalkableTile(tile, bounds, blocked)) {
        continue;
      }
      const targetDistance = chebyshevDistance(tile, target);
      if (targetDistance < 1 || targetDistance > clampedRange) {
        continue;
      }
      const fromDistance = chebyshevDistance(from, tile);
      if (fromDistance < bestDistance) {
        best = tile;
        bestDistance = fromDistance;
      }
    }
  }
  return best;
}

export function nearestApproachTile(
  from: TileCoord,
  target: TileCoord,
  bounds: GridBounds,
  blocked?: ReadonlySet<string>,
): TileCoord | null {
  if (
    isInInteractRange(from, target) &&
    !tilesEqual(from, target) &&
    isWalkableTile(from, bounds, blocked)
  ) {
    return cloneTile(from);
  }

  const candidates = adjacentTiles(target, bounds).filter((tile) =>
    isWalkableTile(tile, bounds, blocked),
  );
  if (candidates.length === 0) {
    return isWalkableTile(target, bounds, blocked) ? cloneTile(target) : null;
  }

  return candidates.reduce((best, candidate) => {
    const bestDistance = chebyshevDistance(from, best);
    const candidateDistance = chebyshevDistance(from, candidate);
    if (candidateDistance < bestDistance) {
      return candidate;
    }
    if (candidateDistance > bestDistance) {
      return best;
    }
    const bestManhattan =
      Math.abs(from.x - best.x) + Math.abs(from.z - best.z);
    const candidateManhattan =
      Math.abs(from.x - candidate.x) + Math.abs(from.z - candidate.z);
    return candidateManhattan < bestManhattan ? candidate : best;
  });
}

/** Step one tile toward the destination, including diagonals. */
export function stepToward(from: TileCoord, to: TileCoord): TileCoord {
  if (tilesEqual(from, to)) {
    return cloneTile(from);
  }
  return {
    x: from.x + Math.sign(to.x - from.x),
    z: from.z + Math.sign(to.z - from.z),
  };
}

export function advanceTowardDestination(
  from: TileCoord,
  destination: TileCoord | null,
  bounds: GridBounds,
): { position: TileCoord; destination: TileCoord | null; moved: boolean } {
  if (!destination || !isTileInBounds(destination, bounds)) {
    return { position: cloneTile(from), destination: null, moved: false };
  }
  if (tilesEqual(from, destination)) {
    return { position: cloneTile(from), destination: null, moved: false };
  }

  const next = stepToward(from, destination);
  if (!isTileInBounds(next, bounds)) {
    return { position: cloneTile(from), destination: null, moved: false };
  }

  return {
    position: next,
    destination: tilesEqual(next, destination) ? null : cloneTile(destination),
    moved: true,
  };
}

const PATH_STEPS: ReadonlyArray<TileCoord> = [
  { x: 1, z: 0 },
  { x: -1, z: 0 },
  { x: 0, z: 1 },
  { x: 0, z: -1 },
  { x: 1, z: 1 },
  { x: 1, z: -1 },
  { x: -1, z: 1 },
  { x: -1, z: -1 },
];

export function nearestWalkableTile(
  from: TileCoord,
  target: TileCoord,
  bounds: GridBounds,
  blocked?: ReadonlySet<string>,
): TileCoord | null {
  if (isWalkableTile(target, bounds, blocked)) {
    return cloneTile(target);
  }

  let best: TileCoord | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (let z = 0; z < bounds.height; z += 1) {
    for (let x = 0; x < bounds.width; x += 1) {
      const tile = { x, z };
      if (!isWalkableTile(tile, bounds, blocked)) {
        continue;
      }
      const distance = chebyshevDistance(target, tile);
      if (distance < bestDistance) {
        best = tile;
        bestDistance = distance;
      } else if (
        distance === bestDistance &&
        best &&
        chebyshevDistance(from, tile) < chebyshevDistance(from, best)
      ) {
        best = tile;
      }
    }
  }
  return best;
}

export function findTilePath(
  from: TileCoord,
  to: TileCoord,
  bounds: GridBounds,
  blocked?: ReadonlySet<string>,
): TileCoord[] {
  if (!isWalkableTile(from, bounds, blocked) || !isWalkableTile(to, bounds, blocked)) {
    return [];
  }
  if (tilesEqual(from, to)) {
    return [cloneTile(from)];
  }

  const startKey = tileKey(from);
  const goalKey = tileKey(to);
  const cameFrom = new Map<string, string>();
  const queue: TileCoord[] = [cloneTile(from)];
  const seen = new Set<string>([startKey]);

  while (queue.length > 0) {
    const current = queue.shift();
    if (!current) {
      break;
    }
    for (const step of PATH_STEPS) {
      const next = { x: current.x + step.x, z: current.z + step.z };
      const key = tileKey(next);
      if (seen.has(key) || !isWalkableTile(next, bounds, blocked)) {
        continue;
      }
      seen.add(key);
      cameFrom.set(key, tileKey(current));
      if (key === goalKey) {
        const path: TileCoord[] = [cloneTile(next)];
        let cursor = key;
        while (cursor !== startKey) {
          const prev = cameFrom.get(cursor);
          if (!prev) {
            return [];
          }
          const [x, z] = prev.split(",").map(Number);
          path.push({ x, z });
          cursor = prev;
        }
        path.reverse();
        return path;
      }
      queue.push(next);
    }
  }
  return [];
}

export function nextPathStep(
  from: TileCoord,
  destination: TileCoord | null,
  bounds: GridBounds,
  blocked?: ReadonlySet<string>,
): { position: TileCoord; destination: TileCoord | null; moved: boolean } {
  if (!destination || !isTileInBounds(destination, bounds)) {
    return { position: cloneTile(from), destination: null, moved: false };
  }
  const goal =
    nearestWalkableTile(from, destination, bounds, blocked) ?? destination;
  if (tilesEqual(from, goal)) {
    return { position: cloneTile(from), destination: null, moved: false };
  }
  const path = findTilePath(from, goal, bounds, blocked);
  if (path.length < 2) {
    return { position: cloneTile(from), destination: null, moved: false };
  }
  const next = path[1];
  return {
    position: cloneTile(next),
    destination: tilesEqual(next, goal) ? null : cloneTile(goal),
    moved: true,
  };
}
