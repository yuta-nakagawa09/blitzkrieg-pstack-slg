import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { UnitInfoCard } from '@/components/UnitInfoCard';
import { SCENARIO_1 } from '@/data/scenario1';
import { TERRAINS } from '@/data/terrains';
import { UNITS } from '@/data/units';
import {
  airdropUnit,
  attackUnit,
  countUnactedUnits,
  createScenarioState,
  endTurn,
  getAirdropHexes,
  getCargoUnits,
  getUnloadableHexes,
  loadUnit,
  moveUnit,
  undoLastMove,
  unloadUnit,
} from '@/engine/gameState';
import { computeLoadableTransports, getUnitAt } from '@/engine/movement';
import type { ScenarioDef } from '@/engine/types';
import { validateGameData } from '@/lib/game-schema';

function makeTransportScenario(
  tileRows: string[],
  units: ScenarioDef['units'],
  owners: ScenarioDef['owners'] = [
    { col: 0, row: 0, owner: 'germany' },
    { col: tileRows[0]!.length - 1, row: 0, owner: 'allies' },
  ]
): ScenarioDef {
  return {
    id: 'transport_test',
    name: 'Transport Test',
    subtitle: '',
    description: '',
    width: tileRows[0]!.length,
    height: tileRows.length,
    maxTurns: 10,
    majorVictoryTurn: 5,
    initialWeather: 'clear',
    initialTimeOfDay: 'day',
    initialFunds: { germany: 2000, allies: 2000 },
    defaultTerrain: 'plain',
    tileRows,
    owners,
    units,
  };
}

