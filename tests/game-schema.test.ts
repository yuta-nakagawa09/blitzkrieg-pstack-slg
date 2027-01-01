import { describe, expect, it } from 'vitest';
import { SCENARIO_1 } from '@/data/scenario1';
import { TERRAINS } from '@/data/terrains';
import { UNITS } from '@/data/units';
import { validateGameData } from '@/lib/game-schema';

describe('validateGameData structural invariants', () => {
  it('passes for real terrains, units, and all 4 scenarios', () => {
    const summary = validateGameData();
    expect(summary.status).toBe('ok');
    expect(summary.terrainsCount).toBe(10);
    expect(summary.unitSpecsCount).toBe(18);
    expect(summary.scenariosCount).toBe(4);
    expect(summary.totalUnitsPlaced).toBe(17 + 19 + 19 + 20);
  });

  it('rejects overlapping unit placements', () => {
    const bad = {
      ...SCENARIO_1,
      units: [
        { specId: 'ger_inf', col: 5, row: 5 },
        { specId: 'ger_pz2', col: 5, row: 5 },
      ],
    };
    expect(() => validateGameData(TERRAINS, UNITS, [bad])).toThrow(/overlapping units/);
  });

  it('rejects invalid evolveTo references', () => {
    const badUnits = {
      ...UNITS,
      ger_pz2: {
        ...UNITS['ger_pz2']!,
        evolveTo: 'does_not_exist',
      },
    };
    expect(() => validateGameData(TERRAINS, badUnits, [SCENARIO_1])).toThrow(/evolveTo/);
  });

  it('rejects land units placed on impassable river terrain', () => {
    const bad = {
      ...SCENARIO_1,
      units: [{ specId: 'ger_pz2', col: 7, row: 0 }],
    };
    expect(() => validateGameData(TERRAINS, UNITS, [bad])).toThrow(/impassable terrain/);
  });

  it('rejects long-range units (maxRange > 1) that allow moving and firing', () => {
    const badUnits = {
      ...UNITS,
      ger_art: {
        ...UNITS['ger_art']!,
        canMoveAndFire: true,
      },
    };
    expect(() => validateGameData(TERRAINS, badUnits, [SCENARIO_1])).toThrow(
      /long-range units \(maxRange > 1\) must have canMoveAndFire: false/
    );
  });
});
