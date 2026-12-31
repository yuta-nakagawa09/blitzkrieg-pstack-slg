# Health and Data API

- `GET /api/health` returns HTTP 200 with `{ status: "ok", app: "blitzkrieg-pstack-slg", scenariosCount, unitSpecsCount, terrainsCount }`.
- `GET /api/scenarios` returns HTTP 200 with scenario metadata list.
- `GET /api/scenarios?id=poland_1939` returns HTTP 200 with full scenario definition.
- Invalid `id` format returns HTTP 400; unknown valid `id` returns HTTP 404.
- All responses include `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, and `Content-Security-Policy`.
