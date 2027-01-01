import { describe, expect, it } from 'vitest';
import { planNextAiAction } from '@/ai/tacticalAi';
import { SCENARIO_1 } from '@/data/scenario1';
import { getProducibleUnits } from '@/data/units';
import { getAttackableTargets } from '@/engine/combat';
import {
  attackUnit,
  captureTile,
  createScenarioState,
  endTurn,
  moveUnit,
  produceUnit,
  resupplyAdjacent,
  waitUnit,
} from '@/engine/gameState';
import { hexKey } from '@/engine/hex';
import { computeReachableHexes } from '@/engine/movement';
import type { ScenarioDef } from '@/engine/types';
import {
  canObserverDetectUnit,
  isConcealingTerrain,
  isUnitVisible,
  isUnitVisibleTo,
} from '@/engine/visibility';

function makeFogScenario(
  units: ScenarioDef['units'],
  tileRows: string[],
  owners: ScenarioDef['owners'] = [],
  weather: ScenarioDef['initialWeather'] = 'clear'
): ScenarioDef {
  return {
    id: 'fog_test',
    name: 'Fog Test',
    subtitle: '',
    description: '',
    width: tileRows[0]?.length ?? 0,
    height: tileRows.length,
    maxTurns: 10,
    majorVictoryTurn: 5,
    initialWeather: weather,
    initialFunds: { germany: 1000, allies: 1000 },
    defaultTerrain: 'plain',
    tileRows,
    owners,
    units,
  };
}

