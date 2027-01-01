import { getTerrainSpec } from '@/data/terrains';
import { getUnitSpec } from '@/data/units';
import { getNeighbors, hexKey } from '@/engine/hex';
import type { GameState, HexCoord, HexTile, MoveType, TerrainType, UnitInstance, WeatherType } from '@/engine/types';
import { isUnitVisible } from '@/engine/visibility';

export interface ReachableNode {
  col: number;
  row: number;
  cost: number;
  path: HexCoord[];
}

export interface MovementResolution {
  destCol: number;
  destRow: number;
  fuelSpent: number;
  ambushed: boolean;
  ambushedBy: UnitInstance | null;
}

export function getMoveCost(
  terrain: TerrainType,
  moveType: MoveType,
  weather: WeatherType
): number {
  const base = getTerrainSpec(terrain).moveCost[moveType];
  if (!Number.isFinite(base)) {
    return Infinity;
  }
  if (weather === 'rain' && moveType === 'wheeled' && (terrain === 'plain' || terrain === 'forest')) {
    return base + 0.5;
  }
  return base;
}

export function getTileAt(state: GameState, col: number, row: number): HexTile | undefined {
  if (col < 0 || col >= state.width || row < 0 || row >= state.height) {
    return undefined;
  }
  return state.tiles[row * state.width + col];
}

export function getUnitAt(state: GameState, col: number, row: number): UnitInstance | undefined {
  return state.units.find((u) => u.col === col && u.row === row);
}

export function isInEnemyZoc(
  state: GameState,
  col: number,
  row: number,
  unit: UnitInstance,
  respectFog = false
): boolean {
  const spec = getUnitSpec(unit.specId);
  const neighbors = getNeighbors(col, row, state.width, state.height);
  for (const n of neighbors) {
    const other = getUnitAt(state, n.col, n.row);
    if (!other || other.faction === unit.faction) continue;
    if (respectFog && state.fogOfWar && !isUnitVisible(state, other, unit.faction)) {
      continue;
    }
    const otherSpec = getUnitSpec(other.specId);
    if (otherSpec.domain === spec.domain) {
      return true;
    }
  }
  return false;
}

export function computeReachableHexes(
  state: GameState,
  unit: UnitInstance
): Map<string, ReachableNode> {
  const spec = getUnitSpec(unit.specId);
  const maxMove = Math.min(unit.fuel, spec.movePoints);
  const results = new Map<string, ReachableNode>();
  if (unit.hasMoved || unit.hasActed || maxMove <= 0) {
    return results;
  }

  const startKey = hexKey(unit.col, unit.row);
  const bestCost = new Map<string, number>([[startKey, 0]]);
  const queue: ReachableNode[] = [
    { col: unit.col, row: unit.row, cost: 0, path: [{ col: unit.col, row: unit.row }] },
  ];

  const stoppedByZoc = new Set<string>();

  while (queue.length > 0) {
    queue.sort((a, b) => a.cost - b.cost);
    const current = queue.shift();
    if (!current) break;
    const currentKey = hexKey(current.col, current.row);

    const prevBest = bestCost.get(currentKey);
    if (prevBest !== undefined && current.cost > prevBest) {
      continue;
    }

    if (currentKey !== startKey && stoppedByZoc.has(currentKey)) {
      continue;
    }

    const neighbors = getNeighbors(current.col, current.row, state.width, state.height);
    for (const next of neighbors) {
      const tile = getTileAt(state, next.col, next.row);
      if (!tile) continue;

      const stepCost = getMoveCost(tile.terrain, spec.moveType, state.weather);
      if (!Number.isFinite(stepCost)) continue;

      const occupant = getUnitAt(state, next.col, next.row);
      const occupantVisibleEnemy = Boolean(
        occupant &&
          occupant.faction !== unit.faction &&
          (!state.fogOfWar || isUnitVisible(state, occupant, unit.faction))
      );
      if (occupantVisibleEnemy) continue;

      const newCost = current.cost + stepCost;
      if (newCost > maxMove + 1e-6) continue;

      const nextKey = hexKey(next.col, next.row);
      const known = bestCost.get(nextKey);
      if (known !== undefined && newCost >= known - 1e-6) continue;

      bestCost.set(nextKey, newCost);
      const nextPath = [...current.path, { col: next.col, row: next.row }];
      const node: ReachableNode = { col: next.col, row: next.row, cost: newCost, path: nextPath };

      if (isInEnemyZoc(state, next.col, next.row, unit, true)) {
        stoppedByZoc.add(nextKey);
      }

      const occupantIsHiddenEnemy = Boolean(occupant && occupant.faction !== unit.faction);
      if (!occupant || occupantIsHiddenEnemy) {
        results.set(nextKey, node);
      }
      queue.push(node);
    }
  }

  return results;
}

