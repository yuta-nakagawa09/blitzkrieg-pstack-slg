import type { ScenarioDef } from '@/engine/types';

/**
 * Scenario 2: 低地諸国電撃突破 (1940年5月)
 * Twin canal/river lines at cols 5 & 10-11 with multiple bridge crossings.
 */
export const SCENARIO_LOW_COUNTRIES: ScenarioDef = {
  id: 'low_countries_1940',
  name: '第2作戦：低地諸国電撃突破',
  subtitle: '1940年5月 — 運河網と橋梁を巡る機甲電撃戦',
  description:
    '南北に走る二重の運河網を突破し、中央都市群を制圧せよ。橋梁争奪戦では機甲部隊の機動と砲兵・航空支援の連携が鍵となる。',
  width: 16,
  height: 12,
  maxTurns: 22,
  majorVictoryTurn: 12,
  initialWeather: 'clear',
  initialFunds: {
    germany: 1400,
    allies: 1200,
  },
  defaultTerrain: 'plain',
  tileRows: [
    //0123456789012345
    '..f..w....w..ff.', // row 0
    '.f...w.Af.w...f.', // row 1
    'A..r.b.rc.b..r.A', // row 2
    '.rFrrr..r..rrF..', // row 3
    '.r..cw.fr.wc.r..', // row 4
    '.H..rw..c..w.r..', // row 5
    '.r..fb..r..b.rH.', // row 6
    '.r..cw..f..w.r..', // row 7
    '.rF.rr..c..rrF..', // row 8
    '..f..w.rb.w..f..', // row 9
    'A...fw.A..wf...A', // row 10
    '.....w....w.....', // row 11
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
    // Allies (East)
    { col: 14, row: 6, owner: 'allies' },
    { col: 13, row: 3, owner: 'allies' },
    { col: 13, row: 8, owner: 'allies' },
    { col: 15, row: 2, owner: 'allies' },
    { col: 15, row: 10, owner: 'allies' },
    { col: 11, row: 4, owner: 'allies' },
  ],
  units: [
    // Germany (10)
    { specId: 'ger_inf', col: 4, row: 5 },
    { specId: 'ger_inf', col: 4, row: 8 },
    { specId: 'ger_pz2', col: 4, row: 2 },
    { specId: 'ger_pz3', col: 4, row: 3 },
    { specId: 'ger_pz4', col: 3, row: 6 },
    { specId: 'ger_art', col: 3, row: 5 },
    { specId: 'ger_flak', col: 3, row: 4 },
    { specId: 'ger_bf109', col: 1, row: 2 },
    { specId: 'ger_ju87', col: 2, row: 2 },
    { specId: 'ger_supply', col: 2, row: 5 },
    // Allies (9)
    { specId: 'all_inf', col: 8, row: 5 },
    { specId: 'all_inf', col: 8, row: 2 },
    { specId: 'all_inf', col: 9, row: 8 },
    { specId: 'all_r35', col: 9, row: 6 },
    { specId: 'all_s35', col: 9, row: 3 },
    { specId: 'all_art', col: 12, row: 5 },
    { specId: 'all_aa', col: 11, row: 3 },
    { specId: 'all_hurricane', col: 14, row: 2 },
    { specId: 'all_blenheim', col: 14, row: 3 },
  ],
};
