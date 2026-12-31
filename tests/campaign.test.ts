import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CampaignTreeModal } from '@/components/CampaignTreeModal';
import { ResultModal } from '@/components/ResultModal';
import { BLITZKRIEG_CAMPAIGN } from '@/data/campaign';
import { getScenarioById, SCENARIO_1, SCENARIOS } from '@/data/scenarios';
import { TERRAINS } from '@/data/terrains';
import { UNITS } from '@/data/units';
import {
  advanceCampaign,
  createCampaignState,
  extractSurvivingCoreUnits,
  resolveCampaignBranch,
  type CampaignDef,
} from '@/engine/campaign';
import { createScenarioState } from '@/engine/gameState';
import { validateCampaignGraph, validateGameData } from '@/lib/game-schema';

describe('campaign engine, branching graph, and core unit carryover', () => {
  it('passes validateGameData and validateCampaignGraph for the real campaign graph', () => {
    const summary = validateGameData();
    expect(summary.status).toBe('ok');
    expect(summary.campaignNodesCount).toBe(4);

    const scenarioIds = new Set(SCENARIOS.map((s) => s.id));
    expect(validateCampaignGraph(BLITZKRIEG_CAMPAIGN, scenarioIds)).toEqual([]);
  });

  it('rejects unknown scenario references, invalid startNodeId, and cyclic graphs', () => {
    const scenarioIds = new Set(SCENARIOS.map((s) => s.id));

    const badStart: CampaignDef = {
      ...BLITZKRIEG_CAMPAIGN,
      startNodeId: 'non_existent',
    };
    expect(validateCampaignGraph(badStart, scenarioIds).some((e) => e.includes('startNodeId'))).toBe(true);

    const badTarget: CampaignDef = {
      ...BLITZKRIEG_CAMPAIGN,
      nodes: BLITZKRIEG_CAMPAIGN.nodes.map((n) =>
        n.scenarioId === 'poland_1939'
          ? {
              ...n,
              branches: {
                ...n.branches,
                major_victory: {
                  ...n.branches.major_victory,
                  nextScenarioId: 'missing_scenario',
                },
              },
            }
          : n
      ),
    };
    expect(
      validateCampaignGraph(badTarget, scenarioIds).some((e) => e.includes('missing_scenario'))
    ).toBe(true);

    const cyclic: CampaignDef = {
      ...BLITZKRIEG_CAMPAIGN,
      nodes: BLITZKRIEG_CAMPAIGN.nodes.map((n) =>
        n.scenarioId === 'low_countries_1940'
          ? {
              ...n,
              branches: {
                ...n.branches,
                victory: {
                  ...n.branches.victory,
                  nextScenarioId: 'poland_1939',
                },
              },
            }
          : n
      ),
    };
    expect(validateCampaignGraph(cyclic, scenarioIds).some((e) => e.includes('cycle'))).toBe(true);
  });

  it('resolves distinct next scenarios and bonus funds for poland_1939 outcomes', () => {
    expect(resolveCampaignBranch(BLITZKRIEG_CAMPAIGN, 'poland_1939', 'major_victory')).toMatchObject({
      nextScenarioId: 'low_countries_1940',
      routeLabel: '電撃ルート',
      bonusFunds: 300,
    });
    expect(resolveCampaignBranch(BLITZKRIEG_CAMPAIGN, 'poland_1939', 'victory')).toMatchObject({
      nextScenarioId: 'ardennes_1940',
      routeLabel: '通常ルート',
      bonusFunds: 150,
    });
    expect(resolveCampaignBranch(BLITZKRIEG_CAMPAIGN, 'poland_1939', 'draw')).toMatchObject({
      nextScenarioId: 'dunkirk_1940',
      routeLabel: '消耗戦ルート',
      bonusFunds: 0,
    });
    expect(resolveCampaignBranch(BLITZKRIEG_CAMPAIGN, 'poland_1939', 'defeat')).toMatchObject({
      nextScenarioId: null,
      routeLabel: '敗北',
      bonusFunds: 0,
    });
  });

  it('carries over surviving evolved units, XP, and bonus funds cleanly into next scenario', () => {
    const initialCampaign = createCampaignState(BLITZKRIEG_CAMPAIGN);
    const baseGame = createScenarioState(SCENARIO_1);
    const completed = {
      ...baseGame,
      turn: 8,
      result: 'major_victory' as const,
      units: baseGame.units.map((u) => {
        if (u.specId === 'ger_pz2') {
          return { ...u, specId: 'ger_pz4', xp: 240, hp: 4 };
        }
        if (u.specId === 'ger_bf109') {
          return { ...u, xp: 130, hp: 7 };
        }
        return u;
      }),
    };

    const { nextCampaign, nextScenario, branch } = advanceCampaign(
      BLITZKRIEG_CAMPAIGN,
      initialCampaign,
      completed,
      getScenarioById
    );

    expect(branch?.nextScenarioId).toBe('low_countries_1940');
    expect(nextScenario).not.toBeNull();
    expect(nextScenario!.initialFunds.germany).toBe(
      getScenarioById('low_countries_1940')!.initialFunds.germany + 300
    );

    // Evolved Panzer IV and veteran Bf109E survive healed to HP 10 with XP preserved
    expect(nextScenario!.units.some((u) => u.specId === 'ger_pz4' && u.xp === 240 && u.hp === 10)).toBe(
      true
    );
    expect(nextScenario!.units.some((u) => u.specId === 'ger_bf109' && u.xp === 130 && u.hp === 10)).toBe(
      true
    );

    // Resulting scenario satisfies every structural invariant (no overlaps, no impassable placements)
    const validation = validateGameData(TERRAINS, UNITS, [nextScenario!]);
    expect(validation.status).toBe('ok');

    expect(nextCampaign.currentScenarioId).toBe('low_countries_1940');
    expect(nextCampaign.history).toHaveLength(1);
    expect(nextCampaign.completed).toBe(false);
  });

  it('tracks multi-stage progression through to campaign completion', () => {
    let cs = createCampaignState(BLITZKRIEG_CAMPAIGN);

    // Stage 1: poland_1939 (major_victory -> low_countries_1940)
    const s1 = { ...createScenarioState(SCENARIO_1), turn: 7, result: 'major_victory' as const };
    const r1 = advanceCampaign(BLITZKRIEG_CAMPAIGN, cs, s1, getScenarioById);
    cs = r1.nextCampaign;
    expect(cs.currentScenarioId).toBe('low_countries_1940');

    // Stage 2a: low_countries_1940 (major_victory -> ardennes_1940)
    const s2 = { ...createScenarioState(r1.nextScenario!), turn: 9, result: 'major_victory' as const };
    const r2 = advanceCampaign(BLITZKRIEG_CAMPAIGN, cs, s2, getScenarioById);
    cs = r2.nextCampaign;
    expect(cs.currentScenarioId).toBe('ardennes_1940');

    // Stage 2b: ardennes_1940 (victory -> dunkirk_1940)
    const s3 = { ...createScenarioState(r2.nextScenario!), turn: 12, result: 'victory' as const };
    const r3 = advanceCampaign(BLITZKRIEG_CAMPAIGN, cs, s3, getScenarioById);
    cs = r3.nextCampaign;
    expect(cs.currentScenarioId).toBe('dunkirk_1940');

    // Stage 3: dunkirk_1940 (major_victory -> completed)
    const s4 = { ...createScenarioState(r3.nextScenario!), turn: 10, result: 'major_victory' as const };
    const r4 = advanceCampaign(BLITZKRIEG_CAMPAIGN, cs, s4, getScenarioById);
    expect(r4.nextScenario).toBeNull();
    expect(r4.nextCampaign.completed).toBe(true);
    expect(r4.nextCampaign.history).toHaveLength(4);
  });

  it('renders CampaignTreeModal with modal-top and ResultModal with advance button and carryover preview', () => {
    const cs = createCampaignState(BLITZKRIEG_CAMPAIGN);
    const treeHtml = renderToStaticMarkup(
      React.createElement(CampaignTreeModal, {
        campaign: BLITZKRIEG_CAMPAIGN,
        campaignState: cs,
        onClose: () => undefined,
        onRestartCampaign: () => undefined,
      })
    );
    expect(treeHtml).toContain('class="modal-backdrop modal-top"');
    expect(treeHtml).toContain('第1作戦：ポーランド国境突破');
    expect(treeHtml).toContain('現在地');

    const victoryState = {
      ...createScenarioState(SCENARIO_1),
      result: 'major_victory' as const,
      turn: 8,
    };
    const branch = resolveCampaignBranch(BLITZKRIEG_CAMPAIGN, 'poland_1939', 'major_victory');
    const core = extractSurvivingCoreUnits(victoryState, 4);
    const resultHtml = renderToStaticMarkup(
      React.createElement(ResultModal, {
        state: victoryState,
        nextBranch: branch,
        nextScenarioName: '第2作戦：低地諸国電撃突破',
        survivingCore: core,
        onAdvanceCampaign: () => undefined,
        onOpenCampaignTree: () => undefined,
        onRestart: () => undefined,
        onSelectScenario: () => undefined,
      })
    );
    expect(resultHtml).toContain('result-modal-box');
    expect(resultHtml).toContain('戦線ルート');
    expect(resultHtml).toContain('別の作戦を選ぶ');
    expect(resultHtml).toContain('もう一度プレイ');
    expect(resultHtml).toContain('次作戦へ進軍（第2作戦：低地諸国電撃突破）');
    expect(resultHtml).toContain('次作戦へ引き継ぐ生存コア部隊');

    const css = readFileSync(resolve(process.cwd(), 'src/app/globals.css'), 'utf8');
    expect(css).toMatch(/\.modal-actions\s*\{[^}]*flex-wrap:\s*wrap;/);
    expect(css).toMatch(/\.result-modal-box\s*\{[^}]*max-width:\s*680px;/);
  });
});
