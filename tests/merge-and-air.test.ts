import { describe, expect, it } from 'vitest';
import { SCENARIOS } from '@/data/scenarios';
import { UNITS } from '@/data/units';
import {
  countUnactedUnits,
  createScenarioState,
  getMergePreview,
  MAX_UNIT_HP,
  mergeUnits,
  moveUnit,
} from '@/engine/gameState';
import { computeMergeableTargets } from '@/engine/movement';
import type { ScenarioDef } from '@/engine/types';

function makeMergeScenario(units: ScenarioDef['units'], tileRows?: string[]): ScenarioDef {
  return {
    id: 'merge_test',
    name: 'Merge Test',
    subtitle: '',
    description: '',
    width: 8,
    height: 4,
    maxTurns: 10,
    majorVictoryTurn: 5,
    initialWeather: 'clear',
    initialFunds: { germany: 1000, allies: 1000 },
    defaultTerrain: 'plain',
    tileRows: tileRows ?? [
      '........',
      '.H....H.',
      '........',
      '........',
    ],
    owners: [
      { col: 1, row: 1, owner: 'germany' },
      { col: 6, row: 1, owner: 'allies' },
    ],
    units,
  };
}

describe('unit merging & overflow retention', () => {
  it('merges same-spec units fully when combined HP is within MAX_UNIT_HP', () => {
    const gs = createScenarioState(
      makeMergeScenario([
        { specId: 'ger_inf', col: 1, row: 2, hp: 4, xp: 20 },
        { specId: 'ger_inf', col: 2, row: 2, hp: 5, xp: 60 },
        { specId: 'all_inf', col: 6, row: 1, hp: 10 },
      ])
    );
    const src = gs.units[0]!;
    const tgt = gs.units[1]!;

    const preview = getMergePreview(gs, src, tgt);
    expect(preview).toMatchObject({
      targetBeforeHp: 5,
      targetAfterHp: 9,
      transferHp: 4,
      remainingSourceHp: 0,
      willAbsorbSource: true,
    });

    const merged = mergeUnits(gs, src.uid, tgt.uid);
    expect(merged.undoMove).toBeNull();
    expect(merged.units.find((u) => u.uid === src.uid)).toBeUndefined();
    const updatedTarget = merged.units.find((u) => u.uid === tgt.uid)!;
    expect(updatedTarget.hp).toBe(9);
    expect(updatedTarget.xp).toBe(Math.round((60 * 5 + 20 * 4) / 9));
    expect(updatedTarget.fuel).toBeLessThanOrEqual(UNITS['ger_inf']!.maxFuel);
  });

  it('keeps source unit at pre-merge hex with leftover HP and acted status when exceeding MAX_UNIT_HP', () => {
    const gs = createScenarioState(
      makeMergeScenario([
        { specId: 'ger_pz2', col: 1, row: 2, hp: 7 },
        { specId: 'ger_pz2', col: 3, row: 2, hp: 6 },
        { specId: 'all_inf', col: 6, row: 1, hp: 10 },
      ])
    );
    const src = gs.units[0]!;
    const tgt = gs.units[1]!;

    const preview = getMergePreview(gs, src, tgt);
    expect(preview).toMatchObject({
      targetBeforeHp: 6,
      targetAfterHp: MAX_UNIT_HP,
      transferHp: 4,
      remainingSourceHp: 3,
      willAbsorbSource: false,
    });

    const merged = mergeUnits(gs, src.uid, tgt.uid);
    const updatedTarget = merged.units.find((u) => u.uid === tgt.uid)!;
    const leftoverSource = merged.units.find((u) => u.uid === src.uid)!;

    expect(updatedTarget.hp).toBe(MAX_UNIT_HP);
    expect(leftoverSource).toBeDefined();
    expect(leftoverSource.col).toBe(1);
    expect(leftoverSource.row).toBe(2);
    expect(leftoverSource.hp).toBe(3);
    expect(leftoverSource.hasMoved).toBe(true);
    expect(leftoverSource.hasActed).toBe(true);
    expect(countUnactedUnits(merged, 'germany')).toEqual({ unacted: 1, total: 2 });
  });

  it('supports post-move adjacent merge and keeps unit unacted upon moving adjacent to damaged ally', () => {
    const gs = createScenarioState(
      makeMergeScenario([
        { specId: 'ger_inf', col: 1, row: 2, hp: 5 },
        { specId: 'ger_inf', col: 3, row: 2, hp: 6 },
        { specId: 'all_inf', col: 6, row: 1, hp: 10 },
      ])
    );
    const src = gs.units[0]!;
    const tgt = gs.units[1]!;

    const moved = moveUnit(gs, src.uid, 2, 2);
    const movedSrc = moved.units.find((u) => u.uid === src.uid)!;
    expect(movedSrc.hasMoved).toBe(true);
    expect(movedSrc.hasActed).toBe(false);
    expect(computeMergeableTargets(moved, movedSrc).has(tgt.uid)).toBe(true);

    const merged = mergeUnits(moved, src.uid, tgt.uid);
    expect(merged.units.find((u) => u.uid === tgt.uid)!.hp).toBe(10);
    expect(merged.units.find((u) => u.uid === src.uid)!.hp).toBe(1);
    expect(merged.units.find((u) => u.uid === src.uid)!.col).toBe(2);
  });

  it('rejects invalid merge targets (full HP, different spec, enemy, acted source, out of range)', () => {
    const gs = createScenarioState(
      makeMergeScenario([
        { specId: 'ger_inf', col: 1, row: 2, hp: 5 },
        { specId: 'ger_inf', col: 2, row: 2, hp: 10 }, // full HP
        { specId: 'ger_pz2', col: 1, row: 1, hp: 5 },  // different spec
        { specId: 'ger_inf', col: 7, row: 2, hp: 5 },  // out of range
        { specId: 'all_inf', col: 6, row: 1, hp: 5 },  // enemy
      ])
    );
    const src = gs.units[0]!;
    const targets = computeMergeableTargets(gs, src);
    expect(targets.size).toBe(0);

    const actedSrc = { ...src, hasActed: true };
    const actedState = { ...gs, units: [actedSrc, ...gs.units.slice(1)] };
    expect(computeMergeableTargets(actedState, actedSrc).size).toBe(0);
  });
});

describe('air unit fuel and scenario airport balance', () => {
  it('gives all aircraft expanded fuel capacity (>= 56)', () => {
    const airSpecs = Object.values(UNITS).filter((u) => u.domain === 'air');
    expect(airSpecs.length).toBeGreaterThanOrEqual(4);
    for (const spec of airSpecs) {
      expect(spec.maxFuel).toBeGreaterThanOrEqual(56);
    }
  });

  it('equips every scenario with at least 6 airports (2 Germany, 2 Allies, 2 Neutral)', () => {
    for (const sc of SCENARIOS) {
      const state = createScenarioState(sc);
      const airports = state.tiles.filter((t) => t.terrain === 'airport');
      const ger = airports.filter((t) => t.owner === 'germany').length;
      const allies = airports.filter((t) => t.owner === 'allies').length;
      const neutral = airports.filter((t) => t.owner === null).length;

      expect(airports.length).toBeGreaterThanOrEqual(6);
      expect(ger).toBeGreaterThanOrEqual(2);
      expect(allies).toBeGreaterThanOrEqual(2);
      expect(neutral).toBeGreaterThanOrEqual(2);
    }
  });
});
