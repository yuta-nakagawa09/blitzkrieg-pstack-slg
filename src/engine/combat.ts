import { getTerrainSpec } from '@/data/terrains';
import { getUnitSpec } from '@/data/units';
import { getEnvironmentAttackModifier } from '@/engine/environment';
import { hexDistance } from '@/engine/hex';
import { getTileAt } from '@/engine/movement';
import { isUnitVisible } from '@/engine/visibility';
import type {
  ArmorClass,
  CombatForecast,
  CombatResult,
  Domain,
  GameState,
  UnitInstance,
  UnitSpec,
  WeaponSpec,
} from '@/engine/types';

export const RANK_NAMES = ['新兵', '熟練', '精鋭', 'エース'] as const;

export function getUnitRank(xp: number): number {
  if (xp >= 220) return 3;
  if (xp >= 120) return 2;
  if (xp >= 50) return 1;
  return 0;
}

export function getRankName(xp: number): string {
  return RANK_NAMES[getUnitRank(xp)] ?? '新兵';
}

export function isLongRangeWeapon(weapon: WeaponSpec): boolean {
  return weapon.maxRange > 1;
}

export function isLongRangeUnit(spec: UnitSpec): boolean {
  return spec.weapons.some(isLongRangeWeapon);
}

export function canUnitFireAfterMove(spec: UnitSpec): boolean {
  return spec.canMoveAndFire && !isLongRangeUnit(spec);
}

export function selectBestWeapon(
  spec: UnitSpec,
  ammo: number[],
  targetArmorClass: ArmorClass,
  distance: number,
  movedThisTurn = false
): number | null {
  let bestIdx: number | null = null;
  let bestPower = 0;

  for (let i = 0; i < spec.weapons.length; i++) {
    const w = spec.weapons[i];
    if (!w) continue;
    if (movedThisTurn && isLongRangeWeapon(w)) continue;
    if ((ammo[i] ?? 0) <= 0) continue;
    if (distance < w.minRange || distance > w.maxRange) continue;
    const power = w.power[targetArmorClass] ?? 0;
    if (power > bestPower) {
      bestPower = power;
      bestIdx = i;
    }
  }
  return bestIdx;
}

export function canAttackTarget(
  _state: GameState,
  attacker: UnitInstance,
  defender: UnitInstance,
  movedThisTurn: boolean
): boolean {
  if (attacker.faction === defender.faction) return false;
  if (attacker.hasActed) return false;

  const atkSpec = getUnitSpec(attacker.specId);
  if (movedThisTurn && !canUnitFireAfterMove(atkSpec)) return false;

  const defSpec = getUnitSpec(defender.specId);
  const dist = hexDistance({ col: attacker.col, row: attacker.row }, { col: defender.col, row: defender.row });
  const weaponIdx = selectBestWeapon(atkSpec, attacker.ammo, defSpec.armorClass, dist, movedThisTurn);
  return weaponIdx !== null;
}

export function getAttackableTargets(
  state: GameState,
  unit: UnitInstance,
  movedThisTurn: boolean
): UnitInstance[] {
  if (unit.hasActed || unit.carriedBy) return [];
  return state.units.filter((other) => {
    if (other.faction === unit.faction || other.carriedBy) return false;
    if (state.fogOfWar && !isUnitVisible(state, other, unit.faction)) return false;
    return canAttackTarget(state, unit, other, movedThisTurn);
  });
}

function computeRawDamage(
  weaponPower: number,
  unitHp: number,
  unitXp: number,
  attackerDomain: Domain,
  defenderDomain: Domain,
  isIndirectWeapon: boolean,
  defenderTerrainDef: number,
  weather: GameState['weather'],
  timeOfDay: GameState['timeOfDay'],
  variance = 1.0
): number {
  const rank = getUnitRank(unitXp);
  const envMod = getEnvironmentAttackModifier(attackerDomain, isIndirectWeapon, weather, timeOfDay);
  const rawOffense = weaponPower * (unitHp / 10) * (1 + rank * 0.1) * envMod * variance;
  const effectiveDef = defenderDomain === 'air' ? 0 : defenderTerrainDef;
  const defenseFactor = 1 - effectiveDef;
  const scaled = (rawOffense * defenseFactor) / 10;
  if (scaled >= 0.35 && scaled < 0.5) {
    return 1;
  }
  return Math.max(0, Math.round(scaled));
}

