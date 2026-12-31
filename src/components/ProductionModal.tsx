"use client";

import { getTerrainSpec } from "@/data/terrains";
import { getProducibleUnits } from "@/data/units";
import type { TerrainType } from "@/engine/types";
import { getUnitSpriteDataUrl } from "@/render/sprites";

export interface ProductionModalProps {
  facilityType: TerrainType;
  funds: number;
  onProduce: (specId: string) => void;
  onClose: () => void;
}

export function ProductionModal({
  facilityType,
  funds,
  onProduce,
  onClose,
}: ProductionModalProps) {
  const specs = getProducibleUnits("germany", facilityType);
  const producesDomain = getTerrainSpec(facilityType).producesDomain;
  const headingLabel =
    producesDomain === "air"
      ? "空港 — 航空機生産"
      : producesDomain === "sea"
      ? "港湾 — 海軍兵器生産"
      : "工場 — 陸軍兵器生産";

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="兵器生産">
      <div className="modal-box panel-box">
        <div className="modal-head">
          <h2>
            {headingLabel}（資金: {funds}）
          </h2>
          <button type="button" className="cmd-btn" onClick={onClose}>
            閉じる
          </button>
        </div>
        <div className="prod-list">
          {specs.map((spec) => {
            const affordable = funds >= spec.cost;
            const spriteUrl = getUnitSpriteDataUrl(spec.id, "germany");
            return (
              <div key={spec.id} className={`prod-item ${affordable ? "" : "locked"}`}>
                <div className="unit-thumb">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {spriteUrl ? <img src={spriteUrl} alt={spec.shortName} /> : null}
                </div>
                <div className="prod-info">
                  <div className="prod-name">{spec.name}</div>
                  <div className="prod-stats">
                    費用 {spec.cost} / 移動 {spec.movePoints} / 燃料 {spec.maxFuel} / 索敵 {spec.vision}
                  </div>
                  <button
                    type="button"
                    className={`cmd-btn ${affordable ? "primary" : ""}`}
                    disabled={!affordable}
                    onClick={() => onProduce(spec.id)}
                  >
                    配備する
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
