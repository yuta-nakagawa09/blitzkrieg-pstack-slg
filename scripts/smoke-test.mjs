import { spawn } from "node:child_process";

const port = Number(process.env.SMOKE_PORT ?? "3108");
const baseUrl = `http://127.0.0.1:${port}`;

async function waitForHealth(timeoutMs = 30000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${baseUrl}/api/health`);
      if (res.ok) return res;
    } catch {
      // Server still booting
    }
    await new Promise((resolve) => setTimeout(resolve, 400));
  }
  throw new Error(`Timed out waiting for ${baseUrl}/api/health`);
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(`Smoke assertion failed: ${message}`);
  }
}

function assertSecurityHeaders(res, routeLabel) {
  assert(
    res.headers.get("x-frame-options") === "DENY",
    `${routeLabel} missing X-Frame-Options: DENY`,
  );
  assert(
    res.headers.get("x-content-type-options") === "nosniff",
    `${routeLabel} missing X-Content-Type-Options: nosniff`,
  );
  assert(
    Boolean(res.headers.get("referrer-policy")),
    `${routeLabel} missing Referrer-Policy`,
  );
  assert(
    Boolean(res.headers.get("permissions-policy")),
    `${routeLabel} missing Permissions-Policy`,
  );
  assert(
    Boolean(res.headers.get("content-security-policy")),
    `${routeLabel} missing Content-Security-Policy`,
  );
}

async function main() {
  const child = spawn(
    process.execPath,
    ["./node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", String(port)],
    {
      stdio: ["ignore", "pipe", "pipe"],
      env: { ...process.env, NODE_ENV: "production" },
    },
  );

  let stderr = "";
  child.stderr.on("data", (chunk) => {
    stderr += chunk.toString();
  });

  try {
    const healthRes = await waitForHealth();
    assertSecurityHeaders(healthRes, "GET /api/health");
    const health = await healthRes.json();
    assert(health.status === "ok", "health.status should be ok");
    assert(health.scenariosCount >= 4, `expected scenariosCount >= 4, got ${health.scenariosCount}`);
    assert(health.unitSpecsCount >= 10, `expected unitSpecsCount >= 10, got ${health.unitSpecsCount}`);

    const homeRes = await fetch(`${baseUrl}/`);
    assert(homeRes.status === 200, `GET / returned ${homeRes.status}`);
    assertSecurityHeaders(homeRes, "GET /");
    const homeHtml = await homeRes.text();
    assert(homeHtml.includes("電撃戦線 1939"), "GET / missing game title");

    const listRes = await fetch(`${baseUrl}/api/scenarios`);
    assert(listRes.status === 200, `GET /api/scenarios returned ${listRes.status}`);
    const listBody = await listRes.json();
    assert(listBody.count >= 4, `GET /api/scenarios expected count >= 4, got ${listBody.count}`);

    const detailRes = await fetch(`${baseUrl}/api/scenarios?id=low_countries_1940`);
    assert(detailRes.status === 200, `GET /api/scenarios?id=low_countries_1940 returned ${detailRes.status}`);
    const detailBody = await detailRes.json();
    assert(detailBody.scenario?.id === "low_countries_1940", "scenario detail id mismatch");

    const invalidRes = await fetch(`${baseUrl}/api/scenarios?id=${encodeURIComponent("../evil!")}`);
    assert(invalidRes.status === 400, `invalid scenario id expected 400, got ${invalidRes.status}`);

    const missingRes = await fetch(`${baseUrl}/api/scenarios?id=unknown_map`);
    assert(missingRes.status === 404, `unknown scenario id expected 404, got ${missingRes.status}`);

    console.log(
      JSON.stringify(
        {
          status: "ok",
          port,
          health,
          scenariosCount: listBody.count,
          securityChecks: {
            headers: "ok",
            invalidId400: invalidRes.status,
            unknownId404: missingRes.status,
          },
        },
        null,
        2,
      ),
    );
  } finally {
    if (!child.killed && child.exitCode === null) {
      child.kill("SIGTERM");
      await new Promise((resolve) => {
        const timer = setTimeout(() => {
          if (child.exitCode === null) child.kill("SIGKILL");
          resolve();
        }, 3000);
        child.once("exit", () => {
          clearTimeout(timer);
          resolve();
        });
      });
    }
    if (stderr.trim().length > 0 && process.exitCode) {
      console.error(stderr);
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
