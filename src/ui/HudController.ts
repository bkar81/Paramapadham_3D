import Engine from '../engine.js';
import { PALETTE_BY_ID, PLAYER_PALETTES } from '../boardData';
import { safeLoadSetting, safeSaveSetting } from '../platform';

const E = Engine;
export const $ = (id: string) => document.getElementById(id) as HTMLElement;
export const esc = (s: unknown) =>
  String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] as string));
export const ordinal = (n: number) => n + (({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n] || 'th');

/** The computer player's icon, the same picture as in the 2D game. */
export const BOT = '<img class="bot" src="assets/images/robot.svg" alt="computer">';

export const NAMES: Record<string, string> = Object.fromEntries(PLAYER_PALETTES.map((p) => [p.id, p.name]));
const cssOf = (color: string) => PALETTE_BY_ID.get(color)?.cssColor ?? '#c8a050';
/** A round jewel swatch for a pawn colour (stands in for the 2D game's coin picture). */
export const gem = (color: string, cls = 'gem') => `<span class="${cls}" style="--gem:${cssOf(color)}"></span>`;

export interface Seat {
  color: string;
  name: string;
  auto: boolean;
}
export interface SetupState {
  count: number;
  seats: Seat[];
}

const SETUP_KEY = 'pp3d_setup';
const isDefaultName = (n: string) => !n || Object.values(NAMES).includes(n) || ['Gold', 'Purple'].includes(n);

export class HudController {
  private bannerTimer: number | null = null;
  private toastTimer: number | null = null;
  public seatsSt: SetupState = this.loadSeats();

  constructor() {
    $('slS').innerHTML = Object.entries(E.SNAKES as Record<string, number>)
      .map(([a, b]) => `<span>🐍 ${a} → ${b}</span>`)
      .join('');
    $('slL').innerHTML = Object.entries(E.LADDERS as Record<string, number>)
      .map(([a, b]) => `<span>🪜 ${a} → ${b}</span>`)
      .join('');
    ($('pCount') as HTMLSelectElement).onchange = () => {
      this.seatsSt.count = +($('pCount') as HTMLSelectElement).value;
      this.saveSeats();
      this.drawSeats();
    };
    $('pickClose').onclick = () => this.hide('pickO');
    document.querySelectorAll<HTMLInputElement>('input[name=mode]').forEach((r) => {
      r.onchange = () =>
        ['rEach', 'rTotal'].forEach((id) => $(id).classList.toggle('s', ($(id).querySelector('input') as HTMLInputElement).checked));
    });
  }

  // ---------------- overlays ----------------
  public show(id: string): void {
    $(id).classList.add('show');
    const card = $(id).querySelector('.temple-modal') as HTMLElement | null;
    if (card) card.scrollTop = 0;
  }
  public hide(id: string): void {
    $(id).classList.remove('show');
  }
  public shown(id: string): boolean {
    return $(id).classList.contains('show');
  }
  public overlayOpen(): boolean {
    return !!document.querySelector('.overlay.show');
  }
  public closeOverlays(): void {
    document.querySelectorAll('.overlay.show').forEach((o) => o.classList.remove('show'));
  }

  public toast(t: string, ms = 2600): void {
    const el = $('toast');
    el.textContent = t;
    el.classList.add('on');
    if (this.toastTimer !== null) window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => el.classList.remove('on'), ms);
  }

  public showBanner(text: string, variant: 'default' | 'snake' | 'ladder' = 'default', durationMs = 2600): void {
    const b = $('event-banner');
    b.textContent = text;
    b.className = `visible ${variant === 'default' ? '' : variant}`;
    if (this.bannerTimer !== null) window.clearTimeout(this.bannerTimer);
    this.bannerTimer = window.setTimeout(() => {
      b.classList.remove('visible');
      this.bannerTimer = null;
    }, durationMs);
  }

  public confirmBox(title: string, msg: string, ok = 'OK', cancel: string | null = 'Cancel'): Promise<boolean> {
    return new Promise((res) => {
      $('confT').textContent = title;
      $('confP').textContent = msg;
      $('confOk').textContent = ok;
      $('confNo').textContent = cancel || '';
      $('confNo').style.display = cancel ? '' : 'none';
      this.show('confO');
      const done = (v: boolean) => {
        this.hide('confO');
        $('confOk').onclick = $('confNo').onclick = null;
        res(v);
      };
      $('confOk').onclick = () => done(true);
      $('confNo').onclick = () => done(false);
    });
  }

  // ---------------- side panel ----------------
  /** Draws the player cards, roll strip, dice prompt and turn card from the engine state (as the 2D refresh()). */
  public render(o: {
    g: any;
    disp: number[];
    busy: boolean;
    actor: number;
    canRoll: boolean;
    cpuRolling: boolean;
    message: string;
    rollVal: string;
  }): void {
    const { g } = o;
    const ti = o.busy ? o.actor : g.turn;
    const p = g.players[ti];

    // player cards
    const grid = $('players-grid');
    grid.innerHTML = '';
    g.players.forEach((q: any, i: number) => {
      const pos = o.busy ? o.disp[i] : q.pos;
      const rk = q.rank && !(o.busy && i === ti) ? q.rank : null;
      const st = rk ? `🏆 ${ordinal(rk)}` : pos === 0 ? '⏳ needs 1' : pos >= E.ZONE ? `${pos} · 1s only` : `Square ${pos}`;
      const d = document.createElement('div');
      d.className = 'player-card' + (i === ti && !g.over ? ' active' : '') + (rk ? ' finished' : '');
      d.innerHTML = `${gem(q.color, 'coin-swatch')}<div class="player-meta"><div class="player-name-row">${q.auto ? BOT : ''}<span class="pname">${esc(q.name)}</span></div><div class="player-pos">${st}</div></div>`;
      grid.appendChild(d);
    });

    // roll strip
    const s = E.strip(g);
    const chips = $('roll-chips');
    const notes = $('roll-notes');
    chips.innerHTML = '';
    notes.innerHTML = '';
    if (!s) {
      $('rolls-title').textContent = 'Rolls';
      $('rolls-status').textContent = '';
    } else {
      $('rolls-title').textContent = `${g.players[s.p].name}'s rolls`;
      $('rolls-status').textContent = s.live ? 'rolling…' : 'turn over';
      s.rolls.forEach((r: any, k: number) => {
        if (k) {
          const sp = document.createElement('span');
          sp.className = 'roll-sep';
          sp.textContent = g.mode === 'total' ? '+' : '›';
          chips.appendChild(sp);
        }
        const c = document.createElement('span');
        c.className = 'roll-chip ' + (s.wasted && r.st !== 'enter' ? 'unused' : r.st) + (k === s.rolls.length - 1 ? ' last' : '');
        c.textContent = String(r.v);
        c.title = r.note;
        chips.appendChild(c);
      });
      if (g.mode === 'total' || s.wasted) {
        const t = document.createElement('span');
        t.className = 'roll-total' + (s.wasted ? ' bad' : '');
        t.textContent = s.wasted ? 'Wasted' : 'Total ' + s.total;
        chips.appendChild(t);
      }
      const un = s.rolls.filter((r: any) => r.st === 'unused');
      let html = '';
      if (s.rolls.some((r: any) => r.st === 'enter')) html += '1 → entered. ';
      if (un.length)
        html += un
          .map((r: any) => `<span class="${s.wasted && r.note.includes('wasted') ? 'bad' : ''}">${r.v} not used (${esc(r.note)})</span>`)
          .join(' · ');
      if (!s.live && g.mode === 'total' && !s.wasted && s.end !== undefined && s.end !== s.start)
        html += (html ? ' · ' : '') + `${s.start || 'start'} → ${s.end}`;
      notes.innerHTML = html;
    }

    // dice tray
    const pal = PALETTE_BY_ID.get(p.color);
    const tray = $('dice-tray-wrap');
    if (pal) tray.style.setProperty('--velvet-accent', pal.velvetHex);
    tray.classList.toggle('disabled', !o.canRoll);
    tray.classList.toggle('ready', o.canRoll);
    $('dice-total-badge').textContent = o.rollVal;
    const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
    $('dice-prompt').innerHTML = o.canRoll
      ? g.series
        ? 'Roll again — tap the dice'
        : coarse
        ? 'Tap the dice to roll'
        : 'Tap the dice or press Space'
      : o.cpuRolling && !o.busy
      ? `${BOT}${esc(p.name)} is rolling…`
      : '';

    // Next button (when auto-pass is off)
    $('nextBtn').classList.toggle('show', g.phase === 'next' && !o.busy);

    // turn card
    $('turn-swatch').style.setProperty('--gem', pal?.cssColor ?? '#c8a050');
    $('turn-player-title').innerHTML = g.over ? 'Game over' : (p.auto ? BOT : '') + esc(p.name);
    $('turn-detail').textContent = o.message;

    // header + menu labels
    $('modeBadge').textContent = g.mode === 'each' ? 'Each roll' : 'Final count';
    $('mAuto').textContent = 'Auto-pass to next player: ' + (g.autoPass ? 'On' : 'Off');
    $('menuMode').textContent = 'Coins move: ' + (g.mode === 'each' ? 'for each roll' : 'on final count') + ' (locked)';
  }

  public setTestBadge(n: number): void {
    const b = $('testBadge');
    b.textContent = `🧪 ${n}`;
    b.title = `${n} test dice values left`;
    b.classList.toggle('on', n > 0);
  }

  // ---------------- ask / ranks ----------------
  public showAsk(g: any): void {
    const left = g.players.filter((q: any) => q.rank == null);
    const names = left.map((q: any) => q.name).join(', ');
    if (g.ask === 'last') {
      $('askT').textContent = '🏁 One player left';
      $('askP').innerHTML = `Only <b>${esc(left[0].name)}</b> is still playing. Do you want to continue for ${esc(left[0].name)}?`;
      $('askYes').textContent = 'Yes, continue';
    } else if (g.ask === 'cpuLast') {
      $('askT').innerHTML = BOT + 'Only the computer is left';
      $('askP').innerHTML = `Only the computer player <b>${esc(left[0].name)}</b> is left. Do you want to watch it play to the end?`;
      $('askYes').textContent = 'Watch it play';
    } else {
      $('askT').innerHTML = BOT + 'Only computers are left';
      $('askP').innerHTML = `All the real players have finished. Only the computer players (<b>${esc(names)}</b>) are left. Do you want to watch the computers play?`;
      $('askYes').textContent = 'Watch them play';
    }
    this.show('askO');
  }

  public showWin(g: any): void {
    const r = $('ranks');
    r.innerHTML = '';
    [...g.players]
      .sort((a: any, b: any) => (a.rank || 99) - (b.rank || 99) || b.pos - a.pos)
      .forEach((q: any) => {
        r.innerHTML += `<div class="rank"><span class="medal">${
          q.rank ? ['🥇', '🥈', '🥉', '4️⃣', '5️⃣', '6️⃣', '7️⃣'][q.rank - 1] : '—'
        }</span>${gem(q.color)} <span class="pname">${q.auto ? BOT : ''}${esc(q.name)}</span><span class="rank-sq">${q.rank ? '' : 'square ' + q.pos}</span></div>`;
      });
    this.show('winO');
  }

  // ---------------- setup: 2–7 players, each with one of the 10 pawns (no two the same) ----------------
  private loadSeats(): SetupState {
    let s: SetupState | null = null;
    try {
      s = JSON.parse(safeLoadSetting(SETUP_KEY, 'null'));
    } catch {
      s = null;
    }
    if (!s || !Array.isArray(s.seats) || s.seats.length < 2) s = { count: 4, seats: [] };
    const COLORS: string[] = E.COLORS;
    COLORS.forEach((c) => {
      if (!s!.seats.some((x) => x.color === c)) s!.seats.push({ color: c, name: NAMES[c], auto: false });
    });
    const n = Math.min(7, Math.max(2, +s.count || 4));
    const rest = s.seats.slice(n).sort((x, y) => COLORS.indexOf(x.color) - COLORS.indexOf(y.color));
    s.seats = s.seats.slice(0, n).concat(rest);
    const seen = new Set<string>();
    s.seats.forEach((x) => {
      if (!COLORS.includes(x.color) || seen.has(x.color))
        x.color =
          COLORS.find((c) => !seen.has(c) && !s!.seats.some((y) => y !== x && y.color === c)) ||
          (COLORS.find((c) => !seen.has(c)) as string);
      seen.add(x.color);
    });
    s.count = n;
    return s;
  }
  private saveSeats(): void {
    safeSaveSetting(SETUP_KEY, JSON.stringify(this.seatsSt));
  }

  public openSetup(hasSave: boolean): void {
    this.seatsSt = this.loadSeats();
    ($('pCount') as HTMLSelectElement).value = String(this.seatsSt.count);
    this.drawSeats();
    $('resumeBtn').style.display = hasSave ? '' : 'none';
    this.closeOverlays();
    this.show('setup');
  }

  private drawSeats(): void {
    const box = $('seats');
    box.innerHTML = '';
    this.seatsSt.seats.slice(0, this.seatsSt.count).forEach((st, k) => {
      const d = document.createElement('div');
      d.className = 'seat';
      d.innerHTML = `<button type="button" class="pick" title="Change pawn">${gem(st.color)}</button><input type="text" maxlength="14" value="${esc(
        st.name
      )}" aria-label="Player ${k + 1} name"><label class="auto" title="Computer player"><input type="checkbox" ${st.auto ? 'checked' : ''} aria-label="Computer player"></label>`;
      (d.querySelector('.pick') as HTMLElement).onclick = () => this.openPicker(k);
      (d.querySelector('input[type=text]') as HTMLInputElement).oninput = (ev) => {
        st.name = (ev.target as HTMLInputElement).value;
        this.saveSeats();
      };
      (d.querySelector('input[type=checkbox]') as HTMLInputElement).onchange = (ev) => {
        st.auto = (ev.target as HTMLInputElement).checked;
        this.saveSeats();
      };
      box.appendChild(d);
    });
  }

  private openPicker(k: number): void {
    const grid = $('pgrid');
    grid.innerHTML = '';
    const S = this.seatsSt;
    const used = S.seats.slice(0, S.count).map((s, i) => (i === k ? null : s.color));
    (E.COLORS as string[]).forEach((c) => {
      const owner = used.indexOf(c);
      const o = document.createElement('div');
      o.className = 'popt' + (S.seats[k].color === c ? ' sel' : '') + (owner >= 0 ? ' taken' : '');
      o.innerHTML = `${gem(c)}<span>${NAMES[c]}</span>${owner >= 0 ? `<small>${esc(S.seats[owner].name || NAMES[c])}</small>` : ''}`;
      if (owner < 0)
        o.onclick = () => {
          const st = S.seats[k];
          const hidden = S.seats.findIndex((s, i) => i >= S.count && s.color === c);
          if (hidden >= 0) S.seats[hidden].color = st.color; // keep every colour unique
          if (isDefaultName(st.name) || st.name === NAMES[st.color]) st.name = NAMES[c];
          if (hidden >= 0 && isDefaultName(S.seats[hidden].name)) S.seats[hidden].name = NAMES[S.seats[hidden].color];
          st.color = c;
          this.saveSeats();
          this.drawSeats();
          this.hide('pickO');
        };
      grid.appendChild(o);
    });
    this.show('pickO');
  }

  /** The players and options chosen on the setup screen. */
  public chosen(): { seats: Seat[]; mode: 'each' | 'total'; autoPass: boolean; record: boolean } {
    this.saveSeats();
    const seats = this.seatsSt.seats.slice(0, this.seatsSt.count).map((s) => ({
      name: (s.name || '').trim() || NAMES[s.color],
      color: s.color,
      auto: !!s.auto,
    }));
    const mode = (document.querySelector('input[name=mode]:checked') as HTMLInputElement).value === 'total' ? 'total' : 'each';
    return {
      seats,
      mode,
      autoPass: ($('autoPassNew') as HTMLInputElement).checked,
      record: ($('recNew') as HTMLInputElement).checked,
    };
  }
}
