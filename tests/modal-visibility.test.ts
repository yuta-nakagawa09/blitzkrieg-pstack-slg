import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { HelpModal } from '@/components/HelpModal';
import { ResultModal } from '@/components/ResultModal';
import { ScenarioSelectModal } from '@/components/ScenarioSelectModal';
import { SCENARIOS } from '@/data/scenarios';
import { createScenarioState } from '@/engine/gameState';
import type { GameResult } from '@/engine/types';
import { resolveModalVisibility } from '@/lib/modal-visibility';

describe('modal visibility and stacking order', () => {
  it('hides all modals during ongoing play when none are requested', () => {
    expect(
      resolveModalVisibility({
        result: 'ongoing',
        battleOpen: false,
        produceOpen: false,
        helpOpen: false,
        scenarioOpen: false,
      })
    ).toEqual({
      showBattleModal: false,
      showProductionModal: false,
      showHelpModal: false,
      showScenarioModal: false,
      showCampaignModal: false,
      showEvolutionModal: false,
      showResultModal: false,
    });
  });

  it('shows ResultModal for every terminal game result when no higher overlay is open', () => {
    const terminalResults: GameResult[] = ['major_victory', 'victory', 'draw', 'defeat'];
    for (const result of terminalResults) {
      const state = resolveModalVisibility({
        result,
        battleOpen: false,
        produceOpen: false,
        helpOpen: false,
        scenarioOpen: false,
      });
      expect(state.showResultModal).toBe(true);
      expect(state.showScenarioModal).toBe(false);
    }
  });

  it('hides ResultModal while ScenarioSelectModal is open after scenario clear, and restores on close', () => {
    const opened = resolveModalVisibility({
      result: 'major_victory',
      battleOpen: false,
      produceOpen: false,
      helpOpen: false,
      scenarioOpen: true,
    });
    expect(opened.showScenarioModal).toBe(true);
    expect(opened.showResultModal).toBe(false);

    const closed = resolveModalVisibility({
      result: 'major_victory',
      battleOpen: false,
      produceOpen: false,
      helpOpen: false,
      scenarioOpen: false,
    });
    expect(closed.showScenarioModal).toBe(false);
    expect(closed.showResultModal).toBe(true);
  });

  it('keeps ResultModal hidden during winning battle cutscene, HelpModal, CampaignTreeModal, and EvolutionTreeModal', () => {
    const duringBattle = resolveModalVisibility({
      result: 'victory',
      battleOpen: true,
      produceOpen: false,
      helpOpen: false,
      scenarioOpen: false,
    });
    expect(duringBattle.showBattleModal).toBe(true);
    expect(duringBattle.showResultModal).toBe(false);

    const duringHelp = resolveModalVisibility({
      result: 'victory',
      battleOpen: false,
      produceOpen: false,
      helpOpen: true,
      scenarioOpen: false,
    });
    expect(duringHelp.showHelpModal).toBe(true);
    expect(duringHelp.showResultModal).toBe(false);

    const duringCampaign = resolveModalVisibility({
      result: 'victory',
      battleOpen: false,
      produceOpen: false,
      helpOpen: false,
      scenarioOpen: false,
      campaignOpen: true,
    });
    expect(duringCampaign.showCampaignModal).toBe(true);
    expect(duringCampaign.showResultModal).toBe(false);

    const duringEvolution = resolveModalVisibility({
      result: 'victory',
      battleOpen: false,
      produceOpen: false,
      helpOpen: true,
      scenarioOpen: false,
      evolutionOpen: true,
    });
    expect(duringEvolution.showEvolutionModal).toBe(true);
    expect(duringEvolution.showHelpModal).toBe(false);
    expect(duringEvolution.showResultModal).toBe(false);
  });

  it('renders ScenarioSelectModal and HelpModal with modal-top class, and ResultModal without it', () => {
    const firstScenario = SCENARIOS[0]!;
    const victoryState = {
      ...createScenarioState(firstScenario),
      result: 'major_victory' as const,
    };

    const scenarioHtml = renderToStaticMarkup(
      React.createElement(ScenarioSelectModal, {
        scenarios: SCENARIOS,
        currentScenarioId: firstScenario.id,
        onSelect: () => undefined,
        onClose: () => undefined,
      })
    );
    const helpHtml = renderToStaticMarkup(
      React.createElement(HelpModal, {
        onClose: () => undefined,
      })
    );
    const resultHtml = renderToStaticMarkup(
      React.createElement(ResultModal, {
        state: victoryState,
        onRestart: () => undefined,
        onSelectScenario: () => undefined,
      })
    );

    expect(scenarioHtml).toContain('class="modal-backdrop modal-top"');
    expect(helpHtml).toContain('class="modal-backdrop modal-top"');
    expect(resultHtml).toContain('class="modal-backdrop"');
    expect(resultHtml).not.toContain('modal-top');
  });
});