export function forecastCombat(
  state: GameState,
  attacker: UnitInstance,
  defender: UnitInstance
): CombatForecast | null {
  const atkSpec = getUnitSpec(attacker.specId);
  const defSpec = getUnitSpec(defender.specId);
  const dist = hexDistance({ col: attacker.col, row: attacker.row }, { col: defender.col, row: defender.row });

  const atkWeaponIdx = selectBestWeapon(atkSpec, attacker.ammo, defSpec.armorClass, dist);
  if (atkWeaponIdx === null) return null;
  const atkWeapon = atkSpec.weapons[atkWeaponIdx];
  if (!atkWeapon) return null;

  const atkTile = getTileAt(state, attacker.col, attacker.row);
  const defTile = getTileAt(state, defender.col, defender.row);
  const atkDef = atkTile ? getTerrainSpec(atkTile.terrain).defense : 0;
  const defDef = defTile ? getTerrainSpec(defTile.terrain).defense : 0;

  const rawAtkDmg = computeRawDamage(
    atkWeapon.power[defSpec.armorClass],
    attacker.hp,
    attacker.xp,
    atkSpec.domain,
    defSpec.domain,
    atkWeapon.maxRange > 1,
    defDef,
    state.weather,
    state.timeOfDay,
    1.0
  );
  const expectedAttackerDmg = Math.min(defender.hp, rawAtkDmg);
  const defenderSurvivesHp = defender.hp - expectedAttackerDmg;

  let canCounter = false;
  let defWeaponIdx: number | null = null;
  let defWeaponName: string | null = null;
  let expectedDefenderDmg = 0;

  if (defenderSurvivesHp > 0) {
    const candidateIdx = selectBestWeapon(defSpec, defender.ammo, atkSpec.armorClass, dist);
    const defWeapon = candidateIdx !== null ? defSpec.weapons[candidateIdx] : undefined;
    if (candidateIdx !== null && defWeapon) {
      canCounter = true;
      defWeaponIdx = candidateIdx;
      defWeaponName = defWeapon.name;
      const rawDefDmg = computeRawDamage(
        defWeapon.power[atkSpec.armorClass],
        defenderSurvivesHp,
        defender.xp,
        defSpec.domain,
        atkSpec.domain,
        defWeapon.maxRange > 1,
        atkDef,
        state.weather,
        state.timeOfDay,
        1.0
      );
      expectedDefenderDmg = Math.min(attacker.hp, rawDefDmg);
    }
  }

  return {
    attackerUid: attacker.uid,
    defenderUid: defender.uid,
    attackerWeaponIndex: atkWeaponIdx,
    attackerWeaponName: atkWeapon.name,
    defenderWeaponIndex: defWeaponIdx,
    defenderWeaponName: defWeaponName,
    expectedAttackerDmg,
    expectedDefenderDmg,
    attackerSurvivesHp: attacker.hp - expectedDefenderDmg,
    defenderSurvivesHp,
    canCounter,
    defenderTerrainDef: defSpec.domain === 'air' ? 0 : defDef,
    attackerTerrainDef: atkSpec.domain === 'air' ? 0 : atkDef,
    distance: dist,
  };
}

