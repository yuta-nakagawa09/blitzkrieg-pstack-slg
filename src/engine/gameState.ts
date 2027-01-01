import { getTerrainSpec } from '@/data/terrains';
import { getUnitSpec } from '@/data/units';
import { canUnitFireAfterMove, getAttackableTargets, resolveCombat } from '@/engine/combat';
import {
  getTimeOfDayForTurn,
  getTimeOfDayLabel,
  getWeatherLabel,
  nextWeather,
} from '@/engine/environment';
import { getNeighbors, hexDistance, hexKey } from '@/engine/hex';
import {
  computeLoadableTransports,
  computeMergeableTargets,
  getMoveCost,
  getTileAt,
  getUnitAt,
  MAX_UNIT_HP,
  resolveMovementPath,
} from '@/engine/movement';
export { MAX_UNIT_HP };
import type {
  CombatResult,
  Faction,
  GameResult,
  GameState,
  HexCoord,
  HexTile,
  LogEntry,
  ScenarioDef,
  TerrainType,
  UnitInstance,
  UnitSpec,
} from '@/engine/types';

export const TILE_CHAR_MAP: Readonly<Record<string, TerrainType>> = {
  '.': 'plain',
  f: 'forest',
  r: 'road',
  w: 'river',
  b: 'bridge',
  m: 'mountain',
  c: 'city',
  F: 'factory',
  A: 'airport',
  H: 'hq',
  '~': 'sea',
  s: 'coast',
  P: 'port',
  R: 'reef',
};

function appendLog(
  log: LogEntry[],
  turn: number,
  faction: Faction,
  text: string,
  kind: LogEntry['kind']
): LogEntry[] {
  const next = [{ turn, faction, text, kind }, ...log];
  return next.slice(0, 40);
}

export function createScenarioState(scenario: ScenarioDef, fogOfWar = false): GameState {
  const ownerLookup = new Map<string, Faction>();
  for (const o of scenario.owners) {
    ownerLookup.set(hexKey(o.col, o.row), o.owner);
  }

  const tiles: HexTile[] = [];
  for (let row = 0; row < scenario.height; row++) {
    const line = scenario.tileRows[row] ?? '';
    for (let col = 0; col < scenario.width; col++) {
      const ch = line[col] ?? '.';
      const terrain = TILE_CHAR_MAP[ch] ?? scenario.defaultTerrain;
      const spec = getTerrainSpec(terrain);
      const owner = spec.capturable ? (ownerLookup.get(hexKey(col, row)) ?? null) : null;
      tiles.push({
        col,
        row,
        terrain,
        owner,
        initialOwner: owner,
        captureProgress: spec.capturable ? 20 : 0,
        maxCapture: spec.capturable ? 20 : 0,
      });
    }
  }

  let nextUid = 1;
  const units: UnitInstance[] = scenario.units.map((p) => {
    const spec = getUnitSpec(p.specId);
    const uid = `u${nextUid++}`;
    return {
      uid,
      specId: spec.id,
      faction: spec.faction,
      col: p.col,
      row: p.row,
      hp: p.hp ?? 10,
      fuel: spec.maxFuel,
      ammo: spec.weapons.map((w) => w.maxAmmo),
      xp: p.xp ?? 0,
      hasMoved: false,
      hasActed: false,
    };
  });

  return {
    scenarioId: scenario.id,
    scenarioName: scenario.name,
    scenarioSubtitle: scenario.subtitle,
    turn: 1,
    maxTurns: scenario.maxTurns,
    majorVictoryTurn: scenario.majorVictoryTurn,
    activeFaction: 'germany',
    weather: scenario.initialWeather,
    timeOfDay: scenario.initialTimeOfDay ?? 'day',
    fogOfWar,
    width: scenario.width,
    height: scenario.height,
    tiles,
    units,
    funds: { ...scenario.initialFunds },
    nextUid,
    result: 'ongoing',
    log: [
      {
        turn: 1,
        faction: 'germany',
        text: `${scenario.name} 開戦！敵司令部の占領または全滅を目指せ。`,
        kind: 'info',
      },
    ],
    undoMove: null,
    stats: {
      unitsDestroyed: { germany: 0, allies: 0 },
      unitsLost: { germany: 0, allies: 0 },
      unitsProduced: { germany: 0, allies: 0 },
    },
  };
}

export function evaluateGameResult(state: GameState): GameResult {
  const gerHqOwned = state.tiles.some((t) => t.terrain === 'hq' && t.owner === 'germany');
  const allHqOwned = state.tiles.some((t) => t.terrain === 'hq' && t.owner === 'allies');
  const gerUnits = state.units.some((u) => u.faction === 'germany');
  const allUnits = state.units.some((u) => u.faction === 'allies');

  if (!allHqOwned || !allUnits) {
    return state.turn <= state.majorVictoryTurn ? 'major_victory' : 'victory';
  }
  if (!gerHqOwned || !gerUnits) {
    return 'defeat';
  }
  if (state.turn > state.maxTurns) {
    return 'draw';
  }
  return 'ongoing';
}

export function hasPostMoveActions(state: GameState, unit: UnitInstance): boolean {
  if (unit.faction !== state.activeFaction || unit.hasActed || unit.carriedBy) return false;
  if (getAttackableTargets(state, unit, true).length > 0) return true;
  if (canCaptureTile(state, unit)) return true;
  if (getResuppliableNeighbors(state, unit).length > 0) return true;
  if (canEvolveUnit(state, unit)) return true;
  if (computeMergeableTargets(state, { ...unit, hasMoved: true }).size > 0) return true;
  if (computeLoadableTransports(state, { ...unit, hasMoved: true }).size > 0) return true;
  if (getUnloadableHexes(state, unit).length > 0) return true;
  if (getAirdropHexes(state, unit).length > 0) return true;
  return false;
}

export function isTransportUnit(spec: UnitSpec): boolean {
  return (spec.transportCapacity ?? 0) > 0;
}

export function getCargoUnits(state: GameState, transportUid: string): UnitInstance[] {
  return state.units.filter((u) => u.carriedBy === transportUid);
}

