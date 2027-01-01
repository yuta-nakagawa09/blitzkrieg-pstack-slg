import { getUnitSpec } from '@/data/units';
import { getUnitRank } from '@/engine/combat';
import { getUnitLogisticsStatus } from '@/engine/gameState';
import { getHexCorners, getNeighbors, hexKey, hexToPixel, pixelToHex } from '@/engine/hex';
import type { ReachableNode } from '@/engine/movement';
import type { Faction, GameState, HexCoord, HexTile, UnitInstance } from '@/engine/types';
import { computeVisibleHexes, isUnitVisible } from '@/engine/visibility';
import { getUnitSpriteCanvas } from '@/render/sprites';

export interface MapViewState {
  selectedUnitUid: string | null;
  hoveredHex: HexCoord | null;
  reachable: Map<string, ReachableNode>;
  attackableUids: Set<string>;
  mergeableUids: Set<string>;
  loadableTransportUids: Set<string>;
  unloadTargetKeys: Set<string>;
  unloadModeLabel: '降車' | '揚陸' | '降下';
  selectedFacility: HexCoord | null;
  capturableReachableKeys: Set<string>;
  canCaptureSelectedTile: boolean;
  pulseTime: number;
}

const SQRT3 = Math.sqrt(3);

export class MapCanvasRenderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private radius = 34;
  private panX = 0;
  private panY = 0;
  private originX = 48;
  private originY = 48;
  private widthCss = 800;
  private heightCss = 560;
  private dpr = 1;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('2D canvas context unavailable');
    }
    this.ctx = context;
  }

  public getRadius(): number {
    return this.radius;
  }

  public setZoom(nextRadius: number): void {
    this.radius = Math.max(20, Math.min(54, Math.round(nextRadius)));
  }

  public panBy(dx: number, dy: number): void {
    this.panX += dx;
    this.panY += dy;
  }

  public fitToState(state: GameState): void {
    const fitRW = (this.widthCss - 24) / ((state.width - 1) * 1.5 + 2);
    const fitRH = (this.heightCss - 24) / ((state.height + 0.5) * SQRT3 + 0.4);
    this.radius = Math.max(22, Math.min(44, Math.floor(Math.min(fitRW, fitRH))));
    this.panX = 0;
    this.panY = 0;
    this.updateOrigin(state);
  }

  private updateOrigin(state: GameState): void {
    const mapW = (state.width - 1) * this.radius * 1.5 + this.radius * 2;
    const mapH = (state.height - 0.5) * this.radius * SQRT3 + this.radius * SQRT3;
    this.originX = Math.round((this.widthCss - mapW) / 2 + this.radius + this.panX);
    this.originY = Math.round((this.heightCss - mapH) / 2 + (this.radius * SQRT3) / 2 + this.panY);
  }

  public resize(state: GameState): void {
    const rect = this.canvas.getBoundingClientRect();
    this.widthCss = Math.max(300, Math.floor(rect.width));
    this.heightCss = Math.max(260, Math.floor(rect.height));
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.floor(this.widthCss * this.dpr);
    this.canvas.height = Math.floor(this.heightCss * this.dpr);
    this.updateOrigin(state);
  }

  public screenToHex(clientX: number, clientY: number, state: GameState): HexCoord | null {
    const rect = this.canvas.getBoundingClientRect();
    const px = clientX - rect.left;
    const py = clientY - rect.top;
    this.updateOrigin(state);
    const coord = pixelToHex(px, py, this.radius, this.originX, this.originY);
    if (coord.col < 0 || coord.col >= state.width || coord.row < 0 || coord.row >= state.height) {
      return null;
    }
    return coord;
  }

  private traceHex(cx: number, cy: number, r: number): void {
    const corners = getHexCorners(cx, cy, r);
    const first = corners[0];
    if (!first) return;
    this.ctx.beginPath();
    this.ctx.moveTo(first.x, first.y);
    for (let i = 1; i < corners.length; i++) {
      const c = corners[i];
      if (c) this.ctx.lineTo(c.x, c.y);
    }
    this.ctx.closePath();
  }

  private drawFactionFlag(
    cx: number,
    cy: number,
    owner: Faction | null,
    r: number,
    isHomeProduction = false
  ): void {
    const ctx = this.ctx;
    const flagColor = owner === 'germany' ? '#2260a8' : owner === 'allies' ? '#c4322b' : '#8b8573';
    const emblem = owner === 'germany' ? '#ffffff' : owner === 'allies' ? '#fff7eb' : '#d2c9b0';
    ctx.strokeStyle = '#181a18';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.18, cy - r * 0.05);
    ctx.lineTo(cx - r * 0.18, cy - r * 0.56);
    ctx.stroke();

    ctx.fillStyle = flagColor;
    ctx.fillRect(cx - r * 0.17, cy - r * 0.56, r * 0.36, r * 0.24);
    ctx.strokeStyle = isHomeProduction ? '#ffd166' : '#181a18';
    ctx.lineWidth = isHomeProduction ? 1.6 : 1;
    ctx.strokeRect(cx - r * 0.17, cy - r * 0.56, r * 0.36, r * 0.24);

    ctx.fillStyle = emblem;
    if (owner === 'germany') {
      ctx.fillRect(cx - r * 0.04, cy - r * 0.51, r * 0.08, r * 0.14);
      ctx.fillRect(cx - r * 0.09, cy - r * 0.47, r * 0.18, r * 0.06);
    } else if (owner === 'allies') {
      ctx.beginPath();
      ctx.arc(cx + r * 0.01, cy - r * 0.44, r * 0.06, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawTerrainDetail(state: GameState, tile: HexTile, cx: number, cy: number, r: number): void {
    const ctx = this.ctx;
    const seed = (tile.col * 31 + tile.row * 17) % 10;

    switch (tile.terrain) {
      case 'plain': {
        ctx.fillStyle = '#6c8442';
        ctx.fillRect(cx - r * 0.32 + seed, cy + r * 0.16, 4, 2);
        ctx.fillRect(cx + r * 0.16 - seed * 0.6, cy - r * 0.26, 3, 2);
        ctx.fillStyle = '#8fa35a';
        ctx.fillRect(cx - r * 0.12, cy - r * 0.1, 2, 2);
        break;
      }
      case 'forest': {
        const trees: ReadonlyArray<readonly [number, number]> = [
          [-0.24, -0.14],
          [0.2, -0.18],
          [0.02, 0.14],
        ];
        for (const [ox, oy] of trees) {
          const tx = cx + ox * r;
          const ty = cy + oy * r;
          ctx.fillStyle = '#2d4721';
          ctx.beginPath();
          ctx.moveTo(tx, ty - r * 0.24);
          ctx.lineTo(tx - r * 0.18, ty + r * 0.08);
          ctx.lineTo(tx + r * 0.18, ty + r * 0.08);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#3f632d';
          ctx.beginPath();
          ctx.moveTo(tx, ty - r * 0.26);
          ctx.lineTo(tx - r * 0.13, ty - r * 0.02);
          ctx.lineTo(tx + r * 0.13, ty - r * 0.02);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#4e3924';
          ctx.fillRect(tx - 1.5, ty + r * 0.08, 3, r * 0.1);
        }
        break;
      }
      case 'road': {
        ctx.strokeStyle = '#b9ab8a';
        ctx.lineWidth = Math.max(6, r * 0.28);
        ctx.lineCap = 'round';
        const neighbors = getNeighbors(tile.col, tile.row, state.width, state.height);
        let drewLink = false;
        for (const n of neighbors) {
          const nt = state.tiles[n.row * state.width + n.col];
          if (
            nt &&
            (nt.terrain === 'road' ||
              nt.terrain === 'bridge' ||
              nt.terrain === 'city' ||
              nt.terrain === 'factory' ||
              nt.terrain === 'port' ||
              nt.terrain === 'hq')
          ) {
            const np = hexToPixel(n.col, n.row, r, this.originX, this.originY);
            ctx.beginPath();
            ctx.moveTo(cx, cy);
            ctx.lineTo((cx + np.x) / 2, (cy + np.y) / 2);
            ctx.stroke();
            drewLink = true;
          }
        }
        if (!drewLink) {
          ctx.beginPath();
          ctx.moveTo(cx - r * 0.45, cy);
          ctx.lineTo(cx + r * 0.45, cy);
          ctx.stroke();
        }
        ctx.strokeStyle = '#dfd3b5';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(cx, cy, r * 0.07, 0, Math.PI * 2);
        ctx.stroke();
        break;
      }
      case 'river': {
        ctx.strokeStyle = '#6db2d8';
        ctx.lineWidth = 2;
        const waveShift = (tile.row % 2) * 3;
        ctx.beginPath();
        ctx.moveTo(cx - r * 0.4, cy - r * 0.12 + waveShift);
        ctx.lineTo(cx - r * 0.1, cy - r * 0.18 + waveShift);
        ctx.lineTo(cx + r * 0.2, cy - r * 0.08 + waveShift);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(cx - r * 0.25, cy + r * 0.22);
        ctx.lineTo(cx + r * 0.05, cy + r * 0.16);
        ctx.lineTo(cx + r * 0.35, cy + r * 0.26);
        ctx.stroke();
        break;
      }
      case 'bridge': {
        ctx.fillStyle = '#336c94';
        ctx.fillRect(cx - r * 0.55, cy - r * 0.72, r * 1.1, r * 1.44);
        ctx.fillStyle = '#8b6a41';
        ctx.fillRect(cx - r * 0.62, cy - r * 0.22, r * 1.24, r * 0.44);
        ctx.strokeStyle = '#3e2d1a';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(cx - r * 0.62, cy - r * 0.22, r * 1.24, r * 0.44);
        ctx.fillStyle = '#c29e6c';
        for (let i = -3; i <= 3; i++) {
          ctx.fillRect(cx + i * (r * 0.16) - 1, cy - r * 0.2, 2, r * 0.4);
        }
        break;
      }
      case 'mountain': {
        ctx.fillStyle = '#66635b';
        ctx.beginPath();
        ctx.moveTo(cx - r * 0.08, cy - r * 0.45);
        ctx.lineTo(cx - r * 0.52, cy + r * 0.32);
        ctx.lineTo(cx + r * 0.32, cy + r * 0.32);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#858176';
        ctx.beginPath();
        ctx.moveTo(cx + r * 0.22, cy - r * 0.28);
        ctx.lineTo(cx - r * 0.16, cy + r * 0.34);
        ctx.lineTo(cx + r * 0.54, cy + r * 0.34);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#e6e4dd';
        ctx.beginPath();
        ctx.moveTo(cx - r * 0.08, cy - r * 0.45);
        ctx.lineTo(cx - r * 0.2, cy - r * 0.18);
        ctx.lineTo(cx - r * 0.05, cy - r * 0.22);
        ctx.lineTo(cx + r * 0.04, cy - r * 0.16);
        ctx.closePath();
        ctx.fill();
        break;
      }
      case 'city': {
        ctx.fillStyle = '#d3cab3';
        ctx.fillRect(cx - r * 0.42, cy - r * 0.04, r * 0.32, r * 0.32);
        ctx.fillRect(cx + r * 0.04, cy + r * 0.02, r * 0.34, r * 0.28);
        ctx.fillStyle = '#a44b3e';
        ctx.beginPath();
        ctx.moveTo(cx - r * 0.46, cy - r * 0.04);
        ctx.lineTo(cx - r * 0.26, cy - r * 0.24);
        ctx.lineTo(cx - r * 0.06, cy - r * 0.04);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#8e4036';
        ctx.beginPath();
        ctx.moveTo(cx, cy + r * 0.02);
        ctx.lineTo(cx + r * 0.21, cy - r * 0.16);
        ctx.lineTo(cx + r * 0.42, cy + r * 0.02);
        ctx.closePath();
        ctx.fill();
        this.drawFactionFlag(cx + r * 0.05, cy + r * 0.12, tile.owner, r);
        break;
      }
      case 'factory': {
        ctx.fillStyle = '#5c5e61';
        ctx.fillRect(cx - r * 0.44, cy - r * 0.06, r * 0.88, r * 0.38);
        ctx.fillStyle = '#383a3d';
        ctx.fillRect(cx - r * 0.34, cy - r * 0.36, r * 0.14, r * 0.3);
        ctx.fillRect(cx - r * 0.1, cy - r * 0.28, r * 0.14, r * 0.22);
        ctx.fillStyle = '#e5bd67';
        ctx.fillRect(cx - r * 0.32, cy + r * 0.06, r * 0.14, r * 0.12);
        ctx.fillRect(cx - r * 0.08, cy + r * 0.06, r * 0.14, r * 0.12);
        ctx.fillRect(cx + r * 0.16, cy + r * 0.06, r * 0.14, r * 0.12);
        this.drawFactionFlag(
          cx + r * 0.22,
          cy + r * 0.12,
          tile.owner,
          r,
          tile.owner !== null && tile.owner === tile.initialOwner
        );
        break;
      }
      case 'airport': {
        ctx.fillStyle = '#4e5559';
        ctx.fillRect(cx - r * 0.56, cy - r * 0.16, r * 1.12, r * 0.32);
        ctx.fillStyle = '#e8e4d4';
        for (let i = -2; i <= 2; i++) {
          ctx.fillRect(cx + i * r * 0.2 - 3, cy - 1.5, 6, 3);
        }
        ctx.fillStyle = '#8b8f8c';
        ctx.fillRect(cx - r * 0.36, cy - r * 0.38, r * 0.3, r * 0.18);
        this.drawFactionFlag(
          cx + r * 0.24,
          cy + r * 0.08,
          tile.owner,
          r,
          tile.owner !== null && tile.owner === tile.initialOwner
        );
        break;
      }
      case 'hq': {
        ctx.fillStyle = tile.owner === 'germany' ? '#295280' : '#8c2f29';
        ctx.fillRect(cx - r * 0.44, cy - r * 0.08, r * 0.88, r * 0.42);
        ctx.strokeStyle = '#181a18';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(cx - r * 0.44, cy - r * 0.08, r * 0.88, r * 0.42);
        ctx.fillStyle = '#e7cf75';
        ctx.fillRect(cx - r * 0.14, cy + r * 0.12, r * 0.28, r * 0.22);
        for (let i = -2; i <= 2; i += 2) {
          ctx.fillStyle = '#2d3133';
          ctx.fillRect(cx + i * r * 0.16 - 4, cy - r * 0.18, 8, r * 0.1);
        }
        this.drawFactionFlag(cx + r * 0.08, cy + r * 0.02, tile.owner, r * 1.15);
        break;
      }
      case 'sea': {
        ctx.strokeStyle = '#3b7aa8';
        ctx.lineWidth = 1.6;
        const shift = (seed % 4) - 2;
        ctx.beginPath();
        ctx.moveTo(cx - r * 0.42, cy - r * 0.14 + shift);
        ctx.lineTo(cx - r * 0.16, cy - r * 0.22 + shift);
        ctx.lineTo(cx + r * 0.12, cy - r * 0.12 + shift);
        ctx.stroke();
        ctx.strokeStyle = '#72b6df';
        ctx.beginPath();
        ctx.moveTo(cx - r * 0.18, cy + r * 0.22 - shift * 0.5);
        ctx.lineTo(cx + r * 0.1, cy + r * 0.15 - shift * 0.5);
        ctx.lineTo(cx + r * 0.36, cy + r * 0.24 - shift * 0.5);
        ctx.stroke();
        break;
      }
      case 'coast': {
        ctx.fillStyle = '#cbb987';
        ctx.beginPath();
        ctx.arc(cx, cy + r * 0.14, r * 0.54, Math.PI, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#8fd0da';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(cx - r * 0.44, cy + r * 0.18);
        ctx.lineTo(cx - r * 0.12, cy + r * 0.12);
        ctx.lineTo(cx + r * 0.2, cy + r * 0.2);
        ctx.lineTo(cx + r * 0.44, cy + r * 0.14);
        ctx.stroke();
        break;
      }
      case 'port': {
        ctx.fillStyle = '#85837a';
        ctx.fillRect(cx - r * 0.48, cy - r * 0.02, r * 0.96, r * 0.22);
        ctx.fillRect(cx - r * 0.12, cy + r * 0.16, r * 0.24, r * 0.28);
        ctx.fillStyle = '#665c4e';
        ctx.fillRect(cx - r * 0.42, cy - r * 0.28, r * 0.32, r * 0.26);
        ctx.fillStyle = '#d6b35e';
        ctx.fillRect(cx + r * 0.1, cy - r * 0.34, r * 0.06, r * 0.32);
        ctx.fillRect(cx + r * 0.1, cy - r * 0.34, r * 0.28, r * 0.06);
        ctx.strokeStyle = '#72b6df';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(cx - r * 0.42, cy + r * 0.32);
        ctx.lineTo(cx - r * 0.2, cy + r * 0.28);
        ctx.moveTo(cx + r * 0.18, cy + r * 0.32);
        ctx.lineTo(cx + r * 0.4, cy + r * 0.28);
        ctx.stroke();
        this.drawFactionFlag(
          cx + r * 0.24,
          cy + r * 0.08,
          tile.owner,
          r,
          tile.owner !== null && tile.owner === tile.initialOwner
        );
        break;
      }
      case 'reef': {
        ctx.fillStyle = '#4c5458';
        ctx.beginPath();
        ctx.moveTo(cx - r * 0.32, cy + r * 0.18);
        ctx.lineTo(cx - r * 0.14, cy - r * 0.18);
        ctx.lineTo(cx + r * 0.08, cy + r * 0.18);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#6e777a';
        ctx.beginPath();
        ctx.moveTo(cx - r * 0.02, cy + r * 0.22);
        ctx.lineTo(cx + r * 0.18, cy - r * 0.08);
        ctx.lineTo(cx + r * 0.36, cy + r * 0.22);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#dff2fa';
        ctx.fillRect(cx - r * 0.38, cy + r * 0.18, r * 0.24, 2);
        ctx.fillRect(cx + r * 0.08, cy + r * 0.22, r * 0.28, 2);
        ctx.fillRect(cx - r * 0.12, cy - r * 0.02, r * 0.14, 2);
        break;
      }
    }

    if (tile.maxCapture > 0 && tile.captureProgress < tile.maxCapture) {
      const ratio = tile.captureProgress / tile.maxCapture;
      const bw = r * 0.9;
      ctx.fillStyle = '#181a18';
      ctx.fillRect(cx - bw / 2, cy + r * 0.42, bw, 5);
      ctx.fillStyle = '#f2c94c';
      ctx.fillRect(cx - bw / 2 + 1, cy + r * 0.42 + 1, (bw - 2) * ratio, 3);
    }
  }

  private terrainBaseColor(tile: HexTile): string {
    switch (tile.terrain) {
      case 'plain':
        return '#7e994f';
      case 'forest':
        return '#5a793c';
      case 'road':
        return '#859855';
      case 'river':
        return '#336c94';
      case 'bridge':
        return '#336c94';
      case 'mountain':
        return '#7f7c6c';
      case 'city':
        return '#969680';
      case 'factory':
        return '#7e807b';
      case 'airport':
        return '#6d7a69';
      case 'hq':
        return tile.owner === 'germany' ? '#4d6d8f' : '#8f4f4b';
      case 'sea':
        return '#1e4d73';
      case 'coast':
        return '#4b8a99';
      case 'port':
        return '#2c6288';
      case 'reef':
        return '#1b4568';
    }
  }

  private drawUnit(
    state: GameState,
    unit: UnitInstance,
    cx: number,
    cy: number,
    r: number,
    isSelected: boolean,
    showActedState: boolean,
    pulse: number
  ): void {
    const ctx = this.ctx;
    const spec = getUnitSpec(unit.specId);
    const scale = r >= 26 ? 2 : 1;
    const sprite = getUnitSpriteCanvas(unit.specId, unit.faction, scale);
    const drawSize = Math.round(r * 1.18);
    const logistics = getUnitLogisticsStatus(state, unit);

    ctx.save();
    if (showActedState) {
      ctx.globalAlpha = 0.62;
    }

    ctx.fillStyle =
      unit.faction === 'germany'
        ? 'rgba(45, 116, 196, 0.42)'
        : 'rgba(204, 59, 52, 0.42)';
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.55)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(cx, cy + r * 0.28, r * 0.44, r * 0.16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    const liftY = spec.domain === 'air' ? -r * 0.12 : 0;

    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(sprite, Math.round(cx - drawSize / 2), Math.round(cy - drawSize / 2 + liftY), drawSize, drawSize);
    ctx.restore();

    if (logistics.airReturn?.critical) {
      ctx.strokeStyle = `rgba(239, 68, 68, ${0.55 + pulse * 0.4})`;
      ctx.lineWidth = 2.2;
      this.traceHex(cx, cy, r - 4);
      ctx.stroke();
    }

    if (isSelected) {
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = 2.5;
      this.traceHex(cx, cy, r - 3);
      ctx.stroke();
    }

    const rank = getUnitRank(unit.xp);
    if (rank > 0) {
      ctx.fillStyle = '#181a18';
      ctx.fillRect(cx - r * 0.52, cy - r * 0.54, rank * 7 + 4, 10);
      ctx.fillStyle = rank >= 3 ? '#ff8b42' : '#ffd166';
      ctx.font = 'bold 9px monospace';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('★'.repeat(rank), cx - r * 0.5, cy - r * 0.49);
    }

    const badges: Array<{ label: string; bg: string; border: string; fg: string }> = [];
    if (logistics.airReturn?.critical) {
      badges.push({ label: '帰還!', bg: '#7f1d1d', border: '#f87171', fg: '#fee2e2' });
    } else if (logistics.airReturn?.warning) {
      badges.push({ label: '航続!', bg: '#6b2135', border: '#fb7185', fg: '#ffe4e6' });
    } else if (logistics.fuelEmpty) {
      badges.push({ label: '燃0', bg: '#7f1d1d', border: '#f87171', fg: '#fee2e2' });
    } else if (logistics.fuelLow) {
      badges.push({ label: '燃!', bg: '#5c2b16', border: '#fb923c', fg: '#ffedd5' });
    }
    if (logistics.ammoOut) {
      badges.push({ label: '弾切', bg: '#7c2d12', border: '#fb923c', fg: '#ffedd5' });
    } else if (logistics.ammoLow) {
      badges.push({ label: '弾少', bg: '#4a3514', border: '#f59e0b', fg: '#fef3c7' });
    }
    if ((unit.cargoUids?.length ?? 0) > 0) {
      badges.push({
        label: `搭${unit.cargoUids!.length}`,
        bg: '#0f3a4a',
        border: '#38bdf8',
        fg: '#e0f2fe',
      });
    }
    if (badges.length > 0) {
      const badgeH = r >= 30 ? 12 : 10;
      ctx.font = `bold ${r >= 30 ? 9 : 8}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      badges.forEach((b, idx) => {
        const badgeW = Math.max(20, Math.ceil(ctx.measureText(b.label).width) + 6);
        const bx = cx + r * 0.54 - badgeW;
        const by = cy - r * 0.56 + idx * (badgeH + 2);
        ctx.fillStyle = b.bg;
        ctx.fillRect(bx, by, badgeW, badgeH);
        ctx.strokeStyle = b.border;
        ctx.lineWidth = 1;
        ctx.strokeRect(bx, by, badgeW, badgeH);
        ctx.fillStyle = b.fg;
        ctx.fillText(b.label, bx + badgeW / 2, by + badgeH / 2 + 0.5);
      });
    }

    // Bottom-left "E" (End) badge for acted units
    if (showActedState) {
      const ew = r >= 30 ? 15 : 13;
      const eh = r >= 30 ? 14 : 12;
      const ex = cx - r * 0.14 - ew;
      const ey = cy + r * 0.14;
      ctx.fillStyle = unit.faction === 'germany' ? '#102033' : '#381414';
      ctx.fillRect(ex, ey, ew, eh);
      ctx.strokeStyle = unit.faction === 'germany' ? '#ffd166' : '#ffad99';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(ex, ey, ew, eh);
      ctx.fillStyle = unit.faction === 'germany' ? '#ffd166' : '#ffad99';
      ctx.font = `bold ${r >= 30 ? 10 : 9}px monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('E', ex + ew / 2, ey + eh / 2 + 0.5);
    }

    const plateW = r >= 30 ? 20 : 16;
    const plateH = r >= 30 ? 14 : 12;
    const px = cx + r * 0.14;
    const py = cy + r * 0.14;
    ctx.fillStyle = unit.faction === 'germany' ? '#123257' : '#5c1614';
    ctx.fillRect(px, py, plateW, plateH);
    ctx.strokeStyle =
      unit.faction === 'germany'
        ? showActedState
          ? '#597a99'
          : '#7bc0ff'
        : showActedState
        ? '#8f5754'
        : '#ff948d';
    ctx.lineWidth = 1;
    ctx.strokeRect(px, py, plateW, plateH);
    ctx.fillStyle = unit.hp <= 3 ? '#ff6b6b' : '#fff8e7';
    ctx.font = `bold ${r >= 30 ? 11 : 9}px monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(unit.hp), px + plateW / 2, py + plateH / 2 + 0.5);
  }

  public render(state: GameState, view: MapViewState): void {
    const ctx = this.ctx;
    this.updateOrigin(state);

    ctx.save();
    ctx.scale(this.dpr, this.dpr);

    ctx.fillStyle = '#1d2420';
    ctx.fillRect(0, 0, this.widthCss, this.heightCss);

    const visible = state.fogOfWar ? computeVisibleHexes(state, 'germany') : null;
    const r = this.radius;

    for (const tile of state.tiles) {
      const { x, y } = hexToPixel(tile.col, tile.row, r, this.originX, this.originY);
      this.traceHex(x, y, r - 0.5);
      ctx.fillStyle = this.terrainBaseColor(tile);
      ctx.fill();
      ctx.strokeStyle = 'rgba(20, 26, 20, 0.38)';
      ctx.lineWidth = 1;
      ctx.stroke();

      this.drawTerrainDetail(state, tile, x, y, r);
    }

    const pulse = 0.5 + 0.5 * Math.sin(view.pulseTime * 0.006);
    for (const node of view.reachable.values()) {
      const key = hexKey(node.col, node.row);
      const { x, y } = hexToPixel(node.col, node.row, r, this.originX, this.originY);
      this.traceHex(x, y, r - 2);
      const isCapTarget = view.capturableReachableKeys.has(key);
      ctx.fillStyle = isCapTarget
        ? `rgba(242, 193, 78, ${0.22 + pulse * 0.14})`
        : `rgba(56, 189, 248, ${0.22 + pulse * 0.08})`;
      ctx.fill();
      ctx.strokeStyle = isCapTarget ? 'rgba(242, 193, 78, 0.95)' : 'rgba(125, 211, 252, 0.85)';
      ctx.lineWidth = isCapTarget ? 2.2 : 1.6;
      ctx.stroke();

      if (isCapTarget) {
        const bw = r >= 30 ? 38 : 34;
        const bh = 13;
        const bx = x - bw / 2;
        const by = y - r * 0.58;
        ctx.fillStyle = '#1c180f';
        ctx.fillRect(bx, by, bw, bh);
        ctx.strokeStyle = '#f2c14e';
        ctx.lineWidth = 1;
        ctx.strokeRect(bx, by, bw, bh);
        ctx.fillStyle = '#ffd166';
        ctx.font = 'bold 9px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('占領可', x, by + bh / 2 + 0.5);
      }
    }

    for (const uKey of view.unloadTargetKeys) {
      const [colStr, rowStr] = uKey.split(',');
      const uCol = Number(colStr);
      const uRow = Number(rowStr);
      if (!Number.isFinite(uCol) || !Number.isFinite(uRow)) continue;
      const { x, y } = hexToPixel(uCol, uRow, r, this.originX, this.originY);
      this.traceHex(x, y, r - 2);
      ctx.fillStyle = `rgba(52, 211, 153, ${0.28 + pulse * 0.16})`;
      ctx.fill();
      ctx.strokeStyle = `rgba(110, 231, 183, ${0.85 + pulse * 0.15})`;
      ctx.lineWidth = 2.6;
      ctx.stroke();

      const bw = 34;
      const bh = 13;
      const bx = x - bw / 2;
      const by = y - r * 0.58;
      ctx.fillStyle = '#0f3a2c';
      ctx.fillRect(bx, by, bw, bh);
      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 1;
      ctx.strokeRect(bx, by, bw, bh);
      ctx.fillStyle = '#d1fae5';
      ctx.font = 'bold 9px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(view.unloadModeLabel, x, by + bh / 2 + 0.5);
    }

    if (view.selectedFacility) {
      const { x, y } = hexToPixel(view.selectedFacility.col, view.selectedFacility.row, r, this.originX, this.originY);
      this.traceHex(x, y, r - 2.5);
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }

    if (view.hoveredHex) {
      const node = view.reachable.get(hexKey(view.hoveredHex.col, view.hoveredHex.row));
      if (node && node.path.length > 1) {
        ctx.strokeStyle = '#ffd166';
        ctx.lineWidth = 4;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        node.path.forEach((p, idx) => {
          const pt = hexToPixel(p.col, p.row, r, this.originX, this.originY);
          if (idx === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        });
        ctx.stroke();

        const end = node.path[node.path.length - 1];
        if (end) {
          const ep = hexToPixel(end.col, end.row, r, this.originX, this.originY);
          ctx.fillStyle = '#1f231e';
          ctx.fillRect(ep.x - 16, ep.y - r * 0.56, 32, 14);
          ctx.strokeStyle = '#ffd166';
          ctx.lineWidth = 1;
          ctx.strokeRect(ep.x - 16, ep.y - r * 0.56, 32, 14);
          ctx.fillStyle = '#ffd166';
          ctx.font = 'bold 10px monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(`-${Math.ceil(node.cost)}`, ep.x, ep.y - r * 0.56 + 7);
        }
      }
    }

    if (visible) {
      for (const tile of state.tiles) {
        if (visible.has(hexKey(tile.col, tile.row))) continue;
        const { x, y } = hexToPixel(tile.col, tile.row, r, this.originX, this.originY);
        this.traceHex(x, y, r - 0.2);
        ctx.fillStyle = 'rgba(12, 16, 15, 0.62)';
        ctx.fill();
      }
    }

    for (const unit of state.units) {
      if (unit.carriedBy) continue;
      if (state.fogOfWar && !isUnitVisible(state, unit, 'germany')) {
        continue;
      }
      const { x, y } = hexToPixel(unit.col, unit.row, r, this.originX, this.originY);
      this.drawUnit(
        state,
        unit,
        x,
        y,
        r,
        unit.uid === view.selectedUnitUid,
        unit.hasActed && unit.faction === state.activeFaction,
        pulse
      );

      if (view.canCaptureSelectedTile && unit.uid === view.selectedUnitUid) {
        this.traceHex(x, y, r - 2);
        ctx.strokeStyle = `rgba(255, 209, 102, ${0.65 + pulse * 0.35})`;
        ctx.lineWidth = 3;
        ctx.stroke();

        const bw = 38;
        const bh = 14;
        const bx = x - bw / 2;
        const by = y - r * 0.72;
        ctx.fillStyle = '#7d5b22';
        ctx.fillRect(bx, by, bw, bh);
        ctx.strokeStyle = '#ffd166';
        ctx.lineWidth = 1.2;
        ctx.strokeRect(bx, by, bw, bh);
        ctx.fillStyle = '#fff8dc';
        ctx.font = 'bold 10px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('占領!', x, by + bh / 2 + 0.5);
      }

      if (view.attackableUids.has(unit.uid)) {
        this.traceHex(x, y, r - 2.5);
        ctx.strokeStyle = `rgba(239, 68, 68, ${0.7 + pulse * 0.3})`;
        ctx.lineWidth = 3;
        ctx.stroke();

        ctx.fillStyle = '#ff4d4f';
        ctx.fillRect(x - 2, y - r * 0.65, 4, 9);
        ctx.fillRect(x - 2, y + r * 0.65 - 9, 4, 9);
        ctx.fillRect(x - r * 0.65, y - 2, 9, 4);
        ctx.fillRect(x + r * 0.65 - 9, y - 2, 9, 4);
      }

      if (view.mergeableUids.has(unit.uid)) {
        this.traceHex(x, y, r - 2.5);
        ctx.strokeStyle = `rgba(52, 211, 153, ${0.7 + pulse * 0.3})`;
        ctx.lineWidth = 3;
        ctx.stroke();

        const bw = 34;
        const bh = 14;
        const bx = x - bw / 2;
        const by = y - r * 0.72;
        ctx.fillStyle = '#143d2c';
        ctx.fillRect(bx, by, bw, bh);
        ctx.strokeStyle = '#34d399';
        ctx.lineWidth = 1.2;
        ctx.strokeRect(bx, by, bw, bh);
        ctx.fillStyle = '#d1fae5';
        ctx.font = 'bold 10px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('合流', x, by + bh / 2 + 0.5);
      }

      if (view.loadableTransportUids.has(unit.uid)) {
        this.traceHex(x, y, r - 2.5);
        ctx.strokeStyle = `rgba(56, 189, 248, ${0.75 + pulse * 0.25})`;
        ctx.lineWidth = 3;
        ctx.stroke();

        const bw = 34;
        const bh = 14;
        const bx = x - bw / 2;
        const by = y - r * 0.72;
        ctx.fillStyle = '#0f3a4a';
        ctx.fillRect(bx, by, bw, bh);
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 1.2;
        ctx.strokeRect(bx, by, bw, bh);
        ctx.fillStyle = '#e0f2fe';
        ctx.font = 'bold 10px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('搭載', x, by + bh / 2 + 0.5);
      }
    }

    if (view.hoveredHex) {
      const { x, y } = hexToPixel(view.hoveredHex.col, view.hoveredHex.row, r, this.originX, this.originY);
      this.traceHex(x, y, r - 1.5);
      ctx.strokeStyle = 'rgba(255, 248, 220, 0.8)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    if (state.timeOfDay === 'dusk') {
      ctx.fillStyle = 'rgba(210, 115, 45, 0.11)';
      ctx.fillRect(0, 0, this.widthCss, this.heightCss);
    } else if (state.timeOfDay === 'night') {
      ctx.fillStyle = 'rgba(10, 22, 52, 0.24)';
      ctx.fillRect(0, 0, this.widthCss, this.heightCss);
    }

    if (state.weather === 'rain') {
      ctx.fillStyle = 'rgba(120, 160, 210, 0.06)';
      ctx.fillRect(0, 0, this.widthCss, this.heightCss);
      ctx.strokeStyle = 'rgba(200, 228, 255, 0.25)';
      ctx.lineWidth = 1;
      const offset = (view.pulseTime * 0.25) % 40;
      for (let i = -40; i < this.widthCss + 40; i += 28) {
        for (let j = -40; j < this.heightCss + 40; j += 36) {
          const rx = i + j * 0.2 - offset * 0.5;
          const ry = j + offset;
          ctx.beginPath();
          ctx.moveTo(rx, ry);
          ctx.lineTo(rx - 6, ry + 14);
          ctx.stroke();
        }
      }
    } else if (state.weather === 'snow') {
      ctx.fillStyle = 'rgba(220, 236, 255, 0.08)';
      ctx.fillRect(0, 0, this.widthCss, this.heightCss);
      ctx.fillStyle = 'rgba(240, 248, 255, 0.48)';
      const offsetY = (view.pulseTime * 0.06) % 48;
      const offsetX = Math.sin(view.pulseTime * 0.0015) * 10;
      for (let i = -48; i < this.widthCss + 48; i += 34) {
        for (let j = -48; j < this.heightCss + 48; j += 42) {
          const sx = Math.round(i + ((j * 7) % 19) + offsetX);
          const sy = Math.round(j + offsetY);
          const sz = (i + j) % 2 === 0 ? 3 : 2;
          ctx.fillRect(sx, sy, sz, sz);
        }
      }
    }

    ctx.restore();
  }
}
