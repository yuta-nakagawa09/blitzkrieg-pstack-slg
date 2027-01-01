"use client";

import { useEffect, useRef, useState } from "react";
import { sfx } from "@/audio/sfx";
import { getTerrainSpec } from "@/data/terrains";
import { getUnitSpec } from "@/data/units";
import type { CombatResult, TerrainType } from "@/engine/types";
import { getUnitSpriteCanvas } from "@/render/sprites";

export type AnimSpeed = "normal" | "fast" | "off";

function drawTerrainBg(
  ctx: CanvasRenderingContext2D,
  x: number,
  w: number,
  h: number,
  terrain: TerrainType,
  isAir: boolean
): void {
  const skyGrad = ctx.createLinearGradient(0, 0, 0, h * 0.58);
  skyGrad.addColorStop(0, "#365878");
  skyGrad.addColorStop(1, "#8fb2cb");
  ctx.fillStyle = skyGrad;
  ctx.fillRect(x, 0, w, h * 0.58);

  ctx.fillStyle = "rgba(240, 244, 248, 0.55)";
  ctx.fillRect(x + 26, 22, 54, 12);
  ctx.fillRect(x + 40, 14, 28, 10);
  ctx.fillRect(x + 150, 32, 46, 10);

  const isWater = terrain === "sea" || terrain === "coast" || terrain === "port" || terrain === "reef";

  if (isAir) {
    if (isWater) {
      ctx.fillStyle = "#1c4b72";
      ctx.fillRect(x, h * 0.72, w, h * 0.28);
      ctx.fillStyle = "#153b5c";
      ctx.fillRect(x, h * 0.84, w, h * 0.16);
      ctx.fillStyle = "rgba(218, 240, 252, 0.55)";
      for (let i = 10; i < w - 16; i += 38) {
        ctx.fillRect(x + i, h * 0.78, 18, 2);
        ctx.fillRect(x + i + 12, h * 0.9, 14, 2);
      }
    } else {
      ctx.fillStyle = "#536b43";
      ctx.fillRect(x, h * 0.72, w, h * 0.28);
      ctx.fillStyle = "#405837";
      ctx.fillRect(x, h * 0.84, w, h * 0.16);
    }
    return;
  }

  if (isWater) {
    ctx.fillStyle = "#28618a";
    ctx.fillRect(x, h * 0.52, w, h * 0.12);
    ctx.fillStyle = "#1a4569";
    ctx.fillRect(x, h * 0.58, w, h * 0.42);
    ctx.fillStyle = "#76b9df";
    for (let i = 8; i < w - 16; i += 32) {
      ctx.fillRect(x + i, h * 0.64, 16, 2);
      ctx.fillRect(x + i + 10, h * 0.78, 14, 2);
      ctx.fillRect(x + i + 4, h * 0.9, 18, 2);
    }
    if (terrain === "coast") {
      ctx.fillStyle = "#c9b681";
      ctx.fillRect(x, h * 0.52, w, h * 0.08);
      ctx.fillStyle = "#dff2fa";
      ctx.fillRect(x, h * 0.6, w, 2);
    } else if (terrain === "reef") {
      ctx.fillStyle = "#4c5458";
      for (let i = 18; i < w - 24; i += 54) {
        ctx.beginPath();
        ctx.moveTo(x + i, h * 0.56);
        ctx.lineTo(x + i + 14, h * 0.44);
        ctx.lineTo(x + i + 28, h * 0.58);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = "#dff2fa";
        ctx.fillRect(x + i - 2, h * 0.58, 32, 2);
        ctx.fillStyle = "#4c5458";
      }
    } else if (terrain === "port") {
      ctx.fillStyle = "#7f7c73";
      ctx.fillRect(x, h * 0.48, w, h * 0.12);
      ctx.fillStyle = "#5a5144";
      ctx.fillRect(x + 22, h * 0.36, 36, h * 0.16);
      ctx.fillStyle = "#d6b35e";
      ctx.fillRect(x + w - 58, h * 0.3, 4, h * 0.22);
      ctx.fillRect(x + w - 58, h * 0.3, 28, 3);
    }
    return;
  }

  let ground = "#6f8743";
  let ridge = "#4c6131";
  if (terrain === "city" || terrain === "factory" || terrain === "hq") {
    ground = "#7c7b72";
    ridge = "#54534d";
  } else if (terrain === "forest") {
    ground = "#496630";
    ridge = "#2e471e";
  } else if (terrain === "mountain") {
    ground = "#7a7566";
    ridge = "#575347";
  } else if (terrain === "road" || terrain === "bridge") {
    ground = "#9a8c6c";
    ridge = "#697c3f";
  }

  ctx.fillStyle = ridge;
  ctx.fillRect(x, h * 0.52, w, h * 0.1);
  ctx.fillStyle = ground;
  ctx.fillRect(x, h * 0.58, w, h * 0.42);

  if (terrain === "forest") {
    for (let i = 10; i < w - 10; i += 34) {
      ctx.fillStyle = "#243c1a";
      ctx.beginPath();
      ctx.moveTo(x + i, h * 0.34);
      ctx.lineTo(x + i - 14, h * 0.6);
      ctx.lineTo(x + i + 14, h * 0.6);
      ctx.closePath();
      ctx.fill();
    }
  } else if (terrain === "city" || terrain === "factory" || terrain === "hq") {
    for (let i = 16; i < w - 20; i += 44) {
      ctx.fillStyle = "#4c4c47";
      ctx.fillRect(x + i, h * 0.36, 26, h * 0.24);
      ctx.fillStyle = "#d9b45b";
      ctx.fillRect(x + i + 5, h * 0.42, 4, 4);
      ctx.fillRect(x + i + 15, h * 0.42, 4, 4);
    }
  } else if (terrain === "mountain") {
    ctx.fillStyle = "#625d52";
    ctx.beginPath();
    ctx.moveTo(x + w * 0.5, h * 0.22);
    ctx.lineTo(x + 12, h * 0.6);
    ctx.lineTo(x + w - 12, h * 0.6);
    ctx.closePath();
    ctx.fill();
  }
}