export function loadUnit(
  state: GameState,
  passengerUid: string,
  transportUid: string
): GameState {
  if (state.result !== 'ongoing') return state;
  const passenger = state.units.find((u) => u.uid === passengerUid);
  const transport = state.units.find((u) => u.uid === transportUid);
  if (!passenger || !transport || passenger.uid === transport.uid) return state;
  if (passenger.faction !== state.activeFaction || transport.faction !== state.activeFaction) {
    return state;
  }
  if (passenger.hasActed || passenger.carriedBy || transport.carriedBy) return state;

  const loadMap = computeLoadableTransports(state, passenger);
  const node = loadMap.get(transportUid);
  if (!node) return state;

  const pSpec = getUnitSpec(passenger.specId);
  const tSpec = getUnitSpec(transport.specId);
  const moveFuelCost = passenger.hasMoved ? 0 : Math.ceil(node.cost);

  const nextUnits = state.units.map((u) => {
    if (u.uid === passengerUid) {
      return {
        ...u,
        col: transport.col,
        row: transport.row,
        fuel: Math.max(0, u.fuel - moveFuelCost),
        carriedBy: transport.uid,
        hasMoved: true,
        hasActed: true,
      };
    }
    if (u.uid === transportUid) {
      const nextCargo = [...(u.cargoUids ?? []), passenger.uid];
      return {
        ...u,
        cargoUids: nextCargo,
      };
    }
    if (u.faction === state.activeFaction && u.hasMoved && !u.hasActed && !u.carriedBy) {
      return { ...u, hasActed: true };
    }
    return u;
  });

  const nextTiles = state.tiles.map((t) => {
    if (
      t.col === passenger.col &&
      t.row === passenger.row &&
      t.maxCapture > 0 &&
      t.captureProgress < t.maxCapture
    ) {
      return { ...t, captureProgress: t.maxCapture };
    }
    return t;
  });

  return {
    ...state,
    tiles: nextTiles,
    units: nextUnits,
    undoMove: null,
    log: appendLog(
      state.log,
      state.turn,
      passenger.faction,
      `${pSpec.shortName}が${tSpec.shortName}に搭載`,
      'supply'
    ),
  };
}

export function getUnloadableHexes(
  state: GameState,
  transport: UnitInstance,
  cargoUid?: string
): HexCoord[] {
  if (
    state.result !== 'ongoing' ||
    transport.faction !== state.activeFaction ||
    transport.hasActed ||
    transport.carriedBy
  ) {
    return [];
  }
  const tSpec = getUnitSpec(transport.specId);
  if (!isTransportUnit(tSpec)) return [];

  const targetCargoUid = cargoUid ?? transport.cargoUids?.[0];
  if (!targetCargoUid) return [];
  const cargo = state.units.find(
    (u) => u.uid === targetCargoUid && u.carriedBy === transport.uid
  );
  if (!cargo) return [];

  const tTile = getTileAt(state, transport.col, transport.row);
  if (!tTile) return [];
  if (tSpec.domain === 'air' && (tTile.terrain !== 'airport' || tTile.owner !== transport.faction)) {
    return [];
  }

  const cargoSpec = getUnitSpec(cargo.specId);
  const neighbors = getNeighbors(transport.col, transport.row, state.width, state.height);
  return neighbors.filter((n) => {
    if (getUnitAt(state, n.col, n.row)) return false;
    const nTile = getTileAt(state, n.col, n.row);
    if (!nTile) return false;
    return Number.isFinite(getMoveCost(nTile.terrain, cargoSpec.moveType, state.weather));
  });
}

export function unloadUnit(
  state: GameState,
  transportUid: string,
  cargoUid: string,
  toCol: number,
  toRow: number
): GameState {
  if (state.result !== 'ongoing') return state;
  const transport = state.units.find((u) => u.uid === transportUid);
  const cargo = state.units.find((u) => u.uid === cargoUid && u.carriedBy === transportUid);
  if (!transport || !cargo) return state;

  const validHexes = getUnloadableHexes(state, transport, cargoUid);
  if (!validHexes.some((h) => h.col === toCol && h.row === toRow)) return state;

  const tSpec = getUnitSpec(transport.specId);
  const cSpec = getUnitSpec(cargo.specId);
  const remainingCargo = (transport.cargoUids ?? []).filter((id) => id !== cargoUid);

  const nextUnits = state.units.map((u) => {
    if (u.uid === cargoUid) {
      return {
        ...u,
        col: toCol,
        row: toRow,
        carriedBy: null,
        hasMoved: true,
        hasActed: true,
      };
    }
    if (u.uid === transportUid) {
      return {
        ...u,
        cargoUids: remainingCargo,
        hasMoved: true,
        hasActed: remainingCargo.length === 0,
      };
    }
    return u;
  });

  // If transport still has cargo but no remaining unloadable hexes, mark it acted
  const tempState: GameState = { ...state, units: nextUnits, undoMove: null };
  const updatedTransport = nextUnits.find((u) => u.uid === transportUid);
  const finalUnits =
    updatedTransport &&
    !updatedTransport.hasActed &&
    remainingCargo.every((cid) => getUnloadableHexes(tempState, updatedTransport, cid).length === 0)
      ? nextUnits.map((u) => (u.uid === transportUid ? { ...u, hasActed: true } : u))
      : nextUnits;

  const actionVerb = tSpec.domain === 'sea' ? '揚陸' : '降車';
  return {
    ...state,
    units: finalUnits,
    undoMove: null,
    log: appendLog(
      state.log,
      state.turn,
      transport.faction,
      `${cSpec.shortName}が${tSpec.shortName}から(${toCol},${toRow})へ${actionVerb}`,
      'info'
    ),
  };
}

export function getAirdropHexes(
  state: GameState,
  transport: UnitInstance,
  cargoUid?: string
): HexCoord[] {
  if (
    state.result !== 'ongoing' ||
    transport.faction !== state.activeFaction ||
    transport.hasActed ||
    transport.carriedBy
  ) {
    return [];
  }
  const tSpec = getUnitSpec(transport.specId);
  if (!tSpec.canAirdrop) return [];

  const targetCargoUid = cargoUid ?? transport.cargoUids?.[0];
  if (!targetCargoUid) return [];
  const cargo = state.units.find(
    (u) => u.uid === targetCargoUid && u.carriedBy === transport.uid
  );
  if (!cargo) return [];
  const cargoSpec = getUnitSpec(cargo.specId);
  if (cargoSpec.category !== 'infantry') return [];

  const neighbors = getNeighbors(transport.col, transport.row, state.width, state.height);
  return neighbors.filter((n) => {
    if (getUnitAt(state, n.col, n.row)) return false;
    const nTile = getTileAt(state, n.col, n.row);
    if (!nTile) return false;
    return Number.isFinite(getMoveCost(nTile.terrain, cargoSpec.moveType, state.weather));
  });
}

