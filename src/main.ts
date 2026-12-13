import * as THREE from 'three';
import { AudioManager } from './audio';
import { PLAYER_PALETTES } from './boardData';
import { vibrateLight } from './platform';
import { computeDhayakattaiRoll, resolveRoll } from './rules';
import { BoardScene } from './scene/BoardScene';
import { DiceTray3D } from './scene/DiceTray3D';
import {
  DiceRollResult,
  MoveResolution,
  PlayerConfig,
  PlayerState,
  ScreenMode,
  TurnPhase,
} from './types';
import { HudController } from './ui/HudController';

interface ActiveAnim {
  kind: 'hop' | 'ladder' | 'snake' | 'return';
  playerIndex: number;
  elapsed: number;
  duration: number;
  // Hop steps
  pathSquares?: number[];
  stepIndex?: number;
  // Ladder
  ladderFoot?: number;
  lastRungSound?: number;
  // Snake swallow
  snakeHead?: number;
  snakeTail?: number;
  swallowSoundPlayed?: boolean;
  // Return overshoot
  fromSquare?: number;
  toSquare?: number;
  onComplete: () => void;
}

class ParamapadhamGame {
  private boardScene: BoardScene;
  private diceTray: DiceTray3D;
  private audio: AudioManager;
  private hud: HudController;

  private screen: ScreenMode = 'title';
  private phase: TurnPhase = 'idle';
  private paused = false;

  private players: PlayerState[] = [];
  private currentPlayerIdx = 0;
  private finishedCount = 0;
  private lastRoll: DiceRollResult | null = null;
  private lastStatusText = 'Tap dice to roll (needs 1 to enter)';
  private lastRollsStatus = 'Ready';
  private winnerName: string | null = null;

  private aiTimer = 0;
  private activeAnim: ActiveAnim | null = null;
  private timer = new THREE.Timer();
  private gamepadWasPressed = false;

  constructor() {
    const boardCanvas = document.getElementById('board-canvas') as HTMLCanvasElement;
    const diceCanvas = document.getElementById('dice-canvas') as HTMLCanvasElement;

    this.audio = new AudioManager();
    this.boardScene = new BoardScene(boardCanvas);
    this.diceTray = new DiceTray3D(diceCanvas);

    this.hud = new HudController(
      {
        onStartGame: (configs) => {
          this.audio.unlock();
          this.startNewMatch(configs);
        },
        onRollRequested: () => {
          this.audio.unlock();
          this.tryHumanRoll();
        },
        onResetView: () => this.boardScene.resetView(),
        onToggleAudio: () => {
          this.audio.unlock();
          return this.audio.toggleMute();
        },
        onContinuePlaying: () => {
          this.screen = 'playing';
          this.boardScene.clearVictoryParticles();
          this.advanceToNextActivePlayer();
        },
        onOpenNewGame: () => {
          this.boardScene.clearVictoryParticles();
        },
        onUiClick: () => {
          this.audio.unlock();
          this.audio.play('ui_click', 0.55);
        },
      },
      this.audio.isMuted()
    );

    this.bindGlobalInputs();
    this.registerWindowHandle();
    void this.initAssets();
  }

  private async initAssets(): Promise<void> {
    await Promise.all([this.boardScene.coins.loadModel(), this.diceTray.loadModels()]);
    // Populate preview coins on the live 3D board behind the title modal
    const defaultConfigs: PlayerConfig[] = [
      { id: 'red', name: 'Red', isAI: false, palette: PLAYER_PALETTES[0] },
      { id: 'blue', name: 'Blue', isAI: true, palette: PLAYER_PALETTES[1] },
    ];
    this.setupPlayers(defaultConfigs);
    this.syncHud();
    this.syncWindowState();

    this.timer.reset();
    requestAnimationFrame(this.loop);
  }

  private bindGlobalInputs(): void {
    window.addEventListener('resize', () => {
      this.boardScene.resize();
      this.diceTray.resize();
    });

    window.addEventListener('keydown', (e) => {
      if (this.screen !== 'playing') return;
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        this.audio.unlock();
        this.tryHumanRoll();
      } else if (e.code === 'KeyR') {
        this.boardScene.resetView();
      }
    });