const SQUAD_OFFSETS: ReadonlyArray<readonly [number, number]> = [
  [-46, -10], [-14, -14], [18, -8], [46, -12],
  [-60, 14], [-28, 18], [4, 14], [36, 18],
  [-12, 42], [22, 44],
];

function drawSquad(
  ctx: CanvasRenderingContext2D,
  specId: string,
  faction: "germany" | "allies",
  facing: "right" | "left",
  centerX: number,
  baseY: number,
  count: number,
  isAir: boolean,
  shakeX: number
): void {
  const sprite = getUnitSpriteCanvas(specId, faction, 2, facing);
  const drawN = Math.max(0, Math.min(10, count));
  const size = isAir ? 36 : 34;
  ctx.imageSmoothingEnabled = false;
  for (let i = 0; i < drawN; i++) {
    const offset = SQUAD_OFFSETS[i];
    if (!offset) continue;
    const [ox, oy] = offset;
    const px = Math.round(centerX + ox * (facing === "right" ? 0.95 : -0.95) - size / 2 + shakeX);
    const py = Math.round((isAir ? baseY - 38 : baseY) + oy * 0.62 - size / 2);
    ctx.drawImage(sprite, px, py, size, size);
  }
}

function drawExplosion(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.fillStyle = "#ff6b35";
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#ffd166";
  ctx.beginPath();
  ctx.arc(x, y, r * 0.62, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#fff9e6";
  ctx.beginPath();
  ctx.arc(x, y, r * 0.28, 0, Math.PI * 2);
  ctx.fill();
}

export interface BattleModalProps {
  result: CombatResult;
  speed: AnimSpeed;
  onDone: () => void;
}

export function BattleModal({ result, speed, onDone }: BattleModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const onDoneRef = useRef(onDone);
  useEffect(() => {
    onDoneRef.current = onDone;
  }, [onDone]);

  const leftIsAttacker = result.attackerFaction === "germany";
  const leftSpec = getUnitSpec(leftIsAttacker ? result.attackerSpecId : result.defenderSpecId);
  const rightSpec = getUnitSpec(leftIsAttacker ? result.defenderSpecId : result.attackerSpecId);
  const leftTerrain = leftIsAttacker ? result.attackerTerrain : result.defenderTerrain;
  const rightTerrain = leftIsAttacker ? result.defenderTerrain : result.attackerTerrain;
  const leftStartHp = leftIsAttacker ? result.attackerStartHp : result.defenderStartHp;
  const rightStartHp = leftIsAttacker ? result.defenderStartHp : result.attackerStartHp;
  const leftEndHp = leftIsAttacker ? result.attackerEndHp : result.defenderEndHp;
  const rightEndHp = leftIsAttacker ? result.defenderEndHp : result.attackerEndHp;

  const [leftHp, setLeftHp] = useState(leftStartHp);
  const [rightHp, setRightHp] = useState(rightStartHp);
  const [msg, setMsg] = useState(`${result.attackerWeaponName} 攻撃開始！`);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const totalMs = speed === "fast" ? 680 : 1450;
    const start = performance.now();
    let rafId = 0;
    let timerId: ReturnType<typeof setTimeout> | null = null;
    let finished = false;
    let firedAtk = false;
    let firedDef = false;

    const finish = () => {
      if (finished) return;
      finished = true;
      cancelAnimationFrame(rafId);
      if (timerId !== null) clearTimeout(timerId);
      onDoneRef.current();
    };

    const frame = (now: number) => {
      if (finished) return;
      const t = Math.min(1, (now - start) / totalMs);
      const W = canvas.width;
      const H = canvas.height;
      const half = W / 2;

      ctx.clearRect(0, 0, W, H);
      drawTerrainBg(ctx, 0, half - 2, H, leftTerrain, leftSpec.domain === "air");
      drawTerrainBg(ctx, half + 2, half - 2, H, rightTerrain, rightSpec.domain === "air");

      ctx.fillStyle = "#141715";
      ctx.fillRect(half - 2, 0, 4, H);

      const atkPhase = t < 0.48;
      const defPhase = result.countered && t >= 0.48 && t < 0.88;

      if (!firedAtk && t >= 0.08) {
        firedAtk = true;
        const cat = getUnitSpec(result.attackerSpecId).category;
        if (cat === "bomber") sfx.diveBomb();
        else if (cat === "infantry") sfx.machinegun();
        else sfx.cannon();
      }
      if (!firedDef && defPhase) {
        firedDef = true;
        sfx.cannon();
      }

      const atkProgress = Math.min(1, t / 0.45);
      const defProgress = result.countered ? Math.max(0, Math.min(1, (t - 0.48) / 0.38)) : 0;

      const curLeftHp = leftIsAttacker
        ? Math.round(leftStartHp + (leftEndHp - leftStartHp) * defProgress)
        : Math.round(leftStartHp + (leftEndHp - leftStartHp) * atkProgress);
      const curRightHp = leftIsAttacker
        ? Math.round(rightStartHp + (rightEndHp - rightStartHp) * atkProgress)
        : Math.round(rightStartHp + (rightEndHp - rightStartHp) * defProgress);

      setLeftHp(Math.max(0, curLeftHp));
      setRightHp(Math.max(0, curRightHp));

      const leftShake =
        (!leftIsAttacker && atkPhase && atkProgress > 0.35) || (leftIsAttacker && defPhase && defProgress > 0.3)
          ? Math.sin(t * 95) * 4
          : 0;
      const rightShake =
        (leftIsAttacker && atkPhase && atkProgress > 0.35) || (!leftIsAttacker && defPhase && defProgress > 0.3)
          ? Math.sin(t * 95) * 4
          : 0;

      drawSquad(ctx, leftSpec.id, "germany", "right", half * 0.5, H * 0.68, curLeftHp, leftSpec.domain === "air", leftShake);
      drawSquad(ctx, rightSpec.id, "allies", "left", half + half * 0.5, H * 0.68, curRightHp, rightSpec.domain === "air", rightShake);

      if (atkPhase && atkProgress > 0.1 && atkProgress < 0.85) {
        const hitSideX = leftIsAttacker ? half + half * 0.5 : half * 0.5;
        const shotX = leftIsAttacker ? half * 0.85 : half + half * 0.15;
        ctx.strokeStyle = "#ffd166";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(shotX, H * 0.55);
        ctx.lineTo(hitSideX, H * 0.52);
        ctx.stroke();
        if (atkProgress > 0.32 && result.attackerDamageDealt > 0) {
          drawExplosion(
            ctx,
            hitSideX + (Math.random() - 0.5) * 38,
            H * 0.56 + (Math.random() - 0.5) * 20,
            18 + Math.random() * 14
          );
        }
      }

      if (defPhase && defProgress > 0.1 && defProgress < 0.85) {
        setMsg(`${result.defenderWeaponName ?? "反撃"}！`);
        const hitSideX = leftIsAttacker ? half * 0.5 : half + half * 0.5;
        if (defProgress > 0.25 && result.defenderDamageDealt > 0) {
          drawExplosion(
            ctx,
            hitSideX + (Math.random() - 0.5) * 38,
            H * 0.56 + (Math.random() - 0.5) * 20,
            16 + Math.random() * 12
          );
        }
      } else if (t >= 0.82) {
        if (result.defenderDestroyed) {
          setMsg(`敵部隊撃破！ +${result.attackerXpGained} XP${result.attackerRankedUp ? " ★ランクUP!" : ""}`);
        } else if (result.attackerDestroyed) {
          setMsg("自部隊が撃破された…");
        } else {
          setMsg(`戦闘終了（与${result.attackerDamageDealt} / 被${result.defenderDamageDealt}）+${result.attackerXpGained} XP`);
        }
      }

      ctx.fillStyle = "rgba(18, 22, 18, 0.72)";
      ctx.fillRect(6, 6, 86, 18);
      ctx.fillRect(half + 8, 6, 86, 18);
      ctx.fillStyle = "#efe5ca";
      ctx.font = "bold 11px sans-serif";
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(getTerrainSpec(leftTerrain).name, 12, 15);
      ctx.fillText(getTerrainSpec(rightTerrain).name, half + 14, 15);

      if (t >= 1) {
        timerId = setTimeout(finish, speed === "fast" ? 140 : 320);
        return;
      }
      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);

    return () => {
      finished = true;
      cancelAnimationFrame(rafId);
      if (timerId !== null) clearTimeout(timerId);
    };
  }, [leftEndHp, leftIsAttacker, leftSpec.domain, leftSpec.id, leftStartHp, leftTerrain, result, rightEndHp, rightSpec.domain, rightSpec.id, rightStartHp, rightTerrain, speed]);

  return (
    <div className="battle-modal-backdrop" onClick={onDone} role="dialog" aria-modal="true" aria-label="戦闘アニメーション">
      <div className="battle-modal">
        <div className="battle-header">
          <span className="badge-ger">{leftSpec.name}</span>
          <span className="battle-vs">VS</span>
          <span className="badge-all">{rightSpec.name}</span>
        </div>
        <canvas ref={canvasRef} className="battle-canvas" width={520} height={220} />
        <div className="battle-footer">
          <div className="battle-hp-col">
            <span className="hp-label">ドイツ軍 残存</span>
            <span className="hp-val">{leftHp}</span>
          </div>
          <div className="battle-msg">{msg}</div>
          <div className="battle-hp-col right">
            <span className="hp-label">連合軍 残存</span>
            <span className="hp-val">{rightHp}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
