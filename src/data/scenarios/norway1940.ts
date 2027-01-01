import type { ScenarioDef } from '@/engine/types';

/**
 * Scenario 5: ノルウェー上陸作戦 (1940年4月)
 * Naval clash in the North Sea with home ports, a neutral port, coastal shore bombardment,
 * submarine stealth, carrier offshore air resupply, and a northern German beachhead.
 */
export const SCENARIO_NORWAY: ScenarioDef = {
  id: 'norway_1940',
  name: '第5作戦：ノルウェー上陸作戦',
  subtitle: '1940年4月 — ヴェーザー演習作戦・制海権と港湾争奪',
  description:
    '北海の制海権を巡りドイツ海軍と英艦隊が激突。戦艦の艦砲射撃・潜水艦の隠密雷撃・空母の洋上航空支援を駆使し、北部橋頭堡からノルウェー沿岸を南下して敵司令部(14,9)を制圧せよ。',
  width: 16,
  height: 12,
  maxTurns: 24,
  majorVictoryTurn: 14,
  initialWeather: 'cloudy',
  initialFunds: {
    germany: 1800,
    allies: 1600,
  },
  defaultTerrain: 'sea',
  tileRows: [
    //0123456789012345
    '~~~~~~~~~s.f.m.m', // row 0
    '~~~~~R~~~s.cr.f.', // row 1
    '~~~~~~~~~s.rrfA.', // row 2
    '~~~~R~~~~~s.r..m', // row 3
    '~~~~~~~~~~s.rc.m', // row 4
    '~~~~~~~R~~Pr.fA.', // row 5
    '~s..~~~~~~s.rc.A', // row 6
    'Ac.s~~~~~~s.r.f.', // row 7
    '.rFP~~~~~~s.rF..', // row 8
    '.H.s~~~R~~sPr.H.', // row 9
    'A..s~~~~~~s..rcA', // row 10
    'f..s~~~~~~~~s..f', // row 11
  ],
  owners: [
    // Germany (Southwest mainland + northern beachhead)
    { col: 1, row: 9, owner: 'germany' },
    { col: 2, row: 8, owner: 'germany' },
    { col: 0, row: 7, owner: 'germany' },
    { col: 0, row: 10, owner: 'germany' },
    { col: 3, row: 8, owner: 'germany' }, // Home port (empty)
    { col: 1, row: 7, owner: 'germany' },
    { col: 11, row: 1, owner: 'germany' }, // Northern beachhead city
    // Allies (Norway / Royal Navy)
    { col: 14, row: 9, owner: 'allies' },
    { col: 13, row: 8, owner: 'allies' },
    { col: 15, row: 6, owner: 'allies' },
    { col: 15, row: 10, owner: 'allies' },
    { col: 11, row: 9, owner: 'allies' }, // Home port (empty)
    { col: 13, row: 6, owner: 'allies' },
    { col: 14, row: 10, owner: 'allies' },
  ],
  units: [
    // Germany (15)
    { specId: 'ger_dd', col: 6, row: 6 },
    { specId: 'ger_ca', col: 5, row: 7 },
    { specId: 'ger_bb', col: 5, row: 5 },
    { specId: 'ger_sub', col: 7, row: 7 },
    { specId: 'ger_cv', col: 4, row: 4 },
    { specId: 'ger_bf109', col: 5, row: 4 },
    { specId: 'ger_ju87', col: 4, row: 3 },
    { specId: 'ger_inf', col: 11, row: 2 },
    { specId: 'ger_inf', col: 12, row: 1 },
    { specId: 'ger_pz3', col: 12, row: 2 },
    { specId: 'ger_art', col: 11, row: 0 },
    { specId: 'ger_ju52', col: 0, row: 7 },
    { specId: 'ger_sdkfz251', col: 1, row: 8 },
    { specId: 'ger_inf', col: 2, row: 7 },
    { specId: 'ger_transport_ship', col: 3, row: 7 },
    // Allies (12)
    { specId: 'all_dd', col: 9, row: 7 },
    { specId: 'all_ca', col: 9, row: 8 },
    { specId: 'all_bb', col: 9, row: 10 },
    { specId: 'all_sub', col: 8, row: 9 },
    { specId: 'all_cv', col: 8, row: 11 },
    { specId: 'all_hurricane', col: 9, row: 11 },
    { specId: 'all_blenheim', col: 15, row: 10 },
    { specId: 'all_inf', col: 12, row: 5 },
    { specId: 'all_inf', col: 13, row: 7 },
    { specId: 'all_s35', col: 12, row: 6 },
    { specId: 'all_art', col: 13, row: 5 },
    { specId: 'all_aa', col: 14, row: 8 },
  ],
};