export function airdropUnit(
  state: GameState,
  transportUid: string,
  cargoUid: string,
  toCol: number,
  toRow: number
): GameState {
  if (state.result !== 'ongoing') return state;
  const transport = state.units.find((u) => u.uid === transportUid);
  const cargo = state.units.find((u) => u.uid === cargoUid && u.carriedBy === transportUid);
  if (!transport || !cargo) return state;

  const validHexes = getAirdropHexes(state, transport, cargoUid);
  if (!validHexes.some((h) => h.col === toCol && h.row === toRow)) return state;

  const tSpec = getUnitSpec(transport.specId);
  const cSpec = getUnitSpec(cargo.specId);
  const remainingCargo = (transport.cargoUids ?? []).filter((id) => id !== cargoUid);

  const nextUnits = state.units.map((u) => {
    if (u.uid === cargoUid) {
      return {
        ...u,
        col: toCol,
        row: toRow,
        carriedBy: null,
        hasMoved: true,
        hasActed: true,
      };
    }
    if (u.uid === transportUid) {
      return {
        ...u,
        cargoUids: remainingCargo,
        hasMoved: true,
        hasActed: true,
      };
    }
    return u;
  });

  return {
    ...state,
    units: nextUnits,
    undoMove: null,
    log: appendLog(
      state.log,
      state.turn,
      transport.faction,
      `【空挺降下】${cSpec.shortName}が${tSpec.shortName}から(${toCol},${toRow})へ降下展開！`,
      'alert'
    ),
  };
}

export interface MergePreview {
  unitName: string;
  targetBeforeHp: number;
  targetAfterHp: number;
  transferHp: number;
  remainingSourceHp: number;
  willAbsorbSource: boolean;
}

export function getMergePreview(
  state: GameState,
  source: UnitInstance,
  target: UnitInstance
): MergePreview | null {
  if (
    state.result !== 'ongoing' ||
    source.uid === target.uid ||
    source.faction !== state.activeFaction ||
    target.faction !== state.activeFaction ||
    source.hasActed ||
    source.carriedBy ||
    target.carriedBy ||
    (source.cargoUids?.length ?? 0) > 0 ||
    (target.cargoUids?.length ?? 0) > 0 ||
    source.specId !== target.specId ||
    target.hp >= MAX_UNIT_HP
  ) {
    return null;
  }
  const mergeMap = computeMergeableTargets(state, source);
  if (!mergeMap.has(target.uid)) return null;

  const transferHp = Math.min(source.hp, MAX_UNIT_HP - target.hp);
  if (transferHp <= 0) return null;
  const targetAfterHp = target.hp + transferHp;
  const remainingSourceHp = source.hp - transferHp;

  return {
    unitName: getUnitSpec(source.specId).name,
    targetBeforeHp: target.hp,
    targetAfterHp,
    transferHp,
    remainingSourceHp,
    willAbsorbSource: remainingSourceHp === 0,
  };
}

export function mergeUnits(
  state: GameState,
  sourceUid: string,
  targetUid: string
): GameState {
  if (state.result !== 'ongoing') return state;
  const source = state.units.find((u) => u.uid === sourceUid);
  const target = state.units.find((u) => u.uid === targetUid);
  if (!source || !target || source.uid === target.uid) return state;
  if (source.faction !== state.activeFaction || target.faction !== state.activeFaction) return state;
  if (
    source.hasActed ||
    source.carriedBy ||
    target.carriedBy ||
    (source.cargoUids?.length ?? 0) > 0 ||
    (target.cargoUids?.length ?? 0) > 0 ||
    source.specId !== target.specId ||
    target.hp >= MAX_UNIT_HP
  ) {
    return state;
  }

  const mergeMap = computeMergeableTargets(state, source);
  const node = mergeMap.get(targetUid);
  if (!node) return state;

  const spec = getUnitSpec(source.specId);
  const transfer = Math.min(source.hp, MAX_UNIT_HP - target.hp);
  if (transfer <= 0) return state;

  const newTargetHp = target.hp + transfer;
  const remainingHp = source.hp - transfer;
  const moveFuelCost = source.hasMoved ? 0 : Math.ceil(node.cost);
  const effectiveSourceFuel = Math.max(0, source.fuel - moveFuelCost);
  const mergedFuel = Math.min(
    spec.maxFuel,
    Math.ceil((target.fuel * target.hp + effectiveSourceFuel * transfer) / newTargetHp)
  );
  const mergedAmmo = spec.weapons.map((w, i) =>
    Math.min(
      w.maxAmmo,
      Math.ceil(((target.ammo[i] ?? 0) * target.hp + (source.ammo[i] ?? 0) * transfer) / newTargetHp)
    )
  );
  const mergedXp = Math.round((target.xp * target.hp + source.xp * transfer) / newTargetHp);

  const nextUnits: UnitInstance[] = [];
  for (const u of state.units) {
    if (u.uid === targetUid) {
      nextUnits.push({
        ...u,
        hp: newTargetHp,
        fuel: mergedFuel,
        ammo: mergedAmmo,
        xp: mergedXp,
      });
    } else if (u.uid === sourceUid) {
      if (remainingHp > 0) {
        nextUnits.push({
          ...u,
          hp: remainingHp,
          hasMoved: true,
          hasActed: true,
        });
      }
    } else if (u.faction === state.activeFaction && u.hasMoved && !u.hasActed) {
      nextUnits.push({ ...u, hasActed: true });
    } else {
      nextUnits.push(u);
    }
  }

  const nextTiles =
    remainingHp === 0
      ? state.tiles.map((t) => {
          if (
            t.col === source.col &&
            t.row === source.row &&
            t.maxCapture > 0 &&
            t.captureProgress < t.maxCapture
          ) {
            return { ...t, captureProgress: t.maxCapture };
          }
          return t;
        })
      : state.tiles;

  const logText =
    remainingHp === 0
      ? `${spec.shortName}が合流（戦力 ${target.hp}→${newTargetHp}）`
      : `${spec.shortName}が合流（戦力 ${target.hp}→${newTargetHp} / 合流前部隊 残存戦力${remainingHp}）`;

  return {
    ...state,
    tiles: nextTiles,
    units: nextUnits,
    undoMove: null,
    log: appendLog(state.log, state.turn, source.faction, logText, 'supply'),
  };
}

export function finalizePendingMove(state: GameState): GameState {
  const hasPending = state.units.some(
    (u) => u.faction === state.activeFaction && u.hasMoved && !u.hasActed
  );
  if (!hasPending && state.undoMove === null) return state;
  return {
    ...state,
    units: state.units.map((u) =>
      u.faction === state.activeFaction && u.hasMoved && !u.hasActed && !u.carriedBy
        ? { ...u, hasActed: true }
        : u
    ),
    undoMove: null,
  };
}

