import { z } from 'zod';
import { BLITZKRIEG_CAMPAIGN } from '@/data/campaign';
import { SCENARIOS } from '@/data/scenarios';
import { TERRAINS } from '@/data/terrains';
import { UNITS } from '@/data/units';
import type { CampaignDef } from '@/engine/campaign';
import { TILE_CHAR_MAP } from '@/engine/gameState';
import { hexKey } from '@/engine/hex';
import type { ScenarioDef, TerrainSpec, UnitSpec } from '@/engine/types';

const factionSchema = z.enum(['germany', 'allies']);
const domainSchema = z.enum(['land', 'air', 'sea']);
const moveTypeSchema = z.enum(['foot', 'tracked', 'wheeled', 'air', 'naval']);
const armorClassSchema = z.enum(['soft', 'armor', 'air', 'ship']);
const unitCategorySchema = z.enum([
  'infantry',
  'armor',
  'artillery',
  'aa',
  'fighter',
  'bomber',
  'recon',
  'supply',
  'naval',
  'transport',
]);
const terrainTypeSchema = z.enum([
  'plain',
  'forest',
  'road',
  'river',
  'bridge',
  'mountain',
  'city',
  'factory',
  'airport',
  'hq',
  'sea',
  'coast',
  'port',
  'reef',
]);
const weatherSchema = z.enum(['clear', 'cloudy', 'rain', 'snow']);
export const timeOfDaySchema = z.enum(['day', 'dusk', 'night']);

const moveCostValueSchema = z.union([z.number().positive(), z.literal(Infinity)]);

const moveCostSchema = z.object({
  foot: moveCostValueSchema,
  tracked: moveCostValueSchema,
  wheeled: moveCostValueSchema,
  air: moveCostValueSchema,
  naval: moveCostValueSchema,
});

export const terrainSpecSchema = z
  .object({
    id: terrainTypeSchema,
    name: z.string().min(1),
    defense: z.number().min(0).max(0.8),
    income: z.number().int().min(0),
    capturable: z.boolean(),
    producesDomain: domainSchema.nullable(),
    moveCost: moveCostSchema,
  })
  .refine(
    (t) => t.producesDomain === null || t.capturable,
    { message: 'production terrain must be capturable' }
  );

export const weaponSpecSchema = z
  .object({
    id: z.string().min(1),
    name: z.string().min(1),
    minRange: z.number().int().min(1),
    maxRange: z.number().int().min(1),
    maxAmmo: z.number().int().min(1),
    power: z.object({
      soft: z.number().min(0),
      armor: z.number().min(0),
      air: z.number().min(0),
      ship: z.number().min(0),
    }),
  })
  .refine((w) => w.maxRange >= w.minRange, {
    message: 'maxRange must be >= minRange',
  });

export const unitSpecSchema = z
  .object({
    id: z.string().min(1),
    name: z.string().min(1),
    shortName: z.string().min(1),
    faction: factionSchema,
    category: unitCategorySchema,
    domain: domainSchema,
    moveType: moveTypeSchema,
    armorClass: armorClassSchema,
    cost: z.number().int().positive(),
    movePoints: z.number().positive(),
    maxFuel: z.number().int().positive(),
    vision: z.number().int().min(1),
    canCapture: z.boolean(),
    canMoveAndFire: z.boolean(),
    canResupply: z.boolean(),
    isStealth: z.boolean().optional(),
    canDetectStealth: z.boolean().optional(),
    canResupplyAir: z.boolean().optional(),
    transportCapacity: z.number().int().min(1).max(4).optional(),
    transportAllowedCategories: z.array(unitCategorySchema).min(1).optional(),
    canAirdrop: z.boolean().optional(),
    weapons: z.array(weaponSpecSchema),
    evolveTo: z.string().min(1).optional(),
    evolveXp: z.number().int().min(1).optional(),
    evolveCost: z.number().int().min(0).optional(),
  })
  .refine(
    (u) =>
      u.evolveTo === undefined ||
      (u.evolveXp !== undefined && u.evolveCost !== undefined),
    { message: 'evolveTo requires both evolveXp and evolveCost' }
  )
  .refine(
    (u) => !u.weapons.some((w) => w.maxRange > 1) || !u.canMoveAndFire,
    { message: 'long-range units (maxRange > 1) must have canMoveAndFire: false' }
  )
  .refine(
    (u) =>
      u.transportCapacity === undefined ||
      (u.transportAllowedCategories !== undefined &&
        u.transportAllowedCategories.length > 0 &&
        !u.transportAllowedCategories.includes('transport')),
    { message: 'transport units must define non-empty transportAllowedCategories without transport' }
  )
  .refine(
    (u) =>
      !u.canAirdrop || (u.domain === 'air' && (u.transportCapacity ?? 0) > 0),
    { message: 'canAirdrop requires domain air and transportCapacity > 0' }
  );

