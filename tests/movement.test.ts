import { describe, expect, it } from 'vitest';
import { createScenarioState } from '@/engine/gameState';
import { hexKey } from '@/engine/hex';
import { computeReachableHexes, getMoveCost } from '@/engine/movement';
import type { ScenarioDef } from '@/engine/types';

function makeTestScenario(units: ScenarioDef['units'], tileRows: string[]): ScenarioDef {
  return {
    id: 'test',
    name: 'Test',
    subtitle: '',
    description: '',
    width: tileRows[0]?.length ?? 0,
    height: tileRows.length,
    maxTurns: 10,
    majorVictoryTurn: 5,
    initialWeather: 'clear',
    initialFunds: { germany: 1000, allies: 1000 },
    defaultTerrain: 'plain',
    tileRows,
    owners: [],
    units,
  };
}

describe('movement & ZOC', () => {
  it('applies terrain and impassable costs properly', () => {
    expect(getMoveCost('road', 'wheeled', 'clear')).toBe(1);
    expect(getMoveCost('forest', 'tracked', 'clear')).toBe(2);
    expect(getMoveCost('river', 'tracked', 'clear')).toBe(Infinity);
    expect(getMoveCost('bridge', 'tracked', 'clear')).toBe(1);
    expect(getMoveCost('mountain', 'tracked', 'clear')).toBe(Infinity);
    expect(getMoveCost('mountain', 'foot', 'clear')).toBe(3);
    expect(getMoveCost('river', 'air', 'clear')).toBe(1);
  });

  it('stops land movement upon entering enemy ZOC', () => {
    const gs = createScenarioState(
      makeTestScenario(
        [
          { specId: 'ger_pz2', col: 1, row: 2 },
          { specId: 'all_inf', col: 3, row: 2 },
        ],
        [
          'wwwwwww',
          '.......',
          '.......',
          '.......',
          'wwwwwww',
        ]
      )
    );
    const tank = gs.units[0]!;
    const reachable = computeReachableHexes(gs, tank);
    expect(reachable.has(hexKey(2, 2))).toBe(true);
    expect(reachable.has(hexKey(4, 2))).toBe(false);
    expect(reachable.has(hexKey(5, 2))).toBe(false);
  });

  it('lets air units ignore land ZOC and rivers', () => {
    const gs = createScenarioState(
      makeTestScenario(
        [
          { specId: 'ger_bf109', col: 0, row: 2 },
          { specId: 'all_inf', col: 2, row: 2 },
        ],
        [
          '...w...',
          '...w...',
          '...w...',
          '...w...',
          '...w...',
        ]
      )
    );
    const plane = gs.units[0]!;
    const reachable = computeReachableHexes(gs, plane);
    expect(reachable.has(hexKey(5, 2))).toBe(true);
  });

  it('limits movement range when fuel is low', () => {
    const gs = createScenarioState(
      makeTestScenario(
        [{ specId: 'ger_pz2', col: 0, row: 1 }],
        ['.......', '.......', '.......']
      )
    );
    const tank = gs.units[0]!;
    tank.fuel = 2;
    const reachable = computeReachableHexes(gs, tank);
    expect(reachable.has(hexKey(2, 1))).toBe(true);
    expect(reachable.has(hexKey(3, 1))).toBe(false);
  });

  it('increases movement costs in rain (mud) and snow across land and air types', () => {
    // Rain (mud)
    expect(getMoveCost('plain', 'wheeled', 'rain')).toBe(2.5);
    expect(getMoveCost('forest', 'wheeled', 'rain')).toBe(4);
    expect(getMoveCost('plain', 'tracked', 'rain')).toBe(1.5);
    expect(getMoveCost('forest', 'tracked', 'rain')).toBe(2.5);
    expect(getMoveCost('road', 'wheeled', 'rain')).toBe(1);
    expect(getMoveCost('plain', 'air', 'rain')).toBe(1);

    // Snow (積雪)
    expect(getMoveCost('plain', 'wheeled', 'snow')).toBe(2.5);
    expect(getMoveCost('road', 'wheeled', 'snow')).toBe(1.5);
    expect(getMoveCost('plain', 'tracked', 'snow')).toBe(1.5);
    expect(getMoveCost('road', 'tracked', 'snow')).toBe(1.5);
    expect(getMoveCost('plain', 'foot', 'snow')).toBe(1.5);
    expect(getMoveCost('mountain', 'foot', 'snow')).toBe(3.5);
    expect(getMoveCost('plain', 'air', 'snow')).toBe(1.5);

    // Verify computeReachableHexes shrinks tank range in snow/rain (movePoints 6: clear=6, snow/rain=4)
    const clearState = createScenarioState(
      makeTestScenario([{ specId: 'ger_pz2', col: 0, row: 1 }], ['.......', '.......', '.......'])
    );
    const rainState = { ...clearState, weather: 'rain' as const };
    const snowState = { ...clearState, weather: 'snow' as const };

    expect(computeReachableHexes(clearState, clearState.units[0]!).has(hexKey(6, 1))).toBe(true);
    expect(computeReachableHexes(rainState, rainState.units[0]!).has(hexKey(4, 1))).toBe(true);
    expect(computeReachableHexes(rainState, rainState.units[0]!).has(hexKey(5, 1))).toBe(false);
    expect(computeReachableHexes(snowState, snowState.units[0]!).has(hexKey(4, 1))).toBe(true);
    expect(computeReachableHexes(snowState, snowState.units[0]!).has(hexKey(5, 1))).toBe(false);

    // Snow shortens air sortie range (Bf109E movePoints 8 -> cost 1.5/hex -> max 5 hexes)
    const airSnow = createScenarioState(
      makeTestScenario([{ specId: 'ger_bf109', col: 0, row: 1 }], ['........', '........', '........'])
    );
    const snowAirState = { ...airSnow, weather: 'snow' as const };
    expect(computeReachableHexes(airSnow, airSnow.units[0]!).has(hexKey(7, 1))).toBe(true);
    expect(computeReachableHexes(snowAirState, snowAirState.units[0]!).has(hexKey(5, 1))).toBe(true);
    expect(computeReachableHexes(snowAirState, snowAirState.units[0]!).has(hexKey(6, 1))).toBe(false);
  });
});
