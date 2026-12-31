# 電撃戦線 1939 (`blitzkrieg-pstack-slg`)

メガドライブ『**アドバンスド大戦略 ドイツ電撃作戦**』にインスパイアされた、WWII 欧州戦線モチーフの本格ヘックスウォーシミュレーションゲームです。
`bousai-pstack-bot` と同様の **GitHub + Vercel + pstack Software Factory** 構成で構築しています。

## 特長

- **純粋ゲームエンジン（DOM 非依存）**: odd-q フラットトップ六角座標、地形・天候・燃料制限、**ZOC（支配領域）**、間接砲兵（移動後射撃不可・反撃なし）、索敵（戦場の霧）、占領、補給、経験値ランクアップ、機種転換（進化）
- **16bit レトロ演出 & Web Audio SFX**: ドット絵スプライト、分割画面の戦闘カットイン（React JSX + Canvas）、Web Audio API 効果音（外部アセットゼロ）
- **Software Factory 品質ゲート**: Zod スキーマ＆マップ不変条件検証（`validate:data`）、静的セキュリティ監査（`security:check`）、strict TypeScript（`noUncheckedIndexedAccess`）、ESLint 9、Vitest 振る舞いテスト、実サーバー smoke テスト
- **GitHub Actions CI/CD & セキュリティ**: `.github/workflows/ci.yml`（全アクション 40桁コミット SHA 固定）、CodeQL SAST、Dependabot
- **Vercel 最適化**: Next.js 16 App Router、`vercel.json`（東京 `hnd1` リージョン）、5種の HTTP セキュリティヘッダー設定済み。環境変数（API キー）不要で即デプロイ可能

---

## 収録コンテンツ（Phase 1 MVP）

- **シナリオ**: 第1作戦「ポーランド国境突破」（1939年9月・16×12 ヘックス）
- **地形（10種）**: 平地・道路・橋梁・河川・森林・山岳・都市・工場・空港・首都/司令部
- **兵器ユニット（ドイツ軍9種・連合軍7種）**: 歩兵、II/III/IV号戦車（進化対応）、榴弾砲、8.8cm FlaK 36、Bf 109E、Ju 87B スツーカ、オペル補給車、R35、S35、75mm野砲、40mm対空砲、ハリケーン、ブレニム

---

## 2分で Vercel にデプロイする手順

1. Vercel にログインし、**Add New → Project** からこの GitHub リポジトリ（`yuta-nakagawa09/blitzkrieg-pstack-slg`）を Import
2. 環境変数の設定は不要（そのまま **Deploy** をクリック）
3. 以降、`main` へのマージで自動本番デプロイ、PR 作成で自動 Preview 環境が発行されます

---

## ローカル実行・ソフトウェアファクトリー検証

```bash
npm install

# 開発サーバー
npm run dev

# ファクトリー全チェック（データ検証・セキュリティ・型チェック・Lint・Vitest・ビルド）
npm run factory:check

# 本番サーバー smoke テスト
npm run smoke

# プロジェクト固有検証スキル（実サーバー起動・HTTP検証・自動停止・証跡保存）
.agents/skills/verify-blitzkrieg-slg/scripts/verify.sh
```

証跡ファイルは `.verify-evidence/latest.json` に保存されます。

---

## ロードマップ

- **Phase 2**: キャンペーン分岐（電撃・通常・消耗ルート）と精鋭部隊引き継ぎ、進化ツリー拡充
- **Phase 3**: 道路・橋梁の接続描画ポリッシュ、補給・偵察・天候効果の深化
- **Phase 4**: 海戦・輸送（艦船・港・沿岸砲・輸送部隊）
- **Phase 5**: `localStorage` 自動セーブ/ロード、独自マップエディタ

---

## ライセンス

- アプリケーション本体: MIT
- 同梱 `.agents/plugins/pstack/`: MIT（`backnotprop/pstack` / `cursor/plugins/pstack`, 詳細は `.agents/plugins/pstack/VENDOR_UPSTREAM.md`）
