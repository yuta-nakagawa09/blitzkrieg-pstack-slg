import type { GameResult } from '@/engine/types';

export interface ModalVisibilityInput {
  result: GameResult;
  battleOpen: boolean;
  produceOpen: boolean;
  helpOpen: boolean;
  scenarioOpen: boolean;
  campaignOpen?: boolean;
}

export interface ModalVisibilityState {
  showBattleModal: boolean;
  showProductionModal: boolean;
  showHelpModal: boolean;
  showScenarioModal: boolean;
  showCampaignModal: boolean;
  showResultModal: boolean;
}

export function resolveModalVisibility(input: ModalVisibilityInput): ModalVisibilityState {
  const showBattleModal = input.battleOpen;
  const showScenarioModal = input.scenarioOpen;
  const showCampaignModal = Boolean(input.campaignOpen) && !showScenarioModal;
  const showHelpModal = input.helpOpen && !showScenarioModal && !showCampaignModal;
  const showProductionModal =
    input.produceOpen &&
    !showBattleModal &&
    !showScenarioModal &&
    !showCampaignModal &&
    !showHelpModal;
  const showResultModal =
    input.result !== 'ongoing' &&
    !showBattleModal &&
    !showScenarioModal &&
    !showCampaignModal &&
    !showHelpModal;

  return {
    showBattleModal,
    showProductionModal,
    showHelpModal,
    showScenarioModal,
    showCampaignModal,
    showResultModal,
  };
}
