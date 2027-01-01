import { getUnitSpec } from '@/data/units';
import type { Faction, UnitCategory } from '@/engine/types';

const SPRITE_GRIDS: Record<UnitCategory, string[]> = {
  infantry: [
    '................',
    '......oooo......',
    '.....obbhbo.....',
    '.....obbbbo.....',
    '.....oggggo.....',
    '......oooo......',
    '.....obbbbo.....',
    '....obbhbbbo....',
    '..ooobbbbbbooo..',
    '.otttbbbbbbttto.',
    '.....obssbo..o..',
    '.....ob..bo.....',
    '....oob..boo....',
    '....ott..tto....',
    '................',
    '................',
  ],
  armor: [
    '................',
    '................',
    '................',
    '......ooooo.....',
    '.....ohbbbboooo.',
    '.....obwrbbttto.',
    '.....obbbbboooo.',
    '..ooosbbbbsssoo.',
    '.ohbbbbbbbbbbbo.',
    '.obbbbbhbbbbbbo.',
    '.otttttttttttto.',
    '.otgtgtgtgtgtgo.',
    '..oooooooooooo..',
    '................',
    '................',
    '................',
  ],
  artillery: [
    '................',
    '................',
    '...........ooo..',
    '.........ootto..',
    '.......ootto....',
    '......otbo......',
    '.....obbbo......',
    '....obhbbbo.....',
    '...obbbbbbo.....',
    '..otttbbbbso....',
    '.ossssttttto....',
    '..oo..otgtto....',
    '.......oooo.....',
    '................',
    '................',
    '................',
  ],
  aa: [
    '................',
    '............oo..',
    '..........ooto..',
    '........ootto...',
    '......ootto.....',
    '.....ohhbo......',
    '....obbbbbo.....',
    '....obwrbbo.....',
    '...obbbbbbo.....',
    '..otttttttto....',
    '..otgtogtgto....',
    '..oooooooooo....',
    '................',
    '................',
    '................',
    '................',
  ],
  fighter: [
    '................',
    '......oo........',
    '.....obbo.......',
    '.....ohbo.......',
    '.ooo.obbo...oo..',
    'ohbbobbbbo.obbo.',
    'obbbbbbhbbbbwro.',
    'osssbbbbbbbbbbo.',
    '.oo.osbbbso.oo..',
    '.....obso.......',
    '.....osso.......',
    '......oo........',
    '................',
    '................',
    '................',
    '................',
  ],
  bomber: [
    '................',
    '.....ooo........',
    '....obbbo.......',
    '....ohbbo...oo..',
    '.oo.obbbo..obbo.',
    'ohbbbbhbbbboobo.',
    'obbbbwrrbbbbbbto',
    'osbbbbbbbbbbsoo.',
    '.oo.osbbso..oo..',
    '....ossso.......',
    '.....ooto.......',
    '.....o..o.......',
    '................',
    '................',
    '................',
    '................',
  ],
  recon: [
    '................',
    '................',
    '.........oo.....',
    '........o..o....',
    '......ooo..ooo..',
    '.....ohbbo..oo..',
    '....obwrbboooo..',
    '...oobbbbbbboo..',
    '..ohbbbbbbbbbbo.',
    '.obbbhhbbbbbbbo.',
    '.osssbbbbbbssso.',
    '..otgto...otgto.',
    '..otgto...otgto.',
    '...ooo.....ooo..',
    '................',
    '................',
  ],
  supply: [
    '................',
    '................',
    '..oooooooo......',
    '.ohgggggggooo...',
    '.ogggggggobhbo..',
    '.ogggwgggobggbo.',
    '.ohggggggobbbbo.',
    '.osssssssosbbso.',
    '.otttttttttttto.',
    '..otgto...otgto.',
    '...ooo.....ooo..',
    '................',
    '................',
    '................',
    '................',
    '................',
  ],
  naval: [
    '................',
    '........oo......',
    '.......obbo.....',
    '.....ooobbbooo..',
    '...oohbbbbbbbo..',
    '.oobbbbbbbbbbbo.',
    'ohbbbbbbbbbbbso.',
    'ossssssssssssso.',
    '.ooooooooooooo..',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
  ],
  transport: [
    '................',
    '................',
    '................',
    '................',
    '.....oooooo.....',
    '....ohbbbbboooo.',
    '...obwrrbbbtttto',
    '..ohbbbbbbbbbbo.',
    '.obbbbbhbbbbbbo.',
    '.otttttttttttto.',
    '.otgto..otgtgto.',
    '..ooo....ooooo..',
    '................',
    '................',
    '................',
    '................',
  ],
};

