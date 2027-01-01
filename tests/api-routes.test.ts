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
    expect(body.scenariosCount).toBe(5);
    expect(body.unitSpecsCount).toBe(35);
    expect(body.terrainsCount).toBe(14);
  });

  it('GET /api/scenarios lists all 5 scenarios and returns detail by valid id', async () => {
    const listRes = getScenarios(new Request('http://localhost/api/scenarios'));
    expect(listRes.status).toBe(200);
    const listBody = (await listRes.json()) as { count: number; scenarios: Array<{ id: string }> };
    expect(listBody.count).toBe(5);
    expect(listBody.scenarios.map((s) => s.id)).toEqual([
      'poland_1939',
      'low_countries_1940',
      'ardennes_1940',
      'dunkirk_1940',
      'norway_1940',
    ]);

    const detailRes = getScenarios(new Request('http://localhost/api/scenarios?id=low_countries_1940'));
    expect(detailRes.status).toBe(200);
    const detailBody = (await detailRes.json()) as { scenario: { id: string } };
    expect(detailBody.scenario.id).toBe('low_countries_1940');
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
