import type { Domain, MoveType, TerrainType, TimeOfDay, WeatherType } from '@/engine/types';

export const TIME_OF_DAY_CYCLE: readonly TimeOfDay[] = ['day', 'day', 'dusk', 'night'];

const INITIAL_CYCLE_OFFSET: Record<TimeOfDay, number> = {
  day: 0,
  dusk: 2,
  night: 3,
};

export function getTimeOfDayForTurn(turn: number, initial: TimeOfDay = 'day'): TimeOfDay {
  const offset = INITIAL_CYCLE_OFFSET[initial];
  const idx = (offset + Math.max(0, turn - 1)) % TIME_OF_DAY_CYCLE.length;
  return TIME_OF_DAY_CYCLE[idx] ?? 'day';
}

export function nextWeather(current: WeatherType, rng: number): WeatherType {
  if (current === 'clear') {
    if (rng < 0.65) return 'clear';
    if (rng < 0.85) return 'cloudy';
    if (rng < 0.94) return 'rain';
    return 'snow';
  }
  if (current === 'cloudy') {
    if (rng < 0.4) return 'clear';
    if (rng < 0.7) return 'cloudy';
    if (rng < 0.88) return 'rain';
    return 'snow';
  }
  if (current === 'rain') {
    if (rng < 0.35) return 'cloudy';
    if (rng < 0.6) return 'clear';
    if (rng < 0.88) return 'rain';
    return 'snow';
  }
  // snow
  if (rng < 0.4) return 'cloudy';
  if (rng < 0.6) return 'clear';
  if (rng < 0.85) return 'snow';
  return 'rain';
}

export function getWeatherLabel(weather: WeatherType): string {
  if (weather === 'clear') return '晴天';
  if (weather === 'cloudy') return '曇天';
  if (weather === 'rain') return '雨天(泥濘)';
  return '雪天(積雪)';
}

export function getTimeOfDayLabel(timeOfDay: TimeOfDay): string {
  if (timeOfDay === 'day') return '昼';
  if (timeOfDay === 'dusk') return '夕';
  return '夜';
}

export function getVisionPenalty(weather: WeatherType, timeOfDay: TimeOfDay): number {
  return (weather === 'rain' || weather === 'snow' ? 1 : 0) + (timeOfDay === 'night' ? 1 : 0);
}

export function getEffectiveVisionRadius(
  baseVision: number,
  weather: WeatherType,
  timeOfDay: TimeOfDay
): number {
  const minRadius = timeOfDay === 'night' ? 1 : 2;
  return Math.max(minRadius, baseVision - getVisionPenalty(weather, timeOfDay));
}

export function getWeatherMoveCostDelta(
  terrain: TerrainType,
  moveType: MoveType,
  weather: WeatherType
): number {
  if (weather === 'rain') {
    if (moveType === 'wheeled' && (terrain === 'plain' || terrain === 'forest')) {
      return 1.0;
    }
    if (moveType === 'tracked' && (terrain === 'plain' || terrain === 'forest')) {
      return 0.5;
    }
    return 0;
  }

  if (weather === 'snow') {
    if (moveType === 'air') {
      return 0.5;
    }
    if (moveType === 'wheeled') {
      if (terrain === 'plain' || terrain === 'forest') return 1.0;
      if (terrain === 'road' || terrain === 'bridge') return 0.5;
      return 0;
    }
    if (moveType === 'tracked') {
      if (
        terrain === 'plain' ||
        terrain === 'forest' ||
        terrain === 'road' ||
        terrain === 'bridge'
      ) {
        return 0.5;
      }
      return 0;
    }
    if (moveType === 'foot') {
      if (terrain === 'plain' || terrain === 'forest' || terrain === 'mountain') {
        return 0.5;
      }
      return 0;
    }
  }

  return 0;
}

export function getEnvironmentAttackModifier(
  attackerDomain: Domain,
  isIndirectWeapon: boolean,
  weather: WeatherType,
  timeOfDay: TimeOfDay
): number {
  let mod = 1.0;
  if (attackerDomain === 'air') {
    if (weather === 'rain') mod *= 0.85;
    else if (weather === 'snow') mod *= 0.7;
    if (timeOfDay === 'dusk') mod *= 0.9;
    else if (timeOfDay === 'night') mod *= 0.75;
  } else if (isIndirectWeapon) {
    if (weather === 'snow') mod *= 0.9;
    if (timeOfDay === 'dusk') mod *= 0.9;
    else if (timeOfDay === 'night') mod *= 0.8;
  } else {
    if (timeOfDay === 'night') mod *= 0.9;
  }
  return Math.round(mod * 100) / 100;
}

export function getEnvironmentEffectSummary(
  weather: WeatherType,
  timeOfDay: TimeOfDay
): string {
  const effects: string[] = [];
  if (weather === 'rain') {
    effects.push('泥濘(装輪+1/装軌+0.5)', '航空攻撃-15%', '視界-1');
  } else if (weather === 'snow') {
    effects.push('積雪(移動増・航空+0.5)', '航空攻撃-30%', '間接砲撃-10%', '視界-1');
  }
  if (timeOfDay === 'dusk') {
    effects.push('夕刻(航空/砲撃-10%)');
  } else if (timeOfDay === 'night') {
    effects.push('夜間(視界-1・航空-25%・砲撃-20%・直接-10%)');
  }
  const header = `${getWeatherLabel(weather)}・${getTimeOfDayLabel(timeOfDay)}`;
  if (effects.length === 0) {
    return `${header}: 環境ペナルティなし`;
  }
  return `${header}: ${effects.join(' / ')}`;
}
