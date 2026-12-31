import { describe, expect, it } from 'vitest';
import {
  captureTile,
  countUnactedUnits,
  createScenarioState,
  endTurn,
  finalizePendingMove,
  getCapturePreview,
  moveUnit,
  undoLastMove,
  waitUnit,
} from '@/engine/gameState';
import type { ScenarioDef } from '@/engine/types';

function makeUxScenario(): ScenarioDef {
  return {
    id: 'ux_test',
    name: 'UX Test',
    subtitle: '',
    description: '',
    width: 6,
    height: 4,
    maxTurns: 10,
    majorVictoryTurn: 5,
    initialWeather: 'clear',
    initialFunds: { germany: 1000, allies: 1000 },
    defaultTerrain: 'plain',
    tileRows: [
      '......',
      '.Hc..H',
      '..c...',
      '......',
    ],
    owners: [
      { col: 1, row: 1, owner: 'germany' },
      { col: 5, row: 1, owner: 'allies' },
    ],
    units: [
      { specId: 'ger_inf', col: 2, row: 1, hp: 10 },
      { specId: 'ger_pz2', col: 2, row: 2, hp: 10 },
      { specId: 'all_inf', col: 4, row: 1, hp: 10 },
    ],
  };
}

describe('UX helpers: getCapturePreview & countUnactedUnits', () => {
  it('computes partial and completing capture previews for infantry on neutral city', () => {
    let gs = createScenarioState(makeUxScenario());
    const inf = gs.units[0]!;
    const preview1 = getCapturePreview(gs, inf);
    expect(preview1).toEqual({
      terrainName: '都市',
      currentProgress: 20,
      maxCapture: 20,
      nextProgress: 10,
      willComplete: false,
    });

    gs = captureTile(gs, inf.uid);
    // Acted infantry can no longer capture this turn
    expect(getCapturePreview(gs, gs.units[0]!)).toBeNull();

    // Advance to Turn 2
    gs = endTurn(gs, () => 0.1);
    gs = endTurn(gs, () => 0.1);
    const preview2 = getCapturePreview(gs, gs.units[0]!);
    expect(preview2).toEqual({
      terrainName: '都市',
      currentProgress: 10,
      maxCapture: 20,
      nextProgress: 0,
      willComplete: true,
    });
  });

  it('returns null for non-capturing units and friendly bases', () => {
    const gs = createScenarioState(makeUxScenario());
    const tank = gs.units[1]!;
    expect(getCapturePreview(gs, tank)).toBeNull();

    const infOnFriendly = { ...gs.units[0]!, col: 1, row: 1 };
    expect(getCapturePreview(gs, infOnFriendly)).toBeNull();
  });

  it('tracks unacted units accurately across wait, capture, and turn reset', () => {
    let gs = createScenarioState(makeUxScenario());
    expect(countUnactedUnits(gs, 'germany')).toEqual({ unacted: 2, total: 2 });

    gs = waitUnit(gs, gs.units[1]!.uid);
    expect(countUnactedUnits(gs, 'germany')).toEqual({ unacted: 1, total: 2 });

    gs = captureTile(gs, gs.units[0]!.uid);
    expect(countUnactedUnits(gs, 'germany')).toEqual({ unacted: 0, total: 2 });

    gs = endTurn(gs, () => 0.1);
    gs = endTurn(gs, () => 0.1);
    expect(countUnactedUnits(gs, 'germany')).toEqual({ unacted: 2, total: 2 });
  });

  it('auto-marks moved units as acted when no post-move actions exist and restores on undo', () => {
    const scenario: ScenarioDef = {
      ...makeUxScenario(),
      units: [
        { specId: 'ger_pz2', col: 1, row: 2, hp: 10 },
        { specId: 'all_inf', col: 5, row: 0, hp: 10 },
      ],
    };
    const initial = createScenarioState(scenario);
    const tank = initial.units[0]!;
    const moved = moveUnit(initial, tank.uid, 0, 2);
    const movedTank = moved.units[0]!;
    expect(movedTank.col).toBe(0);
    expect(movedTank.row).toBe(2);
    expect(movedTank.hasMoved).toBe(true);
    expect(movedTank.hasActed).toBe(true);
    expect(countUnactedUnits(moved, 'germany')).toEqual({ unacted: 0, total: 1 });
    expect(moved.undoMove).not.toBeNull();

    const undone = undoLastMove(moved);
    const undoneTank = undone.units[0]!;
    expect(undoneTank.col).toBe(1);
    expect(undoneTank.row).toBe(2);
    expect(undoneTank.fuel).toBe(tank.fuel);
    expect(undoneTank.hasMoved).toBe(false);
    expect(undoneTank.hasActed).toBe(false);
    expect(countUnactedUnits(undone, 'germany')).toEqual({ unacted: 1, total: 1 });
    expect(undone.undoMove).toBeNull();
  });

  it('keeps infantry unacted after moving onto capturable city until finalizePendingMove is called', () => {
    const scenario: ScenarioDef = {
      ...makeUxScenario(),
      units: [
        { specId: 'ger_inf', col: 1, row: 2, hp: 10 },
        { specId: 'all_inf', col: 5, row: 0, hp: 10 },
      ],
    };
    const initial = createScenarioState(scenario);
    const inf = initial.units[0]!;
    const moved = moveUnit(initial, inf.uid, 2, 2); // neutral city at (2,2)
    expect(moved.units[0]!.hasMoved).toBe(true);
    expect(moved.units[0]!.hasActed).toBe(false);
    expect(getCapturePreview(moved, moved.units[0]!)).not.toBeNull();

    const finalized = finalizePendingMove(moved);
    expect(finalized.units[0]!.hasActed).toBe(true);
    expect(finalized.undoMove).toBeNull();
  });

  it('immediately marks long-range artillery as acted after moving even with enemies in range', () => {
    const scenario: ScenarioDef = {
      ...makeUxScenario(),
      units: [
        { specId: 'ger_art', col: 1, row: 2, hp: 10 },
        { specId: 'all_inf', col: 4, row: 2, hp: 10 },
      ],
    };
    const initial = createScenarioState(scenario);
    const art = initial.units[0]!;
    const moved = moveUnit(initial, art.uid, 2, 2); // dist 2 from enemy at (4,2)
    expect(moved.units[0]!.hasMoved).toBe(true);
    expect(moved.units[0]!.hasActed).toBe(true);
    expect(countUnactedUnits(moved, 'germany')).toEqual({ unacted: 0, total: 1 });
  });
});