    // Unlock audio on any first pointer gesture
    const unlockOnce = () => {
      this.audio.unlock();
      window.removeEventListener('pointerdown', unlockOnce);
    };
    window.addEventListener('pointerdown', unlockOnce, { passive: true });
  }

  private setupPlayers(configs: PlayerConfig[]): void {
    this.players = configs.map((config, index) => ({
      index,
      config,
      square: 0,
      finishedRank: null,
      turnStartSquare: 0,
      rolledOneInEndgame: false,
      rollsThisTurn: [],
    }));
    this.currentPlayerIdx = 0;
    this.finishedCount = 0;
    this.winnerName = null;
    this.lastRoll = null;
    this.activeAnim = null;
    this.boardScene.coins.rebuildForPlayers(this.players);
    this.boardScene.coins.setActivePlayer(0);
  }

  private startNewMatch(configs: PlayerConfig[]): void {
    this.boardScene.clearVictoryParticles();
    this.setupPlayers(configs);
    this.screen = 'playing';
    this.phase = 'idle';
    this.lastStatusText = 'Tap dice to roll (needs 1 to enter)';
    this.lastRollsStatus = 'Your turn';
    this.audio.play('turn_chime', 0.65);
    this.hud.showBanner(`${this.players[0].config.name}'s turn — roll a 1 to enter!`);
    this.syncHud();
    this.syncWindowState();
    this.scheduleAIIfNeeded();
  }

  private tryHumanRoll(): void {
    if (this.screen !== 'playing' || this.phase !== 'idle') return;
    const p = this.players[this.currentPlayerIdx];
    if (!p || p.config.isAI) return;
    this.triggerRoll();
  }

  public triggerRoll(forcedD1?: 0 | 1 | 2 | 3, forcedD2?: 0 | 1 | 2 | 3): void {
    if (this.screen !== 'playing') return;
    if (this.phase !== 'idle' && this.phase !== 'ai_thinking') return;
    const player = this.players[this.currentPlayerIdx];
    if (!player || player.finishedRank !== null) return;

    this.phase = 'rolling';
    const roll = computeDhayakattaiRoll(forcedD1, forcedD2);
    this.lastRoll = roll;
    this.lastRollsStatus = 'Rolling...';
    this.lastStatusText = `${player.config.name} throws the brass dhayakattai...`;
    vibrateLight(18);
    this.audio.play('dice_roll', 0.85, 0.94 + Math.random() * 0.12);
    this.syncHud();
    this.syncWindowState();

    this.diceTray.startRoll(roll.die1, roll.die2, () => {
      this.onDiceSettled(player, roll);
    });
  }

  private onDiceSettled(player: PlayerState, roll: DiceRollResult): void {
    const res = resolveRoll(player, roll);

    player.rollsThisTurn.push({
      value: roll.total,
      used: res.usedRoll,
      bonus: res.grantBonusRoll,
    });

    this.lastStatusText = res.message;
    this.lastRollsStatus = res.grantBonusRoll ? 'Roll again!' : 'Moving...';
    this.syncHud();

    // Update endgame flag: once player reaches 122 or rolls a 1 on 122+, next roll must be 1
    if (res.landedSquare >= 122 && (res.usedRoll || res.landedSquare === 122)) {
      player.rolledOneInEndgame = true;
    }

    // 1. Overshot 122 -> waste round & return to turnStartSquare
    if (res.wastedOvershoot) {
      this.hud.showBanner(`${player.config.name} overshot 122 — round wasted!`, 'snake', 2600);
      if (player.square !== res.finalSquare) {
        this.startReturnAnimation(player, player.square, res.finalSquare, () => {
          player.square = res.finalSquare;
          this.boardScene.coins.layoutAllResting(this.players);
          this.finishTurn(false);
        });
      } else {
        this.finishTurn(false);
      }
      return;
    }

    // 2. Unused roll (e.g. needs 1 to enter or non-1 on 122..131)
    if (!res.usedRoll) {
      this.finishTurn(res.grantBonusRoll);
      return;
    }

    // 3. Hop square-by-square from fromSquare -> landedSquare
    const path: number[] = [];
    if (res.enteredBoard) {
      path.push(1);
    } else {
      for (let sq = res.fromSquare + 1; sq <= res.landedSquare; sq++) {
        path.push(sq);
      }
    }

    this.startHopAnimation(player, res.fromSquare, path, () => {
      player.square = res.landedSquare;
      this.boardScene.coins.layoutAllResting(this.players);
      this.afterLanding(player, res);
    });
  }

  private afterLanding(player: PlayerState, res: MoveResolution): void {
    if (res.ladder) {
      const ladder = res.ladder;
      this.hud.showBanner(`🪜 ${player.config.name} climbs Ladder ${ladder.foot} → ${ladder.top}!`, 'ladder', 2800);
      this.startLadderAnimation(player, ladder.foot, ladder.top, () => {
        player.square = ladder.top;
        this.boardScene.coins.layoutAllResting(this.players);
        this.audio.play('ladder_complete', 0.85);
        this.finishTurn(res.grantBonusRoll);
      });
      return;
    }

    if (res.snake) {
      const snake = res.snake;
      this.hud.showBanner(`🐍 ${player.config.name} swallowed by Snake ${snake.head} → ${snake.tail}!`, 'snake', 3200);
      this.startSnakeSwallowAnimation(player, snake.head, snake.tail, () => {
        player.square = snake.tail;
        this.boardScene.coins.layoutAllResting(this.players);
        this.finishTurn(res.grantBonusRoll);
      });
      return;
    }

    if (res.finishedNow) {
      this.finishedCount++;
      player.finishedRank = this.finishedCount;
      if (!this.winnerName) {
        this.winnerName = player.config.name;
      }
      this.audio.play('win_fanfare', 0.9);
      this.boardScene.triggerVictoryParticles();
      this.hud.showBanner(`🏆 ${player.config.name} reached 132 — PARAMAPADHAM!`, 'ladder', 4000);
      this.phase = 'victory';
      this.screen = 'gameover';
      const remainingActive = this.players.filter((p) => p.finishedRank === null).length;
      this.hud.showVictoryModal(player.config.name, player.finishedRank, remainingActive >= 2);
      this.syncHud();
      this.syncWindowState();
      return;
    }

    this.finishTurn(res.grantBonusRoll);
  }

  private finishTurn(grantBonusRoll: boolean): void {
    if (grantBonusRoll) {
      this.phase = 'idle';
      this.lastRollsStatus = 'Bonus roll!';
      this.audio.play('turn_chime', 0.52, 1.18);
      this.syncHud();
      this.syncWindowState();
      this.scheduleAIIfNeeded();
    } else {
      this.advanceToNextActivePlayer();
    }
  }

  private advanceToNextActivePlayer(): void {
    const n = this.players.length;
    let nextIdx = this.currentPlayerIdx;
    for (let step = 1; step <= n; step++) {
      const cand = (this.currentPlayerIdx + step) % n;
      if (this.players[cand].finishedRank === null) {
        nextIdx = cand;
        break;
      }
    }

    this.currentPlayerIdx = nextIdx;
    const nextPlayer = this.players[nextIdx];
    nextPlayer.turnStartSquare = nextPlayer.square;
    nextPlayer.rolledOneInEndgame = false;
    nextPlayer.rollsThisTurn = [];

    this.boardScene.coins.setActivePlayer(nextIdx);
    this.phase = 'idle';
    this.lastRollsStatus = 'Ready';
    this.lastStatusText =
      nextPlayer.square === 0
        ? 'Tap dice to roll (needs 1 to enter)'
        : nextPlayer.square >= 122
        ? 'Top row — roll 1s to ascend!'
        : `Square ${nextPlayer.square} — tap dice to roll`;

    this.audio.play('turn_chime', 0.45, 0.96);
    this.syncHud();
    this.syncWindowState();
    this.scheduleAIIfNeeded();
  }

  private scheduleAIIfNeeded(): void {
    const p = this.players[this.currentPlayerIdx];
    if (this.screen === 'playing' && this.phase === 'idle' && p && p.config.isAI && p.finishedRank === null) {
      this.phase = 'ai_thinking';
      this.aiTimer = 0.68;
      this.syncHud();
      this.syncWindowState();
    }
  }

  // ==================== 3D ANIMATIONS ====================

  private startHopAnimation(
    player: PlayerState,
    startSquare: number,
    pathSquares: number[],
    onComplete: () => void
  ): void {
    this.phase = 'moving';
    this.activeAnim = {
      kind: 'hop',
      playerIndex: player.index,
      elapsed: 0,
      duration: 0.24,
      fromSquare: startSquare,
      pathSquares,
      stepIndex: 0,
      onComplete,
    };
    this.syncWindowState();
  }

  private startLadderAnimation(
    player: PlayerState,
    foot: number,
    _top: number,
    onComplete: () => void
  ): void {
    this.phase = 'climbing';
    const ladder = this.boardScene.ladders.getLadderByFoot(foot);
    const rungs = ladder ? ladder.rungCount : 6;
    this.activeAnim = {
      kind: 'ladder',
      playerIndex: player.index,
      elapsed: 0,
      duration: Math.max(0.95, Math.min(1.85, rungs * 0.16)),
      ladderFoot: foot,
      lastRungSound: -1,
      onComplete,
    };
    this.syncWindowState();
  }

  private startSnakeSwallowAnimation(
    player: PlayerState,
    head: number,
    tail: number,
    onComplete: () => void
  ): void {
    this.phase = 'swallowing';
    this.audio.play('snake_hiss', 0.85);
    vibrateLight(35);
    this.activeAnim = {
      kind: 'snake',
      playerIndex: player.index,
      elapsed: 0,
      duration: 2.35, // Stage 1: gulp (0..0.55s), Stage 2: bulge travels body (0.55..2.05s), Stage 3: emerge at tail (2.05..2.35s)
      snakeHead: head,
      snakeTail: tail,
      swallowSoundPlayed: false,
      onComplete,
    };
    this.syncWindowState();
  }

  private startReturnAnimation(
    player: PlayerState,
    fromSq: number,
    toSq: number,
    onComplete: () => void
  ): void {
    this.phase = 'returning';
    this.activeAnim = {
      kind: 'return',
      playerIndex: player.index,
      elapsed: 0,
      duration: 0.72,
      fromSquare: fromSq,
      toSquare: toSq,
      onComplete,
    };
    this.syncWindowState();
  }

  private stepSimulation(dt: number): void {
    // Poll hardware gamepad A/Cross button to roll
    this.pollGamepad();

    if (this.phase === 'ai_thinking') {
      this.aiTimer -= dt;
      if (this.aiTimer <= 0) {
        this.triggerRoll();
      }
    }

    if (this.activeAnim) {
      const a = this.activeAnim;
      const coin = this.boardScene.coins.getCoin(a.playerIndex);
      a.elapsed += dt;

      if (a.kind === 'hop' && a.pathSquares && coin) {
        const stepIdx = a.stepIndex ?? 0;
        const fromSq = stepIdx === 0 ? (a.fromSquare ?? 0) : a.pathSquares[stepIdx - 1];
        const toSq = a.pathSquares[stepIdx];
        const t = Math.min(1, a.elapsed / a.duration);

        const pos = this.boardScene.coins.getSquareHopPos(fromSq, toSq, t, this.players, a.playerIndex);
        coin.root.position.copy(pos);

        if (t >= 1) {
          this.audio.play('coin_hop', 0.65, 0.96 + stepIdx * 0.04);
          if (stepIdx + 1 < a.pathSquares.length) {
            a.stepIndex = stepIdx + 1;
            a.elapsed = 0;
          } else {
            this.activeAnim = null;
            a.onComplete();
          }
        }
      } else if (a.kind === 'ladder' && a.ladderFoot !== undefined && coin) {
        const t = Math.min(1, a.elapsed / a.duration);
        const pos = this.boardScene.ladders.getClimbPoint(a.ladderFoot, t);
        coin.root.position.copy(pos);

        const ladder = this.boardScene.ladders.getLadderByFoot(a.ladderFoot);
        const rungs = ladder ? ladder.rungCount : 6;
        const rungIdx = Math.floor(t * rungs);
        if (rungIdx !== a.lastRungSound && rungIdx < rungs) {
          a.lastRungSound = rungIdx;
          this.audio.play('ladder_step', 0.62, 0.92 + (rungIdx / Math.max(1, rungs)) * 0.35);
        }

        if (t >= 1) {
          this.activeAnim = null;
          a.onComplete();
        }
      } else if (a.kind === 'snake' && a.snakeHead !== undefined && coin) {
        const totalT = Math.min(1, a.elapsed / a.duration);
        const headPos = this.boardScene.snakes.getSpinePoint(a.snakeHead, 0);
        const tailPos = this.boardScene.snakes.getSpinePoint(a.snakeHead, 1);

        if (totalT < 0.24) {
          // Stage 1: Serpent opens jaws wide; coin is pulled up into the mouth and shrinks inside!
          const u = totalT / 0.24;
          const jawOpen = Math.sin(u * Math.PI * 0.85);
          this.boardScene.snakes.setSwallowState(a.snakeHead, 0.0, u * 0.45, jawOpen);

          coin.root.visible = true;
          coin.root.position.lerp(headPos, Math.min(1, u * 1.4));
          const shrink = Math.max(0.08, 1 - u * 0.92);
          coin.model.scale.setScalar(coin.baseScale * shrink);
        } else if (totalT < 0.88) {
          // Stage 2: Coin is engulfed inside the snake — visible muscular bulge slides from head to tail!
          if (!a.swallowSoundPlayed) {
            a.swallowSoundPlayed = true;
            this.audio.play('snake_swallow', 0.88);
          }
          coin.root.visible = false;
          const u = (totalT - 0.24) / (0.88 - 0.24);
          // Ease slightly so the gulp accelerates then slows near tail
          const bulgeT = u * u * (3 - 2 * u);
          const jawClose = Math.max(0, 1 - u * 5.0);
          this.boardScene.snakes.setSwallowState(a.snakeHead, bulgeT, 1.0, jawClose);
        } else {
          // Stage 3: Coin pops back out at the snake's tail!
          const u = (totalT - 0.88) / 0.12;
          this.boardScene.snakes.setSwallowState(a.snakeHead, 1.0, Math.max(0, 1 - u), 0);
          coin.root.visible = true;
          coin.root.position.copy(tailPos);
          coin.root.position.y += Math.sin(u * Math.PI) * 0.35;
          coin.model.scale.setScalar(coin.baseScale * (0.25 + 0.75 * u));
        }

        if (totalT >= 1) {
          this.boardScene.snakes.setSwallowState(a.snakeHead, -1, 0, 0);
          coin.root.visible = true;
          coin.model.scale.setScalar(coin.baseScale);
          this.activeAnim = null;
          a.onComplete();
        }
      } else if (a.kind === 'return' && coin) {
        const t = Math.min(1, a.elapsed / a.duration);
        const pos = this.boardScene.coins.getSquareHopPos(
          a.fromSquare ?? 1,
          a.toSquare ?? 1,
          t,
          this.players,
          a.playerIndex
        );
        coin.root.position.copy(pos);
        if (t >= 1) {
          this.activeAnim = null;
          a.onComplete();
        }
      }
    }
  }

  private pollGamepad(): void {
    if (this.screen !== 'playing' || !navigator.getGamepads) return;
    const pads = navigator.getGamepads();
    let pressed = false;
    for (const pad of pads) {
      if (pad && pad.buttons[0]?.pressed) {
        pressed = true;
        break;
      }
    }
    if (pressed && !this.gamepadWasPressed) {
      this.audio.unlock();
      this.tryHumanRoll();
    }
    this.gamepadWasPressed = pressed;
  }

  private syncHud(): void {
    const active = this.players[this.currentPlayerIdx];
    const canHumanRoll =
      this.screen === 'playing' &&
      this.phase === 'idle' &&
      !!active &&
      !active.config.isAI &&
      active.finishedRank === null;

    this.hud.renderHud(
      this.players,
      this.currentPlayerIdx,
      canHumanRoll,
      this.lastStatusText,
      this.lastRoll ? this.lastRoll.total : null,
      this.lastRollsStatus
    );
  }

  private syncWindowState(): void {
    if (!window.game) return;
    const p0 = this.players[0];
    window.game.state = {
      screen: this.screen,
      phase: this.phase,
      score: p0 ? p0.square : 0,
      lives: 1,
      currentPlayer: this.currentPlayerIdx,
      players: this.players.map((p) => ({
        name: p.config.name,
        square: p.square,
        isAI: p.config.isAI,
        finishedRank: p.finishedRank,
      })),
      lastRoll: this.lastRoll,
      winner: this.winnerName,
    };
  }

  private registerWindowHandle(): void {
    window.game = {
      state: {
        screen: this.screen,
        phase: this.phase,
        score: 0,
        lives: 1,
        currentPlayer: 0,
        players: [],
        lastRoll: null,
        winner: null,
      },
      sim: (seconds: number) => {
        const steps = Math.max(1, Math.round(seconds / (1 / 60)));
        const dt = 1 / 60;
        for (let i = 0; i < steps; i++) {
          this.stepSimulation(dt);
          this.diceTray.update(dt);
        }
        this.syncHud();
        this.syncWindowState();
      },
      pause: () => {
        this.paused = true;
      },
      resume: () => {
        this.paused = false;
      },
      rollDice: (d1?: 0 | 1 | 2 | 3, d2?: 0 | 1 | 2 | 3) => {
        this.triggerRoll(d1, d2);
      },
      teleportPlayer: (playerIndex: number, square: number) => {
        const p = this.players[playerIndex];
        if (!p) return;
        p.square = Math.max(0, Math.min(132, square));
        p.turnStartSquare = p.square;
        this.boardScene.coins.layoutAllResting(this.players);
        this.syncHud();
        this.syncWindowState();
      },
    };
  }

  private loop = (time: number): void => {
    requestAnimationFrame(this.loop);
    this.timer.update(time);
    const dt = Math.min(this.timer.getDelta(), 0.05);

    if (!this.paused) {
      this.stepSimulation(dt);
    }

    this.boardScene.update(dt);
    this.diceTray.update(dt);
  };
}

// Wait for bundled Spectral fonts (with short fallback) before starting
document.fonts?.ready?.catch(() => {}).finally(() => {
  new ParamapadhamGame();
});