export const scenarioDefSchema = z.object({
  id: z.string().regex(/^[a-z0-9_-]{1,64}$/),
  name: z.string().min(1),
  subtitle: z.string(),
  description: z.string(),
  width: z.number().int().min(4).max(64),
  height: z.number().int().min(4).max(64),
  maxTurns: z.number().int().min(1).max(100),
  majorVictoryTurn: z.number().int().min(1).max(100),
  initialWeather: weatherSchema,
  initialTimeOfDay: timeOfDaySchema.optional(),
  initialFunds: z.object({
    germany: z.number().int().min(0),
    allies: z.number().int().min(0),
  }),
  defaultTerrain: terrainTypeSchema,
  tileRows: z.array(z.string().min(1)),
  owners: z.array(
    z.object({
      col: z.number().int().min(0),
      row: z.number().int().min(0),
      owner: factionSchema,
    })
  ),
  units: z.array(
    z.object({
      specId: z.string().min(1),
      col: z.number().int().min(0),
      row: z.number().int().min(0),
      hp: z.number().int().min(1).max(10).optional(),
      xp: z.number().int().min(0).optional(),
    })
  ),
});

export const scenarioQuerySchema = z.object({
  id: z
    .string()
    .regex(/^[a-z0-9_-]{1,64}$/, 'id must be 1-64 chars of [a-z0-9_-]')
    .optional(),
});

export const campaignBranchTargetSchema = z.object({
  nextScenarioId: z.string().regex(/^[a-z0-9_-]{1,64}$/).nullable(),
  routeLabel: z.string().min(1),
  summary: z.string(),
  bonusFunds: z.number().int().min(0),
});

export const campaignNodeDefSchema = z.object({
  scenarioId: z.string().regex(/^[a-z0-9_-]{1,64}$/),
  stage: z.number().int().min(1),
  title: z.string().min(1),
  subtitle: z.string(),
  branches: z.object({
    major_victory: campaignBranchTargetSchema,
    victory: campaignBranchTargetSchema,
    draw: campaignBranchTargetSchema,
    defeat: campaignBranchTargetSchema,
  }),
});

export const campaignDefSchema = z.object({
  id: z.string().regex(/^[a-z0-9_-]{1,64}$/),
  name: z.string().min(1),
  description: z.string(),
  startNodeId: z.string().regex(/^[a-z0-9_-]{1,64}$/),
  nodes: z.array(campaignNodeDefSchema).min(1),
});

export function validateCampaignGraph(
  campaign: CampaignDef,
  scenarioIds: Set<string>
): string[] {
  const errors: string[] = [];
  const parsed = campaignDefSchema.safeParse(campaign);
  if (!parsed.success) {
    errors.push(`campaign "${campaign.id}": ${parsed.error.message}`);
    return errors;
  }

  const nodeMap = new Map<string, CampaignDef['nodes'][number]>();
  for (const node of campaign.nodes) {
    if (nodeMap.has(node.scenarioId)) {
      errors.push(`campaign "${campaign.id}": duplicate node "${node.scenarioId}"`);
      continue;
    }
    nodeMap.set(node.scenarioId, node);
    if (!scenarioIds.has(node.scenarioId)) {
      errors.push(`campaign "${campaign.id}": node references unknown scenario "${node.scenarioId}"`);
    }
  }

  if (!nodeMap.has(campaign.startNodeId)) {
    errors.push(`campaign "${campaign.id}": startNodeId "${campaign.startNodeId}" not found in nodes`);
  }

  for (const node of campaign.nodes) {
    for (const [outcome, branch] of Object.entries(node.branches)) {
      if (branch.nextScenarioId === null) continue;
      if (!scenarioIds.has(branch.nextScenarioId)) {
        errors.push(
          `campaign "${campaign.id}": node "${node.scenarioId}" (${outcome}) references unknown scenario "${branch.nextScenarioId}"`
        );
      } else if (!nodeMap.has(branch.nextScenarioId)) {
        errors.push(
          `campaign "${campaign.id}": node "${node.scenarioId}" (${outcome}) targets missing node "${branch.nextScenarioId}"`
        );
      }
    }
  }

  // 3-color DFS cycle detection: 0 = unvisited, 1 = visiting, 2 = visited
  const color = new Map<string, number>();
  const dfs = (nodeId: string): void => {
    color.set(nodeId, 1);
    const node = nodeMap.get(nodeId);
    if (node) {
      for (const branch of Object.values(node.branches)) {
        const nextId = branch.nextScenarioId;
        if (!nextId || !nodeMap.has(nextId)) continue;
        const nextColor = color.get(nextId) ?? 0;
        if (nextColor === 1) {
          errors.push(
            `campaign "${campaign.id}": cycle detected (${nodeId} -> ${nextId})`
          );
        } else if (nextColor === 0) {
          dfs(nextId);
        }
      }
    }
    color.set(nodeId, 2);
  };

  for (const nodeId of nodeMap.keys()) {
    if ((color.get(nodeId) ?? 0) === 0) {
      dfs(nodeId);
    }
  }

  return errors;
}

