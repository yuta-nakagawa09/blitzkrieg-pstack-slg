import { getUnitSpec } from '@/data/units';
import { getEffectiveVisionRadius } from '@/engine/environment';
import { hexDistance, hexKey } from '@/engine/hex';
import type {
  Faction,
  GameState,
  HexTile,
  TerrainType,
  TimeOfDay,
  UnitInstance,
  UnitSpec,
  WeatherType,
} from '@/engine/types';

export const CONCEALING_TERRAINS: ReadonlySet<TerrainType> = new Set([
  'forest',
  'city',
  'mountain',
  'reef',
]);

export function isConcealingTerrain(terrain: TerrainType): boolean {
  return CONCEALING_TERRAINS.has(terrain);
}

export function isReconUnit(spec: UnitSpec): boolean {
  return spec.category === 'recon';
}

export function isStealthUnit(spec: UnitSpec): boolean {
  return Boolean(spec.isStealth);
}

export function canDetectStealthUnit(spec: UnitSpec): boolean {
  return Boolean(spec.canDetectStealth);
}

export function getUnitVisionRadius(
  spec: UnitSpec,
  weather: WeatherType,
  timeOfDay: TimeOfDay = 'day'
): number {
  return getEffectiveVisionRadius(spec.vision, weather, timeOfDay);
}

function findTile(state: GameState, col: number, row: number): HexTile | undefined {
  if (col < 0 || col >= state.width || row < 0 || row >= state.height) {
    return undefined;
  }
  return state.tiles[row * state.width + col];
}

export function isUnitConcealedTerrain(state: GameState, unit: UnitInstance): boolean {
  const spec = getUnitSpec(unit.specId);
  const tile = findTile(state, unit.col, unit.row);
  if (!tile) return false;
  if (spec.domain === 'land') {
    return tile.terrain === 'forest' || tile.terrain === 'city' || tile.terrain === 'mountain';
  }
  if (spec.domain === 'sea') {
    return tile.terrain === 'reef';
  }
  return false;
}

export function canObserverDetectUnit(
  state: GameState,
  observer: UnitInstance,
  target: UnitInstance
): boolean {
  const obsSpec = getUnitSpec(observer.specId);
  const targetSpec = getUnitSpec(target.specId);
  const radius = getUnitVisionRadius(obsSpec, state.weather, state.timeOfDay);
  const dist = hexDistance(
    { col: observer.col, row: observer.row },
    { col: target.col, row: target.row }
  );
  if (dist > radius) return false;
  if (isStealthUnit(targetSpec)) {
    return dist <= 1 || (canDetectStealthUnit(obsSpec) && dist <= 2);
  }
  if (isUnitConcealedTerrain(state, target)) {
    return isReconUnit(obsSpec) || canDetectStealthUnit(obsSpec) || dist <= 2;
  }
  return true;
}

export function computeVisibleHexes(state: GameState, faction: Faction): Set<string> {
  const visible = new Set<string>();

  for (const unit of state.units) {
    if (unit.faction !== faction || unit.carriedBy) continue;
    const spec = getUnitSpec(unit.specId);
    const radius = getUnitVisionRadius(spec, state.weather, state.timeOfDay);
    for (let row = 0; row < state.height; row++) {
      for (let col = 0; col < state.width; col++) {
        if (hexDistance({ col: unit.col, row: unit.row }, { col, row }) <= radius) {
          visible.add(hexKey(col, row));
        }
      }
    }
  }

  const baseRadius = state.timeOfDay === 'night' ? 1 : 2;
  for (const tile of state.tiles) {
    if (tile.owner !== faction) continue;
    if (
      tile.terrain === 'city' ||
      tile.terrain === 'factory' ||
      tile.terrain === 'airport' ||
      tile.terrain === 'port' ||
      tile.terrain === 'hq'
    ) {
      for (let row = 0; row < state.height; row++) {
        for (let col = 0; col < state.width; col++) {
          if (hexDistance({ col: tile.col, row: tile.row }, { col, row }) <= baseRadius) {
            visible.add(hexKey(col, row));
          }
        }
      }
    }
  }

  return visible;
}

export function isUnitVisible(
  state: GameState,
  unit: UnitInstance,
  viewerFaction: Faction
): boolean {
  if (unit.carriedBy) {
    return false;
  }
  if (!state.fogOfWar || unit.faction === viewerFaction) {
    return true;
  }

  for (const observer of state.units) {
    if (observer.faction !== viewerFaction || observer.carriedBy) continue;
    if (canObserverDetectUnit(state, observer, unit)) {
      return true;
    }
  }

  const targetIsStealth = isStealthUnit(getUnitSpec(unit.specId));
  const baseRadius = targetIsStealth ? 1 : state.timeOfDay === 'night' ? 1 : 2;
  for (const tile of state.tiles) {
    if (tile.owner !== viewerFaction) continue;
    if (
      tile.terrain === 'city' ||
      tile.terrain === 'factory' ||
      tile.terrain === 'airport' ||
      tile.terrain === 'port' ||
      tile.terrain === 'hq'
    ) {
      if (hexDistance({ col: tile.col, row: tile.row }, { col: unit.col, row: unit.row }) <= baseRadius) {
        return true;
      }
    }
  }

  return false;
}

export function isUnitVisibleTo(
  state: GameState,
  unitFaction: Faction,
  col: number,
  row: number,
  viewerFaction: Faction
): boolean {
  if (!state.fogOfWar || unitFaction === viewerFaction) {
    return true;
  }
  const unit = state.units.find(
    (u) => !u.carriedBy && u.faction === unitFaction && u.col === col && u.row === row
  );
  if (unit) {
    return isUnitVisible(state, unit, viewerFaction);
  }
  const visible = computeVisibleHexes(state, viewerFaction);
  return visible.has(hexKey(col, row));
}
