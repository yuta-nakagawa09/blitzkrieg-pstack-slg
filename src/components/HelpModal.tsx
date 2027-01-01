"use client";

export interface HelpModalProps {
  onClose: () => void;
}

export function HelpModal({ onClose }: HelpModalProps) {
  return (
    <div className="modal-backdrop modal-top" role="dialog" aria-modal="true" aria-label="操作ガイド">
      <div className="modal-box panel-box help-modal-box">
        <div className="modal-head">
          <h2>作戦マニュアル — 操作ガイド</h2>
          <button type="button" className="cmd-btn" onClick={onClose}>
            閉じる
          </button>
        </div>

        <div className="help-grid">
          <section className="help-section">
            <h3>1. 都市・拠点の占領方法</h3>
            <ul>
              <li>
                占領できるのは <strong>歩兵のみ</strong>（部隊情報に <span className="capture-capable-tag">拠点占領可</span> 表示）。戦車や砲兵は占領できません。
              </li>
              <li>
                歩兵を選択すると、移動範囲内にある中立・敵の都市／工場／空港／司令部が <strong>黄色の「占領可」</strong> で光ります。
              </li>
              <li>
                そのマスへ移動したら、画面下またはマップ上に表示される <strong>「この拠点を占領する」／「占領」</strong> ボタンを押します。
              </li>
              <li>
                占領度 <code>20</code> を歩兵の現在戦力（HP）ぶん削り、<code>0</code> になると制圧完了！敵司令部を制圧すれば即時勝利です。
              </li>
            </ul>
          </section>

          <section className="help-section">
            <h3>2. 行動終了（Eマーク）とターン進行</h3>
            <ul>
              <li>
                攻撃・占領・補給・進化・待機を行ったユニット、または<strong>移動後に実行可能な行動がないユニット</strong>は少し暗くなり、<strong>左下に黄色の「E」マーク</strong> が付きます。
              </li>
              <li>
                移動直後であれば「E」が付いた状態でも <strong>右クリック / <code>Esc</code> キー</strong> で移動前のマスへ戻せます（別部隊の選択・待機などで確定）。
              </li>
              <li>
                上部バーの <strong>「未行動 X/Y」</strong> で、まだ動かせる自軍部隊の残数を確認できます。すべて動かし終えたら右上の <strong>「ターン終了」</strong> を押してください。
              </li>
            </ul>
          </section>

          <section className="help-section">
            <h3>3. 生産・合流・補給・空港</h3>
            <ul>
              <li>
                <strong>生産</strong>：<strong>初期から所有している生産拠点</strong>（金枠の旗・<span className="facility-tag home">生産可（初期拠点）</span>）の空きマスをクリックすると生産モーダルが開きます。占領した中立・敵の工場／空港／港湾は <strong>補給・修理・収入専用</strong> となり生産はできません。
              </li>
              <li>
                <strong>部隊合流</strong>：同一種別の味方で戦力が <code>10</code> 未満の部隊（緑枠 <strong>「合流」</strong>）をクリック、または隣接時の「合流」ボタンで戦力を加算できます。合計が <code>10</code> を超える場合は合流先が <code>10</code> になり、<strong>合流前の部隊は余剰戦力のまま残ります</strong>（行動済 <code>E</code>）。
              </li>
              <li>
                <strong>補給・航空燃料</strong>：自軍拠点または隣接の <strong>オペル補給車</strong> で陸軍の燃料・弾薬を回復します。航空機は各マップの <strong>味方空港（中立の前線空港も歩兵で占領可能）</strong> 上、または <strong>味方空母の隣接マス</strong> で全回復します。空中での毎ターン消費は <code>1</code>、残量 30% 以下で <span className="fuel-warn-tag">燃料警戒</span> が表示されます。
              </li>
              <li>
                <strong>海軍作戦</strong>：<strong>戦艦</strong>は射程 <code>2〜4</code> の艦砲射撃が可能（移動後攻撃不可）。<strong>潜水艦</strong>は隠密潜航で通常索敵からは隣接時のみ発見され、<strong>駆逐艦</strong>は距離 <code>2</code> まで対潜探知できます。
              </li>
              <li>
                <strong>輸送・揚陸・空挺降下</strong>：歩兵や砲兵を <strong>Sd.Kfz.251</strong>・<strong>輸送船</strong>（沿岸/港湾）・<strong>Ju 52輸送機</strong>（自軍空港）へ <strong>「搭載」</strong> して高速移動し、隣接マスへ <strong>「降車／揚陸／空挺降下」</strong> できます。輸送機が撃破・燃料切れ墜落すると搭載部隊も喪失します。
              </li>
              <li>
                <strong>進化</strong>：規定 XP を貯めた II号/III号戦車を自軍工場で待機させると「機種転換（進化）」で上位戦車へ昇格できます。
              </li>
            </ul>
          </section>

          <section className="help-section">
            <h3>4. 戦闘・ZOC・長射程ユニット</h3>
            <ul>
              <li>
                <strong>ZOC（支配領域）</strong>：敵の隣接マスに入ると移動力が即座に消費され、そのターンはそれ以上奥へ進めません（航空機は地上ZOCを無視）。
              </li>
              <li>
                <strong>長射程ユニット（射程 <code>2〜3</code>：榴弾砲・野砲など）</strong>：<strong>移動後の攻撃は不可</strong>です（部隊情報に <span className="no-move-fire-tag">移動後攻撃不可</span> 表示）。移動前に砲撃すれば反撃を受けず、移動のみ行うと行動終了（<code>E</code>）になります。
              </li>
              <li>
                <strong>移動取消・選択解除</strong>：<strong>右クリック</strong>（または <code>Esc</code> キー／上部「移動取消」）で移動前の位置へ戻せます。未移動時の右クリックは選択解除になります。
              </li>
            </ul>
          </section>
        </div>

        <div className="modal-actions">
          <button type="button" className="cmd-btn primary" onClick={onClose}>
            作戦に戻る
          </button>
        </div>
      </div>
    </div>
  );
}
