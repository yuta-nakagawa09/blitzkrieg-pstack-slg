export type Faction = 'germany' | 'allies';
export type Domain = 'land' | 'air' | 'sea';
export type MoveType = 'foot' | 'tracked' | 'wheeled' | 'air' | 'naval';
export type ArmorClass = 'soft' | 'armor' | 'air' | 'ship';
export type UnitCategory =
  | 'infantry'
  | 'armor'
  | 'artillery'
  | 'aa'
  | 'fighter'
  | 'bomber'
  | 'recon'
  | 'supply'
  | 'naval'
  | 'transport';

export type TerrainType =
  | 'plain'
  | 'forest'
  | 'road'
  | 'river'
  | 'bridge'
  | 'mountain'
  | 'city'
  | 'factory'
  | 'airport'
  | 'hq'
  | 'sea'
  | 'coast'
  | 'port'
  | 'reef';

export type WeatherType = 'clear' | 'cloudy' | 'rain' | 'snow';
export type TimeOfDay = 'day' | 'dusk' | 'night';

export interface HexCoord {
  col: number;
  row: number;
}

export interface WeaponSpec {
  id: string;
  name: string;
  minRange: number;
  maxRange: number;
  maxAmmo: number;
  power: Record<ArmorClass, number>;
}

export interface UnitSpec {
  id: string;
  name: string;
  shortName: string;
  faction: Faction;
  category: UnitCategory;
  domain: Domain;
  moveType: MoveType;
  armorClass: ArmorClass;
  cost: number;
  movePoints: number;
  maxFuel: number;
  vision: number;
  canCapture: boolean;
  canMoveAndFire: boolean;
  canResupply: boolean;
  isStealth?: boolean;
  canDetectStealth?: boolean;
  canResupplyAir?: boolean;
  transportCapacity?: number;
  transportAllowedCategories?: UnitCategory[];
  canAirdrop?: boolean;
  weapons: WeaponSpec[];
  evolveTo?: string;
  evolveXp?: number;
  evolveCost?: number;
}

export interface UnitInstance {
  uid: string;
  specId: string;
  faction: Faction;
  col: number;
  row: number;
  hp: number;
  fuel: number;
  ammo: number[];
  xp: number;
  hasMoved: boolean;
  hasActed: boolean;
  cargoUids?: string[];
  carriedBy?: string | null;
}

export interface HexTile {
  col: number;
  row: number;
  terrain: TerrainType;
  owner: Faction | null;
  initialOwner: Faction | null;
  captureProgress: number;
  maxCapture: number;
}

export interface MoveUndoSnapshot {
  uid: string;
  fromCol: number;
  fromRow: number;
  prevFuel: number;
  prevHasMoved: boolean;
  prevHasActed: boolean;
}

export interface CombatForecast {
  attackerUid: string;
  defenderUid: string;
  attackerWeaponIndex: number;
  attackerWeaponName: string;
  defenderWeaponIndex: number | null;
  defenderWeaponName: string | null;
  expectedAttackerDmg: number;
  expectedDefenderDmg: number;
  attackerSurvivesHp: number;
  defenderSurvivesHp: number;
  canCounter: boolean;
  defenderTerrainDef: number;
  attackerTerrainDef: number;
  distance: number;
}

export interface CombatResult {
  attackerUid: string;
  defenderUid: string;
  attackerSpecId: string;
  defenderSpecId: string;
  attackerFaction: Faction;
  defenderFaction: Faction;
  attackerStartHp: number;
  defenderStartHp: number;
  attackerEndHp: number;
  defenderEndHp: number;
  attackerDamageDealt: number;
  defenderDamageDealt: number;
  attackerWeaponName: string;
  defenderWeaponName: string | null;
  attackerWeaponIndex: number;
  defenderWeaponIndex: number | null;
  countered: boolean;
  attackerDestroyed: boolean;
  defenderDestroyed: boolean;
  attackerXpGained: number;
  defenderXpGained: number;
  attackerRankedUp: boolean;
  defenderRankedUp: boolean;
  attackerNewRank: number;
  defenderNewRank: number;
  attackerTerrain: TerrainType;
  defenderTerrain: TerrainType;
  distance: number;
  attackerCargoLost?: number;
  defenderCargoLost?: number;
}

export type GameResult = 'ongoing' | 'major_victory' | 'victory' | 'draw' | 'defeat';

export interface LogEntry {
  turn: number;
  faction: Faction;
  text: string;
  kind: 'info' | 'combat' | 'capture' | 'supply' | 'produce' | 'evolve' | 'alert';
}

export interface GameStats {
  unitsDestroyed: Record<Faction, number>;
  unitsLost: Record<Faction, number>;
  unitsProduced: Record<Faction, number>;
}

export interface GameState {
  scenarioId: string;
  scenarioName: string;
  scenarioSubtitle: string;
  turn: number;
  maxTurns: number;
  majorVictoryTurn: number;
  activeFaction: Faction;
  weather: WeatherType;
  timeOfDay: TimeOfDay;
  fogOfWar: boolean;
  width: number;
  height: number;
  tiles: HexTile[];
  units: UnitInstance[];
  funds: Record<Faction, number>;
  nextUid: number;
  result: GameResult;
  log: LogEntry[];
  undoMove: MoveUndoSnapshot | null;
  stats: GameStats;
}

export interface TerrainSpec {
  id: TerrainType;
  name: string;
  defense: number;
  income: number;
  capturable: boolean;
  producesDomain: Domain | null;
  moveCost: Record<MoveType, number>;
}

export interface ScenarioUnitPlacement {
  specId: string;
  col: number;
  row: number;
  hp?: number;
  xp?: number;
}

export interface ScenarioDef {
  id: string;
  name: string;
  subtitle: string;
  description: string;
  width: number;
  height: number;
  maxTurns: number;
  majorVictoryTurn: number;
  initialWeather: WeatherType;
  initialTimeOfDay?: TimeOfDay;
  initialFunds: Record<Faction, number>;
  defaultTerrain: TerrainType;
  tileRows: string[];
  owners: Array<{ col: number; row: number; owner: Faction }>;
  units: ScenarioUnitPlacement[];
}
