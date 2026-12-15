import * as THREE from 'three';
import Engine from './engine.js';
import { AudioManager } from './audio';
import { PALETTE_BY_ID } from './boardData';
import { safeLoadSetting, safeSaveSetting, vibrateLight } from './platform';
import { BoardScene } from './scene/BoardScene';
import { DiceTray3D } from './scene/DiceTray3D';
import { PlayerState, ScreenMode, TurnPhase } from './types';
import { $, HudController, ordinal } from './ui/HudController';

/**
 * Paramapadham 3D.
 * The rules come from the shared engine (src/engine.js, copied unchanged from the 2D game), so both games
 * play exactly the same and read each other's saved games and recordings. This file turns the engine's
 * events into the 3D animations and runs the screens (setup, menu, save/load, recording, replay…).
 */

const E = Engine;
// The 2D game uses pp_* keys; the 3D game keeps its own so the two never overwrite each other's saved game.
const KEY = { save: 'pp3d_save', rec: 'pp3d_rec', full: 'pp3d_full' };
// dice faces that give each total, for test files that set the next dice values (same as 2D)
const FACES: Record<number, [number, number]> = { 1: [1, 0], 2: [1, 1], 3: [2, 1], 4: [2, 2], 5: [3, 2], 6: [3, 3], 12: [0, 0] };

type Roll = { a: number; b: number; v: number };
type RecEvent = { k: 'roll'; a: number; b: number; v: number } | { k: 'next' } | { k: 'answer'; yes: boolean } | { k: 'autoPass'; on: boolean };

interface ActiveAnim {
  kind: 'hop' | 'ladder' | 'snake' | 'return' | 'wiggle' | 'wait';
  playerIndex: number;
  elapsed: number;
  duration: number;
  pathSquares?: number[];
  stepIndex?: number;
  ladderFoot?: number;
  lastRungSound?: number;
  snakeHead?: number;
  swallowSoundPlayed?: boolean;
  fromSquare?: number;
  toSquare?: number;
  done: () => void;
}

const ICON_PAUSE =
  '<svg viewBox="0 0 20 20" width="16" height="16"><rect x="4" y="3" width="4" height="14" rx="1" fill="#ffe4ad"/><rect x="12" y="3" width="4" height="14" rx="1" fill="#ffe4ad"/></svg>';
const ICON_PLAY = '<svg viewBox="0 0 20 20" width="16" height="16"><path d="M5 3 L17 10 L5 17 Z" fill="#ffe4ad"/></svg>';

