import type { GameResult } from '@/engine/types';

export interface ModalVisibilityInput {
  result: GameResult;
  battleOpen: boolean;
  produceOpen: boolean;
  helpOpen: boolean;
  scenarioOpen: boolean;
}

export interface ModalVisibilityState {
  showBattleModal: boolean;
  showProductionModal: boolean;
  showHelpModal: boolean;
  showScenarioModal: boolean;
  showResultModal: boolean;
}

export function resolveModalVisibility(input: ModalVisibilityInput): ModalVisibilityState {
  const showBattleModal = input.battleOpen;
  const showScenarioModal = input.scenarioOpen;
  const showHelpModal = input.helpOpen && !showScenarioModal;
  const showProductionModal =
    input.produceOpen && !showBattleModal && !showScenarioModal && !showHelpModal;
  const showResultModal =
    input.result !== 'ongoing' &&
    !showBattleModal &&
    !showScenarioModal &&
    !showHelpModal;

  return {
    showBattleModal,
    showProductionModal,
    showHelpModal,
    showScenarioModal,
    showResultModal,
  };
}
