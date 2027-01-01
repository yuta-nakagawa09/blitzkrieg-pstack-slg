import { getUnitSpec } from '@/data/units';
import { getEffectiveVisionRadius } from '@/engine/environment';
import { hexDistance, hexKey } from '@/engine/hex';
import type { Faction, GameState } from '@/engine/types';

export function computeVisibleHexes(state: GameState, faction: Faction): Set<string> {
  const visible = new Set<string>();

  for (const unit of state.units) {
    if (unit.faction !== faction) continue;
    const spec = getUnitSpec(unit.specId);
    const radius = getEffectiveVisionRadius(spec.vision, state.weather, state.timeOfDay);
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
  const visible = computeVisibleHexes(state, viewerFaction);
  return visible.has(hexKey(col, row));
}
