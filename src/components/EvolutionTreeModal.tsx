"use client";

import { useMemo, useState } from "react";
import { UNITS } from "@/data/units";
import type { Faction, UnitSpec } from "@/engine/types";
import { getUnitSpriteDataUrl } from "@/render/sprites";

export interface EvolutionTreeModalProps {
  onClose: () => void;
  initialFaction?: Faction | "all";
}

interface EvolutionChain {
  id: string;
  faction: Faction;
  domain: UnitSpec["domain"];
  label: string;
  stages: UnitSpec[];
}

const FACTION_LABELS: Record<Faction, string> = {
  germany: "ドイツ軍",
  allies: "連合軍",
};

const CATEGORY_LABELS: Record<UnitSpec["category"], string> = {
  infantry: "歩兵",
  armor: "戦車",
  artillery: "砲兵",
  aa: "対空",
  fighter: "戦闘機",
  bomber: "爆撃機",
  recon: "偵察",
  supply: "補給",
  naval: "海軍",
  transport: "輸送",
};

export function buildEvolutionChains(
  units: Record<string, UnitSpec>,
  faction: Faction
): { chains: EvolutionChain[]; standalones: UnitSpec[] } {
  const factionUnits = Object.values(units).filter((u) => u.faction === faction);
  const incoming = new Set<string>();
  for (const u of factionUnits) {
    if (u.evolveTo && units[u.evolveTo]?.faction === faction) {
      incoming.add(u.evolveTo);
    }
  }

  const roots = factionUnits.filter((u) => u.evolveTo && !incoming.has(u.id));
  const inChain = new Set<string>();
  const chains: EvolutionChain[] = [];

  for (const root of roots) {
    const stages: UnitSpec[] = [];
    const seen = new Set<string>();
    let cursor: UnitSpec | undefined = root;
    while (cursor && !seen.has(cursor.id) && cursor.faction === faction) {
      seen.add(cursor.id);
      inChain.add(cursor.id);
      stages.push(cursor);
      cursor = cursor.evolveTo ? units[cursor.evolveTo] : undefined;
    }
    if (stages.length > 1) {
      chains.push({
        id: `${faction}-${root.id}`,
        faction,
        domain: root.domain,
        label: `${CATEGORY_LABELS[root.category]}進化ルート`,
        stages,
      });
    }
  }

  const standalones = factionUnits.filter((u) => !inChain.has(u.id));
  return { chains, standalones };
}

function UnitEvoCard({ spec }: { spec: UnitSpec }) {
  const spriteUrl = getUnitSpriteDataUrl(spec.id, spec.faction);
  const facilityLabel = spec.domain === "air" ? "空港" : spec.domain === "sea" ? "港湾" : "工場";

  return (
    <div className={`evo-unit-card ${spec.faction}`}>
      <div className="evo-unit-head">
        <div className="unit-thumb">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {spriteUrl ? <img src={spriteUrl} alt={spec.shortName} /> : null}
        </div>
        <div className="evo-unit-title-wrap">
          <div className="evo-unit-name">{spec.name}</div>
          <div className="evo-unit-badges">
            <span className="evo-pill">{CATEGORY_LABELS[spec.category]}</span>
            <span className="evo-pill">{facilityLabel}</span>
            {!spec.canMoveAndFire && spec.weapons.some((w) => w.maxRange > 1) ? (
              <span className="evo-pill warn">移動後攻撃不可</span>
            ) : null}
          </div>
        </div>
      </div>

      <div className="evo-unit-stats">
        <span>費用 {spec.cost}</span>
        <span>移動 {spec.movePoints}</span>
        <span>燃料 {spec.maxFuel}</span>
        <span>索敵 {spec.vision}</span>
      </div>

      <div className="evo-weapons">
        {spec.weapons.length > 0 ? (
          spec.weapons.map((w) => (
            <div key={w.id} className="evo-weapon-row">
              <div className="evo-weapon-top">
                <strong>{w.name}</strong>
                <span>
                  射程{w.minRange}-{w.maxRange} / 弾{w.maxAmmo}
                </span>
              </div>
              <div className="evo-weapon-pow">
                歩:{w.power.soft} 戦:{w.power.armor} 空:{w.power.air}
                {w.power.ship > 0 ? ` 艦:${w.power.ship}` : ""}
              </div>
            </div>
          ))
        ) : (
          <div className="unit-sub">
            {spec.canResupply ? "非武装（隣接陸軍に補給可能）" : "非武装"}
          </div>
        )}
      </div>
    </div>
  );
}

