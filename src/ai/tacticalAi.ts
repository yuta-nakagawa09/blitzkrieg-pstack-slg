import { getTerrainSpec } from '@/data/terrains';
import { getProducibleUnits, getUnitSpec } from '@/data/units';
import { canUnitFireAfterMove, forecastCombat, getAttackableTargets } from '@/engine/combat';
import {
  canCaptureTile,
  canEvolveUnit,
  canProduceAtTile,
  getAirdropHexes,
  getResuppliableNeighbors,
  getUnitLogisticsStatus,
  getUnloadableHexes,
  isTransportUnit,
} from '@/engine/gameState';
import { getNeighbors, hexDistance, hexKey } from '@/engine/hex';
import { computeReachableHexes, getTileAt, getUnitAt } from '@/engine/movement';
import type { Faction, GameState, HexCoord, HexTile, UnitInstance } from '@/engine/types';
import { isUnitVisible } from '@/engine/visibility';

export type AiAction =
  | { type: 'move_and_attack'; uid: string; moveTo?: HexCoord; targetUid: string }
  | { type: 'move_and_capture'; uid: string; moveTo?: HexCoord }
  | { type: 'move_and_resupply'; uid: string; moveTo?: HexCoord }
  | { type: 'move_and_wait'; uid: string; moveTo: HexCoord }
  | { type: 'unload'; uid: string; cargoUid: string; to: HexCoord; airdrop?: boolean }
  | { type: 'evolve'; uid: string }
  | { type: 'produce'; specId: string; col: number; row: number }
  | { type: 'wait'; uid: string }
  | { type: 'end_turn' };

function findNearestObjective(state: GameState, unit: UnitInstance, faction: Faction): HexCoord | null {
  const enemy: Faction = faction === 'germany' ? 'allies' : 'germany';
  const spec = getUnitSpec(unit.specId);
  let bestCoord: HexCoord | null = null;
  let bestScore = Infinity;

  if (spec.domain === 'sea') {
    for (const tile of state.tiles) {
      if (tile.terrain !== 'port' || tile.owner === faction) continue;
      const dist = hexDistance({ col: unit.col, row: unit.row }, { col: tile.col, row: tile.row });
      const priority = dist * 0.85;
      if (priority < bestScore) {
        bestScore = priority;
        bestCoord = { col: tile.col, row: tile.row };
      }
    }
    for (const other of state.units) {
      if (other.faction !== enemy || other.carriedBy) continue;
      if (state.fogOfWar && !isUnitVisible(state, other, faction)) continue;
      const otherSpec = getUnitSpec(other.specId);
      const otherTile = getTileAt(state, other.col, other.row);
      const nearSea =
        otherSpec.domain === 'sea' ||
        otherTile?.terrain === 'coast' ||
        otherTile?.terrain === 'port' ||
        state.tiles.some(
          (t) =>
            (t.terrain === 'sea' || t.terrain === 'coast' || t.terrain === 'port') &&
            hexDistance({ col: t.col, row: t.row }, { col: other.col, row: other.row }) <= 3
        );
      if (!nearSea) continue;
      const dist = hexDistance({ col: unit.col, row: unit.row }, { col: other.col, row: other.row });
      const priority = otherSpec.domain === 'sea' ? dist * 0.75 : dist * 0.9;
      if (priority < bestScore) {
        bestScore = priority;
        bestCoord = { col: other.col, row: other.row };
      }
    }
    return bestCoord;
  }

  for (const tile of state.tiles) {
    const tSpec = getTerrainSpec(tile.terrain);
    if (!tSpec.capturable) continue;
    if (tile.owner === faction) continue;

    const dist = hexDistance({ col: unit.col, row: unit.row }, { col: tile.col, row: tile.row });
    let priority = dist;
    if (tile.terrain === 'hq' && tile.owner === enemy) {
      priority = dist * 0.65;
    } else if (tile.owner === null) {
      priority = dist * 0.85;
    }
    if (spec.canCapture && tile.owner !== faction) {
      priority -= 1.0;
    }
    if (priority < bestScore) {
      bestScore = priority;
      bestCoord = { col: tile.col, row: tile.row };
    }
  }

  if (!bestCoord) {
    for (const other of state.units) {
      if (other.faction !== enemy || other.carriedBy) continue;
      if (state.fogOfWar && !isUnitVisible(state, other, faction)) continue;
      const dist = hexDistance({ col: unit.col, row: unit.row }, { col: other.col, row: other.row });
      if (dist < bestScore) {
        bestScore = dist;
        bestCoord = { col: other.col, row: other.row };
      }
    }
  }

  return bestCoord;
}

