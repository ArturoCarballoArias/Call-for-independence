export type Terrain = 'plains' | 'forest' | 'hills' | 'marsh';
export type SettlementKind = 'village' | 'town' | 'city' | 'capital';
export type Side = 'crown' | 'rebel';
/** Who commands and pays a division. */
export type Command = 'king' | 'state' | 'garrison' | 'rebel';
export type DivisionKind =
  | 'royalGuard'
  | 'royalElite'
  | 'stateDivision'
  | 'garrison'
  | 'militia'
  | 'rebelBand'
  | 'rebelGarrison';
export type Tier = 'Green' | 'Trained' | 'Regular' | 'Veteran' | 'Elite';
export type Stance = 'none' | 'hidden' | 'ambush';

export interface Settlement {
  name: string;
  kind: SettlementKind;
  pop: number;
  prosperity: number; // 0..1
  baseProsperity: number;
  walls: number; // 0..3
}

export interface Province {
  id: number;
  name: string;
  stateId: number;
  terrain: Terrain;
  ruralPop: number;
  ruralProsperity: number; // 0..1
  baseRuralProsperity: number;
  settlement: Settlement;
  /** Support for the rebellion, 0..100. Crown loyalty is the complement. */
  sympathy: number;
  controller: Side;
  /** 0..1, how exhausted the local manpower pool is from recent recruiting. */
  rebelFatigue: number;
  crownFatigue: number;
}

export interface StateInfo {
  id: number;
  name: string;
  governor: string;
  seatProvinceId: number;
  treasury: number;
  color: string;
}

export type Task =
  | { type: 'home' }
  | { type: 'hunt'; targetProvinceId: number; searchTurns: number }
  | { type: 'retake'; targetProvinceId: number }
  | { type: 'return' };

export interface Division {
  id: number;
  name: string;
  side: Side;
  command: Command;
  kind: DivisionKind;
  stateId: number | null;
  homeProvinceId: number;
  provinceId: number;
  soldiers: number;
  wounded: number;
  xp: number; // 0..1000
  morale: number; // 0..100
  /** Strength the commander tries to keep the division at. */
  targetStrength: number;
  task: Task;
}

export interface RebelStats {
  turnsSurvived: number;
  battlesFought: number;
  battlesWon: number;
  enemiesKilled: number;
  provincesTaken: number;
  maxProvinces: number;
  recruited: number;
  maxSoldiers: number;
}

export interface Rebellion {
  leader: string;
  coin: number;
  renown: number;
  bandId: number; // division the leader travels with
  actionsPerTurn: number;
  actionsLeft: number;
  stance: Stance;
  /** Did the band do something loud this turn (raid, attack, battle)? */
  loudThisTurn: boolean;
  stats: RebelStats;
}

export interface CrownIntel {
  /** Province the crown believes the leader's band is in. */
  knownProvinceId: number | null;
  /** Turns since that sighting. */
  knownAge: number;
}

export interface Kingdom {
  name: string;
  king: string;
  capitalProvinceId: number;
  treasury: number;
  alert: number; // 0..100
}

export interface SideReport {
  name: string;
  divisions: { id: number; name: string; before: number; after: number; tierBefore: Tier; tierAfter: Tier }[];
  start: number;
  killed: number;
  wounded: number;
  captured: number;
  end: number;
  result: 'held' | 'withdrew' | 'routed' | 'destroyed';
}

export type BattleOutcome =
  | 'decisive_victory'
  | 'victory'
  | 'pyrrhic_victory'
  | 'stalemate'
  | 'repulsed'
  | 'defeat'
  | 'rout';

export interface BattleReport {
  id: number;
  turn: number;
  provinceId: number;
  title: string;
  /** Outcome from the attacker's point of view. */
  outcome: BattleOutcome;
  attackerSide: Side;
  ambush: boolean;
  siege: boolean;
  attacker: SideReport;
  defender: SideReport;
  rounds: string[];
  seenByPlayer: boolean;
}

export interface LogEntry {
  turn: number;
  text: string;
  kind: 'info' | 'good' | 'bad' | 'battle';
  battleId?: number;
}

export type GameStatus = 'playing' | 'defeat' | 'victory';

export interface UpgradeLevels {
  [id: string]: number;
}

export interface GameState {
  version: number;
  rngState: number;
  turn: number;
  status: GameStatus;
  endReason: string | null;
  kingdom: Kingdom;
  states: StateInfo[];
  provinces: Province[];
  divisions: Division[];
  nextDivisionId: number;
  nextBattleId: number;
  rebellion: Rebellion;
  intel: CrownIntel;
  battles: BattleReport[];
  log: LogEntry[];
  /** Upgrades active for this run (snapshot of meta at run start). */
  upgrades: UpgradeLevels;
  /** Lifetime counter of people killed in war, for the population ledger. */
  dead: number;
}

export interface Meta {
  legacy: number;
  totalLegacyEarned: number;
  runs: number;
  victories: number;
  upgrades: UpgradeLevels;
  bestTurns: number;
}
