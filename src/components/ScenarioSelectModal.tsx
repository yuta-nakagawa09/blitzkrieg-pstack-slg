"use client";

import type { ScenarioDef } from "@/engine/types";

export interface ScenarioSelectModalProps {
  scenarios: ScenarioDef[];
  currentScenarioId: string;
  onSelect: (scenario: ScenarioDef) => void;
  onClose: () => void;
}

function weatherBadge(w: ScenarioDef["initialWeather"]): string {
  if (w === "clear") return "晴天";
  if (w === "cloudy") return "曇天";
  return "雨天";
}

export function ScenarioSelectModal({
  scenarios,
  currentScenarioId,
  onSelect,
  onClose,
}: ScenarioSelectModalProps) {
  return (
    <div className="modal-backdrop modal-top" role="dialog" aria-modal="true" aria-label="作戦シナリオ選択">
      <div className="modal-box panel-box scenario-modal-box">
        <div className="modal-head">
          <h2>作戦シナリオ選択（1939–1940）</h2>
          <button type="button" className="cmd-btn" onClick={onClose}>
            閉じる
          </button>
        </div>
        <div className="scenario-list">
          {scenarios.map((sc) => {
            const isCurrent = sc.id === currentScenarioId;
            return (
              <div
                key={sc.id}
                className={`scenario-card ${isCurrent ? "current" : ""}`}
              >
                <div className="scenario-card-head">
                  <div>
                    <div className="scenario-card-title">{sc.name}</div>
                    <div className="scenario-card-sub">{sc.subtitle}</div>
                  </div>
                  {isCurrent ? <span className="scenario-current-badge">作戦中</span> : null}
                </div>
                <p className="scenario-card-desc">{sc.description}</p>
                <div className="scenario-card-meta">
                  <span className="stat-chip">
                    <span className="lbl">規模</span>
                    <strong>
                      {sc.width}×{sc.height}
                    </strong>
                  </span>
                  <span className="stat-chip">
                    <span className="lbl">制限</span>
                    <strong>{sc.maxTurns}T</strong>
                    <span className="lbl">(大勝≤{sc.majorVictoryTurn}T)</span>
                  </span>
                  <span className="stat-chip">{weatherBadge(sc.initialWeather)}</span>
                  <span className="stat-chip">
                    <span className="lbl">資金</span>
                    <strong>{sc.initialFunds.germany}</strong>
                  </span>
                  <span className="stat-chip">
                    <span className="lbl">初期戦力</span>
                    <strong>{sc.units.length}部隊</strong>
                  </span>
                </div>
                <div className="scenario-card-actions">
                  <button
                    type="button"
                    className={`cmd-btn ${isCurrent ? "" : "primary"}`}
                    onClick={() => onSelect(sc)}
                  >
                    {isCurrent ? "最初からやり直す" : "この作戦を開始"}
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
