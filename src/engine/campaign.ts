import { getTerrainSpec } from '@/data/terrains';
import { getUnitSpec } from '@/data/units';
import { TILE_CHAR_MAP } from '@/engine/gameState';
import type { GameResult, GameState, ScenarioDef, TerrainSpec } from '@/engine/types';

export type TerminalGameResult = Exclude<GameResult, 'ongoing'>;

export interface CampaignBranchTarget {
  nextScenarioId: string | null;
  routeLabel: string;
  summary: string;
  bonusFunds: number;
}

export interface CampaignNodeDef {
  scenarioId: string;
  stage: number;
  title: string;
  subtitle: string;
  branches: Record<TerminalGameResult, CampaignBranchTarget>;
}

export interface CampaignDef {
  id: string;
  name: string;
  description: string;
  startNodeId: string;
  nodes: CampaignNodeDef[];
}

export interface CoreUnitCarryover {
  specId: string;
  xp: number;
  hp: number;
  survivedFromScenarioId: string;
}

export interface CampaignHistoryEntry {
  scenarioId: string;
  scenarioName: string;
  result: TerminalGameResult;
  turns: number;
  routeLabel: string;
  nextScenarioId: string | null;
  unitsDestroyed: number;
  unitsLost: number;
  coreCarriedCount: number;
}

export interface CampaignState {
  campaignId: string;
  currentScenarioId: string;
  coreUnits: CoreUnitCarryover[];
  history: CampaignHistoryEntry[];
  completed: boolean;
}

export function createCampaignState(campaign: CampaignDef): CampaignState {
  return {
    campaignId: campaign.id,
    currentScenarioId: campaign.startNodeId,
    coreUnits: [],
    history: [],
    completed: false,
  };
}

export function getCampaignNode(
  campaign: CampaignDef,
  scenarioId: string
): CampaignNodeDef | undefined {
  return campaign.nodes.find((n) => n.scenarioId === scenarioId);
}

export function resolveCampaignBranch(
  campaign: CampaignDef,
  scenarioId: string,
  result: TerminalGameResult
): CampaignBranchTarget | null {
  const node = getCampaignNode(campaign, scenarioId);
  if (!node) return null;
  return node.branches[result];
}

export function extractSurvivingCoreUnits(
  state: GameState,
  maxCoreUnits = 10
): CoreUnitCarryover[] {
  const survivors = state.units
    .filter((u) => u.faction === 'germany' && u.hp > 0)
    .sort((a, b) => {
      if (b.xp !== a.xp) return b.xp - a.xp;
      const costDiff = getUnitSpec(b.specId).cost - getUnitSpec(a.specId).cost;
      if (costDiff !== 0) return costDiff;
      if (b.hp !== a.hp) return b.hp - a.hp;
      return a.uid.localeCompare(b.uid);
    })
    .slice(0, Math.max(0, maxCoreUnits));

  return survivors.map((u) => ({
    specId: u.specId,
    xp: u.xp,
    hp: 10,
    survivedFromScenarioId: state.scenarioId,
  }));
}

function getScenarioTerrainAt(scenario: ScenarioDef, col: number, row: number): TerrainSpec | null {
  const line = scenario.tileRows[row];
  if (!line) return null;
  const ch = line[col];
  if (!ch) return null;
  const tType = TILE_CHAR_MAP[ch] ?? scenario.defaultTerrain;
  return getTerrainSpec(tType);
}

