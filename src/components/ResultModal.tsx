"use client";

import type { GameState } from "@/engine/types";

export interface ResultModalProps {
  state: GameState;
  onRestart: () => void;
  onSelectScenario: () => void;
}

const RATING_LABELS = {
  major_victory: "電撃大勝利！",
  victory: "作戦勝利",
  draw: "引き分け",
  defeat: "作戦敗北",
} as const;

export function ResultModal({ state, onRestart, onSelectScenario }: ResultModalProps) {
  if (state.result === "ongoing") return null;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="終戦報告">
      <div className="modal-box panel-box">
        <div className="modal-head">
          <h2>{state.scenarioName} — 終戦報告</h2>
        </div>
        <div className="result-rating">{RATING_LABELS[state.result]}</div>
        <div className="result-grid">
          <div className="result-stat">
            <div className="lbl">経過ターン</div>
            <div className="big">{state.turn}</div>
          </div>
          <div className="result-stat">
            <div className="lbl">撃破した敵</div>
            <div className="big">{state.stats.unitsDestroyed.germany}</div>
          </div>
          <div className="result-stat">
            <div className="lbl">喪失した味方</div>
            <div className="big">{state.stats.unitsLost.germany}</div>
          </div>
        </div>
        <div className="branch-box">
          {state.result === "major_victory" ? (
            <>
              次の作戦候補（電撃ルート）: <strong>オランダ・ベルギー電撃突破 (1940年5月)</strong> — 精鋭部隊を引き継いで進軍！
            </>
          ) : state.result === "victory" ? (
            <>
              次の作戦候補（通常ルート）: <strong>ダンケルク包囲戦 (1940年5月)</strong>
            </>
          ) : state.result === "draw" ? (
            <>
              次の作戦候補（消耗戦ルート）: <strong>国境防衛線・再編成</strong>
            </>
          ) : (
            <>作戦失敗：部隊編成を見直して再挑戦してください。</>
          )}
        </div>
        <div className="modal-actions">
          <button type="button" className="cmd-btn" onClick={onSelectScenario}>
            別の作戦を選ぶ
          </button>
          <button type="button" className="cmd-btn primary" onClick={onRestart}>
            もう一度プレイ
          </button>
        </div>
      </div>
    </div>
  );
}
