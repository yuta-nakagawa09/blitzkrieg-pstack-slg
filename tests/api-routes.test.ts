import { describe, expect, it } from 'vitest';
import { GET as getHealth } from '@/app/api/health/route';
import { GET as getScenarios } from '@/app/api/scenarios/route';

describe('API route handlers', () => {
  it('GET /api/health returns ok summary', async () => {
    const res = getHealth();
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      status: string;
      app: string;
      scenariosCount: number;
      unitSpecsCount: number;
      terrainsCount: number;
    };
    expect(body.status).toBe('ok');
    expect(body.app).toBe('blitzkrieg-pstack-slg');
    expect(body.scenariosCount).toBe(1);
    expect(body.unitSpecsCount).toBe(16);
    expect(body.terrainsCount).toBe(10);
  });

  it('GET /api/scenarios lists scenarios and returns detail by valid id', async () => {
    const listRes = getScenarios(new Request('http://localhost/api/scenarios'));
    expect(listRes.status).toBe(200);
    const listBody = (await listRes.json()) as { count: number; scenarios: Array<{ id: string }> };
    expect(listBody.count).toBe(1);
    expect(listBody.scenarios[0]?.id).toBe('poland_1939');

    const detailRes = getScenarios(new Request('http://localhost/api/scenarios?id=poland_1939'));
    expect(detailRes.status).toBe(200);
    const detailBody = (await detailRes.json()) as { scenario: { id: string } };
    expect(detailBody.scenario.id).toBe('poland_1939');
  });

  it('GET /api/scenarios returns 400 on invalid id and 404 on unknown id', async () => {
    const badRes = getScenarios(
      new Request(`http://localhost/api/scenarios?id=${encodeURIComponent('../evil!')}`)
    );
    expect(badRes.status).toBe(400);

    const missRes = getScenarios(new Request('http://localhost/api/scenarios?id=missing_map'));
    expect(missRes.status).toBe(404);
  });
});
