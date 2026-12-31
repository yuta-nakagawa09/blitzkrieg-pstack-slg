import { describe, expect, it } from 'vitest';
import { getNeighbors, hexDistance, hexToPixel, pixelToHex } from '@/engine/hex';

describe('odd-q flat-top hex geometry', () => {
  it('returns symmetric neighbor relationships for even and odd columns', () => {
    const w = 10;
    const h = 10;
    for (const col of [4, 5]) {
      const row = 5;
      const neighbors = getNeighbors(col, row, w, h);
      expect(neighbors).toHaveLength(6);
      for (const n of neighbors) {
        const back = getNeighbors(n.col, n.row, w, h);
        expect(back.some((b) => b.col === col && b.row === row)).toBe(true);
        expect(hexDistance({ col, row }, n)).toBe(1);
      }
    }
  });

  it('computes distance accurately across rows and columns', () => {
    expect(hexDistance({ col: 0, row: 0 }, { col: 0, row: 0 })).toBe(0);
    expect(hexDistance({ col: 2, row: 2 }, { col: 2, row: 5 })).toBe(3);
    expect(hexDistance({ col: 0, row: 0 }, { col: 2, row: 0 })).toBe(2);
    expect(hexDistance({ col: 1, row: 1 }, { col: 3, row: 2 })).toBe(2);
  });

  it('round-trips hexToPixel and pixelToHex accurately', () => {
    const r = 34;
    const ox = 60;
    const oy = 50;
    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < 10; col++) {
        const pt = hexToPixel(col, row, r, ox, oy);
        const recovered = pixelToHex(pt.x, pt.y, r, ox, oy);
        expect(recovered).toEqual({ col, row });
      }
    }
  });
});
