"use client";

import { getUnitSpec } from "@/data/units";
import type { CampaignBranchTarget, CoreUnitCarryover } from "@/engine/campaign";
import { getRankName } from "@/engine/combat";
import type { GameState } from "@/engine/types";
import { getUnitSpriteDataUrl } from "@/render/sprites";

export interface ResultModalProps {
  state: GameState;
  nextBranch?: CampaignBranchTarget | null;
  nextScenarioName?: string | null;
  survivingCore?: CoreUnitCarryover[];
  onAdvanceCampaign?: () => void;
  onOpenCampaignTree?: () => void;
  onRestart: () => void;
  onSelectScenario: () => void;
}

const RATING_LABELS = {
  major_victory: "電撃大勝利！",
  victory: "作戦勝利",
  draw: "引き分け",
  defeat: "作戦敗北",
} as const;

export function ResultModal({
  state,
  nextBranch,
  nextScenarioName,
  survivingCore,
  onAdvanceCampaign,
  onOpenCampaignTree,
  onRestart,
  onSelectScenario,
}: ResultModalProps) {
  if (state.result === "ongoing") return null;

  const canAdvance = Boolean(nextBranch?.nextScenarioId && onAdvanceCampaign);

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="終戦報告">
      <div className="modal-box panel-box result-modal-box">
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
          {nextBranch ? (
            <>
              <div>
                <strong>{nextBranch.routeLabel}</strong>
                {nextBranch.nextScenarioId && nextScenarioName ? (
                  <>
                    {" "}
                    → <strong>{nextScenarioName}</strong>
                    {nextBranch.bonusFunds > 0 ? `（軍資金 +${nextBranch.bonusFunds}）` : ""}
                  </>
                ) : null}
              </div>
              <div className="unit-sub">{nextBranch.summary}</div>
            </>
          ) : state.result === "major_victory" ? (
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

        {nextBranch?.nextScenarioId && survivingCore && survivingCore.length > 0 ? (
          <div className="carryover-box">
            <div className="card-title">
              <span>次作戦へ引き継ぐ生存コア部隊</span>
              <span>{survivingCore.length}部隊</span>
            </div>
            <div className="carryover-list">
              {survivingCore.map((core, idx) => {
                const spec = getUnitSpec(core.specId);
                const spriteUrl = getUnitSpriteDataUrl(spec.id, "germany");
                return (
                  <div key={`${core.specId}-${idx}`} className="carryover-chip">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {spriteUrl ? <img src={spriteUrl} alt={spec.shortName} /> : null}
                    <span>
                      {spec.shortName} <small>({getRankName(core.xp)} / XP:{core.xp})</small>
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        ) : null}

        <div className="modal-actions">
          {onOpenCampaignTree ? (
            <button type="button" className="cmd-btn" onClick={onOpenCampaignTree}>
              戦線ルート
            </button>
          ) : null}
          <button type="button" className="cmd-btn" onClick={onSelectScenario}>
            別の作戦を選ぶ
          </button>
          <button type="button" className="cmd-btn" onClick={onRestart}>
            もう一度プレイ
          </button>
          {canAdvance ? (
            <button type="button" className="cmd-btn primary" onClick={onAdvanceCampaign}>
              次作戦へ進軍（{nextScenarioName ?? nextBranch?.nextScenarioId}）
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
