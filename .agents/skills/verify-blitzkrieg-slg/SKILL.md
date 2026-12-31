---
name: verify-blitzkrieg-slg
description: End-to-end runtime verification skill for 電撃戦線 1939 (blitzkrieg-pstack-slg). Starts the production Next.js server, verifies HTTP security headers, health/scenario API boundaries, and records evidence in .verify-evidence/latest.json.
---
# verify-blitzkrieg-slg

Run this verification skill before declaring any change done (`principle-prove-it-works`).

## Steps

1. Run the deterministic factory gate:
   ```bash
   npm run factory:check
   ```
2. Run the live server verification script:
   ```bash
   .agents/skills/verify-blitzkrieg-slg/scripts/verify.sh
   ```
3. Confirm `.verify-evidence/latest.json` reports `"status": "ok"`.

## Feature Verification Docs

- [README](./features/README.md)
- [Gameplay and Rules](./features/gameplay-and-rules.md)
- [Health and Data API](./features/health-and-data.md)