export function moveUnit(
  state: GameState,
  uid: string,
  toCol: number,
  toRow: number
): GameState {
  if (state.result !== 'ongoing') return state;
  const unit = state.units.find((u) => u.uid === uid);
  if (!unit || unit.faction !== state.activeFaction || unit.hasMoved || unit.hasActed || unit.carriedBy) {
    return state;
  }

  const resolved = resolveMovementPath(state, unit, toCol, toRow);
  if (!resolved) return state;

  const { destCol, destRow, fuelSpent, ambushed, ambushedBy } = resolved;
  const didMove = destCol !== unit.col || destRow !== unit.row;
  const nextUnits = state.units.map((u) => {
    if (u.uid === uid) {
      return {
        ...u,
        col: destCol,
        row: destRow,
        fuel: Math.max(0, u.fuel - fuelSpent),
        hasMoved: true,
        hasActed: ambushed ? true : false,
      };
    }
    if (u.carriedBy === uid) {
      return {
        ...u,
        col: destCol,
        row: destRow,
      };
    }
    if (u.faction === state.activeFaction && u.hasMoved && !u.hasActed && !u.carriedBy) {
      return { ...u, hasActed: true };
    }
    return u;
  });

  const nextTiles = didMove
    ? state.tiles.map((t) => {
        if (t.col === unit.col && t.row === unit.row && t.maxCapture > 0 && t.captureProgress < t.maxCapture) {
          return { ...t, captureProgress: t.maxCapture };
        }
        return t;
      })
    : state.tiles;

  if (ambushed && ambushedBy) {
    const moverSpec = getUnitSpec(unit.specId);
    const blockerSpec = getUnitSpec(ambushedBy.specId);
    return {
      ...state,
      tiles: nextTiles,
      units: nextUnits,
      undoMove: null,
      log: appendLog(
        state.log,
        state.turn,
        unit.faction,
        `【遭遇・待ち伏せ】${moverSpec.shortName}が(${ambushedBy.col},${ambushedBy.row})に潜伏していた${blockerSpec.shortName}と遭遇し行動停止！`,
        'alert'
      ),
    };
  }

  const provisionalState: GameState = {
    ...state,
    tiles: nextTiles,
    units: nextUnits,
    undoMove: null,
  };
  const movedUnit = nextUnits.find((u) => u.uid === uid);
  const autoActed = movedUnit ? !hasPostMoveActions(provisionalState, movedUnit) : false;
  const finalUnits = autoActed
    ? nextUnits.map((u) => (u.uid === uid ? { ...u, hasActed: true } : u))
    : nextUnits;

  return {
    ...state,
    tiles: nextTiles,
    units: finalUnits,
    undoMove: {
      uid,
      fromCol: unit.col,
      fromRow: unit.row,
      prevFuel: unit.fuel,
      prevHasMoved: unit.hasMoved,
      prevHasActed: unit.hasActed,
    },
  };
}

export function undoLastMove(state: GameState): GameState {
  const snap = state.undoMove;
  if (!snap || state.result !== 'ongoing') return state;

  const unit = state.units.find((u) => u.uid === snap.uid);
  if (!unit || unit.faction !== state.activeFaction) {
    return { ...state, undoMove: null };
  }

  const nextUnits = state.units.map((u) => {
    if (u.uid === snap.uid) {
      return {
        ...u,
        col: snap.fromCol,
        row: snap.fromRow,
        fuel: snap.prevFuel,
        hasMoved: snap.prevHasMoved,
        hasActed: snap.prevHasActed,
      };
    }
    if (u.carriedBy === snap.uid) {
      return {
        ...u,
        col: snap.fromCol,
        row: snap.fromRow,
      };
    }
    return u;
  });

  return {
    ...state,
    units: nextUnits,
    undoMove: null,
  };
}

export function attackUnit(
  state: GameState,
  attackerUid: string,
  defenderUid: string,
  rngFn: () => number = Math.random
): { nextState: GameState; result: CombatResult } | null {
  if (state.result !== 'ongoing') return null;
  const attacker = state.units.find((u) => u.uid === attackerUid);
  const defender = state.units.find((u) => u.uid === defenderUid);
  if (!attacker || !defender || attacker.carriedBy || defender.carriedBy) return null;
  if (attacker.faction !== state.activeFaction || attacker.hasActed) return null;

  const atkSpec = getUnitSpec(attacker.specId);
  if (attacker.hasMoved && !canUnitFireAfterMove(atkSpec)) return null;

  const resolved = resolveCombat(state, attacker, defender, rngFn);
  if (!resolved) return null;

  const defSpec = getUnitSpec(defender.specId);
  const r = resolved.result;
  let logText = `${atkSpec.shortName}→${defSpec.shortName}: ${r.attackerDamageDealt}損害`;
  if (r.defenderDestroyed) {
    logText += '（撃破！）';
    if (r.defenderCargoLost && r.defenderCargoLost > 0) {
      logText += `（搭載${r.defenderCargoLost}部隊も喪失）`;
    }
  } else if (r.countered) {
    logText += ` / 反撃${r.defenderDamageDealt}`;
  }
  if (r.attackerDestroyed) {
    logText += '（自部隊喪失）';
    if (r.attackerCargoLost && r.attackerCargoLost > 0) {
      logText += `（搭載${r.attackerCargoLost}部隊も喪失）`;
    }
  }
  if (r.attackerRankedUp) logText += ' ★ランク上昇！';

  const result = evaluateGameResult(resolved.nextState);
  let nextLog = appendLog(state.log, state.turn, attacker.faction, logText, 'combat');

  const postAttacker = resolved.nextState.units.find((u) => u.uid === attacker.uid);
  if (postAttacker && atkSpec.weapons.length > 0) {
    const hadAnyBefore = atkSpec.weapons.some((w, i) => w.maxAmmo > 0 && (attacker.ammo[i] ?? 0) > 0);
    const hasAnyAfter = atkSpec.weapons.some((w, i) => w.maxAmmo > 0 && (postAttacker.ammo[i] ?? 0) > 0);
    if (hadAnyBefore && !hasAnyAfter) {
      nextLog = appendLog(
        nextLog,
        state.turn,
        attacker.faction,
        `${atkSpec.shortName}が弾切れ！補給が必要です`,
        'alert'
      );
    } else {
      const depletedWeapon = atkSpec.weapons.find(
        (w, i) => w.maxAmmo > 0 && (attacker.ammo[i] ?? 0) > 0 && (postAttacker.ammo[i] ?? 0) <= 0
      );
      if (depletedWeapon) {
        nextLog = appendLog(
          nextLog,
          state.turn,
          attacker.faction,
          `${atkSpec.shortName}の${depletedWeapon.name}が弾切れ`,
          'alert'
        );
      }
    }
  }

  if (r.countered) {
    const postDefender = resolved.nextState.units.find((u) => u.uid === defender.uid);
    if (postDefender && defSpec.weapons.length > 0) {
      const hadAnyBefore = defSpec.weapons.some((w, i) => w.maxAmmo > 0 && (defender.ammo[i] ?? 0) > 0);
      const hasAnyAfter = defSpec.weapons.some((w, i) => w.maxAmmo > 0 && (postDefender.ammo[i] ?? 0) > 0);
      if (hadAnyBefore && !hasAnyAfter) {
        nextLog = appendLog(
          nextLog,
          state.turn,
          defender.faction,
          `${defSpec.shortName}が弾切れ！補給が必要です`,
          'alert'
        );
      }
    }
  }

  if (result === 'major_victory') {
    nextLog = appendLog(nextLog, state.turn, 'germany', '電撃大勝利！予定ターン内で作戦完了！', 'alert');
  } else if (result === 'victory') {
    nextLog = appendLog(nextLog, state.turn, 'germany', '作戦勝利！敵軍の抵抗を突破した。', 'alert');
  } else if (result === 'defeat') {
    nextLog = appendLog(nextLog, state.turn, 'allies', '作戦失敗…司令部陥落または部隊全滅。', 'alert');
  }

  return {
    nextState: {
      ...resolved.nextState,
      result,
      log: nextLog,
    },
    result: r,
  };
}

