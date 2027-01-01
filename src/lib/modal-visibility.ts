import type { GameResult } from '@/engine/types';

export interface ModalVisibilityInput {
  result: GameResult;
  battleOpen: boolean;
  produceOpen: boolean;
  helpOpen: boolean;
  scenarioOpen: boolean;
  campaignOpen?: boolean;
  evolutionOpen?: boolean;
}

export interface ModalVisibilityState {
  showBattleModal: boolean;
  showProductionModal: boolean;
  showHelpModal: boolean;
  showScenarioModal: boolean;
  showCampaignModal: boolean;
  showEvolutionModal: boolean;
  showResultModal: boolean;
}

export function resolveModalVisibility(input: ModalVisibilityInput): ModalVisibilityState {
  const showBattleModal = input.battleOpen;
  const showScenarioModal = input.scenarioOpen;
  const showCampaignModal = Boolean(input.campaignOpen) && !showScenarioModal;
  const showEvolutionModal =
    Boolean(input.evolutionOpen) && !showScenarioModal && !showCampaignModal;
  const showHelpModal =
    input.helpOpen && !showScenarioModal && !showCampaignModal && !showEvolutionModal;
  const showProductionModal =
    input.produceOpen &&
    !showBattleModal &&
    !showScenarioModal &&
    !showCampaignModal &&
    !showEvolutionModal &&
    !showHelpModal;
  const showResultModal =
    input.result !== 'ongoing' &&
    !showBattleModal &&
    !showScenarioModal &&
    !showCampaignModal &&
    !showEvolutionModal &&
    !showHelpModal;

  return {
    showBattleModal,
    showProductionModal,
    showHelpModal,
    showScenarioModal,
    showCampaignModal,
    showEvolutionModal,
    showResultModal,
  };
}
