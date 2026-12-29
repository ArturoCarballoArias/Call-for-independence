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
/** What an ambush is for: cut men down, seize the pay chest, or burn the column's supplies. */
export type AmbushGoal = 'kill' | 'plunder' | 'burn';
export type Tier = 'Green' | 'Trained' | 'Regular' | 'Veteran' | 'Elite';
export type Stance = 'none' | 'hidden' | 'ambush';
/** Where in a province a division stands: the open country around the settlement, or inside it. */
export type Place = 'outskirts' | 'settlement';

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
  | { type: 'hunt'; bandId: number; targetProvinceId: number; searchTurns: number }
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
  /** Outskirts or inside the settlement of `provinceId`. */
  location: Place;
  soldiers: number;
  wounded: number;
  xp: number; // 0..1000
  morale: number; // 0..100
  /** Strength the commander tries to keep the division at. */
  targetStrength: number;
  task: Task;
  /** Rebel bands only: posture for this week. */
  stance?: Stance;
  /** Rebel bands only: did this band do something loud this week (raid, attack, battle)? */
  loud?: boolean;
  /** Crown units only: weeks left on guard after being ambushed (spots ambushes more often). */
  wary?: number;
  /** Weeks spent holding out in the settlement's stronghold after being routed in its streets. Undefined when not fortified. */
  fortified?: number;
  /** Weeks its burned stores keep a unit at home from refilling its ranks. */
  unsupplied?: number;
  /** Rebel bands only: weeks left in which a band fresh from a victory may slip away from the next army (see PendingAttack.escape). */
  freshWin?: number;
  /** Rebel bands only: 0..100, how much attention the band has drawn where it is. Exposed at B.exposeThreshold. */
  exposure?: number;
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
  /** The band the leader travels with. If it is destroyed and the leader is captured, the run ends. */
  bandId: number;
  /** The band currently receiving orders (any rebel band). */
  activeBandId: number;
  actionsPerTurn: number;
  actionsLeft: number;
  /** Renown level reached; each level grants a perk. */
  level: number;
  /** Perk ids chosen this run. */
  perks: string[];
  /** Perks on offer after a level-up; actions wait until one is picked. */
  perkChoices: string[] | null;
  /** Forced March perk: free move already used this week. */
  freeMoveUsed: boolean;
  stats: RebelStats;
}

export interface Sighting {
  provinceId: number;
  /** Turns since the sighting. */
  age: number;
}

export interface CrownIntel {
  /** Where the Crown believes each rebel band is, keyed by division id. */
  sightings: Record<number, Sighting>;
}

/** A Crown attack on a rebel band, waiting for the player to fight or withdraw. */
export interface PendingAttack {
  id: number;
  provinceId: number;
  location: Place;
  attackerIds: number[];
  bandId: number;
  /** The band defends walls (inside a rebel-held settlement). */
  siege: boolean;
  /** The garrison left its walls to attack. */
  sally: boolean;
  /** How the Crown came to attack: searching hunters found the band, followed its trail, it was exposed, a sally or a retake. */
  reason?: 'search' | 'trail' | 'exposed' | 'sally' | 'retake';
  /** Set when the band had just won a battle: it may try to get away before the army closes in ('open'), once ('failed' after that). */
  escape?: 'open' | 'failed';
  /** Trail only: the province the hunters followed the band from. */
  fromProvinceId?: number;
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
  divisions: { id: number; name: string; before: number; after: number; tierBefore: Tier; tierAfter: Tier; xpBefore: number; xpAfter: number }[];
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
  | 'rout'
  /** Hit-and-run ambush: the ambushers struck and got away before the column could recover. */
  | 'ambush_success';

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
  /** Player ambushes only. */
  ambushGoal?: AmbushGoal;
  ambushResult?: { sprung: boolean; coin?: number; burned?: number };
  /** A rising whose plot leaked: fought without surprise. */
  risingBetrayed?: boolean;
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
  /** Crown attacks on exposed bands, answered by the player at the start of the week. */
  pendingAttacks: PendingAttack[];
  nextAttackId: number;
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
