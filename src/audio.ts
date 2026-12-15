import { safeLoadSetting, safeSaveSetting } from './platform';

export type SfxName =
  | 'dice_roll'
  | 'coin_hop'
  | 'ladder_step'
  | 'ladder_complete'
  | 'snake_hiss'
  | 'snake_swallow'
  | 'win_fanfare'
  | 'turn_chime'
  | 'ui_click'
  | 'celebrate'
  | 'celebrate_first';

const SFX_FILES: Record<SfxName, string> = {
  dice_roll: 'assets/audio/dice_roll.wav',
  coin_hop: 'assets/audio/coin_hop.wav',
  ladder_step: 'assets/audio/ladder_step.wav',
  ladder_complete: 'assets/audio/ladder_complete.wav',
  snake_hiss: 'assets/audio/snake_hiss.wav',
  snake_swallow: 'assets/audio/snake_swallow.wav',
  win_fanfare: 'assets/audio/win_fanfare.wav',
  turn_chime: 'assets/audio/turn_chime.wav',
  ui_click: 'assets/audio/ui_click.wav',
  celebrate: 'assets/audio/celebrate.mp3',
  celebrate_first: 'assets/audio/celebrate_first.mp3',
};

export class AudioManager {
  private ctx: AudioContext | null = null;
  private buffers = new Map<SfxName, AudioBuffer>();
  private bgmEl: HTMLAudioElement | null = null;
  private muted: boolean;
  private unlocked = false;
  private loadingStarted = false;

  constructor() {
    this.muted = safeLoadSetting('paramapadham_muted', '0') === '1';
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public unlock(): void {
    if (this.unlocked) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      if (!this.muted && this.bgmEl && this.bgmEl.paused) {
        void this.bgmEl.play().catch(() => {});
      }
      return;
    }

    this.unlocked = true;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (AudioCtx) {
      this.ctx = new AudioCtx();
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
    }

    if (!this.loadingStarted) {
      this.loadingStarted = true;
      void this.preloadAllSfx();
    }

    // Looping traditional Indian ambient background music
    if (!this.bgmEl) {
      this.bgmEl = new Audio('assets/audio/temple_bgm.mp3');
      this.bgmEl.loop = true;
      this.bgmEl.volume = 0.24;
    }
    if (!this.muted) {
      void this.bgmEl.play().catch(() => {});
    }
  }

  private async preloadAllSfx(): Promise<void> {
    if (!this.ctx) return;
    const entries = Object.entries(SFX_FILES) as [SfxName, string][];
    await Promise.all(
      entries.map(async ([name, url]) => {
        try {
          const res = await fetch(url);
          if (!res.ok) return;
          const arr = await res.arrayBuffer();
          if (!this.ctx) return;
          const decoded = await this.ctx.decodeAudioData(arr);
          this.buffers.set(name, decoded);
        } catch {
          // Ignore individual audio decode failure
        }
      })
    );
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    safeSaveSetting('paramapadham_muted', this.muted ? '1' : '0');
    if (this.bgmEl) {
      if (this.muted) {
        this.bgmEl.pause();
      } else if (this.unlocked) {
        void this.bgmEl.play().catch(() => {});
      }
    }
    return this.muted;
  }

  /** Lowers the background music for a while (so a celebration tune can be heard), then brings it back. */
  public duckMusic(ms: number): void {
    const el = this.bgmEl;
    if (!el) return;
    el.volume = 0.05;
    window.clearTimeout(this.duckTimer);
    this.duckTimer = window.setTimeout(() => {
      el.volume = 0.24;
    }, ms);
  }
  private duckTimer = 0;

  public play(name: SfxName, volume = 0.78, playbackRate = 1.0): void {
    if (this.muted || !this.unlocked || !this.ctx) return;
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    const buf = this.buffers.get(name);
    if (!buf) return;
    try {
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = playbackRate;
      const gain = this.ctx.createGain();
      gain.gain.value = volume;
      src.connect(gain);
      gain.connect(this.ctx.destination);
      src.start(0);
    } catch {
      // Ignore playback race conditions
    }
  }