function findNearestFriendlyBase(state: GameState, unit: UnitInstance): HexTile | null {
  const spec = getUnitSpec(unit.specId);
  let bestUnoccupied: HexTile | null = null;
  let bestUnoccupiedDist = Infinity;
  let bestAny: HexTile | null = null;
  let bestAnyDist = Infinity;

  for (const tile of state.tiles) {
    if (tile.owner !== unit.faction) continue;
    const ok =
      spec.domain === 'air'
        ? tile.terrain === 'airport'
        : spec.domain === 'sea'
        ? tile.terrain === 'port'
        : tile.terrain === 'city' ||
          tile.terrain === 'factory' ||
          tile.terrain === 'port' ||
          tile.terrain === 'hq';
    if (!ok) continue;
    const d = hexDistance({ col: unit.col, row: unit.row }, { col: tile.col, row: tile.row });
    if (d < bestAnyDist) {
      bestAnyDist = d;
      bestAny = tile;
    }
    const occ = getUnitAt(state, tile.col, tile.row);
    if (occ && occ.uid !== unit.uid) continue;
    if (d < bestUnoccupiedDist) {
      bestUnoccupiedDist = d;
      bestUnoccupied = tile;
    }
  }

  if (spec.domain === 'air') {
    for (const other of state.units) {
      if (other.faction !== unit.faction || other.uid === unit.uid || other.carriedBy) continue;
      if (!getUnitSpec(other.specId).canResupplyAir) continue;
      const neighbors = getNeighbors(other.col, other.row, state.width, state.height);
      for (const n of neighbors) {
        const nt = getTileAt(state, n.col, n.row);
        if (!nt) continue;
        const occ = getUnitAt(state, nt.col, nt.row);
        if (occ && occ.uid !== unit.uid) continue;
        const d = hexDistance({ col: unit.col, row: unit.row }, { col: nt.col, row: nt.row });
        if (d < bestUnoccupiedDist) {
          bestUnoccupiedDist = d;
          bestUnoccupied = nt;
        }
      }
    }
  }

  return bestUnoccupied ?? (spec.domain === 'air' ? bestAny : null);
}

