import type { ScenarioDef } from '@/engine/types';

/**
 * Scenario 1: ポーランド国境突破 (1939年9月)
 * 16 x 12 flat-top hex map.
 * Legend:
 *  . = plain, f = forest, r = road, w = river, b = bridge,
 *  m = mountain, c = city, F = factory, A = airport, H = hq
 */
export const SCENARIO_1: ScenarioDef = {
  id: 'poland_1939',
  name: '第1作戦：ポーランド国境突破',
  subtitle: '1939年9月 — 欧州電撃戦の幕開け',
  description:
    '中央の河川と山岳を越え、南北の橋梁を確保せよ。航空支援と砲兵の連携で敵司令部(14,6)を制圧すれば勝利となる。',
  width: 16,
  height: 12,
  maxTurns: 20,
  majorVictoryTurn: 10,
  initialWeather: 'clear',
  initialFunds: {
    germany: 1200,
    allies: 1000,
  },
  defaultTerrain: 'plain',
  tileRows: [
    //0123456789012345
    '...ff..w...ff...', // row 0
    '..f..f.w..f..f..', // row 1
    'A...r.Aw......fA', // row 2
    '.rFrrr.b.rrrrF..', // row 3
    '.r..c..w...c.r..', // row 4
    '.H..f.cw..f..r..', // row 5
    '.r...f.m.c...rH.', // row 6
    '.r..f..m..f..r..', // row 7
    '.rF.c..rb..c.r..', // row 8
    '...ff..ww..ffF..', // row 9
    'A.f...f.wA.f..fA', // row 10
    '......f.w.......', // row 11
  ],
  owners: [
    // Germany (West)
    { col: 1, row: 5, owner: 'germany' },
    { col: 2, row: 3, owner: 'germany' },
    { col: 2, row: 8, owner: 'germany' },
    { col: 0, row: 2, owner: 'germany' },
    { col: 0, row: 10, owner: 'germany' },
    { col: 4, row: 4, owner: 'germany' },
    { col: 4, row: 8, owner: 'germany' },
    // Allies (East)
    { col: 14, row: 6, owner: 'allies' },
    { col: 13, row: 3, owner: 'allies' },
    { col: 13, row: 9, owner: 'allies' },
    { col: 15, row: 2, owner: 'allies' },
    { col: 15, row: 10, owner: 'allies' },
    { col: 11, row: 4, owner: 'allies' },
    { col: 11, row: 8, owner: 'allies' },
  ],
  units: [
    // Germany initial force (9 units)
    { specId: 'ger_inf', col: 5, row: 5 },
    { specId: 'ger_inf', col: 5, row: 8 },
    { specId: 'ger_pz2', col: 5, row: 3 },
    { specId: 'ger_pz3', col: 5, row: 7 },
    { specId: 'ger_art', col: 4, row: 5 },
    { specId: 'ger_flak', col: 3, row: 4 },
    { specId: 'ger_bf109', col: 1, row: 2 },
    { specId: 'ger_ju87', col: 2, row: 2 },
    { specId: 'ger_supply', col: 3, row: 6 },

    // Allies initial force (8 units)
    { specId: 'all_inf', col: 10, row: 6 },
    { specId: 'all_inf', col: 9, row: 3 },
    { specId: 'all_r35', col: 9, row: 8 },
    { specId: 'all_s35', col: 10, row: 4 },
    { specId: 'all_art', col: 11, row: 5 },
    { specId: 'all_aa', col: 12, row: 4 },
    { specId: 'all_hurricane', col: 14, row: 2 },
    { specId: 'all_blenheim', col: 14, row: 3 },
  ],
};