const stamp = () => {
  const d = new Date();
  const z = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}-${z(d.getHours())}${z(d.getMinutes())}`;
};

class ParamapadhamGame {
  private boardScene: BoardScene;
  private diceTray: DiceTray3D;
  private audio: AudioManager;
  private hud: HudController;

  // engine state (the same object the 2D game saves) and what the 3D board shows
  private g: any = null;
  private gen = 0; // bumps when a new game replaces the current one, so a roll still animating stops
  private players: PlayerState[] = [];

  private busy = false;
  private actor = 0;
  private lastActor = 0;
  private hold = false;
  private holdT: number | undefined;
  private focusTurn = -1;
  private note = '';
  private noteBy = 0;
  private rollVal = '';
  private forced: number[] | null = null;
  private replay = false;
  private R = { paused: false, stop: false };
  private rec: { startedAt: string; start: any; events: RecEvent[] } | null = null;
  private aiT: number | undefined;
  private rulesFrom: string | null = null;
  private infoFrom: string | null = null;
  private filePick: ((d: any) => void) | null = null;

  private paused = false;
  private activeAnim: ActiveAnim | null = null;
  private timer = new THREE.Timer();
  private gamepadWasPressed = false;

  // full screen / back button
  private fullPref = safeLoadSetting(KEY.full, '1') !== '0';
  private backArmed = false;
  private leaving = false;
  private wake: any = null;

  constructor() {
    this.audio = new AudioManager();
    this.boardScene = new BoardScene($('board-canvas') as HTMLCanvasElement);
    this.diceTray = new DiceTray3D($('dice-canvas') as HTMLCanvasElement);
    this.hud = new HudController();

    try {
      this.rec = JSON.parse(safeLoadSetting(KEY.rec, 'null'));
    } catch {
      this.rec = null;
    }

    this.bindUi();
    this.bindAppShell();
    this.soundLabel();
    this.fullLabel();
    this.recLabel();
    this.registerWindowHandle();
    void this.initAssets();
  }

  private async initAssets(): Promise<void> {
    await Promise.all([this.boardScene.coins.loadModel(), this.diceTray.loadModels()]);
    // preview coins on the board behind the setup screen
    this.g = E.newGame(
      this.hud.seatsSt.seats.slice(0, this.hud.seatsSt.count).map((s) => ({ name: s.name, color: s.color, auto: s.auto })),
      {}
    );
    this.buildCoins();
    this.openSetup();
    this.timer.reset();
    requestAnimationFrame(this.loop);
  }

  // ====================================================================== storage
  private save(): void {
    if (this.g) safeSaveSetting(KEY.save, JSON.stringify(this.g));
  }
  private hasSave(): boolean {
    try {
      const s = JSON.parse(safeLoadSetting(KEY.save, 'null'));
      return !!s && !s.over && !E.validate(s);
    } catch {
      return false;
    }
  }

  // ====================================================================== coins on the 3D board
  private buildCoins(): void {
    const g = this.g;
    this.activeAnim = null;
    this.players = g.players.map((q: any, i: number) => ({
      index: i,
      config: { id: q.color, name: q.name, isAI: !!q.auto, palette: PALETTE_BY_ID.get(q.color)! },
      square: q.pos,
    }));
    this.focusTurn = -1;
    this.hold = false;
    window.clearTimeout(this.holdT);
    this.boardScene.coins.rebuildForPlayers(this.players);
    this.layout();
  }

  private layout(): void {
    if (!this.g) return;
    if (!this.busy) this.g.players.forEach((q: any, i: number) => (this.players[i].square = q.pos));
    this.boardScene.coins.layoutAllResting(this.players);
    this.boardScene.coins.setActivePlayer(this.g.over ? -1 : this.busy ? this.actor : this.g.turn);
  }

  private anim(a: Omit<ActiveAnim, 'elapsed' | 'done'>): Promise<void> {
    return new Promise((done) => {
      this.activeAnim = { ...a, elapsed: 0, done };
    });
  }
  private wait(sec: number): Promise<void> {
    return this.anim({ kind: 'wait', playerIndex: -1, duration: sec });
  }

  /** Plays the engine's events with the 3D animations, like the 2D game's play(). */
  private async play(ev: any[], gen: number): Promise<void> {
    for (const e of ev) {
      if (gen !== this.gen) return;
      const i: number = e.p;
      const p = this.players[i];
      const name = this.g.players[i].name;
      if (e.t === 'enter') {
        this.audio.playEnter();
        await this.anim({ kind: 'hop', playerIndex: i, duration: 0.4, fromSquare: 0, pathSquares: [1], stepIndex: 0 });
        p.square = 1;
        this.note = 'Dhayam! Entered the board';
      } else if (e.t === 'hop') {
        await this.anim({ kind: 'hop', playerIndex: i, duration: 0.24, fromSquare: p.square, pathSquares: e.path, stepIndex: 0 });
        p.square = e.path[e.path.length - 1];
      } else if (e.t === 'ladder') {
        await this.wait(0.12);
        this.hud.showBanner(`🪜 ${name} climbs the ladder ${e.from} → ${e.to}!`, 'ladder', 2800);
        const ladder = this.boardScene.ladders.getLadderByFoot(e.from);
        const rungs = ladder ? ladder.rungCount : 6;
        await this.anim({
          kind: 'ladder',
          playerIndex: i,
          duration: Math.max(0.95, Math.min(1.85, rungs * 0.16)),
          ladderFoot: e.from,
          lastRungSound: -1,
        });
        this.audio.play('ladder_complete', 0.85);
        p.square = e.to;
        this.note = `🪜 Ladder! ${e.from} → ${e.to}`;
      } else if (e.t === 'snake') {
        await this.wait(0.12);
        this.hud.showBanner(`🐍 ${name} is swallowed by the snake ${e.from} → ${e.to}!`, 'snake', 3200);
        this.audio.play('snake_hiss', 0.85);
        vibrateLight(35);
        await this.anim({ kind: 'snake', playerIndex: i, duration: 2.35, snakeHead: e.from, swallowSoundPlayed: false });
        p.square = e.to;
        this.note = `🐍 Snake bite! ${e.from} → ${e.to}`;
      } else if (e.t === 'waste') {
        await this.wait(0.15);
        this.audio.playWaste();
        this.hud.showBanner(e.to ? `💨 Round wasted! ${name} goes back to ${e.to}` : `💨 Round wasted! ${name} goes back off the board`, 'snake', 3000);
        await this.anim({ kind: 'wiggle', playerIndex: i, duration: 0.65 });
        if (e.from !== e.to) {
          await this.anim({ kind: 'return', playerIndex: i, duration: 0.8, fromSquare: e.from, toSquare: e.to });
          p.square = e.to;
        } else await this.wait(0.9);
        await this.wait(0.5);
        this.note = `💨 Past 122 — round wasted${e.to ? ', back to ' + e.to : ''}`;
      } else if (e.t === 'finish') {
        this.boardScene.triggerVictoryParticles();
        await this.wait(0.5);
        if (gen !== this.gen) return;
        // celebration card: play waits here (computer players too) until Continue is tapped
        await this.celebrate(i, e.rank);
      }
      if (gen !== this.gen) return;
      this.boardScene.coins.layoutAllResting(this.players);
    }
  }

  // ====================================================================== celebration card
  private celebDone: (() => void) | null = null;
  private celebT: number | undefined;

  /** Celebration card for a player who has just finished: their pawn, name, place, confetti and a tune.
   *  Resolves when Continue is tapped (during a replay it closes by itself after a moment). */
  private celebrate(i: number, rank: number): Promise<void> {
    const q = this.g.players[i];
    const place = Math.max(1, rank || 1);
    $('celebTitle').textContent = place === 1 ? 'Winner!' : 'Finished!';
    const img = $('celebCoin') as HTMLImageElement;
    const shot = this.boardScene.coins.snapshot(i);
    const pal = PALETTE_BY_ID.get(q.color);
    if (shot) {
      img.src = shot;
      img.style.display = '';
      $('celebDot').style.display = 'none';
    } else {
      img.style.display = 'none';
      const dot = $('celebDot');
      dot.style.display = '';
      dot.style.background = `radial-gradient(circle at 35% 30%, #fff8 0, ${pal ? pal.cssColor : '#d4a42a'} 45%, #0006 100%)`;
    }
    $('celebBadge').textContent = ['🥇', '🥈', '🥉'][place - 1] || '🏅';
    $('celebName').textContent = q.name;
    $('celebSub').textContent = `reaches Paramapadham in ${ordinal(place)} place` + (this.g.over ? ' · game over' : '');
    const box = $('confetti');
    box.innerHTML = '';
    const COLS = ['#ffd24a', '#ff5a7a', '#4ac8ff', '#7dff8a', '#c78cff', '#ff9a3c', '#ffffff'];
    for (let k = 0; k < 90; k++) {
      const c = document.createElement('i');
      const w = 6 + Math.random() * 8;
      c.style.cssText =
        `left:${Math.random() * 100}%;width:${w}px;height:${w * 0.5}px;background:${COLS[k % COLS.length]};` +
        `animation-duration:${2.6 + Math.random() * 2.4}s;animation-delay:${-Math.random() * 4}s;` +
        `--dx:${Math.round(Math.random() * 120 - 60)}px;--rot:${Math.round(Math.random() * 720 - 360)}deg`;
      box.appendChild(c);
    }
    this.audio.duckMusic(place === 1 ? 6500 : 4500);
    this.audio.play(place === 1 ? 'celebrate_first' : 'celebrate', 0.95);
    vibrateLight(120);
    this.hud.show('celebO');
    window.setTimeout(() => ($('celebGo') as HTMLButtonElement).focus({ preventScroll: true }), 60);
    return new Promise<void>((res) => {
      this.celebDone = res;
      window.clearTimeout(this.celebT);
      if (this.replay) this.celebT = window.setTimeout(() => this.closeCelebrate(), 2800);
    });
  }

  private closeCelebrate(): void {
    window.clearTimeout(this.celebT);
    this.hud.hide('celebO');
    $('confetti').innerHTML = '';
    const done = this.celebDone;
    this.celebDone = null;
    if (done) done();
  }

  // ====================================================================== turn flow (as the 2D game)
  private testBadge(): void {
    this.hud.setTestBadge(this.forced ? this.forced.length : 0);
  }
  private forcedRoll(): Roll | null {
    if (!this.forced || !this.forced.length) return null;
    const v = this.forced.shift() as number;
    this.testBadge();
    const f = FACES[v] || FACES[2];
    return { a: f[0], b: f[1], v: FACES[v] ? v : 2 };
  }

  private async doRoll(given?: Roll): Promise<boolean> {
    const g = this.g;
    if (!g || this.busy || (this.hold && !given) || !E.canRoll(g)) return false;
    if (this.replay && !given) return false;
    const gen = this.gen;
    this.audio.unlock();
    this.actor = this.noteBy = this.lastActor = g.turn;
    this.busy = true;
    this.note = '';
    this.rollVal = '';
    this.boardScene.clearVictoryParticles();
    this.refresh();
    const r = given || this.forcedRoll() || (E.rollValue() as Roll);
    vibrateLight(18);
    this.audio.play('dice_roll', 0.85, 0.94 + Math.random() * 0.12);
    await new Promise<void>((res) => this.diceTray.startRoll(r.a as 0, r.b as 0, res));
    if (gen !== this.gen) return false;
    this.rollVal = String(r.v);
    const turnBefore = g.turn;
    const ev = E.applyRoll(g, r);
    this.recEv({ k: 'roll', a: r.a, b: r.b, v: r.v });
    if (g.mode === 'total' && g.series) this.note = `${r.v} — roll again`;
    this.refresh();
    await this.play(ev, gen);
    if (gen !== this.gen) return false;
    if (!g.series && g.last && g.last.wasted && !this.note) this.note = '💨 Past 122 — round wasted';
    if (g.series && g.turn === turnBefore) this.audio.play('turn_chime', 0.5, 1.18);
    this.busy = false;
    this.save();
    this.layout();
    this.refresh();
    this.afterStep();
    return true;
  }

  private afterStep(): void {
    if (this.replay || !this.g) return;
    if (this.g.phase === 'ask') return this.hud.showAsk(this.g);
    if (this.g.over) return this.showWin();
    this.aiKick();
  }

  private aiKick(): void {
    window.clearTimeout(this.aiT);
    this.aiT = window.setTimeout(() => {
      const g = this.g;
      if (g && !this.busy && !this.hold && !this.replay && !this.hud.overlayOpen() && g.phase === 'roll' && E.cur(g).auto) void this.doRoll();
    }, 700);
  }

  private showWin(): void {
    this.hud.showWin(this.g);
    this.refresh();
  }

  private canHumanRoll(): boolean {
    const g = this.g;
    return !!g && !this.busy && !this.hold && !this.replay && E.canRoll(g) && !E.cur(g).auto && !this.hud.overlayOpen();
  }

  private message(): string {
    const g = this.g;
    const p = E.cur(g);
    const pre = this.note ? (this.noteBy !== g.turn && !this.busy ? g.players[this.noteBy].name + ': ' : '') + this.note + ' · ' : '';
    if (g.over) return 'Tap ☰ for a new game';
    if (this.busy) return this.note || '';
    if (this.replay) return '▶ Replaying the recording…';
    if (g.phase === 'next') return pre + 'Turn over — tap Next ➜';
    if (g.phase === 'ask') return '';
    if (g.series) return pre + (g.msg || 'Roll again');
    if (p.auto) return pre + 'Computer is rolling…';
    if (p.pos === 0) return pre + 'Roll a 1 (தாயம்) to enter the board';
    if (p.pos >= E.ZONE) return pre + 'Only 1s count now';
    return pre + 'Tap the dice to roll';
  }

  private refresh(): void {
    const g = this.g;
    if (!g) return;
    const ti = this.busy ? this.actor : g.turn;
    if (!this.busy && !g.over && this.players.length && ti !== this.focusTurn) {
      const zoomed = this.boardScene.isFollowing();
      const first = this.focusTurn < 0;
      this.focusTurn = ti;
      // zoomed: stay 2 s on the last coin; auto-pass: ignore taps for 1.5 s so an extra tap can't use the next player's roll
      const holdMs = first || this.replay ? 0 : zoomed ? 2000 : g.autoPass ? 1500 : 0;
      if (holdMs) {
        this.hold = true;
        window.clearTimeout(this.holdT);
        this.holdT = window.setTimeout(() => {
          this.hold = false;
          this.refresh();
          this.aiKick();
        }, holdMs);
      }
      if (!first) this.audio.play('turn_chime', 0.45, 0.96);
    }
    const cp = E.cur(g);
    this.hud.render({
      g,
      disp: this.players.map((p) => p.square),
      busy: this.busy,
      actor: this.actor,
      canRoll: this.canHumanRoll(),
      cpuRolling: !g.over && !this.replay && cp.auto && g.phase === 'roll',
      message: this.message(),
      rollVal: this.rollVal,
    });
    this.boardScene.coins.setActivePlayer(g.over ? -1 : ti);
    this.syncWindowState();
  }

  // ====================================================================== setup / new game
  private openSetup(): void {
    this.hud.openSetup(this.hasSave());
  }

  private startGame(random: boolean): void {
    const c = this.hud.chosen();
    this.stopRecording();
    this.newGameState(random ? E.randomGame(c.seats, { mode: c.mode, autoPass: c.autoPass }) : E.newGame(c.seats, { mode: c.mode, autoPass: c.autoPass }));
    this.forced = null;
    this.testBadge();
    this.hud.hide('setup');
    this.save();
    this.refresh();
    this.audio.play('turn_chime', 0.65);
    if (random) this.hud.toast('🎲 Random start — everyone is somewhere on the board already');
    else this.hud.showBanner(`${this.g.players[0].name}'s turn — roll a 1 to enter!`);
    if (c.record) this.startRecording();
    this.aiKick();
  }

  /** Puts a new engine state on the board (new game, saved game, recording). */
  private newGameState(x: any): void {
    this.gen++;
    if (this.celebDone || this.hud.shown('celebO')) this.closeCelebrate();
    this.busy = false;
    window.clearTimeout(this.aiT);
    this.boardScene.clearVictoryParticles();
    this.g = x;
    this.note = '';
    this.rollVal = '';
    this.audio.unlock();
    this.buildCoins();
  }

  private resume(): void {
    let x: any = null;
    try {
      x = JSON.parse(safeLoadSetting(KEY.save, 'null'));
    } catch {
      x = null;
    }
    if (!x || E.validate(x)) {
      this.hud.toast('The saved game could not be read');
      return;
    }
    this.newGameState(x);
    this.hud.hide('setup');
    this.refresh();
    this.afterStep();
  }

  // ====================================================================== save / load / record / replay (2D file formats)
  private downloadJSON(obj: unknown, name: string): void {
    const blob = new Blob([JSON.stringify(obj, null, 1)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      URL.revokeObjectURL(a.href);
      a.remove();
    }, 1500);
  }
  private chooseFile(cb: (d: any) => void): void {
    this.filePick = cb;
    ($('fileIn') as HTMLInputElement).click();
  }
  private inProgress(): boolean {
    const g = this.g;
    return !!g && !g.over && !this.hud.shown('setup') && g.players.some((p: any) => p.pos > 0);
  }

  private saveToFile(): void {
    if (!this.g) return;
    this.downloadJSON(
      { app: 'paramapadham', type: 'save', version: 1, savedAt: new Date().toISOString(), game: E.clone(this.g) },
      `paramapadham-${stamp()}.json`
    );
    this.hud.toast('Game saved to your Downloads');
  }

  private loadFlow(): void {
    const fromSetup = this.hud.shown('setup');
    this.chooseFile(async (d) => {
      if (!d || d.app !== 'paramapadham') return this.hud.toast('That is not a Paramapadham file');
      if (d.type === 'recording') return this.hud.toast('That file is a recording — use "Play a recording"');
      const x = d.game;
      const err = E.validate(x);
      if (err) return this.hud.toast('Cannot load: ' + err, 4000);
      if (this.inProgress() && !fromSetup && !(await this.hud.confirmBox('Load saved game?', 'This will replace the current game.', 'Load saved game'))) return;
      this.stopRecording(true);
      this.hud.closeOverlays();
      this.newGameState(x);
      this.forced = d.test && Array.isArray(d.test.rolls) ? d.test.rolls.slice() : null;
      this.testBadge();
      this.save();
      this.refresh();
      if (d.test) {
        await this.hud.confirmBox(
          '🧪 ' + d.test.title,
          d.test.expect + (this.forced && this.forced.length ? `\n\nThe dice will show: ${this.forced.join(', ')} (then random).` : ''),
          'Start test',
          null
        );
        this.refresh();
        this.afterStep();
      } else {
        this.hud.toast('Saved game loaded — carry on!');
        this.afterStep();
      }
    });
  }

  private persistRec(): void {
    safeSaveSetting(KEY.rec, this.rec ? JSON.stringify(this.rec) : 'null');
  }
  private recLabel(): void {
    $('mRec').textContent = this.rec ? `⏹ Stop recording & save (${this.rec.events.length} steps)` : '⏺ Start recording';
    $('recDot').classList.toggle('on', !!this.rec && !this.replay);
  }
  private startRecording(): void {
    if (!this.g) return;
    this.rec = { startedAt: new Date().toISOString(), start: E.clone(this.g), events: [] };
    this.persistRec();
    this.recLabel();
    this.hud.toast('⏺ Recording started');
  }
  private stopRecording(silent = false): void {
    if (!this.rec) return;
    const r = this.rec;
    this.rec = null;
    this.persistRec();
    this.recLabel();
    if (!r.events.length) {
      if (!silent) this.hud.toast('Nothing was recorded');
      return;
    }
    this.downloadJSON(
      { app: 'paramapadham', type: 'recording', version: 1, recordedAt: r.startedAt, steps: r.events.length, start: r.start, events: r.events },
      `paramapadham-recording-${stamp()}.json`
    );
    this.hud.toast(`Recording saved to Downloads (${r.events.length} steps)`);
  }
  private recEv(e: RecEvent): void {
    if (!this.rec || this.replay) return;
    this.rec.events.push(e);
    this.persistRec();
    this.recLabel();
    if (this.g.over) setTimeout(() => this.stopRecording(), 1500);
  }

  private setPauseIcon(): void {
    $('rPause').innerHTML = this.R.paused ? ICON_PLAY : ICON_PAUSE;
    $('rPause').setAttribute('aria-label', this.R.paused ? 'Play' : 'Pause');
  }

  private playFlow(): void {
    const fromSetup = this.hud.shown('setup');
    this.chooseFile(async (d) => {
      if (!d || d.app !== 'paramapadham') return this.hud.toast('That is not a Paramapadham file');
      if (d.type !== 'recording' || !Array.isArray(d.events)) return this.hud.toast('That file is a saved game — use "Load saved game"');
      const err = E.validate(d.start);
      if (err) return this.hud.toast('Cannot play: ' + err, 4000);
      if (this.inProgress() && !fromSetup && !(await this.hud.confirmBox('Play the recording?', 'Playing the recording will replace the current game.', 'Play recording')))
        return;
      this.stopRecording(true);
      this.hud.closeOverlays();
      void this.playRecording(d);
    });
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((r) => setTimeout(r, ms));
  }

  private async playRecording(d: any): Promise<void> {
    this.newGameState(d.start);
    this.forced = null;
    this.testBadge();
    this.replay = true;
    this.R.paused = false;
    this.R.stop = false;
    $('shield').classList.add('on');
    $('rbar').classList.add('on');
    document.body.classList.add('replaying');
    this.setPauseIcon();
    this.recLabel();
    this.refresh();
    await this.sleep(900);
    const n = d.events.length;
    let ok = true;
    for (let i = 0; i < n; i++) {
      while (this.R.paused && !this.R.stop) await this.sleep(100);
      if (this.R.stop) break;
      $('rInfo').textContent = `▶ Replay ${i + 1} / ${n}`;
      while (this.hold && !this.R.stop) await this.sleep(50);
      if (!(await this.replayStep(d.events[i]))) {
        ok = false;
        this.hud.toast(`Recording stopped at step ${i + 1}: it does not match the game`, 5000);
        break;
      }
      await this.sleep(500);
    }
    this.replay = false;
    $('shield').classList.remove('on');
    $('rbar').classList.remove('on');
    document.body.classList.remove('replaying');
    this.recLabel();
    this.save();
    this.refresh();
    if (ok && !this.R.stop) {
      this.hud.toast('Replay finished — you can carry on playing from here');
      setTimeout(() => (this.g.over ? this.showWin() : this.afterStep()), 600);
    } else this.afterStep();
  }

  private async replayStep(e: RecEvent): Promise<boolean> {
    const g = this.g;
    if (e.k === 'roll') {
      if (!E.canRoll(g) || !FACES[e.v]) return false;
      return await this.doRoll({ a: e.a, b: e.b, v: e.v });
    }
    if (e.k === 'next') {
      const okk = E.next(g);
      this.note = '';
      this.layout();
      this.refresh();
      return okk;
    }
    if (e.k === 'answer') {
      if (g.phase !== 'ask') return false;
      this.hud.toast(e.yes ? '✔ Carry on playing' : '✖ Game ended', 1400);
      E.answer(g, !!e.yes);
      this.layout();
      this.refresh();
      return true;
    }
    if (e.k === 'autoPass') {
      g.autoPass = !!e.on;
      if (g.autoPass && g.phase === 'next') E.next(g);
      this.hud.toast('Auto-pass ' + (g.autoPass ? 'on' : 'off'), 1200);
      this.layout();
      this.refresh();
      return true;
    }
    return false;
  }

  // ====================================================================== buttons and screens
  private soundLabel(): void {
    const on = !this.audio.isMuted();
    $('soundBtn').textContent = on ? '🔊' : '🔇';
    $('mSound').textContent = (on ? '🔊' : '🔇') + ' Sound: ' + (on ? 'On' : 'Off');
  }
  private toggleSound(): void {
    this.audio.unlock();
    this.audio.toggleMute();
    this.soundLabel();
    if (!this.audio.isMuted()) this.audio.playEnter();
  }
  private toggleZoom(): void {
    const on = !this.boardScene.isFollowing();
    this.boardScene.setFollow(on, this.focusCoinPos() ?? undefined);
    $('zoomBtn').textContent = on ? '🔎' : '🔍';
    $('zoomBtn').classList.toggle('on', on);
  }
  private focusCoinPos(): THREE.Vector3 | null {
    if (!this.g || !this.players.length) return null;
    const i = this.busy ? this.actor : this.hold ? this.lastActor : this.g.turn;
    const coin = this.boardScene.coins.getCoin(i);
    return coin ? coin.root.position.clone() : null;
  }

  private openRules(from: string): void {
    this.rulesFrom = from;
    this.hud.closeOverlays();
    this.hud.show('rules');
  }
  private closeRules(): void {
    this.hud.hide('rules');
    if (this.rulesFrom === 'setup') this.hud.show('setup');
    else this.backToGame();
  }
  private openInfo(id: string, from: string): void {
    this.infoFrom = from;
    this.hud.closeOverlays();
    this.hud.show(id);
  }
  private closeInfo(id: string): void {
    this.hud.hide(id);
    if (this.infoFrom === 'setup') this.hud.show('setup');
    else if (this.infoFrom === 'menu') this.hud.show('menu');
    else this.backToGame();
  }
  private backToGame(): void {
    this.refresh();
    this.aiKick();
  }
  private click(): void {
    this.audio.unlock();
    this.audio.play('ui_click', 0.5);
  }

  private bindUi(): void {
    const on = (id: string, fn: () => void, sound = true) => {
      $(id).addEventListener('click', () => {
        if (sound) this.click();
        fn();
      });
    };
    // header
    on('btn-reset-view', () => {
      if (this.boardScene.isFollowing()) this.toggleZoom();
      else this.boardScene.resetView();
    });
    on('zoomBtn', () => this.toggleZoom());
    on('soundBtn', () => this.toggleSound(), false);
    on('menuBtn', () => {
      this.refresh();
      this.hud.show('menu');
    });
    // dice tray, Next
    $('dice-tray-wrap').addEventListener('click', () => {
      if (this.g && !E.cur(this.g).auto) void this.doRoll();
    });
    on('nextBtn', () => {
      if (this.g && !this.replay && E.next(this.g)) {
        this.recEv({ k: 'next' });
        this.note = '';
        this.save();
        this.layout();
        this.refresh();
        this.aiKick();
      }
    });
    // menu
    on('mClose', () => {
      this.hud.hide('menu');
      this.backToGame();
    });
    on('mAuto', () => {
      const g = this.g;
      if (!g) return;
      g.autoPass = !g.autoPass;
      this.recEv({ k: 'autoPass', on: g.autoPass });
      if (g.autoPass && g.phase === 'next') E.next(g);
      this.save();
      this.layout();
      this.refresh();
    });
    on('mSound', () => this.toggleSound(), false);
    on('mFull', () => this.toggleFull());
    on('mNew', () => {
      this.hud.hide('menu');
      this.openSetup();
    });
    on('mRules', () => this.openRules('menu'));
    on('mPHist', () => this.openInfo('phist', 'menu'));
    on('mHist', () => this.openInfo('hist', 'menu'));
    on('mSave', () => this.saveToFile());
    on('mLoad', () => this.loadFlow());
    on('mRec', () => {
      if (this.rec) this.stopRecording();
      else this.startRecording();
      this.hud.hide('menu');
      this.backToGame();
    });
    on('mPlay', () => this.playFlow());
    on('rulesClose', () => this.closeRules());
    on('phClose', () => this.closeInfo('phist'));
    on('hClose', () => this.closeInfo('hist'));
    // setup
    on('startBtn', () => this.startGame(false));
    on('randBtn', () => this.startGame(true));
    on('resumeBtn', () => this.resume());
    on('loadBtn2', () => this.loadFlow());
    on('playBtn2', () => this.playFlow());
    on('rulesBtn2', () => this.openRules('setup'));
    on('phBtn2', () => this.openInfo('phist', 'setup'));
    // questions and results
    on('askYes', () => {
      this.hud.hide('askO');
      E.answer(this.g, true);
      this.recEv({ k: 'answer', yes: true });
      this.save();
      this.layout();
      this.refresh();
      this.afterStep();
    });
    on('askNo', () => {
      this.hud.hide('askO');
      E.answer(this.g, false);
      this.recEv({ k: 'answer', yes: false });
      this.save();
      this.refresh();
      this.showWin();
    });
    on('winNew', () => {
      this.hud.hide('winO');
      this.openSetup();
    });
    on('winClose', () => this.hud.hide('winO'));
    on('celebGo', () => {
      this.audio.unlock();
      this.closeCelebrate();
    }, false);
    // replay bar
    on('rPause', () => {
      this.R.paused = !this.R.paused;
      this.setPauseIcon();
    });
    on('rStop', () => {
      this.R.stop = true;
      this.R.paused = false;
      this.hud.toast('Replay stopped — the game stays at this point');
    });
    // file picker
    ($('fileIn') as HTMLInputElement).onchange = (e) => {
      const input = e.target as HTMLInputElement;
      const f = input.files?.[0];
      input.value = '';
      if (!f || !this.filePick) return;
      const cb = this.filePick;
      const r = new FileReader();
      r.onload = () => {
        let d = null;
        try {
          d = JSON.parse(String(r.result));
        } catch {
          d = null;
        }
        cb(d);
      };
      r.readAsText(f);
    };

    // keyboard: Space / Enter roll, R resets the camera
    window.addEventListener('keydown', (e) => {
      const tag = (document.activeElement as HTMLElement | null)?.tagName || '';
      if (/INPUT|TEXTAREA|SELECT|BUTTON/.test(tag) || this.hud.overlayOpen() || !this.g) return;
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        if (!E.cur(this.g).auto) void this.doRoll();
      } else if (e.code === 'KeyR') {
        this.boardScene.resetView();
      }
    });
    window.addEventListener('resize', () => {
      this.boardScene.resize();
      this.diceTray.resize();
    });
    window.addEventListener('pointerdown', () => this.audio.unlock(), { passive: true });
  }

  // ====================================================================== full screen, keep awake, phone back button (as 2D)
  private fsEl(): Element | null {
    return document.fullscreenElement || (document as any).webkitFullscreenElement || null;
  }
  private fsAvail(): boolean {
    const d = document.documentElement as any;
    return !!(d.requestFullscreen || d.webkitRequestFullscreen);
  }
  private enterFull(): Promise<void> {
    const d = document.documentElement as any;
    const f = d.requestFullscreen || d.webkitRequestFullscreen;
    if (!f) return Promise.reject();
    try {
      return Promise.resolve(f.call(d, { navigationUI: 'hide' }));
    } catch (e) {
      return Promise.reject(e);
    }
  }
  private exitFull(): void {
    const f = document.exitFullscreen || (document as any).webkitExitFullscreen;
    if (f && this.fsEl()) f.call(document);
  }
  private fullLabel(): void {
    $('mFull').textContent = '⛶ Full screen: ' + (this.fullPref ? 'On' : 'Off');
  }
  private toggleFull(): void {
    this.fullPref = !this.fullPref;
    if (this.fullPref) {
      if (!this.fsAvail()) this.hud.toast('This browser cannot go full screen');
      else this.enterFull().catch(() => {});
    } else {
      this.exitFull();
      this.hud.toast('Full screen off');
    }
    safeSaveSetting(KEY.full, this.fullPref ? '1' : '0');
    this.fullLabel();
  }
  private keepAwake(): void {
    try {
      const nav = navigator as any;
      if ('wakeLock' in nav && document.visibilityState === 'visible' && !this.wake)
        nav.wakeLock
          .request('screen')
          .then((w: any) => {
            this.wake = w;
            w.addEventListener('release', () => (this.wake = null));
          })
          .catch(() => {});
    } catch {
      // not supported
    }
  }
  private armBack(): void {
    if (!this.backArmed && !this.leaving && !this.hud.shown('exitO')) {
      try {
        history.pushState({ pp3d: 1 }, '');
        this.backArmed = true;
      } catch {
        // ignore
      }
    }
  }

  private bindAppShell(): void {
    ['fullscreenchange', 'webkitfullscreenchange'].forEach((ev) =>
      document.addEventListener(ev, () => {
        this.fullLabel();
        setTimeout(() => {
          this.boardScene.resize();
          this.diceTray.resize();
        }, 120);
      })
    );
    // browsers allow full screen only after a tap, so it is (re-)entered on a tap
    document.addEventListener(
      'pointerdown',
      (e) => {
        if (!this.fullPref || this.fsEl() || !this.fsAvail() || this.leaving) return;
        // going full screen uses up the tap, and the file picker needs it, so skip it on the file buttons
        const t = e.target as Element | null;
        if (t && t.closest && t.closest('#loadBtn2,#mLoad,#playBtn2,#mPlay')) return;
        this.enterFull().catch(() => {});
      },
      true
    );
    document.addEventListener('visibilitychange', () => this.keepAwake());
    document.addEventListener('pointerdown', () => this.keepAwake(), { once: true });

    document.addEventListener('pointerdown', () => this.armBack(), true);
    const shown = (id: string) => this.hud.shown(id);
    window.addEventListener('popstate', () => {
      this.backArmed = false;
      if (this.leaving || shown('exitO')) return; // second back while asking: let the app close
      if (shown('pickO')) {
        this.hud.hide('pickO');
        return this.armBack();
      }
      if (shown('askO')) return this.armBack(); // a question must be answered with the buttons
      if (shown('celebO')) {
        this.closeCelebrate();
        return this.armBack();
      }
      if (shown('confO')) {
        ($('confNo').style.display !== 'none' ? $('confNo') : $('confOk')).click();
        return this.armBack();
      }
      if (shown('phist')) {
        this.closeInfo('phist');
        return this.armBack();
      }
      if (shown('hist')) {
        this.closeInfo('hist');
        return this.armBack();
      }
      if (this.replay && !this.R.paused) {
        this.R.paused = true;
        this.setPauseIcon();
      }
      if (shown('rules')) {
        this.closeRules();
        return this.armBack();
      }
      const top = ['winO', 'menu'].find(shown);
      if (top) {
        this.hud.hide(top);
        this.backToGame();
        return this.armBack();
      }
      if (shown('setup') && this.g && !this.g.over && this.g.players.some((p: any) => p.pos > 0)) {
        this.hud.hide('setup');
        this.backToGame();
        return this.armBack();
      }
      this.hud.closeOverlays();
      this.hud.show('exitO'); // not re-armed: pressing back again leaves
    });
    $('exStay').onclick = () => {
      this.hud.hide('exitO');
      if (this.g && !this.g.over && this.g.players.some((p: any) => p.pos > 0)) this.backToGame();
      else this.openSetup();
      this.armBack();
    };
    $('exLeave').onclick = () => {
      this.save();
      this.leaving = true;
      this.hud.hide('exitO');
      if (this.fsEl()) this.exitFull();
      try {
        window.close();
      } catch {
        // ignore
      }
      this.hud.show('byeO');
    };
    $('byeO').onclick = () => {
      this.leaving = false;
      this.hud.hide('byeO');
      if (!this.g || this.g.over) this.openSetup();
      this.armBack();
    };
  }

  // ====================================================================== animation loop
  private stepSimulation(dt: number): void {
    this.pollGamepad();
    const a = this.activeAnim;
    if (!a) return;
    a.elapsed += dt;
    const finish = () => {
      this.activeAnim = null;
      a.done();
    };
    if (a.kind === 'wait') {
      if (a.elapsed >= a.duration) finish();
      return;
    }
    const coin = this.boardScene.coins.getCoin(a.playerIndex);
    if (!coin) return finish();

    if (a.kind === 'hop' && a.pathSquares) {
      const stepIdx = a.stepIndex ?? 0;
      const fromSq = stepIdx === 0 ? a.fromSquare ?? 0 : a.pathSquares[stepIdx - 1];
      const toSq = a.pathSquares[stepIdx];
      const t = Math.min(1, a.elapsed / a.duration);
      coin.root.position.copy(this.boardScene.coins.getSquareHopPos(fromSq, toSq, t, this.players, a.playerIndex));
      if (t >= 1) {
        this.audio.play('coin_hop', 0.65, 0.96 + Math.min(stepIdx, 12) * 0.04);
        if (stepIdx + 1 < a.pathSquares.length) {
          a.stepIndex = stepIdx + 1;
          a.elapsed = 0;
          a.duration = 0.24;
        } else finish();
      }
    } else if (a.kind === 'ladder' && a.ladderFoot !== undefined) {
      const t = Math.min(1, a.elapsed / a.duration);
      coin.root.position.copy(this.boardScene.ladders.getClimbPoint(a.ladderFoot, t));
      const ladder = this.boardScene.ladders.getLadderByFoot(a.ladderFoot);
      const rungs = ladder ? ladder.rungCount : 6;
      const rungIdx = Math.floor(t * rungs);
      if (rungIdx !== a.lastRungSound && rungIdx < rungs) {
        a.lastRungSound = rungIdx;
        this.audio.play('ladder_step', 0.62, 0.92 + (rungIdx / Math.max(1, rungs)) * 0.35);
      }
      if (t >= 1) finish();
    } else if (a.kind === 'snake' && a.snakeHead !== undefined) {
      const totalT = Math.min(1, a.elapsed / a.duration);
      const headPos = this.boardScene.snakes.getSpinePoint(a.snakeHead, 0);
      const tailPos = this.boardScene.snakes.getSpinePoint(a.snakeHead, 1);
      if (totalT < 0.24) {
        // the serpent opens its jaws; the coin is pulled into the mouth and shrinks
        const u = totalT / 0.24;
        this.boardScene.snakes.setSwallowState(a.snakeHead, 0.0, u * 0.45, Math.sin(u * Math.PI * 0.85));
        coin.root.visible = true;
        coin.root.position.lerp(headPos, Math.min(1, u * 1.4));
        coin.model.scale.setScalar(coin.baseScale * Math.max(0.08, 1 - u * 0.92));
      } else if (totalT < 0.88) {
        // a bulge slides from head to tail
        if (!a.swallowSoundPlayed) {
          a.swallowSoundPlayed = true;
          this.audio.play('snake_swallow', 0.88);
        }
        coin.root.visible = false;
        const u = (totalT - 0.24) / (0.88 - 0.24);
        this.boardScene.snakes.setSwallowState(a.snakeHead, u * u * (3 - 2 * u), 1.0, Math.max(0, 1 - u * 5.0));
      } else {
        // the coin pops out at the tail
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
        finish();
      }
    } else if (a.kind === 'wiggle') {
      const t = Math.min(1, a.elapsed / a.duration);
      coin.model.rotation.z = Math.sin(t * Math.PI * 5) * 0.32 * (1 - t);
      if (t >= 1) {
        coin.model.rotation.z = 0;
        finish();
      }
    } else if (a.kind === 'return') {
      const t = Math.min(1, a.elapsed / a.duration);
      const e = t * t * (3 - 2 * t);
      const pos = this.boardScene.coins.getSquareHopPos(a.fromSquare ?? 1, a.toSquare ?? 0, e, this.players, a.playerIndex);
      pos.y += Math.sin(t * Math.PI) * 0.9;
      coin.root.position.copy(pos);
      coin.model.rotation.y = -t * Math.PI * 4;
      if (t >= 1) {
        coin.model.rotation.y = 0;
        finish();
      }
    }
  }

  private pollGamepad(): void {
    if (!this.g || !navigator.getGamepads) return;
    let pressed = false;
    for (const pad of navigator.getGamepads()) {
      if (pad && pad.buttons[0]?.pressed) {
        pressed = true;
        break;
      }
    }
    if (pressed && !this.gamepadWasPressed && !this.hud.overlayOpen() && !E.cur(this.g).auto) void this.doRoll();
    this.gamepadWasPressed = pressed;
  }

  private syncWindowState(): void {
    if (!window.game || !this.g) return;
    const g = this.g;
    const screen: ScreenMode = this.hud.shown('setup') ? 'title' : g.over ? 'gameover' : 'playing';
    const kind = this.activeAnim?.kind;
    const phase: TurnPhase = this.busy
      ? kind === 'snake'
        ? 'swallowing'
        : kind === 'ladder'
        ? 'climbing'
        : kind === 'return'
        ? 'returning'
        : kind
        ? 'moving'
        : 'rolling'
      : g.over
      ? 'victory'
      : g.phase === 'next'
      ? 'next'
      : g.phase === 'ask'
      ? 'ask'
      : E.cur(g).auto
      ? 'ai_thinking'
      : 'idle';
    const first = g.players.find((q: any) => q.rank === 1);
    window.game.state = {
      screen,
      phase,
      score: g.players[0]?.pos ?? 0,
      lives: 1,
      currentPlayer: g.turn,
      players: g.players.map((q: any, i: number) => ({
        name: q.name,
        color: q.color,
        square: this.players[i]?.square ?? q.pos,
        isAI: !!q.auto,
        finishedRank: q.rank ?? null,
      })),
      lastRoll: this.rollVal ? Number(this.rollVal) : null,
      winner: first ? first.name : null,
      mode: g.mode,
      autoPass: g.autoPass,
      busy: this.busy,
      over: g.over,
    };
  }

  private registerWindowHandle(): void {
    window.game = {
      state: { screen: 'title', phase: 'idle', score: 0, lives: 1, currentPlayer: 0, players: [], lastRoll: null, winner: null },
      sim: (seconds: number) => {
        const dt = 1 / 60;
        const steps = Math.max(1, Math.round(seconds / dt));
        for (let i = 0; i < steps; i++) {
          this.stepSimulation(dt);
          this.diceTray.update(dt);
        }
        this.syncWindowState();
      },
      pause: () => {
        this.paused = true;
      },
      resume: () => {
        this.paused = false;
      },
      rollDice: (d1?: 0 | 1 | 2 | 3, d2?: 0 | 1 | 2 | 3) => {
        if (d1 === undefined || d2 === undefined) {
          void this.doRoll();
          return;
        }
        const v = d1 + d2 === 0 ? 12 : d1 + d2;
        void this.doRoll({ a: d1, b: d2, v });
      },
      teleportPlayer: (playerIndex: number, square: number) => {
        const q = this.g?.players[playerIndex];
        if (!q || this.busy) return;
        q.pos = Math.max(0, Math.min(132, square));
        this.layout();
        this.refresh();
      },
      engine: () => this.g,
    } as any;
  }

  private loop = (time: number): void => {
    requestAnimationFrame(this.loop);
    this.timer.update(time);
    const dt = Math.min(this.timer.getDelta(), 0.05);
    if (!this.paused) this.stepSimulation(dt);
    if (this.boardScene.isFollowing()) {
      const f = this.focusCoinPos();
      if (f) this.boardScene.setFocus(f);
    }
    this.boardScene.update(dt);
    this.diceTray.update(dt);
  };
}

// Wait for the bundled Spectral fonts (with a short fallback) before starting
document.fonts?.ready?.catch(() => {}).finally(() => {
  new ParamapadhamGame();
});
