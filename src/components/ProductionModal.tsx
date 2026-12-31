"use client";

import { getProducibleUnits } from "@/data/units";
import { getUnitSpriteDataUrl } from "@/render/sprites";

export interface ProductionModalProps {
  facilityType: "factory" | "airport";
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

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="兵器生産">
      <div className="modal-box panel-box">
        <div className="modal-head">
          <h2>
            {facilityType === "airport" ? "空港 — 航空機生産" : "工場 — 陸軍兵器生産"}（資金: {funds}）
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