export function resolveCombat(
  state: GameState,
  attacker: UnitInstance,
  defender: UnitInstance,
  rngFn: () => number = Math.random
): { nextState: GameState; result: CombatResult } | null {
  const atkSpec = getUnitSpec(attacker.specId);
  if (attacker.hasMoved && !canUnitFireAfterMove(atkSpec)) return null;
  const defSpec = getUnitSpec(defender.specId);
  const dist = hexDistance({ col: attacker.col, row: attacker.row }, { col: defender.col, row: defender.row });

  const atkWeaponIdx = selectBestWeapon(atkSpec, attacker.ammo, defSpec.armorClass, dist, attacker.hasMoved);
  if (atkWeaponIdx === null) return null;
  const atkWeapon = atkSpec.weapons[atkWeaponIdx];
  if (!atkWeapon) return null;

  const atkTile = getTileAt(state, attacker.col, attacker.row);
  const defTile = getTileAt(state, defender.col, defender.row);
  const atkTerrain = atkTile?.terrain ?? 'plain';
  const defTerrain = defTile?.terrain ?? 'plain';
  const atkDef = getTerrainSpec(atkTerrain).defense;
  const defDef = getTerrainSpec(defTerrain).defense;

  const atkVar = 0.92 + rngFn() * 0.16;
  const atkDmg = Math.min(
    defender.hp,
    computeRawDamage(
      atkWeapon.power[defSpec.armorClass],
      attacker.hp,
      attacker.xp,
      atkSpec.domain,
      defSpec.domain,
      atkWeapon.maxRange > 1,
      defDef,
      state.weather,
      state.timeOfDay,
      atkVar
    )
  );

  const defenderStartHp = defender.hp;
  const attackerStartHp = attacker.hp;
  const defenderEndHp = defenderStartHp - atkDmg;
  const defenderDestroyed = defenderEndHp <= 0;

  let countered = false;
  let defWeaponIdx: number | null = null;
  let defWeaponName: string | null = null;
  let defDmg = 0;

  if (!defenderDestroyed) {
    const candidateIdx = selectBestWeapon(defSpec, defender.ammo, atkSpec.armorClass, dist);
    const defWeapon = candidateIdx !== null ? defSpec.weapons[candidateIdx] : undefined;
    if (candidateIdx !== null && defWeapon) {
      countered = true;
      defWeaponIdx = candidateIdx;
      defWeaponName = defWeapon.name;
      const defVar = 0.92 + rngFn() * 0.16;
      defDmg = Math.min(
        attackerStartHp,
        computeRawDamage(
          defWeapon.power[atkSpec.armorClass],
          defenderEndHp,
          defender.xp,
          defSpec.domain,
          atkSpec.domain,
          defWeapon.maxRange > 1,
          atkDef,
          state.weather,
          state.timeOfDay,
          defVar
        )
      );
    }
  }

  const attackerEndHp = attackerStartHp - defDmg;
  const attackerDestroyed = attackerEndHp <= 0;

  const atkOldRank = getUnitRank(attacker.xp);
  const defOldRank = getUnitRank(defender.xp);
  const attackerXpGained = atkDmg * 8 + (defenderDestroyed ? 25 : 0);
  const defenderXpGained = countered ? defDmg * 8 + (attackerDestroyed ? 25 : 0) : 0;
  const attackerNewXp = attacker.xp + attackerXpGained;
  const defenderNewXp = defender.xp + defenderXpGained;
  const attackerNewRank = getUnitRank(attackerNewXp);
  const defenderNewRank = getUnitRank(defenderNewXp);

  const destroyedUids = new Set<string>();
  if (defenderDestroyed) destroyedUids.add(defender.uid);
  if (attackerDestroyed) destroyedUids.add(attacker.uid);

  let attackerCargoLost = 0;
  let defenderCargoLost = 0;
  const nextUnits: UnitInstance[] = [];
  for (const u of state.units) {
    if (u.carriedBy && destroyedUids.has(u.carriedBy)) {
      if (u.carriedBy === defender.uid) defenderCargoLost += 1;
      else if (u.carriedBy === attacker.uid) attackerCargoLost += 1;
      continue;
    }
    if (u.uid === attacker.uid) {
      if (attackerDestroyed) continue;
      const nextAmmo = [...u.ammo];
      nextAmmo[atkWeaponIdx] = Math.max(0, (nextAmmo[atkWeaponIdx] ?? 0) - 1);
      nextUnits.push({
        ...u,
        hp: attackerEndHp,
        ammo: nextAmmo,
        xp: attackerNewXp,
        hasActed: true,
      });
    } else if (u.uid === defender.uid) {
      if (defenderDestroyed) continue;
      const nextAmmo = [...u.ammo];
      if (countered && defWeaponIdx !== null) {
        nextAmmo[defWeaponIdx] = Math.max(0, (nextAmmo[defWeaponIdx] ?? 0) - 1);
      }
      nextUnits.push({
        ...u,
        hp: defenderEndHp,
        ammo: nextAmmo,
        xp: defenderNewXp,
      });
    } else {
      nextUnits.push(u);
    }
  }

  const nextStats = {
    unitsDestroyed: { ...state.stats.unitsDestroyed },
    unitsLost: { ...state.stats.unitsLost },
    unitsProduced: { ...state.stats.unitsProduced },
  };
  if (defenderDestroyed) {
    nextStats.unitsDestroyed[attacker.faction] += 1 + defenderCargoLost;
    nextStats.unitsLost[defender.faction] += 1 + defenderCargoLost;
  }
  if (attackerDestroyed) {
    nextStats.unitsDestroyed[defender.faction] += 1 + attackerCargoLost;
    nextStats.unitsLost[attacker.faction] += 1 + attackerCargoLost;
  }

  const result: CombatResult = {
    attackerUid: attacker.uid,
    defenderUid: defender.uid,
    attackerSpecId: attacker.specId,
    defenderSpecId: defender.specId,
    attackerFaction: attacker.faction,
    defenderFaction: defender.faction,
    attackerStartHp,
    defenderStartHp,
    attackerEndHp,
    defenderEndHp,
    attackerDamageDealt: atkDmg,
    defenderDamageDealt: defDmg,
    attackerWeaponName: atkWeapon.name,
    defenderWeaponName: defWeaponName,
    attackerWeaponIndex: atkWeaponIdx,
    defenderWeaponIndex: defWeaponIdx,
    countered,
    attackerDestroyed,
    defenderDestroyed,
    attackerXpGained,
    defenderXpGained,
    attackerRankedUp: !attackerDestroyed && attackerNewRank > atkOldRank,
    defenderRankedUp: !defenderDestroyed && defenderNewRank > defOldRank,
    attackerNewRank,
    defenderNewRank,
    attackerTerrain: atkTerrain,
    defenderTerrain: defTerrain,
    distance: dist,
    attackerCargoLost,
    defenderCargoLost,
  };

  const nextState: GameState = {
    ...state,
    units: nextUnits,
    stats: nextStats,
    undoMove: null,
  };

  return { nextState, result };
}