const LIGHT_TANK_GRID: string[] = [
  '................',
  '................',
  '................',
  '................',
  '......oooo......',
  '.....ohbboooo...',
  '.....obwbbtto...',
  '...ooosbbbsooo..',
  '..ohbbbbbbbbbo..',
  '..obbbbbbbbbbo..',
  '..otttttttttto..',
  '..otgtgtgtgtgo..',
  '...oooooooooo...',
  '................',
  '................',
  '................',
];

const HEAVY_TANK_GRID: string[] = [
  '................',
  '................',
  '................',
  '.....oooooo.....',
  '....ohbbbbbooooo',
  '....obwrrbbtttto',
  '....obbbbbbooooo',
  '.ooosbbbbbsssoo.',
  'ohbbbbbbbbbbbbbo',
  'obbbbbhhbbbbbbbo',
  'otttttttttttttto',
  'otgtgtgtgtgtgtgo',
  '.oooooooooooooo.',
  '................',
  '................',
  '................',
];

const PANTHER_TANK_GRID: string[] = [
  '................',
  '................',
  '......oooo......',
  '.....ohbbboooooo',
  '....obwrrbbtttto',
  '....obbbbbbooooo',
  '...oossbbbsssoo.',
  '..ohbbbbbbbbbbbo',
  '.ohbbbbhbbbbbbbo',
  'obbbbbbbbbbbssso',
  'otttttttttttttto',
  'ogtgtgtgtgtgtggo',
  '.oooooooooooooo.',
  '................',
  '................',
  '................',
];

const TIGER_TANK_GRID: string[] = [
  '................',
  '................',
  '....ooooooo.....',
  '...ohbbbbbbooooo',
  '...obwwrrbbtttoo',
  '...obwwrrbbtttoo',
  '...obbbbbbbooooo',
  'oooosbbbbbssssoo',
  'ohbbbbbbbbbbbbbo',
  'obbbbbhhhbbbbbbo',
  'otttttttttttttto',
  'ogtgtgtgtgtgtggo',
  'otttttttttttttto',
  '.oooooooooooooo.',
  '................',
  '................',
];

const MATILDA_TANK_GRID: string[] = [
  '................',
  '................',
  '................',
  '......oooo......',
  '.....ohbbbooo...',
  '....obwrrbbtto..',
  '....obbbbbbooo..',
  '..ooosbbbbsssoo.',
  '.ohbbbbbbbbbbbo.',
  '.obbbsshhssbbbo.',
  '.obbbbbbbbbbbbo.',
  '.otgtgtgtgtgtgo.',
  '..oooooooooooo..',
  '................',
  '................',
  '................',
];

const CHURCHILL_TANK_GRID: string[] = [
  '................',
  '................',
  '.....oooooo.....',
  '....ohbbbbboooo.',
  '....obwrrbbttto.',
  '....obbbbbboooo.',
  '.ooosbbbbbsssoo.',
  'otttttttttttttto',
  'otgbbbbhhbbbbgto',
  'otgbbbbbbbbbbgto',
  'otttttttttttttto',
  'ogtgtgtgtgtgtggo',
  '.oooooooooooooo.',
  '................',
  '................',
  '................',
];

const ADVANCED_FIGHTER_GRID: string[] = [
  '................',
  '.....ooo........',
  '....obbbo.......',
  '....ohbbo...oo..',
  '.oooobbbo..obbo.',
  'ohbbbbbbboobbbbo',
  'obbbhhbbbbbwrwbo',
  'osssbbbbbbbbbbto',
  '.oooosbbbsoobbo.',
  '....obbsso..oo..',
  '....ossso.......',
  '.....ooo........',
  '................',
  '................',
  '................',
  '................',
];