describe('Phase 4-2 transport embark, disembark, airdrop, and cargo cascade', () => {
  it('supports Sd.Kfz.251 embark -> move -> undo -> unload with capacity and category checks', () => {
    let gs = createScenarioState(
      makeTransportScenario(
        ['H.......H', '.........', '.........'],
        [
          { specId: 'ger_inf', col: 1, row: 1 },
          { specId: 'ger_sdkfz251', col: 2, row: 1 },
          { specId: 'ger_art', col: 2, row: 0 },
          { specId: 'ger_pz3', col: 3, row: 1 },
        ]
      )
    );
    const inf = gs.units.find((u) => u.specId === 'ger_inf')!;
    const ht = gs.units.find((u) => u.specId === 'ger_sdkfz251')!;
    const art = gs.units.find((u) => u.specId === 'ger_art')!;
    const pz3 = gs.units.find((u) => u.specId === 'ger_pz3')!;

    // Armor cannot board Sd.Kfz.251
    expect(computeLoadableTransports(gs, pz3).has(ht.uid)).toBe(false);
    expect(loadUnit(gs, pz3.uid, ht.uid)).toBe(gs);
    // Artillery can board when empty
    expect(computeLoadableTransports(gs, art).has(ht.uid)).toBe(true);

    // Infantry boards Sd.Kfz.251
    gs = loadUnit(gs, inf.uid, ht.uid);
    const loadedHt = gs.units.find((u) => u.uid === ht.uid)!;
    const carriedInf = gs.units.find((u) => u.uid === inf.uid)!;
    expect(loadedHt.cargoUids).toEqual([inf.uid]);
    expect(carriedInf.carriedBy).toBe(ht.uid);
    expect(carriedInf.hasActed).toBe(true);
    expect(loadedHt.hasActed).toBe(false);
    // 1 unit = 1 hex maintained
    expect(getUnitAt(gs, ht.col, ht.row)?.uid).toBe(ht.uid);
    // Carried unit excluded from unacted total
    expect(countUnactedUnits(gs, 'germany').total).toBe(3);

    // Full transport rejects second unit
    expect(computeLoadableTransports(gs, art).has(ht.uid)).toBe(false);
    expect(loadUnit(gs, art.uid, ht.uid)).toBe(gs);

    // Move transport -> cargo coords sync; undoLastMove restores cargo coords
    gs = moveUnit(gs, ht.uid, 5, 1);
    expect(gs.units.find((u) => u.uid === inf.uid)).toMatchObject({ col: 5, row: 1, carriedBy: ht.uid });
    gs = undoLastMove(gs);
    expect(gs.units.find((u) => u.uid === inf.uid)).toMatchObject({ col: 2, row: 1, carriedBy: ht.uid });

    // Move forward and unload infantry to adjacent plain (6,1)
    gs = moveUnit(gs, ht.uid, 5, 1);
    const unloadHexes = getUnloadableHexes(gs, gs.units.find((u) => u.uid === ht.uid)!, inf.uid);
    expect(unloadHexes.some((h) => h.col === 6 && h.row === 1)).toBe(true);
    gs = unloadUnit(gs, ht.uid, inf.uid, 6, 1);
    expect(gs.units.find((u) => u.uid === inf.uid)).toMatchObject({
      col: 6,
      row: 1,
      carriedBy: null,
      hasActed: true,
    });
    expect(gs.units.find((u) => u.uid === ht.uid)).toMatchObject({
      cargoUids: [],
      hasActed: true,
    });
  });

  it('supports capacity-2 transport ship boarding at coast/port, sailing, and amphibious landing', () => {
    let gs = createScenarioState(
      makeTransportScenario(
        ['H.s~~~s.H', '~~s~R~s..', '~~P~~~s..'],
        [
          { specId: 'ger_inf', col: 1, row: 0 },
          { specId: 'ger_pz3', col: 2, row: 2 },
          { specId: 'ger_transport_ship', col: 2, row: 0 },
          { specId: 'all_inf', col: 7, row: 0 },
        ],
        [
          { col: 0, row: 0, owner: 'germany' },
          { col: 2, row: 2, owner: 'germany' },
          { col: 8, row: 0, owner: 'allies' },
        ]
      )
    );
    const inf = gs.units.find((u) => u.specId === 'ger_inf')!;
    const pz3 = gs.units.find((u) => u.specId === 'ger_pz3')!;
    const ship = gs.units.find((u) => u.specId === 'ger_transport_ship')!;

    // Reject boarding in open sea
    const openSeaState = {
      ...gs,
      units: gs.units.map((u) => (u.uid === ship.uid ? { ...u, col: 3, row: 0 } : u)),
    };
    expect(loadUnit(openSeaState, inf.uid, ship.uid)).toBe(openSeaState);

    // Load both infantry and tank at coast (2,0)
    gs = loadUnit(gs, inf.uid, ship.uid);
    gs = loadUnit(gs, pz3.uid, ship.uid);
    expect(getCargoUnits(gs, ship.uid)).toHaveLength(2);

    // Sail across sea to enemy coast (6,1) (even col 6, neighbors: (5,0),(5,1) sea, (7,0) occupied, (6,0)/(6,2) coast, (7,1) plain)
    gs = moveUnit(gs, ship.uid, 6, 1);
    const sailedShip = gs.units.find((u) => u.uid === ship.uid)!;
    const unloadHexes = getUnloadableHexes(gs, sailedShip, inf.uid);
    // Sea (5,0)/(5,1) and occupied (7,0) must be rejected
    expect(unloadHexes.some((h) => h.col === 5 && h.row === 0)).toBe(false);
    expect(unloadHexes.some((h) => h.col === 5 && h.row === 1)).toBe(false);
    expect(unloadHexes.some((h) => h.col === 7 && h.row === 0)).toBe(false);
    expect(unloadHexes.some((h) => h.col === 6 && h.row === 0)).toBe(true);
    expect(unloadHexes.some((h) => h.col === 7 && h.row === 1)).toBe(true);

    // Unload into sea rejected
    expect(unloadUnit(gs, ship.uid, inf.uid, 5, 0)).toBe(gs);

    // Unload both passengers onto coast/land hexes in the same turn
    gs = unloadUnit(gs, ship.uid, inf.uid, 6, 0);
    expect(gs.units.find((u) => u.uid === ship.uid)?.hasActed).toBe(false);
    gs = unloadUnit(gs, ship.uid, pz3.uid, 7, 1);
    expect(gs.units.find((u) => u.uid === ship.uid)?.cargoUids).toEqual([]);
    expect(gs.units.find((u) => u.uid === ship.uid)?.hasActed).toBe(true);
    expect(gs.units.find((u) => u.uid === inf.uid)).toMatchObject({ col: 6, row: 0, carriedBy: null });
    expect(gs.units.find((u) => u.uid === pz3.uid)).toMatchObject({ col: 7, row: 1, carriedBy: null });
  });

  it('supports Ju 52 airport boarding and paratroop airdrop while rejecting invalid drop terrain', () => {
    let gs = createScenarioState(
      makeTransportScenario(
        ['HA...~R.H', '....w....'],
        [
          { specId: 'ger_ju52', col: 1, row: 0 },
          { specId: 'ger_inf', col: 2, row: 0 },
          { specId: 'ger_art', col: 4, row: 0 },
        ],
        [
          { col: 0, row: 0, owner: 'germany' },
          { col: 1, row: 0, owner: 'germany' },
          { col: 8, row: 0, owner: 'allies' },
        ]
      )
    );
    const ju52 = gs.units.find((u) => u.specId === 'ger_ju52')!;
    const inf = gs.units.find((u) => u.specId === 'ger_inf')!;
    const art = gs.units.find((u) => u.specId === 'ger_art')!;

    // Artillery cannot board Ju 52
    expect(loadUnit(gs, art.uid, ju52.uid)).toBe(gs);

    // Mid-air boarding rejected
    const midAir = {
      ...gs,
      units: gs.units.map((u) => (u.uid === ju52.uid ? { ...u, col: 2, row: 1 } : u)),
    };
    expect(loadUnit(midAir, inf.uid, ju52.uid)).toBe(midAir);

    // Board at friendly airport (1,0)
    gs = loadUnit(gs, inf.uid, ju52.uid);
    // Fly to odd col (5,0): neighbors (4,0) occupied art, (4,1) river, (6,0) reef, (5,1)/(6,1) plain
    gs = moveUnit(gs, ju52.uid, 5, 0);
    const movedJu = gs.units.find((u) => u.uid === ju52.uid)!;
    // Normal unload blocked off-airport
    expect(getUnloadableHexes(gs, movedJu, inf.uid)).toEqual([]);

    const dropHexes = getAirdropHexes(gs, movedJu, inf.uid);
    expect(dropHexes.some((h) => h.col === 4 && h.row === 1)).toBe(false); // river
    expect(dropHexes.some((h) => h.col === 6 && h.row === 0)).toBe(false); // reef
    expect(dropHexes.some((h) => h.col === 4 && h.row === 0)).toBe(false); // occupied
    expect(dropHexes.some((h) => h.col === 5 && h.row === 1)).toBe(true); // plain

    // Occupied hex (4,0) and reef (6,0) rejected
    expect(airdropUnit(gs, ju52.uid, inf.uid, 4, 0)).toBe(gs);
    expect(airdropUnit(gs, ju52.uid, inf.uid, 6, 0)).toBe(gs);

    gs = airdropUnit(gs, ju52.uid, inf.uid, 5, 1);
    expect(gs.units.find((u) => u.uid === inf.uid)).toMatchObject({ col: 5, row: 1, carriedBy: null, hasActed: true });
    expect(gs.units.find((u) => u.uid === ju52.uid)).toMatchObject({ cargoUids: [], hasActed: true });
    expect(gs.log.some((e) => e.text.includes('【空挺降下】'))).toBe(true);
  });

  it('cascades cargo loss on transport combat destruction and mid-air fuel crash', () => {
    // Combat destruction cascade
    let gs = createScenarioState(
      makeTransportScenario(
        ['H...H', '.....'],
        [
          { specId: 'ger_pz4', col: 1, row: 0 },
          { specId: 'all_bren', col: 2, row: 0, hp: 1 },
          { specId: 'all_inf', col: 3, row: 0 },
        ]
      )
    );
    const pz4 = gs.units.find((u) => u.specId === 'ger_pz4')!;
    const bren = gs.units.find((u) => u.specId === 'all_bren')!;
    const allInf = gs.units.find((u) => u.specId === 'all_inf')!;
    // Load Allied infantry inside carrier
    gs = { ...gs, activeFaction: 'allies' };
    gs = loadUnit(gs, allInf.uid, bren.uid);
    gs = { ...gs, activeFaction: 'germany' };

    const atk = attackUnit(gs, pz4.uid, bren.uid, () => 0.5)!;
    expect(atk.result.defenderDestroyed).toBe(true);
    expect(atk.result.defenderCargoLost).toBe(1);
    expect(atk.nextState.units.some((u) => u.uid === bren.uid)).toBe(false);
    expect(atk.nextState.units.some((u) => u.uid === allInf.uid)).toBe(false);
    expect(atk.nextState.stats.unitsDestroyed.germany).toBe(2);
    expect(atk.nextState.stats.unitsLost.allies).toBe(2);
    expect(atk.nextState.log.some((e) => e.text.includes('搭載1部隊も喪失'))).toBe(true);

    // Mid-air fuel crash cascade for loaded Ju 52
    let airGs = createScenarioState(
      makeTransportScenario(
        ['HA...H', '......'],
        [
          { specId: 'ger_ju52', col: 1, row: 0 },
          { specId: 'ger_inf', col: 2, row: 0 },
          { specId: 'all_inf', col: 4, row: 1 },
        ],
        [
          { col: 0, row: 0, owner: 'germany' },
          { col: 1, row: 0, owner: 'germany' },
          { col: 5, row: 0, owner: 'allies' },
        ]
      )
    );
    const ju52 = airGs.units.find((u) => u.specId === 'ger_ju52')!;
    const inf = airGs.units.find((u) => u.specId === 'ger_inf')!;
    airGs = loadUnit(airGs, inf.uid, ju52.uid);
    airGs = {
      ...airGs,
      units: airGs.units.map((u) => (u.uid === ju52.uid ? { ...u, col: 3, row: 0, fuel: 1 } : u)),
    };
    airGs = endTurn(airGs, () => 0.1);
    airGs = endTurn(airGs, () => 0.1);
    expect(airGs.units.some((u) => u.uid === ju52.uid)).toBe(false);
    expect(airGs.units.some((u) => u.uid === inf.uid)).toBe(false);
    expect(airGs.stats.unitsLost.germany).toBe(2);
    expect(airGs.log.some((e) => e.text.includes('墜落に伴い搭載1部隊も喪失'))).toBe(true);
  });

  it('renders cargo details in UnitInfoCard and enforces transport Zod schema invariants', () => {
    let gs = createScenarioState(
      makeTransportScenario(
        ['H...H', '.....'],
        [
          { specId: 'ger_sdkfz251', col: 1, row: 0 },
          { specId: 'ger_inf', col: 2, row: 0 },
        ]
      )
    );
    const ht = gs.units.find((u) => u.specId === 'ger_sdkfz251')!;
    const inf = gs.units.find((u) => u.specId === 'ger_inf')!;
    gs = loadUnit(gs, inf.uid, ht.uid);

    const html = renderToStaticMarkup(
      React.createElement(UnitInfoCard, {
        state: gs,
        unit: gs.units.find((u) => u.uid === ht.uid)!,
        title: '選択部隊',
      })
    );
    expect(html).toContain('輸送(定員1)');
    expect(html).toContain('搭載部隊 (1/1)');
    expect(html).toContain('国防軍歩兵');

    // Nested transport disallowed
    const nestedBad = {
      ...UNITS,
      ger_sdkfz251: {
        ...UNITS['ger_sdkfz251']!,
        transportAllowedCategories: ['infantry', 'transport'] as const as ['infantry', 'transport'],
      },
    };
    expect(() => validateGameData(TERRAINS, nestedBad, [SCENARIO_1])).toThrow(/without transport/);

    // canAirdrop on non-air unit disallowed
    const groundAirdropBad = {
      ...UNITS,
      ger_sdkfz251: {
        ...UNITS['ger_sdkfz251']!,
        canAirdrop: true,
      },
    };
    expect(() => validateGameData(TERRAINS, groundAirdropBad, [SCENARIO_1])).toThrow(/canAirdrop requires domain air/);
  });
});