export interface CapturePreview {
  terrainName: string;
  currentProgress: number;
  maxCapture: number;
  nextProgress: number;
  willComplete: boolean;
}

export function canCaptureTile(state: GameState, unit: UnitInstance): boolean {
  if (unit.hasActed || unit.carriedBy || unit.faction !== state.activeFaction) return false;
  const spec = getUnitSpec(unit.specId);
  if (!spec.canCapture) return false;
  const tile = getTileAt(state, unit.col, unit.row);
  if (!tile) return false;
  const tSpec = getTerrainSpec(tile.terrain);
  return tSpec.capturable && tile.owner !== unit.faction;
}

export function getCapturePreview(state: GameState, unit: UnitInstance): CapturePreview | null {
  if (!canCaptureTile(state, unit)) return null;
  const tile = getTileAt(state, unit.col, unit.row);
  if (!tile) return null;
  const tSpec = getTerrainSpec(tile.terrain);
  const nextProgress = Math.max(0, tile.captureProgress - unit.hp);
  return {
    terrainName: tSpec.name,
    currentProgress: tile.captureProgress,
    maxCapture: tile.maxCapture,
    nextProgress,
    willComplete: nextProgress === 0,
  };
}

export function countUnactedUnits(
  state: GameState,
  faction: Faction
): { unacted: number; total: number } {
  let unacted = 0;
  let total = 0;
  for (const unit of state.units) {
    if (unit.faction !== faction || unit.carriedBy) continue;
    total += 1;
    if (!unit.hasActed) unacted += 1;
  }
  return { unacted, total };
}

export function captureTile(state: GameState, uid: string): GameState {
  if (state.result !== 'ongoing') return state;
  const unit = state.units.find((u) => u.uid === uid);
  if (!unit || !canCaptureTile(state, unit)) return state;

  const tileIdx = unit.row * state.width + unit.col;
  const tile = state.tiles[tileIdx];
  if (!tile) return state;
  const tSpec = getTerrainSpec(tile.terrain);
  const spec = getUnitSpec(unit.specId);

  const remaining = tile.captureProgress - unit.hp;
  const nextTiles = [...state.tiles];
  let logText: string;

  if (remaining <= 0) {
    nextTiles[tileIdx] = {
      ...tile,
      owner: unit.faction,
      captureProgress: tile.maxCapture,
    };
    logText = `${spec.shortName}が${tSpec.name}(${tile.col},${tile.row})を占領！`;
  } else {
    nextTiles[tileIdx] = {
      ...tile,
      captureProgress: remaining,
    };
    logText = `${spec.shortName}が${tSpec.name}を占領中（残${remaining}）`;
  }

  const nextUnits = state.units.map((u) =>
    u.uid === uid ? { ...u, hasActed: true } : u
  );

  let nextState: GameState = {
    ...state,
    tiles: nextTiles,
    units: nextUnits,
    undoMove: null,
    log: appendLog(state.log, state.turn, unit.faction, logText, 'capture'),
  };

  const result = evaluateGameResult(nextState);
  if (result !== nextState.result) {
    nextState = {
      ...nextState,
      result,
      log: appendLog(
        nextState.log,
        nextState.turn,
        unit.faction,
        result === 'major_victory'
          ? '電撃大勝利！早期に敵司令部を制圧！'
          : result === 'victory'
          ? '勝利！敵司令部を制圧！'
          : '敗北…味方司令部が陥落！',
        'alert'
      ),
    };
  }
  return nextState;
}

export interface AirReturnStatus {
  nearestAirport: HexCoord | null;
  distance: number | null;
  requiredFuel: number | null;
  onFriendlyAirport: boolean;
  onFriendlyCarrier?: boolean;
  returnSource?: 'airport' | 'carrier';
  warning: boolean;
  critical: boolean;
}