export function EvolutionTreeModal({
  onClose,
  initialFaction = "all",
}: EvolutionTreeModalProps) {
  const [filter, setFilter] = useState<Faction | "all">(initialFaction);
  const allUnits = useMemo(() => Object.values(UNITS), []);
  const germanyData = useMemo(() => buildEvolutionChains(UNITS, "germany"), []);
  const alliesData = useMemo(() => buildEvolutionChains(UNITS, "allies"), []);

  const sections = (["germany", "allies"] as const).filter(
    (f) => filter === "all" || filter === f
  );

  return (
    <div
      className="modal-backdrop modal-top"
      role="dialog"
      aria-modal="true"
      aria-label="兵器進化図鑑"
    >
      <div className="modal-box panel-box evolution-modal-box">
        <div className="modal-head">
          <h2>兵器進化図鑑（全{allUnits.length}種）</h2>
          <button type="button" className="cmd-btn" onClick={onClose}>
            閉じる
          </button>
        </div>

        <p className="scenario-card-desc">
          歴戦ユニット（XP条件達成）を自軍の工場・空港に配置すると、資金を消費して上位兵器へ機種転換（進化）できます。
        </p>

        <div className="evo-filter-bar" role="tablist" aria-label="陣営フィルター">
          {(
            [
              ["all", `全陣営 (${allUnits.length})`],
              ["germany", `ドイツ軍 (${allUnits.filter((u) => u.faction === "germany").length})`],
              ["allies", `連合軍 (${allUnits.filter((u) => u.faction === "allies").length})`],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={filter === key}
              className={`cmd-btn ${filter === key ? "active" : ""}`}
              onClick={() => setFilter(key)}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="evo-sections">
          {sections.map((faction) => {
            const data = faction === "germany" ? germanyData : alliesData;
            return (
              <section key={faction} className="evo-faction-section">
                <h3 className={`evo-faction-heading ${faction}`}>
                  {FACTION_LABELS[faction]}
                </h3>

                {data.chains.map((chain) => (
                  <div key={chain.id} className="evo-chain-block">
                    <div className="evo-chain-label">
                      {chain.label}（{chain.domain === "air" ? "空港で進化" : "工場で進化"}）
                    </div>
                    <div className="evo-chain-row">
                      {chain.stages.map((spec, idx) => (
                        <div key={spec.id} className="evo-stage-slot">
                          <UnitEvoCard spec={spec} />
                          {idx < chain.stages.length - 1 &&
                          spec.evolveXp !== undefined &&
                          spec.evolveCost !== undefined ? (
                            <div className="evo-arrow" aria-label="進化条件">
                              <span className="evo-arrow-icon">→</span>
                              <span className="evo-arrow-req">
                                XP {spec.evolveXp}
                                <br />
                                資金 {spec.evolveCost}
                              </span>
                            </div>
                          ) : null}
                        </div>
                      ))}
                    </div>
                  </div>
                ))}

                <div className="evo-chain-block">
                  <div className="evo-chain-label">その他兵科</div>
                  <div className="evo-standalone-grid">
                    {data.standalones.map((spec) => (
                      <UnitEvoCard key={spec.id} spec={spec} />
                    ))}
                  </div>
                </div>
              </section>
            );
          })}
        </div>

        <div className="modal-actions">
          <button type="button" className="cmd-btn primary" onClick={onClose}>
            閉じる
          </button>
        </div>
      </div>
    </div>
  );
}
