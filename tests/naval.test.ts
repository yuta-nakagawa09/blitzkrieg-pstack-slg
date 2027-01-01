import { describe, expect, it } from 'vitest';
import { planNextAiAction } from '@/ai/tacticalAi';
import { SCENARIO_NORWAY } from '@/data/scenarios/norway1940';
import { TERRAINS } from '@/data/terrains';
import { getUnitSpec } from '@/data/units';
import { canUnitFireAfterMove, getAttackableTargets } from '@/engine/combat';
import {
  attackUnit,
  canProduceAtTile,
  captureTile,
  createScenarioState,
  endTurn,
  getAirReturnStatus,
  isHomeProductionFacility,
  moveUnit,
  produceUnit,
  waitUnit,
} from '@/engine/gameState';
import { hexKey } from '@/engine/hex';
import { computeReachableHexes, getMoveCost, getTileAt } from '@/engine/movement';
import type { ScenarioDef } from '@/engine/types';
import { isUnitVisible } from '@/engine/visibility';
import { validateGameData } from '@/lib/game-schema';

function makeNavalScenario(
  tileRows: string[],
  units: ScenarioDef['units'],
  owners: ScenarioDef['owners'] = [
    { col: 0, row: 0, owner: 'germany' },
    { col: tileRows[0]!.length - 1, row: 0, owner: 'allies' },
  ]
): ScenarioDef {
  return {
    id: 'naval_test',
    name: 'Naval Test',
    subtitle: '',
    description: '',
    width: tileRows[0]!.length,
    height: tileRows.length,
    maxTurns: 10,
    majorVictoryTurn: 5,
    initialWeather: 'clear',
    initialTimeOfDay: 'day',
    initialFunds: { germany: 3000, allies: 3000 },
    defaultTerrain: 'sea',
    tileRows,
    owners,
    units,
  };
}

