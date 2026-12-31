# AGENTS.md — 電撃戦線 1939 (blitzkrieg-pstack-slg) Software Factory Rules

このリポジトリは **GitHub + Vercel + pstack** で運用する「ソフトウェアファクトリー」型 WWII ヘックスウォーシミュレーションゲームです。
人間・AIエージェントは変更を行う際、以下のループと構造的制約に従ってください。

## Software Factory Loop

```text
Issue (feature_factory / scenario_unit_update)
  -> Branch (feat/*, fix/*, scenario/*)
  -> Implement (pstack principles)
  -> Deterministic Gate: npm run factory:check
  -> Runtime Verification: .agents/skills/verify-blitzkrieg-slg/scripts/verify.sh
  -> PR (PULL_REQUEST_TEMPLATE checklist)
  -> GitHub Actions CI + Vercel Preview Deploy
  -> Merge -> Vercel Production Auto-Deploy
```

## Hard Structural Constraints (pstack Principles)

1. **`principle-type-system-discipline`**:
   - TypeScript `strict: true`, `noUncheckedIndexedAccess: true`, `noImplicitOverride: true` を維持する。
   - ユニット・地形・シナリオ仕様や API クエリは Zod スキーマ（`src/lib/game-schema.ts`）で表現し、不正状態を型・バリデーションで排除する。
2. **`principle-boundary-discipline`**:
   - HTTP クエリ (`GET /api/scenarios?id=...`) と静的マスタデータ（`src/data/*.ts`）は境界で Zod 検証する。
   - ゲームエンジン (`src/engine/*.ts`) と戦術 AI (`src/ai/tacticalAi.ts`) は DOM 非依存の純粋関数として保つ。
3. **`principle-encode-lessons-in-structure`**:
   - 「マップ寸法不一致」「ユニット重複」「進入不可地形への初期配置」「存在しない `evolveTo`」「`capturable: false` の生産地形」「危険シンク（`.innerHTML =` / `dangerouslySetInnerHTML`）」は文章ルールではなく `scripts/validate-game-data.ts` と `scripts/security-check.mjs` で強制する。
   - 生産拠点（`TerrainSpec.producesDomain !== null`: `factory` / `airport` / 将来の `port` 等）は必ず `isHomeProductionFacility` / `canProduceAtTile`（`tile.owner === faction && tile.initialOwner === faction`）を経由し、占領した中立・敵拠点でユニット生産が起きないようにする（補給・修理・収入のみ許可）。
4. **`principle-test-behavior-not-implementation`**:
   - 内部実装の詳細ではなく、ヘックス幾何、ZOC 制御、砲兵の反撃不可、占領勝利、機種転換、API ステータス（200/400/404）、AI ターン完遂などの振る舞いをテストする。
5. **`principle-prove-it-works`**:
   - 完了宣言前に `npm run factory:check` と `.agents/skills/verify-blitzkrieg-slg/scripts/verify.sh` を実行し、実成果物（`.verify-evidence/latest.json`）で動作を証明する。

## Using pstack Skills

- ベンダー済み pstack 本体: `.agents/plugins/pstack/`（MIT License, `VENDOR_UPSTREAM.md` 参照）
- Antigravity アダプター: `.agents/plugins/pstack/docs/harness/antigravity.md`
- Claude Code アダプター: `.agents/plugins/pstack/docs/harness/claude-code.md`
- プロジェクト固有検証スキル: `.agents/skills/verify-blitzkrieg-slg/SKILL.md`

よく使うスキル例:
- `/pstack:poteto-mode`
- `/verify-blitzkrieg-slg`（または `.agents/skills/verify-blitzkrieg-slg/scripts/verify.sh` を実行）
- `/pstack:interrogate` / `/pstack:tdd` / `/pstack:correct`

## Commands

| コマンド | 役割 |
| --- | --- |
| `npm run validate:data` | 地形・ユニット・シナリオの Zod スキーマ＆構造不変条件検証 |
| `npm run security:check` | 静的セキュリティ監査（危険シンク・秘密情報・必須ヘッダー・ワークフローSHA固定） |
| `npm run security:audit` | 依存パッケージ脆弱性チェック（`npm audit --audit-level=high`） |
| `npm run typecheck` | strict TypeScript 型チェック |
| `npm run lint` | ESLint チェック |
| `npm run test` | Vitest 振る舞いテスト |
| `npm run build` | Next.js 本番ビルド |
| `npm run smoke` | 本番サーバーを起動し実 HTTP 疎通・セキュリティヘッダー/境界を検証して自動停止 |
| `npm run factory:check` | 上記ゲート（validate:data / security:check / typecheck / lint / test / build）を一括実行 |