export function getAirReturnStatus(
  state: GameState,
  unit: UnitInstance
): AirReturnStatus | null {
  const spec = getUnitSpec(unit.specId);
  if (spec.domain !== 'air') return null;

  const tile = getTileAt(state, unit.col, unit.row);
  const onFriendlyAirport = Boolean(tile && tile.owner === unit.faction && tile.terrain === 'airport');
  if (onFriendlyAirport) {
    return {
      nearestAirport: { col: unit.col, row: unit.row },
      distance: 0,
      requiredFuel: 0,
      onFriendlyAirport: true,
      onFriendlyCarrier: false,
      returnSource: 'airport',
      warning: false,
      critical: false,
    };
  }

  for (const other of state.units) {
    if (other.faction !== unit.faction || other.uid === unit.uid) continue;
    if (!getUnitSpec(other.specId).canResupplyAir) continue;
    if (hexDistance({ col: unit.col, row: unit.row }, { col: other.col, row: other.row }) <= 1) {
      return {
        nearestAirport: { col: other.col, row: other.row },
        distance: 0,
        requiredFuel: 0,
        onFriendlyAirport: false,
        onFriendlyCarrier: true,
        returnSource: 'carrier',
        warning: false,
        critical: false,
      };
    }
  }

  let nearestAirport: HexCoord | null = null;
  let returnSource: 'airport' | 'carrier' = 'airport';
  let minDistance = Infinity;
  for (const t of state.tiles) {
    if (t.owner !== unit.faction || t.terrain !== 'airport') continue;
    const d = hexDistance({ col: unit.col, row: unit.row }, { col: t.col, row: t.row });
    if (d < minDistance) {
      minDistance = d;
      nearestAirport = { col: t.col, row: t.row };
      returnSource = 'airport';
    }
  }

  for (const other of state.units) {
    if (other.faction !== unit.faction || other.uid === unit.uid) continue;
    if (!getUnitSpec(other.specId).canResupplyAir) continue;
    const d = Math.max(
      0,
      hexDistance({ col: unit.col, row: unit.row }, { col: other.col, row: other.row }) - 1
    );
    if (d < minDistance) {
      minDistance = d;
      nearestAirport = { col: other.col, row: other.row };
      returnSource = 'carrier';
    }
  }

  if (!nearestAirport || !Number.isFinite(minDistance)) {
    return {
      nearestAirport: null,
      distance: null,
      requiredFuel: null,
      onFriendlyAirport: false,
      onFriendlyCarrier: false,
      warning: true,
      critical: true,
    };
  }

  const turnsToReturn = Math.ceil(minDistance / Math.max(1, spec.movePoints));
  const requiredFuel = minDistance + turnsToReturn;
  const critical = unit.fuel < requiredFuel;
  const warning =
    critical ||
    unit.fuel <= requiredFuel + 2 ||
    unit.fuel <= Math.ceil(spec.maxFuel * 0.25);

  return {
    nearestAirport,
    distance: minDistance,
    requiredFuel,
    onFriendlyAirport: false,
    onFriendlyCarrier: false,
    returnSource,
    warning,
    critical,
  };
}

export interface UnitLogisticsStatus {
  fuelLow: boolean;
  fuelEmpty: boolean;
  ammoOut: boolean;
  ammoLow: boolean;
  emptyWeaponCount: number;
  airReturn: AirReturnStatus | null;
}

export function getUnitLogisticsStatus(
  state: GameState,
  unit: UnitInstance
): UnitLogisticsStatus {
  const spec = getUnitSpec(unit.specId);
  const airReturn = getAirReturnStatus(state, unit);
  const fuelEmpty = unit.fuel <= 0;
  const fuelLow = airReturn
    ? airReturn.warning
    : unit.fuel <= Math.ceil(spec.maxFuel * 0.25);

  let emptyWeaponCount = 0;
  let ammoOut = false;
  let ammoLow = false;
  if (spec.weapons.length > 0) {
    emptyWeaponCount = spec.weapons.filter(
      (w, i) => w.maxAmmo > 0 && (unit.ammo[i] ?? 0) <= 0
    ).length;
    ammoOut = emptyWeaponCount === spec.weapons.length;
    ammoLow =
      !ammoOut &&
      spec.weapons.some((w, i) => w.maxAmmo > 0 && (unit.ammo[i] ?? 0) <= 1);
  }

  return {
    fuelLow,
    fuelEmpty,
    ammoOut,
    ammoLow,
    emptyWeaponCount,
    airReturn,
  };
}

export function getResuppliableNeighbors(state: GameState, unit: UnitInstance): UnitInstance[] {
  const spec = getUnitSpec(unit.specId);
  if (!spec.canResupply || unit.hasActed || unit.carriedBy) return [];
  const neighbors = getNeighbors(unit.col, unit.row, state.width, state.height);
  const targets: UnitInstance[] = [];
  for (const n of neighbors) {
    const other = getUnitAt(state, n.col, n.row);
    if (!other || other.faction !== unit.faction) continue;
    const oSpec = getUnitSpec(other.specId);
    if (oSpec.domain !== 'land') continue;
    const needsFuel = other.fuel < oSpec.maxFuel;
    const needsAmmo = oSpec.weapons.some((w, i) => (other.ammo[i] ?? 0) < w.maxAmmo);
    if (needsFuel || needsAmmo) {
      targets.push(other);
    }
  }
  return targets;
}

export function resupplyAdjacent(state: GameState, uid: string): GameState {
  if (state.result !== 'ongoing') return state;
  const unit = state.units.find((u) => u.uid === uid);
  if (!unit || unit.carriedBy || unit.faction !== state.activeFaction) return state;

  const targets = getResuppliableNeighbors(state, unit);
  if (targets.length === 0) return state;

  const targetIds = new Set(targets.map((t) => t.uid));
  const nextUnits = state.units.map((u) => {
    if (u.uid === uid) {
      return { ...u, hasActed: true };
    }
    if (targetIds.has(u.uid)) {
      const oSpec = getUnitSpec(u.specId);
      return {
        ...u,
        fuel: oSpec.maxFuel,
        ammo: oSpec.weapons.map((w) => w.maxAmmo),
      };
    }
    return u;
  });

  const spec = getUnitSpec(unit.specId);
  return {
    ...state,
    units: nextUnits,
    undoMove: null,
    log: appendLog(
      state.log,
      state.turn,
      unit.faction,
      `${spec.shortName}が隣接${targets.length}部隊の燃料・弾薬を補給`,
      'supply'
    ),
  };
}

export function canEvolveUnit(state: GameState, unit: UnitInstance): boolean {
  if (unit.hasActed || unit.carriedBy || unit.faction !== state.activeFaction) return false;
  const spec = getUnitSpec(unit.specId);
  if (!spec.evolveTo || spec.evolveXp === undefined || spec.evolveCost === undefined) {
    return false;
  }
  if (unit.xp < spec.evolveXp) return false;
  if (state.funds[unit.faction] < spec.evolveCost) return false;
  const tile = getTileAt(state, unit.col, unit.row);
  if (!tile || tile.owner !== unit.faction) return false;
  return getTerrainSpec(tile.terrain).producesDomain === spec.domain;
}

export function isHomeProductionFacility(tile: HexTile, faction: Faction): boolean {
  return (
    getTerrainSpec(tile.terrain).producesDomain !== null &&
    tile.owner === faction &&
    tile.initialOwner === faction
  );
}

export function canProduceAtTile(
  state: GameState,
  tile: HexTile,
  faction: Faction = state.activeFaction
): boolean {
  return (
    state.result === 'ongoing' &&
    isHomeProductionFacility(tile, faction) &&
    !getUnitAt(state, tile.col, tile.row)
  );
}

