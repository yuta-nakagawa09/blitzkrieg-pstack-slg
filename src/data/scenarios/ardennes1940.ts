import type { ScenarioDef } from '@/engine/types';

/**
 * Scenario 3: アルデンヌの森突破 (1940年5月)
 * Dense forest and mountain bottlenecks leading to the Meuse river bridges.
 */
export const SCENARIO_ARDENNES: ScenarioDef = {
  id: 'ardennes_1940',
  name: '第3作戦：アルデンヌの森突破',
  subtitle: '1940年5月 — 密林と山岳を抜ける奇襲強行渡河',
  description:
    '連合軍が手薄と見込んだアルデンヌの密林・山岳地帯を突破し、ムーズ川（第9列）の南北橋梁を確保して敵司令部を突け。',
  width: 16,
  height: 12,
  maxTurns: 24,
  majorVictoryTurn: 13,
  initialWeather: 'cloudy',
  initialFunds: {
    germany: 1500,
    allies: 1300,
  },
  defaultTerrain: 'plain',
  tileRows: [
    //0123456789012345
    '..mffmf..w..ff..', // row 0
    '.ffmfff..w.f..f.', // row 1
    'A..frrfA.w...f.A', // row 2
    '.rFrrfrr.b.rrrF.', // row 3
    '.r..fff..w..c.r.', // row 4
    '.H..fmc.fw....r.', // row 5
    '.r..fmm.cw...rH.', // row 6
    '.r..fff..w..f.r.', // row 7
    '.rF.frrrrb.rrrF.', // row 8
    '..f.fmf..w..c.f.', // row 9
    'A..ffmf..w.Aff.A', // row 10
    '....mm...w......', // row 11
  ],
  owners: [
    // Germany (West)
    { col: 1, row: 5, owner: 'germany' },
    { col: 2, row: 3, owner: 'germany' },
    { col: 2, row: 8, owner: 'germany' },
    { col: 0, row: 2, owner: 'germany' },
    { col: 0, row: 10, owner: 'germany' },
    { col: 6, row: 5, owner: 'germany' },
    // Allies (East)
    { col: 14, row: 6, owner: 'allies' },
    { col: 14, row: 3, owner: 'allies' },
    { col: 14, row: 8, owner: 'allies' },
    { col: 15, row: 2, owner: 'allies' },
    { col: 15, row: 10, owner: 'allies' },
    { col: 12, row: 4, owner: 'allies' },
    { col: 12, row: 9, owner: 'allies' },
  ],
  units: [
    // Germany (10)
    { specId: 'ger_inf', col: 5, row: 4 },
    { specId: 'ger_inf', col: 5, row: 7 },
    { specId: 'ger_pz2', col: 4, row: 3 },
    { specId: 'ger_pz3', col: 5, row: 8 },
    { specId: 'ger_pz4', col: 3, row: 3 },
    { specId: 'ger_art', col: 3, row: 5 },
    { specId: 'ger_flak', col: 3, row: 7 },
    { specId: 'ger_bf109', col: 1, row: 2 },
    { specId: 'ger_ju87', col: 2, row: 2 },
    { specId: 'ger_supply', col: 2, row: 6 },
    // Allies (9)
    { specId: 'all_inf', col: 8, row: 6 },
    { specId: 'all_inf', col: 10, row: 3 },
    { specId: 'all_inf', col: 10, row: 8 },
    { specId: 'all_r35', col: 11, row: 8 },
    { specId: 'all_s35', col: 11, row: 3 },
    { specId: 'all_art', col: 11, row: 5 },
    { specId: 'all_aa', col: 12, row: 5 },
    { specId: 'all_hurricane', col: 14, row: 2 },
    { specId: 'all_blenheim', col: 13, row: 2 },
  ],
};
