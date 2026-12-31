import { describe, expect, it } from 'vitest';
import {
  canAttackTarget,
  forecastCombat,
  getUnitRank,
  resolveCombat,
} from '@/engine/combat';
import { canEvolveUnit, createScenarioState, evolveUnit } from '@/engine/gameState';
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
});