const MEDIUM_BOMBER_GRID: string[] = [
  '................',
  '....oooo........',
  '...ohbbo........',
  '...obbbo....oo..',
  '..obbhhbo..obbo.',
  'ooobbbbbboobbbbo',
  'ohbbwwrrbbbbbbto',
  'osbbbbbbhbbbbsoo',
  '..obbbbbbo..obbo',
  '...osbbo....oo..',
  '...ossso........',
  '....ooto........',
  '....o..o........',
  '................',
  '................',
  '................',
];

const DESTROYER_GRID: string[] = [
  '................',
  '................',
  '................',
  '.......o........',
  '......oho..o....',
  '.....obbo.obo...',
  '....ohbbbobbo...',
  '..ooobbbbbbbboo.',
  '.ohbbbbbbbbbbtbo',
  '.obbbbbbbbbbbbbo',
  '.osssssssssssso.',
  '..oooooooooooo..',
  '.w..ww..ww..ww..',
  '................',
  '................',
  '................',
];

const CRUISER_GRID: string[] = [
  '................',
  '................',
  '.......o...o....',
  '......oho..o....',
  '.....obbboobo...',
  '....ohbbbbbbbo..',
  '.ooobbbbbbbtboo.',
  'ohtbbbbbbbbbbtbo',
  'obbbbbbbhhbbbbbo',
  'osbbbbbbbbbbbbso',
  'osssssssssssssso',
  '.oooooooooooooo.',
  '.w.ww.ww.ww.ww..',
  '................',
  '................',
  '................',
];

const BATTLESHIP_GRID: string[] = [
  '................',
  '................',
  '......ooo.......',
  '.....ohbho..o...',
  '....ohbbbboooo..',
  '..ooobbbbbbbboo.',
  '.ohtobbbbbbbttoo',
  'ohttobbbbbbbttoo',
  'obbbbbbbhhhbbbbo',
  'osbbbbbbbbbbsbso',
  'osssssssssssssso',
  '.oooooooooooooo.',
  'ww.www.ww.www.ww',
  '................',
  '................',
  '................',
];

const SUBMARINE_GRID: string[] = [
  '................',
  '................',
  '................',
  '................',
  '........o.......',
  '........o.......',
  '.......ooo......',
  '......ohbbo.....',
  '..oooobbbbbooo..',
  '.ohbbbbbbbbbbbo.',
  '.osbbsssssssbso.',
  '..oooooooooooo..',
  '..w..w...w..w...',
  '................',
  '................',
  '................',
];

const CARRIER_GRID: string[] = [
  '................',
  '................',
  '..........oo....',
  '.........ohbo...',
  '.........obbo...',
  'oooooooooobbbooo',
  'ohgwgwgwgwgwgwho',
  'obbbbbbbbbbbbbbo',
  'osbbbbbbbbbbbbso',
  'osbbhbbhbbhbbbso',
  'osssssssssssssso',
  '.oooooooooooooo.',
  '.w..ww..ww..ww..',
  '................',
  '................',
  '................',
];

const HALFTRACK_GRID: string[] = [
  '................',
  '................',
  '................',
  '................',
  '....ooo..ooo....',
  '...ohbbo.obbo...',
  '..obbbboobbbbo..',
  '.ohbbhhbbbbbbto.',
  '.obbbbbbbbbbbbo.',
  '.osssssssssssso.',
  '.otgtgto..otgto.',
  '..ooooo....ooo..',
  '................',
  '................',
  '................',
  '................',
];

const TRANSPORT_SHIP_GRID: string[] = [
  '................',
  '................',
  '................',
  '.......ooo......',
  '..oo..ohbbo..oo.',
  '.obbo.obwbo.obbo',
  '.obbbobbbbboobbo',
  'ohbbbbbbbbbbbbbo',
  'obbbbbbbhhbbbbbo',
  'osbbbbbbbbbbbbso',
  'osssssssssssssso',
  '.oooooooooooooo.',
  '.w.ww.ww.ww.ww..',
  '................',
  '................',
  '................',
];

