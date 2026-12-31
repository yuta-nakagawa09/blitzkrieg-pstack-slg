import { describe, expect, it } from 'vitest';
import { planNextAiAction } from '@/ai/tacticalAi';
import { SCENARIOS } from '@/data/scenarios';
import {
  attackUnit,
  captureTile,
  createScenarioState,
  endTurn,
  moveUnit,
  produceUnit,
  waitUnit,
} from '@/engine/gameState';
import type { ScenarioDef } from '@/engine/types';

function makeCapScenario(): ScenarioDef {
  return {
    id: 'cap',
    name: 'Cap Test',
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
      '.HF..H',
      '.A....',
      '......',
    ],
    owners: [
      { col: 1, row: 1, owner: 'germany' },
      { col: 2, row: 1, owner: 'germany' },
      { col: 1, row: 2, owner: 'germany' },
      { col: 5, row: 1, owner: 'allies' },
    ],
    units: [
      { specId: 'ger_inf', col: 5, row: 1, hp: 10 },
      { specId: 'ger_bf109', col: 3, row: 2, hp: 10 },
      { specId: 'all_inf', col: 0, row: 0, hp: 10 },
    ],
  };
}

describe('game flow, capture, economy, air fuel, and AI', () => {
  it('captures enemy HQ in 2 turns and triggers major victory', () => {
    let gs = createScenarioState(makeCapScenario());
    const infUid = gs.units[0]!.uid;
    gs = captureTile(gs, infUid);
    const hqTile = gs.tiles[1 * gs.width + 5]!;
    expect(hqTile.captureProgress).toBe(10);
    expect(gs.result).toBe('ongoing');

    gs = endTurn(gs, () => 0.1);
    gs = endTurn(gs, () => 0.1);
    gs = captureTile(gs, infUid);
    expect(gs.result).toBe('major_victory');
  });

  it('produces land unit at factory and air unit at airport', () => {
    let gs = createScenarioState(makeCapScenario());
    gs = produceUnit(gs, 'ger_pz2', 2, 1);
    expect(gs.units.some((u) => u.specId === 'ger_pz2' && u.col === 2 && u.row === 1)).toBe(true);
    expect(gs.funds.germany).toBe(550);

    const before = gs.units.length;
    gs = produceUnit(gs, 'ger_inf', 1, 2);
    expect(gs.units.length).toBe(before);

    gs = { ...gs, funds: { ...gs.funds, germany: 1000 } };
    gs = produceUnit(gs, 'ger_bf109', 1, 2);
    expect(gs.units.length).toBe(before + 1);
  });

  it('crashes air unit when fuel hits 0 away from friendly airport', () => {
    let gs = createScenarioState(makeCapScenario());
    gs = {
      ...gs,
      units: gs.units.map((u) => (u.specId === 'ger_bf109' ? { ...u, fuel: 2 } : u)),
    };
    gs = endTurn(gs, () => 0.1);
    gs = endTurn(gs, () => 0.1);
    const survivor = gs.units.find((u) => u.specId === 'ger_bf109');
    expect(survivor).toBeDefined();
    expect(survivor?.fuel).toBe(1);

    gs = endTurn(gs, () => 0.1);
    gs = endTurn(gs, () => 0.1);
    expect(gs.units.some((u) => u.specId === 'ger_bf109')).toBe(false);
  });

  it.each(SCENARIOS.map((sc) => [sc.id, sc] as const))(
    'AI executes a complete Turn 1 cleanly on %s and hands back to Germany Turn 2',
    (_id, scenario) => {
      let gs = createScenarioState(scenario, false);
      gs = endTurn(gs, () => 0.2);
      expect(gs.activeFaction).toBe('allies');

      let guard = 0;
      while (gs.activeFaction === 'allies' && gs.result === 'ongoing' && guard < 80) {
        guard += 1;
        const action = planNextAiAction(gs);
        if (action.type === 'end_turn') {
          gs = endTurn(gs, () => 0.2);
        } else if (action.type === 'produce') {
          gs = produceUnit(gs, action.specId, action.col, action.row);
        } else if (action.type === 'move_and_wait') {
          gs = moveUnit(gs, action.uid, action.moveTo.col, action.moveTo.row);
          gs = waitUnit(gs, action.uid);
        } else if (action.type === 'move_and_capture') {
          if (action.moveTo) gs = moveUnit(gs, action.uid, action.moveTo.col, action.moveTo.row);
          gs = captureTile(gs, action.uid);
        } else if (action.type === 'move_and_attack') {
          if (action.moveTo) gs = moveUnit(gs, action.uid, action.moveTo.col, action.moveTo.row);
          const res = attackUnit(gs, action.uid, action.targetUid, () => 0.5);
          gs = res ? res.nextState : waitUnit(gs, action.uid);
        } else if (action.type === 'wait') {
          gs = waitUnit(gs, action.uid);
        }
      }

      expect(gs.activeFaction).toBe('germany');
      expect(gs.turn).toBe(2);
      expect(guard).toBeLessThan(80);
    }
  );
});
