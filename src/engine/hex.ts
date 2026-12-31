import type { HexCoord } from '@/engine/types';

const SQRT3 = Math.sqrt(3);

export function hexKey(col: number, row: number): string {
  return `${col},${row}`;
}

export function oddqToAxial(col: number, row: number): { q: number; r: number } {
  const q = col;
  const r = row - ((col - (col & 1)) >> 1);
  return { q, r };
}

export function axialToOddq(q: number, r: number): HexCoord {
  const col = q;
  const row = r + ((q - (q & 1)) >> 1);
  return { col, row };
}

export function hexDistance(a: HexCoord, b: HexCoord): number {
  const aa = oddqToAxial(a.col, a.row);
  const bb = oddqToAxial(b.col, b.row);
  const dq = aa.q - bb.q;
  const dr = aa.r - bb.r;
  const ds = -aa.q - aa.r - (-bb.q - bb.r);
  return (Math.abs(dq) + Math.abs(dr) + Math.abs(ds)) / 2;
}

const EVEN_COL_OFFSETS: ReadonlyArray<readonly [number, number]> = [
  [+1, 0],
  [+1, -1],
  [0, -1],
  [-1, -1],
  [-1, 0],
  [0, +1],
];

const ODD_COL_OFFSETS: ReadonlyArray<readonly [number, number]> = [
  [+1, +1],
  [+1, 0],
  [0, -1],
  [-1, 0],
  [-1, +1],
  [0, +1],
];

export function getNeighbors(
  col: number,
  row: number,
  width: number,
  height: number
): HexCoord[] {
  const offsets = (col & 1) === 0 ? EVEN_COL_OFFSETS : ODD_COL_OFFSETS;
  const result: HexCoord[] = [];
  for (const [dc, dr] of offsets) {
    const nc = col + dc;
    const nr = row + dr;
    if (nc >= 0 && nc < width && nr >= 0 && nr < height) {
      result.push({ col: nc, row: nr });
    }
  }
  return result;
}

export function hexToPixel(
  col: number,
  row: number,
  radius: number,
  originX: number,
  originY: number
): { x: number; y: number } {
  const x = originX + radius * 1.5 * col;
  const y = originY + radius * SQRT3 * (row + 0.5 * (col & 1));
  return { x, y };
}

function cubeRound(fq: number, fr: number): { q: number; r: number } {
  const fs = -fq - fr;
  let rq = Math.round(fq);
  let rr = Math.round(fr);
  const rs = Math.round(fs);

  const qDiff = Math.abs(rq - fq);
  const rDiff = Math.abs(rr - fr);
  const sDiff = Math.abs(rs - fs);

  if (qDiff > rDiff && qDiff > sDiff) {
    rq = -rr - rs;
  } else if (rDiff > sDiff) {
    rr = -rq - rs;
  }
  return { q: rq, r: rr };
}

export function pixelToHex(
  px: number,
  py: number,
  radius: number,
  originX: number,
  originY: number
): HexCoord {
  const lx = px - originX;
  const ly = py - originY;
  const fq = ((2 / 3) * lx) / radius;
  const fr = ((-1 / 3) * lx + (SQRT3 / 3) * ly) / radius;
  const rounded = cubeRound(fq, fr);
  return axialToOddq(rounded.q, rounded.r);
}

export function getHexCorners(
  cx: number,
  cy: number,
  radius: number
): Array<{ x: number; y: number }> {
  const corners: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 180) * (60 * i);
    corners.push({
      x: cx + radius * Math.cos(angle),
      y: cy + radius * Math.sin(angle),
    });
  }
  return corners;
}