export function resolveMovementPath(
  state: GameState,
  unit: UnitInstance,
  toCol: number,
  toRow: number
): MovementResolution | null {
  const reachable = computeReachableHexes(state, unit);
  const node = reachable.get(hexKey(toCol, toRow));
  if (!node) return null;

  if (!state.fogOfWar) {
    return {
      destCol: toCol,
      destRow: toRow,
      fuelSpent: Math.ceil(node.cost),
      ambushed: false,
      ambushedBy: null,
    };
  }

  const spec = getUnitSpec(unit.specId);
  const preVisibleEnemyUids = new Set(
    state.units
      .filter((u) => u.faction !== unit.faction && isUnitVisible(state, u, unit.faction))
      .map((u) => u.uid)
  );

  let costSoFar = 0;
  let lastUnoccupiedIdx = 0;
  let lastUnoccupiedCost = 0;

  for (let i = 1; i < node.path.length; i++) {
    const step = node.path[i];
    if (!step) continue;
    const tile = getTileAt(state, step.col, step.row);
    if (!tile) break;

    const occupant = getUnitAt(state, step.col, step.row);
    if (occupant && occupant.faction !== unit.faction) {
      const stop = node.path[lastUnoccupiedIdx] ?? { col: unit.col, row: unit.row };
      return {
        destCol: stop.col,
        destRow: stop.row,
        fuelSpent: Math.ceil(lastUnoccupiedCost),
        ambushed: true,
        ambushedBy: occupant,
      };
    }

    const stepCost = getMoveCost(tile.terrain, spec.moveType, state.weather);
    costSoFar += stepCost;
    const canStopHere = !occupant || occupant.uid === unit.uid;
    if (canStopHere) {
      lastUnoccupiedIdx = i;
      lastUnoccupiedCost = costSoFar;
    }

    if (i < node.path.length - 1 && canStopHere) {
      const neighbors = getNeighbors(step.col, step.row, state.width, state.height);
      const ambushEnemy = neighbors
        .map((n) => getUnitAt(state, n.col, n.row))
        .find((other) => {
          if (!other || other.faction === unit.faction) return false;
          if (preVisibleEnemyUids.has(other.uid)) return false;
          return getUnitSpec(other.specId).domain === spec.domain;
        });
      if (ambushEnemy) {
        return {
          destCol: step.col,
          destRow: step.row,
          fuelSpent: Math.ceil(costSoFar),
          ambushed: true,
          ambushedBy: ambushEnemy,
        };
      }
    }
  }

  return {
    destCol: toCol,
    destRow: toRow,
    fuelSpent: Math.ceil(node.cost),
    ambushed: false,
    ambushedBy: null,
  };
}

export const MAX_UNIT_HP = 10;

export interface MergeTargetNode {
  target: UnitInstance;
  cost: number;
  path: HexCoord[];
}

export function computeMergeableTargets(
  state: GameState,
  unit: UnitInstance
): Map<string, MergeTargetNode> {
  const results = new Map<string, MergeTargetNode>();
  if (state.result !== 'ongoing' || unit.faction !== state.activeFaction || unit.hasActed) {
    return results;
  }

  if (unit.hasMoved) {
    const neighbors = getNeighbors(unit.col, unit.row, state.width, state.height);
    for (const next of neighbors) {
      const occupant = getUnitAt(state, next.col, next.row);
      if (
        occupant &&
        occupant.uid !== unit.uid &&
        occupant.faction === unit.faction &&
        occupant.specId === unit.specId &&
        occupant.hp < MAX_UNIT_HP
      ) {
        results.set(occupant.uid, {
          target: occupant,
          cost: 0,
          path: [
            { col: unit.col, row: unit.row },
            { col: occupant.col, row: occupant.row },
          ],
        });
      }
    }
    return results;
  }

  const spec = getUnitSpec(unit.specId);
  const maxMove = Math.min(unit.fuel, spec.movePoints);
  if (maxMove <= 0) {
    return results;
  }

  const startKey = hexKey(unit.col, unit.row);
  const bestCost = new Map<string, number>([[startKey, 0]]);
  const queue: ReachableNode[] = [
    { col: unit.col, row: unit.row, cost: 0, path: [{ col: unit.col, row: unit.row }] },
  ];
  const stoppedByZoc = new Set<string>();

  while (queue.length > 0) {
    queue.sort((a, b) => a.cost - b.cost);
    const current = queue.shift();
    if (!current) break;
    const currentKey = hexKey(current.col, current.row);

    const prevBest = bestCost.get(currentKey);
    if (prevBest !== undefined && current.cost > prevBest) {
      continue;
    }

    if (currentKey !== startKey && stoppedByZoc.has(currentKey)) {
      continue;
    }

    const neighbors = getNeighbors(current.col, current.row, state.width, state.height);
    for (const next of neighbors) {
      const tile = getTileAt(state, next.col, next.row);
      if (!tile) continue;

      const stepCost = getMoveCost(tile.terrain, spec.moveType, state.weather);
      if (!Number.isFinite(stepCost)) continue;

      const occupant = getUnitAt(state, next.col, next.row);
      if (
        occupant &&
        occupant.faction !== unit.faction &&
        (!state.fogOfWar || isUnitVisible(state, occupant, unit.faction))
      ) {
        continue;
      }

      const newCost = current.cost + stepCost;
      if (newCost > maxMove + 1e-6) continue;

      const nextKey = hexKey(next.col, next.row);
      const known = bestCost.get(nextKey);
      if (known !== undefined && newCost >= known - 1e-6) continue;

      bestCost.set(nextKey, newCost);
      const nextPath = [...current.path, { col: next.col, row: next.row }];
      const node: ReachableNode = { col: next.col, row: next.row, cost: newCost, path: nextPath };

      if (isInEnemyZoc(state, next.col, next.row, unit, true)) {
        stoppedByZoc.add(nextKey);
      }

      if (
        occupant &&
        occupant.uid !== unit.uid &&
        occupant.faction === unit.faction &&
        occupant.specId === unit.specId &&
        occupant.hp < MAX_UNIT_HP
      ) {
        results.set(occupant.uid, { target: occupant, cost: newCost, path: nextPath });
      }
      queue.push(node);
    }
  }

  return results;
}