const AIR_TRANSPORT_GRID: string[] = [
  '................',
  '......oo........',
  '.....obbo...oo..',
  '.ooo.obbo..obbo.',
  'ohbbobhbbboobbo.',
  'obbbbbbbbbbbwwro',
  'ohbbbwbbbbbbbbto',
  'osssbbbbbbbbsoo.',
  '.oo.osbbbso.oo..',
  '.....obbbso.....',
  '.....obso.......',
  '......oo........',
  '................',
  '................',
  '................',
  '................',
];

const PALETTES: Record<Faction, Record<string, string>> = {
  germany: {
    o: '#0c1624',
    b: '#2d74c4',
    h: '#6eb2f7',
    s: '#1b477d',
    t: '#1d2530',
    w: '#ffffff',
    r: '#10243d',
    g: '#cbe2f8',
  },
  allies: {
    o: '#240b0b',
    b: '#cc3b34',
    h: '#f77e74',
    s: '#821f1a',
    t: '#2b1e1e',
    w: '#fff9eb',
    r: '#ffd166',
    g: '#f5d2b8',
  },
};

const spriteCache = new Map<string, HTMLCanvasElement>();

function resolveGrid(specId: string, category: UnitCategory): string[] {
  if (specId === 'ger_pz2' || specId === 'all_r35') return LIGHT_TANK_GRID;
  if (specId === 'ger_pz4') return HEAVY_TANK_GRID;
  if (specId === 'ger_panther') return PANTHER_TANK_GRID;
  if (specId === 'ger_tiger') return TIGER_TANK_GRID;
  if (specId === 'all_matilda') return MATILDA_TANK_GRID;
  if (specId === 'all_churchill') return CHURCHILL_TANK_GRID;
  if (specId === 'ger_fw190' || specId === 'all_spitfire') return ADVANCED_FIGHTER_GRID;
  if (specId === 'ger_ju88') return MEDIUM_BOMBER_GRID;
  if (specId === 'ger_dd' || specId === 'all_dd') return DESTROYER_GRID;
  if (specId === 'ger_ca' || specId === 'all_ca') return CRUISER_GRID;
  if (specId === 'ger_bb' || specId === 'all_bb') return BATTLESHIP_GRID;
  if (specId === 'ger_sub' || specId === 'all_sub') return SUBMARINE_GRID;
  if (specId === 'ger_cv' || specId === 'all_cv') return CARRIER_GRID;
  if (specId === 'ger_sdkfz251' || specId === 'all_bren') return HALFTRACK_GRID;
  if (specId === 'ger_transport_ship' || specId === 'all_transport_ship') return TRANSPORT_SHIP_GRID;
  if (specId === 'ger_ju52' || specId === 'all_c47') return AIR_TRANSPORT_GRID;
  return SPRITE_GRIDS[category];
}

export function getUnitSpriteCanvas(
  specId: string,
  faction: Faction,
  scale = 2,
  facing?: 'right' | 'left'
): HTMLCanvasElement {
  const dir = facing ?? (faction === 'germany' ? 'right' : 'left');
  const key = `${specId}:${faction}:${scale}:${dir}`;
  const cached = spriteCache.get(key);
  if (cached) return cached;

  const spec = getUnitSpec(specId);
  const grid = resolveGrid(specId, spec.category);
  const palette = PALETTES[faction];

  const rows = grid.length;
  const cols = grid[0]?.length ?? 16;
  const canvas = document.createElement('canvas');
  canvas.width = cols * scale;
  canvas.height = rows * scale;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.imageSmoothingEnabled = false;
    for (let y = 0; y < rows; y++) {
      const line = grid[y] ?? '';
      for (let x = 0; x < cols; x++) {
        const ch = line[x];
        if (!ch || ch === '.') continue;
        const color = palette[ch];
        if (!color) continue;
        ctx.fillStyle = color;
        const drawX = dir === 'left' ? (cols - 1 - x) * scale : x * scale;
        ctx.fillRect(drawX, y * scale, scale, scale);
      }
    }
  }

  spriteCache.set(key, canvas);
  return canvas;
}

export function getUnitSpriteDataUrl(specId: string, faction: Faction): string {
  if (typeof document === 'undefined') return '';
  return getUnitSpriteCanvas(specId, faction, 2).toDataURL();
}
