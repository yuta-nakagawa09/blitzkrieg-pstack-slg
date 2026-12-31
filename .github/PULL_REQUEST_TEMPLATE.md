## Summary

- 変更の目的とユーザーに見える変化を簡潔に記載してください。

## Verification Evidence (`principle-prove-it-works`)

- [ ] `npm run factory:check` (`validate:data` / `security:check` / `typecheck` / `lint` / `test` / `build`) passed
- [ ] `.agents/skills/verify-blitzkrieg-slg/scripts/verify.sh` passed (`.verify-evidence/latest.json`)
- [ ] Vercel Preview Deployment で主要導線を確認

## pstack Structural Checklist

- [ ] **Boundary discipline**: 外部入力・マスタデータ変更は Zod スキーマ（`src/lib/game-schema.ts`）で検証されている
- [ ] **Type discipline**: 不要な `any` や不安全なインデックスアクセスを追加していない
- [ ] **Behavior tests**: 内部実装ではなく入出力・ルール上の振る舞いをテストした
- [ ] **No dangerous sinks**: `.innerHTML =` / `dangerouslySetInnerHTML` / `eval` を使っていない
- [ ] **Pure engine**: `src/engine/*` と `src/ai/*` は DOM 非依存を維持している