describe('Phase 4-1 naval warfare, ports, stealth, and carriers', () => {
  it('enforces home-only port production, cross-domain rejection, and captured port resupply-only', () => {
    let gs = createScenarioState(SCENARIO_NORWAY);
    const gerHomePort = getTileAt(gs, 3, 8)!;
    const neutralPort = getTileAt(gs, 10, 5)!;
    const alliesHomePort = getTileAt(gs, 11, 9)!;

    expect(gerHomePort.terrain).toBe('port');
    expect(TERRAINS.port.producesDomain).toBe('sea');
    expect(TERRAINS.port.capturable).toBe(true);
    expect(isHomeProductionFacility(gerHomePort, 'germany')).toBe(true);
    expect(isHomeProductionFacility(neutralPort, 'germany')).toBe(false);
    expect(isHomeProductionFacility(alliesHomePort, 'germany')).toBe(false);

    // Cross-domain production rejected at German home port
    gs = { ...gs, funds: { germany: 3000, allies: 3000 } };
    expect(produceUnit(gs, 'ger_inf', 3, 8)).toBe(gs);
    expect(produceUnit(gs, 'ger_bf109', 3, 8)).toBe(gs);

    // Sea production succeeds at empty German home port (3,8) for all 5 German ships
    for (const specId of ['ger_dd', 'ger_ca', 'ger_bb', 'ger_sub', 'ger_cv'] as const) {
      const produced = produceUnit({ ...gs, funds: { germany: 3000, allies: 3000 } }, specId, 3, 8);
      expect(produced.units.some((u) => u.specId === specId && u.col === 3 && u.row === 8)).toBe(true);
    }

    // Capture neutral port (10,5) with German infantry -> resupply-only
    const inf = gs.units.find((u) => u.specId === 'ger_inf')!;
    let capGs = {
      ...gs,
      units: gs.units.map((u) =>
        u.uid === inf.uid ? { ...u, col: 10, row: 5, hp: 10, hasMoved: false, hasActed: false } : u
      ),
    };
    capGs = captureTile(capGs, inf.uid);
    capGs = endTurn(capGs, () => 0.1);
    capGs = endTurn(capGs, () => 0.1);
    capGs = captureTile(capGs, inf.uid);

    const capturedPort = getTileAt(capGs, 10, 5)!;
    expect(capturedPort.owner).toBe('germany');
    expect(capturedPort.initialOwner).toBeNull();
    expect(isHomeProductionFacility(capturedPort, 'germany')).toBe(false);
    expect(canProduceAtTile(capGs, capturedPort, 'germany')).toBe(false);

    // Dock a damaged, low-fuel German ship on captured neutral port (10,5) -> still repairs & refuels
    const dd = capGs.units.find((u) => u.specId === 'ger_dd')!;
    let repairGs = {
      ...capGs,
      units: capGs.units.map((u) => {
        if (u.uid === inf.uid) return { ...u, col: 11, row: 5 };
        if (u.uid === dd.uid) return { ...u, col: 10, row: 5, hp: 6, fuel: 10, ammo: [1, 0] };
        return u;
      }),
    };
    // Empty captured port blocks production
    expect(canProduceAtTile(repairGs, getTileAt(repairGs, 10, 5)!, 'germany')).toBe(false);
    expect(produceUnit(repairGs, 'ger_dd', 10, 5)).toBe(repairGs);

    repairGs = endTurn(repairGs, () => 0.1);
    repairGs = endTurn(repairGs, () => 0.1);
    const repairedDd = repairGs.units.find((u) => u.uid === dd.uid)!;
    expect(repairedDd.hp).toBe(8);
    expect(repairedDd.fuel).toBe(getUnitSpec('ger_dd').maxFuel);
    expect(repairedDd.ammo).toEqual([8, 4]);

    // Captured enemy home port (11,9) also blocks German production
    const seizedEnemyPort = {
      ...gs,
      tiles: gs.tiles.map((t) =>
        t.col === 11 && t.row === 9 ? { ...t, owner: 'germany' as const } : t
      ),
    };
    expect(canProduceAtTile(seizedEnemyPort, getTileAt(seizedEnemyPort, 11, 9)!, 'germany')).toBe(false);
    expect(produceUnit(seizedEnemyPort, 'ger_dd', 11, 9)).toBe(seizedEnemyPort);

    // AI produces at empty Allies home port (11,9), NOT at captured neutral/enemy ports
    const aiHomePortReady = {
      ...gs,
      activeFaction: 'allies' as const,
      funds: { germany: 1000, allies: 2000 },
      units: [
        ...gs.units.map((u) => (u.faction === 'allies' ? { ...u, hasActed: true } : u)),
        // Block Allies factory (13,8) and airports (15,6), (15,10) so AI must choose empty home port (11,9)
        { uid: 'blkf', specId: 'all_inf', faction: 'allies' as const, col: 13, row: 8, hp: 10, fuel: 40, ammo: [10, 2], xp: 0, hasMoved: true, hasActed: true },
        { uid: 'blka1', specId: 'all_hurricane', faction: 'allies' as const, col: 15, row: 6, hp: 10, fuel: 60, ammo: [6, 8], xp: 0, hasMoved: true, hasActed: true },
        { uid: 'blka', specId: 'all_hurricane', faction: 'allies' as const, col: 15, row: 10, hp: 10, fuel: 60, ammo: [6, 8], xp: 0, hasMoved: true, hasActed: true },
      ],
    };
    const homeAction = planNextAiAction(aiHomePortReady);
    expect(homeAction.type).toBe('produce');
    if (homeAction.type === 'produce') {
      expect(homeAction.col).toBe(11);
      expect(homeAction.row).toBe(9);
      expect(getUnitSpec(homeAction.specId).domain).toBe('sea');
    }

    const aiCapturedOnly = {
      ...aiHomePortReady,
      tiles: aiHomePortReady.tiles.map((t) =>
        (t.col === 10 && t.row === 5) || (t.col === 3 && t.row === 8)
          ? { ...t, owner: 'allies' as const }
          : t
      ),
      units: [
        ...aiHomePortReady.units,
        // Block Allies home port (11,9) too
        { uid: 'blkp', specId: 'all_dd', faction: 'allies' as const, col: 11, row: 9, hp: 10, fuel: 50, ammo: [8, 4], xp: 0, hasMoved: true, hasActed: true },
      ],
    };
    expect(planNextAiAction(aiCapturedOnly).type).toBe('end_turn');
  });

  it('enforces naval and land terrain movement boundaries', () => {
    expect(getMoveCost('sea', 'naval', 'clear')).toBe(1);
    expect(getMoveCost('coast', 'naval', 'clear')).toBe(1);
    expect(getMoveCost('port', 'naval', 'clear')).toBe(1);
    expect(getMoveCost('reef', 'naval', 'clear')).toBe(2);
    expect(getMoveCost('plain', 'naval', 'clear')).toBe(Infinity);
    expect(getMoveCost('forest', 'naval', 'clear')).toBe(Infinity);
    expect(getMoveCost('river', 'naval', 'clear')).toBe(Infinity);
    expect(getMoveCost('city', 'naval', 'clear')).toBe(Infinity);
    expect(getMoveCost('factory', 'naval', 'clear')).toBe(Infinity);

    expect(getMoveCost('coast', 'foot', 'clear')).toBe(1.5);
    expect(getMoveCost('coast', 'tracked', 'clear')).toBe(2);
    expect(getMoveCost('port', 'foot', 'clear')).toBe(1);
    expect(getMoveCost('sea', 'foot', 'clear')).toBe(Infinity);
    expect(getMoveCost('reef', 'tracked', 'clear')).toBe(Infinity);

    const gs = createScenarioState(
      makeNavalScenario(['H~RsP.H'], [
        { specId: 'ger_dd', col: 1, row: 0 },
        { specId: 'ger_inf', col: 4, row: 0 },
      ])
    );
    const ddReach = computeReachableHexes(gs, gs.units[0]!);
    expect(ddReach.has(hexKey(2, 0))).toBe(true); // reef
    expect(ddReach.has(hexKey(3, 0))).toBe(true); // coast
    expect(ddReach.has(hexKey(5, 0))).toBe(false); // plain

    const infReach = computeReachableHexes(gs, gs.units[1]!);
    expect(infReach.has(hexKey(3, 0))).toBe(true); // coast
    expect(infReach.has(hexKey(2, 0))).toBe(false); // reef
    expect(infReach.has(hexKey(1, 0))).toBe(false); // sea
  });

  it('supports battleship indirect shore bombardment and prevents firing after moving', () => {
    const gs = createScenarioState(
      makeNavalScenario(
        ['H~~~s.H', '~~~~s..', '~~~~s..'],
        [
          { specId: 'ger_bb', col: 1, row: 1 },
          { specId: 'all_inf', col: 5, row: 1 }, // dist 4 (max range)
        ]
      )
    );
    const bb = gs.units[0]!;
    const target = gs.units[1]!;
    expect(canUnitFireAfterMove(getUnitSpec('ger_bb'))).toBe(false);

    const targetsBeforeMove = getAttackableTargets(gs, bb, false);
    expect(targetsBeforeMove.some((u) => u.uid === target.uid)).toBe(true);

    const atk = attackUnit(gs, bb.uid, target.uid, () => 0.5);
    expect(atk).not.toBeNull();
    expect(atk!.result.countered).toBe(false);
    expect(atk!.result.attackerDamageDealt).toBeGreaterThan(0);

    // After moving, battleship cannot attack and becomes acted (E)
    const moved = moveUnit(gs, bb.uid, 2, 1);
    const movedBb = moved.units.find((u) => u.uid === bb.uid)!;
    expect(movedBb.hasMoved).toBe(true);
    expect(movedBb.hasActed).toBe(true);
    expect(getAttackableTargets(moved, movedBb, true)).toHaveLength(0);
    expect(attackUnit(moved, bb.uid, target.uid, () => 0.5)).toBeNull();
  });

  it('conceals submarines under fog of war except adjacent units or destroyers within 2 hexes', () => {
    const base = createScenarioState(
      makeNavalScenario(
        ['H~~~~~~H', '~~~~~~~~', '~~~~~~~~'],
        [
          { specId: 'ger_ca', col: 2, row: 1 },
          { specId: 'all_sub', col: 4, row: 1 }, // dist 2 from ca
        ]
      ),
      true
    );
    const sub = base.units.find((u) => u.specId === 'all_sub')!;
    expect(isUnitVisible(base, sub, 'germany')).toBe(false);

    // Destroyer at dist 2 detects submarine
    const withDd = {
      ...base,
      units: [
        { ...base.units[0]!, specId: 'ger_dd' },
        sub,
      ],
    };
    expect(isUnitVisible(withDd, sub, 'germany')).toBe(true);

    // Non-ASW cruiser detects submarine when adjacent (dist 1)
    const adjacentCa = {
      ...base,
      units: [
        { ...base.units[0]!, col: 3, row: 1 },
        sub,
      ],
    };
    expect(isUnitVisible(adjacentCa, sub, 'germany')).toBe(true);

    // Reef conceals non-stealth ship beyond distance 2
    const reefState = createScenarioState(
      makeNavalScenario(
        ['H~~~~~RH', '~~~~~~R~', '~~~~~~~~'],
        [
          { specId: 'ger_ca', col: 3, row: 1 },
          { specId: 'all_ca', col: 6, row: 1 }, // dist 3 on reef
        ]
      ),
      true
    );
    expect(isUnitVisible(reefState, reefState.units[1]!, 'germany')).toBe(false);
  });

  it('resupplies, repairs, and prevents crash for aircraft adjacent to a friendly carrier', () => {
    let gs = createScenarioState(
      makeNavalScenario(
        ['H~~~~~~H', '~~~~~~~~', '~~~~~~~~'],
        [
          { specId: 'ger_cv', col: 3, row: 1 },
          { specId: 'ger_bf109', col: 4, row: 1, hp: 6 },
          { specId: 'all_dd', col: 6, row: 1 },
        ]
      )
    );
    const fighter = gs.units.find((u) => u.specId === 'ger_bf109')!;
    gs = {
      ...gs,
      units: gs.units.map((u) =>
        u.uid === fighter.uid ? { ...u, fuel: 1, ammo: [0] } : u
      ),
    };

    const status = getAirReturnStatus(gs, gs.units.find((u) => u.uid === fighter.uid)!);
    expect(status?.onFriendlyCarrier).toBe(true);
    expect(status?.returnSource).toBe('carrier');
    expect(status?.warning).toBe(false);
    expect(status?.critical).toBe(false);

    // Distant fighter without airports sees carrier as return target
    const distantState = {
      ...gs,
      units: gs.units.map((u) =>
        u.uid === fighter.uid ? { ...u, col: 6, row: 0, fuel: 10 } : u
      ),
    };
    const distantStatus = getAirReturnStatus(
      distantState,
      distantState.units.find((u) => u.uid === fighter.uid)!
    );
    expect(distantStatus?.returnSource).toBe('carrier');
    expect(distantStatus?.onFriendlyCarrier).toBe(false);

    // Turn cycle with fighter adjacent to carrier: no crash, full fuel/ammo, +2 HP, supply log
    gs = endTurn(gs, () => 0.1);
    gs = endTurn(gs, () => 0.1);
    const serviced = gs.units.find((u) => u.uid === fighter.uid)!;
    expect(serviced).toBeDefined();
    expect(serviced.hp).toBe(8);
    expect(serviced.fuel).toBe(getUnitSpec('ger_bf109').maxFuel);
    expect(serviced.ammo).toEqual([6]);
    expect(gs.log.some((e) => e.text.includes('空母が隣接航空機1部隊へ洋上補給・整備'))).toBe(true);
  });

  it('validates SCENARIO_NORWAY and runs a complete Allies AI Turn 1 cleanly', () => {
    const summary = validateGameData();
    expect(summary.status).toBe('ok');

    let gs = createScenarioState(SCENARIO_NORWAY);
    gs = endTurn(gs, () => 0.1);
    expect(gs.activeFaction).toBe('allies');

    let safety = 0;
    while (gs.activeFaction === 'allies' && gs.result === 'ongoing' && safety < 60) {
      safety += 1;
      const action = planNextAiAction(gs);
      if (action.type === 'end_turn') {
        gs = endTurn(gs, () => 0.1);
        break;
      }
      if (action.type === 'move_and_attack') {
        if (action.moveTo) gs = moveUnit(gs, action.uid, action.moveTo.col, action.moveTo.row);
        const res = attackUnit(gs, action.uid, action.targetUid, () => 0.5);
        gs = res ? res.nextState : waitUnit(gs, action.uid);
      } else if (action.type === 'move_and_capture') {
        if (action.moveTo) gs = moveUnit(gs, action.uid, action.moveTo.col, action.moveTo.row);
        gs = captureTile(gs, action.uid);
      } else if (action.type === 'move_and_wait') {
        gs = moveUnit(gs, action.uid, action.moveTo.col, action.moveTo.row);
        gs = waitUnit(gs, action.uid);
      } else if (action.type === 'produce') {
        const before = gs.units.length;
        gs = produceUnit(gs, action.specId, action.col, action.row);
        if (gs.units.length === before) gs = endTurn(gs, () => 0.1);
      } else if (action.type === 'wait') {
        gs = waitUnit(gs, action.uid);
      } else {
        gs = endTurn(gs, () => 0.1);
      }
    }

    expect(safety).toBeLessThan(60);
    expect(gs.activeFaction).toBe('germany');
    expect(gs.turn).toBe(2);
  });
});