function evaluateUnitAction(state: GameState, unit: UnitInstance): AiAction | null {
  const spec = getUnitSpec(unit.specId);
  const faction = unit.faction;

  if (isTransportUnit(spec)) {
    const cargoUid = unit.cargoUids?.[0];
    if (!cargoUid) {
      return { type: 'wait', uid: unit.uid };
    }
    const objective = findNearestObjective(state, unit, faction);
    const unloadHexes = getUnloadableHexes(state, unit, cargoUid);
    const airdropHexes = unloadHexes.length === 0 && spec.canAirdrop ? getAirdropHexes(state, unit, cargoUid) : [];
    const dropHexes = unloadHexes.length > 0 ? unloadHexes : airdropHexes;
    if (dropHexes.length > 0) {
      let bestHex = dropHexes[0]!;
      let bestDist = objective ? hexDistance(bestHex, objective) : 0;
      for (const h of dropHexes) {
        const d = objective ? hexDistance(h, objective) : 0;
        if (d < bestDist) {
          bestDist = d;
          bestHex = h;
        }
      }
      return {
        type: 'unload',
        uid: unit.uid,
        cargoUid,
        to: bestHex,
        airdrop: unloadHexes.length === 0 && airdropHexes.length > 0,
      };
    }
    const reachable = computeReachableHexes(state, unit);
    if (objective && reachable.size > 0) {
      const currentDist = hexDistance({ col: unit.col, row: unit.row }, objective);
      let bestMove: HexCoord | null = null;
      let bestDist = currentDist;
      for (const n of reachable.values()) {
        const d = hexDistance({ col: n.col, row: n.row }, objective);
        if (d < bestDist) {
          bestDist = d;
          bestMove = { col: n.col, row: n.row };
        }
      }
      if (bestMove) {
        return { type: 'move_and_wait', uid: unit.uid, moveTo: bestMove };
      }
    }
    return { type: 'wait', uid: unit.uid };
  }

  if (canEvolveUnit(state, unit)) {
    return { type: 'evolve', uid: unit.uid };
  }

  if (canCaptureTile(state, unit)) {
    return { type: 'move_and_capture', uid: unit.uid };
  }

  const reachable = computeReachableHexes(state, unit);
  const candidates: Array<{ col: number; row: number; moved: boolean }> = [
    { col: unit.col, row: unit.row, moved: false },
    ...Array.from(reachable.values()).map((n) => ({ col: n.col, row: n.row, moved: true })),
  ];

  if (spec.canResupply) {
    if (getResuppliableNeighbors(state, unit).length > 0) {
      return { type: 'move_and_resupply', uid: unit.uid };
    }
    let bestStop: { moveTo: HexCoord; count: number; cost: number } | null = null;
    for (const n of reachable.values()) {
      const virtualTruck: UnitInstance = { ...unit, col: n.col, row: n.row };
      const count = getResuppliableNeighbors(state, virtualTruck).length;
      if (count > 0 && (!bestStop || count > bestStop.count || (count === bestStop.count && n.cost < bestStop.cost))) {
        bestStop = { moveTo: { col: n.col, row: n.row }, count, cost: n.cost };
      }
    }
    if (bestStop) {
      return { type: 'move_and_resupply', uid: unit.uid, moveTo: bestStop.moveTo };
    }

    const needers = state.units.filter((u) => {
      if (u.faction !== faction || u.uid === unit.uid || u.carriedBy) return false;
      const oSpec = getUnitSpec(u.specId);
      if (oSpec.domain !== 'land') return false;
      return (
        u.fuel < oSpec.maxFuel ||
        oSpec.weapons.some((w, i) => (u.ammo[i] ?? 0) < w.maxAmmo)
      );
    });
    const escortTargets =
      needers.length > 0
        ? needers
        : state.units.filter((u) => {
            if (u.faction !== faction || u.uid === unit.uid || u.carriedBy) return false;
            const c = getUnitSpec(u.specId).category;
            return c === 'armor' || c === 'artillery';
          });
    if (escortTargets.length > 0 && reachable.size > 0) {
      let target = escortTargets[0]!;
      let targetDist = hexDistance({ col: unit.col, row: unit.row }, { col: target.col, row: target.row });
      for (const u of escortTargets) {
        const d = hexDistance({ col: unit.col, row: unit.row }, { col: u.col, row: u.row });
        if (d < targetDist) {
          targetDist = d;
          target = u;
        }
      }
      if (targetDist > 1) {
        let bestMove: HexCoord | null = null;
        let bestDist = targetDist;
        for (const n of reachable.values()) {
          const d = hexDistance({ col: n.col, row: n.row }, { col: target.col, row: target.row });
          if (d < bestDist) {
            bestDist = d;
            bestMove = { col: n.col, row: n.row };
          }
        }
        if (bestMove) {
          const adjNow = getNeighbors(bestMove.col, bestMove.row, state.width, state.height).some(
            (pt) => pt.col === target.col && pt.row === target.row
          );
          if (adjNow && needers.some((u) => u.uid === target.uid)) {
            return { type: 'move_and_resupply', uid: unit.uid, moveTo: bestMove };
          }
          return { type: 'move_and_wait', uid: unit.uid, moveTo: bestMove };
        }
      }
    }
    return { type: 'wait', uid: unit.uid };
  }

  const logistics = getUnitLogisticsStatus(state, unit);
  const needsResupply =
    unit.hp <= 3 ||
    logistics.fuelLow ||
    logistics.ammoOut ||
    Boolean(logistics.airReturn?.warning);

  if (needsResupply) {
    const base = findNearestFriendlyBase(state, unit);
    if (base) {
      if (unit.col === base.col && unit.row === base.row) {
        return { type: 'wait', uid: unit.uid };
      }
      let bestMove: HexCoord | null = null;
      let bestDist = hexDistance({ col: unit.col, row: unit.row }, { col: base.col, row: base.row });
      for (const n of reachable.values()) {
        const d = hexDistance({ col: n.col, row: n.row }, { col: base.col, row: base.row });
        if (d < bestDist) {
          bestDist = d;
          bestMove = { col: n.col, row: n.row };
        }
      }
      if (bestMove) {
        return { type: 'move_and_wait', uid: unit.uid, moveTo: bestMove };
      }
    }
  }

  if (spec.canCapture) {
    let bestCap: { col: number; row: number; priority: number } | null = null;
    for (const c of candidates) {
      if (!c.moved) continue;
      const tile = getTileAt(state, c.col, c.row);
      if (!tile) continue;
      const tSpec = getTerrainSpec(tile.terrain);
      if (tSpec.capturable && tile.owner !== faction) {
        const priority = tile.terrain === 'hq' ? 100 : tile.terrain === 'factory' ? 40 : 25;
        if (!bestCap || priority > bestCap.priority) {
          bestCap = { col: c.col, row: c.row, priority };
        }
      }
    }
    if (bestCap) {
      return { type: 'move_and_capture', uid: unit.uid, moveTo: { col: bestCap.col, row: bestCap.row } };
    }
  }

  let bestAttack: {
    score: number;
    moveTo?: HexCoord;
    targetUid: string;
  } | null = null;

  for (const c of candidates) {
    if (c.moved && !canUnitFireAfterMove(spec)) continue;
    const virtualUnit: UnitInstance = { ...unit, col: c.col, row: c.row };
    const targets = getAttackableTargets(state, virtualUnit, c.moved);
    const tile = getTileAt(state, c.col, c.row);
    const defBonus = tile ? getTerrainSpec(tile.terrain).defense * 12 : 0;

    for (const target of targets) {
      const fc = forecastCombat(state, virtualUnit, target);
      if (!fc) continue;
      const targetSpec = getUnitSpec(target.specId);
      const killBonus = fc.defenderSurvivesHp <= 0 ? 45 : 0;
      const selfLossPenalty = fc.expectedDefenderDmg * (spec.cost / 220) + (fc.attackerSurvivesHp <= 0 ? 60 : 0);
      const dmgValue = fc.expectedAttackerDmg * (targetSpec.cost / 160);
      const score = dmgValue + killBonus + defBonus - selfLossPenalty;

      if (score > -4 && (!bestAttack || score > bestAttack.score)) {
        bestAttack = {
          score,
          moveTo: c.moved ? { col: c.col, row: c.row } : undefined,
          targetUid: target.uid,
        };
      }
    }
  }

  if (bestAttack) {
    return {
      type: 'move_and_attack',
      uid: unit.uid,
      moveTo: bestAttack.moveTo,
      targetUid: bestAttack.targetUid,
    };
  }

  const objective = findNearestObjective(state, unit, faction);
  if (objective && reachable.size > 0) {
    let bestMove: HexCoord | null = null;
    let bestScore = -Infinity;
    const currentDist = hexDistance({ col: unit.col, row: unit.row }, objective);

    for (const n of reachable.values()) {
      const d = hexDistance({ col: n.col, row: n.row }, objective);
      const tile = getTileAt(state, n.col, n.row);
      const defBonus = tile ? getTerrainSpec(tile.terrain).defense * 2 : 0;
      const progress = (currentDist - d) * 4;
      const score = progress + defBonus - n.cost * 0.1;
      if (d < currentDist && score > bestScore) {
        bestScore = score;
        bestMove = { col: n.col, row: n.row };
      }
    }
    if (bestMove) {
      return { type: 'move_and_wait', uid: unit.uid, moveTo: bestMove };
    }
  }

  return { type: 'wait', uid: unit.uid };
}