export function evolveUnit(state: GameState, uid: string): GameState {
  if (state.result !== 'ongoing') return state;
  const unit = state.units.find((u) => u.uid === uid);
  if (!unit || !canEvolveUnit(state, unit)) return state;

  const oldSpec = getUnitSpec(unit.specId);
  if (!oldSpec.evolveTo || oldSpec.evolveCost === undefined) return state;
  const newSpec = getUnitSpec(oldSpec.evolveTo);
  const cost = oldSpec.evolveCost;

  const nextUnits = state.units.map((u) =>
    u.uid === uid
      ? {
          ...u,
          specId: newSpec.id,
          hp: 10,
          fuel: newSpec.maxFuel,
          ammo: newSpec.weapons.map((w) => w.maxAmmo),
          hasActed: true,
        }
      : u
  );

  return {
    ...state,
    units: nextUnits,
    funds: {
      ...state.funds,
      [unit.faction]: state.funds[unit.faction] - cost,
    },
    undoMove: null,
    log: appendLog(
      state.log,
      state.turn,
      unit.faction,
      `${oldSpec.shortName}が${newSpec.shortName}へ機種転換・進化！`,
      'evolve'
    ),
  };
}

export function waitUnit(state: GameState, uid: string): GameState {
  if (state.result !== 'ongoing') return state;
  const unit = state.units.find((u) => u.uid === uid);
  if (!unit || unit.faction !== state.activeFaction) return state;
  return {
    ...state,
    units: state.units.map((u) => (u.uid === uid ? { ...u, hasActed: true } : u)),
    undoMove: null,
  };
}

export function produceUnit(
  state: GameState,
  specId: string,
  col: number,
  row: number
): GameState {
  if (state.result !== 'ongoing') return state;
  const tile = getTileAt(state, col, row);
  if (!tile || !canProduceAtTile(state, tile, state.activeFaction)) return state;

  const spec = getUnitSpec(specId);
  if (spec.faction !== state.activeFaction) return state;
  const producesDomain = getTerrainSpec(tile.terrain).producesDomain;
  if (!producesDomain || spec.domain !== producesDomain) return state;
  if (state.funds[state.activeFaction] < spec.cost) return state;

  const newUnit: UnitInstance = {
    uid: `u${state.nextUid}`,
    specId: spec.id,
    faction: state.activeFaction,
    col,
    row,
    hp: 10,
    fuel: spec.maxFuel,
    ammo: spec.weapons.map((w) => w.maxAmmo),
    xp: 0,
    hasMoved: true,
    hasActed: true,
  };

  return {
    ...state,
    units: [...state.units, newUnit],
    nextUid: state.nextUid + 1,
    funds: {
      ...state.funds,
      [state.activeFaction]: state.funds[state.activeFaction] - spec.cost,
    },
    stats: {
      ...state.stats,
      unitsProduced: {
        ...state.stats.unitsProduced,
        [state.activeFaction]: state.stats.unitsProduced[state.activeFaction] + 1,
      },
    },
    undoMove: null,
    log: appendLog(
      state.log,
      state.turn,
      state.activeFaction,
      `${spec.name}を生産配備（費用 ${spec.cost}）`,
      'produce'
    ),
  };
}

export function getFactionIncome(state: GameState, faction: Faction): number {
  let income = 0;
  for (const tile of state.tiles) {
    if (tile.owner === faction) {
      income += getTerrainSpec(tile.terrain).income;
    }
  }
  return income;
}

