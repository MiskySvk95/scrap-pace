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

export function nearestTileInWeaponRange(
  from: TileCoord,
  target: TileCoord,
  range: number,
  bounds: GridBounds,
): TileCoord | null {
  const clampedRange = Math.max(1, range);
  if (
    chebyshevDistance(from, target) <= clampedRange &&
    !tilesEqual(from, target)
  ) {
    return cloneTile(from);
  }

  let best: TileCoord | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (let z = 0; z < bounds.height; z += 1) {
    for (let x = 0; x < bounds.width; x += 1) {
      const tile = { x, z };
      if (tilesEqual(tile, target)) {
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
): TileCoord | null {
  if (isInInteractRange(from, target) && !tilesEqual(from, target)) {
    return cloneTile(from);
  }

  const candidates = adjacentTiles(target, bounds);
  if (candidates.length === 0) {
    return isTileInBounds(target, bounds) ? cloneTile(target) : null;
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