function planProduction(state: GameState, faction: Faction): AiAction | null {
  const funds = state.funds[faction];
  if (funds < 250) return null;

  const friendlyUnits = state.units.filter((u) => u.faction === faction && !u.carriedBy);
  const enemyUnits = state.units.filter((u) => u.faction !== faction && !u.carriedBy);
  const infCount = friendlyUnits.filter((u) => getUnitSpec(u.specId).canCapture).length;
  const enemyAirCount = enemyUnits.filter((u) => getUnitSpec(u.specId).domain === 'air').length;
  const friendlyAaCount = friendlyUnits.filter((u) => {
    const c = getUnitSpec(u.specId).category;
    return c === 'aa' || c === 'fighter';
  }).length;

  const emptyFacilities = state.tiles.filter((t) => canProduceAtTile(state, t, faction));
  if (emptyFacilities.length === 0) return null;

  const isAllies = faction === 'allies';
  const infId = isAllies ? 'all_inf' : 'ger_inf';
  const aaId = isAllies ? 'all_aa' : 'ger_flak';
  const reconId = isAllies ? 'all_daimler' : 'ger_sdkfz222';
  const reconCount = friendlyUnits.filter((u) => getUnitSpec(u.specId).category === 'recon').length;
  const lightTankId = isAllies ? 'all_r35' : 'ger_pz2';
  const medTankId = isAllies ? 'all_s35' : 'ger_pz3';
  const artId = isAllies ? 'all_art' : 'ger_art';
  const fighterId = isAllies ? 'all_hurricane' : 'ger_bf109';
  const bomberId = isAllies ? 'all_blenheim' : 'ger_ju87';

  for (const fac of emptyFacilities) {
    const producesDomain = getTerrainSpec(fac.terrain).producesDomain;
    if (producesDomain === 'land') {
      const options = getProducibleUnits(faction, fac.terrain);
      const canBuy = (id: string) => options.some((o) => o.id === id && o.cost <= funds);

      let chosen: string | null = null;
      if (state.fogOfWar && reconCount === 0 && canBuy(reconId)) chosen = reconId;
      else if (infCount < 2 && canBuy(infId)) chosen = infId;
      else if (enemyAirCount > 0 && friendlyAaCount < 2 && canBuy(aaId)) chosen = aaId;
      else if (canBuy(medTankId) && friendlyUnits.length >= 5) chosen = medTankId;
      else if (canBuy(artId) && friendlyUnits.filter((u) => getUnitSpec(u.specId).category === 'artillery').length < 2)
        chosen = artId;
      else if (canBuy(lightTankId)) chosen = lightTankId;
      else if (canBuy(infId)) chosen = infId;

      if (chosen) {
        return { type: 'produce', specId: chosen, col: fac.col, row: fac.row };
      }
    } else if (producesDomain === 'air') {
      const options = getProducibleUnits(faction, fac.terrain);
      const canBuy = (id: string) => options.some((o) => o.id === id && o.cost <= funds);

      let chosen: string | null = null;
      if (enemyAirCount > 0 && friendlyAaCount < 2 && canBuy(fighterId)) chosen = fighterId;
      else if (canBuy(bomberId)) chosen = bomberId;
      else if (canBuy(fighterId)) chosen = fighterId;

      if (chosen) {
        return { type: 'produce', specId: chosen, col: fac.col, row: fac.row };
      }
    } else if (producesDomain === 'sea') {
      const options = getProducibleUnits(faction, fac.terrain);
      const canBuy = (id: string) => options.some((o) => o.id === id && o.cost <= funds);
      const ddId = isAllies ? 'all_dd' : 'ger_dd';
      const subId = isAllies ? 'all_sub' : 'ger_sub';
      const caId = isAllies ? 'all_ca' : 'ger_ca';
      const bbId = isAllies ? 'all_bb' : 'ger_bb';
      const cvId = isAllies ? 'all_cv' : 'ger_cv';
      const friendlyDdCount = friendlyUnits.filter((u) => u.specId === ddId).length;
      const friendlySubCount = friendlyUnits.filter((u) => u.specId === subId).length;
      const friendlyCvCount = friendlyUnits.filter((u) => u.specId === cvId).length;
      const enemySubCount = enemyUnits.filter((u) => getUnitSpec(u.specId).isStealth).length;

      let chosen: string | null = null;
      if ((friendlyDdCount < 2 || (enemySubCount > 0 && friendlyDdCount < 3)) && canBuy(ddId)) {
        chosen = ddId;
      } else if (friendlySubCount < 2 && canBuy(subId)) {
        chosen = subId;
      } else if (friendlyCvCount === 0 && funds >= 1800 && canBuy(cvId)) {
        chosen = cvId;
      } else if (funds >= 1900 && canBuy(bbId)) {
        chosen = bbId;
      } else if (canBuy(caId)) {
        chosen = caId;
      } else if (canBuy(ddId)) {
        chosen = ddId;
      }

      if (chosen) {
        return { type: 'produce', specId: chosen, col: fac.col, row: fac.row };
      }
    }
  }

  return null;
}

export function planNextAiAction(state: GameState): AiAction {
  if (state.result !== 'ongoing') {
    return { type: 'end_turn' };
  }
  const faction = state.activeFaction;

  const readyUnits = state.units
    .filter((u) => u.faction === faction && !u.hasActed && !u.carriedBy)
    .sort((a, b) => {
      const sa = getUnitSpec(a.specId);
      const sb = getUnitSpec(b.specId);
      const prio = (c: string) =>
        c === 'recon'
          ? 0
          : c === 'artillery'
          ? 1
          : c === 'fighter'
          ? 2
          : c === 'bomber'
          ? 3
          : c === 'naval'
          ? 4
          : c === 'aa'
          ? 5
          : c === 'transport'
          ? 6
          : c === 'armor'
          ? 7
          : 8;
      return prio(sa.category) - prio(sb.category) || hexKey(a.col, a.row).localeCompare(hexKey(b.col, b.row));
    });

  const firstUnit = readyUnits[0];
  if (firstUnit) {
    const action = evaluateUnitAction(state, firstUnit);
    if (action) return action;
    return { type: 'wait', uid: firstUnit.uid };
  }

  const prod = planProduction(state, faction);
  if (prod) return prod;

  return { type: 'end_turn' };
}
