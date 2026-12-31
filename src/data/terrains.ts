import type { TerrainSpec, TerrainType } from '@/engine/types';

export const TERRAINS: Record<TerrainType, TerrainSpec> = {
  plain: {
    id: 'plain',
    name: '平地',
    defense: 0.05,
    income: 0,
    capturable: false,
    moveCost: { foot: 1, tracked: 1, wheeled: 1.5, air: 1, naval: Infinity },
  },
  road: {
    id: 'road',
    name: '道路',
    defense: 0,
    income: 0,
    capturable: false,
    moveCost: { foot: 1, tracked: 1, wheeled: 1, air: 1, naval: Infinity },
  },
  bridge: {
    id: 'bridge',
    name: '橋梁',
    defense: 0,
    income: 0,
    capturable: false,
    moveCost: { foot: 1, tracked: 1, wheeled: 1, air: 1, naval: Infinity },
  },
  river: {
    id: 'river',
    name: '河川',
    defense: 0,
    income: 0,
    capturable: false,
    moveCost: { foot: Infinity, tracked: Infinity, wheeled: Infinity, air: 1, naval: Infinity },
  },
  forest: {
    id: 'forest',
    name: '森林',
    defense: 0.25,
    income: 0,
    capturable: false,
    moveCost: { foot: 1.5, tracked: 2, wheeled: 3, air: 1, naval: Infinity },
  },
  mountain: {
    id: 'mountain',
    name: '山岳',
    defense: 0.35,
    income: 0,
    capturable: false,
    moveCost: { foot: 3, tracked: Infinity, wheeled: Infinity, air: 1, naval: Infinity },
  },
  city: {
    id: 'city',
    name: '都市',
    defense: 0.30,
    income: 100,
    capturable: true,
    moveCost: { foot: 1, tracked: 1, wheeled: 1, air: 1, naval: Infinity },
  },
  factory: {
    id: 'factory',
    name: '工場',
    defense: 0.30,
    income: 150,
    capturable: true,
    moveCost: { foot: 1, tracked: 1, wheeled: 1, air: 1, naval: Infinity },
  },
  airport: {
    id: 'airport',
    name: '空港',
    defense: 0.15,
    income: 150,
    capturable: true,
    moveCost: { foot: 1, tracked: 1, wheeled: 1, air: 1, naval: Infinity },
  },
  hq: {
    id: 'hq',
    name: '首都・司令部',
    defense: 0.40,
    income: 200,
    capturable: true,
    moveCost: { foot: 1, tracked: 1, wheeled: 1, air: 1, naval: Infinity },
  },
};

export function getTerrainSpec(terrain: TerrainType): TerrainSpec {
  return TERRAINS[terrain];
}