export function endTurn(state: GameState, rngFn: () => number = Math.random): GameState {
  if (state.result !== 'ongoing') return state;

  const nextFaction: Faction = state.activeFaction === 'germany' ? 'allies' : 'germany';
  const nextTurn = nextFaction === 'germany' ? state.turn + 1 : state.turn;

  let log = state.log;
  let weather = state.weather;
  let timeOfDay = state.timeOfDay;
  if (nextFaction === 'germany' && nextTurn <= state.maxTurns) {
    weather = nextWeather(state.weather, rngFn());
    if (weather !== state.weather) {
      log = appendLog(log, nextTurn, nextFaction, `天候が「${getWeatherLabel(weather)}」に変化`, 'info');
    }
    timeOfDay = getTimeOfDayForTurn(nextTurn);
    if (timeOfDay !== state.timeOfDay) {
      log = appendLog(
        log,
        nextTurn,
        nextFaction,
        `時間帯が「${getTimeOfDayLabel(timeOfDay)}」に移行`,
        'info'
      );
    }
  }

  if (nextTurn > state.maxTurns) {
    return {
      ...state,
      turn: state.maxTurns,
      result: 'draw',
      undoMove: null,
      log: appendLog(log, state.maxTurns, 'germany', '制限ターン到達・引き分け。', 'alert'),
    };
  }

  const income = getFactionIncome(state, nextFaction);
  let factionFunds = state.funds[nextFaction] + income;

  const occupiedKeys = new Set(state.units.map((u) => hexKey(u.col, u.row)));
  const nextTiles = state.tiles.map((t) => {
    if (t.maxCapture > 0 && t.captureProgress < t.maxCapture && !occupiedKeys.has(hexKey(t.col, t.row))) {
      return { ...t, captureProgress: t.maxCapture };
    }
    return t;
  });

  const nextUnits: UnitInstance[] = [];
  const nextStats = {
    unitsDestroyed: { ...state.stats.unitsDestroyed },
    unitsLost: { ...state.stats.unitsLost },
    unitsProduced: { ...state.stats.unitsProduced },
  };

  const friendlyCarriers = state.units.filter(
    (u) => !u.carriedBy && u.faction === nextFaction && Boolean(getUnitSpec(u.specId).canResupplyAir)
  );
  let carrierResuppliedCount = 0;
  const crashedTransportUids = new Set<string>();

  for (const u of state.units) {
    if (u.faction !== nextFaction) {
      nextUnits.push(u);
      continue;
    }

    if (u.carriedBy) {
      nextUnits.push({
        ...u,
        hasMoved: false,
        hasActed: false,
      });
      continue;
    }

    const spec = getUnitSpec(u.specId);
    const tile = getTileAt({ ...state, tiles: nextTiles }, u.col, u.row);
    const onFriendlyAirport = tile?.owner === nextFaction && tile.terrain === 'airport';
    const onFriendlyPort = tile?.owner === nextFaction && tile.terrain === 'port';
    const onFriendlyLandBase =
      tile?.owner === nextFaction &&
      (tile.terrain === 'city' ||
        tile.terrain === 'factory' ||
        tile.terrain === 'port' ||
        tile.terrain === 'hq');
    const adjacentFriendlyCarrier =
      spec.domain === 'air' &&
      friendlyCarriers.some(
        (c) => hexDistance({ col: u.col, row: u.row }, { col: c.col, row: c.row }) <= 1
      );

    let fuel = u.fuel;
    let ammo = [...u.ammo];
    let hp = u.hp;

    if (spec.domain === 'air' && !onFriendlyAirport && !adjacentFriendlyCarrier) {
      fuel = Math.max(0, fuel - 1);
      if (fuel <= 0) {
        log = appendLog(log, nextTurn, nextFaction, `${spec.shortName}が燃料切れで墜落！`, 'alert');
        nextStats.unitsLost[nextFaction] += 1;
        crashedTransportUids.add(u.uid);
        continue;
      }
    }

    if (
      (spec.domain === 'land' && onFriendlyLandBase) ||
      (spec.domain === 'air' && (onFriendlyAirport || adjacentFriendlyCarrier)) ||
      (spec.domain === 'sea' && onFriendlyPort)
    ) {
      const neededSupply =
        fuel < spec.maxFuel ||
        spec.weapons.some((w, i) => (ammo[i] ?? 0) < w.maxAmmo) ||
        hp < 10;
      fuel = spec.maxFuel;
      ammo = spec.weapons.map((w) => w.maxAmmo);
      if (hp < 10) {
        const want = Math.min(2, 10 - hp);
        const unitCost = Math.max(10, Math.floor(spec.cost * 0.1));
        const affordable = Math.min(want, Math.floor(factionFunds / unitCost));
        if (affordable > 0) {
          hp += affordable;
          factionFunds -= affordable * unitCost;
        }
      }
      if (adjacentFriendlyCarrier && !onFriendlyAirport && neededSupply) {
        carrierResuppliedCount += 1;
      }
    }

    nextUnits.push({
      ...u,
      hp,
      fuel,
      ammo,
      hasMoved: false,
      hasActed: false,
    });
  }

  let crashedCargoCount = 0;
  const survivingUnits =
    crashedTransportUids.size > 0
      ? nextUnits.filter((u) => {
          if (u.carriedBy && crashedTransportUids.has(u.carriedBy)) {
            crashedCargoCount += 1;
            return false;
          }
          return true;
        })
      : nextUnits;
  if (crashedCargoCount > 0) {
    nextStats.unitsLost[nextFaction] += crashedCargoCount;
    log = appendLog(
      log,
      nextTurn,
      nextFaction,
      `墜落に伴い搭載${crashedCargoCount}部隊も喪失！`,
      'alert'
    );
  }

  if (carrierResuppliedCount > 0) {
    log = appendLog(
      log,
      nextTurn,
      nextFaction,
      `空母が隣接航空機${carrierResuppliedCount}部隊へ洋上補給・整備`,
      'supply'
    );
  }

  // Turn-start automatic adjacent resupply for friendly land units (supply trucks remain unacted)
  const unitIdxByKey = new Map<string, number>();
  survivingUnits.forEach((u, idx) => {
    if (u.carriedBy) return;
    unitIdxByKey.set(hexKey(u.col, u.row), idx);
  });
  const autoResuppliedUids = new Set<string>();
  for (const u of survivingUnits) {
    if (u.faction !== nextFaction || u.carriedBy) continue;
    const spec = getUnitSpec(u.specId);
    if (!spec.canResupply) continue;
    const neighbors = getNeighbors(u.col, u.row, state.width, state.height);
    for (const n of neighbors) {
      const targetIdx = unitIdxByKey.get(hexKey(n.col, n.row));
      if (targetIdx === undefined) continue;
      const target = survivingUnits[targetIdx];
      if (!target || target.faction !== nextFaction || target.carriedBy) continue;
      const targetSpec = getUnitSpec(target.specId);
      if (targetSpec.domain !== 'land') continue;
      const needsFuel = target.fuel < targetSpec.maxFuel;
      const needsAmmo = targetSpec.weapons.some((w, i) => (target.ammo[i] ?? 0) < w.maxAmmo);
      if (!needsFuel && !needsAmmo) continue;
      survivingUnits[targetIdx] = {
        ...target,
        fuel: targetSpec.maxFuel,
        ammo: targetSpec.weapons.map((w) => w.maxAmmo),
      };
      autoResuppliedUids.add(target.uid);
    }
  }
  if (autoResuppliedUids.size > 0) {
    log = appendLog(
      log,
      nextTurn,
      nextFaction,
      `補給車がターン開始時に隣接${autoResuppliedUids.size}部隊の燃料・弾薬を自動補給`,
      'supply'
    );
  }

  const logisticsState: GameState = {
    ...state,
    turn: nextTurn,
    activeFaction: nextFaction,
    weather,
    timeOfDay,
    tiles: nextTiles,
    units: survivingUnits,
  };
  for (const u of survivingUnits) {
    if (u.faction !== nextFaction || u.carriedBy) continue;
    const spec = getUnitSpec(u.specId);
    const logistics = getUnitLogisticsStatus(logisticsState, u);
    if (logistics.airReturn?.critical) {
      log = appendLog(
        log,
        nextTurn,
        nextFaction,
        `${spec.shortName}が帰還限界！（残燃料${u.fuel}${
          logistics.airReturn.requiredFuel !== null
            ? ` / 帰還目安${logistics.airReturn.requiredFuel}`
            : ' / 自軍空港なし'
        }）`,
        'alert'
      );
    } else if (logistics.airReturn?.warning) {
      log = appendLog(
        log,
        nextTurn,
        nextFaction,
        `${spec.shortName}が航続警戒（残燃料${u.fuel} / 帰還目安${logistics.airReturn.requiredFuel}）`,
        'alert'
      );
    }
    if (logistics.ammoOut) {
      log = appendLog(
        log,
        nextTurn,
        nextFaction,
        `${spec.shortName}が弾切れ状態！補給が必要です`,
        'alert'
      );
    }
  }

  const nextState: GameState = {
    ...state,
    turn: nextTurn,
    activeFaction: nextFaction,
    weather,
    timeOfDay,
    tiles: nextTiles,
    units: survivingUnits,
    funds: {
      ...state.funds,
      [nextFaction]: factionFunds,
    },
    undoMove: null,
    stats: nextStats,
    log: appendLog(
      log,
      nextTurn,
      nextFaction,
      `${nextFaction === 'germany' ? 'ドイツ軍' : '連合軍'} ターン${nextTurn}（収入+${income}）`,
      'info'
    ),
  };

  const result = evaluateGameResult(nextState);
  return result !== nextState.result ? { ...nextState, result } : nextState;
}