export interface DataValidationSummary {
  status: 'ok';
  terrainsCount: number;
  unitSpecsCount: number;
  scenariosCount: number;
  totalUnitsPlaced: number;
  campaignNodesCount: number;
}

export function validateUnitEvolutionChains(units: Record<string, UnitSpec>): string[] {
  const errors: string[] = [];

  for (const spec of Object.values(units)) {
    if (!spec.evolveTo) continue;
    if (spec.evolveTo === spec.id) {
      errors.push(`unit "${spec.id}": evolution cycle detected (${spec.id} -> ${spec.id})`);
      continue;
    }
    const target = units[spec.evolveTo];
    if (!target) {
      errors.push(`unit "${spec.id}": evolveTo "${spec.evolveTo}" not found`);
      continue;
    }
    if (target.faction !== spec.faction) {
      errors.push(`unit "${spec.id}": evolveTo "${spec.evolveTo}" crosses faction`);
    }
    if (target.domain !== spec.domain) {
      errors.push(`unit "${spec.id}": evolveTo "${spec.evolveTo}" crosses domain`);
    }
  }

  // 3-color DFS cycle detection: 0 = unvisited, 1 = visiting, 2 = visited
  const color = new Map<string, number>();
  const dfs = (unitId: string): void => {
    color.set(unitId, 1);
    const nextId = units[unitId]?.evolveTo;
    if (nextId && nextId !== unitId && nextId in units) {
      const nextColor = color.get(nextId) ?? 0;
      if (nextColor === 1) {
        errors.push(`unit "${unitId}": evolution cycle detected (${unitId} -> ${nextId})`);
      } else if (nextColor === 0) {
        dfs(nextId);
      }
    }
    color.set(unitId, 2);
  };

  for (const unitId of Object.keys(units)) {
    if ((color.get(unitId) ?? 0) === 0) {
      dfs(unitId);
    }
  }

  return errors;
}