  // ---- Synthesised sounds ported from the 2D game ----

  /** The comical "round wasted" sound for kids: a falling slide whistle, two boings and a raspberry (as in 2D). */
  public playWaste(): void {
    const a = this.synthCtx();
    if (!a) return;
    const t = a.currentTime;
    {
      const o = a.createOscillator(), gn = a.createGain(), lfo = a.createOscillator(), lg = a.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(1900, t);
      o.frequency.exponentialRampToValueAtTime(260, t + 0.75);
      lfo.frequency.value = 9; lg.gain.value = 25; lfo.connect(lg); lg.connect(o.frequency);
      gn.gain.setValueAtTime(0, t); gn.gain.linearRampToValueAtTime(0.22, t + 0.03); gn.gain.setValueAtTime(0.22, t + 0.6); gn.gain.exponentialRampToValueAtTime(0.001, t + 0.8);
      o.connect(gn); gn.connect(a.destination); o.start(t); o.stop(t + 0.85); lfo.start(t); lfo.stop(t + 0.85);
    }
    [0.9, 1.15].forEach((d, i) => {
      const o = a.createOscillator(), gn = a.createGain(), f = i ? 300 : 380;
      o.type = 'sine';
      o.frequency.setValueAtTime(f * 0.6, t + d); o.frequency.exponentialRampToValueAtTime(f * 1.6, t + d + 0.06); o.frequency.exponentialRampToValueAtTime(f * 0.8, t + d + 0.22);
      gn.gain.setValueAtTime(0.28, t + d); gn.gain.exponentialRampToValueAtTime(0.001, t + d + 0.25);
      o.connect(gn); gn.connect(a.destination); o.start(t + d); o.stop(t + d + 0.3);
    });
    {
      const d = 1.45, o = a.createOscillator(), lp = a.createBiquadFilter(), gn = a.createGain(), lfo = a.createOscillator(), lg = a.createGain();
      o.type = 'sawtooth'; o.frequency.value = 95; lfo.type = 'square'; lfo.frequency.value = 28; lg.gain.value = 30; lfo.connect(lg); lg.connect(o.frequency);
      lp.type = 'lowpass'; lp.frequency.value = 900;
      gn.gain.setValueAtTime(0, t + d); gn.gain.linearRampToValueAtTime(0.2, t + d + 0.03); gn.gain.exponentialRampToValueAtTime(0.001, t + d + 0.5);
      o.connect(lp); lp.connect(gn); gn.connect(a.destination); o.start(t + d); o.stop(t + d + 0.55); lfo.start(t + d); lfo.stop(t + d + 0.55);
    }
  }

  /** A short brass clink when a coin enters the board with a 1 (Dhayam). */
  public playEnter(): void {
    const a = this.synthCtx();
    if (!a) return;
    const t = a.currentTime;
    [[0, 1700, 0.9], [0.12, 2300, 0.7]].forEach(([dt, base, amp]) => {
      const out = a.createGain(); out.gain.value = 0.22 * amp; out.connect(a.destination);
      [1, 2.41, 3.98, 5.85].forEach((r, i) => {
        const o = a.createOscillator(), gn = a.createGain(), d = 0.5 - i * 0.08;
        o.type = 'sine'; o.frequency.value = base * r;
        gn.gain.setValueAtTime(0, t + dt); gn.gain.linearRampToValueAtTime(1 / (i + 1.2), t + dt + 0.002); gn.gain.exponentialRampToValueAtTime(0.0008, t + dt + d);
        o.connect(gn); gn.connect(out); o.start(t + dt); o.stop(t + dt + d + 0.05);
      });
    });
  }

  private synthCtx(): AudioContext | null {
    if (this.muted || !this.unlocked || !this.ctx) return null;
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    return this.ctx;
  }
}
