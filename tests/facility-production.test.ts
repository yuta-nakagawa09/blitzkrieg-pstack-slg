import { describe, expect, it } from 'vitest';
import { planNextAiAction } from '@/ai/tacticalAi';
import { SCENARIO_1 } from '@/data/scenario1';
import { TERRAINS } from '@/data/terrains';
import { UNITS } from '@/data/units';
import {
  canProduceAtTile,
  captureTile,
  createScenarioState,
  endTurn,
  isHomeProductionFacility,
  produceUnit,
} from '@/engine/gameState';
import { getTileAt } from '@/engine/movement';
import { validateGameData } from '@/lib/game-schema';

describe('home-only production facility rules', () => {
  it('allows production only at initially owned facilities and enforces domain matching', () => {
    let gs = createScenarioState(SCENARIO_1);
    const gerNorthAirport = getTileAt(gs, 0, 2)!;
    const gerSouthAirport = getTileAt(gs, 0, 10)!;
    const gerFactory = getTileAt(gs, 2, 3)!;

    expect(isHomeProductionFacility(gerNorthAirport, 'germany')).toBe(true);
    expect(isHomeProductionFacility(gerSouthAirport, 'germany')).toBe(true);
    expect(isHomeProductionFacility(gerFactory, 'germany')).toBe(true);

    // Cross-domain rejected
    expect(produceUnit(gs, 'ger_pz2', 0, 2)).toBe(gs);
    expect(produceUnit(gs, 'ger_bf109', 2, 3)).toBe(gs);

    // Valid production succeeds at empty home airport (0,10) and factory (2,3)
    gs = produceUnit(gs, 'ger_bf109', 0, 10);
    expect(gs.units.some((u) => u.specId === 'ger_bf109' && u.col === 0 && u.row === 10)).toBe(true);

    gs = { ...gs, funds: { ...gs.funds, germany: 1000 } };
    gs = produceUnit(gs, 'ger_inf', 2, 3);
    expect(gs.units.some((u) => u.specId === 'ger_inf' && u.col === 2 && u.row === 3)).toBe(true);
  });

  it('blocks production at captured neutral airport while still refueling, rearming, and repairing', () => {
    let gs = createScenarioState(SCENARIO_1);
    // Move German infantry onto neutral forward airport (6,2) and capture in 2 turns
    gs = {
      ...gs,
      units: gs.units.map((u) =>
        u.uid === 'u1' ? { ...u, col: 6, row: 2, hp: 10 } : u
      ),
    };
    gs = captureTile(gs, 'u1');
    gs = endTurn(gs, () => 0.1);
    gs = endTurn(gs, () => 0.1);
    gs = captureTile(gs, 'u1');

    const capturedAirport = getTileAt(gs, 6, 2)!;
    expect(capturedAirport.owner).toBe('germany');
    expect(capturedAirport.initialOwner).toBeNull();
    expect(isHomeProductionFacility(capturedAirport, 'germany')).toBe(false);
    expect(canProduceAtTile(gs, capturedAirport, 'germany')).toBe(false);

    // Move infantry off so the airport is empty and attempt production
    gs = {
      ...gs,
      units: gs.units.map((u) => (u.uid === 'u1' ? { ...u, col: 5, row: 2 } : u)),
      funds: { ...gs.funds, germany: 2000 },
    };
    expect(canProduceAtTile(gs, getTileAt(gs, 6, 2)!, 'germany')).toBe(false);
    expect(produceUnit(gs, 'ger_bf109', 6, 2)).toBe(gs);

    // Place a damaged, low-fuel German fighter on captured neutral airport (6,2) -> still repairs & refuels
    const bf109 = gs.units.find((u) => u.specId === 'ger_bf109')!;
    gs = {
      ...gs,
      units: gs.units.map((u) =>
        u.uid === bf109.uid ? { ...u, col: 6, row: 2, hp: 6, fuel: 10, ammo: [1] } : u
      ),
    };
    gs = endTurn(gs, () => 0.1);
    gs = endTurn(gs, () => 0.1);
    const repaired = gs.units.find((u) => u.uid === bf109.uid)!;
    expect(repaired.hp).toBe(8);
    expect(repaired.fuel).toBe(60);
    expect(repaired.ammo[0]).toBe(6);
  });

  it('blocks production at captured enemy airport or factory, and restores right on recapture', () => {
    const base = createScenarioState(SCENARIO_1);
    // Simulate Germany capturing Allies' initial airport (15,2) and factory (13,3)
    const capturedByGer = {
      ...base,
      funds: { ...base.funds, germany: 2000 },
      tiles: base.tiles.map((t) =>
        (t.col === 15 && t.row === 2) || (t.col === 13 && t.row === 3)
          ? { ...t, owner: 'germany' as const }
          : t
      ),
    };
    expect(canProduceAtTile(capturedByGer, getTileAt(capturedByGer, 15, 2)!, 'germany')).toBe(false);
    expect(canProduceAtTile(capturedByGer, getTileAt(capturedByGer, 13, 3)!, 'germany')).toBe(false);
    expect(produceUnit(capturedByGer, 'ger_bf109', 15, 2)).toBe(capturedByGer);
    expect(produceUnit(capturedByGer, 'ger_pz2', 13, 3)).toBe(capturedByGer);

    // Simulate Allies capturing Germany's initial south airport (0,10), then Germany recapturing it
    const capturedByAllies = {
      ...base,
      activeFaction: 'allies' as const,
      funds: { ...base.funds, allies: 2000 },
      tiles: base.tiles.map((t) =>
        t.col === 0 && t.row === 10 ? { ...t, owner: 'allies' as const } : t
      ),
    };
    expect(canProduceAtTile(capturedByAllies, getTileAt(capturedByAllies, 0, 10)!, 'allies')).toBe(false);
    expect(produceUnit(capturedByAllies, 'all_hurricane', 0, 10)).toBe(capturedByAllies);

    const recapturedByGer = {
      ...capturedByAllies,
      activeFaction: 'germany' as const,
      tiles: capturedByAllies.tiles.map((t) =>
        t.col === 0 && t.row === 10 ? { ...t, owner: 'germany' as const } : t
      ),
    };
    expect(canProduceAtTile(recapturedByGer, getTileAt(recapturedByGer, 0, 10)!, 'germany')).toBe(true);
  });

  it('prevents AI from producing at captured neutral or enemy facilities', () => {
    const base = createScenarioState(SCENARIO_1);
    // Mark all Allies units acted, block all Allies initial factories/airports with units,
    // and give Allies ownership of neutral airport (6,2) and Germany's factory (2,3)
    const blocked = {
      ...base,
      activeFaction: 'allies' as const,
      funds: { ...base.funds, allies: 2000 },
      tiles: base.tiles.map((t) =>
        (t.col === 6 && t.row === 2) || (t.col === 2 && t.row === 3)
          ? { ...t, owner: 'allies' as const }
          : t
      ),
      units: [
        ...base.units.map((u) =>
          u.faction === 'allies' ? { ...u, hasActed: true } : u
        ),
        // Occupy Allies initial facilities: (13,3), (13,9), (15,2), (15,10)
        { uid: 'blk1', specId: 'all_inf', faction: 'allies' as const, col: 13, row: 3, hp: 10, fuel: 40, ammo: [10, 2], xp: 0, hasMoved: true, hasActed: true },
        { uid: 'blk2', specId: 'all_inf', faction: 'allies' as const, col: 13, row: 9, hp: 10, fuel: 40, ammo: [10, 2], xp: 0, hasMoved: true, hasActed: true },
        { uid: 'blk3', specId: 'all_hurricane', faction: 'allies' as const, col: 15, row: 2, hp: 10, fuel: 60, ammo: [6], xp: 0, hasMoved: true, hasActed: true },
        { uid: 'blk4', specId: 'all_hurricane', faction: 'allies' as const, col: 15, row: 10, hp: 10, fuel: 60, ammo: [6], xp: 0, hasMoved: true, hasActed: true },
      ],
    };
    const action = planNextAiAction(blocked);
    expect(action.type).toBe('end_turn');
  });

  it('rejects non-capturable terrain with producesDomain in terrainSpecSchema', () => {
    const badTerrains = {
      ...TERRAINS,
      plain: {
        ...TERRAINS['plain'],
        producesDomain: 'land' as const,
        capturable: false,
      },
    };
    expect(() => validateGameData(badTerrains, UNITS, [SCENARIO_1])).toThrow(
      /production terrain must be capturable/
    );
  });
});
