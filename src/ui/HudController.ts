import { LADDERS, PLAYER_PALETTES, SNAKES } from '../boardData';
import { PlayerConfig, PlayerState } from '../types';

export interface HudCallbacks {
  onStartGame: (configs: PlayerConfig[]) => void;
  onRollRequested: () => void;
  onResetView: () => void;
  onToggleAudio: () => boolean;
  onContinuePlaying: () => void;
  onOpenNewGame: () => void;
  onUiClick: () => void;
}

export class HudController {
  private callbacks: HudCallbacks;

  // Setup state (defaults to 2 players: Red Human vs Blue AI)
  private selectedCount = 2;
  private slotIsAI: boolean[] = [false, true, true, true, true, true];

  // DOM refs
  private playersGrid = document.getElementById('players-grid')!;
  private rollsTitle = document.getElementById('rolls-title')!;
  private rollsStatus = document.getElementById('rolls-status')!;
  private rollChips = document.getElementById('roll-chips')!;
  private diceTrayWrap = document.getElementById('dice-tray-wrap')!;
  private diceTotalBadge = document.getElementById('dice-total-badge')!;
  private dicePrompt = document.getElementById('dice-prompt')!;
  private turnSwatch = document.getElementById('turn-swatch')!;
  private turnPlayerTitle = document.getElementById('turn-player-title')!;
  private turnDetail = document.getElementById('turn-detail')!;
  private eventBanner = document.getElementById('event-banner')!;

  private setupModal = document.getElementById('setup-modal')!;
  private countSelector = document.getElementById('player-count-selector')!;
  private setupPlayersList = document.getElementById('setup-players-list')!;
  private rulesModal = document.getElementById('rules-modal')!;
  private victoryModal = document.getElementById('victory-modal')!;
  private victoryTitle = document.getElementById('victory-title')!;
  private victoryDesc = document.getElementById('victory-desc')!;
  private btnContinuePlay = document.getElementById('btn-continue-play')!;
  private btnAudio = document.getElementById('btn-audio')!;

  private bannerTimer: number | null = null;
  private isCoarsePointer = window.matchMedia?.('(pointer: coarse)').matches ?? false;

  constructor(callbacks: HudCallbacks, initialMuted: boolean) {
    this.callbacks = callbacks;
    this.updateAudioButton(initialMuted);
    this.populateRulesMappings();
    this.renderSetupControls();
    this.bindEvents();
  }

