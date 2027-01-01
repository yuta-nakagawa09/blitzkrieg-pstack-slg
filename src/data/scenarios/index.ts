import { SCENARIO_1 } from '@/data/scenario1';
import { SCENARIO_ARDENNES } from '@/data/scenarios/ardennes1940';
import { SCENARIO_DUNKIRK } from '@/data/scenarios/dunkirk1940';
import { SCENARIO_LOW_COUNTRIES } from '@/data/scenarios/lowCountries1940';
import { SCENARIO_NORWAY } from '@/data/scenarios/norway1940';
import type { ScenarioDef } from '@/engine/types';

export const SCENARIOS: ScenarioDef[] = [
  SCENARIO_1,
  SCENARIO_LOW_COUNTRIES,
  SCENARIO_ARDENNES,
  SCENARIO_DUNKIRK,
  SCENARIO_NORWAY,
];

export function getScenarioById(id: string): ScenarioDef | undefined {
  return SCENARIOS.find((s) => s.id === id);
}

export { SCENARIO_1, SCENARIO_LOW_COUNTRIES, SCENARIO_ARDENNES, SCENARIO_DUNKIRK, SCENARIO_NORWAY };
