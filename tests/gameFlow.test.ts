import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { planNextAiAction } from '@/ai/tacticalAi';
import { UnitInfoCard } from '@/components/UnitInfoCard';
import { SCENARIOS } from '@/data/scenarios';
import { getUnitSpec } from '@/data/units';
import {
  attackUnit,
  captureTile,
  createScenarioState,
  endTurn,
  getAirReturnStatus,
  getUnitLogisticsStatus,
  moveUnit,
  produceUnit,
  resupplyAdjacent,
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

  it('auto-resupplies adjacent friendly land units at turn start without consuming supply truck action or refilling air units', () => {
    const scenario: ScenarioDef = {
      id: 'auto_supply',
      name: 'Auto Supply Test',
      subtitle: '',
      description: '',
      width: 6,
      height: 4,
      maxTurns: 10,
      majorVictoryTurn: 5,
      initialWeather: 'clear',
      initialFunds: { germany: 1000, allies: 1000 },
      defaultTerrain: 'plain',
      tileRows: ['......', '.H...H', '......', '......'],
      owners: [
        { col: 1, row: 1, owner: 'germany' },
        { col: 5, row: 1, owner: 'allies' },
      ],
      units: [
        { specId: 'ger_supply', col: 2, row: 2, hp: 10 },
        { specId: 'ger_pz2', col: 3, row: 2, hp: 10 },
        { specId: 'ger_bf109', col: 2, row: 1, hp: 10 },
        { specId: 'all_inf', col: 5, row: 1, hp: 10 },
      ],
    };

    let gs = createScenarioState(scenario);
    gs = {
      ...gs,
      units: gs.units.map((u) => {
        if (u.specId === 'ger_pz2') return { ...u, fuel: 5, ammo: [1, 2] };
        if (u.specId === 'ger_bf109') return { ...u, fuel: 20, ammo: [1] };
        return u;
      }),
    };

    // End Germany turn -> Allies turn -> End Allies turn -> Germany Turn 2 start
    gs = endTurn(gs, () => 0.1);
    gs = endTurn(gs, () => 0.1);

    const tank = gs.units.find((u) => u.specId === 'ger_pz2')!;
    const tankSpec = getUnitSpec('ger_pz2');
    expect(tank.fuel).toBe(tankSpec.maxFuel);
    expect(tank.ammo).toEqual(tankSpec.weapons.map((w) => w.maxAmmo));

    // Aircraft must NOT be refilled by ground supply truck (only airborne upkeep -1 applies)
    const air = gs.units.find((u) => u.specId === 'ger_bf109')!;
    expect(air.fuel).toBe(19);
    expect(air.ammo).toEqual([1]);

    // Supply truck remains unacted and log records auto-resupply
    const truck = gs.units.find((u) => u.specId === 'ger_supply')!;
    expect(truck.hasActed).toBe(false);
    expect(gs.log.some((entry) => entry.kind === 'supply' && entry.text.includes('自動補給'))).toBe(true);
  });

  it('computes air return distance, warning/critical thresholds, and emits turn-start alert logs', () => {
    const scenario: ScenarioDef = {
      id: 'air_return',
      name: 'Air Return Test',
      subtitle: '',
      description: '',
      width: 12,
      height: 4,
      maxTurns: 10,
      majorVictoryTurn: 5,
      initialWeather: 'clear',
      initialFunds: { germany: 1000, allies: 1000 },
      defaultTerrain: 'plain',
      tileRows: ['............', 'HA.........H', '............', '............'],
      owners: [
        { col: 0, row: 1, owner: 'germany' },
        { col: 1, row: 1, owner: 'germany' },
        { col: 11, row: 1, owner: 'allies' },
      ],
      units: [
        { specId: 'ger_bf109', col: 10, row: 1, hp: 10 },
        { specId: 'all_inf', col: 11, row: 1, hp: 10 },
      ],
    };

    const gs = createScenarioState(scenario);
    const air = gs.units.find((u) => u.specId === 'ger_bf109')!;

    // Distance from (10,1) to (1,1) is 9; Bf109E movePoints is 8 -> turns=2 -> requiredFuel=11
    const safeStatus = getAirReturnStatus(gs, { ...air, fuel: 30 })!;
    expect(safeStatus.distance).toBe(9);
    expect(safeStatus.requiredFuel).toBe(11);
    expect(safeStatus.warning).toBe(false);
    expect(safeStatus.critical).toBe(false);

    const warnStatus = getAirReturnStatus(gs, { ...air, fuel: 13 })!;
    expect(warnStatus.warning).toBe(true);
    expect(warnStatus.critical).toBe(false);

    const critStatus = getAirReturnStatus(gs, { ...air, fuel: 10 })!;
    expect(critStatus.warning).toBe(true);
    expect(critStatus.critical).toBe(true);

    const parkedStatus = getAirReturnStatus(gs, { ...air, col: 1, row: 1, fuel: 1 })!;
    expect(parkedStatus.onFriendlyAirport).toBe(true);
    expect(parkedStatus.warning).toBe(false);
    expect(parkedStatus.critical).toBe(false);

    // No friendly airport left -> critical alert
    const noAirportState = {
      ...gs,
      tiles: gs.tiles.map((t) => (t.terrain === 'airport' ? { ...t, owner: 'allies' as const } : t)),
    };
    const noAirportStatus = getAirReturnStatus(noAirportState, air)!;
    expect(noAirportStatus.nearestAirport).toBeNull();
    expect(noAirportStatus.critical).toBe(true);

    // Turn-start alert log emitted for critical aircraft
    const critGs = {
      ...gs,
      units: gs.units.map((u) => (u.specId === 'ger_bf109' ? { ...u, fuel: 10 } : u)),
    };
    const afterCycle = endTurn(endTurn(critGs, () => 0.1), () => 0.1);
    expect(
      afterCycle.log.some((entry) => entry.kind === 'alert' && entry.text.includes('帰還限界'))
    ).toBe(true);
  });

  it('logs combat out-of-ammo alerts and renders UnitInfoCard logistics indicators', () => {
    const scenario: ScenarioDef = {
      id: 'ammo_out',
      name: 'Ammo Out Test',
      subtitle: '',
      description: '',
      width: 6,
      height: 4,
      maxTurns: 10,
      majorVictoryTurn: 5,
      initialWeather: 'clear',
      initialFunds: { germany: 1000, allies: 1000 },
      defaultTerrain: 'plain',
      tileRows: ['......', 'HA...H', '......', '......'],
      owners: [
        { col: 0, row: 1, owner: 'germany' },
        { col: 1, row: 1, owner: 'germany' },
        { col: 5, row: 1, owner: 'allies' },
      ],
      units: [
        { specId: 'ger_bf109', col: 4, row: 1, hp: 10 },
        { specId: 'all_inf', col: 5, row: 1, hp: 10 },
      ],
    };

    const gs = createScenarioState(scenario);
    const lowAmmoGs = {
      ...gs,
      units: gs.units.map((u) => (u.specId === 'ger_bf109' ? { ...u, fuel: 3, ammo: [1] } : u)),
    };
    const atk = lowAmmoGs.units.find((u) => u.specId === 'ger_bf109')!;
    const def = lowAmmoGs.units.find((u) => u.specId === 'all_inf')!;
    const res = attackUnit(lowAmmoGs, atk.uid, def.uid, () => 0.5)!;
    expect(res.nextState.log.some((e) => e.kind === 'alert' && e.text.includes('弾切れ'))).toBe(true);

    const postAir = res.nextState.units.find((u) => u.uid === atk.uid)!;
    const status = getUnitLogisticsStatus(res.nextState, postAir);
    expect(status.ammoOut).toBe(true);
    expect(status.airReturn?.critical).toBe(true);

    const cardHtml = renderToStaticMarkup(
      React.createElement(UnitInfoCard, {
        state: res.nextState,
        unit: postAir,
        title: '選択中ユニット',
      })
    );
    expect(cardHtml).toContain('帰還限界！');
    expect(cardHtml).toContain('弾切れ');
    expect(cardHtml).toContain('最寄り自軍空港:');
  });

  it('directs AI aircraft to return early and AI supply trucks to resupply depleted allies', () => {
    const scenario: ScenarioDef = {
      id: 'ai_logistics',
      name: 'AI Logistics Test',
      subtitle: '',
      description: '',
      width: 12,
      height: 4,
      maxTurns: 10,
      majorVictoryTurn: 5,
      initialWeather: 'clear',
      initialFunds: { germany: 1000, allies: 1000 },
      defaultTerrain: 'plain',
      tileRows: ['............', 'HA........AH', '............', '............'],
      owners: [
        { col: 0, row: 1, owner: 'germany' },
        { col: 1, row: 1, owner: 'germany' },
        { col: 10, row: 1, owner: 'allies' },
        { col: 11, row: 1, owner: 'allies' },
      ],
      units: [
        { specId: 'ger_inf', col: 2, row: 1, hp: 10 },
        { specId: 'all_hurricane', col: 3, row: 1, hp: 10 },
      ],
    };
    let airGs = createScenarioState(scenario);
    airGs = {
      ...airGs,
      activeFaction: 'allies',
      units: airGs.units.map((u) => (u.specId === 'all_hurricane' ? { ...u, fuel: 10 } : u)),
    };
    const airAction = planNextAiAction(airGs);
    expect(airAction.type).toBe('move_and_wait');
    if (airAction.type === 'move_and_wait') {
      expect(airAction.moveTo.col).toBeGreaterThan(3);
    }

    const truckScenario: ScenarioDef = {
      ...scenario,
      width: 6,
      tileRows: ['......', 'H....H', '......', '......'],
      owners: [
        { col: 0, row: 1, owner: 'germany' },
        { col: 5, row: 1, owner: 'allies' },
      ],
      units: [
        { specId: 'ger_supply', col: 1, row: 1, hp: 10 },
        { specId: 'ger_pz2', col: 3, row: 1, hp: 10 },
        { specId: 'all_inf', col: 5, row: 1, hp: 10 },
      ],
    };
    let truckGs = createScenarioState(truckScenario);
    truckGs = {
      ...truckGs,
      units: truckGs.units.map((u) =>
        u.specId === 'ger_pz2' ? { ...u, fuel: 10, ammo: [1, 1], hasActed: true } : u
      ),
    };
    const truckAction = planNextAiAction(truckGs);
    expect(truckAction.type).toBe('move_and_resupply');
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
        } else if (action.type === 'move_and_resupply') {
          if (action.moveTo) gs = moveUnit(gs, action.uid, action.moveTo.col, action.moveTo.row);
          gs = resupplyAdjacent(gs, action.uid);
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