  private bindEvents(): void {
    document.getElementById('btn-reset-view')?.addEventListener('click', () => {
      this.callbacks.onUiClick();
      this.callbacks.onResetView();
    });

    document.getElementById('btn-rules')?.addEventListener('click', () => {
      this.callbacks.onUiClick();
      this.rulesModal.classList.remove('hidden');
    });

    document.getElementById('btn-setup-rules')?.addEventListener('click', () => {
      this.callbacks.onUiClick();
      this.rulesModal.classList.remove('hidden');
    });

    document.getElementById('btn-close-rules')?.addEventListener('click', () => {
      this.callbacks.onUiClick();
      this.rulesModal.classList.add('hidden');
    });

    this.btnAudio.addEventListener('click', () => {
      const muted = this.callbacks.onToggleAudio();
      this.updateAudioButton(muted);
    });

    document.getElementById('btn-new-game')?.addEventListener('click', () => {
      this.callbacks.onUiClick();
      this.callbacks.onOpenNewGame();
      this.showSetupModal();
    });

    document.getElementById('btn-start-game')?.addEventListener('click', () => {
      this.callbacks.onUiClick();
      this.hideSetupModal();
      this.callbacks.onStartGame(this.buildSelectedConfigs());
    });

    document.getElementById('btn-play-again')?.addEventListener('click', () => {
      this.callbacks.onUiClick();
      this.victoryModal.classList.add('hidden');
      this.showSetupModal();
    });

    this.btnContinuePlay.addEventListener('click', () => {
      this.callbacks.onUiClick();
      this.victoryModal.classList.add('hidden');
      this.callbacks.onContinuePlaying();
    });

    this.diceTrayWrap.addEventListener('click', () => {
      this.callbacks.onRollRequested();
    });

    this.diceTrayWrap.addEventListener('keydown', (e) => {
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        this.callbacks.onRollRequested();
      }
    });
  }

  public updateAudioButton(muted: boolean): void {
    this.btnAudio.textContent = muted ? 'Sound Off' : 'Sound On';
  }

  private populateRulesMappings(): void {
    const snakesEl = document.getElementById('rules-snakes-grid');
    if (snakesEl) {
      snakesEl.innerHTML = SNAKES.map(
        (s) => `<div>🐍 <strong>${s.head}</strong> &rarr; ${s.tail}</div>`
      ).join('');
    }
    const laddersEl = document.getElementById('rules-ladders-grid');
    if (laddersEl) {
      laddersEl.innerHTML = LADDERS.map(
        (l) => `<div>🪜 <strong>${l.foot}</strong> &rarr; ${l.top}</div>`
      ).join('');
    }
  }

  private renderSetupControls(): void {
    this.countSelector.innerHTML = '';
    for (let n = 2; n <= 6; n++) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `count-pill ${n === this.selectedCount ? 'selected' : ''}`;
      btn.textContent = `${n}P`;
      btn.addEventListener('click', () => {
        this.callbacks.onUiClick();
        this.selectedCount = n;
        this.renderSetupControls();
      });
      this.countSelector.appendChild(btn);
    }

    this.setupPlayersList.innerHTML = '';
    for (let i = 0; i < this.selectedCount; i++) {
      const pal = PLAYER_PALETTES[i];
      const slot = document.createElement('div');
      slot.className = 'setup-slot';

      const left = document.createElement('div');
      left.className = 'setup-slot-left';

      const sw = document.createElement('span');
      sw.className = 'coin-swatch';
      sw.style.background = pal.cssColor;
      left.appendChild(sw);

      const lbl = document.createElement('span');
      lbl.textContent = pal.name;
      left.appendChild(lbl);

      const toggle = document.createElement('button');
      toggle.type = 'button';
      const isAI = i === 0 ? false : this.slotIsAI[i];
      toggle.className = `role-toggle ${isAI ? 'ai' : ''}`;
      toggle.textContent = i === 0 ? 'Human' : isAI ? 'AI Bot' : 'Human';
      if (i > 0) {
        toggle.addEventListener('click', () => {
          this.callbacks.onUiClick();
          this.slotIsAI[i] = !this.slotIsAI[i];
          this.renderSetupControls();
        });
      }

      slot.appendChild(left);
      slot.appendChild(toggle);
      this.setupPlayersList.appendChild(slot);
    }
  }

  public buildSelectedConfigs(): PlayerConfig[] {
    const list: PlayerConfig[] = [];
    for (let i = 0; i < this.selectedCount; i++) {
      const pal = PLAYER_PALETTES[i];
      list.push({
        id: pal.id,
        name: pal.name,
        isAI: i === 0 ? false : this.slotIsAI[i],
        palette: pal,
      });
    }
    return list;
  }

  public showSetupModal(): void {
    document.body.classList.add('title-open');
    this.setupModal.classList.remove('hidden');
  }

  public hideSetupModal(): void {
    document.body.classList.remove('title-open');
    this.setupModal.classList.add('hidden');
  }

  public showVictoryModal(winnerName: string, rank: number, canContinue: boolean): void {
    const ordinal = rank === 1 ? '1st Place' : rank === 2 ? '2nd Place' : `${rank}th Place`;
    this.victoryTitle.textContent = `${winnerName} Wins!`;
    this.victoryDesc.textContent = `${winnerName} reached Square 132 — Paramapadham (${ordinal})!`;
    this.btnContinuePlay.style.display = canContinue ? 'inline-flex' : 'none';
    this.victoryModal.classList.remove('hidden');
  }

  public showBanner(text: string, variant: 'default' | 'snake' | 'ladder' = 'default', durationMs = 2600): void {
    this.eventBanner.textContent = text;
    this.eventBanner.className = `visible ${variant === 'default' ? '' : variant}`;
    if (this.bannerTimer !== null) {
      window.clearTimeout(this.bannerTimer);
    }
    this.bannerTimer = window.setTimeout(() => {
      this.eventBanner.classList.remove('visible');
      this.bannerTimer = null;
    }, durationMs);
  }

  public renderHud(
    players: PlayerState[],
    activeIndex: number,
    canHumanRoll: boolean,
    statusText: string,
    diceTotal: number | null,
    rollsStatusText: string
  ): void {
    // 1. Player cards
    this.playersGrid.innerHTML = '';
    for (const p of players) {
      const card = document.createElement('div');
      card.className = 'player-card';
      if (p.index === activeIndex && p.finishedRank === null) card.classList.add('active');
      if (p.finishedRank !== null) card.classList.add('finished');

      const sw = document.createElement('span');
      sw.className = 'coin-swatch';
      sw.style.background = p.config.palette.cssColor;
      card.appendChild(sw);

      const meta = document.createElement('div');
      meta.className = 'player-meta';

      const nameRow = document.createElement('div');
      nameRow.className = 'player-name-row';
      nameRow.textContent = p.config.name;
      if (p.config.isAI) {
        const tag = document.createElement('span');
        tag.className = 'ai-tag';
        tag.textContent = 'AI';
        nameRow.appendChild(tag);
      }

      const pos = document.createElement('div');
      pos.className = 'player-pos';
      if (p.finishedRank !== null) {
        pos.textContent = `🏆 #${p.finishedRank} (132)`;
      } else if (p.square === 0) {
        pos.textContent = 'Needs 1';
      } else {
        pos.textContent = `Square ${p.square}`;
      }

      meta.appendChild(nameRow);
      meta.appendChild(pos);
      card.appendChild(meta);
      this.playersGrid.appendChild(card);
    }

    // 2. Active Player Roll Chips & Velvet Tint
    const active = players[activeIndex];
    if (!active) return;

    this.rollsTitle.textContent = `${active.config.name}'s rolls`;
    this.rollsStatus.textContent = rollsStatusText;
    this.rollChips.innerHTML = '';
    for (const r of active.rollsThisTurn) {
      const chip = document.createElement('span');
      chip.className = `roll-chip ${r.bonus ? 'bonus' : ''} ${!r.used ? 'unused' : ''}`;
      chip.textContent = String(r.value);
      this.rollChips.appendChild(chip);
    }

    // Velvet accent matches the active player's coin jewel color (like reference!)
    this.diceTrayWrap.style.setProperty('--velvet-accent', active.config.palette.velvetHex);
    this.diceTrayWrap.classList.toggle('disabled', !canHumanRoll);
    this.diceTotalBadge.textContent = diceTotal !== null ? String(diceTotal) : '';

    const rollVerb = this.isCoarsePointer ? 'Tap the dice to roll' : 'Click dice or press Space';
    if (active.config.isAI) {
      this.dicePrompt.textContent = `${active.config.name} (AI) is playing...`;
    } else if (canHumanRoll) {
      this.dicePrompt.textContent = active.rollsThisTurn.length > 0 ? 'Roll again — tap the dice!' : rollVerb;
    } else {
      this.dicePrompt.textContent = rollsStatusText;
    }

    this.turnSwatch.style.background = active.config.palette.cssColor;
    this.turnPlayerTitle.textContent = active.config.isAI
      ? `${active.config.name} (AI)`
      : active.config.name;
    this.turnDetail.textContent = statusText;
  }
}
