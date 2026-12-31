#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../../.." && pwd)"
PORT="${VERIFY_PORT:-3112}"
BASE_URL="http://127.0.0.1:${PORT}"
EVIDENCE_DIR="${ROOT_DIR}/.verify-evidence"
EVIDENCE_FILE="${EVIDENCE_DIR}/latest.json"
SERVER_LOG="${EVIDENCE_DIR}/server.log"

mkdir -p "${EVIDENCE_DIR}"
cd "${ROOT_DIR}"

if [[ ! -f ".next/BUILD_ID" ]]; then
  echo "[verify] .next/BUILD_ID missing; running npm run build..."
  npm run build
fi

node "./node_modules/next/dist/bin/next" start -H 127.0.0.1 -p "${PORT}" >"${SERVER_LOG}" 2>&1 &
SERVER_PID=$!

cleanup() {
  if kill -0 "${SERVER_PID}" 2>/dev/null; then
    kill "${SERVER_PID}" 2>/dev/null || true
    for _ in $(seq 1 15); do
      if ! kill -0 "${SERVER_PID}" 2>/dev/null; then
        break
      fi
      sleep 0.2
    done
    if kill -0 "${SERVER_PID}" 2>/dev/null; then
      kill -9 "${SERVER_PID}" 2>/dev/null || true
    fi
  fi
}
trap cleanup EXIT

READY=0
for _ in $(seq 1 60); do
  if curl -sf "${BASE_URL}/api/health" >/dev/null 2>&1; then
    READY=1
    break
  fi
  sleep 0.5
done

if [[ "${READY}" -ne 1 ]]; then
  echo "[verify] ERROR: server did not become ready at ${BASE_URL}/api/health" >&2
  cat "${SERVER_LOG}" >&2 || true
  exit 1
fi

export BASE_URL EVIDENCE_FILE PORT
node - <<'NODE'
const fs = require("node:fs");

const baseUrl = process.env.BASE_URL;
const evidenceFile = process.env.EVIDENCE_FILE;
const port = Number(process.env.PORT);

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

function assertHeaders(res, label) {
  assert(res.headers.get("x-frame-options") === "DENY", `${label} missing X-Frame-Options: DENY`);
  assert(res.headers.get("x-content-type-options") === "nosniff", `${label} missing nosniff`);
  assert(Boolean(res.headers.get("referrer-policy")), `${label} missing Referrer-Policy`);
  assert(Boolean(res.headers.get("permissions-policy")), `${label} missing Permissions-Policy`);
  assert(Boolean(res.headers.get("content-security-policy")), `${label} missing Content-Security-Policy`);
}

(async () => {
  const healthRes = await fetch(`${baseUrl}/api/health`);
  assert(healthRes.status === 200, "GET /api/health failed");
  assertHeaders(healthRes, "GET /api/health");
  const health = await healthRes.json();
  assert(health.status === "ok", "health.status !== ok");
  assert(health.scenariosCount >= 4, `scenariosCount < 4 (${health.scenariosCount})`);
  assert(health.unitSpecsCount >= 10, "unitSpecsCount < 10");

  const homeRes = await fetch(`${baseUrl}/`);
  assert(homeRes.status === 200, "GET / failed");
  assertHeaders(homeRes, "GET /");
  const html = await homeRes.text();
  assert(html.includes("電撃戦線 1939"), "GET / missing game title");

  const listRes = await fetch(`${baseUrl}/api/scenarios`);
  assert(listRes.status === 200, "GET /api/scenarios failed");
  const list = await listRes.json();
  assert(list.count >= 4, `scenarios list < 4 (${list.count})`);

  const detailRes = await fetch(`${baseUrl}/api/scenarios?id=low_countries_1940`);
  assert(detailRes.status === 200, "GET /api/scenarios?id=low_countries_1940 failed");
  const detail = await detailRes.json();
  assert(detail.scenario?.id === "low_countries_1940", "scenario id mismatch");

  const badRes = await fetch(`${baseUrl}/api/scenarios?id=${encodeURIComponent("../evil!")}`);
  assert(badRes.status === 400, `expected 400, got ${badRes.status}`);

  const notFoundRes = await fetch(`${baseUrl}/api/scenarios?id=nonexistent_map`);
  assert(notFoundRes.status === 404, `expected 404, got ${notFoundRes.status}`);

  const evidence = {
    status: "ok",
    verifiedAt: new Date().toISOString(),
    port,
    health,
    checks: {
      home200AndHeaders: true,
      scenariosListCount: list.count,
      scenarioDetailId: detail.scenario.id,
      invalidIdStatus: badRes.status,
      unknownIdStatus: notFoundRes.status,
    },
  };

  fs.writeFileSync(evidenceFile, JSON.stringify(evidence, null, 2) + "\n", "utf8");
  console.log(JSON.stringify(evidence, null, 2));
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
NODE
