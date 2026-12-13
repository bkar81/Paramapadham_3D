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
  | 'ui_click';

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
}