export function applyCoreCarryoverToScenario(
  scenario: ScenarioDef,
  coreUnits: CoreUnitCarryover[],
  bonusFunds = 0
): ScenarioDef {
  const nextUnits = scenario.units.map((u) => ({ ...u }));
  const usedSlotIndices = new Set<number>();

  const germanySlotIndices: number[] = [];
  for (let i = 0; i < nextUnits.length; i++) {
    const placement = nextUnits[i];
    if (!placement) continue;
    if (getUnitSpec(placement.specId).faction === 'germany') {
      germanySlotIndices.push(i);
    }
  }

  for (const core of coreUnits) {
    const coreSpec = getUnitSpec(core.specId);
    if (coreSpec.faction !== 'germany') continue;

    // Prefer matching category on passable terrain first, then same domain on passable terrain.
    let chosenIdx: number | undefined;
    for (const idx of germanySlotIndices) {
      if (usedSlotIndices.has(idx)) continue;
      const slot = nextUnits[idx];
      if (!slot) continue;
      const slotSpec = getUnitSpec(slot.specId);
      const terrain = getScenarioTerrainAt(scenario, slot.col, slot.row);
      if (!terrain || !Number.isFinite(terrain.moveCost[coreSpec.moveType])) continue;
      if (slotSpec.category === coreSpec.category) {
        chosenIdx = idx;
        break;
      }
    }

    if (chosenIdx === undefined) {
      for (const idx of germanySlotIndices) {
        if (usedSlotIndices.has(idx)) continue;
        const slot = nextUnits[idx];
        if (!slot) continue;
        const slotSpec = getUnitSpec(slot.specId);
        const terrain = getScenarioTerrainAt(scenario, slot.col, slot.row);
        if (!terrain || !Number.isFinite(terrain.moveCost[coreSpec.moveType])) continue;
        if (slotSpec.domain === coreSpec.domain) {
          chosenIdx = idx;
          break;
        }
      }
    }

    if (chosenIdx !== undefined) {
      const slot = nextUnits[chosenIdx];
      if (slot) {
        usedSlotIndices.add(chosenIdx);
        nextUnits[chosenIdx] = {
          ...slot,
          specId: core.specId,
          hp: 10,
          xp: core.xp,
        };
      }
    }
  }

  return {
    ...scenario,
    initialFunds: {
      ...scenario.initialFunds,
      germany: scenario.initialFunds.germany + Math.max(0, bonusFunds),
    },
    units: nextUnits,
  };
}

export function advanceCampaign(
  campaign: CampaignDef,
  campaignState: CampaignState,
  completedGame: GameState,
  scenariosById: (id: string) => ScenarioDef | undefined
): {
  nextCampaign: CampaignState;
  nextScenario: ScenarioDef | null;
  branch: CampaignBranchTarget | null;
} {
  if (completedGame.result === 'ongoing') {
    return {
      nextCampaign: campaignState,
      nextScenario: null,
      branch: null,
    };
  }

  const branch = resolveCampaignBranch(campaign, completedGame.scenarioId, completedGame.result);
  const coreUnits =
    completedGame.result === 'defeat'
      ? campaignState.coreUnits
      : extractSurvivingCoreUnits(completedGame);

  const historyEntry: CampaignHistoryEntry = {
    scenarioId: completedGame.scenarioId,
    scenarioName: completedGame.scenarioName,
    result: completedGame.result,
    turns: completedGame.turn,
    routeLabel: branch?.routeLabel ?? '',
    nextScenarioId: branch?.nextScenarioId ?? null,
    unitsDestroyed: completedGame.stats.unitsDestroyed.germany,
    unitsLost: completedGame.stats.unitsLost.germany,
    coreCarriedCount: coreUnits.length,
  };

  if (branch?.nextScenarioId) {
    const baseNext = scenariosById(branch.nextScenarioId);
    if (baseNext) {
      const nextScenario = applyCoreCarryoverToScenario(baseNext, coreUnits, branch.bonusFunds);
      return {
        nextCampaign: {
          ...campaignState,
          currentScenarioId: branch.nextScenarioId,
          coreUnits,
          history: [...campaignState.history, historyEntry],
          completed: false,
        },
        nextScenario,
        branch,
      };
    }
  }

  return {
    nextCampaign: {
      ...campaignState,
      coreUnits,
      history: [...campaignState.history, historyEntry],
      completed: completedGame.result !== 'defeat',
    },
    nextScenario: null,
    branch,
  };
}