describe('fog of war, terrain concealment, recon cars, and ambush encounters', () => {
  it('keeps all units visible and ambush-free when fogOfWar is false', () => {
    const gs = createScenarioState(
      makeFogScenario(
        [
          { specId: 'ger_pz2', col: 0, row: 1 },
          { specId: 'all_inf', col: 5, row: 1 },
        ],
        ['......', '.....f', '......']
      ),
      false
    );
    const enemy = gs.units[1]!;
    expect(isUnitVisible(gs, enemy, 'germany')).toBe(true);
    expect(isUnitVisibleTo(gs, 'allies', 5, 1, 'germany')).toBe(true);

    const tank = gs.units[0]!;
    const reachable = computeReachableHexes(gs, tank);
    expect(reachable.has(hexKey(5, 1))).toBe(false);
  });

  it('conceals land units in forest, city, and mountain beyond distance 2 unless spotted by recon', () => {
    expect(isConcealingTerrain('forest')).toBe(true);
    expect(isConcealingTerrain('city')).toBe(true);
    expect(isConcealingTerrain('mountain')).toBe(true);
    expect(isConcealingTerrain('plain')).toBe(false);

    // Distance from (1,1) to (4,1) is 3; ger_pz2 vision is 4
    const forestState = createScenarioState(
      makeFogScenario(
        [
          { specId: 'ger_pz2', col: 1, row: 1 },
          { specId: 'all_inf', col: 4, row: 1 },
        ],
        ['......', '....f.', '......']
      ),
      true
    );
    expect(isUnitVisible(forestState, forestState.units[1]!, 'germany')).toBe(false);
    expect(isUnitVisibleTo(forestState, 'allies', 4, 1, 'germany')).toBe(false);

    // Plain at distance 3 IS visible to ger_pz2
    const plainState = createScenarioState(
      makeFogScenario(
        [
          { specId: 'ger_pz2', col: 1, row: 1 },
          { specId: 'all_inf', col: 4, row: 1 },
        ],
        ['......', '......', '......']
      ),
      true
    );
    expect(isUnitVisible(plainState, plainState.units[1]!, 'germany')).toBe(true);

    // City & mountain conceal at distance 3 as well
    const cityState = createScenarioState(
      makeFogScenario(
        [
          { specId: 'ger_pz2', col: 1, row: 1 },
          { specId: 'all_inf', col: 4, row: 1 },
        ],
        ['......', '....c.', '......']
      ),
      true
    );
    expect(isUnitVisible(cityState, cityState.units[1]!, 'germany')).toBe(false);

    const mountainState = createScenarioState(
      makeFogScenario(
        [
          { specId: 'ger_pz2', col: 1, row: 1 },
          { specId: 'all_inf', col: 4, row: 1 },
        ],
        ['......', '....m.', '......']
      ),
      true
    );
    expect(isUnitVisible(mountainState, mountainState.units[1]!, 'germany')).toBe(false);

    // Visible at distance 2 to non-recon
    const closeState = createScenarioState(
      makeFogScenario(
        [
          { specId: 'ger_pz2', col: 2, row: 1 },
          { specId: 'all_inf', col: 4, row: 1 },
        ],
        ['......', '....f.', '......']
      ),
      true
    );
    expect(isUnitVisible(closeState, closeState.units[1]!, 'germany')).toBe(true);

    // Recon unit spots forest-concealed enemy at distance 5 in clear weather (4 in rain)
    const reconState = createScenarioState(
      makeFogScenario(
        [
          { specId: 'ger_sdkfz222', col: 0, row: 1 },
          { specId: 'all_inf', col: 5, row: 1 },
        ],
        ['......', '.....f', '......']
      ),
      true
    );
    expect(canObserverDetectUnit(reconState, reconState.units[0]!, reconState.units[1]!)).toBe(true);
    expect(isUnitVisible(reconState, reconState.units[1]!, 'germany')).toBe(true);

    const rainReconState = { ...reconState, weather: 'rain' as const };
    expect(canObserverDetectUnit(rainReconState, rainReconState.units[0]!, rainReconState.units[1]!)).toBe(false);

    // Air units hovering above forest are NOT concealed by terrain
    const airState = createScenarioState(
      makeFogScenario(
        [
          { specId: 'ger_pz2', col: 1, row: 1 },
          { specId: 'all_hurricane', col: 4, row: 1 },
        ],
        ['......', '....f.', '......']
      ),
      true
    );
    expect(isUnitVisible(airState, airState.units[1]!, 'germany')).toBe(true);

    // Hidden enemy cannot be targeted by artillery until spotted by recon
    const artHidden = createScenarioState(
      makeFogScenario(
        [
          { specId: 'ger_art', col: 1, row: 1 },
          { specId: 'all_inf', col: 4, row: 1 },
        ],
        ['......', '....f.', '......']
      ),
      true
    );
    expect(getAttackableTargets(artHidden, artHidden.units[0]!, false)).toHaveLength(0);

    const artWithRecon = createScenarioState(
      makeFogScenario(
        [
          { specId: 'ger_art', col: 1, row: 1 },
          { specId: 'ger_sdkfz222', col: 0, row: 1 },
          { specId: 'all_inf', col: 4, row: 1 },
        ],
        ['......', '....f.', '......']
      ),
      true
    );
    expect(getAttackableTargets(artWithRecon, artWithRecon.units[0]!, false)).toHaveLength(1);
  });

  it('stops with ambush alert when moving onto or past a concealed enemy under fog of war', () => {
    // Move directly onto forest hex (4,1) occupied by concealed enemy
    const directState = createScenarioState(
      makeFogScenario(
        [
          { specId: 'ger_pz2', col: 1, row: 1 },
          { specId: 'all_inf', col: 4, row: 1 },
        ],
        ['.......', '....f..', '.......']
      ),
      true
    );
    const mover = directState.units[0]!;
    expect(isUnitVisible(directState, directState.units[1]!, 'germany')).toBe(false);
    // Undiscovered enemy hex appears reachable in fog
    expect(computeReachableHexes(directState, mover).has(hexKey(4, 1))).toBe(true);

    const afterDirect = moveUnit(directState, mover.uid, 4, 1);
    const stopped = afterDirect.units.find((u) => u.uid === mover.uid)!;
    expect({ col: stopped.col, row: stopped.row }).toEqual({ col: 3, row: 1 });
    expect(stopped.fuel).toBe(mover.fuel - 2);
    expect(stopped.hasMoved).toBe(true);
    expect(stopped.hasActed).toBe(true);
    expect(afterDirect.undoMove).toBeNull();
    expect(
      afterDirect.log.some((e) => e.kind === 'alert' && e.text.includes('【遭遇・待ち伏せ】'))
    ).toBe(true);
    expect(isUnitVisible(afterDirect, afterDirect.units[1]!, 'germany')).toBe(true);

    // Move past a concealed enemy hiding off the path in adjacent forest (3,0) -> ambush stop before (5,1)
    const flankState = createScenarioState(
      makeFogScenario(
        [
          { specId: 'ger_pz2', col: 0, row: 1 },
          { specId: 'all_inf', col: 3, row: 0 },
        ],
        ['...f...', '.......', 'wwwwwww']
      ),
      true
    );
    const flankMover = flankState.units[0]!;
    const afterFlank = moveUnit(flankState, flankMover.uid, 5, 1);
    const flankStopped = afterFlank.units.find((u) => u.uid === flankMover.uid)!;
    // Moving east along row 1 enters hex (2,1), adjacent to concealed (3,0) -> stops immediately with ambush!
    expect(flankStopped.col).toBeLessThan(5);
    expect(flankStopped.hasActed).toBe(true);
    expect(afterFlank.undoMove).toBeNull();
    expect(
      afterFlank.log.some((e) => e.kind === 'alert' && e.text.includes('【遭遇・待ち伏せ】'))
    ).toBe(true);
  });

  it('produces recon cars at friendly factories and executes an AI fog turn cleanly', () => {
    expect(getProducibleUnits('germany', 'factory').some((u) => u.id === 'ger_sdkfz222')).toBe(true);
    expect(getProducibleUnits('allies', 'factory').some((u) => u.id === 'all_daimler')).toBe(true);

    const prodScenario = makeFogScenario(
      [],
      ['....', '.HFH', '....'],
      [
        { col: 1, row: 1, owner: 'germany' },
        { col: 2, row: 1, owner: 'germany' },
        { col: 3, row: 1, owner: 'allies' },
      ]
    );
    let gs = createScenarioState(prodScenario, true);
    gs = produceUnit(gs, 'ger_sdkfz222', 2, 1);
    expect(gs.units.some((u) => u.specId === 'ger_sdkfz222')).toBe(true);
    expect(gs.funds.germany).toBe(650);

    // AI completes Turn 1 cleanly under fogOfWar: true on Scenario 1
    let aiState = createScenarioState(SCENARIO_1, true);
    aiState = endTurn(aiState, () => 0.2);
    let guard = 0;
    while (aiState.activeFaction === 'allies' && aiState.result === 'ongoing' && guard < 80) {
      guard += 1;
      const action = planNextAiAction(aiState);
      if (action.type === 'end_turn') {
        aiState = endTurn(aiState, () => 0.2);
      } else if (action.type === 'produce') {
        aiState = produceUnit(aiState, action.specId, action.col, action.row);
      } else if (action.type === 'move_and_wait') {
        aiState = moveUnit(aiState, action.uid, action.moveTo.col, action.moveTo.row);
        aiState = waitUnit(aiState, action.uid);
      } else if (action.type === 'move_and_capture') {
        if (action.moveTo) aiState = moveUnit(aiState, action.uid, action.moveTo.col, action.moveTo.row);
        aiState = captureTile(aiState, action.uid);
      } else if (action.type === 'move_and_resupply') {
        if (action.moveTo) aiState = moveUnit(aiState, action.uid, action.moveTo.col, action.moveTo.row);
        aiState = resupplyAdjacent(aiState, action.uid);
      } else if (action.type === 'move_and_attack') {
        if (action.moveTo) aiState = moveUnit(aiState, action.uid, action.moveTo.col, action.moveTo.row);
        const res = attackUnit(aiState, action.uid, action.targetUid, () => 0.5);
        aiState = res ? res.nextState : waitUnit(aiState, action.uid);
      } else if (action.type === 'wait') {
        aiState = waitUnit(aiState, action.uid);
      }
    }
    expect(aiState.activeFaction).toBe('germany');
    expect(aiState.turn).toBe(2);
    expect(guard).toBeLessThan(80);
  });
});
