export type ScreenMode = 'title' | 'playing' | 'gameover';

export type TurnPhase =
  | 'idle'
  | 'next'
  | 'ask'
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

/** What the 3D board shows for one player; the rules state lives in the shared engine (engine.js). */
export interface PlayerState {
  index: number;
  config: PlayerConfig;
  square: number; // 0 = off the board, waiting for a 1; 1..132 = on the board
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

export interface GameHandle {
  state: {
    screen: ScreenMode;
    phase: TurnPhase;
    score: number;
    lives: number;
    currentPlayer: number;
    players: { name: string; color: string; square: number; isAI: boolean; finishedRank: number | null }[];
    lastRoll: number | null;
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
