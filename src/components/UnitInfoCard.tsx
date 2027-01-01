"use client";

import { getUnitSpec } from "@/data/units";
import { canUnitFireAfterMove, getRankName, isLongRangeUnit } from "@/engine/combat";
import { canEvolveUnit, getUnitLogisticsStatus } from "@/engine/gameState";
import type { GameState, UnitInstance } from "@/engine/types";
import { getUnitSpriteDataUrl } from "@/render/sprites";

export interface UnitInfoCardProps {
  state: GameState;
  unit: UnitInstance;
  title: string;
  variant?: "selected" | "hovered";
}

export function UnitInfoCard({
  state,
  unit,
  title,
  variant = "selected",
}: UnitInfoCardProps) {
  const spec = getUnitSpec(unit.specId);
  const spriteUrl = getUnitSpriteDataUrl(spec.id, unit.faction);
  const hpPct = Math.round((unit.hp / 10) * 100);
  const fuelPct = Math.round((unit.fuel / spec.maxFuel) * 100);
  const xpPct = Math.min(100, Math.round(((unit.xp % 100) / 100) * 100));
  const evolveTarget = spec.evolveTo ? getUnitSpec(spec.evolveTo) : null;
  const showNoMoveFireTag =
    spec.weapons.length > 0 && (isLongRangeUnit(spec) || !canUnitFireAfterMove(spec));
  const logistics = getUnitLogisticsStatus(state, unit);
  const airReturn = logistics.airReturn;

  return (
    <div className={`card panel-box ${variant === "hovered" ? "hovered-unit-card" : ""}`}>
      <div className="card-title">
        <span>{title}</span>
        <span className={`faction-tag ${unit.faction}`}>
          {unit.faction === "germany" ? "ドイツ軍" : "連合軍"}
        </span>
      </div>
      <div className="unit-header">
        <div className="unit-thumb">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {spriteUrl ? <img src={spriteUrl} alt={spec.shortName} /> : null}
        </div>
        <div className="unit-meta">
          <div className="unit-name">{spec.name}</div>
          <div className="unit-sub">
            移動 {spec.movePoints} / 索敵 {spec.vision} / {getRankName(unit.xp)} (XP:{unit.xp})
          </div>
        </div>
      </div>
      <div className="unit-status-row">
        {unit.faction === "germany" ? (
          <span className={`unit-status-pill ${unit.hasActed ? "acted" : "ready"}`}>
            {unit.hasActed ? "行動済 (E)" : "行動可能"}
          </span>
        ) : null}
        {spec.canCapture ? <span className="capture-capable-tag">拠点占領可</span> : null}
        {spec.category === "recon" ? (
          <span className="recon-tag">偵察特化(視界{spec.vision})</span>
        ) : null}
        {spec.isStealth ? <span className="stealth-tag">隠密潜航</span> : null}
        {spec.canDetectStealth ? <span className="asw-tag">対潜探知(2)</span> : null}
        {spec.canResupplyAir ? <span className="carrier-tag">洋上航空補給</span> : null}
        {(spec.transportCapacity ?? 0) > 0 ? (
          <span className="transport-tag">輸送(定員{spec.transportCapacity})</span>
        ) : null}
        {spec.canAirdrop ? <span className="airdrop-tag">空挺降下可</span> : null}
        {showNoMoveFireTag ? <span className="no-move-fire-tag">移動後攻撃不可</span> : null}
        {airReturn?.critical ? (
          <span className="fuel-crit-tag">
            {airReturn.nearestAirport ? "帰還限界！" : "帰還空港なし"}
          </span>
        ) : airReturn?.warning ? (
          <span className="fuel-warn-tag">航続警戒</span>
        ) : logistics.fuelEmpty ? (
          <span className="fuel-crit-tag">燃料切れ</span>
        ) : logistics.fuelLow ? (
          <span className="fuel-warn-tag">燃料低下</span>
        ) : null}
        {logistics.ammoOut ? (
          <span className="ammo-out-tag">弾切れ</span>
        ) : logistics.ammoLow ? (
          <span className="ammo-low-tag">残弾低下</span>
        ) : null}
      </div>
      <div className="bar-row">
        <span className="bar-lbl">戦力</span>
        <div className="bar-track">
          <div className={`bar-fill hp ${unit.hp <= 3 ? "low" : ""}`} style={{ width: `${hpPct}%` }} />
        </div>
        <span>{unit.hp}/10</span>
      </div>
      <div className="bar-row">
        <span className="bar-lbl">燃料</span>
        <div className="bar-track">
          <div
            className={`bar-fill fuel ${logistics.fuelLow || logistics.fuelEmpty ? "low" : ""}`}
            style={{ width: `${fuelPct}%` }}
          />
        </div>
        <span>
          {unit.fuel}/{spec.maxFuel}
        </span>
      </div>
      {airReturn ? (
        <div
          className={`air-return-note ${
            airReturn.critical ? "critical" : airReturn.warning ? "warning" : ""
          }`}
        >
          {airReturn.onFriendlyAirport
            ? "最寄り空港: 駐機中（ターン開始時に自動補給）"
            : airReturn.onFriendlyCarrier
            ? "空母随伴中（ターン開始時に洋上自動補給・整備）"
            : airReturn.nearestAirport
            ? `${
                airReturn.returnSource === "carrier" ? "最寄り味方空母" : "最寄り自軍空港"
              }: ${airReturn.distance}ヘックス / 帰還目安 燃料${airReturn.requiredFuel}（残${unit.fuel}）`
            : `最寄り自軍空港: なし（空港占領が必要 / 残燃料${unit.fuel}）`}
        </div>
      ) : null}
      <div className="bar-row">
        <span className="bar-lbl">経験</span>
        <div className="bar-track">
          <div className="bar-fill xp" style={{ width: `${xpPct}%` }} />
        </div>
        <span>{unit.xp}</span>
      </div>
      {(spec.transportCapacity ?? 0) > 0 ? (() => {
        const cargoUnits = state.units.filter((u) => u.carriedBy === unit.uid);
        return (
          <div className="cargo-box">
            <div className="cargo-title">
              搭載部隊 ({cargoUnits.length}/{spec.transportCapacity})
            </div>
            {cargoUnits.length > 0 ? (
              cargoUnits.map((c) => {
                const cSpec = getUnitSpec(c.specId);
                return (
                  <div key={c.uid} className="cargo-item">
                    <span>{cSpec.name}</span>
                    <span>戦力 {c.hp}/10</span>
                  </div>
                );
              })
            ) : (
              <div className="unit-sub">
                {spec.domain === "air"
                  ? "空（自軍空港上で歩兵を搭載可）"
                  : spec.domain === "sea"
                  ? "空（沿岸・港湾で陸上部隊を搭載可）"
                  : "空（歩兵・砲兵を隣接/移動で搭載可）"}
              </div>
            )}
          </div>
        );
      })() : null}
      <div className="weapon-table">
        {spec.weapons.length > 0 ? (
          spec.weapons.map((w, idx) => {
            const curAmmo = unit.ammo[idx] ?? 0;
            const ammoClass = curAmmo <= 0 ? "ammo-empty" : curAmmo === 1 ? "ammo-low" : "";
            return (
              <div key={w.id}>
                <div className={`weapon-item ${ammoClass}`}>
                  <strong>{w.name}</strong>
                  <span>
                    射程{w.minRange}-{w.maxRange} / 弾{curAmmo}/{w.maxAmmo}
                    {curAmmo <= 0 ? <span className="weapon-ammo-badge">弾切れ</span> : null}
                  </span>
                </div>
                <div className="weapon-powers">
                  歩:{w.power.soft} 戦:{w.power.armor} 空:{w.power.air} 艦:{w.power.ship}
                </div>
              </div>
            );
          })
        ) : (spec.transportCapacity ?? 0) > 0 ? (
          <div className="unit-sub">
            非武装輸送艦（最大{spec.transportCapacity}部隊を搭載・沿岸揚陸可）
          </div>
        ) : (
          <div className="unit-sub">非武装（ターン開始時に隣接陸軍を自動補給／手動補給可）</div>
        )}
      </div>
      {evolveTarget && spec.evolveXp !== undefined && spec.evolveCost !== undefined ? (
        <div className="evolve-note">
          進化先: <strong>{evolveTarget.shortName}</strong>（XP {spec.evolveXp} / 資金 {spec.evolveCost} /{" "}
          {spec.domain === "air" ? "空港" : spec.domain === "sea" ? "港湾" : "工場"}）
          {canEvolveUnit(state, unit) ? <b> → 進化可能！</b> : null}
        </div>
      ) : null}
    </div>
  );
}
