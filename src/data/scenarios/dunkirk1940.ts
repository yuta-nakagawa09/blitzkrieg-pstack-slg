import type { ScenarioDef } from '@/engine/types';

/**
 * Scenario 4: ダンケルク包囲戦 (1940年5月)
 * Encirclement battle against a fortified Allied pocket with RAF air cover in rain.
 */
export const SCENARIO_DUNKIRK: ScenarioDef = {
  id: 'dunkirk_1940',
  name: '第4作戦：ダンケルク包囲戦',
  subtitle: '1940年5月 — 悪天候下の橋頭堡攻略と制空権争奪',
  description:
    '雨天で視界と装輪移動が制限される中、英仏連合軍の防衛線と強力な航空傘を突破して北東の司令部(14,4)を制圧せよ。',
  width: 16,
  height: 12,
  maxTurns: 20,
  majorVictoryTurn: 11,
  initialWeather: 'rain',
  initialFunds: {
    germany: 1500,
    allies: 1400,
  },
  defaultTerrain: 'plain',
  tileRows: [
    //0123456789012345
    '.........wwwwwww', // row 0
    '....ff....ww...A', // row 1
    'A..f..rA..w..c..', // row 2
    '.rFrrrr..wb.rF..', // row 3
    '.r..c..r..w..rH.', // row 4
    '.H..f..c..w.cr..', // row 5
    '.r....f..ww..r..', // row 6
    '.r..c...wb..rF..', // row 7
    '.rFrrrrrr..rr...', // row 8
    '..f....c..f..c..', // row 9
    'A...ff..A.ff...A', // row 10
    '.......ff.......', // row 11
  ],
  owners: [
    // Germany (West)
    { col: 1, row: 5, owner: 'germany' },
    { col: 2, row: 3, owner: 'germany' },
    { col: 2, row: 8, owner: 'germany' },
    { col: 0, row: 2, owner: 'germany' },
    { col: 0, row: 10, owner: 'germany' },
    { col: 4, row: 4, owner: 'germany' },
    { col: 4, row: 7, owner: 'germany' },
    // Allies (East pocket)
    { col: 14, row: 4, owner: 'allies' },
    { col: 13, row: 3, owner: 'allies' },
    { col: 13, row: 7, owner: 'allies' },
    { col: 15, row: 1, owner: 'allies' },
    { col: 15, row: 10, owner: 'allies' },
    { col: 13, row: 2, owner: 'allies' },
    { col: 12, row: 5, owner: 'allies' },
    { col: 13, row: 9, owner: 'allies' },
  ],
  units: [
    // Germany (10)
    { specId: 'ger_inf', col: 6, row: 5 },
    { specId: 'ger_inf', col: 6, row: 9 },
    { specId: 'ger_pz2', col: 6, row: 3 },
    { specId: 'ger_pz3', col: 6, row: 8 },
    { specId: 'ger_pz4', col: 5, row: 4 },
    { specId: 'ger_art', col: 5, row: 5 },
    { specId: 'ger_flak', col: 5, row: 3 },
    { specId: 'ger_bf109', col: 1, row: 2 },
    { specId: 'ger_ju87', col: 2, row: 2 },
    { specId: 'ger_supply', col: 4, row: 6 },
    // Allies (10)
    { specId: 'all_inf', col: 11, row: 3 },
    { specId: 'all_inf', col: 10, row: 7 },
    { specId: 'all_inf', col: 12, row: 5 },
    { specId: 'all_r35', col: 11, row: 7 },
    { specId: 'all_s35', col: 12, row: 4 },
    { specId: 'all_art', col: 13, row: 5 },
    { specId: 'all_aa', col: 12, row: 3 },
    { specId: 'all_hurricane', col: 14, row: 1 },
    { specId: 'all_hurricane', col: 14, row: 2 },
    { specId: 'all_blenheim', col: 15, row: 2 },
  ],
};
