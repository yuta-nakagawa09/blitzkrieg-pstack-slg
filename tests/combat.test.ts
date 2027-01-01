import { describe, expect, it } from 'vitest';
import { getUnitSpec } from '@/data/units';
import {
  canAttackTarget,
  canUnitFireAfterMove,
  forecastCombat,
  getUnitRank,
  resolveCombat,
  selectBestWeapon,
} from '@/engine/combat';
import { attackUnit, canEvolveUnit, createScenarioState, evolveUnit } from '@/engine/gameState';
import type { ScenarioDef } from '@/engine/types';

function makeScenario(
  units: ScenarioDef['units'],
  tileRows: string[],
  owners: ScenarioDef['owners'] = []
): ScenarioDef {
  return {
    id: 'combat_test',
    name: 'Combat Test',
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
    owners,
    units,
  };
}

describe('combat, ranks, and evolution', () => {
  it('reduces damage on high-defense terrain (forest vs plain)', () => {
    const plainState = createScenarioState(
      makeScenario(
        [
          { specId: 'ger_pz3', col: 1, row: 1 },
          { specId: 'all_inf', col: 2, row: 1 },
        ],
        ['....', '....', '....']
      )
    );
    const forestState = createScenarioState(
      makeScenario(
        [
          { specId: 'ger_pz3', col: 1, row: 1 },
          { specId: 'all_inf', col: 2, row: 1 },
        ],
        ['....', '..f.', '....']
      )
    );
    const fPlain = forecastCombat(plainState, plainState.units[0]!, plainState.units[1]!)!;
    const fForest = forecastCombat(forestState, forestState.units[0]!, forestState.units[1]!)!;
    expect(fForest.expectedAttackerDmg).toBeLessThanOrEqual(fPlain.expectedAttackerDmg);
    expect(fForest.defenderTerrainDef).toBe(0.25);
  });

  it('prevents indirect artillery from moving and firing, and prevents counter-attack', () => {
    const gs = createScenarioState(
      makeScenario(
        [
          { specId: 'ger_art', col: 0, row: 1 },
          { specId: 'all_r35', col: 2, row: 1 },
        ],
        ['....', '....', '....']
      )
    );
    const art = gs.units[0]!;
    const tank = gs.units[1]!;
    expect(canAttackTarget(gs, art, tank, false)).toBe(true);
    expect(canAttackTarget(gs, art, tank, true)).toBe(false);

    const fc = forecastCombat(gs, art, tank)!;
    expect(fc.canCounter).toBe(false);
    expect(fc.expectedDefenderDmg).toBe(0);
  });

  it('blocks post-move attacks for long-range units across combat helpers', () => {
    const gs = createScenarioState(
      makeScenario(
        [
          { specId: 'ger_art', col: 0, row: 1 },
          { specId: 'all_art', col: 2, row: 1 },
        ],
        ['....', '....', '....']
      )
    );
    const gerArt = gs.units[0]!;
    const allArt = gs.units[1]!;
    const gerArtSpec = getUnitSpec('ger_art');
    const allArtSpec = getUnitSpec('all_art');

    expect(canUnitFireAfterMove(gerArtSpec)).toBe(false);
    expect(canUnitFireAfterMove(allArtSpec)).toBe(false);
    expect(selectBestWeapon(gerArtSpec, gerArt.ammo, 'soft', 2, false)).toBe(0);
    expect(selectBestWeapon(gerArtSpec, gerArt.ammo, 'soft', 2, true)).toBeNull();

    const movedState = {
      ...gs,
      units: gs.units.map((u) => (u.uid === gerArt.uid ? { ...u, hasMoved: true } : u)),
    };
    const movedArt = movedState.units[0]!;
    expect(resolveCombat(movedState, movedArt, allArt, () => 0.5)).toBeNull();
    expect(attackUnit(movedState, movedArt.uid, allArt.uid, () => 0.5)).toBeNull();
  });

  it('grants XP, ranks up, and deducts ammo on combat resolution', () => {
    const gs = createScenarioState(
      makeScenario(
        [
          { specId: 'ger_pz3', col: 1, row: 1, xp: 45 },
          { specId: 'all_inf', col: 2, row: 1, hp: 5 },
        ],
        ['....', '....', '....']
      )
    );
    const res = resolveCombat(gs, gs.units[0]!, gs.units[1]!, () => 0.5)!;
    expect(res.result.attackerXpGained).toBeGreaterThanOrEqual(10);
    expect(res.result.attackerRankedUp).toBe(true);
    expect(getUnitRank(res.nextState.units[0]!.xp)).toBeGreaterThanOrEqual(1);
    expect(res.nextState.units[0]!.ammo[0]).toBe(5);
  });

  it('evolves a veteran unit on a friendly factory', () => {
    const gs = createScenarioState(
      makeScenario(
        [{ specId: 'ger_pz2', col: 1, row: 1, xp: 60, hp: 6 }],
        ['...', '.F.', '...'],
        [{ col: 1, row: 1, owner: 'germany' }]
      )
    );
    const unit = gs.units[0]!;
    expect(canEvolveUnit(gs, unit)).toBe(true);
    const evolved = evolveUnit(gs, unit.uid);
    expect(evolved.units[0]!.specId).toBe('ger_pz3');
    expect(evolved.units[0]!.hp).toBe(10);
    expect(evolved.funds.germany).toBe(750);
  });

  it('applies weather and day/dusk/night modifiers consistently across forecast, combat, vision, and turn cycle', async () => {
    const { getEnvironmentAttackModifier, getTimeOfDayForTurn, nextWeather } = await import(
      '@/engine/environment'
    );
    const { endTurn } = await import('@/engine/gameState');
    const { computeVisibleHexes } = await import('@/engine/visibility');
    const { hexKey } = await import('@/engine/hex');

    // Pure modifier checks
    expect(getEnvironmentAttackModifier('air', false, 'rain', 'day')).toBe(0.85);
    expect(getEnvironmentAttackModifier('air', false, 'snow', 'day')).toBe(0.7);
    expect(getEnvironmentAttackModifier('air', false, 'clear', 'dusk')).toBe(0.9);
    expect(getEnvironmentAttackModifier('air', false, 'clear', 'night')).toBe(0.75);
    expect(getEnvironmentAttackModifier('land', true, 'clear', 'dusk')).toBe(0.9);
    expect(getEnvironmentAttackModifier('land', true, 'clear', 'night')).toBe(0.8);
    expect(getEnvironmentAttackModifier('land', true, 'snow', 'day')).toBe(0.9);
    expect(getEnvironmentAttackModifier('land', false, 'clear', 'night')).toBe(0.9);

    // Air strike damage drops in snow and night, matching forecastCombat & resolveCombat
    const airBase = createScenarioState(
      makeScenario(
        [
          { specId: 'ger_ju87', col: 1, row: 1 },
          { specId: 'all_inf', col: 2, row: 1 },
        ],
        ['....', '....', '....']
      )
    );
    const airSnowNight = { ...airBase, weather: 'snow' as const, timeOfDay: 'night' as const };
    const fcClear = forecastCombat(airBase, airBase.units[0]!, airBase.units[1]!)!;
    const fcSnowNight = forecastCombat(airSnowNight, airSnowNight.units[0]!, airSnowNight.units[1]!)!;
    expect(fcSnowNight.expectedAttackerDmg).toBeLessThan(fcClear.expectedAttackerDmg);
    const resSnowNight = resolveCombat(airSnowNight, airSnowNight.units[0]!, airSnowNight.units[1]!, () => 0.5)!;
    expect(resSnowNight.result.attackerDamageDealt).toBe(fcSnowNight.expectedAttackerDmg);

    // Artillery damage drops at dusk/night/snow
    const artBase = createScenarioState(
      makeScenario(
        [
          { specId: 'ger_art', col: 0, row: 1 },
          { specId: 'all_inf', col: 2, row: 1 },
        ],
        ['....', '....', '....']
      )
    );
    const artNightSnow = { ...artBase, weather: 'snow' as const, timeOfDay: 'night' as const };
    const fcArtClear = forecastCombat(artBase, artBase.units[0]!, artBase.units[1]!)!;
    const fcArtNightSnow = forecastCombat(artNightSnow, artNightSnow.units[0]!, artNightSnow.units[1]!)!;
    expect(fcArtNightSnow.expectedAttackerDmg).toBeLessThan(fcArtClear.expectedAttackerDmg);

    // Vision shrinks in snow and night (ger_pz2 base vision=4 -> clear/day=4, snow/day=3, clear/night=3, snow/night=2)
    const visBase = createScenarioState(
      makeScenario([{ specId: 'ger_pz2', col: 0, row: 1 }], ['......', '......', '......'])
    );
    expect(computeVisibleHexes(visBase, 'germany').has(hexKey(4, 1))).toBe(true);
    expect(computeVisibleHexes({ ...visBase, weather: 'snow' }, 'germany').has(hexKey(4, 1))).toBe(false);
    expect(computeVisibleHexes({ ...visBase, weather: 'snow' }, 'germany').has(hexKey(3, 1))).toBe(true);
    expect(computeVisibleHexes({ ...visBase, timeOfDay: 'night' }, 'germany').has(hexKey(4, 1))).toBe(false);
    expect(
      computeVisibleHexes({ ...visBase, weather: 'snow', timeOfDay: 'night' }, 'germany').has(hexKey(3, 1))
    ).toBe(false);
    expect(
      computeVisibleHexes({ ...visBase, weather: 'snow', timeOfDay: 'night' }, 'germany').has(hexKey(2, 1))
    ).toBe(true);

    // Weather transitions include snow
    expect(nextWeather('clear', 0.99)).toBe('snow');
    expect(nextWeather('snow', 0.7)).toBe('snow');
    expect(nextWeather('snow', 0.1)).toBe('cloudy');

    // Time-of-day cycle: T1 day -> T2 day -> T3 dusk -> T4 night -> T5 day
    expect(getTimeOfDayForTurn(1)).toBe('day');
    expect(getTimeOfDayForTurn(2)).toBe('day');
    expect(getTimeOfDayForTurn(3)).toBe('dusk');
    expect(getTimeOfDayForTurn(4)).toBe('night');
    expect(getTimeOfDayForTurn(5)).toBe('day');

    let cycleGs = createScenarioState(
      makeScenario(
        [
          { specId: 'ger_inf', col: 0, row: 0 },
          { specId: 'all_inf', col: 2, row: 0 },
        ],
        ['H.H', '...', '...'],
        [
          { col: 0, row: 0, owner: 'germany' },
          { col: 2, row: 0, owner: 'allies' },
        ]
      )
    );
    expect(cycleGs.timeOfDay).toBe('day');
    // T1 -> T2
    cycleGs = endTurn(endTurn(cycleGs, () => 0.1), () => 0.1);
    expect(cycleGs.turn).toBe(2);
    expect(cycleGs.timeOfDay).toBe('day');
    // T2 -> T3 (dusk)
    cycleGs = endTurn(endTurn(cycleGs, () => 0.1), () => 0.1);
    expect(cycleGs.turn).toBe(3);
    expect(cycleGs.timeOfDay).toBe('dusk');
    expect(cycleGs.log.some((e) => e.text.includes('時間帯が「夕」に移行'))).toBe(true);
    // T3 -> T4 (night + snow weather)
    cycleGs = endTurn(endTurn(cycleGs, () => 0.99), () => 0.99);
    expect(cycleGs.turn).toBe(4);
    expect(cycleGs.timeOfDay).toBe('night');
    expect(cycleGs.weather).toBe('snow');
    expect(cycleGs.log.some((e) => e.text.includes('時間帯が「夜」に移行'))).toBe(true);
    expect(cycleGs.log.some((e) => e.text.includes('天候が「雪天(積雪)」に変化'))).toBe(true);
    // T4 -> T5 (day)
    cycleGs = endTurn(endTurn(cycleGs, () => 0.1), () => 0.1);
    expect(cycleGs.turn).toBe(5);
    expect(cycleGs.timeOfDay).toBe('day');
  });
});
