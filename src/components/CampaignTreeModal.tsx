"use client";

import { getUnitSpec } from "@/data/units";
import type { CampaignDef, CampaignState, TerminalGameResult } from "@/engine/campaign";
import { getRankName } from "@/engine/combat";
import { getUnitSpriteDataUrl } from "@/render/sprites";

export interface CampaignTreeModalProps {
  campaign: CampaignDef;
  campaignState: CampaignState;
  onClose: () => void;
  onRestartCampaign: () => void;
}

const RESULT_LABELS: Record<TerminalGameResult, string> = {
  major_victory: "大勝利",
  victory: "勝利",
  draw: "引分",
  defeat: "敗北",
};

export function CampaignTreeModal({
  campaign,
  campaignState,
  onClose,
  onRestartCampaign,
}: CampaignTreeModalProps) {
  const clearedIds = new Set(
    campaignState.history.filter((h) => h.result !== "defeat").map((h) => h.scenarioId)
  );
  const titleById = new Map(campaign.nodes.map((n) => [n.scenarioId, n.title]));
  const stages = Array.from(new Set(campaign.nodes.map((n) => n.stage))).sort((a, b) => a - b);

  return (
    <div
      className="modal-backdrop modal-top"
      role="dialog"
      aria-modal="true"
      aria-label="戦線ルート（キャンペーン）"
    >
      <div className="modal-box panel-box campaign-modal-box">
        <div className="modal-head">
          <h2>{campaign.name}</h2>
          <button type="button" className="cmd-btn" onClick={onClose}>
            閉じる
          </button>
        </div>

        <p className="scenario-card-desc">{campaign.description}</p>
        <div className="scenario-card-meta">
          <span className="scenario-current-badge">
            {campaignState.completed
              ? "キャンペーン制覇"
              : `進行中: ${titleById.get(campaignState.currentScenarioId) ?? campaignState.currentScenarioId}`}
          </span>
          <span className="stat-chip">
            <span className="lbl">完了作戦</span>
            <strong>{campaignState.history.length}</strong>
          </span>
          <span className="stat-chip">
            <span className="lbl">引継コア</span>
            <strong>{campaignState.coreUnits.length}部隊</strong>
          </span>
        </div>

        <div className="campaign-tree-list">
          {stages.map((stage) => {
            const stageNodes = campaign.nodes.filter((n) => n.stage === stage);
            return (
              <div key={stage} className="campaign-stage-group">
                <div className="campaign-stage-label">第{stage}段階</div>
                <div className="campaign-stage-grid">
                  {stageNodes.map((node) => {
                    const isCurrent =
                      !campaignState.completed && campaignState.currentScenarioId === node.scenarioId;
                    const isCleared = clearedIds.has(node.scenarioId);
                    const statusClass = isCurrent ? "current" : isCleared ? "cleared" : "";
                    const statusText = isCurrent ? "現在地" : isCleared ? "制圧済" : "未到達";

                    return (
                      <div key={node.scenarioId} className={`campaign-node ${statusClass}`}>
                        <div className="scenario-card-head">
                          <div>
                            <div className="scenario-card-title">{node.title}</div>
                            <div className="scenario-card-sub">{node.subtitle}</div>
                          </div>
                          <span className={`campaign-status-pill ${statusClass || "pending"}`}>
                            {statusText}
                          </span>
                        </div>
                        <ul className="campaign-branches">
                          {(["major_victory", "victory", "draw"] as const).map((resKey) => {
                            const br = node.branches[resKey];
                            const targetLabel = br.nextScenarioId
                              ? `${titleById.get(br.nextScenarioId) ?? br.nextScenarioId}${
                                  br.bonusFunds > 0 ? ` (+資金${br.bonusFunds})` : ""
                                }`
                              : br.routeLabel;
                            return (
                              <li key={resKey}>
                                <strong>{RESULT_LABELS[resKey]}</strong>
                                <span> → {targetLabel}</span>
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        <div className="carryover-box">
          <div className="card-title">
            <span>引継コア精鋭部隊</span>
            <span>{campaignState.coreUnits.length}部隊</span>
          </div>
          {campaignState.coreUnits.length > 0 ? (
            <div className="carryover-list">
              {campaignState.coreUnits.map((core, idx) => {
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
          ) : (
            <div className="unit-sub">作戦クリア後に生存精鋭部隊が引き継がれます。</div>
          )}
        </div>

        {campaignState.history.length > 0 ? (
          <div className="carryover-box">
            <div className="card-title">
              <span>作戦履歴</span>
            </div>
            <div className="campaign-history-list">
              {campaignState.history.map((h, idx) => (
                <div key={`${h.scenarioId}-${idx}`} className="campaign-history-row">
                  <span>
                    {idx + 1}. {h.scenarioName}
                  </span>
                  <span>
                    {RESULT_LABELS[h.result]}（{h.turns}T / 撃破{h.unitsDestroyed}・喪失{h.unitsLost}）
                  </span>
                </div>
              ))}
            </div>
          </div>
        ) : null}

        <div className="modal-actions">
          <button type="button" className="cmd-btn" onClick={onRestartCampaign}>
            第1作戦からやり直す
          </button>
          <button type="button" className="cmd-btn primary" onClick={onClose}>
            閉じる
          </button>
        </div>
      </div>
    </div>
  );
}
