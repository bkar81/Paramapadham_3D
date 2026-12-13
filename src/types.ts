export type ScreenMode = 'title' | 'playing' | 'gameover';

export type TurnPhase =
  | 'idle'
  | 'rolling'
  | 'moving'
  | 'climbing'
  | 'swallowing'
  | 'returning'
  | 'ai_thinking'
  | 'victory';

export interface PlayerPalette {
  id: string;
  name: string;
  hex: string;
  emissiveHex: string;
  velvetHex: string;
  cssColor: string;
}

export interface PlayerConfig {
  id: string;
  name: string;
  isAI: boolean;
  palette: PlayerPalette;
}

export interface PlayerState {
  index: number;
  config: PlayerConfig;
  square: number; // 0 = off-board waiting for a 1; 1..132 = on board
  finishedRank: number | null; // 1 = 1st place, etc.
  turnStartSquare: number;
  rolledOneInEndgame: boolean;
  rollsThisTurn: { value: number; used: boolean; bonus: boolean }[];
}

export interface SnakeDef {
  id: string;
  head: number;
  tail: number;
  colorPrimary: number;
  colorSecondary: number;
  bellyColor: number;
  hooded: boolean;
  /** Optional intermediate control squares to follow the painted board artwork closely */
  viaSquares?: number[];
}

export interface LadderDef {
  id: string;
  foot: number;
  top: number;
}

export interface DiceRollResult {
  die1: 0 | 1 | 2 | 3;
  die2: 0 | 1 | 2 | 3;
  total: number; // 1, 2, 3, 4, 5, 6, or 12
  isBonus: boolean;
}

export interface MoveResolution {
  roll: DiceRollResult;
  enteredBoard: boolean;
  fromSquare: number;
  landedSquare: number;
  finalSquare: number;
  wastedOvershoot: boolean;
  snake: SnakeDef | null;
  ladder: LadderDef | null;
  grantBonusRoll: boolean;
  usedRoll: boolean;
  finishedNow: boolean;
  message: string;
}

export interface GameHandle {
  state: {
    screen: ScreenMode;
    phase: TurnPhase;
    score: number;
    lives: number;
    currentPlayer: number;
    players: { name: string; square: number; isAI: boolean; finishedRank: number | null }[];
    lastRoll: DiceRollResult | null;
    winner: string | null;
    [key: string]: unknown;
  };
  sim(seconds: number): void;
  pause(): void;
  resume(): void;
  rollDice(forcedD1?: 0 | 1 | 2 | 3, forcedD2?: 0 | 1 | 2 | 3): void;
  teleportPlayer(playerIndex: number, square: number): void;
}

declare global {
  interface Window {
    game?: GameHandle;
    pillowfort?: {
      storage?: {
        getItem?(key: string): Promise<string | null> | string | null;
        setItem?(key: string, value: string): Promise<void> | void;
      };
      gamepad?: {
        setControls?(controls: unknown): void;
      };
    };
  }
}
