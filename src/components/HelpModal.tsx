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
            <h3>3. 生産・補給・機種転換（進化）</h3>
            <ul>
              <li>
                <strong>生産</strong>：自軍の空いている工場（陸軍）または空港（航空機）をクリックすると生産モーダルが開きます。
              </li>
              <li>
                <strong>補給・修理</strong>：自軍拠点の上に止まるか、隣接する <strong>オペル補給車</strong> の「補給」コマンドで燃料・弾薬を全回復します。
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