export function validateGameData(
  terrains: Record<string, TerrainSpec> = TERRAINS,
  units: Record<string, UnitSpec> = UNITS,
  scenarios: ScenarioDef[] = SCENARIOS,
  campaign?: CampaignDef
): DataValidationSummary {
  const errors: string[] = [];

  for (const [key, spec] of Object.entries(terrains)) {
    const parsed = terrainSpecSchema.safeParse(spec);
    if (!parsed.success) {
      errors.push(`terrain "${key}": ${parsed.error.message}`);
    } else if (key !== spec.id) {
      errors.push(`terrain key "${key}" does not match id "${spec.id}"`);
    }
  }

  for (const [key, spec] of Object.entries(units)) {
    const parsed = unitSpecSchema.safeParse(spec);
    if (!parsed.success) {
      errors.push(`unit "${key}": ${parsed.error.message}`);
      continue;
    }
    if (key !== spec.id) {
      errors.push(`unit key "${key}" does not match id "${spec.id}"`);
    }
  }
  errors.push(...validateUnitEvolutionChains(units));

  const scenarioIds = new Set<string>();
  let totalUnitsPlaced = 0;

  for (const sc of scenarios) {
    const parsed = scenarioDefSchema.safeParse(sc);
    if (!parsed.success) {
      errors.push(`scenario "${sc.id}": ${parsed.error.message}`);
      continue;
    }
    if (scenarioIds.has(sc.id)) {
      errors.push(`duplicate scenario id "${sc.id}"`);
    }
    scenarioIds.add(sc.id);

    if (sc.majorVictoryTurn > sc.maxTurns) {
      errors.push(`scenario "${sc.id}": majorVictoryTurn > maxTurns`);
    }
    if (sc.tileRows.length !== sc.height) {
      errors.push(`scenario "${sc.id}": tileRows length ${sc.tileRows.length} !== height ${sc.height}`);
    }

    const tileAt = (col: number, row: number): TerrainSpec | null => {
      const line = sc.tileRows[row];
      if (!line) return null;
      const ch = line[col];
      if (!ch) return null;
      const tType = TILE_CHAR_MAP[ch];
      if (!tType) return null;
      return terrains[tType] ?? null;
    };

    for (let r = 0; r < sc.tileRows.length; r++) {
      const line = sc.tileRows[r] ?? '';
      if (line.length !== sc.width) {
        errors.push(`scenario "${sc.id}" row ${r}: length ${line.length} !== width ${sc.width}`);
      }
      for (let c = 0; c < line.length; c++) {
        const ch = line[c] ?? '';
        if (!(ch in TILE_CHAR_MAP)) {
          errors.push(`scenario "${sc.id}" (${c},${r}): unknown tile char "${ch}"`);
        }
      }
    }

    let gerHq = false;
    let allHq = false;
    const ownerKeys = new Set<string>();
    for (const o of sc.owners) {
      if (o.col >= sc.width || o.row >= sc.height) {
        errors.push(`scenario "${sc.id}" owner (${o.col},${o.row}) out of bounds`);
        continue;
      }
      const k = hexKey(o.col, o.row);
      if (ownerKeys.has(k)) {
        errors.push(`scenario "${sc.id}" duplicate owner at (${o.col},${o.row})`);
      }
      ownerKeys.add(k);
      const t = tileAt(o.col, o.row);
      if (!t || !t.capturable) {
        errors.push(`scenario "${sc.id}" owner (${o.col},${o.row}) is not a capturable terrain`);
      } else if (t.id === 'hq') {
        if (o.owner === 'germany') gerHq = true;
        if (o.owner === 'allies') allHq = true;
      }
    }
    if (!gerHq) errors.push(`scenario "${sc.id}": missing germany-owned HQ`);
    if (!allHq) errors.push(`scenario "${sc.id}": missing allies-owned HQ`);

    const occupied = new Set<string>();
    for (const u of sc.units) {
      totalUnitsPlaced += 1;
      const spec = units[u.specId];
      if (!spec) {
        errors.push(`scenario "${sc.id}": unknown unit specId "${u.specId}"`);
        continue;
      }
      if (u.col >= sc.width || u.row >= sc.height) {
        errors.push(`scenario "${sc.id}": unit "${u.specId}" at (${u.col},${u.row}) out of bounds`);
        continue;
      }
      const k = hexKey(u.col, u.row);
      if (occupied.has(k)) {
        errors.push(`scenario "${sc.id}": overlapping units at (${u.col},${u.row})`);
      }
      occupied.add(k);
      const t = tileAt(u.col, u.row);
      if (t && !Number.isFinite(t.moveCost[spec.moveType])) {
        errors.push(
          `scenario "${sc.id}": unit "${u.specId}" (${spec.moveType}) placed on impassable terrain "${t.id}" at (${u.col},${u.row})`
        );
      }
    }
  }

  const targetCampaign = campaign ?? (scenarios === SCENARIOS ? BLITZKRIEG_CAMPAIGN : undefined);
  if (targetCampaign) {
    errors.push(...validateCampaignGraph(targetCampaign, scenarioIds));
  }

  if (errors.length > 0) {
    throw new Error(`Game data validation failed:\n- ${errors.join('\n- ')}`);
  }

  return {
    status: 'ok',
    terrainsCount: Object.keys(terrains).length,
    unitSpecsCount: Object.keys(units).length,
    scenariosCount: scenarios.length,
    totalUnitsPlaced,
    campaignNodesCount: targetCampaign ? targetCampaign.nodes.length : 0,
  };
}
