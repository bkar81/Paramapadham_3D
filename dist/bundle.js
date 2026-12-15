// src/main.ts
import * as THREE7 from "three";

// src/engine.js
var Engine = /* @__PURE__ */ (() => {
  const COLORS = ["red", "blue", "green", "honey", "diamond", "pearl", "black", "violet", "pink", "lavender"];
  const SNAKES2 = { 17: 6, 26: 3, 43: 21, 47: 25, 55: 33, 59: 8, 75: 10, 97: 73, 106: 1, 111: 88, 113: 109, 119: 95, 121: 100 };
  const LADDERS2 = { 16: 28, 19: 39, 30: 50, 41: 61, 52: 72, 63: 83, 65: 105, 74: 94, 79: 117, 87: 115 };
  const ZONE = 122, LAST = 132;
  const EXTRA = /* @__PURE__ */ new Set([1, 5, 6, 12]);
  function rollValue(rand = Math.random) {
    const a = Math.floor(rand() * 4), b = Math.floor(rand() * 4);
    return { a, b, v: a + b === 0 ? 12 : a + b };
  }
  function newGame(players, opt = {}) {
    return {
      v: 1,
      mode: opt.mode === "total" ? "total" : "each",
      autoPass: opt.autoPass !== false,
      players: players.map((p) => ({ name: p.name, color: p.color, auto: !!p.auto, pos: 0, rank: null })),
      turn: 0,
      phase: "roll",
      series: null,
      last: null,
      nextRank: 1,
      askedCpu: false,
      ask: null,
      over: false,
      msg: ""
    };
  }
  const cur = (g) => g.players[g.turn];
  const canRoll = (g) => !g.over && g.phase === "roll";
  const range = (a, b) => {
    const r = [];
    if (a < b) for (let i = a + 1; i <= b; i++) r.push(i);
    return r;
  };
  const special = (n) => LADDERS2[n] ? { t: "ladder", from: n, to: LADDERS2[n] } : SNAKES2[n] ? { t: "snake", from: n, to: SNAKES2[n] } : null;
  function applyRoll(g, r) {
    if (!canRoll(g)) throw new Error("cannot roll now");
    const v = typeof r === "number" ? r : r.v;
    const p = cur(g), each = g.mode === "each", ev = [];
    if (!g.series) g.series = { p: g.turn, start: p.pos, vpos: p.pos, chain: false, wasted: false, rolls: [] };
    const S = g.series, rec = { v, st: "used", note: "" };
    S.rolls.push(rec);
    let end = !EXTRA.has(v);
    if (S.vpos === 0) {
      if (v === 1) {
        S.vpos = 1;
        rec.st = "enter";
        rec.note = "enters";
        if (each) {
          p.pos = 1;
          ev.push({ t: "enter", p: g.turn });
        }
      } else {
        rec.st = "unused";
        rec.note = "needs 1 first";
      }
    } else if (S.vpos < ZONE) {
      const t = S.vpos + v;
      if (t > ZONE) {
        rec.st = "unused";
        rec.note = "past 122 \u2014 round wasted";
        S.wasted = true;
        end = true;
        ev.push({ t: "waste", p: g.turn, from: each ? p.pos : S.start, to: S.start });
        if (each) p.pos = S.start;
        S.vpos = S.start;
      } else if (each) {
        ev.push({ t: "hop", p: g.turn, path: range(S.vpos, t) });
        let land = t;
        const sp = special(t);
        if (sp) {
          ev.push({ ...sp, p: g.turn });
          land = sp.to;
        }
        S.vpos = land;
        p.pos = land;
        if (land === ZONE) S.chain = true;
      } else {
        S.vpos = t;
        if (t === ZONE) S.chain = true;
      }
    } else {
      if (v === 1) {
        if (each) ev.push({ t: "hop", p: g.turn, path: [S.vpos + 1] });
        S.vpos++;
        S.chain = true;
        if (each) p.pos = S.vpos;
        if (S.vpos === LAST) end = true;
      } else if (S.chain) {
        rec.st = "unused";
        rec.note = "needed another 1";
        end = true;
      } else {
        rec.st = "unused";
        rec.note = "only 1 counts";
      }
    }
    if (each) {
      if (p.pos === LAST) end = true;
      if (end) finishSeries(g, ev);
    } else if (end) {
      if (!S.wasted && S.vpos !== S.start) {
        let from = S.start;
        if (from === 0) {
          ev.push({ t: "enter", p: g.turn });
          from = 1;
        }
        const path = range(from, S.vpos);
        if (path.length) ev.push({ t: "hop", p: g.turn, path });
        let land = S.vpos;
        const sp = land < ZONE ? special(land) : null;
        if (sp) {
          ev.push({ ...sp, p: g.turn });
          land = sp.to;
        }
        p.pos = land;
      }
      finishSeries(g, ev);
    }
    g.msg = msgFor(g, rec, end);
    return ev;
  }
  function msgFor(g, rec, end) {
    const S = g.last && end ? g.last : g.series;
    if (S && S.wasted) return "Went past 122 \u2014 this round is wasted";
    if (!end) return EXTRA.has(rec.v) ? `${rec.v} \u2014 roll again` : "";
    return "";
  }
  function finishSeries(g, ev) {
    const p = cur(g), S = g.series;
    S.end = p.pos;
    g.last = S;
    g.series = null;
    if (p.pos === LAST && p.rank == null) {
      p.rank = g.nextRank++;
      ev.push({ t: "finish", p: g.turn, rank: p.rank });
    }
    afterTurn(g, p.pos === LAST);
  }
  function afterTurn(g, someoneFinished) {
    const left = g.players.filter((q) => q.rank == null);
    if (left.length === 0) {
      g.over = true;
      g.phase = "over";
      return;
    }
    if (someoneFinished) {
      const humansLeft = left.filter((q) => !q.auto).length, hadHumans = g.players.some((q) => !q.auto);
      if (left.length === 1) {
        g.phase = "ask";
        g.ask = left[0].auto && hadHumans ? "cpuLast" : "last";
        if (g.askedCpu) {
          g.phase = "roll";
          g.ask = null;
        } else return;
      } else if (humansLeft === 0 && hadHumans && !g.askedCpu) {
        g.phase = "ask";
        g.ask = "cpu";
        return;
      }
    }
    if (g.autoPass) advance(g);
    else g.phase = "next";
  }
  function answer(g, yes) {
    if (g.phase !== "ask") return false;
    if (!yes) {
      endGame(g);
      return true;
    }
    if (g.ask !== "last") g.askedCpu = true;
    g.ask = null;
    if (g.autoPass) advance(g);
    else g.phase = "next";
    return true;
  }
  function endGame(g) {
    g.over = true;
    g.phase = "over";
    g.ask = null;
  }
  function advance(g) {
    const n = g.players.length;
    for (let i = 1; i <= n; i++) {
      const k = (g.turn + i) % n;
      if (g.players[k].rank == null) {
        g.turn = k;
        g.phase = "roll";
        g.msg = "";
        return;
      }
    }
    endGame(g);
  }
  function next(g) {
    if (g.phase !== "next") return false;
    advance(g);
    return true;
  }
  function strip(g) {
    const S = g.series || g.last;
    if (!S) return null;
    const used = S.rolls.filter((r) => r.st === "used").reduce((a, r) => a + r.v, 0);
    return { p: S.p, rolls: S.rolls, total: used, live: !!g.series, wasted: S.wasted, start: S.start, vpos: S.vpos, end: S.end };
  }
  function randomGame(players, opt = {}, rand = Math.random) {
    const g = newGame(players, opt);
    const safe = [];
    for (let n = 2; n < ZONE; n++) if (!SNAKES2[n] && !LADDERS2[n]) safe.push(n);
    g.players.forEach((p) => {
      const r = rand();
      p.pos = r < 0.12 ? 0 : r < 0.22 ? ZONE + Math.floor(rand() * 6) : safe[Math.floor(rand() * safe.length)];
    });
    g.turn = Math.floor(rand() * g.players.length);
    return g;
  }
  const clone = (x) => JSON.parse(JSON.stringify(x));
  function validate(x) {
    try {
      if (!x || !Array.isArray(x.players) || x.players.length < 2 || x.players.length > 7) return "players missing";
      const seen = /* @__PURE__ */ new Set();
      for (const p of x.players) {
        if (p.color === "gold" || p.color === "purple") {
          p.color = "violet";
          if (p.name === "Gold" || p.name === "Purple") p.name = "Violet";
        }
        if (!COLORS.includes(p.color) || seen.has(p.color)) return "bad colour";
        seen.add(p.color);
        if (!Number.isInteger(p.pos) || p.pos < 0 || p.pos > LAST) return "bad square for " + p.name;
        if (p.rank != null && !(Number.isInteger(p.rank) && p.rank >= 1 && p.rank <= 7)) return "bad rank for " + p.name;
        if (p.pos === LAST && p.rank == null) return p.name + " is on 132 without a rank";
        p.name = String(p.name || p.color).slice(0, 14);
        p.auto = !!p.auto;
        if (p.rank === void 0) p.rank = null;
      }
      if (!["each", "total"].includes(x.mode)) return "bad move mode";
      if (!Number.isInteger(x.turn) || x.turn < 0 || x.turn >= x.players.length) return "bad turn";
      if (!["roll", "next", "ask", "over"].includes(x.phase)) return "bad phase";
      if (x.phase === "ask" && !["last", "cpu", "cpuLast"].includes(x.ask)) return "bad question";
      if (x.phase !== "ask") x.ask = null;
      x.autoPass = x.autoPass !== false;
      x.over = x.phase === "over" || !!x.over;
      if (x.over) x.phase = "over";
      x.askedCpu = !!x.askedCpu;
      x.msg = x.msg || "";
      x.nextRank = Math.max(0, ...x.players.map((p) => p.rank || 0)) + 1;
      const okSeries = (S) => S && Array.isArray(S.rolls) && S.rolls.every((r) => r && [1, 2, 3, 4, 5, 6, 12].includes(r.v)) && Number.isInteger(S.vpos) && Number.isInteger(S.start);
      if (x.series && !(okSeries(x.series) && x.phase === "roll" && x.series.p === x.turn)) x.series = null;
      if (x.last && !okSeries(x.last)) x.last = null;
      if (x.series == null) x.series = null;
      if (x.last == null) x.last = null;
      if (!x.over && x.players[x.turn].rank != null && x.phase === "roll") return "it is the turn of a player who has finished";
      x.v = 1;
      return null;
    } catch (e) {
      return "unreadable";
    }
  }
  return { randomGame, clone, validate, COLORS, SNAKES: SNAKES2, LADDERS: LADDERS2, ZONE, LAST, EXTRA, rollValue, newGame, cur, canRoll, applyRoll, answer, next, strip, endGame };
})();
var engine_default = Engine;

// src/platform.ts
var memStore = /* @__PURE__ */ new Map();
function safeLoadSetting(key, fallback) {
  try {
    const val = window.localStorage?.getItem(key);
    if (val !== null && val !== void 0) return val;
  } catch {
  }
  return memStore.get(key) ?? fallback;
}
function safeSaveSetting(key, value) {
  memStore.set(key, value);
  try {
    window.localStorage?.setItem(key, value);
  } catch {
  }
  try {
    window.pillowfort?.storage?.setItem?.(key, value);
  } catch {
  }
}
function vibrateLight(ms = 15) {
  try {
    navigator.vibrate?.(ms);
  } catch {
  }
}

// src/audio.ts
var SFX_FILES = {
  dice_roll: "assets/audio/dice_roll.wav",
  coin_hop: "assets/audio/coin_hop.wav",
  ladder_step: "assets/audio/ladder_step.wav",
  ladder_complete: "assets/audio/ladder_complete.wav",
  snake_hiss: "assets/audio/snake_hiss.wav",
  snake_swallow: "assets/audio/snake_swallow.wav",
  win_fanfare: "assets/audio/win_fanfare.wav",
  turn_chime: "assets/audio/turn_chime.wav",
  ui_click: "assets/audio/ui_click.wav",
  celebrate: "assets/audio/celebrate.mp3",
  celebrate_first: "assets/audio/celebrate_first.mp3"
};
var AudioManager = class {
  ctx = null;
  buffers = /* @__PURE__ */ new Map();
  bgmEl = null;
  muted;
  unlocked = false;
  loadingStarted = false;
  constructor() {
    this.muted = safeLoadSetting("paramapadham_muted", "0") === "1";
  }
  isMuted() {
    return this.muted;
  }
  unlock() {
    if (this.unlocked) {
      if (this.ctx && this.ctx.state === "suspended") {
        void this.ctx.resume();
      }
      if (!this.muted && this.bgmEl && this.bgmEl.paused) {
        void this.bgmEl.play().catch(() => {
        });
      }
      return;
    }
    this.unlocked = true;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (AudioCtx) {
      this.ctx = new AudioCtx();
      if (this.ctx.state === "suspended") {
        void this.ctx.resume();
      }
    }
    if (!this.loadingStarted) {
      this.loadingStarted = true;
      void this.preloadAllSfx();
    }
    if (!this.bgmEl) {
      this.bgmEl = new Audio("assets/audio/temple_bgm.mp3");
      this.bgmEl.loop = true;
      this.bgmEl.volume = 0.24;
    }
    if (!this.muted) {
      void this.bgmEl.play().catch(() => {
      });
    }
  }
  async preloadAllSfx() {
    if (!this.ctx) return;
    const entries = Object.entries(SFX_FILES);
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
        }
      })
    );
  }
  toggleMute() {
    this.muted = !this.muted;
    safeSaveSetting("paramapadham_muted", this.muted ? "1" : "0");
    if (this.bgmEl) {
      if (this.muted) {
        this.bgmEl.pause();
      } else if (this.unlocked) {
        void this.bgmEl.play().catch(() => {
        });
      }
    }
    return this.muted;
  }
  /** Lowers the background music for a while (so a celebration tune can be heard), then brings it back. */
  duckMusic(ms) {
    const el = this.bgmEl;
    if (!el) return;
    el.volume = 0.05;
    window.clearTimeout(this.duckTimer);
    this.duckTimer = window.setTimeout(() => {
      el.volume = 0.24;
    }, ms);
  }
  duckTimer = 0;
  play(name, volume = 0.78, playbackRate = 1) {
    if (this.muted || !this.unlocked || !this.ctx) return;
    if (this.ctx.state === "suspended") {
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
    }
  }
  // ---- Synthesised sounds ported from the 2D game ----
  /** The comical "round wasted" sound for kids: a falling slide whistle, two boings and a raspberry (as in 2D). */
  playWaste() {
    const a = this.synthCtx();
    if (!a) return;
    const t = a.currentTime;
    {
      const o = a.createOscillator(), gn = a.createGain(), lfo = a.createOscillator(), lg = a.createGain();
      o.type = "sine";
      o.frequency.setValueAtTime(1900, t);
      o.frequency.exponentialRampToValueAtTime(260, t + 0.75);
      lfo.frequency.value = 9;
      lg.gain.value = 25;
      lfo.connect(lg);
      lg.connect(o.frequency);
      gn.gain.setValueAtTime(0, t);
      gn.gain.linearRampToValueAtTime(0.22, t + 0.03);
      gn.gain.setValueAtTime(0.22, t + 0.6);
      gn.gain.exponentialRampToValueAtTime(1e-3, t + 0.8);
      o.connect(gn);
      gn.connect(a.destination);
      o.start(t);
      o.stop(t + 0.85);
      lfo.start(t);
      lfo.stop(t + 0.85);
    }
    [0.9, 1.15].forEach((d, i) => {
      const o = a.createOscillator(), gn = a.createGain(), f = i ? 300 : 380;
      o.type = "sine";
      o.frequency.setValueAtTime(f * 0.6, t + d);
      o.frequency.exponentialRampToValueAtTime(f * 1.6, t + d + 0.06);
      o.frequency.exponentialRampToValueAtTime(f * 0.8, t + d + 0.22);
      gn.gain.setValueAtTime(0.28, t + d);
      gn.gain.exponentialRampToValueAtTime(1e-3, t + d + 0.25);
      o.connect(gn);
      gn.connect(a.destination);
      o.start(t + d);
      o.stop(t + d + 0.3);
    });
    {
      const d = 1.45, o = a.createOscillator(), lp = a.createBiquadFilter(), gn = a.createGain(), lfo = a.createOscillator(), lg = a.createGain();
      o.type = "sawtooth";
      o.frequency.value = 95;
      lfo.type = "square";
      lfo.frequency.value = 28;
      lg.gain.value = 30;
      lfo.connect(lg);
      lg.connect(o.frequency);
      lp.type = "lowpass";
      lp.frequency.value = 900;
      gn.gain.setValueAtTime(0, t + d);
      gn.gain.linearRampToValueAtTime(0.2, t + d + 0.03);
      gn.gain.exponentialRampToValueAtTime(1e-3, t + d + 0.5);
      o.connect(lp);
      lp.connect(gn);
      gn.connect(a.destination);
      o.start(t + d);
      o.stop(t + d + 0.55);
      lfo.start(t + d);
      lfo.stop(t + d + 0.55);
    }
  }
  /** A short brass clink when a coin enters the board with a 1 (Dhayam). */
  playEnter() {
    const a = this.synthCtx();
    if (!a) return;
    const t = a.currentTime;
    [[0, 1700, 0.9], [0.12, 2300, 0.7]].forEach(([dt, base, amp]) => {
      const out = a.createGain();
      out.gain.value = 0.22 * amp;
      out.connect(a.destination);
      [1, 2.41, 3.98, 5.85].forEach((r, i) => {
        const o = a.createOscillator(), gn = a.createGain(), d = 0.5 - i * 0.08;
        o.type = "sine";
        o.frequency.value = base * r;
        gn.gain.setValueAtTime(0, t + dt);
        gn.gain.linearRampToValueAtTime(1 / (i + 1.2), t + dt + 2e-3);
        gn.gain.exponentialRampToValueAtTime(8e-4, t + dt + d);
        o.connect(gn);
        gn.connect(out);
        o.start(t + dt);
        o.stop(t + dt + d + 0.05);
      });
    });
  }
  synthCtx() {
    if (this.muted || !this.unlocked || !this.ctx) return null;
    if (this.ctx.state === "suspended") void this.ctx.resume();
    return this.ctx;
  }
};

// src/boardData.ts
import * as THREE from "three";
var BOARD_IMG_W = 1162;
var BOARD_IMG_H = 1353;
var BOARD_WORLD_H = 14;
var BOARD_WORLD_W = BOARD_WORLD_H * (BOARD_IMG_W / BOARD_IMG_H);
var BOARD_SURFACE_Y = 0.24;
var X_LINES = [18, 119.5, 221.5, 323.5, 423.5, 525, 630, 733, 834.5, 938.5, 1042.5, 1144.5];
var Y_LINES = [189.5, 269, 369.5, 462, 558.5, 652, 744, 834, 921.5, 1009, 1096, 1185, 1269];
var PLAYER_PALETTES = [
  { id: "red", name: "Red", hex: "#d92b3a", emissiveHex: "#5a0c14", velvetHex: "#7d1824", cssColor: "#d92b3a" },
  { id: "blue", name: "Blue", hex: "#1e64e6", emissiveHex: "#0a2468", velvetHex: "#0e2d8a", cssColor: "#2570f5" },
  { id: "green", name: "Green", hex: "#1ea84c", emissiveHex: "#0a441e", velvetHex: "#125e2e", cssColor: "#24b556" },
  { id: "honey", name: "Amber", hex: "#e69118", emissiveHex: "#5c3305", velvetHex: "#7a4508", cssColor: "#eb9921" },
  { id: "diamond", name: "Diamond", hex: "#d6f0fb", emissiveHex: "#3d5a66", velvetHex: "#2d5f73", cssColor: "#cfeefb" },
  { id: "pearl", name: "Pearl", hex: "#e6e0d2", emissiveHex: "#524b3d", velvetHex: "#2c4f59", cssColor: "#e8e2d5" },
  { id: "black", name: "Black", hex: "#1c1c22", emissiveHex: "#08080c", velvetHex: "#2a2a30", cssColor: "#26262c" },
  { id: "violet", name: "Violet", hex: "#8b46d9", emissiveHex: "#351263", velvetHex: "#56218a", cssColor: "#9854e6" },
  { id: "pink", name: "Pink", hex: "#e0479a", emissiveHex: "#5c0f38", velvetHex: "#8a1f55", cssColor: "#ec5aa8" },
  { id: "lavender", name: "Lavender", hex: "#b89be8", emissiveHex: "#46356a", velvetHex: "#5b4685", cssColor: "#c2a8f0" }
];
var PALETTE_BY_ID = new Map(PLAYER_PALETTES.map((p) => [p.id, p]));
var SNAKES = [
  { id: "s_17_6", head: 17, tail: 6, colorPrimary: 3112269, colorSecondary: 14268490, bellyColor: 15260059, hooded: false },
  { id: "s_26_3", head: 26, tail: 3, colorPrimary: 3897943, colorSecondary: 14926427, bellyColor: 15391902, hooded: false, viaSquares: [20] },
  { id: "s_43_21", head: 43, tail: 21, colorPrimary: 2976591, colorSecondary: 13937986, bellyColor: 15259290, hooded: false, viaSquares: [24] },
  { id: "s_47_25", head: 47, tail: 25, colorPrimary: 3965528, colorSecondary: 14596430, bellyColor: 15391906, hooded: false, viaSquares: [42] },
  { id: "s_55_33", head: 55, tail: 33, colorPrimary: 3042888, colorSecondary: 14267466, bellyColor: 14931092, hooded: false, viaSquares: [34] },
  { id: "s_59_8", head: 59, tail: 8, colorPrimary: 9391650, colorSecondary: 15253082, bellyColor: 15916968, hooded: true, viaSquares: [53, 36, 14] },
  { id: "s_75_10", head: 75, tail: 10, colorPrimary: 10245412, colorSecondary: 15582044, bellyColor: 16114347, hooded: true, viaSquares: [57, 35, 13] },
  { id: "s_97_73", head: 97, tail: 73, colorPrimary: 4554055, colorSecondary: 14728531, bellyColor: 15457186, hooded: false, viaSquares: [80] },
  { id: "s_106_1", head: 106, tail: 1, colorPrimary: 11029794, colorSecondary: 15778388, bellyColor: 16245676, hooded: true, viaSquares: [92, 86, 68, 67, 45, 22] },
  { id: "s_111_88", head: 111, tail: 88, colorPrimary: 3700814, colorSecondary: 14598228, bellyColor: 15457440, hooded: false, viaSquares: [110] },
  { id: "s_113_109", head: 113, tail: 109, colorPrimary: 6061106, colorSecondary: 15057746, bellyColor: 15589542, hooded: false },
  { id: "s_119_95", head: 119, tail: 95, colorPrimary: 3308114, colorSecondary: 14270034, bellyColor: 15260318, hooded: false, viaSquares: [103] },
  { id: "s_121_100", head: 121, tail: 100, colorPrimary: 4355397, colorSecondary: 14268490, bellyColor: 15259547, hooded: false }
];
var LADDERS = [
  { id: "l_16_28", foot: 16, top: 28 },
  { id: "l_19_39", foot: 19, top: 39 },
  { id: "l_30_50", foot: 30, top: 50 },
  { id: "l_41_61", foot: 41, top: 61 },
  { id: "l_52_72", foot: 52, top: 72 },
  { id: "l_63_83", foot: 63, top: 83 },
  { id: "l_65_105", foot: 65, top: 105 },
  { id: "l_74_94", foot: 74, top: 94 },
  { id: "l_79_117", foot: 79, top: 117 },
  { id: "l_87_115", foot: 87, top: 115 }
];
var SNAKE_BY_HEAD = new Map(SNAKES.map((s) => [s.head, s]));
var LADDER_BY_FOOT = new Map(LADDERS.map((l) => [l.foot, l]));
function getSquareWorldPos(square, yOffset = 0) {
  const clamped = Math.max(1, Math.min(132, Math.round(square)));
  const rowFromBottom = Math.floor((clamped - 1) / 11);
  const colInRow = (clamped - 1) % 11;
  const col = rowFromBottom % 2 === 0 ? colInRow : 10 - colInRow;
  const rowFromTop = 11 - rowFromBottom;
  const pxCenter = (X_LINES[col] + X_LINES[col + 1]) * 0.5;
  const pyCenter = (Y_LINES[rowFromTop] + Y_LINES[rowFromTop + 1]) * 0.5;
  const u = pxCenter / BOARD_IMG_W;
  const v = pyCenter / BOARD_IMG_H;
  const worldX = (u - 0.5) * BOARD_WORLD_W;
  const worldZ = (v - 0.5) * BOARD_WORLD_H;
  return new THREE.Vector3(worldX, BOARD_SURFACE_Y + yOffset, worldZ);
}
function getWaitingWorldPos(playerIndex, totalPlayers) {
  const spread = Math.min(totalPlayers, 7);
  const spacing = 0.82;
  const startX = -((spread - 1) * spacing) * 0.5 - 1.6;
  const x = startX + playerIndex * spacing;
  const z = BOARD_WORLD_H * 0.5 + 0.72;
  return new THREE.Vector3(x, BOARD_SURFACE_Y - 0.14, z);
}
function getMultiCoinOffset(slotIndex, slotCount) {
  if (slotCount <= 1) return new THREE.Vector3(0, 0, 0);
  const radius = slotCount === 2 ? 0.21 : slotCount <= 4 ? 0.25 : 0.28;
  const angle = slotIndex / slotCount * Math.PI * 2 + Math.PI * 0.25;
  return new THREE.Vector3(Math.cos(angle) * radius, 0, Math.sin(angle) * radius);
}

// src/scene/BoardScene.ts
import * as THREE5 from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

// src/scene/Coins3D.ts
import * as THREE2 from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
var Coins3DManager = class {
  group = new THREE2.Group();
  templateScene = null;
  coins = [];
  activePlayerIndex = 0;
  constructor() {
    this.group.name = "PlayerCoins3D";
  }
  async loadModel() {
    const loader = new GLTFLoader();
    try {
      const gltf = await loader.loadAsync("assets/models/coin.glb");
      this.templateScene = gltf.scene;
    } catch {
      this.templateScene = this.createFallbackCoin();
    }
  }
  createFallbackCoin() {
    const g = new THREE2.Group();
    const base = new THREE2.Mesh(
      new THREE2.CylinderGeometry(0.45, 0.5, 0.22, 24),
      new THREE2.MeshStandardMaterial({ color: 13935164, metalness: 0.85, roughness: 0.25 })
    );
    base.position.y = 0.11;
    g.add(base);
    const body = new THREE2.Mesh(
      new THREE2.CylinderGeometry(0.18, 0.42, 0.65, 24),
      new THREE2.MeshStandardMaterial({ name: "CoinJewel", color: 16777215, metalness: 0.25, roughness: 0.15 })
    );
    body.position.y = 0.52;
    g.add(body);
    const top = new THREE2.Mesh(
      new THREE2.SphereGeometry(0.22, 20, 16),
      new THREE2.MeshStandardMaterial({ name: "CoinJewel", color: 16777215, metalness: 0.25, roughness: 0.15 })
    );
    top.position.y = 1;
    g.add(top);
    return g;
  }
  rebuildForPlayers(players) {
    while (this.group.children.length > 0) {
      this.group.remove(this.group.children[0]);
    }
    this.coins = [];
    this.shots.clear();
    const source = this.templateScene ?? this.createFallbackCoin();
    const coinScale = 0.54;
    for (const p of players) {
      const root = new THREE2.Group();
      root.name = `Coin_${p.config.name}`;
      const model = source.clone(true);
      model.scale.setScalar(coinScale);
      const jewelMat = new THREE2.MeshPhysicalMaterial({
        color: new THREE2.Color(p.config.palette.hex),
        emissive: new THREE2.Color(p.config.palette.emissiveHex),
        emissiveIntensity: 0.28,
        metalness: 0.22,
        roughness: 0.14,
        clearcoat: 0.85,
        clearcoatRoughness: 0.12
      });
      const brassMat = new THREE2.MeshStandardMaterial({
        color: 14725704,
        metalness: 0.88,
        roughness: 0.26
      });
      model.traverse((obj) => {
        if (obj.isMesh) {
          const mesh = obj;
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          const origName = mesh.material?.name || "";
          if (origName.includes("Jewel") || mesh.name.includes("Body") || mesh.name.includes("Finial")) {
            mesh.material = jewelMat;
          } else {
            mesh.material = brassMat;
          }
        }
      });
      root.add(model);
      const haloGeo = new THREE2.RingGeometry(0.28, 0.38, 28);
      haloGeo.rotateX(-Math.PI / 2);
      const haloMat = new THREE2.MeshBasicMaterial({
        color: 16766827,
        transparent: true,
        opacity: 0.85,
        side: THREE2.DoubleSide
      });
      const haloRing = new THREE2.Mesh(haloGeo, haloMat);
      haloRing.position.y = 0.02;
      haloRing.visible = false;
      root.add(haloRing);
      this.group.add(root);
      this.coins.push({
        playerIndex: p.index,
        root,
        model,
        haloRing,
        baseScale: coinScale
      });
    }
    this.layoutAllResting(players);
  }
  shotRenderer = null;
  shots = /* @__PURE__ */ new Map();
  /** A picture of a player's own 3D pawn (for the celebration card). Made once per pawn, then reused. */
  snapshot(playerIndex) {
    const coin = this.getCoin(playerIndex);
    if (!coin) return "";
    const key = playerIndex;
    const cached = this.shots.get(key);
    if (cached) return cached;
    try {
      if (!this.shotRenderer) {
        this.shotRenderer = new THREE2.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
        this.shotRenderer.setPixelRatio(1);
        this.shotRenderer.setSize(320, 400, false);
        this.shotRenderer.outputColorSpace = THREE2.SRGBColorSpace;
        this.shotRenderer.toneMapping = THREE2.ACESFilmicToneMapping;
        this.shotRenderer.toneMappingExposure = 1.15;
      }
      const r = this.shotRenderer;
      const scene = new THREE2.Scene();
      const pmrem = new THREE2.PMREMGenerator(r);
      const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environment = env;
      scene.add(new THREE2.HemisphereLight(16774622, 3875346, 1.3));
      const key1 = new THREE2.DirectionalLight(16773327, 2.2);
      key1.position.set(2, 4, 3);
      scene.add(key1);
      const rim = new THREE2.DirectionalLight(16763768, 1);
      rim.position.set(-3, 2, -2);
      scene.add(rim);
      const model = coin.model.clone(true);
      model.position.set(0, 0, 0);
      model.rotation.set(0, 0.5, 0);
      model.scale.setScalar(1);
      scene.add(model);
      const box = new THREE2.Box3().setFromObject(model);
      const size = box.getSize(new THREE2.Vector3());
      const centre = box.getCenter(new THREE2.Vector3());
      const cam = new THREE2.PerspectiveCamera(30, 320 / 400, 0.01, 100);
      const dist = Math.max(size.y, size.x * 1.25) / 2 / Math.tan(30 * Math.PI / 360) * 1;
      cam.position.set(centre.x, centre.y + size.y * 0.18, centre.z + dist);
      cam.lookAt(centre);
      r.setClearColor(0, 0);
      r.render(scene, cam);
      const url = r.domElement.toDataURL("image/png");
      env.dispose();
      pmrem.dispose();
      this.shots.set(key, url);
      return url;
    } catch {
      return "";
    }
  }
  setActivePlayer(index) {
    this.activePlayerIndex = index;
    for (const c of this.coins) {
      c.haloRing.visible = c.playerIndex === index;
    }
  }
  getCoin(playerIndex) {
    return this.coins[playerIndex];
  }
  getRestingPosition(players, playerIndex) {
    const p = players[playerIndex];
    if (!p) return new THREE2.Vector3();
    if (p.square <= 0) {
      return getWaitingWorldPos(playerIndex, players.length);
    }
    const sameSq = players.filter((other) => other.square === p.square);
    const slot = sameSq.findIndex((other) => other.index === playerIndex);
    const base = getSquareWorldPos(p.square, 0);
    const off = getMultiCoinOffset(slot, sameSq.length);
    return base.add(off);
  }
  layoutAllResting(players, excludePlayerIndex = -1) {
    for (const p of players) {
      if (p.index === excludePlayerIndex) continue;
      const coin = this.coins[p.index];
      if (!coin) continue;
      const pos = this.getRestingPosition(players, p.index);
      coin.root.position.copy(pos);
      coin.root.visible = true;
      coin.model.scale.setScalar(coin.baseScale);
      coin.model.rotation.set(0, 0, 0);
    }
  }
  updateIdle(elapsed) {
    const active = this.coins[this.activePlayerIndex];
    if (active && active.haloRing.visible) {
      const pulse = 1 + 0.1 * Math.sin(elapsed * 4.5);
      active.haloRing.scale.setScalar(pulse);
      active.haloRing.material.opacity = 0.55 + 0.3 * Math.sin(elapsed * 4.5);
    }
  }
  getSquareHopPos(fromSq, toSq, t, players, playerIndex) {
    const p0 = fromSq <= 0 ? getWaitingWorldPos(playerIndex, players.length) : getSquareWorldPos(fromSq, 0);
    const p1 = toSq <= 0 ? getWaitingWorldPos(playerIndex, players.length) : getSquareWorldPos(toSq, 0);
    const pos = p0.clone().lerp(p1, t);
    const arcHeight = fromSq <= 0 ? 0.65 : 0.44;
    pos.y = Math.max(BOARD_SURFACE_Y, pos.y) + Math.sin(t * Math.PI) * arcHeight;
    return pos;
  }
};

// src/scene/Ladders3D.ts
import * as THREE3 from "three";
var Ladders3DManager = class {
  group = new THREE3.Group();
  instances = /* @__PURE__ */ new Map();
  constructor() {
    this.group.name = "Ladders3D";
    const railMat = new THREE3.MeshStandardMaterial({
      color: 10249516,
      roughness: 0.52,
      metalness: 0.08
    });
    const rungMat = new THREE3.MeshStandardMaterial({
      color: 12157503,
      roughness: 0.48,
      metalness: 0.08
    });
    const lashingMat = new THREE3.MeshStandardMaterial({
      color: 3875085,
      roughness: 0.75,
      metalness: 0.05
    });
    for (const def of LADDERS) {
      const inst = this.buildLadder(def, railMat, rungMat, lashingMat);
      this.instances.set(def.foot, inst);
      this.group.add(inst.group);
    }
  }
  getLadderByFoot(footSquare) {
    return this.instances.get(footSquare);
  }
  getClimbPoint(footSquare, t) {
    const inst = this.instances.get(footSquare);
    if (!inst) return new THREE3.Vector3();
    const clamped = Math.max(0, Math.min(1, t));
    const p = inst.startPos.clone().lerp(inst.endPos, clamped);
    const rungBounce = Math.abs(Math.sin(clamped * inst.rungCount * Math.PI)) * 0.09;
    p.y += 0.09 + rungBounce;
    return p;
  }
  buildLadder(def, railMat, rungMat, lashingMat) {
    const ladderGroup = new THREE3.Group();
    ladderGroup.name = `Ladder_${def.foot}_${def.top}`;
    const startPos = getSquareWorldPos(def.foot, 0.06);
    const endPos = getSquareWorldPos(def.top, 0.14);
    const delta = new THREE3.Vector3().subVectors(endPos, startPos);
    const length = delta.length();
    const mid = startPos.clone().add(endPos).multiplyScalar(0.5);
    const dir = delta.clone().normalize();
    const up = new THREE3.Vector3(0, 1, 0);
    const right = new THREE3.Vector3().crossVectors(dir, up).normalize();
    const halfWidth = 0.21;
    const railRadius = 0.032;
    const quat = new THREE3.Quaternion().setFromUnitVectors(new THREE3.Vector3(0, 1, 0), dir);
    const railGeo = new THREE3.CylinderGeometry(railRadius, railRadius * 1.06, length + 0.16, 10);
    for (const side of [-1, 1]) {
      const rail = new THREE3.Mesh(railGeo, railMat);
      rail.position.copy(mid).addScaledVector(right, side * halfWidth);
      rail.quaternion.copy(quat);
      rail.castShadow = true;
      rail.receiveShadow = true;
      ladderGroup.add(rail);
    }
    const rungSpacing = 0.36;
    const rungCount = Math.max(4, Math.floor(length / rungSpacing));
    const rungGeo = new THREE3.CylinderGeometry(0.022, 0.022, halfWidth * 2.18, 8);
    const rungQuat = new THREE3.Quaternion().setFromUnitVectors(new THREE3.Vector3(0, 1, 0), right);
    const lashGeo = new THREE3.TorusGeometry(railRadius * 1.15, 0.012, 6, 12);
    for (let i = 1; i <= rungCount; i++) {
      const frac = i / (rungCount + 1);
      const pos = startPos.clone().lerp(endPos, frac);
      pos.y = Math.max(BOARD_SURFACE_Y + 0.045, pos.y);
      const rung = new THREE3.Mesh(rungGeo, rungMat);
      rung.position.copy(pos);
      rung.quaternion.copy(rungQuat);
      rung.castShadow = true;
      rung.receiveShadow = true;
      ladderGroup.add(rung);
      for (const side of [-1, 1]) {
        const lash = new THREE3.Mesh(lashGeo, lashingMat);
        lash.position.copy(pos).addScaledVector(right, side * halfWidth);
        lash.quaternion.copy(quat);
        ladderGroup.add(lash);
      }
    }
    return {
      def,
      group: ladderGroup,
      startPos,
      endPos,
      rungCount
    };
  }
};

// src/scene/Snakes3D.ts
import * as THREE4 from "three";
function createSnakeScaleTexture(primaryHex, secondaryHex, bellyHex) {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d");
  const pCol = new THREE4.Color(primaryHex);
  const sCol = new THREE4.Color(secondaryHex);
  const bCol = new THREE4.Color(bellyHex);
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, "#" + pCol.getHexString());
  grad.addColorStop(0.38, "#" + pCol.clone().multiplyScalar(0.82).getHexString());
  grad.addColorStop(0.55, "#" + bCol.getHexString());
  grad.addColorStop(0.72, "#" + pCol.clone().multiplyScalar(0.82).getHexString());
  grad.addColorStop(1, "#" + pCol.getHexString());
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  const cols = 10;
  const rows = 8;
  const cw = 256 / cols;
  const ch = 256 / rows;
  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const cx = (col + (r % 2 === 0 ? 0.5 : 0)) * cw;
      const cy = (r + 0.5) * ch;
      ctx.beginPath();
      ctx.moveTo(cx, cy - ch * 0.48);
      ctx.lineTo(cx + cw * 0.48, cy);
      ctx.lineTo(cx, cy + ch * 0.48);
      ctx.lineTo(cx - cw * 0.48, cy);
      ctx.closePath();
      if ((r === 0 || r === 1 || r === 6 || r === 7) && (col + r) % 2 === 0) {
        ctx.fillStyle = "#" + sCol.getHexString();
        ctx.globalAlpha = 0.72;
        ctx.fill();
      }
      ctx.globalAlpha = 0.32;
      ctx.strokeStyle = "#1b1106";
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
  const tex = new THREE4.CanvasTexture(c);
  tex.colorSpace = THREE4.SRGBColorSpace;
  tex.wrapS = THREE4.RepeatWrapping;
  tex.wrapT = THREE4.RepeatWrapping;
  tex.repeat.set(9, 1);
  tex.anisotropy = 4;
  return tex;
}
function createSnakeHeadTexture(primaryHex, secondaryHex, bellyHex) {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d");
  const p = new THREE4.Color(primaryHex);
  const dark = p.clone().multiplyScalar(0.62);
  const sec = new THREE4.Color(secondaryHex);
  const belly = new THREE4.Color(bellyHex);
  const hex = (col) => "#" + col.getHexString();
  ctx.fillStyle = hex(belly);
  ctx.fillRect(0, 128, 256, 128);
  ctx.strokeStyle = "rgba(40,25,10,0.25)";
  ctx.lineWidth = 1.2;
  for (let y = 136; y < 256; y += 9) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }
  const g = ctx.createLinearGradient(0, 0, 256, 0);
  g.addColorStop(0, hex(belly));
  g.addColorStop(0.07, hex(p));
  g.addColorStop(0.5, hex(dark));
  g.addColorStop(0.93, hex(p));
  g.addColorStop(1, hex(belly));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 128);
  for (const x of [34, 222]) {
    ctx.fillStyle = hex(sec);
    ctx.globalAlpha = 0.85;
    ctx.fillRect(x - 11, 34, 22, 94);
    ctx.fillStyle = hex(dark.clone().multiplyScalar(0.7));
    ctx.globalAlpha = 1;
    ctx.fillRect(x - 6, 30, 12, 98);
  }
  ctx.strokeStyle = hex(sec);
  ctx.lineWidth = 9;
  ctx.globalAlpha = 0.9;
  ctx.beginPath();
  ctx.moveTo(70, 124);
  ctx.lineTo(128, 70);
  ctx.lineTo(186, 124);
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.strokeStyle = "rgba(15,8,2,0.35)";
  ctx.lineWidth = 1;
  for (let row = 0; row < 7; row++) {
    const y = 128 - row * 8;
    for (let x = row % 2 * 5; x < 256; x += 10) {
      ctx.beginPath();
      ctx.arc(x, y, 5.5, Math.PI, 0);
      ctx.stroke();
    }
  }
  ctx.strokeStyle = "rgba(15,8,2,0.45)";
  ctx.lineWidth = 1.6;
  const plates = [
    [96, 52, 64, 26],
    [100, 26, 56, 22],
    [108, 4, 40, 18],
    [70, 48, 24, 30],
    [162, 48, 24, 30]
  ];
  for (const [x, y, w, h] of plates) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 6);
    ctx.stroke();
  }
  const tex = new THREE4.CanvasTexture(c);
  tex.colorSpace = THREE4.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
function createHeadGeometry(len, wid, hgt) {
  const geo = new THREE4.SphereGeometry(1, 48, 32);
  const pos = geo.getAttribute("position");
  const uv = geo.getAttribute("uv");
  const v = new THREE4.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const f = (v.z + 1) / 2;
    const taper = 1 - 0.58 * Math.pow(f, 1.05);
    const cheeks = 1 + 0.14 * Math.exp(-Math.pow((f - 0.3) / 0.18, 2));
    const x = v.x * wid * taper * cheeks;
    let y = v.y * hgt * (1 - 0.4 * Math.pow(f, 1.3));
    if (y > 0) y = hgt * (1 - 0.4 * Math.pow(f, 1.3)) * Math.pow(v.y, 0.75) * 0.92;
    else y *= 0.75;
    y += Math.max(0, v.y) * hgt * 0.3 * Math.exp(-Math.pow((f - 0.64) / 0.12, 2)) * Math.pow(Math.abs(v.x), 2);
    const z = v.z * len;
    pos.setXYZ(i, x, y, z);
    const side = Math.max(-1, Math.min(1, v.x));
    const across = (side + 1) / 2;
    uv.setXY(i, across, v.y >= 0 ? 0.5 + 0.5 * f : 0.5 - 0.5 * f);
  }
  geo.computeVertexNormals();
  return geo;
}
var Snakes3DManager = class {
  group = new THREE4.Group();
  instances = /* @__PURE__ */ new Map();
  constructor() {
    this.group.name = "Snakes3D";
    for (let i = 0; i < SNAKES.length; i++) {
      const inst = this.buildSnake(SNAKES[i], i);
      this.instances.set(SNAKES[i].head, inst);
      this.group.add(inst.group);
    }
  }
  getSnakeByHead(headSquare) {
    return this.instances.get(headSquare);
  }
  buildSnake(def, index) {
    const snakeGroup = new THREE4.Group();
    snakeGroup.name = `Snake_${def.head}_${def.tail}`;
    const headPos = getSquareWorldPos(def.head, 0.28);
    const tailPos = getSquareWorldPos(def.tail, 0.05);
    const ctrlPts = [headPos.clone()];
    if (def.viaSquares && def.viaSquares.length > 0) {
      for (let i = 0; i < def.viaSquares.length; i++) {
        const p = getSquareWorldPos(def.viaSquares[i], 0.14);
        const sign = i % 2 === 0 ? 1 : -1;
        p.x += sign * 0.16;
        ctrlPts.push(p);
      }
    } else {
      const dir = new THREE4.Vector3().subVectors(tailPos, headPos);
      const perp = new THREE4.Vector3(-dir.z, 0, dir.x).normalize();
      const sway = Math.min(0.45, dir.length() * 0.22);
      const p1 = headPos.clone().lerp(tailPos, 0.33).addScaledVector(perp, sway);
      p1.y = BOARD_SURFACE_Y + 0.15;
      const p2 = headPos.clone().lerp(tailPos, 0.68).addScaledVector(perp, -sway * 0.85);
      p2.y = BOARD_SURFACE_Y + 0.11;
      ctrlPts.push(p1, p2);
    }
    ctrlPts.push(tailPos.clone());
    const curve = new THREE4.CatmullRomCurve3(ctrlPts, false, "catmullrom", 0.5);
    const curveLen = curve.getLength();
    const tubularSegs = Math.max(36, Math.min(96, Math.round(curveLen * 10)));
    const radialSegs = 12;
    const spinePoints = [];
    const spineNormals = [];
    const spineBinormals = [];
    const baseRadii = [];
    const frames = curve.computeFrenetFrames(tubularSegs, false);
    const maxRadius = def.hooded ? 0.145 : 0.105;
    for (let i = 0; i <= tubularSegs; i++) {
      const t = i / tubularSegs;
      const pt = curve.getPointAt(t);
      const neckLift = Math.exp(-t * 14) * (def.hooded ? 0.26 : 0.14);
      const radius = maxRadius * (0.35 + 0.65 * Math.sin(Math.pow(1 - t, 0.72) * Math.PI * 0.82)) * (1 - 0.82 * Math.pow(t, 2.2));
      const clampedR = Math.max(0.018, radius);
      pt.y = BOARD_SURFACE_Y + clampedR * 0.88 + neckLift;
      spinePoints.push(pt);
      spineNormals.push(frames.normals[i].clone());
      spineBinormals.push(frames.binormals[i].clone());
      baseRadii.push(clampedR);
    }
    const vertCount = (tubularSegs + 1) * (radialSegs + 1);
    const positions = new Float32Array(vertCount * 3);
    const uvs = new Float32Array(vertCount * 2);
    const indices = [];
    for (let i = 0; i <= tubularSegs; i++) {
      const u = i / tubularSegs;
      for (let j = 0; j <= radialSegs; j++) {
        const v = j / radialSegs;
        const idx = i * (radialSegs + 1) + j;
        uvs[idx * 2] = u;
        uvs[idx * 2 + 1] = v;
      }
    }
    for (let i = 0; i < tubularSegs; i++) {
      for (let j = 0; j < radialSegs; j++) {
        const a = i * (radialSegs + 1) + j;
        const b = (i + 1) * (radialSegs + 1) + j;
        const c = (i + 1) * (radialSegs + 1) + (j + 1);
        const d = i * (radialSegs + 1) + (j + 1);
        indices.push(a, b, d);
        indices.push(b, c, d);
      }
    }
    const bodyGeo = new THREE4.BufferGeometry();
    bodyGeo.setAttribute("position", new THREE4.BufferAttribute(positions, 3));
    bodyGeo.setAttribute("uv", new THREE4.BufferAttribute(uvs, 2));
    bodyGeo.setIndex(indices);
    const scaleTex = createSnakeScaleTexture(def.colorPrimary, def.colorSecondary, def.bellyColor);
    const bodyMat = new THREE4.MeshStandardMaterial({
      map: scaleTex,
      roughness: 0.34,
      metalness: 0.14
    });
    const bodyMesh = new THREE4.Mesh(bodyGeo, bodyMat);
    bodyMesh.castShadow = true;
    bodyMesh.receiveShadow = true;
    snakeGroup.add(bodyMesh);
    const headGroup = new THREE4.Group();
    const headBasePos = spinePoints[0].clone();
    headGroup.position.copy(headBasePos);
    const neckTangent = new THREE4.Vector3().subVectors(spinePoints[0], spinePoints[2]);
    neckTangent.y = 0;
    neckTangent.normalize();
    headGroup.rotation.y = Math.atan2(neckTangent.x, neckTangent.z);
    headGroup.rotation.x = -0.06;
    const hs = def.hooded ? 1.38 : 1;
    const L = 0.16 * hs, Wd = 0.108 * hs, Hh = 0.08 * hs;
    const headSkin = createSnakeHeadTexture(def.colorPrimary, def.colorSecondary, def.bellyColor);
    const headMat = new THREE4.MeshStandardMaterial({ map: headSkin, roughness: 0.32, metalness: 0.14 });
    const head = new THREE4.Mesh(createHeadGeometry(L, Wd, Hh), headMat);
    head.position.set(0, -4e-3 * hs, L * 0.42);
    head.castShadow = true;
    headGroup.add(head);
    const mouthInnerMat = new THREE4.MeshStandardMaterial({ color: 8000027, roughness: 0.65 });
    const cavityGeo = new THREE4.SphereGeometry(1, 16, 10);
    cavityGeo.scale(Wd * 0.42, Hh * 0.22, L * 0.62);
    const cavity = new THREE4.Mesh(cavityGeo, mouthInnerMat);
    cavity.position.set(0, -0.01 * hs, L * 0.42);
    headGroup.add(cavity);
    const jawGroup = new THREE4.Group();
    jawGroup.position.set(0, -8e-3 * hs, 0);
    const jawMat = new THREE4.MeshStandardMaterial({ color: def.bellyColor, roughness: 0.4 });
    const jawGeo = new THREE4.SphereGeometry(1, 20, 12, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5);
    jawGeo.scale(Wd * 0.82, Hh * 0.4, L * 0.92);
    const jawMesh = new THREE4.Mesh(jawGeo, jawMat);
    jawMesh.position.set(0, -6e-3 * hs, L * 0.45);
    jawGroup.add(jawMesh);
    headGroup.add(jawGroup);
    const eyeMat = new THREE4.MeshStandardMaterial({ color: 15909402, emissive: 6961664, emissiveIntensity: 0.35, roughness: 0.1 });
    const pupilMat = new THREE4.MeshStandardMaterial({ color: 328450, roughness: 0.1 });
    const eyeGeo = new THREE4.SphereGeometry(0.013 * hs, 16, 12);
    const pupilGeo = new THREE4.SphereGeometry(0.0145 * hs, 12, 10);
    pupilGeo.scale(0.3, 0.85, 0.3);
    for (const sx of [-1, 1]) {
      const eye = new THREE4.Mesh(eyeGeo, eyeMat);
      eye.position.set(sx * Wd * 0.5, Hh * 0.42, L * 0.72);
      headGroup.add(eye);
      const pupil = new THREE4.Mesh(pupilGeo, pupilMat);
      pupil.position.set(sx * (Wd * 0.5 + 8e-3 * hs), Hh * 0.43, L * 0.75);
      pupil.rotation.y = sx * 0.9;
      headGroup.add(pupil);
    }
    const nosGeo = new THREE4.SphereGeometry(32e-4 * hs, 8, 6);
    for (const sx of [-1, 1]) {
      const n = new THREE4.Mesh(nosGeo, pupilMat);
      n.position.set(sx * 0.013 * hs, Hh * 0.2, L * 1.33);
      headGroup.add(n);
    }
    const tongueMat = new THREE4.MeshStandardMaterial({ color: 13636650, roughness: 0.45 });
    const tongueMesh = new THREE4.Group();
    const stemGeo = new THREE4.CylinderGeometry(5e-3, 6e-3, 0.1, 6);
    stemGeo.rotateX(Math.PI / 2);
    stemGeo.translate(0, 0, 0.05);
    tongueMesh.add(new THREE4.Mesh(stemGeo, tongueMat));
    const forkGeo = new THREE4.CylinderGeometry(25e-4, 45e-4, 0.05, 6);
    forkGeo.rotateX(Math.PI / 2);
    forkGeo.translate(0, 0, 0.025);
    for (const sx of [-1, 1]) {
      const fk = new THREE4.Mesh(forkGeo, tongueMat);
      fk.position.set(0, 0, 0.095);
      fk.rotation.y = sx * 0.38;
      tongueMesh.add(fk);
    }
    tongueMesh.position.set(0, -0.012 * hs, L * 1.3);
    tongueMesh.scale.setScalar(hs);
    headGroup.add(tongueMesh);
    snakeGroup.add(headGroup);
    const inst = {
      def,
      group: snakeGroup,
      curve,
      bodyMesh,
      bodyGeo,
      headGroup,
      jawGroup,
      tongueMesh,
      tubularSegs,
      radialSegs,
      spinePoints,
      spineNormals,
      spineBinormals,
      baseRadii,
      bulgeT: -1,
      bulgeStrength: 0,
      jawOpen: 0,
      baseHeadPos: headBasePos.clone(),
      phaseOffset: index * 1.17
    };
    this.updateSnakeBodyGeometry(inst);
    return inst;
  }
  /**
   * Rebuilds vertex positions along the serpent tube, applying the real-time
   * muscular swallowing bulge at inst.bulgeT (0 = head, 1 = tail).
   */
  updateSnakeBodyGeometry(inst) {
    const posAttr = inst.bodyGeo.getAttribute("position");
    const arr = posAttr.array;
    const { tubularSegs, radialSegs, spinePoints, spineNormals, spineBinormals, baseRadii, bulgeT, bulgeStrength } = inst;
    const sigma = 0.065;
    const inv2Sig2 = 1 / (2 * sigma * sigma);
    for (let i = 0; i <= tubularSegs; i++) {
      const t = i / tubularSegs;
      const center = spinePoints[i];
      const N = spineNormals[i];
      const B = spineBinormals[i];
      let r = baseRadii[i];
      let liftY = 0;
      if (bulgeT >= 0 && bulgeStrength > 1e-3) {
        const dt = t - bulgeT;
        const gauss = Math.exp(-dt * dt * inv2Sig2) * bulgeStrength;
        r += gauss * 0.24;
        liftY = gauss * 0.15;
      }
      for (let j = 0; j <= radialSegs; j++) {
        const angle = j / radialSegs * Math.PI * 2;
        const cosA = Math.cos(angle);
        const sinA = Math.sin(angle);
        const vx = center.x + r * (cosA * N.x + sinA * B.x);
        const vy = center.y + liftY + r * (cosA * N.y + sinA * B.y);
        const vz = center.z + r * (cosA * N.z + sinA * B.z);
        const idx = (i * (radialSegs + 1) + j) * 3;
        arr[idx] = vx;
        arr[idx + 1] = Math.max(BOARD_SURFACE_Y + 0.01, vy);
        arr[idx + 2] = vz;
      }
    }
    posAttr.needsUpdate = true;
    inst.bodyGeo.computeVertexNormals();
  }
  /**
   * Set swallowing state for a specific snake (called during swallowing animation).
   */
  setSwallowState(headSquare, bulgeT, bulgeStrength, jawOpen) {
    const inst = this.instances.get(headSquare);
    if (!inst) return;
    inst.bulgeT = bulgeT;
    inst.bulgeStrength = bulgeStrength;
    inst.jawOpen = jawOpen;
    inst.jawGroup.rotation.x = jawOpen * 0.9;
    this.updateSnakeBodyGeometry(inst);
  }
  getSpinePoint(headSquare, t) {
    const inst = this.instances.get(headSquare);
    if (!inst) return new THREE4.Vector3();
    const clamped = Math.max(0, Math.min(1, t));
    const idxFloat = clamped * inst.tubularSegs;
    const i0 = Math.floor(idxFloat);
    const i1 = Math.min(inst.tubularSegs, i0 + 1);
    const frac = idxFloat - i0;
    return inst.spinePoints[i0].clone().lerp(inst.spinePoints[i1], frac);
  }
  updateIdle(elapsed) {
    for (const inst of this.instances.values()) {
      const p = elapsed * 2.2 + inst.phaseOffset;
      inst.headGroup.position.y = inst.baseHeadPos.y + Math.sin(p) * 0.018;
      const flickCycle = (elapsed * 0.55 + inst.phaseOffset) % 3.4;
      const showTongue = flickCycle < 0.35 && inst.jawOpen < 0.1;
      inst.tongueMesh.visible = showTongue;
      if (showTongue) {
        inst.tongueMesh.scale.z = inst.tongueMesh.scale.x * (0.7 + 0.3 * Math.sin(flickCycle * Math.PI * 12));
      }
      inst.jawGroup.rotation.x = inst.jawOpen * 0.9;
    }
  }
};

// src/scene/BoardScene.ts
var BoardScene = class {
  renderer;
  scene;
  camera;
  controls;
  snakes;
  ladders;
  coins;
  canvas;
  diyaLights = [];
  confettiGroup = null;
  confettiVelocities = [];
  elapsed = 0;
  followOn = false;
  followFocus = null;
  defaultCamPos = new THREE5.Vector3(0, 15.6, 8.8);
  defaultTarget = new THREE5.Vector3(0, 0.2, 0.35);
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE5.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: "high-performance"
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE5.SRGBColorSpace;
    this.renderer.toneMapping = THREE5.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE5.PCFShadowMap;
    this.scene = new THREE5.Scene();
    this.scene.background = new THREE5.Color(2167048);
    this.scene.fog = new THREE5.FogExp2(2167048, 0.015);
    this.camera = new THREE5.PerspectiveCamera(40, 1.33, 0.2, 100);
    this.camera.position.copy(this.defaultCamPos);
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.target.copy(this.defaultTarget);
    this.controls.minDistance = 8;
    this.controls.maxDistance = 26;
    this.controls.minPolarAngle = 0.08;
    this.controls.maxPolarAngle = 1.08;
    this.controls.panSpeed = 0.7;
    this.setupLighting();
    this.buildTableAndBoard();
    this.ladders = new Ladders3DManager();
    this.snakes = new Snakes3DManager();
    this.coins = new Coins3DManager();
    this.scene.add(this.ladders.group);
    this.scene.add(this.snakes.group);
    this.scene.add(this.coins.group);
    canvas.addEventListener("webglcontextlost", (e) => e.preventDefault());
    this.resize();
    this.resetView();
  }
  setupLighting() {
    const hemi = new THREE5.HemisphereLight(16774622, 3875346, 1.55);
    this.scene.add(hemi);
    const sun = new THREE5.DirectionalLight(16773327, 2.35);
    sun.position.set(7.5, 19, 9.5);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 4;
    sun.shadow.camera.far = 42;
    sun.shadow.camera.left = -10;
    sun.shadow.camera.right = 10;
    sun.shadow.camera.top = 10;
    sun.shadow.camera.bottom = -10;
    sun.shadow.bias = -5e-4;
    this.scene.add(sun);
    const rim = new THREE5.DirectionalLight(16763768, 0.75);
    rim.position.set(-9, 10, -10);
    this.scene.add(rim);
  }
  buildTableAndBoard() {
    const texLoader = new THREE5.TextureLoader();
    const woodTex = texLoader.load("assets/textures/table_wood.png");
    woodTex.colorSpace = THREE5.SRGBColorSpace;
    woodTex.wrapS = THREE5.RepeatWrapping;
    woodTex.wrapT = THREE5.RepeatWrapping;
    woodTex.repeat.set(3, 3);
    woodTex.anisotropy = 4;
    const tableGeo = new THREE5.PlaneGeometry(52, 52);
    const tableMat = new THREE5.MeshStandardMaterial({
      map: woodTex,
      roughness: 0.62,
      metalness: 0.08
    });
    const table = new THREE5.Mesh(tableGeo, tableMat);
    table.rotation.x = -Math.PI / 2;
    table.position.y = 0;
    table.receiveShadow = true;
    this.scene.add(table);
    const framePad = 0.56;
    const frameW = BOARD_WORLD_W + framePad * 2;
    const frameH = BOARD_WORLD_H + framePad * 2;
    const frameMat = new THREE5.MeshStandardMaterial({
      color: 4530446,
      roughness: 0.42,
      metalness: 0.14
    });
    const brassTrimMat = new THREE5.MeshStandardMaterial({
      color: 14395458,
      roughness: 0.28,
      metalness: 0.86
    });
    const boardBase = new THREE5.Mesh(
      new THREE5.BoxGeometry(frameW, BOARD_SURFACE_Y, frameH),
      frameMat
    );
    boardBase.position.y = BOARD_SURFACE_Y * 0.5;
    boardBase.castShadow = true;
    boardBase.receiveShadow = true;
    this.scene.add(boardBase);
    const borderH = 0.07;
    const borderThick = 0.12;
    const topBar = new THREE5.Mesh(new THREE5.BoxGeometry(frameW + 0.04, borderH, borderThick), brassTrimMat);
    topBar.position.set(0, BOARD_SURFACE_Y + borderH * 0.3, -frameH * 0.5 + borderThick * 0.5);
    this.scene.add(topBar);
    const botBar = topBar.clone();
    botBar.position.z = frameH * 0.5 - borderThick * 0.5;
    this.scene.add(botBar);
    const leftBar = new THREE5.Mesh(new THREE5.BoxGeometry(borderThick, borderH, frameH), brassTrimMat);
    leftBar.position.set(-frameW * 0.5 + borderThick * 0.5, BOARD_SURFACE_Y + borderH * 0.3, 0);
    this.scene.add(leftBar);
    const rightBar = leftBar.clone();
    rightBar.position.x = frameW * 0.5 - borderThick * 0.5;
    this.scene.add(rightBar);
    const cornerGeo = new THREE5.CylinderGeometry(0.24, 0.28, 0.1, 16);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const corner = new THREE5.Mesh(cornerGeo, brassTrimMat);
        corner.position.set(sx * (frameW * 0.5 - 0.06), BOARD_SURFACE_Y + 0.04, sz * (frameH * 0.5 - 0.06));
        corner.castShadow = true;
        this.scene.add(corner);
      }
    }
    const boardTex = texLoader.load("assets/textures/board.png");
    boardTex.colorSpace = THREE5.SRGBColorSpace;
    boardTex.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    const boardPlane = new THREE5.Mesh(
      new THREE5.PlaneGeometry(BOARD_WORLD_W, BOARD_WORLD_H),
      new THREE5.MeshStandardMaterial({
        map: boardTex,
        roughness: 0.55,
        metalness: 0.04
      })
    );
    boardPlane.rotation.x = -Math.PI / 2;
    boardPlane.position.y = BOARD_SURFACE_Y + 2e-3;
    boardPlane.receiveShadow = true;
    this.scene.add(boardPlane);
    this.buildTempleDiya(-frameW * 0.5 - 1.35, -frameH * 0.34, brassTrimMat);
    this.buildTempleDiya(frameW * 0.5 + 1.35, -frameH * 0.34, brassTrimMat);
  }
  buildTempleDiya(x, z, brassMat) {
    const g = new THREE5.Group();
    g.position.set(x, 0, z);
    const base = new THREE5.Mesh(new THREE5.CylinderGeometry(0.32, 0.44, 0.16, 20), brassMat);
    base.position.y = 0.08;
    base.castShadow = true;
    g.add(base);
    const bowl = new THREE5.Mesh(new THREE5.CylinderGeometry(0.54, 0.28, 0.24, 20), brassMat);
    bowl.position.y = 0.28;
    bowl.castShadow = true;
    g.add(bowl);
    const flame = new THREE5.Mesh(
      new THREE5.ConeGeometry(0.11, 0.32, 10),
      new THREE5.MeshBasicMaterial({ color: 16765530 })
    );
    flame.position.set(0, 0.52, 0.14);
    g.add(flame);
    const light = new THREE5.PointLight(16754491, 6.5, 9.5, 2);
    light.position.set(0, 0.85, 0.14);
    g.add(light);
    this.diyaLights.push(light);
    this.scene.add(g);
  }
  triggerVictoryParticles() {
    if (this.confettiGroup) {
      this.scene.remove(this.confettiGroup);
    }
    const group = new THREE5.Group();
    const colors = [16767065, 16739146, 7270556, 8042751, 16774084];
    const geo = new THREE5.OctahedronGeometry(0.11, 0);
    this.confettiVelocities = [];
    for (let i = 0; i < 65; i++) {
      const mat = new THREE5.MeshStandardMaterial({
        color: colors[i % colors.length],
        emissive: colors[i % colors.length],
        emissiveIntensity: 0.45,
        roughness: 0.25,
        metalness: 0.6
      });
      const m = new THREE5.Mesh(geo, mat);
      m.position.set(
        (Math.random() - 0.5) * 9.5,
        4.5 + Math.random() * 5,
        (Math.random() - 0.5) * 10.5
      );
      group.add(m);
      this.confettiVelocities.push(
        new THREE5.Vector3((Math.random() - 0.5) * 1.4, -1.5 - Math.random() * 1.5, (Math.random() - 0.5) * 1.4)
      );
    }
    this.confettiGroup = group;
    this.scene.add(group);
  }
  clearVictoryParticles() {
    if (this.confettiGroup) {
      this.scene.remove(this.confettiGroup);
      this.confettiGroup = null;
      this.confettiVelocities = [];
    }
  }
  resetView() {
    const aspect = this.camera.aspect || 1.3;
    const distScale = aspect < 1.05 ? 1.24 : aspect < 1.25 ? 1.12 : 1;
    this.defaultTarget.set(0, 0.2, 0.55);
    this.defaultCamPos.set(0, 17.5 * distScale, 9.2 * distScale);
    this.camera.position.copy(this.defaultCamPos);
    this.controls.target.copy(this.defaultTarget);
    this.controls.update();
  }
  /**
   * Zoom mode (the 2D game's 🔍 button): the camera moves in close and keeps following the coin that
   * is moving, or the coin whose turn it is. Turning it off goes back to the whole-board view.
   */
  setFollow(on, focus) {
    this.followOn = on;
    if (on) {
      const f = focus ?? this.controls.target.clone();
      this.followFocus = f.clone();
      const offset = new THREE5.Vector3(0, 7.2, 4.6);
      this.controls.target.copy(f);
      this.camera.position.copy(f).add(offset);
      this.controls.update();
    } else {
      this.followFocus = null;
      this.resetView();
    }
  }
  isFollowing() {
    return this.followOn;
  }
  /** The point the zoomed camera should keep in view. */
  setFocus(p) {
    if (!this.followOn) return;
    if (!this.followFocus) this.followFocus = new THREE5.Vector3();
    this.followFocus.set(
      THREE5.MathUtils.clamp(p.x, -5.5, 5.5),
      THREE5.MathUtils.clamp(p.y, 0, 1.5),
      THREE5.MathUtils.clamp(p.z, -6.5, 7.8)
    );
  }
  resize() {
    const parent = this.canvas.parentElement;
    if (!parent) return;
    const w = Math.max(200, parent.clientWidth);
    const h = Math.max(200, parent.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }
  update(dt) {
    this.elapsed += dt;
    for (let i = 0; i < this.diyaLights.length; i++) {
      this.diyaLights[i].intensity = 6.2 + Math.sin(this.elapsed * 7.5 + i * 2.1) * 0.9;
    }
    this.snakes.updateIdle(this.elapsed);
    this.coins.updateIdle(this.elapsed);
    if (this.confettiGroup) {
      for (let i = 0; i < this.confettiGroup.children.length; i++) {
        const p = this.confettiGroup.children[i];
        const v = this.confettiVelocities[i];
        p.position.addScaledVector(v, dt);
        p.rotation.x += dt * 3.5;
        p.rotation.y += dt * 2.7;
        if (p.position.y < BOARD_SURFACE_Y + 0.1) {
          p.position.y = 7.5 + Math.random() * 2.5;
        }
      }
    }
    if (this.followOn && this.followFocus) {
      const k = 1 - Math.exp(-dt * 3.2);
      const delta = this.followFocus.clone().sub(this.controls.target).multiplyScalar(k);
      this.controls.target.add(delta);
      this.camera.position.add(delta);
    }
    this.controls.target.x = THREE5.MathUtils.clamp(this.controls.target.x, -5.5, 5.5);
    this.controls.target.z = THREE5.MathUtils.clamp(this.controls.target.z, -6.5, 7.8);
    this.controls.target.y = THREE5.MathUtils.clamp(this.controls.target.y, 0, 1.5);
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }
};

// src/scene/DiceTray3D.ts
import * as THREE6 from "three";
import { GLTFLoader as GLTFLoader2 } from "three/addons/loaders/GLTFLoader.js";
function faceToTargetRotX(face) {
  switch (face) {
    case 0:
      return 0;
    case 1:
      return Math.PI * 0.5;
    case 2:
      return Math.PI;
    case 3:
      return -Math.PI * 0.5;
  }
}
var DiceTray3D = class {
  canvas;
  renderer;
  scene;
  camera;
  die1 = null;
  die2 = null;
  rolling = false;
  rollElapsed = 0;
  rollDuration = 0.88;
  anims = [];
  onRollComplete = null;
  idleTime = 0;
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE6.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      powerPreference: "high-performance"
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE6.SRGBColorSpace;
    this.renderer.toneMapping = THREE6.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.25;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE6.PCFShadowMap;
    this.scene = new THREE6.Scene();
    this.camera = new THREE6.PerspectiveCamera(34, 2.1, 0.1, 30);
    this.camera.position.set(0, 6.4, 2.3);
    this.camera.lookAt(0, 0.1, 0);
    const hemi = new THREE6.HemisphereLight(16774358, 3875600, 1.85);
    this.scene.add(hemi);
    const key = new THREE6.DirectionalLight(16771514, 3.2);
    key.position.set(2.8, 7.5, 3.2);
    key.castShadow = true;
    key.shadow.mapSize.set(512, 512);
    key.shadow.camera.left = -4;
    key.shadow.camera.right = 4;
    key.shadow.camera.top = 3;
    key.shadow.camera.bottom = -3;
    this.scene.add(key);
    const rim = new THREE6.DirectionalLight(16764784, 1.4);
    rim.position.set(-3.5, 4, -2.5);
    this.scene.add(rim);
    const shadowPlane = new THREE6.Mesh(
      new THREE6.PlaneGeometry(12, 6),
      new THREE6.ShadowMaterial({ opacity: 0.42 })
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = 0;
    shadowPlane.receiveShadow = true;
    this.scene.add(shadowPlane);
    canvas.addEventListener("webglcontextlost", (e) => e.preventDefault());
    this.resize();
  }
  async loadModels() {
    const loader = new GLTFLoader2();
    let baseDie;
    try {
      const gltf = await loader.loadAsync("assets/models/dhayakattai.glb");
      baseDie = gltf.scene;
    } catch {
      baseDie = this.createFallbackDie();
    }
    const setupDie = (x, z, rotY, initialFace) => {
      const d = baseDie.clone(true);
      d.traverse((obj) => {
        if (obj.isMesh) {
          const m = obj;
          m.castShadow = true;
          m.receiveShadow = true;
        }
      });
      d.position.set(x, 0.39, z);
      d.rotation.set(faceToTargetRotX(initialFace), rotY, 0);
      this.scene.add(d);
      return d;
    };
    this.die1 = setupDie(-1.38, -0.05, 0.08, 1);
    this.die2 = setupDie(1.38, 0.08, -0.14, 2);
  }
  createFallbackDie() {
    const g = new THREE6.Group();
    const box = new THREE6.Mesh(
      new THREE6.BoxGeometry(2.3, 0.72, 0.72),
      new THREE6.MeshStandardMaterial({ color: 14264126, metalness: 0.85, roughness: 0.28 })
    );
    g.add(box);
    return g;
  }
  resize() {
    const parent = this.canvas.parentElement;
    if (!parent) return;
    const w = Math.max(120, parent.clientWidth);
    const h = Math.max(80, parent.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }
  startRoll(d1, d2, onComplete) {
    this.onRollComplete = onComplete;
    this.rolling = true;
    this.rollElapsed = 0;
    if (!this.die1 || !this.die2) {
      this.rolling = false;
      onComplete();
      return;
    }
    const r1y = (Math.random() - 0.5) * 0.38;
    const r2y = (Math.random() - 0.5) * 0.38;
    this.anims = [
      {
        mesh: this.die1,
        startPos: this.die1.position.clone(),
        endPos: new THREE6.Vector3(-1.38 + (Math.random() - 0.5) * 0.24, 0.39, (Math.random() - 0.5) * 0.38),
        startRot: this.die1.rotation.clone(),
        targetRotX: faceToTargetRotX(d1),
        targetRotY: r1y,
        spinTurnsX: 3 + Math.floor(Math.random() * 2),
        spinTurnsY: 1,
        bouncePhase: 0
      },
      {
        mesh: this.die2,
        startPos: this.die2.position.clone(),
        endPos: new THREE6.Vector3(1.38 + (Math.random() - 0.5) * 0.24, 0.39, (Math.random() - 0.5) * 0.38),
        startRot: this.die2.rotation.clone(),
        targetRotX: faceToTargetRotX(d2),
        targetRotY: r2y,
        spinTurnsX: 4 + Math.floor(Math.random() * 2),
        spinTurnsY: -1,
        bouncePhase: 0.18
      }
    ];
  }
  update(dt) {
    this.idleTime += dt;
    if (this.rolling) {
      this.rollElapsed += dt;
      const t = Math.min(1, this.rollElapsed / this.rollDuration);
      const easeOut = 1 - Math.pow(1 - t, 3);
      for (const a of this.anims) {
        a.mesh.position.x = THREE6.MathUtils.lerp(a.startPos.x, a.endPos.x, easeOut);
        a.mesh.position.z = THREE6.MathUtils.lerp(a.startPos.z, a.endPos.z, easeOut);
        const bounce = Math.abs(Math.sin((t * 2.6 + a.bouncePhase) * Math.PI)) * (1 - t) * 1.45;
        a.mesh.position.y = 0.39 + bounce;
        const totalX = a.targetRotX + a.spinTurnsX * Math.PI * 2;
        a.mesh.rotation.x = THREE6.MathUtils.lerp(a.startRot.x, totalX, easeOut);
        a.mesh.rotation.y = THREE6.MathUtils.lerp(a.startRot.y, a.targetRotY + a.spinTurnsY * Math.PI * 2, easeOut);
        a.mesh.rotation.z = Math.sin(t * Math.PI * 3) * (1 - t) * 0.32;
      }
      if (t >= 1) {
        for (const a of this.anims) {
          a.mesh.position.copy(a.endPos);
          a.mesh.rotation.set(a.targetRotX, a.targetRotY, 0);
        }
        this.rolling = false;
        const cb = this.onRollComplete;
        this.onRollComplete = null;
        cb?.();
      }
    } else if (this.die1 && this.die2) {
      this.die1.position.y = 0.39 + Math.sin(this.idleTime * 2.2) * 0.012;
      this.die2.position.y = 0.39 + Math.sin(this.idleTime * 2.2 + 1.1) * 0.012;
    }
    this.renderer.render(this.scene, this.camera);
  }
};

// src/ui/HudController.ts
var E = engine_default;
var $ = (id) => document.getElementById(id);
var esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
var ordinal = (n) => n + ({ 1: "st", 2: "nd", 3: "rd" }[n] || "th");
var BOT = '<img class="bot" src="assets/images/robot.svg" alt="computer">';
var NAMES = Object.fromEntries(PLAYER_PALETTES.map((p) => [p.id, p.name]));
var cssOf = (color) => PALETTE_BY_ID.get(color)?.cssColor ?? "#c8a050";
var gem = (color, cls = "gem") => `<span class="${cls}" style="--gem:${cssOf(color)}"></span>`;
var SETUP_KEY = "pp3d_setup";
var isDefaultName = (n) => !n || Object.values(NAMES).includes(n) || ["Gold", "Purple"].includes(n);
var HudController = class {
  bannerTimer = null;
  toastTimer = null;
  seatsSt = this.loadSeats();
  constructor() {
    $("slS").innerHTML = Object.entries(E.SNAKES).map(([a, b]) => `<span>\u{1F40D} ${a} \u2192 ${b}</span>`).join("");
    $("slL").innerHTML = Object.entries(E.LADDERS).map(([a, b]) => `<span>\u{1FA9C} ${a} \u2192 ${b}</span>`).join("");
    $("pCount").onchange = () => {
      this.seatsSt.count = +$("pCount").value;
      this.saveSeats();
      this.drawSeats();
    };
    $("pickClose").onclick = () => this.hide("pickO");
    document.querySelectorAll("input[name=mode]").forEach((r) => {
      r.onchange = () => ["rEach", "rTotal"].forEach((id) => $(id).classList.toggle("s", $(id).querySelector("input").checked));
    });
  }
  // ---------------- overlays ----------------
  show(id) {
    $(id).classList.add("show");
    const card = $(id).querySelector(".temple-modal");
    if (card) card.scrollTop = 0;
  }
  hide(id) {
    $(id).classList.remove("show");
  }
  shown(id) {
    return $(id).classList.contains("show");
  }
  overlayOpen() {
    return !!document.querySelector(".overlay.show");
  }
  closeOverlays() {
    document.querySelectorAll(".overlay.show").forEach((o) => o.classList.remove("show"));
  }
  toast(t, ms = 2600) {
    const el = $("toast");
    el.textContent = t;
    el.classList.add("on");
    if (this.toastTimer !== null) window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => el.classList.remove("on"), ms);
  }
  showBanner(text, variant = "default", durationMs = 2600) {
    const b = $("event-banner");
    b.textContent = text;
    b.className = `visible ${variant === "default" ? "" : variant}`;
    if (this.bannerTimer !== null) window.clearTimeout(this.bannerTimer);
    this.bannerTimer = window.setTimeout(() => {
      b.classList.remove("visible");
      this.bannerTimer = null;
    }, durationMs);
  }
  confirmBox(title, msg, ok = "OK", cancel = "Cancel") {
    return new Promise((res) => {
      $("confT").textContent = title;
      $("confP").textContent = msg;
      $("confOk").textContent = ok;
      $("confNo").textContent = cancel || "";
      $("confNo").style.display = cancel ? "" : "none";
      this.show("confO");
      const done = (v) => {
        this.hide("confO");
        $("confOk").onclick = $("confNo").onclick = null;
        res(v);
      };
      $("confOk").onclick = () => done(true);
      $("confNo").onclick = () => done(false);
    });
  }
  // ---------------- side panel ----------------
  /** Draws the player cards, roll strip, dice prompt and turn card from the engine state (as the 2D refresh()). */
  render(o) {
    const { g } = o;
    const ti = o.busy ? o.actor : g.turn;
    const p = g.players[ti];
    const grid = $("players-grid");
    grid.innerHTML = "";
    g.players.forEach((q, i) => {
      const pos = o.busy ? o.disp[i] : q.pos;
      const rk = q.rank && !(o.busy && i === ti) ? q.rank : null;
      const st = rk ? `\u{1F3C6} ${ordinal(rk)}` : pos === 0 ? "\u23F3 needs 1" : pos >= E.ZONE ? `${pos} \xB7 1s only` : `Square ${pos}`;
      const d = document.createElement("div");
      d.className = "player-card" + (i === ti && !g.over ? " active" : "") + (rk ? " finished" : "");
      d.innerHTML = `${gem(q.color, "coin-swatch")}<div class="player-meta"><div class="player-name-row">${q.auto ? BOT : ""}<span class="pname">${esc(q.name)}</span></div><div class="player-pos">${st}</div></div>`;
      grid.appendChild(d);
    });
    const s = E.strip(g);
    const chips = $("roll-chips");
    const notes = $("roll-notes");
    chips.innerHTML = "";
    notes.innerHTML = "";
    if (!s) {
      $("rolls-title").textContent = "Rolls";
      $("rolls-status").textContent = "";
    } else {
      $("rolls-title").textContent = `${g.players[s.p].name}'s rolls`;
      $("rolls-status").textContent = s.live ? "rolling\u2026" : "turn over";
      s.rolls.forEach((r, k) => {
        if (k) {
          const sp = document.createElement("span");
          sp.className = "roll-sep";
          sp.textContent = g.mode === "total" ? "+" : "\u203A";
          chips.appendChild(sp);
        }
        const c = document.createElement("span");
        c.className = "roll-chip " + (s.wasted && r.st !== "enter" ? "unused" : r.st) + (k === s.rolls.length - 1 ? " last" : "");
        c.textContent = String(r.v);
        c.title = r.note;
        chips.appendChild(c);
      });
      if (g.mode === "total" || s.wasted) {
        const t = document.createElement("span");
        t.className = "roll-total" + (s.wasted ? " bad" : "");
        t.textContent = s.wasted ? "Wasted" : "Total " + s.total;
        chips.appendChild(t);
      }
      const un = s.rolls.filter((r) => r.st === "unused");
      let html = "";
      if (s.rolls.some((r) => r.st === "enter")) html += "1 \u2192 entered. ";
      if (un.length)
        html += un.map((r) => `<span class="${s.wasted && r.note.includes("wasted") ? "bad" : ""}">${r.v} not used (${esc(r.note)})</span>`).join(" \xB7 ");
      if (!s.live && g.mode === "total" && !s.wasted && s.end !== void 0 && s.end !== s.start)
        html += (html ? " \xB7 " : "") + `${s.start || "start"} \u2192 ${s.end}`;
      notes.innerHTML = html;
    }
    const pal = PALETTE_BY_ID.get(p.color);
    const tray = $("dice-tray-wrap");
    if (pal) tray.style.setProperty("--velvet-accent", pal.velvetHex);
    tray.classList.toggle("disabled", !o.canRoll);
    tray.classList.toggle("ready", o.canRoll);
    $("dice-total-badge").textContent = o.rollVal;
    const coarse = window.matchMedia?.("(pointer: coarse)").matches ?? false;
    $("dice-prompt").innerHTML = o.canRoll ? g.series ? "Roll again \u2014 tap the dice" : coarse ? "Tap the dice to roll" : "Tap the dice or press Space" : o.cpuRolling && !o.busy ? `${BOT}${esc(p.name)} is rolling\u2026` : "";
    $("nextBtn").classList.toggle("show", g.phase === "next" && !o.busy);
    $("turn-swatch").style.setProperty("--gem", pal?.cssColor ?? "#c8a050");
    $("turn-player-title").innerHTML = g.over ? "Game over" : (p.auto ? BOT : "") + esc(p.name);
    $("turn-detail").textContent = o.message;
    $("modeBadge").textContent = g.mode === "each" ? "Each roll" : "Final count";
    $("mAuto").textContent = "Auto-pass to next player: " + (g.autoPass ? "On" : "Off");
    $("menuMode").textContent = "Coins move: " + (g.mode === "each" ? "for each roll" : "on final count") + " (locked)";
  }
  setTestBadge(n) {
    const b = $("testBadge");
    b.textContent = `\u{1F9EA} ${n}`;
    b.title = `${n} test dice values left`;
    b.classList.toggle("on", n > 0);
  }
  // ---------------- ask / ranks ----------------
  showAsk(g) {
    const left = g.players.filter((q) => q.rank == null);
    const names = left.map((q) => q.name).join(", ");
    if (g.ask === "last") {
      $("askT").textContent = "\u{1F3C1} One player left";
      $("askP").innerHTML = `Only <b>${esc(left[0].name)}</b> is still playing. Do you want to continue for ${esc(left[0].name)}?`;
      $("askYes").textContent = "Yes, continue";
    } else if (g.ask === "cpuLast") {
      $("askT").innerHTML = BOT + "Only the computer is left";
      $("askP").innerHTML = `Only the computer player <b>${esc(left[0].name)}</b> is left. Do you want to watch it play to the end?`;
      $("askYes").textContent = "Watch it play";
    } else {
      $("askT").innerHTML = BOT + "Only computers are left";
      $("askP").innerHTML = `All the real players have finished. Only the computer players (<b>${esc(names)}</b>) are left. Do you want to watch the computers play?`;
      $("askYes").textContent = "Watch them play";
    }
    this.show("askO");
  }
  showWin(g) {
    const r = $("ranks");
    r.innerHTML = "";
    [...g.players].sort((a, b) => (a.rank || 99) - (b.rank || 99) || b.pos - a.pos).forEach((q) => {
      r.innerHTML += `<div class="rank"><span class="medal">${q.rank ? ["\u{1F947}", "\u{1F948}", "\u{1F949}", "4\uFE0F\u20E3", "5\uFE0F\u20E3", "6\uFE0F\u20E3", "7\uFE0F\u20E3"][q.rank - 1] : "\u2014"}</span>${gem(q.color)} <span class="pname">${q.auto ? BOT : ""}${esc(q.name)}</span><span class="rank-sq">${q.rank ? "" : "square " + q.pos}</span></div>`;
    });
    this.show("winO");
  }
  // ---------------- setup: 2–7 players, each with one of the 10 pawns (no two the same) ----------------
  loadSeats() {
    let s = null;
    try {
      s = JSON.parse(safeLoadSetting(SETUP_KEY, "null"));
    } catch {
      s = null;
    }
    if (!s || !Array.isArray(s.seats) || s.seats.length < 2) s = { count: 4, seats: [] };
    const COLORS = E.COLORS;
    COLORS.forEach((c) => {
      if (!s.seats.some((x) => x.color === c)) s.seats.push({ color: c, name: NAMES[c], auto: false });
    });
    const n = Math.min(7, Math.max(2, +s.count || 4));
    const rest = s.seats.slice(n).sort((x, y) => COLORS.indexOf(x.color) - COLORS.indexOf(y.color));
    s.seats = s.seats.slice(0, n).concat(rest);
    const seen = /* @__PURE__ */ new Set();
    s.seats.forEach((x) => {
      if (!COLORS.includes(x.color) || seen.has(x.color))
        x.color = COLORS.find((c) => !seen.has(c) && !s.seats.some((y) => y !== x && y.color === c)) || COLORS.find((c) => !seen.has(c));
      seen.add(x.color);
    });
    s.count = n;
    return s;
  }
  saveSeats() {
    safeSaveSetting(SETUP_KEY, JSON.stringify(this.seatsSt));
  }
  openSetup(hasSave) {
    this.seatsSt = this.loadSeats();
    $("pCount").value = String(this.seatsSt.count);
    this.drawSeats();
    $("resumeBtn").style.display = hasSave ? "" : "none";
    this.closeOverlays();
    this.show("setup");
  }
  drawSeats() {
    const box = $("seats");
    box.innerHTML = "";
    this.seatsSt.seats.slice(0, this.seatsSt.count).forEach((st, k) => {
      const d = document.createElement("div");
      d.className = "seat";
      d.innerHTML = `<button type="button" class="pick" title="Change pawn">${gem(st.color)}</button><input type="text" maxlength="14" value="${esc(
        st.name
      )}" aria-label="Player ${k + 1} name"><label class="auto" title="Computer player"><input type="checkbox" ${st.auto ? "checked" : ""} aria-label="Computer player"></label>`;
      d.querySelector(".pick").onclick = () => this.openPicker(k);
      d.querySelector("input[type=text]").oninput = (ev) => {
        st.name = ev.target.value;
        this.saveSeats();
      };
      d.querySelector("input[type=checkbox]").onchange = (ev) => {
        st.auto = ev.target.checked;
        this.saveSeats();
      };
      box.appendChild(d);
    });
  }
  openPicker(k) {
    const grid = $("pgrid");
    grid.innerHTML = "";
    const S = this.seatsSt;
    const used = S.seats.slice(0, S.count).map((s, i) => i === k ? null : s.color);
    E.COLORS.forEach((c) => {
      const owner = used.indexOf(c);
      const o = document.createElement("div");
      o.className = "popt" + (S.seats[k].color === c ? " sel" : "") + (owner >= 0 ? " taken" : "");
      o.innerHTML = `${gem(c)}<span>${NAMES[c]}</span>${owner >= 0 ? `<small>${esc(S.seats[owner].name || NAMES[c])}</small>` : ""}`;
      if (owner < 0)
        o.onclick = () => {
          const st = S.seats[k];
          const hidden = S.seats.findIndex((s, i) => i >= S.count && s.color === c);
          if (hidden >= 0) S.seats[hidden].color = st.color;
          if (isDefaultName(st.name) || st.name === NAMES[st.color]) st.name = NAMES[c];
          if (hidden >= 0 && isDefaultName(S.seats[hidden].name)) S.seats[hidden].name = NAMES[S.seats[hidden].color];
          st.color = c;
          this.saveSeats();
          this.drawSeats();
          this.hide("pickO");
        };
      grid.appendChild(o);
    });
    this.show("pickO");
  }
  /** The players and options chosen on the setup screen. */
  chosen() {
    this.saveSeats();
    const seats = this.seatsSt.seats.slice(0, this.seatsSt.count).map((s) => ({
      name: (s.name || "").trim() || NAMES[s.color],
      color: s.color,
      auto: !!s.auto
    }));
    const mode = document.querySelector("input[name=mode]:checked").value === "total" ? "total" : "each";
    return {
      seats,
      mode,
      autoPass: $("autoPassNew").checked,
      record: $("recNew").checked
    };
  }
};

// src/main.ts
var E2 = engine_default;
var KEY = { save: "pp3d_save", rec: "pp3d_rec", full: "pp3d_full" };
var FACES = { 1: [1, 0], 2: [1, 1], 3: [2, 1], 4: [2, 2], 5: [3, 2], 6: [3, 3], 12: [0, 0] };
var ICON_PAUSE = '<svg viewBox="0 0 20 20" width="16" height="16"><rect x="4" y="3" width="4" height="14" rx="1" fill="#ffe4ad"/><rect x="12" y="3" width="4" height="14" rx="1" fill="#ffe4ad"/></svg>';
var ICON_PLAY = '<svg viewBox="0 0 20 20" width="16" height="16"><path d="M5 3 L17 10 L5 17 Z" fill="#ffe4ad"/></svg>';
var stamp = () => {
  const d = /* @__PURE__ */ new Date();
  const z = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}-${z(d.getHours())}${z(d.getMinutes())}`;
};
var ParamapadhamGame = class {
  boardScene;
  diceTray;
  audio;
  hud;
  // engine state (the same object the 2D game saves) and what the 3D board shows
  g = null;
  gen = 0;
  // bumps when a new game replaces the current one, so a roll still animating stops
  players = [];
  busy = false;
  actor = 0;
  lastActor = 0;
  hold = false;
  holdT;
  focusTurn = -1;
  note = "";
  noteBy = 0;
  rollVal = "";
  forced = null;
  replay = false;
  R = { paused: false, stop: false };
  rec = null;
  aiT;
  rulesFrom = null;
  infoFrom = null;
  filePick = null;
  paused = false;
  activeAnim = null;
  timer = new THREE7.Timer();
  gamepadWasPressed = false;
  // full screen / back button
  fullPref = safeLoadSetting(KEY.full, "1") !== "0";
  backArmed = false;
  leaving = false;
  wake = null;
  constructor() {
    this.audio = new AudioManager();
    this.boardScene = new BoardScene($("board-canvas"));
    this.diceTray = new DiceTray3D($("dice-canvas"));
    this.hud = new HudController();
    try {
      this.rec = JSON.parse(safeLoadSetting(KEY.rec, "null"));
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
  async initAssets() {
    await Promise.all([this.boardScene.coins.loadModel(), this.diceTray.loadModels()]);
    this.g = E2.newGame(
      this.hud.seatsSt.seats.slice(0, this.hud.seatsSt.count).map((s) => ({ name: s.name, color: s.color, auto: s.auto })),
      {}
    );
    this.buildCoins();
    this.openSetup();
    this.timer.reset();
    requestAnimationFrame(this.loop);
  }
  // ====================================================================== storage
  save() {
    if (this.g) safeSaveSetting(KEY.save, JSON.stringify(this.g));
  }
  hasSave() {
    try {
      const s = JSON.parse(safeLoadSetting(KEY.save, "null"));
      return !!s && !s.over && !E2.validate(s);
    } catch {
      return false;
    }
  }
  // ====================================================================== coins on the 3D board
  buildCoins() {
    const g = this.g;
    this.activeAnim = null;
    this.players = g.players.map((q, i) => ({
      index: i,
      config: { id: q.color, name: q.name, isAI: !!q.auto, palette: PALETTE_BY_ID.get(q.color) },
      square: q.pos
    }));
    this.focusTurn = -1;
    this.hold = false;
    window.clearTimeout(this.holdT);
    this.boardScene.coins.rebuildForPlayers(this.players);
    this.layout();
  }
  layout() {
    if (!this.g) return;
    if (!this.busy) this.g.players.forEach((q, i) => this.players[i].square = q.pos);
    this.boardScene.coins.layoutAllResting(this.players);
    this.boardScene.coins.setActivePlayer(this.g.over ? -1 : this.busy ? this.actor : this.g.turn);
  }
  anim(a) {
    return new Promise((done) => {
      this.activeAnim = { ...a, elapsed: 0, done };
    });
  }
  wait(sec) {
    return this.anim({ kind: "wait", playerIndex: -1, duration: sec });
  }
  /** Plays the engine's events with the 3D animations, like the 2D game's play(). */
  async play(ev, gen) {
    for (const e of ev) {
      if (gen !== this.gen) return;
      const i = e.p;
      const p = this.players[i];
      const name = this.g.players[i].name;
      if (e.t === "enter") {
        this.audio.playEnter();
        await this.anim({ kind: "hop", playerIndex: i, duration: 0.4, fromSquare: 0, pathSquares: [1], stepIndex: 0 });
        p.square = 1;
        this.note = "Dhayam! Entered the board";
      } else if (e.t === "hop") {
        await this.anim({ kind: "hop", playerIndex: i, duration: 0.24, fromSquare: p.square, pathSquares: e.path, stepIndex: 0 });
        p.square = e.path[e.path.length - 1];
      } else if (e.t === "ladder") {
        await this.wait(0.12);
        this.hud.showBanner(`\u{1FA9C} ${name} climbs the ladder ${e.from} \u2192 ${e.to}!`, "ladder", 2800);
        const ladder = this.boardScene.ladders.getLadderByFoot(e.from);
        const rungs = ladder ? ladder.rungCount : 6;
        await this.anim({
          kind: "ladder",
          playerIndex: i,
          duration: Math.max(0.95, Math.min(1.85, rungs * 0.16)),
          ladderFoot: e.from,
          lastRungSound: -1
        });
        this.audio.play("ladder_complete", 0.85);
        p.square = e.to;
        this.note = `\u{1FA9C} Ladder! ${e.from} \u2192 ${e.to}`;
      } else if (e.t === "snake") {
        await this.wait(0.12);
        this.hud.showBanner(`\u{1F40D} ${name} is swallowed by the snake ${e.from} \u2192 ${e.to}!`, "snake", 3200);
        this.audio.play("snake_hiss", 0.85);
        vibrateLight(35);
        await this.anim({ kind: "snake", playerIndex: i, duration: 2.35, snakeHead: e.from, swallowSoundPlayed: false });
        p.square = e.to;
        this.note = `\u{1F40D} Snake bite! ${e.from} \u2192 ${e.to}`;
      } else if (e.t === "waste") {
        await this.wait(0.15);
        this.audio.playWaste();
        this.hud.showBanner(e.to ? `\u{1F4A8} Round wasted! ${name} goes back to ${e.to}` : `\u{1F4A8} Round wasted! ${name} goes back off the board`, "snake", 3e3);
        await this.anim({ kind: "wiggle", playerIndex: i, duration: 0.65 });
        if (e.from !== e.to) {
          await this.anim({ kind: "return", playerIndex: i, duration: 0.8, fromSquare: e.from, toSquare: e.to });
          p.square = e.to;
        } else await this.wait(0.9);
        await this.wait(0.5);
        this.note = `\u{1F4A8} Past 122 \u2014 round wasted${e.to ? ", back to " + e.to : ""}`;
      } else if (e.t === "finish") {
        this.boardScene.triggerVictoryParticles();
        await this.wait(0.5);
        if (gen !== this.gen) return;
        await this.celebrate(i, e.rank);
      }
      if (gen !== this.gen) return;
      this.boardScene.coins.layoutAllResting(this.players);
    }
  }
  // ====================================================================== celebration card
  celebDone = null;
  celebT;
  /** Celebration card for a player who has just finished: their pawn, name, place, confetti and a tune.
   *  Resolves when Continue is tapped (during a replay it closes by itself after a moment). */
  celebrate(i, rank) {
    const q = this.g.players[i];
    const place = Math.max(1, rank || 1);
    $("celebTitle").textContent = place === 1 ? "Winner!" : "Finished!";
    const img = $("celebCoin");
    const shot = this.boardScene.coins.snapshot(i);
    const pal = PALETTE_BY_ID.get(q.color);
    if (shot) {
      img.src = shot;
      img.style.display = "";
      $("celebDot").style.display = "none";
    } else {
      img.style.display = "none";
      const dot = $("celebDot");
      dot.style.display = "";
      dot.style.background = `radial-gradient(circle at 35% 30%, #fff8 0, ${pal ? pal.cssColor : "#d4a42a"} 45%, #0006 100%)`;
    }
    $("celebBadge").textContent = ["\u{1F947}", "\u{1F948}", "\u{1F949}"][place - 1] || "\u{1F3C5}";
    $("celebName").textContent = q.name;
    $("celebSub").textContent = `reaches Paramapadham in ${ordinal(place)} place` + (this.g.over ? " \xB7 game over" : "");
    const box = $("confetti");
    box.innerHTML = "";
    const COLS = ["#ffd24a", "#ff5a7a", "#4ac8ff", "#7dff8a", "#c78cff", "#ff9a3c", "#ffffff"];
    for (let k = 0; k < 90; k++) {
      const c = document.createElement("i");
      const w = 6 + Math.random() * 8;
      c.style.cssText = `left:${Math.random() * 100}%;width:${w}px;height:${w * 0.5}px;background:${COLS[k % COLS.length]};animation-duration:${2.6 + Math.random() * 2.4}s;animation-delay:${-Math.random() * 4}s;--dx:${Math.round(Math.random() * 120 - 60)}px;--rot:${Math.round(Math.random() * 720 - 360)}deg`;
      box.appendChild(c);
    }
    this.audio.duckMusic(place === 1 ? 6500 : 4500);
    this.audio.play(place === 1 ? "celebrate_first" : "celebrate", 0.95);
    vibrateLight(120);
    this.hud.show("celebO");
    window.setTimeout(() => $("celebGo").focus({ preventScroll: true }), 60);
    return new Promise((res) => {
      this.celebDone = res;
      window.clearTimeout(this.celebT);
      if (this.replay) this.celebT = window.setTimeout(() => this.closeCelebrate(), 2800);
    });
  }
  closeCelebrate() {
    window.clearTimeout(this.celebT);
    this.hud.hide("celebO");
    $("confetti").innerHTML = "";
    const done = this.celebDone;
    this.celebDone = null;
    if (done) done();
  }
  // ====================================================================== turn flow (as the 2D game)
  testBadge() {
    this.hud.setTestBadge(this.forced ? this.forced.length : 0);
  }
  forcedRoll() {
    if (!this.forced || !this.forced.length) return null;
    const v = this.forced.shift();
    this.testBadge();
    const f = FACES[v] || FACES[2];
    return { a: f[0], b: f[1], v: FACES[v] ? v : 2 };
  }
  async doRoll(given) {
    const g = this.g;
    if (!g || this.busy || this.hold && !given || !E2.canRoll(g)) return false;
    if (this.replay && !given) return false;
    const gen = this.gen;
    this.audio.unlock();
    this.actor = this.noteBy = this.lastActor = g.turn;
    this.busy = true;
    this.note = "";
    this.rollVal = "";
    this.boardScene.clearVictoryParticles();
    this.refresh();
    const r = given || this.forcedRoll() || E2.rollValue();
    vibrateLight(18);
    this.audio.play("dice_roll", 0.85, 0.94 + Math.random() * 0.12);
    await new Promise((res) => this.diceTray.startRoll(r.a, r.b, res));
    if (gen !== this.gen) return false;
    this.rollVal = String(r.v);
    const turnBefore = g.turn;
    const ev = E2.applyRoll(g, r);
    this.recEv({ k: "roll", a: r.a, b: r.b, v: r.v });
    if (g.mode === "total" && g.series) this.note = `${r.v} \u2014 roll again`;
    this.refresh();
    await this.play(ev, gen);
    if (gen !== this.gen) return false;
    if (!g.series && g.last && g.last.wasted && !this.note) this.note = "\u{1F4A8} Past 122 \u2014 round wasted";
    if (g.series && g.turn === turnBefore) this.audio.play("turn_chime", 0.5, 1.18);
    this.busy = false;
    this.save();
    this.layout();
    this.refresh();
    this.afterStep();
    return true;
  }
  afterStep() {
    if (this.replay || !this.g) return;
    if (this.g.phase === "ask") return this.hud.showAsk(this.g);
    if (this.g.over) return this.showWin();
    this.aiKick();
  }
  aiKick() {
    window.clearTimeout(this.aiT);
    this.aiT = window.setTimeout(() => {
      const g = this.g;
      if (g && !this.busy && !this.hold && !this.replay && !this.hud.overlayOpen() && g.phase === "roll" && E2.cur(g).auto) void this.doRoll();
    }, 700);
  }
  showWin() {
    this.hud.showWin(this.g);
    this.refresh();
  }
  canHumanRoll() {
    const g = this.g;
    return !!g && !this.busy && !this.hold && !this.replay && E2.canRoll(g) && !E2.cur(g).auto && !this.hud.overlayOpen();
  }
  message() {
    const g = this.g;
    const p = E2.cur(g);
    const pre = this.note ? (this.noteBy !== g.turn && !this.busy ? g.players[this.noteBy].name + ": " : "") + this.note + " \xB7 " : "";
    if (g.over) return "Tap \u2630 for a new game";
    if (this.busy) return this.note || "";
    if (this.replay) return "\u25B6 Replaying the recording\u2026";
    if (g.phase === "next") return pre + "Turn over \u2014 tap Next \u279C";
    if (g.phase === "ask") return "";
    if (g.series) return pre + (g.msg || "Roll again");
    if (p.auto) return pre + "Computer is rolling\u2026";
    if (p.pos === 0) return pre + "Roll a 1 (\u0BA4\u0BBE\u0BAF\u0BAE\u0BCD) to enter the board";
    if (p.pos >= E2.ZONE) return pre + "Only 1s count now";
    return pre + "Tap the dice to roll";
  }
  refresh() {
    const g = this.g;
    if (!g) return;
    const ti = this.busy ? this.actor : g.turn;
    if (!this.busy && !g.over && this.players.length && ti !== this.focusTurn) {
      const zoomed = this.boardScene.isFollowing();
      const first = this.focusTurn < 0;
      this.focusTurn = ti;
      const holdMs = first || this.replay ? 0 : zoomed ? 2e3 : g.autoPass ? 1500 : 0;
      if (holdMs) {
        this.hold = true;
        window.clearTimeout(this.holdT);
        this.holdT = window.setTimeout(() => {
          this.hold = false;
          this.refresh();
          this.aiKick();
        }, holdMs);
      }
      if (!first) this.audio.play("turn_chime", 0.45, 0.96);
    }
    const cp = E2.cur(g);
    this.hud.render({
      g,
      disp: this.players.map((p) => p.square),
      busy: this.busy,
      actor: this.actor,
      canRoll: this.canHumanRoll(),
      cpuRolling: !g.over && !this.replay && cp.auto && g.phase === "roll",
      message: this.message(),
      rollVal: this.rollVal
    });
    this.boardScene.coins.setActivePlayer(g.over ? -1 : ti);
    this.syncWindowState();
  }
  // ====================================================================== setup / new game
  openSetup() {
    this.hud.openSetup(this.hasSave());
  }
  startGame(random) {
    const c = this.hud.chosen();
    this.stopRecording();
    this.newGameState(random ? E2.randomGame(c.seats, { mode: c.mode, autoPass: c.autoPass }) : E2.newGame(c.seats, { mode: c.mode, autoPass: c.autoPass }));
    this.forced = null;
    this.testBadge();
    this.hud.hide("setup");
    this.save();
    this.refresh();
    this.audio.play("turn_chime", 0.65);
    if (random) this.hud.toast("\u{1F3B2} Random start \u2014 everyone is somewhere on the board already");
    else this.hud.showBanner(`${this.g.players[0].name}'s turn \u2014 roll a 1 to enter!`);
    if (c.record) this.startRecording();
    this.aiKick();
  }
  /** Puts a new engine state on the board (new game, saved game, recording). */
  newGameState(x) {
    this.gen++;
    if (this.celebDone || this.hud.shown("celebO")) this.closeCelebrate();
    this.busy = false;
    window.clearTimeout(this.aiT);
    this.boardScene.clearVictoryParticles();
    this.g = x;
    this.note = "";
    this.rollVal = "";
    this.audio.unlock();
    this.buildCoins();
  }
  resume() {
    let x = null;
    try {
      x = JSON.parse(safeLoadSetting(KEY.save, "null"));
    } catch {
      x = null;
    }
    if (!x || E2.validate(x)) {
      this.hud.toast("The saved game could not be read");
      return;
    }
    this.newGameState(x);
    this.hud.hide("setup");
    this.refresh();
    this.afterStep();
  }
  // ====================================================================== save / load / record / replay (2D file formats)
  downloadJSON(obj, name) {
    const blob = new Blob([JSON.stringify(obj, null, 1)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      URL.revokeObjectURL(a.href);
      a.remove();
    }, 1500);
  }
  chooseFile(cb) {
    this.filePick = cb;
    $("fileIn").click();
  }
  inProgress() {
    const g = this.g;
    return !!g && !g.over && !this.hud.shown("setup") && g.players.some((p) => p.pos > 0);
  }
  saveToFile() {
    if (!this.g) return;
    this.downloadJSON(
      { app: "paramapadham", type: "save", version: 1, savedAt: (/* @__PURE__ */ new Date()).toISOString(), game: E2.clone(this.g) },
      `paramapadham-${stamp()}.json`
    );
    this.hud.toast("Game saved to your Downloads");
  }
  loadFlow() {
    const fromSetup = this.hud.shown("setup");
    this.chooseFile(async (d) => {
      if (!d || d.app !== "paramapadham") return this.hud.toast("That is not a Paramapadham file");
      if (d.type === "recording") return this.hud.toast('That file is a recording \u2014 use "Play a recording"');
      const x = d.game;
      const err = E2.validate(x);
      if (err) return this.hud.toast("Cannot load: " + err, 4e3);
      if (this.inProgress() && !fromSetup && !await this.hud.confirmBox("Load saved game?", "This will replace the current game.", "Load saved game")) return;
      this.stopRecording(true);
      this.hud.closeOverlays();
      this.newGameState(x);
      this.forced = d.test && Array.isArray(d.test.rolls) ? d.test.rolls.slice() : null;
      this.testBadge();
      this.save();
      this.refresh();
      if (d.test) {
        await this.hud.confirmBox(
          "\u{1F9EA} " + d.test.title,
          d.test.expect + (this.forced && this.forced.length ? `

The dice will show: ${this.forced.join(", ")} (then random).` : ""),
          "Start test",
          null
        );
        this.refresh();
        this.afterStep();
      } else {
        this.hud.toast("Saved game loaded \u2014 carry on!");
        this.afterStep();
      }
    });
  }
  persistRec() {
    safeSaveSetting(KEY.rec, this.rec ? JSON.stringify(this.rec) : "null");
  }
  recLabel() {
    $("mRec").textContent = this.rec ? `\u23F9 Stop recording & save (${this.rec.events.length} steps)` : "\u23FA Start recording";
    $("recDot").classList.toggle("on", !!this.rec && !this.replay);
  }
  startRecording() {
    if (!this.g) return;
    this.rec = { startedAt: (/* @__PURE__ */ new Date()).toISOString(), start: E2.clone(this.g), events: [] };
    this.persistRec();
    this.recLabel();
    this.hud.toast("\u23FA Recording started");
  }
  stopRecording(silent = false) {
    if (!this.rec) return;
    const r = this.rec;
    this.rec = null;
    this.persistRec();
    this.recLabel();
    if (!r.events.length) {
      if (!silent) this.hud.toast("Nothing was recorded");
      return;
    }
    this.downloadJSON(
      { app: "paramapadham", type: "recording", version: 1, recordedAt: r.startedAt, steps: r.events.length, start: r.start, events: r.events },
      `paramapadham-recording-${stamp()}.json`
    );
    this.hud.toast(`Recording saved to Downloads (${r.events.length} steps)`);
  }
  recEv(e) {
    if (!this.rec || this.replay) return;
    this.rec.events.push(e);
    this.persistRec();
    this.recLabel();
    if (this.g.over) setTimeout(() => this.stopRecording(), 1500);
  }
  setPauseIcon() {
    $("rPause").innerHTML = this.R.paused ? ICON_PLAY : ICON_PAUSE;
    $("rPause").setAttribute("aria-label", this.R.paused ? "Play" : "Pause");
  }
  playFlow() {
    const fromSetup = this.hud.shown("setup");
    this.chooseFile(async (d) => {
      if (!d || d.app !== "paramapadham") return this.hud.toast("That is not a Paramapadham file");
      if (d.type !== "recording" || !Array.isArray(d.events)) return this.hud.toast('That file is a saved game \u2014 use "Load saved game"');
      const err = E2.validate(d.start);
      if (err) return this.hud.toast("Cannot play: " + err, 4e3);
      if (this.inProgress() && !fromSetup && !await this.hud.confirmBox("Play the recording?", "Playing the recording will replace the current game.", "Play recording"))
        return;
      this.stopRecording(true);
      this.hud.closeOverlays();
      void this.playRecording(d);
    });
  }
  sleep(ms) {
    return new Promise((r) => setTimeout(r, ms));
  }
  async playRecording(d) {
    this.newGameState(d.start);
    this.forced = null;
    this.testBadge();
    this.replay = true;
    this.R.paused = false;
    this.R.stop = false;
    $("shield").classList.add("on");
    $("rbar").classList.add("on");
    document.body.classList.add("replaying");
    this.setPauseIcon();
    this.recLabel();
    this.refresh();
    await this.sleep(900);
    const n = d.events.length;
    let ok = true;
    for (let i = 0; i < n; i++) {
      while (this.R.paused && !this.R.stop) await this.sleep(100);
      if (this.R.stop) break;
      $("rInfo").textContent = `\u25B6 Replay ${i + 1} / ${n}`;
      while (this.hold && !this.R.stop) await this.sleep(50);
      if (!await this.replayStep(d.events[i])) {
        ok = false;
        this.hud.toast(`Recording stopped at step ${i + 1}: it does not match the game`, 5e3);
        break;
      }
      await this.sleep(500);
    }
    this.replay = false;
    $("shield").classList.remove("on");
    $("rbar").classList.remove("on");
    document.body.classList.remove("replaying");
    this.recLabel();
    this.save();
    this.refresh();
    if (ok && !this.R.stop) {
      this.hud.toast("Replay finished \u2014 you can carry on playing from here");
      setTimeout(() => this.g.over ? this.showWin() : this.afterStep(), 600);
    } else this.afterStep();
  }
  async replayStep(e) {
    const g = this.g;
    if (e.k === "roll") {
      if (!E2.canRoll(g) || !FACES[e.v]) return false;
      return await this.doRoll({ a: e.a, b: e.b, v: e.v });
    }
    if (e.k === "next") {
      const okk = E2.next(g);
      this.note = "";
      this.layout();
      this.refresh();
      return okk;
    }
    if (e.k === "answer") {
      if (g.phase !== "ask") return false;
      this.hud.toast(e.yes ? "\u2714 Carry on playing" : "\u2716 Game ended", 1400);
      E2.answer(g, !!e.yes);
      this.layout();
      this.refresh();
      return true;
    }
    if (e.k === "autoPass") {
      g.autoPass = !!e.on;
      if (g.autoPass && g.phase === "next") E2.next(g);
      this.hud.toast("Auto-pass " + (g.autoPass ? "on" : "off"), 1200);
      this.layout();
      this.refresh();
      return true;
    }
    return false;
  }
  // ====================================================================== buttons and screens
  soundLabel() {
    const on = !this.audio.isMuted();
    $("soundBtn").textContent = on ? "\u{1F50A}" : "\u{1F507}";
    $("mSound").textContent = (on ? "\u{1F50A}" : "\u{1F507}") + " Sound: " + (on ? "On" : "Off");
  }
  toggleSound() {
    this.audio.unlock();
    this.audio.toggleMute();
    this.soundLabel();
    if (!this.audio.isMuted()) this.audio.playEnter();
  }
  toggleZoom() {
    const on = !this.boardScene.isFollowing();
    this.boardScene.setFollow(on, this.focusCoinPos() ?? void 0);
    $("zoomBtn").textContent = on ? "\u{1F50E}" : "\u{1F50D}";
    $("zoomBtn").classList.toggle("on", on);
  }
  focusCoinPos() {
    if (!this.g || !this.players.length) return null;
    const i = this.busy ? this.actor : this.hold ? this.lastActor : this.g.turn;
    const coin = this.boardScene.coins.getCoin(i);
    return coin ? coin.root.position.clone() : null;
  }
  openRules(from) {
    this.rulesFrom = from;
    this.hud.closeOverlays();
    this.hud.show("rules");
  }
  closeRules() {
    this.hud.hide("rules");
    if (this.rulesFrom === "setup") this.hud.show("setup");
    else this.backToGame();
  }
  openInfo(id, from) {
    this.infoFrom = from;
    this.hud.closeOverlays();
    this.hud.show(id);
  }
  closeInfo(id) {
    this.hud.hide(id);
    if (this.infoFrom === "setup") this.hud.show("setup");
    else if (this.infoFrom === "menu") this.hud.show("menu");
    else this.backToGame();
  }
  backToGame() {
    this.refresh();
    this.aiKick();
  }
  click() {
    this.audio.unlock();
    this.audio.play("ui_click", 0.5);
  }
  bindUi() {
    const on = (id, fn, sound = true) => {
      $(id).addEventListener("click", () => {
        if (sound) this.click();
        fn();
      });
    };
    on("btn-reset-view", () => {
      if (this.boardScene.isFollowing()) this.toggleZoom();
      else this.boardScene.resetView();
    });
    on("zoomBtn", () => this.toggleZoom());
    on("soundBtn", () => this.toggleSound(), false);
    on("menuBtn", () => {
      this.refresh();
      this.hud.show("menu");
    });
    $("dice-tray-wrap").addEventListener("click", () => {
      if (this.g && !E2.cur(this.g).auto) void this.doRoll();
    });
    on("nextBtn", () => {
      if (this.g && !this.replay && E2.next(this.g)) {
        this.recEv({ k: "next" });
        this.note = "";
        this.save();
        this.layout();
        this.refresh();
        this.aiKick();
      }
    });
    on("mClose", () => {
      this.hud.hide("menu");
      this.backToGame();
    });
    on("mAuto", () => {
      const g = this.g;
      if (!g) return;
      g.autoPass = !g.autoPass;
      this.recEv({ k: "autoPass", on: g.autoPass });
      if (g.autoPass && g.phase === "next") E2.next(g);
      this.save();
      this.layout();
      this.refresh();
    });
    on("mSound", () => this.toggleSound(), false);
    on("mFull", () => this.toggleFull());
    on("mNew", () => {
      this.hud.hide("menu");
      this.openSetup();
    });
    on("mRules", () => this.openRules("menu"));
    on("mPHist", () => this.openInfo("phist", "menu"));
    on("mHist", () => this.openInfo("hist", "menu"));
    on("mSave", () => this.saveToFile());
    on("mLoad", () => this.loadFlow());
    on("mRec", () => {
      if (this.rec) this.stopRecording();
      else this.startRecording();
      this.hud.hide("menu");
      this.backToGame();
    });
    on("mPlay", () => this.playFlow());
    on("rulesClose", () => this.closeRules());
    on("phClose", () => this.closeInfo("phist"));
    on("hClose", () => this.closeInfo("hist"));
    on("startBtn", () => this.startGame(false));
    on("randBtn", () => this.startGame(true));
    on("resumeBtn", () => this.resume());
    on("loadBtn2", () => this.loadFlow());
    on("playBtn2", () => this.playFlow());
    on("rulesBtn2", () => this.openRules("setup"));
    on("phBtn2", () => this.openInfo("phist", "setup"));
    on("askYes", () => {
      this.hud.hide("askO");
      E2.answer(this.g, true);
      this.recEv({ k: "answer", yes: true });
      this.save();
      this.layout();
      this.refresh();
      this.afterStep();
    });
    on("askNo", () => {
      this.hud.hide("askO");
      E2.answer(this.g, false);
      this.recEv({ k: "answer", yes: false });
      this.save();
      this.refresh();
      this.showWin();
    });
    on("winNew", () => {
      this.hud.hide("winO");
      this.openSetup();
    });
    on("winClose", () => this.hud.hide("winO"));
    on("celebGo", () => {
      this.audio.unlock();
      this.closeCelebrate();
    }, false);
    on("rPause", () => {
      this.R.paused = !this.R.paused;
      this.setPauseIcon();
    });
    on("rStop", () => {
      this.R.stop = true;
      this.R.paused = false;
      this.hud.toast("Replay stopped \u2014 the game stays at this point");
    });
    $("fileIn").onchange = (e) => {
      const input = e.target;
      const f = input.files?.[0];
      input.value = "";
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
    window.addEventListener("keydown", (e) => {
      const tag = document.activeElement?.tagName || "";
      if (/INPUT|TEXTAREA|SELECT|BUTTON/.test(tag) || this.hud.overlayOpen() || !this.g) return;
      if (e.code === "Space" || e.code === "Enter") {
        e.preventDefault();
        if (!E2.cur(this.g).auto) void this.doRoll();
      } else if (e.code === "KeyR") {
        this.boardScene.resetView();
      }
    });
    window.addEventListener("resize", () => {
      this.boardScene.resize();
      this.diceTray.resize();
    });
    window.addEventListener("pointerdown", () => this.audio.unlock(), { passive: true });
  }
  // ====================================================================== full screen, keep awake, phone back button (as 2D)
  fsEl() {
    return document.fullscreenElement || document.webkitFullscreenElement || null;
  }
  fsAvail() {
    const d = document.documentElement;
    return !!(d.requestFullscreen || d.webkitRequestFullscreen);
  }
  enterFull() {
    const d = document.documentElement;
    const f = d.requestFullscreen || d.webkitRequestFullscreen;
    if (!f) return Promise.reject();
    try {
      return Promise.resolve(f.call(d, { navigationUI: "hide" }));
    } catch (e) {
      return Promise.reject(e);
    }
  }
  exitFull() {
    const f = document.exitFullscreen || document.webkitExitFullscreen;
    if (f && this.fsEl()) f.call(document);
  }
  fullLabel() {
    $("mFull").textContent = "\u26F6 Full screen: " + (this.fullPref ? "On" : "Off");
  }
  toggleFull() {
    this.fullPref = !this.fullPref;
    if (this.fullPref) {
      if (!this.fsAvail()) this.hud.toast("This browser cannot go full screen");
      else this.enterFull().catch(() => {
      });
    } else {
      this.exitFull();
      this.hud.toast("Full screen off");
    }
    safeSaveSetting(KEY.full, this.fullPref ? "1" : "0");
    this.fullLabel();
  }
  keepAwake() {
    try {
      const nav = navigator;
      if ("wakeLock" in nav && document.visibilityState === "visible" && !this.wake)
        nav.wakeLock.request("screen").then((w) => {
          this.wake = w;
          w.addEventListener("release", () => this.wake = null);
        }).catch(() => {
        });
    } catch {
    }
  }
  armBack() {
    if (!this.backArmed && !this.leaving && !this.hud.shown("exitO")) {
      try {
        history.pushState({ pp3d: 1 }, "");
        this.backArmed = true;
      } catch {
      }
    }
  }
  bindAppShell() {
    ["fullscreenchange", "webkitfullscreenchange"].forEach(
      (ev) => document.addEventListener(ev, () => {
        this.fullLabel();
        setTimeout(() => {
          this.boardScene.resize();
          this.diceTray.resize();
        }, 120);
      })
    );
    document.addEventListener(
      "pointerdown",
      (e) => {
        if (!this.fullPref || this.fsEl() || !this.fsAvail() || this.leaving) return;
        const t = e.target;
        if (t && t.closest && t.closest("#loadBtn2,#mLoad,#playBtn2,#mPlay")) return;
        this.enterFull().catch(() => {
        });
      },
      true
    );
    document.addEventListener("visibilitychange", () => this.keepAwake());
    document.addEventListener("pointerdown", () => this.keepAwake(), { once: true });
    document.addEventListener("pointerdown", () => this.armBack(), true);
    const shown = (id) => this.hud.shown(id);
    window.addEventListener("popstate", () => {
      this.backArmed = false;
      if (this.leaving || shown("exitO")) return;
      if (shown("pickO")) {
        this.hud.hide("pickO");
        return this.armBack();
      }
      if (shown("askO")) return this.armBack();
      if (shown("celebO")) {
        this.closeCelebrate();
        return this.armBack();
      }
      if (shown("confO")) {
        ($("confNo").style.display !== "none" ? $("confNo") : $("confOk")).click();
        return this.armBack();
      }
      if (shown("phist")) {
        this.closeInfo("phist");
        return this.armBack();
      }
      if (shown("hist")) {
        this.closeInfo("hist");
        return this.armBack();
      }
      if (this.replay && !this.R.paused) {
        this.R.paused = true;
        this.setPauseIcon();
      }
      if (shown("rules")) {
        this.closeRules();
        return this.armBack();
      }
      const top = ["winO", "menu"].find(shown);
      if (top) {
        this.hud.hide(top);
        this.backToGame();
        return this.armBack();
      }
      if (shown("setup") && this.g && !this.g.over && this.g.players.some((p) => p.pos > 0)) {
        this.hud.hide("setup");
        this.backToGame();
        return this.armBack();
      }
      this.hud.closeOverlays();
      this.hud.show("exitO");
    });
    $("exStay").onclick = () => {
      this.hud.hide("exitO");
      if (this.g && !this.g.over && this.g.players.some((p) => p.pos > 0)) this.backToGame();
      else this.openSetup();
      this.armBack();
    };
    $("exLeave").onclick = () => {
      this.save();
      this.leaving = true;
      this.hud.hide("exitO");
      if (this.fsEl()) this.exitFull();
      try {
        window.close();
      } catch {
      }
      this.hud.show("byeO");
    };
    $("byeO").onclick = () => {
      this.leaving = false;
      this.hud.hide("byeO");
      if (!this.g || this.g.over) this.openSetup();
      this.armBack();
    };
  }
  // ====================================================================== animation loop
  stepSimulation(dt) {
    this.pollGamepad();
    const a = this.activeAnim;
    if (!a) return;
    a.elapsed += dt;
    const finish = () => {
      this.activeAnim = null;
      a.done();
    };
    if (a.kind === "wait") {
      if (a.elapsed >= a.duration) finish();
      return;
    }
    const coin = this.boardScene.coins.getCoin(a.playerIndex);
    if (!coin) return finish();
    if (a.kind === "hop" && a.pathSquares) {
      const stepIdx = a.stepIndex ?? 0;
      const fromSq = stepIdx === 0 ? a.fromSquare ?? 0 : a.pathSquares[stepIdx - 1];
      const toSq = a.pathSquares[stepIdx];
      const t = Math.min(1, a.elapsed / a.duration);
      coin.root.position.copy(this.boardScene.coins.getSquareHopPos(fromSq, toSq, t, this.players, a.playerIndex));
      if (t >= 1) {
        this.audio.play("coin_hop", 0.65, 0.96 + Math.min(stepIdx, 12) * 0.04);
        if (stepIdx + 1 < a.pathSquares.length) {
          a.stepIndex = stepIdx + 1;
          a.elapsed = 0;
          a.duration = 0.24;
        } else finish();
      }
    } else if (a.kind === "ladder" && a.ladderFoot !== void 0) {
      const t = Math.min(1, a.elapsed / a.duration);
      coin.root.position.copy(this.boardScene.ladders.getClimbPoint(a.ladderFoot, t));
      const ladder = this.boardScene.ladders.getLadderByFoot(a.ladderFoot);
      const rungs = ladder ? ladder.rungCount : 6;
      const rungIdx = Math.floor(t * rungs);
      if (rungIdx !== a.lastRungSound && rungIdx < rungs) {
        a.lastRungSound = rungIdx;
        this.audio.play("ladder_step", 0.62, 0.92 + rungIdx / Math.max(1, rungs) * 0.35);
      }
      if (t >= 1) finish();
    } else if (a.kind === "snake" && a.snakeHead !== void 0) {
      const totalT = Math.min(1, a.elapsed / a.duration);
      const headPos = this.boardScene.snakes.getSpinePoint(a.snakeHead, 0);
      const tailPos = this.boardScene.snakes.getSpinePoint(a.snakeHead, 1);
      if (totalT < 0.24) {
        const u = totalT / 0.24;
        this.boardScene.snakes.setSwallowState(a.snakeHead, 0, u * 0.45, Math.sin(u * Math.PI * 0.85));
        coin.root.visible = true;
        coin.root.position.lerp(headPos, Math.min(1, u * 1.4));
        coin.model.scale.setScalar(coin.baseScale * Math.max(0.08, 1 - u * 0.92));
      } else if (totalT < 0.88) {
        if (!a.swallowSoundPlayed) {
          a.swallowSoundPlayed = true;
          this.audio.play("snake_swallow", 0.88);
        }
        coin.root.visible = false;
        const u = (totalT - 0.24) / (0.88 - 0.24);
        this.boardScene.snakes.setSwallowState(a.snakeHead, u * u * (3 - 2 * u), 1, Math.max(0, 1 - u * 5));
      } else {
        const u = (totalT - 0.88) / 0.12;
        this.boardScene.snakes.setSwallowState(a.snakeHead, 1, Math.max(0, 1 - u), 0);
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
    } else if (a.kind === "wiggle") {
      const t = Math.min(1, a.elapsed / a.duration);
      coin.model.rotation.z = Math.sin(t * Math.PI * 5) * 0.32 * (1 - t);
      if (t >= 1) {
        coin.model.rotation.z = 0;
        finish();
      }
    } else if (a.kind === "return") {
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
  pollGamepad() {
    if (!this.g || !navigator.getGamepads) return;
    let pressed = false;
    for (const pad of navigator.getGamepads()) {
      if (pad && pad.buttons[0]?.pressed) {
        pressed = true;
        break;
      }
    }
    if (pressed && !this.gamepadWasPressed && !this.hud.overlayOpen() && !E2.cur(this.g).auto) void this.doRoll();
    this.gamepadWasPressed = pressed;
  }
  syncWindowState() {
    if (!window.game || !this.g) return;
    const g = this.g;
    const screen = this.hud.shown("setup") ? "title" : g.over ? "gameover" : "playing";
    const kind = this.activeAnim?.kind;
    const phase = this.busy ? kind === "snake" ? "swallowing" : kind === "ladder" ? "climbing" : kind === "return" ? "returning" : kind ? "moving" : "rolling" : g.over ? "victory" : g.phase === "next" ? "next" : g.phase === "ask" ? "ask" : E2.cur(g).auto ? "ai_thinking" : "idle";
    const first = g.players.find((q) => q.rank === 1);
    window.game.state = {
      screen,
      phase,
      score: g.players[0]?.pos ?? 0,
      lives: 1,
      currentPlayer: g.turn,
      players: g.players.map((q, i) => ({
        name: q.name,
        color: q.color,
        square: this.players[i]?.square ?? q.pos,
        isAI: !!q.auto,
        finishedRank: q.rank ?? null
      })),
      lastRoll: this.rollVal ? Number(this.rollVal) : null,
      winner: first ? first.name : null,
      mode: g.mode,
      autoPass: g.autoPass,
      busy: this.busy,
      over: g.over
    };
  }
  registerWindowHandle() {
    window.game = {
      state: { screen: "title", phase: "idle", score: 0, lives: 1, currentPlayer: 0, players: [], lastRoll: null, winner: null },
      sim: (seconds) => {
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
      rollDice: (d1, d2) => {
        if (d1 === void 0 || d2 === void 0) {
          void this.doRoll();
          return;
        }
        const v = d1 + d2 === 0 ? 12 : d1 + d2;
        void this.doRoll({ a: d1, b: d2, v });
      },
      teleportPlayer: (playerIndex, square) => {
        const q = this.g?.players[playerIndex];
        if (!q || this.busy) return;
        q.pos = Math.max(0, Math.min(132, square));
        this.layout();
        this.refresh();
      },
      engine: () => this.g
    };
  }
  loop = (time) => {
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
};
document.fonts?.ready?.catch(() => {
}).finally(() => {
  new ParamapadhamGame();
});
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vc3JjL21haW4udHMiLCAiLi4vc3JjL2VuZ2luZS5qcyIsICIuLi9zcmMvcGxhdGZvcm0udHMiLCAiLi4vc3JjL2F1ZGlvLnRzIiwgIi4uL3NyYy9ib2FyZERhdGEudHMiLCAiLi4vc3JjL3NjZW5lL0JvYXJkU2NlbmUudHMiLCAiLi4vc3JjL3NjZW5lL0NvaW5zM0QudHMiLCAiLi4vc3JjL3NjZW5lL0xhZGRlcnMzRC50cyIsICIuLi9zcmMvc2NlbmUvU25ha2VzM0QudHMiLCAiLi4vc3JjL3NjZW5lL0RpY2VUcmF5M0QudHMiLCAiLi4vc3JjL3VpL0h1ZENvbnRyb2xsZXIudHMiXSwKICAic291cmNlc0NvbnRlbnQiOiBbImltcG9ydCAqIGFzIFRIUkVFIGZyb20gJ3RocmVlJztcbmltcG9ydCBFbmdpbmUgZnJvbSAnLi9lbmdpbmUuanMnO1xuaW1wb3J0IHsgQXVkaW9NYW5hZ2VyIH0gZnJvbSAnLi9hdWRpbyc7XG5pbXBvcnQgeyBQQUxFVFRFX0JZX0lEIH0gZnJvbSAnLi9ib2FyZERhdGEnO1xuaW1wb3J0IHsgc2FmZUxvYWRTZXR0aW5nLCBzYWZlU2F2ZVNldHRpbmcsIHZpYnJhdGVMaWdodCB9IGZyb20gJy4vcGxhdGZvcm0nO1xuaW1wb3J0IHsgQm9hcmRTY2VuZSB9IGZyb20gJy4vc2NlbmUvQm9hcmRTY2VuZSc7XG5pbXBvcnQgeyBEaWNlVHJheTNEIH0gZnJvbSAnLi9zY2VuZS9EaWNlVHJheTNEJztcbmltcG9ydCB7IFBsYXllclN0YXRlLCBTY3JlZW5Nb2RlLCBUdXJuUGhhc2UgfSBmcm9tICcuL3R5cGVzJztcbmltcG9ydCB7ICQsIEh1ZENvbnRyb2xsZXIsIG9yZGluYWwgfSBmcm9tICcuL3VpL0h1ZENvbnRyb2xsZXInO1xuXG4vKipcbiAqIFBhcmFtYXBhZGhhbSAzRC5cbiAqIFRoZSBydWxlcyBjb21lIGZyb20gdGhlIHNoYXJlZCBlbmdpbmUgKHNyYy9lbmdpbmUuanMsIGNvcGllZCB1bmNoYW5nZWQgZnJvbSB0aGUgMkQgZ2FtZSksIHNvIGJvdGggZ2FtZXNcbiAqIHBsYXkgZXhhY3RseSB0aGUgc2FtZSBhbmQgcmVhZCBlYWNoIG90aGVyJ3Mgc2F2ZWQgZ2FtZXMgYW5kIHJlY29yZGluZ3MuIFRoaXMgZmlsZSB0dXJucyB0aGUgZW5naW5lJ3NcbiAqIGV2ZW50cyBpbnRvIHRoZSAzRCBhbmltYXRpb25zIGFuZCBydW5zIHRoZSBzY3JlZW5zIChzZXR1cCwgbWVudSwgc2F2ZS9sb2FkLCByZWNvcmRpbmcsIHJlcGxheVx1MjAyNikuXG4gKi9cblxuY29uc3QgRSA9IEVuZ2luZTtcbi8vIFRoZSAyRCBnYW1lIHVzZXMgcHBfKiBrZXlzOyB0aGUgM0QgZ2FtZSBrZWVwcyBpdHMgb3duIHNvIHRoZSB0d28gbmV2ZXIgb3ZlcndyaXRlIGVhY2ggb3RoZXIncyBzYXZlZCBnYW1lLlxuY29uc3QgS0VZID0geyBzYXZlOiAncHAzZF9zYXZlJywgcmVjOiAncHAzZF9yZWMnLCBmdWxsOiAncHAzZF9mdWxsJyB9O1xuLy8gZGljZSBmYWNlcyB0aGF0IGdpdmUgZWFjaCB0b3RhbCwgZm9yIHRlc3QgZmlsZXMgdGhhdCBzZXQgdGhlIG5leHQgZGljZSB2YWx1ZXMgKHNhbWUgYXMgMkQpXG5jb25zdCBGQUNFUzogUmVjb3JkPG51bWJlciwgW251bWJlciwgbnVtYmVyXT4gPSB7IDE6IFsxLCAwXSwgMjogWzEsIDFdLCAzOiBbMiwgMV0sIDQ6IFsyLCAyXSwgNTogWzMsIDJdLCA2OiBbMywgM10sIDEyOiBbMCwgMF0gfTtcblxudHlwZSBSb2xsID0geyBhOiBudW1iZXI7IGI6IG51bWJlcjsgdjogbnVtYmVyIH07XG50eXBlIFJlY0V2ZW50ID0geyBrOiAncm9sbCc7IGE6IG51bWJlcjsgYjogbnVtYmVyOyB2OiBudW1iZXIgfSB8IHsgazogJ25leHQnIH0gfCB7IGs6ICdhbnN3ZXInOyB5ZXM6IGJvb2xlYW4gfSB8IHsgazogJ2F1dG9QYXNzJzsgb246IGJvb2xlYW4gfTtcblxuaW50ZXJmYWNlIEFjdGl2ZUFuaW0ge1xuICBraW5kOiAnaG9wJyB8ICdsYWRkZXInIHwgJ3NuYWtlJyB8ICdyZXR1cm4nIHwgJ3dpZ2dsZScgfCAnd2FpdCc7XG4gIHBsYXllckluZGV4OiBudW1iZXI7XG4gIGVsYXBzZWQ6IG51bWJlcjtcbiAgZHVyYXRpb246IG51bWJlcjtcbiAgcGF0aFNxdWFyZXM/OiBudW1iZXJbXTtcbiAgc3RlcEluZGV4PzogbnVtYmVyO1xuICBsYWRkZXJGb290PzogbnVtYmVyO1xuICBsYXN0UnVuZ1NvdW5kPzogbnVtYmVyO1xuICBzbmFrZUhlYWQ/OiBudW1iZXI7XG4gIHN3YWxsb3dTb3VuZFBsYXllZD86IGJvb2xlYW47XG4gIGZyb21TcXVhcmU/OiBudW1iZXI7XG4gIHRvU3F1YXJlPzogbnVtYmVyO1xuICBkb25lOiAoKSA9PiB2b2lkO1xufVxuXG5jb25zdCBJQ09OX1BBVVNFID1cbiAgJzxzdmcgdmlld0JveD1cIjAgMCAyMCAyMFwiIHdpZHRoPVwiMTZcIiBoZWlnaHQ9XCIxNlwiPjxyZWN0IHg9XCI0XCIgeT1cIjNcIiB3aWR0aD1cIjRcIiBoZWlnaHQ9XCIxNFwiIHJ4PVwiMVwiIGZpbGw9XCIjZmZlNGFkXCIvPjxyZWN0IHg9XCIxMlwiIHk9XCIzXCIgd2lkdGg9XCI0XCIgaGVpZ2h0PVwiMTRcIiByeD1cIjFcIiBmaWxsPVwiI2ZmZTRhZFwiLz48L3N2Zz4nO1xuY29uc3QgSUNPTl9QTEFZID0gJzxzdmcgdmlld0JveD1cIjAgMCAyMCAyMFwiIHdpZHRoPVwiMTZcIiBoZWlnaHQ9XCIxNlwiPjxwYXRoIGQ9XCJNNSAzIEwxNyAxMCBMNSAxNyBaXCIgZmlsbD1cIiNmZmU0YWRcIi8+PC9zdmc+JztcblxuY29uc3Qgc3RhbXAgPSAoKSA9PiB7XG4gIGNvbnN0IGQgPSBuZXcgRGF0ZSgpO1xuICBjb25zdCB6ID0gKG46IG51bWJlcikgPT4gU3RyaW5nKG4pLnBhZFN0YXJ0KDIsICcwJyk7XG4gIHJldHVybiBgJHtkLmdldEZ1bGxZZWFyKCl9LSR7eihkLmdldE1vbnRoKCkgKyAxKX0tJHt6KGQuZ2V0RGF0ZSgpKX0tJHt6KGQuZ2V0SG91cnMoKSl9JHt6KGQuZ2V0TWludXRlcygpKX1gO1xufTtcblxuY2xhc3MgUGFyYW1hcGFkaGFtR2FtZSB7XG4gIHByaXZhdGUgYm9hcmRTY2VuZTogQm9hcmRTY2VuZTtcbiAgcHJpdmF0ZSBkaWNlVHJheTogRGljZVRyYXkzRDtcbiAgcHJpdmF0ZSBhdWRpbzogQXVkaW9NYW5hZ2VyO1xuICBwcml2YXRlIGh1ZDogSHVkQ29udHJvbGxlcjtcblxuICAvLyBlbmdpbmUgc3RhdGUgKHRoZSBzYW1lIG9iamVjdCB0aGUgMkQgZ2FtZSBzYXZlcykgYW5kIHdoYXQgdGhlIDNEIGJvYXJkIHNob3dzXG4gIHByaXZhdGUgZzogYW55ID0gbnVsbDtcbiAgcHJpdmF0ZSBnZW4gPSAwOyAvLyBidW1wcyB3aGVuIGEgbmV3IGdhbWUgcmVwbGFjZXMgdGhlIGN1cnJlbnQgb25lLCBzbyBhIHJvbGwgc3RpbGwgYW5pbWF0aW5nIHN0b3BzXG4gIHByaXZhdGUgcGxheWVyczogUGxheWVyU3RhdGVbXSA9IFtdO1xuXG4gIHByaXZhdGUgYnVzeSA9IGZhbHNlO1xuICBwcml2YXRlIGFjdG9yID0gMDtcbiAgcHJpdmF0ZSBsYXN0QWN0b3IgPSAwO1xuICBwcml2YXRlIGhvbGQgPSBmYWxzZTtcbiAgcHJpdmF0ZSBob2xkVDogbnVtYmVyIHwgdW5kZWZpbmVkO1xuICBwcml2YXRlIGZvY3VzVHVybiA9IC0xO1xuICBwcml2YXRlIG5vdGUgPSAnJztcbiAgcHJpdmF0ZSBub3RlQnkgPSAwO1xuICBwcml2YXRlIHJvbGxWYWwgPSAnJztcbiAgcHJpdmF0ZSBmb3JjZWQ6IG51bWJlcltdIHwgbnVsbCA9IG51bGw7XG4gIHByaXZhdGUgcmVwbGF5ID0gZmFsc2U7XG4gIHByaXZhdGUgUiA9IHsgcGF1c2VkOiBmYWxzZSwgc3RvcDogZmFsc2UgfTtcbiAgcHJpdmF0ZSByZWM6IHsgc3RhcnRlZEF0OiBzdHJpbmc7IHN0YXJ0OiBhbnk7IGV2ZW50czogUmVjRXZlbnRbXSB9IHwgbnVsbCA9IG51bGw7XG4gIHByaXZhdGUgYWlUOiBudW1iZXIgfCB1bmRlZmluZWQ7XG4gIHByaXZhdGUgcnVsZXNGcm9tOiBzdHJpbmcgfCBudWxsID0gbnVsbDtcbiAgcHJpdmF0ZSBpbmZvRnJvbTogc3RyaW5nIHwgbnVsbCA9IG51bGw7XG4gIHByaXZhdGUgZmlsZVBpY2s6ICgoZDogYW55KSA9PiB2b2lkKSB8IG51bGwgPSBudWxsO1xuXG4gIHByaXZhdGUgcGF1c2VkID0gZmFsc2U7XG4gIHByaXZhdGUgYWN0aXZlQW5pbTogQWN0aXZlQW5pbSB8IG51bGwgPSBudWxsO1xuICBwcml2YXRlIHRpbWVyID0gbmV3IFRIUkVFLlRpbWVyKCk7XG4gIHByaXZhdGUgZ2FtZXBhZFdhc1ByZXNzZWQgPSBmYWxzZTtcblxuICAvLyBmdWxsIHNjcmVlbiAvIGJhY2sgYnV0dG9uXG4gIHByaXZhdGUgZnVsbFByZWYgPSBzYWZlTG9hZFNldHRpbmcoS0VZLmZ1bGwsICcxJykgIT09ICcwJztcbiAgcHJpdmF0ZSBiYWNrQXJtZWQgPSBmYWxzZTtcbiAgcHJpdmF0ZSBsZWF2aW5nID0gZmFsc2U7XG4gIHByaXZhdGUgd2FrZTogYW55ID0gbnVsbDtcblxuICBjb25zdHJ1Y3RvcigpIHtcbiAgICB0aGlzLmF1ZGlvID0gbmV3IEF1ZGlvTWFuYWdlcigpO1xuICAgIHRoaXMuYm9hcmRTY2VuZSA9IG5ldyBCb2FyZFNjZW5lKCQoJ2JvYXJkLWNhbnZhcycpIGFzIEhUTUxDYW52YXNFbGVtZW50KTtcbiAgICB0aGlzLmRpY2VUcmF5ID0gbmV3IERpY2VUcmF5M0QoJCgnZGljZS1jYW52YXMnKSBhcyBIVE1MQ2FudmFzRWxlbWVudCk7XG4gICAgdGhpcy5odWQgPSBuZXcgSHVkQ29udHJvbGxlcigpO1xuXG4gICAgdHJ5IHtcbiAgICAgIHRoaXMucmVjID0gSlNPTi5wYXJzZShzYWZlTG9hZFNldHRpbmcoS0VZLnJlYywgJ251bGwnKSk7XG4gICAgfSBjYXRjaCB7XG4gICAgICB0aGlzLnJlYyA9IG51bGw7XG4gICAgfVxuXG4gICAgdGhpcy5iaW5kVWkoKTtcbiAgICB0aGlzLmJpbmRBcHBTaGVsbCgpO1xuICAgIHRoaXMuc291bmRMYWJlbCgpO1xuICAgIHRoaXMuZnVsbExhYmVsKCk7XG4gICAgdGhpcy5yZWNMYWJlbCgpO1xuICAgIHRoaXMucmVnaXN0ZXJXaW5kb3dIYW5kbGUoKTtcbiAgICB2b2lkIHRoaXMuaW5pdEFzc2V0cygpO1xuICB9XG5cbiAgcHJpdmF0ZSBhc3luYyBpbml0QXNzZXRzKCk6IFByb21pc2U8dm9pZD4ge1xuICAgIGF3YWl0IFByb21pc2UuYWxsKFt0aGlzLmJvYXJkU2NlbmUuY29pbnMubG9hZE1vZGVsKCksIHRoaXMuZGljZVRyYXkubG9hZE1vZGVscygpXSk7XG4gICAgLy8gcHJldmlldyBjb2lucyBvbiB0aGUgYm9hcmQgYmVoaW5kIHRoZSBzZXR1cCBzY3JlZW5cbiAgICB0aGlzLmcgPSBFLm5ld0dhbWUoXG4gICAgICB0aGlzLmh1ZC5zZWF0c1N0LnNlYXRzLnNsaWNlKDAsIHRoaXMuaHVkLnNlYXRzU3QuY291bnQpLm1hcCgocykgPT4gKHsgbmFtZTogcy5uYW1lLCBjb2xvcjogcy5jb2xvciwgYXV0bzogcy5hdXRvIH0pKSxcbiAgICAgIHt9XG4gICAgKTtcbiAgICB0aGlzLmJ1aWxkQ29pbnMoKTtcbiAgICB0aGlzLm9wZW5TZXR1cCgpO1xuICAgIHRoaXMudGltZXIucmVzZXQoKTtcbiAgICByZXF1ZXN0QW5pbWF0aW9uRnJhbWUodGhpcy5sb29wKTtcbiAgfVxuXG4gIC8vID09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT0gc3RvcmFnZVxuICBwcml2YXRlIHNhdmUoKTogdm9pZCB7XG4gICAgaWYgKHRoaXMuZykgc2FmZVNhdmVTZXR0aW5nKEtFWS5zYXZlLCBKU09OLnN0cmluZ2lmeSh0aGlzLmcpKTtcbiAgfVxuICBwcml2YXRlIGhhc1NhdmUoKTogYm9vbGVhbiB7XG4gICAgdHJ5IHtcbiAgICAgIGNvbnN0IHMgPSBKU09OLnBhcnNlKHNhZmVMb2FkU2V0dGluZyhLRVkuc2F2ZSwgJ251bGwnKSk7XG4gICAgICByZXR1cm4gISFzICYmICFzLm92ZXIgJiYgIUUudmFsaWRhdGUocyk7XG4gICAgfSBjYXRjaCB7XG4gICAgICByZXR1cm4gZmFsc2U7XG4gICAgfVxuICB9XG5cbiAgLy8gPT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PSBjb2lucyBvbiB0aGUgM0QgYm9hcmRcbiAgcHJpdmF0ZSBidWlsZENvaW5zKCk6IHZvaWQge1xuICAgIGNvbnN0IGcgPSB0aGlzLmc7XG4gICAgdGhpcy5hY3RpdmVBbmltID0gbnVsbDtcbiAgICB0aGlzLnBsYXllcnMgPSBnLnBsYXllcnMubWFwKChxOiBhbnksIGk6IG51bWJlcikgPT4gKHtcbiAgICAgIGluZGV4OiBpLFxuICAgICAgY29uZmlnOiB7IGlkOiBxLmNvbG9yLCBuYW1lOiBxLm5hbWUsIGlzQUk6ICEhcS5hdXRvLCBwYWxldHRlOiBQQUxFVFRFX0JZX0lELmdldChxLmNvbG9yKSEgfSxcbiAgICAgIHNxdWFyZTogcS5wb3MsXG4gICAgfSkpO1xuICAgIHRoaXMuZm9jdXNUdXJuID0gLTE7XG4gICAgdGhpcy5ob2xkID0gZmFsc2U7XG4gICAgd2luZG93LmNsZWFyVGltZW91dCh0aGlzLmhvbGRUKTtcbiAgICB0aGlzLmJvYXJkU2NlbmUuY29pbnMucmVidWlsZEZvclBsYXllcnModGhpcy5wbGF5ZXJzKTtcbiAgICB0aGlzLmxheW91dCgpO1xuICB9XG5cbiAgcHJpdmF0ZSBsYXlvdXQoKTogdm9pZCB7XG4gICAgaWYgKCF0aGlzLmcpIHJldHVybjtcbiAgICBpZiAoIXRoaXMuYnVzeSkgdGhpcy5nLnBsYXllcnMuZm9yRWFjaCgocTogYW55LCBpOiBudW1iZXIpID0+ICh0aGlzLnBsYXllcnNbaV0uc3F1YXJlID0gcS5wb3MpKTtcbiAgICB0aGlzLmJvYXJkU2NlbmUuY29pbnMubGF5b3V0QWxsUmVzdGluZyh0aGlzLnBsYXllcnMpO1xuICAgIHRoaXMuYm9hcmRTY2VuZS5jb2lucy5zZXRBY3RpdmVQbGF5ZXIodGhpcy5nLm92ZXIgPyAtMSA6IHRoaXMuYnVzeSA/IHRoaXMuYWN0b3IgOiB0aGlzLmcudHVybik7XG4gIH1cblxuICBwcml2YXRlIGFuaW0oYTogT21pdDxBY3RpdmVBbmltLCAnZWxhcHNlZCcgfCAnZG9uZSc+KTogUHJvbWlzZTx2b2lkPiB7XG4gICAgcmV0dXJuIG5ldyBQcm9taXNlKChkb25lKSA9PiB7XG4gICAgICB0aGlzLmFjdGl2ZUFuaW0gPSB7IC4uLmEsIGVsYXBzZWQ6IDAsIGRvbmUgfTtcbiAgICB9KTtcbiAgfVxuICBwcml2YXRlIHdhaXQoc2VjOiBudW1iZXIpOiBQcm9taXNlPHZvaWQ+IHtcbiAgICByZXR1cm4gdGhpcy5hbmltKHsga2luZDogJ3dhaXQnLCBwbGF5ZXJJbmRleDogLTEsIGR1cmF0aW9uOiBzZWMgfSk7XG4gIH1cblxuICAvKiogUGxheXMgdGhlIGVuZ2luZSdzIGV2ZW50cyB3aXRoIHRoZSAzRCBhbmltYXRpb25zLCBsaWtlIHRoZSAyRCBnYW1lJ3MgcGxheSgpLiAqL1xuICBwcml2YXRlIGFzeW5jIHBsYXkoZXY6IGFueVtdLCBnZW46IG51bWJlcik6IFByb21pc2U8dm9pZD4ge1xuICAgIGZvciAoY29uc3QgZSBvZiBldikge1xuICAgICAgaWYgKGdlbiAhPT0gdGhpcy5nZW4pIHJldHVybjtcbiAgICAgIGNvbnN0IGk6IG51bWJlciA9IGUucDtcbiAgICAgIGNvbnN0IHAgPSB0aGlzLnBsYXllcnNbaV07XG4gICAgICBjb25zdCBuYW1lID0gdGhpcy5nLnBsYXllcnNbaV0ubmFtZTtcbiAgICAgIGlmIChlLnQgPT09ICdlbnRlcicpIHtcbiAgICAgICAgdGhpcy5hdWRpby5wbGF5RW50ZXIoKTtcbiAgICAgICAgYXdhaXQgdGhpcy5hbmltKHsga2luZDogJ2hvcCcsIHBsYXllckluZGV4OiBpLCBkdXJhdGlvbjogMC40LCBmcm9tU3F1YXJlOiAwLCBwYXRoU3F1YXJlczogWzFdLCBzdGVwSW5kZXg6IDAgfSk7XG4gICAgICAgIHAuc3F1YXJlID0gMTtcbiAgICAgICAgdGhpcy5ub3RlID0gJ0RoYXlhbSEgRW50ZXJlZCB0aGUgYm9hcmQnO1xuICAgICAgfSBlbHNlIGlmIChlLnQgPT09ICdob3AnKSB7XG4gICAgICAgIGF3YWl0IHRoaXMuYW5pbSh7IGtpbmQ6ICdob3AnLCBwbGF5ZXJJbmRleDogaSwgZHVyYXRpb246IDAuMjQsIGZyb21TcXVhcmU6IHAuc3F1YXJlLCBwYXRoU3F1YXJlczogZS5wYXRoLCBzdGVwSW5kZXg6IDAgfSk7XG4gICAgICAgIHAuc3F1YXJlID0gZS5wYXRoW2UucGF0aC5sZW5ndGggLSAxXTtcbiAgICAgIH0gZWxzZSBpZiAoZS50ID09PSAnbGFkZGVyJykge1xuICAgICAgICBhd2FpdCB0aGlzLndhaXQoMC4xMik7XG4gICAgICAgIHRoaXMuaHVkLnNob3dCYW5uZXIoYFx1RDgzRVx1REU5QyAke25hbWV9IGNsaW1icyB0aGUgbGFkZGVyICR7ZS5mcm9tfSBcdTIxOTIgJHtlLnRvfSFgLCAnbGFkZGVyJywgMjgwMCk7XG4gICAgICAgIGNvbnN0IGxhZGRlciA9IHRoaXMuYm9hcmRTY2VuZS5sYWRkZXJzLmdldExhZGRlckJ5Rm9vdChlLmZyb20pO1xuICAgICAgICBjb25zdCBydW5ncyA9IGxhZGRlciA/IGxhZGRlci5ydW5nQ291bnQgOiA2O1xuICAgICAgICBhd2FpdCB0aGlzLmFuaW0oe1xuICAgICAgICAgIGtpbmQ6ICdsYWRkZXInLFxuICAgICAgICAgIHBsYXllckluZGV4OiBpLFxuICAgICAgICAgIGR1cmF0aW9uOiBNYXRoLm1heCgwLjk1LCBNYXRoLm1pbigxLjg1LCBydW5ncyAqIDAuMTYpKSxcbiAgICAgICAgICBsYWRkZXJGb290OiBlLmZyb20sXG4gICAgICAgICAgbGFzdFJ1bmdTb3VuZDogLTEsXG4gICAgICAgIH0pO1xuICAgICAgICB0aGlzLmF1ZGlvLnBsYXkoJ2xhZGRlcl9jb21wbGV0ZScsIDAuODUpO1xuICAgICAgICBwLnNxdWFyZSA9IGUudG87XG4gICAgICAgIHRoaXMubm90ZSA9IGBcdUQ4M0VcdURFOUMgTGFkZGVyISAke2UuZnJvbX0gXHUyMTkyICR7ZS50b31gO1xuICAgICAgfSBlbHNlIGlmIChlLnQgPT09ICdzbmFrZScpIHtcbiAgICAgICAgYXdhaXQgdGhpcy53YWl0KDAuMTIpO1xuICAgICAgICB0aGlzLmh1ZC5zaG93QmFubmVyKGBcdUQ4M0RcdURDMEQgJHtuYW1lfSBpcyBzd2FsbG93ZWQgYnkgdGhlIHNuYWtlICR7ZS5mcm9tfSBcdTIxOTIgJHtlLnRvfSFgLCAnc25ha2UnLCAzMjAwKTtcbiAgICAgICAgdGhpcy5hdWRpby5wbGF5KCdzbmFrZV9oaXNzJywgMC44NSk7XG4gICAgICAgIHZpYnJhdGVMaWdodCgzNSk7XG4gICAgICAgIGF3YWl0IHRoaXMuYW5pbSh7IGtpbmQ6ICdzbmFrZScsIHBsYXllckluZGV4OiBpLCBkdXJhdGlvbjogMi4zNSwgc25ha2VIZWFkOiBlLmZyb20sIHN3YWxsb3dTb3VuZFBsYXllZDogZmFsc2UgfSk7XG4gICAgICAgIHAuc3F1YXJlID0gZS50bztcbiAgICAgICAgdGhpcy5ub3RlID0gYFx1RDgzRFx1REMwRCBTbmFrZSBiaXRlISAke2UuZnJvbX0gXHUyMTkyICR7ZS50b31gO1xuICAgICAgfSBlbHNlIGlmIChlLnQgPT09ICd3YXN0ZScpIHtcbiAgICAgICAgYXdhaXQgdGhpcy53YWl0KDAuMTUpO1xuICAgICAgICB0aGlzLmF1ZGlvLnBsYXlXYXN0ZSgpO1xuICAgICAgICB0aGlzLmh1ZC5zaG93QmFubmVyKGUudG8gPyBgXHVEODNEXHVEQ0E4IFJvdW5kIHdhc3RlZCEgJHtuYW1lfSBnb2VzIGJhY2sgdG8gJHtlLnRvfWAgOiBgXHVEODNEXHVEQ0E4IFJvdW5kIHdhc3RlZCEgJHtuYW1lfSBnb2VzIGJhY2sgb2ZmIHRoZSBib2FyZGAsICdzbmFrZScsIDMwMDApO1xuICAgICAgICBhd2FpdCB0aGlzLmFuaW0oeyBraW5kOiAnd2lnZ2xlJywgcGxheWVySW5kZXg6IGksIGR1cmF0aW9uOiAwLjY1IH0pO1xuICAgICAgICBpZiAoZS5mcm9tICE9PSBlLnRvKSB7XG4gICAgICAgICAgYXdhaXQgdGhpcy5hbmltKHsga2luZDogJ3JldHVybicsIHBsYXllckluZGV4OiBpLCBkdXJhdGlvbjogMC44LCBmcm9tU3F1YXJlOiBlLmZyb20sIHRvU3F1YXJlOiBlLnRvIH0pO1xuICAgICAgICAgIHAuc3F1YXJlID0gZS50bztcbiAgICAgICAgfSBlbHNlIGF3YWl0IHRoaXMud2FpdCgwLjkpO1xuICAgICAgICBhd2FpdCB0aGlzLndhaXQoMC41KTtcbiAgICAgICAgdGhpcy5ub3RlID0gYFx1RDgzRFx1RENBOCBQYXN0IDEyMiBcdTIwMTQgcm91bmQgd2FzdGVkJHtlLnRvID8gJywgYmFjayB0byAnICsgZS50byA6ICcnfWA7XG4gICAgICB9IGVsc2UgaWYgKGUudCA9PT0gJ2ZpbmlzaCcpIHtcbiAgICAgICAgdGhpcy5ib2FyZFNjZW5lLnRyaWdnZXJWaWN0b3J5UGFydGljbGVzKCk7XG4gICAgICAgIGF3YWl0IHRoaXMud2FpdCgwLjUpO1xuICAgICAgICBpZiAoZ2VuICE9PSB0aGlzLmdlbikgcmV0dXJuO1xuICAgICAgICAvLyBjZWxlYnJhdGlvbiBjYXJkOiBwbGF5IHdhaXRzIGhlcmUgKGNvbXB1dGVyIHBsYXllcnMgdG9vKSB1bnRpbCBDb250aW51ZSBpcyB0YXBwZWRcbiAgICAgICAgYXdhaXQgdGhpcy5jZWxlYnJhdGUoaSwgZS5yYW5rKTtcbiAgICAgIH1cbiAgICAgIGlmIChnZW4gIT09IHRoaXMuZ2VuKSByZXR1cm47XG4gICAgICB0aGlzLmJvYXJkU2NlbmUuY29pbnMubGF5b3V0QWxsUmVzdGluZyh0aGlzLnBsYXllcnMpO1xuICAgIH1cbiAgfVxuXG4gIC8vID09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT0gY2VsZWJyYXRpb24gY2FyZFxuICBwcml2YXRlIGNlbGViRG9uZTogKCgpID0+IHZvaWQpIHwgbnVsbCA9IG51bGw7XG4gIHByaXZhdGUgY2VsZWJUOiBudW1iZXIgfCB1bmRlZmluZWQ7XG5cbiAgLyoqIENlbGVicmF0aW9uIGNhcmQgZm9yIGEgcGxheWVyIHdobyBoYXMganVzdCBmaW5pc2hlZDogdGhlaXIgcGF3biwgbmFtZSwgcGxhY2UsIGNvbmZldHRpIGFuZCBhIHR1bmUuXG4gICAqICBSZXNvbHZlcyB3aGVuIENvbnRpbnVlIGlzIHRhcHBlZCAoZHVyaW5nIGEgcmVwbGF5IGl0IGNsb3NlcyBieSBpdHNlbGYgYWZ0ZXIgYSBtb21lbnQpLiAqL1xuICBwcml2YXRlIGNlbGVicmF0ZShpOiBudW1iZXIsIHJhbms6IG51bWJlcik6IFByb21pc2U8dm9pZD4ge1xuICAgIGNvbnN0IHEgPSB0aGlzLmcucGxheWVyc1tpXTtcbiAgICBjb25zdCBwbGFjZSA9IE1hdGgubWF4KDEsIHJhbmsgfHwgMSk7XG4gICAgJCgnY2VsZWJUaXRsZScpLnRleHRDb250ZW50ID0gcGxhY2UgPT09IDEgPyAnV2lubmVyIScgOiAnRmluaXNoZWQhJztcbiAgICBjb25zdCBpbWcgPSAkKCdjZWxlYkNvaW4nKSBhcyBIVE1MSW1hZ2VFbGVtZW50O1xuICAgIGNvbnN0IHNob3QgPSB0aGlzLmJvYXJkU2NlbmUuY29pbnMuc25hcHNob3QoaSk7XG4gICAgY29uc3QgcGFsID0gUEFMRVRURV9CWV9JRC5nZXQocS5jb2xvcik7XG4gICAgaWYgKHNob3QpIHtcbiAgICAgIGltZy5zcmMgPSBzaG90O1xuICAgICAgaW1nLnN0eWxlLmRpc3BsYXkgPSAnJztcbiAgICAgICQoJ2NlbGViRG90Jykuc3R5bGUuZGlzcGxheSA9ICdub25lJztcbiAgICB9IGVsc2Uge1xuICAgICAgaW1nLnN0eWxlLmRpc3BsYXkgPSAnbm9uZSc7XG4gICAgICBjb25zdCBkb3QgPSAkKCdjZWxlYkRvdCcpO1xuICAgICAgZG90LnN0eWxlLmRpc3BsYXkgPSAnJztcbiAgICAgIGRvdC5zdHlsZS5iYWNrZ3JvdW5kID0gYHJhZGlhbC1ncmFkaWVudChjaXJjbGUgYXQgMzUlIDMwJSwgI2ZmZjggMCwgJHtwYWwgPyBwYWwuY3NzQ29sb3IgOiAnI2Q0YTQyYSd9IDQ1JSwgIzAwMDYgMTAwJSlgO1xuICAgIH1cbiAgICAkKCdjZWxlYkJhZGdlJykudGV4dENvbnRlbnQgPSBbJ1x1RDgzRVx1REQ0NycsICdcdUQ4M0VcdURENDgnLCAnXHVEODNFXHVERDQ5J11bcGxhY2UgLSAxXSB8fCAnXHVEODNDXHVERkM1JztcbiAgICAkKCdjZWxlYk5hbWUnKS50ZXh0Q29udGVudCA9IHEubmFtZTtcbiAgICAkKCdjZWxlYlN1YicpLnRleHRDb250ZW50ID0gYHJlYWNoZXMgUGFyYW1hcGFkaGFtIGluICR7b3JkaW5hbChwbGFjZSl9IHBsYWNlYCArICh0aGlzLmcub3ZlciA/ICcgXHUwMEI3IGdhbWUgb3ZlcicgOiAnJyk7XG4gICAgY29uc3QgYm94ID0gJCgnY29uZmV0dGknKTtcbiAgICBib3guaW5uZXJIVE1MID0gJyc7XG4gICAgY29uc3QgQ09MUyA9IFsnI2ZmZDI0YScsICcjZmY1YTdhJywgJyM0YWM4ZmYnLCAnIzdkZmY4YScsICcjYzc4Y2ZmJywgJyNmZjlhM2MnLCAnI2ZmZmZmZiddO1xuICAgIGZvciAobGV0IGsgPSAwOyBrIDwgOTA7IGsrKykge1xuICAgICAgY29uc3QgYyA9IGRvY3VtZW50LmNyZWF0ZUVsZW1lbnQoJ2knKTtcbiAgICAgIGNvbnN0IHcgPSA2ICsgTWF0aC5yYW5kb20oKSAqIDg7XG4gICAgICBjLnN0eWxlLmNzc1RleHQgPVxuICAgICAgICBgbGVmdDoke01hdGgucmFuZG9tKCkgKiAxMDB9JTt3aWR0aDoke3d9cHg7aGVpZ2h0OiR7dyAqIDAuNX1weDtiYWNrZ3JvdW5kOiR7Q09MU1trICUgQ09MUy5sZW5ndGhdfTtgICtcbiAgICAgICAgYGFuaW1hdGlvbi1kdXJhdGlvbjokezIuNiArIE1hdGgucmFuZG9tKCkgKiAyLjR9czthbmltYXRpb24tZGVsYXk6JHstTWF0aC5yYW5kb20oKSAqIDR9cztgICtcbiAgICAgICAgYC0tZHg6JHtNYXRoLnJvdW5kKE1hdGgucmFuZG9tKCkgKiAxMjAgLSA2MCl9cHg7LS1yb3Q6JHtNYXRoLnJvdW5kKE1hdGgucmFuZG9tKCkgKiA3MjAgLSAzNjApfWRlZ2A7XG4gICAgICBib3guYXBwZW5kQ2hpbGQoYyk7XG4gICAgfVxuICAgIHRoaXMuYXVkaW8uZHVja011c2ljKHBsYWNlID09PSAxID8gNjUwMCA6IDQ1MDApO1xuICAgIHRoaXMuYXVkaW8ucGxheShwbGFjZSA9PT0gMSA/ICdjZWxlYnJhdGVfZmlyc3QnIDogJ2NlbGVicmF0ZScsIDAuOTUpO1xuICAgIHZpYnJhdGVMaWdodCgxMjApO1xuICAgIHRoaXMuaHVkLnNob3coJ2NlbGViTycpO1xuICAgIHdpbmRvdy5zZXRUaW1lb3V0KCgpID0+ICgkKCdjZWxlYkdvJykgYXMgSFRNTEJ1dHRvbkVsZW1lbnQpLmZvY3VzKHsgcHJldmVudFNjcm9sbDogdHJ1ZSB9KSwgNjApO1xuICAgIHJldHVybiBuZXcgUHJvbWlzZTx2b2lkPigocmVzKSA9PiB7XG4gICAgICB0aGlzLmNlbGViRG9uZSA9IHJlcztcbiAgICAgIHdpbmRvdy5jbGVhclRpbWVvdXQodGhpcy5jZWxlYlQpO1xuICAgICAgaWYgKHRoaXMucmVwbGF5KSB0aGlzLmNlbGViVCA9IHdpbmRvdy5zZXRUaW1lb3V0KCgpID0+IHRoaXMuY2xvc2VDZWxlYnJhdGUoKSwgMjgwMCk7XG4gICAgfSk7XG4gIH1cblxuICBwcml2YXRlIGNsb3NlQ2VsZWJyYXRlKCk6IHZvaWQge1xuICAgIHdpbmRvdy5jbGVhclRpbWVvdXQodGhpcy5jZWxlYlQpO1xuICAgIHRoaXMuaHVkLmhpZGUoJ2NlbGViTycpO1xuICAgICQoJ2NvbmZldHRpJykuaW5uZXJIVE1MID0gJyc7XG4gICAgY29uc3QgZG9uZSA9IHRoaXMuY2VsZWJEb25lO1xuICAgIHRoaXMuY2VsZWJEb25lID0gbnVsbDtcbiAgICBpZiAoZG9uZSkgZG9uZSgpO1xuICB9XG5cbiAgLy8gPT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PSB0dXJuIGZsb3cgKGFzIHRoZSAyRCBnYW1lKVxuICBwcml2YXRlIHRlc3RCYWRnZSgpOiB2b2lkIHtcbiAgICB0aGlzLmh1ZC5zZXRUZXN0QmFkZ2UodGhpcy5mb3JjZWQgPyB0aGlzLmZvcmNlZC5sZW5ndGggOiAwKTtcbiAgfVxuICBwcml2YXRlIGZvcmNlZFJvbGwoKTogUm9sbCB8IG51bGwge1xuICAgIGlmICghdGhpcy5mb3JjZWQgfHwgIXRoaXMuZm9yY2VkLmxlbmd0aCkgcmV0dXJuIG51bGw7XG4gICAgY29uc3QgdiA9IHRoaXMuZm9yY2VkLnNoaWZ0KCkgYXMgbnVtYmVyO1xuICAgIHRoaXMudGVzdEJhZGdlKCk7XG4gICAgY29uc3QgZiA9IEZBQ0VTW3ZdIHx8IEZBQ0VTWzJdO1xuICAgIHJldHVybiB7IGE6IGZbMF0sIGI6IGZbMV0sIHY6IEZBQ0VTW3ZdID8gdiA6IDIgfTtcbiAgfVxuXG4gIHByaXZhdGUgYXN5bmMgZG9Sb2xsKGdpdmVuPzogUm9sbCk6IFByb21pc2U8Ym9vbGVhbj4ge1xuICAgIGNvbnN0IGcgPSB0aGlzLmc7XG4gICAgaWYgKCFnIHx8IHRoaXMuYnVzeSB8fCAodGhpcy5ob2xkICYmICFnaXZlbikgfHwgIUUuY2FuUm9sbChnKSkgcmV0dXJuIGZhbHNlO1xuICAgIGlmICh0aGlzLnJlcGxheSAmJiAhZ2l2ZW4pIHJldHVybiBmYWxzZTtcbiAgICBjb25zdCBnZW4gPSB0aGlzLmdlbjtcbiAgICB0aGlzLmF1ZGlvLnVubG9jaygpO1xuICAgIHRoaXMuYWN0b3IgPSB0aGlzLm5vdGVCeSA9IHRoaXMubGFzdEFjdG9yID0gZy50dXJuO1xuICAgIHRoaXMuYnVzeSA9IHRydWU7XG4gICAgdGhpcy5ub3RlID0gJyc7XG4gICAgdGhpcy5yb2xsVmFsID0gJyc7XG4gICAgdGhpcy5ib2FyZFNjZW5lLmNsZWFyVmljdG9yeVBhcnRpY2xlcygpO1xuICAgIHRoaXMucmVmcmVzaCgpO1xuICAgIGNvbnN0IHIgPSBnaXZlbiB8fCB0aGlzLmZvcmNlZFJvbGwoKSB8fCAoRS5yb2xsVmFsdWUoKSBhcyBSb2xsKTtcbiAgICB2aWJyYXRlTGlnaHQoMTgpO1xuICAgIHRoaXMuYXVkaW8ucGxheSgnZGljZV9yb2xsJywgMC44NSwgMC45NCArIE1hdGgucmFuZG9tKCkgKiAwLjEyKTtcbiAgICBhd2FpdCBuZXcgUHJvbWlzZTx2b2lkPigocmVzKSA9PiB0aGlzLmRpY2VUcmF5LnN0YXJ0Um9sbChyLmEgYXMgMCwgci5iIGFzIDAsIHJlcykpO1xuICAgIGlmIChnZW4gIT09IHRoaXMuZ2VuKSByZXR1cm4gZmFsc2U7XG4gICAgdGhpcy5yb2xsVmFsID0gU3RyaW5nKHIudik7XG4gICAgY29uc3QgdHVybkJlZm9yZSA9IGcudHVybjtcbiAgICBjb25zdCBldiA9IEUuYXBwbHlSb2xsKGcsIHIpO1xuICAgIHRoaXMucmVjRXYoeyBrOiAncm9sbCcsIGE6IHIuYSwgYjogci5iLCB2OiByLnYgfSk7XG4gICAgaWYgKGcubW9kZSA9PT0gJ3RvdGFsJyAmJiBnLnNlcmllcykgdGhpcy5ub3RlID0gYCR7ci52fSBcdTIwMTQgcm9sbCBhZ2FpbmA7XG4gICAgdGhpcy5yZWZyZXNoKCk7XG4gICAgYXdhaXQgdGhpcy5wbGF5KGV2LCBnZW4pO1xuICAgIGlmIChnZW4gIT09IHRoaXMuZ2VuKSByZXR1cm4gZmFsc2U7XG4gICAgaWYgKCFnLnNlcmllcyAmJiBnLmxhc3QgJiYgZy5sYXN0Lndhc3RlZCAmJiAhdGhpcy5ub3RlKSB0aGlzLm5vdGUgPSAnXHVEODNEXHVEQ0E4IFBhc3QgMTIyIFx1MjAxNCByb3VuZCB3YXN0ZWQnO1xuICAgIGlmIChnLnNlcmllcyAmJiBnLnR1cm4gPT09IHR1cm5CZWZvcmUpIHRoaXMuYXVkaW8ucGxheSgndHVybl9jaGltZScsIDAuNSwgMS4xOCk7XG4gICAgdGhpcy5idXN5ID0gZmFsc2U7XG4gICAgdGhpcy5zYXZlKCk7XG4gICAgdGhpcy5sYXlvdXQoKTtcbiAgICB0aGlzLnJlZnJlc2goKTtcbiAgICB0aGlzLmFmdGVyU3RlcCgpO1xuICAgIHJldHVybiB0cnVlO1xuICB9XG5cbiAgcHJpdmF0ZSBhZnRlclN0ZXAoKTogdm9pZCB7XG4gICAgaWYgKHRoaXMucmVwbGF5IHx8ICF0aGlzLmcpIHJldHVybjtcbiAgICBpZiAodGhpcy5nLnBoYXNlID09PSAnYXNrJykgcmV0dXJuIHRoaXMuaHVkLnNob3dBc2sodGhpcy5nKTtcbiAgICBpZiAodGhpcy5nLm92ZXIpIHJldHVybiB0aGlzLnNob3dXaW4oKTtcbiAgICB0aGlzLmFpS2ljaygpO1xuICB9XG5cbiAgcHJpdmF0ZSBhaUtpY2soKTogdm9pZCB7XG4gICAgd2luZG93LmNsZWFyVGltZW91dCh0aGlzLmFpVCk7XG4gICAgdGhpcy5haVQgPSB3aW5kb3cuc2V0VGltZW91dCgoKSA9PiB7XG4gICAgICBjb25zdCBnID0gdGhpcy5nO1xuICAgICAgaWYgKGcgJiYgIXRoaXMuYnVzeSAmJiAhdGhpcy5ob2xkICYmICF0aGlzLnJlcGxheSAmJiAhdGhpcy5odWQub3ZlcmxheU9wZW4oKSAmJiBnLnBoYXNlID09PSAncm9sbCcgJiYgRS5jdXIoZykuYXV0bykgdm9pZCB0aGlzLmRvUm9sbCgpO1xuICAgIH0sIDcwMCk7XG4gIH1cblxuICBwcml2YXRlIHNob3dXaW4oKTogdm9pZCB7XG4gICAgdGhpcy5odWQuc2hvd1dpbih0aGlzLmcpO1xuICAgIHRoaXMucmVmcmVzaCgpO1xuICB9XG5cbiAgcHJpdmF0ZSBjYW5IdW1hblJvbGwoKTogYm9vbGVhbiB7XG4gICAgY29uc3QgZyA9IHRoaXMuZztcbiAgICByZXR1cm4gISFnICYmICF0aGlzLmJ1c3kgJiYgIXRoaXMuaG9sZCAmJiAhdGhpcy5yZXBsYXkgJiYgRS5jYW5Sb2xsKGcpICYmICFFLmN1cihnKS5hdXRvICYmICF0aGlzLmh1ZC5vdmVybGF5T3BlbigpO1xuICB9XG5cbiAgcHJpdmF0ZSBtZXNzYWdlKCk6IHN0cmluZyB7XG4gICAgY29uc3QgZyA9IHRoaXMuZztcbiAgICBjb25zdCBwID0gRS5jdXIoZyk7XG4gICAgY29uc3QgcHJlID0gdGhpcy5ub3RlID8gKHRoaXMubm90ZUJ5ICE9PSBnLnR1cm4gJiYgIXRoaXMuYnVzeSA/IGcucGxheWVyc1t0aGlzLm5vdGVCeV0ubmFtZSArICc6ICcgOiAnJykgKyB0aGlzLm5vdGUgKyAnIFx1MDBCNyAnIDogJyc7XG4gICAgaWYgKGcub3ZlcikgcmV0dXJuICdUYXAgXHUyNjMwIGZvciBhIG5ldyBnYW1lJztcbiAgICBpZiAodGhpcy5idXN5KSByZXR1cm4gdGhpcy5ub3RlIHx8ICcnO1xuICAgIGlmICh0aGlzLnJlcGxheSkgcmV0dXJuICdcdTI1QjYgUmVwbGF5aW5nIHRoZSByZWNvcmRpbmdcdTIwMjYnO1xuICAgIGlmIChnLnBoYXNlID09PSAnbmV4dCcpIHJldHVybiBwcmUgKyAnVHVybiBvdmVyIFx1MjAxNCB0YXAgTmV4dCBcdTI3OUMnO1xuICAgIGlmIChnLnBoYXNlID09PSAnYXNrJykgcmV0dXJuICcnO1xuICAgIGlmIChnLnNlcmllcykgcmV0dXJuIHByZSArIChnLm1zZyB8fCAnUm9sbCBhZ2FpbicpO1xuICAgIGlmIChwLmF1dG8pIHJldHVybiBwcmUgKyAnQ29tcHV0ZXIgaXMgcm9sbGluZ1x1MjAyNic7XG4gICAgaWYgKHAucG9zID09PSAwKSByZXR1cm4gcHJlICsgJ1JvbGwgYSAxIChcdTBCQTRcdTBCQkVcdTBCQUZcdTBCQUVcdTBCQ0QpIHRvIGVudGVyIHRoZSBib2FyZCc7XG4gICAgaWYgKHAucG9zID49IEUuWk9ORSkgcmV0dXJuIHByZSArICdPbmx5IDFzIGNvdW50IG5vdyc7XG4gICAgcmV0dXJuIHByZSArICdUYXAgdGhlIGRpY2UgdG8gcm9sbCc7XG4gIH1cblxuICBwcml2YXRlIHJlZnJlc2goKTogdm9pZCB7XG4gICAgY29uc3QgZyA9IHRoaXMuZztcbiAgICBpZiAoIWcpIHJldHVybjtcbiAgICBjb25zdCB0aSA9IHRoaXMuYnVzeSA/IHRoaXMuYWN0b3IgOiBnLnR1cm47XG4gICAgaWYgKCF0aGlzLmJ1c3kgJiYgIWcub3ZlciAmJiB0aGlzLnBsYXllcnMubGVuZ3RoICYmIHRpICE9PSB0aGlzLmZvY3VzVHVybikge1xuICAgICAgY29uc3Qgem9vbWVkID0gdGhpcy5ib2FyZFNjZW5lLmlzRm9sbG93aW5nKCk7XG4gICAgICBjb25zdCBmaXJzdCA9IHRoaXMuZm9jdXNUdXJuIDwgMDtcbiAgICAgIHRoaXMuZm9jdXNUdXJuID0gdGk7XG4gICAgICAvLyB6b29tZWQ6IHN0YXkgMiBzIG9uIHRoZSBsYXN0IGNvaW47IGF1dG8tcGFzczogaWdub3JlIHRhcHMgZm9yIDEuNSBzIHNvIGFuIGV4dHJhIHRhcCBjYW4ndCB1c2UgdGhlIG5leHQgcGxheWVyJ3Mgcm9sbFxuICAgICAgY29uc3QgaG9sZE1zID0gZmlyc3QgfHwgdGhpcy5yZXBsYXkgPyAwIDogem9vbWVkID8gMjAwMCA6IGcuYXV0b1Bhc3MgPyAxNTAwIDogMDtcbiAgICAgIGlmIChob2xkTXMpIHtcbiAgICAgICAgdGhpcy5ob2xkID0gdHJ1ZTtcbiAgICAgICAgd2luZG93LmNsZWFyVGltZW91dCh0aGlzLmhvbGRUKTtcbiAgICAgICAgdGhpcy5ob2xkVCA9IHdpbmRvdy5zZXRUaW1lb3V0KCgpID0+IHtcbiAgICAgICAgICB0aGlzLmhvbGQgPSBmYWxzZTtcbiAgICAgICAgICB0aGlzLnJlZnJlc2goKTtcbiAgICAgICAgICB0aGlzLmFpS2ljaygpO1xuICAgICAgICB9LCBob2xkTXMpO1xuICAgICAgfVxuICAgICAgaWYgKCFmaXJzdCkgdGhpcy5hdWRpby5wbGF5KCd0dXJuX2NoaW1lJywgMC40NSwgMC45Nik7XG4gICAgfVxuICAgIGNvbnN0IGNwID0gRS5jdXIoZyk7XG4gICAgdGhpcy5odWQucmVuZGVyKHtcbiAgICAgIGcsXG4gICAgICBkaXNwOiB0aGlzLnBsYXllcnMubWFwKChwKSA9PiBwLnNxdWFyZSksXG4gICAgICBidXN5OiB0aGlzLmJ1c3ksXG4gICAgICBhY3RvcjogdGhpcy5hY3RvcixcbiAgICAgIGNhblJvbGw6IHRoaXMuY2FuSHVtYW5Sb2xsKCksXG4gICAgICBjcHVSb2xsaW5nOiAhZy5vdmVyICYmICF0aGlzLnJlcGxheSAmJiBjcC5hdXRvICYmIGcucGhhc2UgPT09ICdyb2xsJyxcbiAgICAgIG1lc3NhZ2U6IHRoaXMubWVzc2FnZSgpLFxuICAgICAgcm9sbFZhbDogdGhpcy5yb2xsVmFsLFxuICAgIH0pO1xuICAgIHRoaXMuYm9hcmRTY2VuZS5jb2lucy5zZXRBY3RpdmVQbGF5ZXIoZy5vdmVyID8gLTEgOiB0aSk7XG4gICAgdGhpcy5zeW5jV2luZG93U3RhdGUoKTtcbiAgfVxuXG4gIC8vID09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT0gc2V0dXAgLyBuZXcgZ2FtZVxuICBwcml2YXRlIG9wZW5TZXR1cCgpOiB2b2lkIHtcbiAgICB0aGlzLmh1ZC5vcGVuU2V0dXAodGhpcy5oYXNTYXZlKCkpO1xuICB9XG5cbiAgcHJpdmF0ZSBzdGFydEdhbWUocmFuZG9tOiBib29sZWFuKTogdm9pZCB7XG4gICAgY29uc3QgYyA9IHRoaXMuaHVkLmNob3NlbigpO1xuICAgIHRoaXMuc3RvcFJlY29yZGluZygpO1xuICAgIHRoaXMubmV3R2FtZVN0YXRlKHJhbmRvbSA/IEUucmFuZG9tR2FtZShjLnNlYXRzLCB7IG1vZGU6IGMubW9kZSwgYXV0b1Bhc3M6IGMuYXV0b1Bhc3MgfSkgOiBFLm5ld0dhbWUoYy5zZWF0cywgeyBtb2RlOiBjLm1vZGUsIGF1dG9QYXNzOiBjLmF1dG9QYXNzIH0pKTtcbiAgICB0aGlzLmZvcmNlZCA9IG51bGw7XG4gICAgdGhpcy50ZXN0QmFkZ2UoKTtcbiAgICB0aGlzLmh1ZC5oaWRlKCdzZXR1cCcpO1xuICAgIHRoaXMuc2F2ZSgpO1xuICAgIHRoaXMucmVmcmVzaCgpO1xuICAgIHRoaXMuYXVkaW8ucGxheSgndHVybl9jaGltZScsIDAuNjUpO1xuICAgIGlmIChyYW5kb20pIHRoaXMuaHVkLnRvYXN0KCdcdUQ4M0NcdURGQjIgUmFuZG9tIHN0YXJ0IFx1MjAxNCBldmVyeW9uZSBpcyBzb21ld2hlcmUgb24gdGhlIGJvYXJkIGFscmVhZHknKTtcbiAgICBlbHNlIHRoaXMuaHVkLnNob3dCYW5uZXIoYCR7dGhpcy5nLnBsYXllcnNbMF0ubmFtZX0ncyB0dXJuIFx1MjAxNCByb2xsIGEgMSB0byBlbnRlciFgKTtcbiAgICBpZiAoYy5yZWNvcmQpIHRoaXMuc3RhcnRSZWNvcmRpbmcoKTtcbiAgICB0aGlzLmFpS2ljaygpO1xuICB9XG5cbiAgLyoqIFB1dHMgYSBuZXcgZW5naW5lIHN0YXRlIG9uIHRoZSBib2FyZCAobmV3IGdhbWUsIHNhdmVkIGdhbWUsIHJlY29yZGluZykuICovXG4gIHByaXZhdGUgbmV3R2FtZVN0YXRlKHg6IGFueSk6IHZvaWQge1xuICAgIHRoaXMuZ2VuKys7XG4gICAgaWYgKHRoaXMuY2VsZWJEb25lIHx8IHRoaXMuaHVkLnNob3duKCdjZWxlYk8nKSkgdGhpcy5jbG9zZUNlbGVicmF0ZSgpO1xuICAgIHRoaXMuYnVzeSA9IGZhbHNlO1xuICAgIHdpbmRvdy5jbGVhclRpbWVvdXQodGhpcy5haVQpO1xuICAgIHRoaXMuYm9hcmRTY2VuZS5jbGVhclZpY3RvcnlQYXJ0aWNsZXMoKTtcbiAgICB0aGlzLmcgPSB4O1xuICAgIHRoaXMubm90ZSA9ICcnO1xuICAgIHRoaXMucm9sbFZhbCA9ICcnO1xuICAgIHRoaXMuYXVkaW8udW5sb2NrKCk7XG4gICAgdGhpcy5idWlsZENvaW5zKCk7XG4gIH1cblxuICBwcml2YXRlIHJlc3VtZSgpOiB2b2lkIHtcbiAgICBsZXQgeDogYW55ID0gbnVsbDtcbiAgICB0cnkge1xuICAgICAgeCA9IEpTT04ucGFyc2Uoc2FmZUxvYWRTZXR0aW5nKEtFWS5zYXZlLCAnbnVsbCcpKTtcbiAgICB9IGNhdGNoIHtcbiAgICAgIHggPSBudWxsO1xuICAgIH1cbiAgICBpZiAoIXggfHwgRS52YWxpZGF0ZSh4KSkge1xuICAgICAgdGhpcy5odWQudG9hc3QoJ1RoZSBzYXZlZCBnYW1lIGNvdWxkIG5vdCBiZSByZWFkJyk7XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIHRoaXMubmV3R2FtZVN0YXRlKHgpO1xuICAgIHRoaXMuaHVkLmhpZGUoJ3NldHVwJyk7XG4gICAgdGhpcy5yZWZyZXNoKCk7XG4gICAgdGhpcy5hZnRlclN0ZXAoKTtcbiAgfVxuXG4gIC8vID09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT0gc2F2ZSAvIGxvYWQgLyByZWNvcmQgLyByZXBsYXkgKDJEIGZpbGUgZm9ybWF0cylcbiAgcHJpdmF0ZSBkb3dubG9hZEpTT04ob2JqOiB1bmtub3duLCBuYW1lOiBzdHJpbmcpOiB2b2lkIHtcbiAgICBjb25zdCBibG9iID0gbmV3IEJsb2IoW0pTT04uc3RyaW5naWZ5KG9iaiwgbnVsbCwgMSldLCB7IHR5cGU6ICdhcHBsaWNhdGlvbi9qc29uJyB9KTtcbiAgICBjb25zdCBhID0gZG9jdW1lbnQuY3JlYXRlRWxlbWVudCgnYScpO1xuICAgIGEuaHJlZiA9IFVSTC5jcmVhdGVPYmplY3RVUkwoYmxvYik7XG4gICAgYS5kb3dubG9hZCA9IG5hbWU7XG4gICAgZG9jdW1lbnQuYm9keS5hcHBlbmRDaGlsZChhKTtcbiAgICBhLmNsaWNrKCk7XG4gICAgc2V0VGltZW91dCgoKSA9PiB7XG4gICAgICBVUkwucmV2b2tlT2JqZWN0VVJMKGEuaHJlZik7XG4gICAgICBhLnJlbW92ZSgpO1xuICAgIH0sIDE1MDApO1xuICB9XG4gIHByaXZhdGUgY2hvb3NlRmlsZShjYjogKGQ6IGFueSkgPT4gdm9pZCk6IHZvaWQge1xuICAgIHRoaXMuZmlsZVBpY2sgPSBjYjtcbiAgICAoJCgnZmlsZUluJykgYXMgSFRNTElucHV0RWxlbWVudCkuY2xpY2soKTtcbiAgfVxuICBwcml2YXRlIGluUHJvZ3Jlc3MoKTogYm9vbGVhbiB7XG4gICAgY29uc3QgZyA9IHRoaXMuZztcbiAgICByZXR1cm4gISFnICYmICFnLm92ZXIgJiYgIXRoaXMuaHVkLnNob3duKCdzZXR1cCcpICYmIGcucGxheWVycy5zb21lKChwOiBhbnkpID0+IHAucG9zID4gMCk7XG4gIH1cblxuICBwcml2YXRlIHNhdmVUb0ZpbGUoKTogdm9pZCB7XG4gICAgaWYgKCF0aGlzLmcpIHJldHVybjtcbiAgICB0aGlzLmRvd25sb2FkSlNPTihcbiAgICAgIHsgYXBwOiAncGFyYW1hcGFkaGFtJywgdHlwZTogJ3NhdmUnLCB2ZXJzaW9uOiAxLCBzYXZlZEF0OiBuZXcgRGF0ZSgpLnRvSVNPU3RyaW5nKCksIGdhbWU6IEUuY2xvbmUodGhpcy5nKSB9LFxuICAgICAgYHBhcmFtYXBhZGhhbS0ke3N0YW1wKCl9Lmpzb25gXG4gICAgKTtcbiAgICB0aGlzLmh1ZC50b2FzdCgnR2FtZSBzYXZlZCB0byB5b3VyIERvd25sb2FkcycpO1xuICB9XG5cbiAgcHJpdmF0ZSBsb2FkRmxvdygpOiB2b2lkIHtcbiAgICBjb25zdCBmcm9tU2V0dXAgPSB0aGlzLmh1ZC5zaG93bignc2V0dXAnKTtcbiAgICB0aGlzLmNob29zZUZpbGUoYXN5bmMgKGQpID0+IHtcbiAgICAgIGlmICghZCB8fCBkLmFwcCAhPT0gJ3BhcmFtYXBhZGhhbScpIHJldHVybiB0aGlzLmh1ZC50b2FzdCgnVGhhdCBpcyBub3QgYSBQYXJhbWFwYWRoYW0gZmlsZScpO1xuICAgICAgaWYgKGQudHlwZSA9PT0gJ3JlY29yZGluZycpIHJldHVybiB0aGlzLmh1ZC50b2FzdCgnVGhhdCBmaWxlIGlzIGEgcmVjb3JkaW5nIFx1MjAxNCB1c2UgXCJQbGF5IGEgcmVjb3JkaW5nXCInKTtcbiAgICAgIGNvbnN0IHggPSBkLmdhbWU7XG4gICAgICBjb25zdCBlcnIgPSBFLnZhbGlkYXRlKHgpO1xuICAgICAgaWYgKGVycikgcmV0dXJuIHRoaXMuaHVkLnRvYXN0KCdDYW5ub3QgbG9hZDogJyArIGVyciwgNDAwMCk7XG4gICAgICBpZiAodGhpcy5pblByb2dyZXNzKCkgJiYgIWZyb21TZXR1cCAmJiAhKGF3YWl0IHRoaXMuaHVkLmNvbmZpcm1Cb3goJ0xvYWQgc2F2ZWQgZ2FtZT8nLCAnVGhpcyB3aWxsIHJlcGxhY2UgdGhlIGN1cnJlbnQgZ2FtZS4nLCAnTG9hZCBzYXZlZCBnYW1lJykpKSByZXR1cm47XG4gICAgICB0aGlzLnN0b3BSZWNvcmRpbmcodHJ1ZSk7XG4gICAgICB0aGlzLmh1ZC5jbG9zZU92ZXJsYXlzKCk7XG4gICAgICB0aGlzLm5ld0dhbWVTdGF0ZSh4KTtcbiAgICAgIHRoaXMuZm9yY2VkID0gZC50ZXN0ICYmIEFycmF5LmlzQXJyYXkoZC50ZXN0LnJvbGxzKSA/IGQudGVzdC5yb2xscy5zbGljZSgpIDogbnVsbDtcbiAgICAgIHRoaXMudGVzdEJhZGdlKCk7XG4gICAgICB0aGlzLnNhdmUoKTtcbiAgICAgIHRoaXMucmVmcmVzaCgpO1xuICAgICAgaWYgKGQudGVzdCkge1xuICAgICAgICBhd2FpdCB0aGlzLmh1ZC5jb25maXJtQm94KFxuICAgICAgICAgICdcdUQ4M0VcdURERUEgJyArIGQudGVzdC50aXRsZSxcbiAgICAgICAgICBkLnRlc3QuZXhwZWN0ICsgKHRoaXMuZm9yY2VkICYmIHRoaXMuZm9yY2VkLmxlbmd0aCA/IGBcXG5cXG5UaGUgZGljZSB3aWxsIHNob3c6ICR7dGhpcy5mb3JjZWQuam9pbignLCAnKX0gKHRoZW4gcmFuZG9tKS5gIDogJycpLFxuICAgICAgICAgICdTdGFydCB0ZXN0JyxcbiAgICAgICAgICBudWxsXG4gICAgICAgICk7XG4gICAgICAgIHRoaXMucmVmcmVzaCgpO1xuICAgICAgICB0aGlzLmFmdGVyU3RlcCgpO1xuICAgICAgfSBlbHNlIHtcbiAgICAgICAgdGhpcy5odWQudG9hc3QoJ1NhdmVkIGdhbWUgbG9hZGVkIFx1MjAxNCBjYXJyeSBvbiEnKTtcbiAgICAgICAgdGhpcy5hZnRlclN0ZXAoKTtcbiAgICAgIH1cbiAgICB9KTtcbiAgfVxuXG4gIHByaXZhdGUgcGVyc2lzdFJlYygpOiB2b2lkIHtcbiAgICBzYWZlU2F2ZVNldHRpbmcoS0VZLnJlYywgdGhpcy5yZWMgPyBKU09OLnN0cmluZ2lmeSh0aGlzLnJlYykgOiAnbnVsbCcpO1xuICB9XG4gIHByaXZhdGUgcmVjTGFiZWwoKTogdm9pZCB7XG4gICAgJCgnbVJlYycpLnRleHRDb250ZW50ID0gdGhpcy5yZWMgPyBgXHUyM0Y5IFN0b3AgcmVjb3JkaW5nICYgc2F2ZSAoJHt0aGlzLnJlYy5ldmVudHMubGVuZ3RofSBzdGVwcylgIDogJ1x1MjNGQSBTdGFydCByZWNvcmRpbmcnO1xuICAgICQoJ3JlY0RvdCcpLmNsYXNzTGlzdC50b2dnbGUoJ29uJywgISF0aGlzLnJlYyAmJiAhdGhpcy5yZXBsYXkpO1xuICB9XG4gIHByaXZhdGUgc3RhcnRSZWNvcmRpbmcoKTogdm9pZCB7XG4gICAgaWYgKCF0aGlzLmcpIHJldHVybjtcbiAgICB0aGlzLnJlYyA9IHsgc3RhcnRlZEF0OiBuZXcgRGF0ZSgpLnRvSVNPU3RyaW5nKCksIHN0YXJ0OiBFLmNsb25lKHRoaXMuZyksIGV2ZW50czogW10gfTtcbiAgICB0aGlzLnBlcnNpc3RSZWMoKTtcbiAgICB0aGlzLnJlY0xhYmVsKCk7XG4gICAgdGhpcy5odWQudG9hc3QoJ1x1MjNGQSBSZWNvcmRpbmcgc3RhcnRlZCcpO1xuICB9XG4gIHByaXZhdGUgc3RvcFJlY29yZGluZyhzaWxlbnQgPSBmYWxzZSk6IHZvaWQge1xuICAgIGlmICghdGhpcy5yZWMpIHJldHVybjtcbiAgICBjb25zdCByID0gdGhpcy5yZWM7XG4gICAgdGhpcy5yZWMgPSBudWxsO1xuICAgIHRoaXMucGVyc2lzdFJlYygpO1xuICAgIHRoaXMucmVjTGFiZWwoKTtcbiAgICBpZiAoIXIuZXZlbnRzLmxlbmd0aCkge1xuICAgICAgaWYgKCFzaWxlbnQpIHRoaXMuaHVkLnRvYXN0KCdOb3RoaW5nIHdhcyByZWNvcmRlZCcpO1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICB0aGlzLmRvd25sb2FkSlNPTihcbiAgICAgIHsgYXBwOiAncGFyYW1hcGFkaGFtJywgdHlwZTogJ3JlY29yZGluZycsIHZlcnNpb246IDEsIHJlY29yZGVkQXQ6IHIuc3RhcnRlZEF0LCBzdGVwczogci5ldmVudHMubGVuZ3RoLCBzdGFydDogci5zdGFydCwgZXZlbnRzOiByLmV2ZW50cyB9LFxuICAgICAgYHBhcmFtYXBhZGhhbS1yZWNvcmRpbmctJHtzdGFtcCgpfS5qc29uYFxuICAgICk7XG4gICAgdGhpcy5odWQudG9hc3QoYFJlY29yZGluZyBzYXZlZCB0byBEb3dubG9hZHMgKCR7ci5ldmVudHMubGVuZ3RofSBzdGVwcylgKTtcbiAgfVxuICBwcml2YXRlIHJlY0V2KGU6IFJlY0V2ZW50KTogdm9pZCB7XG4gICAgaWYgKCF0aGlzLnJlYyB8fCB0aGlzLnJlcGxheSkgcmV0dXJuO1xuICAgIHRoaXMucmVjLmV2ZW50cy5wdXNoKGUpO1xuICAgIHRoaXMucGVyc2lzdFJlYygpO1xuICAgIHRoaXMucmVjTGFiZWwoKTtcbiAgICBpZiAodGhpcy5nLm92ZXIpIHNldFRpbWVvdXQoKCkgPT4gdGhpcy5zdG9wUmVjb3JkaW5nKCksIDE1MDApO1xuICB9XG5cbiAgcHJpdmF0ZSBzZXRQYXVzZUljb24oKTogdm9pZCB7XG4gICAgJCgnclBhdXNlJykuaW5uZXJIVE1MID0gdGhpcy5SLnBhdXNlZCA/IElDT05fUExBWSA6IElDT05fUEFVU0U7XG4gICAgJCgnclBhdXNlJykuc2V0QXR0cmlidXRlKCdhcmlhLWxhYmVsJywgdGhpcy5SLnBhdXNlZCA/ICdQbGF5JyA6ICdQYXVzZScpO1xuICB9XG5cbiAgcHJpdmF0ZSBwbGF5RmxvdygpOiB2b2lkIHtcbiAgICBjb25zdCBmcm9tU2V0dXAgPSB0aGlzLmh1ZC5zaG93bignc2V0dXAnKTtcbiAgICB0aGlzLmNob29zZUZpbGUoYXN5bmMgKGQpID0+IHtcbiAgICAgIGlmICghZCB8fCBkLmFwcCAhPT0gJ3BhcmFtYXBhZGhhbScpIHJldHVybiB0aGlzLmh1ZC50b2FzdCgnVGhhdCBpcyBub3QgYSBQYXJhbWFwYWRoYW0gZmlsZScpO1xuICAgICAgaWYgKGQudHlwZSAhPT0gJ3JlY29yZGluZycgfHwgIUFycmF5LmlzQXJyYXkoZC5ldmVudHMpKSByZXR1cm4gdGhpcy5odWQudG9hc3QoJ1RoYXQgZmlsZSBpcyBhIHNhdmVkIGdhbWUgXHUyMDE0IHVzZSBcIkxvYWQgc2F2ZWQgZ2FtZVwiJyk7XG4gICAgICBjb25zdCBlcnIgPSBFLnZhbGlkYXRlKGQuc3RhcnQpO1xuICAgICAgaWYgKGVycikgcmV0dXJuIHRoaXMuaHVkLnRvYXN0KCdDYW5ub3QgcGxheTogJyArIGVyciwgNDAwMCk7XG4gICAgICBpZiAodGhpcy5pblByb2dyZXNzKCkgJiYgIWZyb21TZXR1cCAmJiAhKGF3YWl0IHRoaXMuaHVkLmNvbmZpcm1Cb3goJ1BsYXkgdGhlIHJlY29yZGluZz8nLCAnUGxheWluZyB0aGUgcmVjb3JkaW5nIHdpbGwgcmVwbGFjZSB0aGUgY3VycmVudCBnYW1lLicsICdQbGF5IHJlY29yZGluZycpKSlcbiAgICAgICAgcmV0dXJuO1xuICAgICAgdGhpcy5zdG9wUmVjb3JkaW5nKHRydWUpO1xuICAgICAgdGhpcy5odWQuY2xvc2VPdmVybGF5cygpO1xuICAgICAgdm9pZCB0aGlzLnBsYXlSZWNvcmRpbmcoZCk7XG4gICAgfSk7XG4gIH1cblxuICBwcml2YXRlIHNsZWVwKG1zOiBudW1iZXIpOiBQcm9taXNlPHZvaWQ+IHtcbiAgICByZXR1cm4gbmV3IFByb21pc2UoKHIpID0+IHNldFRpbWVvdXQociwgbXMpKTtcbiAgfVxuXG4gIHByaXZhdGUgYXN5bmMgcGxheVJlY29yZGluZyhkOiBhbnkpOiBQcm9taXNlPHZvaWQ+IHtcbiAgICB0aGlzLm5ld0dhbWVTdGF0ZShkLnN0YXJ0KTtcbiAgICB0aGlzLmZvcmNlZCA9IG51bGw7XG4gICAgdGhpcy50ZXN0QmFkZ2UoKTtcbiAgICB0aGlzLnJlcGxheSA9IHRydWU7XG4gICAgdGhpcy5SLnBhdXNlZCA9IGZhbHNlO1xuICAgIHRoaXMuUi5zdG9wID0gZmFsc2U7XG4gICAgJCgnc2hpZWxkJykuY2xhc3NMaXN0LmFkZCgnb24nKTtcbiAgICAkKCdyYmFyJykuY2xhc3NMaXN0LmFkZCgnb24nKTtcbiAgICBkb2N1bWVudC5ib2R5LmNsYXNzTGlzdC5hZGQoJ3JlcGxheWluZycpO1xuICAgIHRoaXMuc2V0UGF1c2VJY29uKCk7XG4gICAgdGhpcy5yZWNMYWJlbCgpO1xuICAgIHRoaXMucmVmcmVzaCgpO1xuICAgIGF3YWl0IHRoaXMuc2xlZXAoOTAwKTtcbiAgICBjb25zdCBuID0gZC5ldmVudHMubGVuZ3RoO1xuICAgIGxldCBvayA9IHRydWU7XG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCBuOyBpKyspIHtcbiAgICAgIHdoaWxlICh0aGlzLlIucGF1c2VkICYmICF0aGlzLlIuc3RvcCkgYXdhaXQgdGhpcy5zbGVlcCgxMDApO1xuICAgICAgaWYgKHRoaXMuUi5zdG9wKSBicmVhaztcbiAgICAgICQoJ3JJbmZvJykudGV4dENvbnRlbnQgPSBgXHUyNUI2IFJlcGxheSAke2kgKyAxfSAvICR7bn1gO1xuICAgICAgd2hpbGUgKHRoaXMuaG9sZCAmJiAhdGhpcy5SLnN0b3ApIGF3YWl0IHRoaXMuc2xlZXAoNTApO1xuICAgICAgaWYgKCEoYXdhaXQgdGhpcy5yZXBsYXlTdGVwKGQuZXZlbnRzW2ldKSkpIHtcbiAgICAgICAgb2sgPSBmYWxzZTtcbiAgICAgICAgdGhpcy5odWQudG9hc3QoYFJlY29yZGluZyBzdG9wcGVkIGF0IHN0ZXAgJHtpICsgMX06IGl0IGRvZXMgbm90IG1hdGNoIHRoZSBnYW1lYCwgNTAwMCk7XG4gICAgICAgIGJyZWFrO1xuICAgICAgfVxuICAgICAgYXdhaXQgdGhpcy5zbGVlcCg1MDApO1xuICAgIH1cbiAgICB0aGlzLnJlcGxheSA9IGZhbHNlO1xuICAgICQoJ3NoaWVsZCcpLmNsYXNzTGlzdC5yZW1vdmUoJ29uJyk7XG4gICAgJCgncmJhcicpLmNsYXNzTGlzdC5yZW1vdmUoJ29uJyk7XG4gICAgZG9jdW1lbnQuYm9keS5jbGFzc0xpc3QucmVtb3ZlKCdyZXBsYXlpbmcnKTtcbiAgICB0aGlzLnJlY0xhYmVsKCk7XG4gICAgdGhpcy5zYXZlKCk7XG4gICAgdGhpcy5yZWZyZXNoKCk7XG4gICAgaWYgKG9rICYmICF0aGlzLlIuc3RvcCkge1xuICAgICAgdGhpcy5odWQudG9hc3QoJ1JlcGxheSBmaW5pc2hlZCBcdTIwMTQgeW91IGNhbiBjYXJyeSBvbiBwbGF5aW5nIGZyb20gaGVyZScpO1xuICAgICAgc2V0VGltZW91dCgoKSA9PiAodGhpcy5nLm92ZXIgPyB0aGlzLnNob3dXaW4oKSA6IHRoaXMuYWZ0ZXJTdGVwKCkpLCA2MDApO1xuICAgIH0gZWxzZSB0aGlzLmFmdGVyU3RlcCgpO1xuICB9XG5cbiAgcHJpdmF0ZSBhc3luYyByZXBsYXlTdGVwKGU6IFJlY0V2ZW50KTogUHJvbWlzZTxib29sZWFuPiB7XG4gICAgY29uc3QgZyA9IHRoaXMuZztcbiAgICBpZiAoZS5rID09PSAncm9sbCcpIHtcbiAgICAgIGlmICghRS5jYW5Sb2xsKGcpIHx8ICFGQUNFU1tlLnZdKSByZXR1cm4gZmFsc2U7XG4gICAgICByZXR1cm4gYXdhaXQgdGhpcy5kb1JvbGwoeyBhOiBlLmEsIGI6IGUuYiwgdjogZS52IH0pO1xuICAgIH1cbiAgICBpZiAoZS5rID09PSAnbmV4dCcpIHtcbiAgICAgIGNvbnN0IG9rayA9IEUubmV4dChnKTtcbiAgICAgIHRoaXMubm90ZSA9ICcnO1xuICAgICAgdGhpcy5sYXlvdXQoKTtcbiAgICAgIHRoaXMucmVmcmVzaCgpO1xuICAgICAgcmV0dXJuIG9raztcbiAgICB9XG4gICAgaWYgKGUuayA9PT0gJ2Fuc3dlcicpIHtcbiAgICAgIGlmIChnLnBoYXNlICE9PSAnYXNrJykgcmV0dXJuIGZhbHNlO1xuICAgICAgdGhpcy5odWQudG9hc3QoZS55ZXMgPyAnXHUyNzE0IENhcnJ5IG9uIHBsYXlpbmcnIDogJ1x1MjcxNiBHYW1lIGVuZGVkJywgMTQwMCk7XG4gICAgICBFLmFuc3dlcihnLCAhIWUueWVzKTtcbiAgICAgIHRoaXMubGF5b3V0KCk7XG4gICAgICB0aGlzLnJlZnJlc2goKTtcbiAgICAgIHJldHVybiB0cnVlO1xuICAgIH1cbiAgICBpZiAoZS5rID09PSAnYXV0b1Bhc3MnKSB7XG4gICAgICBnLmF1dG9QYXNzID0gISFlLm9uO1xuICAgICAgaWYgKGcuYXV0b1Bhc3MgJiYgZy5waGFzZSA9PT0gJ25leHQnKSBFLm5leHQoZyk7XG4gICAgICB0aGlzLmh1ZC50b2FzdCgnQXV0by1wYXNzICcgKyAoZy5hdXRvUGFzcyA/ICdvbicgOiAnb2ZmJyksIDEyMDApO1xuICAgICAgdGhpcy5sYXlvdXQoKTtcbiAgICAgIHRoaXMucmVmcmVzaCgpO1xuICAgICAgcmV0dXJuIHRydWU7XG4gICAgfVxuICAgIHJldHVybiBmYWxzZTtcbiAgfVxuXG4gIC8vID09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT0gYnV0dG9ucyBhbmQgc2NyZWVuc1xuICBwcml2YXRlIHNvdW5kTGFiZWwoKTogdm9pZCB7XG4gICAgY29uc3Qgb24gPSAhdGhpcy5hdWRpby5pc011dGVkKCk7XG4gICAgJCgnc291bmRCdG4nKS50ZXh0Q29udGVudCA9IG9uID8gJ1x1RDgzRFx1REQwQScgOiAnXHVEODNEXHVERDA3JztcbiAgICAkKCdtU291bmQnKS50ZXh0Q29udGVudCA9IChvbiA/ICdcdUQ4M0RcdUREMEEnIDogJ1x1RDgzRFx1REQwNycpICsgJyBTb3VuZDogJyArIChvbiA/ICdPbicgOiAnT2ZmJyk7XG4gIH1cbiAgcHJpdmF0ZSB0b2dnbGVTb3VuZCgpOiB2b2lkIHtcbiAgICB0aGlzLmF1ZGlvLnVubG9jaygpO1xuICAgIHRoaXMuYXVkaW8udG9nZ2xlTXV0ZSgpO1xuICAgIHRoaXMuc291bmRMYWJlbCgpO1xuICAgIGlmICghdGhpcy5hdWRpby5pc011dGVkKCkpIHRoaXMuYXVkaW8ucGxheUVudGVyKCk7XG4gIH1cbiAgcHJpdmF0ZSB0b2dnbGVab29tKCk6IHZvaWQge1xuICAgIGNvbnN0IG9uID0gIXRoaXMuYm9hcmRTY2VuZS5pc0ZvbGxvd2luZygpO1xuICAgIHRoaXMuYm9hcmRTY2VuZS5zZXRGb2xsb3cob24sIHRoaXMuZm9jdXNDb2luUG9zKCkgPz8gdW5kZWZpbmVkKTtcbiAgICAkKCd6b29tQnRuJykudGV4dENvbnRlbnQgPSBvbiA/ICdcdUQ4M0RcdUREMEUnIDogJ1x1RDgzRFx1REQwRCc7XG4gICAgJCgnem9vbUJ0bicpLmNsYXNzTGlzdC50b2dnbGUoJ29uJywgb24pO1xuICB9XG4gIHByaXZhdGUgZm9jdXNDb2luUG9zKCk6IFRIUkVFLlZlY3RvcjMgfCBudWxsIHtcbiAgICBpZiAoIXRoaXMuZyB8fCAhdGhpcy5wbGF5ZXJzLmxlbmd0aCkgcmV0dXJuIG51bGw7XG4gICAgY29uc3QgaSA9IHRoaXMuYnVzeSA/IHRoaXMuYWN0b3IgOiB0aGlzLmhvbGQgPyB0aGlzLmxhc3RBY3RvciA6IHRoaXMuZy50dXJuO1xuICAgIGNvbnN0IGNvaW4gPSB0aGlzLmJvYXJkU2NlbmUuY29pbnMuZ2V0Q29pbihpKTtcbiAgICByZXR1cm4gY29pbiA/IGNvaW4ucm9vdC5wb3NpdGlvbi5jbG9uZSgpIDogbnVsbDtcbiAgfVxuXG4gIHByaXZhdGUgb3BlblJ1bGVzKGZyb206IHN0cmluZyk6IHZvaWQge1xuICAgIHRoaXMucnVsZXNGcm9tID0gZnJvbTtcbiAgICB0aGlzLmh1ZC5jbG9zZU92ZXJsYXlzKCk7XG4gICAgdGhpcy5odWQuc2hvdygncnVsZXMnKTtcbiAgfVxuICBwcml2YXRlIGNsb3NlUnVsZXMoKTogdm9pZCB7XG4gICAgdGhpcy5odWQuaGlkZSgncnVsZXMnKTtcbiAgICBpZiAodGhpcy5ydWxlc0Zyb20gPT09ICdzZXR1cCcpIHRoaXMuaHVkLnNob3coJ3NldHVwJyk7XG4gICAgZWxzZSB0aGlzLmJhY2tUb0dhbWUoKTtcbiAgfVxuICBwcml2YXRlIG9wZW5JbmZvKGlkOiBzdHJpbmcsIGZyb206IHN0cmluZyk6IHZvaWQge1xuICAgIHRoaXMuaW5mb0Zyb20gPSBmcm9tO1xuICAgIHRoaXMuaHVkLmNsb3NlT3ZlcmxheXMoKTtcbiAgICB0aGlzLmh1ZC5zaG93KGlkKTtcbiAgfVxuICBwcml2YXRlIGNsb3NlSW5mbyhpZDogc3RyaW5nKTogdm9pZCB7XG4gICAgdGhpcy5odWQuaGlkZShpZCk7XG4gICAgaWYgKHRoaXMuaW5mb0Zyb20gPT09ICdzZXR1cCcpIHRoaXMuaHVkLnNob3coJ3NldHVwJyk7XG4gICAgZWxzZSBpZiAodGhpcy5pbmZvRnJvbSA9PT0gJ21lbnUnKSB0aGlzLmh1ZC5zaG93KCdtZW51Jyk7XG4gICAgZWxzZSB0aGlzLmJhY2tUb0dhbWUoKTtcbiAgfVxuICBwcml2YXRlIGJhY2tUb0dhbWUoKTogdm9pZCB7XG4gICAgdGhpcy5yZWZyZXNoKCk7XG4gICAgdGhpcy5haUtpY2soKTtcbiAgfVxuICBwcml2YXRlIGNsaWNrKCk6IHZvaWQge1xuICAgIHRoaXMuYXVkaW8udW5sb2NrKCk7XG4gICAgdGhpcy5hdWRpby5wbGF5KCd1aV9jbGljaycsIDAuNSk7XG4gIH1cblxuICBwcml2YXRlIGJpbmRVaSgpOiB2b2lkIHtcbiAgICBjb25zdCBvbiA9IChpZDogc3RyaW5nLCBmbjogKCkgPT4gdm9pZCwgc291bmQgPSB0cnVlKSA9PiB7XG4gICAgICAkKGlkKS5hZGRFdmVudExpc3RlbmVyKCdjbGljaycsICgpID0+IHtcbiAgICAgICAgaWYgKHNvdW5kKSB0aGlzLmNsaWNrKCk7XG4gICAgICAgIGZuKCk7XG4gICAgICB9KTtcbiAgICB9O1xuICAgIC8vIGhlYWRlclxuICAgIG9uKCdidG4tcmVzZXQtdmlldycsICgpID0+IHtcbiAgICAgIGlmICh0aGlzLmJvYXJkU2NlbmUuaXNGb2xsb3dpbmcoKSkgdGhpcy50b2dnbGVab29tKCk7XG4gICAgICBlbHNlIHRoaXMuYm9hcmRTY2VuZS5yZXNldFZpZXcoKTtcbiAgICB9KTtcbiAgICBvbignem9vbUJ0bicsICgpID0+IHRoaXMudG9nZ2xlWm9vbSgpKTtcbiAgICBvbignc291bmRCdG4nLCAoKSA9PiB0aGlzLnRvZ2dsZVNvdW5kKCksIGZhbHNlKTtcbiAgICBvbignbWVudUJ0bicsICgpID0+IHtcbiAgICAgIHRoaXMucmVmcmVzaCgpO1xuICAgICAgdGhpcy5odWQuc2hvdygnbWVudScpO1xuICAgIH0pO1xuICAgIC8vIGRpY2UgdHJheSwgTmV4dFxuICAgICQoJ2RpY2UtdHJheS13cmFwJykuYWRkRXZlbnRMaXN0ZW5lcignY2xpY2snLCAoKSA9PiB7XG4gICAgICBpZiAodGhpcy5nICYmICFFLmN1cih0aGlzLmcpLmF1dG8pIHZvaWQgdGhpcy5kb1JvbGwoKTtcbiAgICB9KTtcbiAgICBvbignbmV4dEJ0bicsICgpID0+IHtcbiAgICAgIGlmICh0aGlzLmcgJiYgIXRoaXMucmVwbGF5ICYmIEUubmV4dCh0aGlzLmcpKSB7XG4gICAgICAgIHRoaXMucmVjRXYoeyBrOiAnbmV4dCcgfSk7XG4gICAgICAgIHRoaXMubm90ZSA9ICcnO1xuICAgICAgICB0aGlzLnNhdmUoKTtcbiAgICAgICAgdGhpcy5sYXlvdXQoKTtcbiAgICAgICAgdGhpcy5yZWZyZXNoKCk7XG4gICAgICAgIHRoaXMuYWlLaWNrKCk7XG4gICAgICB9XG4gICAgfSk7XG4gICAgLy8gbWVudVxuICAgIG9uKCdtQ2xvc2UnLCAoKSA9PiB7XG4gICAgICB0aGlzLmh1ZC5oaWRlKCdtZW51Jyk7XG4gICAgICB0aGlzLmJhY2tUb0dhbWUoKTtcbiAgICB9KTtcbiAgICBvbignbUF1dG8nLCAoKSA9PiB7XG4gICAgICBjb25zdCBnID0gdGhpcy5nO1xuICAgICAgaWYgKCFnKSByZXR1cm47XG4gICAgICBnLmF1dG9QYXNzID0gIWcuYXV0b1Bhc3M7XG4gICAgICB0aGlzLnJlY0V2KHsgazogJ2F1dG9QYXNzJywgb246IGcuYXV0b1Bhc3MgfSk7XG4gICAgICBpZiAoZy5hdXRvUGFzcyAmJiBnLnBoYXNlID09PSAnbmV4dCcpIEUubmV4dChnKTtcbiAgICAgIHRoaXMuc2F2ZSgpO1xuICAgICAgdGhpcy5sYXlvdXQoKTtcbiAgICAgIHRoaXMucmVmcmVzaCgpO1xuICAgIH0pO1xuICAgIG9uKCdtU291bmQnLCAoKSA9PiB0aGlzLnRvZ2dsZVNvdW5kKCksIGZhbHNlKTtcbiAgICBvbignbUZ1bGwnLCAoKSA9PiB0aGlzLnRvZ2dsZUZ1bGwoKSk7XG4gICAgb24oJ21OZXcnLCAoKSA9PiB7XG4gICAgICB0aGlzLmh1ZC5oaWRlKCdtZW51Jyk7XG4gICAgICB0aGlzLm9wZW5TZXR1cCgpO1xuICAgIH0pO1xuICAgIG9uKCdtUnVsZXMnLCAoKSA9PiB0aGlzLm9wZW5SdWxlcygnbWVudScpKTtcbiAgICBvbignbVBIaXN0JywgKCkgPT4gdGhpcy5vcGVuSW5mbygncGhpc3QnLCAnbWVudScpKTtcbiAgICBvbignbUhpc3QnLCAoKSA9PiB0aGlzLm9wZW5JbmZvKCdoaXN0JywgJ21lbnUnKSk7XG4gICAgb24oJ21TYXZlJywgKCkgPT4gdGhpcy5zYXZlVG9GaWxlKCkpO1xuICAgIG9uKCdtTG9hZCcsICgpID0+IHRoaXMubG9hZEZsb3coKSk7XG4gICAgb24oJ21SZWMnLCAoKSA9PiB7XG4gICAgICBpZiAodGhpcy5yZWMpIHRoaXMuc3RvcFJlY29yZGluZygpO1xuICAgICAgZWxzZSB0aGlzLnN0YXJ0UmVjb3JkaW5nKCk7XG4gICAgICB0aGlzLmh1ZC5oaWRlKCdtZW51Jyk7XG4gICAgICB0aGlzLmJhY2tUb0dhbWUoKTtcbiAgICB9KTtcbiAgICBvbignbVBsYXknLCAoKSA9PiB0aGlzLnBsYXlGbG93KCkpO1xuICAgIG9uKCdydWxlc0Nsb3NlJywgKCkgPT4gdGhpcy5jbG9zZVJ1bGVzKCkpO1xuICAgIG9uKCdwaENsb3NlJywgKCkgPT4gdGhpcy5jbG9zZUluZm8oJ3BoaXN0JykpO1xuICAgIG9uKCdoQ2xvc2UnLCAoKSA9PiB0aGlzLmNsb3NlSW5mbygnaGlzdCcpKTtcbiAgICAvLyBzZXR1cFxuICAgIG9uKCdzdGFydEJ0bicsICgpID0+IHRoaXMuc3RhcnRHYW1lKGZhbHNlKSk7XG4gICAgb24oJ3JhbmRCdG4nLCAoKSA9PiB0aGlzLnN0YXJ0R2FtZSh0cnVlKSk7XG4gICAgb24oJ3Jlc3VtZUJ0bicsICgpID0+IHRoaXMucmVzdW1lKCkpO1xuICAgIG9uKCdsb2FkQnRuMicsICgpID0+IHRoaXMubG9hZEZsb3coKSk7XG4gICAgb24oJ3BsYXlCdG4yJywgKCkgPT4gdGhpcy5wbGF5RmxvdygpKTtcbiAgICBvbigncnVsZXNCdG4yJywgKCkgPT4gdGhpcy5vcGVuUnVsZXMoJ3NldHVwJykpO1xuICAgIG9uKCdwaEJ0bjInLCAoKSA9PiB0aGlzLm9wZW5JbmZvKCdwaGlzdCcsICdzZXR1cCcpKTtcbiAgICAvLyBxdWVzdGlvbnMgYW5kIHJlc3VsdHNcbiAgICBvbignYXNrWWVzJywgKCkgPT4ge1xuICAgICAgdGhpcy5odWQuaGlkZSgnYXNrTycpO1xuICAgICAgRS5hbnN3ZXIodGhpcy5nLCB0cnVlKTtcbiAgICAgIHRoaXMucmVjRXYoeyBrOiAnYW5zd2VyJywgeWVzOiB0cnVlIH0pO1xuICAgICAgdGhpcy5zYXZlKCk7XG4gICAgICB0aGlzLmxheW91dCgpO1xuICAgICAgdGhpcy5yZWZyZXNoKCk7XG4gICAgICB0aGlzLmFmdGVyU3RlcCgpO1xuICAgIH0pO1xuICAgIG9uKCdhc2tObycsICgpID0+IHtcbiAgICAgIHRoaXMuaHVkLmhpZGUoJ2Fza08nKTtcbiAgICAgIEUuYW5zd2VyKHRoaXMuZywgZmFsc2UpO1xuICAgICAgdGhpcy5yZWNFdih7IGs6ICdhbnN3ZXInLCB5ZXM6IGZhbHNlIH0pO1xuICAgICAgdGhpcy5zYXZlKCk7XG4gICAgICB0aGlzLnJlZnJlc2goKTtcbiAgICAgIHRoaXMuc2hvd1dpbigpO1xuICAgIH0pO1xuICAgIG9uKCd3aW5OZXcnLCAoKSA9PiB7XG4gICAgICB0aGlzLmh1ZC5oaWRlKCd3aW5PJyk7XG4gICAgICB0aGlzLm9wZW5TZXR1cCgpO1xuICAgIH0pO1xuICAgIG9uKCd3aW5DbG9zZScsICgpID0+IHRoaXMuaHVkLmhpZGUoJ3dpbk8nKSk7XG4gICAgb24oJ2NlbGViR28nLCAoKSA9PiB7XG4gICAgICB0aGlzLmF1ZGlvLnVubG9jaygpO1xuICAgICAgdGhpcy5jbG9zZUNlbGVicmF0ZSgpO1xuICAgIH0sIGZhbHNlKTtcbiAgICAvLyByZXBsYXkgYmFyXG4gICAgb24oJ3JQYXVzZScsICgpID0+IHtcbiAgICAgIHRoaXMuUi5wYXVzZWQgPSAhdGhpcy5SLnBhdXNlZDtcbiAgICAgIHRoaXMuc2V0UGF1c2VJY29uKCk7XG4gICAgfSk7XG4gICAgb24oJ3JTdG9wJywgKCkgPT4ge1xuICAgICAgdGhpcy5SLnN0b3AgPSB0cnVlO1xuICAgICAgdGhpcy5SLnBhdXNlZCA9IGZhbHNlO1xuICAgICAgdGhpcy5odWQudG9hc3QoJ1JlcGxheSBzdG9wcGVkIFx1MjAxNCB0aGUgZ2FtZSBzdGF5cyBhdCB0aGlzIHBvaW50Jyk7XG4gICAgfSk7XG4gICAgLy8gZmlsZSBwaWNrZXJcbiAgICAoJCgnZmlsZUluJykgYXMgSFRNTElucHV0RWxlbWVudCkub25jaGFuZ2UgPSAoZSkgPT4ge1xuICAgICAgY29uc3QgaW5wdXQgPSBlLnRhcmdldCBhcyBIVE1MSW5wdXRFbGVtZW50O1xuICAgICAgY29uc3QgZiA9IGlucHV0LmZpbGVzPy5bMF07XG4gICAgICBpbnB1dC52YWx1ZSA9ICcnO1xuICAgICAgaWYgKCFmIHx8ICF0aGlzLmZpbGVQaWNrKSByZXR1cm47XG4gICAgICBjb25zdCBjYiA9IHRoaXMuZmlsZVBpY2s7XG4gICAgICBjb25zdCByID0gbmV3IEZpbGVSZWFkZXIoKTtcbiAgICAgIHIub25sb2FkID0gKCkgPT4ge1xuICAgICAgICBsZXQgZCA9IG51bGw7XG4gICAgICAgIHRyeSB7XG4gICAgICAgICAgZCA9IEpTT04ucGFyc2UoU3RyaW5nKHIucmVzdWx0KSk7XG4gICAgICAgIH0gY2F0Y2gge1xuICAgICAgICAgIGQgPSBudWxsO1xuICAgICAgICB9XG4gICAgICAgIGNiKGQpO1xuICAgICAgfTtcbiAgICAgIHIucmVhZEFzVGV4dChmKTtcbiAgICB9O1xuXG4gICAgLy8ga2V5Ym9hcmQ6IFNwYWNlIC8gRW50ZXIgcm9sbCwgUiByZXNldHMgdGhlIGNhbWVyYVxuICAgIHdpbmRvdy5hZGRFdmVudExpc3RlbmVyKCdrZXlkb3duJywgKGUpID0+IHtcbiAgICAgIGNvbnN0IHRhZyA9IChkb2N1bWVudC5hY3RpdmVFbGVtZW50IGFzIEhUTUxFbGVtZW50IHwgbnVsbCk/LnRhZ05hbWUgfHwgJyc7XG4gICAgICBpZiAoL0lOUFVUfFRFWFRBUkVBfFNFTEVDVHxCVVRUT04vLnRlc3QodGFnKSB8fCB0aGlzLmh1ZC5vdmVybGF5T3BlbigpIHx8ICF0aGlzLmcpIHJldHVybjtcbiAgICAgIGlmIChlLmNvZGUgPT09ICdTcGFjZScgfHwgZS5jb2RlID09PSAnRW50ZXInKSB7XG4gICAgICAgIGUucHJldmVudERlZmF1bHQoKTtcbiAgICAgICAgaWYgKCFFLmN1cih0aGlzLmcpLmF1dG8pIHZvaWQgdGhpcy5kb1JvbGwoKTtcbiAgICAgIH0gZWxzZSBpZiAoZS5jb2RlID09PSAnS2V5UicpIHtcbiAgICAgICAgdGhpcy5ib2FyZFNjZW5lLnJlc2V0VmlldygpO1xuICAgICAgfVxuICAgIH0pO1xuICAgIHdpbmRvdy5hZGRFdmVudExpc3RlbmVyKCdyZXNpemUnLCAoKSA9PiB7XG4gICAgICB0aGlzLmJvYXJkU2NlbmUucmVzaXplKCk7XG4gICAgICB0aGlzLmRpY2VUcmF5LnJlc2l6ZSgpO1xuICAgIH0pO1xuICAgIHdpbmRvdy5hZGRFdmVudExpc3RlbmVyKCdwb2ludGVyZG93bicsICgpID0+IHRoaXMuYXVkaW8udW5sb2NrKCksIHsgcGFzc2l2ZTogdHJ1ZSB9KTtcbiAgfVxuXG4gIC8vID09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT0gZnVsbCBzY3JlZW4sIGtlZXAgYXdha2UsIHBob25lIGJhY2sgYnV0dG9uIChhcyAyRClcbiAgcHJpdmF0ZSBmc0VsKCk6IEVsZW1lbnQgfCBudWxsIHtcbiAgICByZXR1cm4gZG9jdW1lbnQuZnVsbHNjcmVlbkVsZW1lbnQgfHwgKGRvY3VtZW50IGFzIGFueSkud2Via2l0RnVsbHNjcmVlbkVsZW1lbnQgfHwgbnVsbDtcbiAgfVxuICBwcml2YXRlIGZzQXZhaWwoKTogYm9vbGVhbiB7XG4gICAgY29uc3QgZCA9IGRvY3VtZW50LmRvY3VtZW50RWxlbWVudCBhcyBhbnk7XG4gICAgcmV0dXJuICEhKGQucmVxdWVzdEZ1bGxzY3JlZW4gfHwgZC53ZWJraXRSZXF1ZXN0RnVsbHNjcmVlbik7XG4gIH1cbiAgcHJpdmF0ZSBlbnRlckZ1bGwoKTogUHJvbWlzZTx2b2lkPiB7XG4gICAgY29uc3QgZCA9IGRvY3VtZW50LmRvY3VtZW50RWxlbWVudCBhcyBhbnk7XG4gICAgY29uc3QgZiA9IGQucmVxdWVzdEZ1bGxzY3JlZW4gfHwgZC53ZWJraXRSZXF1ZXN0RnVsbHNjcmVlbjtcbiAgICBpZiAoIWYpIHJldHVybiBQcm9taXNlLnJlamVjdCgpO1xuICAgIHRyeSB7XG4gICAgICByZXR1cm4gUHJvbWlzZS5yZXNvbHZlKGYuY2FsbChkLCB7IG5hdmlnYXRpb25VSTogJ2hpZGUnIH0pKTtcbiAgICB9IGNhdGNoIChlKSB7XG4gICAgICByZXR1cm4gUHJvbWlzZS5yZWplY3QoZSk7XG4gICAgfVxuICB9XG4gIHByaXZhdGUgZXhpdEZ1bGwoKTogdm9pZCB7XG4gICAgY29uc3QgZiA9IGRvY3VtZW50LmV4aXRGdWxsc2NyZWVuIHx8IChkb2N1bWVudCBhcyBhbnkpLndlYmtpdEV4aXRGdWxsc2NyZWVuO1xuICAgIGlmIChmICYmIHRoaXMuZnNFbCgpKSBmLmNhbGwoZG9jdW1lbnQpO1xuICB9XG4gIHByaXZhdGUgZnVsbExhYmVsKCk6IHZvaWQge1xuICAgICQoJ21GdWxsJykudGV4dENvbnRlbnQgPSAnXHUyNkY2IEZ1bGwgc2NyZWVuOiAnICsgKHRoaXMuZnVsbFByZWYgPyAnT24nIDogJ09mZicpO1xuICB9XG4gIHByaXZhdGUgdG9nZ2xlRnVsbCgpOiB2b2lkIHtcbiAgICB0aGlzLmZ1bGxQcmVmID0gIXRoaXMuZnVsbFByZWY7XG4gICAgaWYgKHRoaXMuZnVsbFByZWYpIHtcbiAgICAgIGlmICghdGhpcy5mc0F2YWlsKCkpIHRoaXMuaHVkLnRvYXN0KCdUaGlzIGJyb3dzZXIgY2Fubm90IGdvIGZ1bGwgc2NyZWVuJyk7XG4gICAgICBlbHNlIHRoaXMuZW50ZXJGdWxsKCkuY2F0Y2goKCkgPT4ge30pO1xuICAgIH0gZWxzZSB7XG4gICAgICB0aGlzLmV4aXRGdWxsKCk7XG4gICAgICB0aGlzLmh1ZC50b2FzdCgnRnVsbCBzY3JlZW4gb2ZmJyk7XG4gICAgfVxuICAgIHNhZmVTYXZlU2V0dGluZyhLRVkuZnVsbCwgdGhpcy5mdWxsUHJlZiA/ICcxJyA6ICcwJyk7XG4gICAgdGhpcy5mdWxsTGFiZWwoKTtcbiAgfVxuICBwcml2YXRlIGtlZXBBd2FrZSgpOiB2b2lkIHtcbiAgICB0cnkge1xuICAgICAgY29uc3QgbmF2ID0gbmF2aWdhdG9yIGFzIGFueTtcbiAgICAgIGlmICgnd2FrZUxvY2snIGluIG5hdiAmJiBkb2N1bWVudC52aXNpYmlsaXR5U3RhdGUgPT09ICd2aXNpYmxlJyAmJiAhdGhpcy53YWtlKVxuICAgICAgICBuYXYud2FrZUxvY2tcbiAgICAgICAgICAucmVxdWVzdCgnc2NyZWVuJylcbiAgICAgICAgICAudGhlbigodzogYW55KSA9PiB7XG4gICAgICAgICAgICB0aGlzLndha2UgPSB3O1xuICAgICAgICAgICAgdy5hZGRFdmVudExpc3RlbmVyKCdyZWxlYXNlJywgKCkgPT4gKHRoaXMud2FrZSA9IG51bGwpKTtcbiAgICAgICAgICB9KVxuICAgICAgICAgIC5jYXRjaCgoKSA9PiB7fSk7XG4gICAgfSBjYXRjaCB7XG4gICAgICAvLyBub3Qgc3VwcG9ydGVkXG4gICAgfVxuICB9XG4gIHByaXZhdGUgYXJtQmFjaygpOiB2b2lkIHtcbiAgICBpZiAoIXRoaXMuYmFja0FybWVkICYmICF0aGlzLmxlYXZpbmcgJiYgIXRoaXMuaHVkLnNob3duKCdleGl0TycpKSB7XG4gICAgICB0cnkge1xuICAgICAgICBoaXN0b3J5LnB1c2hTdGF0ZSh7IHBwM2Q6IDEgfSwgJycpO1xuICAgICAgICB0aGlzLmJhY2tBcm1lZCA9IHRydWU7XG4gICAgICB9IGNhdGNoIHtcbiAgICAgICAgLy8gaWdub3JlXG4gICAgICB9XG4gICAgfVxuICB9XG5cbiAgcHJpdmF0ZSBiaW5kQXBwU2hlbGwoKTogdm9pZCB7XG4gICAgWydmdWxsc2NyZWVuY2hhbmdlJywgJ3dlYmtpdGZ1bGxzY3JlZW5jaGFuZ2UnXS5mb3JFYWNoKChldikgPT5cbiAgICAgIGRvY3VtZW50LmFkZEV2ZW50TGlzdGVuZXIoZXYsICgpID0+IHtcbiAgICAgICAgdGhpcy5mdWxsTGFiZWwoKTtcbiAgICAgICAgc2V0VGltZW91dCgoKSA9PiB7XG4gICAgICAgICAgdGhpcy5ib2FyZFNjZW5lLnJlc2l6ZSgpO1xuICAgICAgICAgIHRoaXMuZGljZVRyYXkucmVzaXplKCk7XG4gICAgICAgIH0sIDEyMCk7XG4gICAgICB9KVxuICAgICk7XG4gICAgLy8gYnJvd3NlcnMgYWxsb3cgZnVsbCBzY3JlZW4gb25seSBhZnRlciBhIHRhcCwgc28gaXQgaXMgKHJlLSllbnRlcmVkIG9uIGEgdGFwXG4gICAgZG9jdW1lbnQuYWRkRXZlbnRMaXN0ZW5lcihcbiAgICAgICdwb2ludGVyZG93bicsXG4gICAgICAoZSkgPT4ge1xuICAgICAgICBpZiAoIXRoaXMuZnVsbFByZWYgfHwgdGhpcy5mc0VsKCkgfHwgIXRoaXMuZnNBdmFpbCgpIHx8IHRoaXMubGVhdmluZykgcmV0dXJuO1xuICAgICAgICAvLyBnb2luZyBmdWxsIHNjcmVlbiB1c2VzIHVwIHRoZSB0YXAsIGFuZCB0aGUgZmlsZSBwaWNrZXIgbmVlZHMgaXQsIHNvIHNraXAgaXQgb24gdGhlIGZpbGUgYnV0dG9uc1xuICAgICAgICBjb25zdCB0ID0gZS50YXJnZXQgYXMgRWxlbWVudCB8IG51bGw7XG4gICAgICAgIGlmICh0ICYmIHQuY2xvc2VzdCAmJiB0LmNsb3Nlc3QoJyNsb2FkQnRuMiwjbUxvYWQsI3BsYXlCdG4yLCNtUGxheScpKSByZXR1cm47XG4gICAgICAgIHRoaXMuZW50ZXJGdWxsKCkuY2F0Y2goKCkgPT4ge30pO1xuICAgICAgfSxcbiAgICAgIHRydWVcbiAgICApO1xuICAgIGRvY3VtZW50LmFkZEV2ZW50TGlzdGVuZXIoJ3Zpc2liaWxpdHljaGFuZ2UnLCAoKSA9PiB0aGlzLmtlZXBBd2FrZSgpKTtcbiAgICBkb2N1bWVudC5hZGRFdmVudExpc3RlbmVyKCdwb2ludGVyZG93bicsICgpID0+IHRoaXMua2VlcEF3YWtlKCksIHsgb25jZTogdHJ1ZSB9KTtcblxuICAgIGRvY3VtZW50LmFkZEV2ZW50TGlzdGVuZXIoJ3BvaW50ZXJkb3duJywgKCkgPT4gdGhpcy5hcm1CYWNrKCksIHRydWUpO1xuICAgIGNvbnN0IHNob3duID0gKGlkOiBzdHJpbmcpID0+IHRoaXMuaHVkLnNob3duKGlkKTtcbiAgICB3aW5kb3cuYWRkRXZlbnRMaXN0ZW5lcigncG9wc3RhdGUnLCAoKSA9PiB7XG4gICAgICB0aGlzLmJhY2tBcm1lZCA9IGZhbHNlO1xuICAgICAgaWYgKHRoaXMubGVhdmluZyB8fCBzaG93bignZXhpdE8nKSkgcmV0dXJuOyAvLyBzZWNvbmQgYmFjayB3aGlsZSBhc2tpbmc6IGxldCB0aGUgYXBwIGNsb3NlXG4gICAgICBpZiAoc2hvd24oJ3BpY2tPJykpIHtcbiAgICAgICAgdGhpcy5odWQuaGlkZSgncGlja08nKTtcbiAgICAgICAgcmV0dXJuIHRoaXMuYXJtQmFjaygpO1xuICAgICAgfVxuICAgICAgaWYgKHNob3duKCdhc2tPJykpIHJldHVybiB0aGlzLmFybUJhY2soKTsgLy8gYSBxdWVzdGlvbiBtdXN0IGJlIGFuc3dlcmVkIHdpdGggdGhlIGJ1dHRvbnNcbiAgICAgIGlmIChzaG93bignY2VsZWJPJykpIHtcbiAgICAgICAgdGhpcy5jbG9zZUNlbGVicmF0ZSgpO1xuICAgICAgICByZXR1cm4gdGhpcy5hcm1CYWNrKCk7XG4gICAgICB9XG4gICAgICBpZiAoc2hvd24oJ2NvbmZPJykpIHtcbiAgICAgICAgKCQoJ2NvbmZObycpLnN0eWxlLmRpc3BsYXkgIT09ICdub25lJyA/ICQoJ2NvbmZObycpIDogJCgnY29uZk9rJykpLmNsaWNrKCk7XG4gICAgICAgIHJldHVybiB0aGlzLmFybUJhY2soKTtcbiAgICAgIH1cbiAgICAgIGlmIChzaG93bigncGhpc3QnKSkge1xuICAgICAgICB0aGlzLmNsb3NlSW5mbygncGhpc3QnKTtcbiAgICAgICAgcmV0dXJuIHRoaXMuYXJtQmFjaygpO1xuICAgICAgfVxuICAgICAgaWYgKHNob3duKCdoaXN0JykpIHtcbiAgICAgICAgdGhpcy5jbG9zZUluZm8oJ2hpc3QnKTtcbiAgICAgICAgcmV0dXJuIHRoaXMuYXJtQmFjaygpO1xuICAgICAgfVxuICAgICAgaWYgKHRoaXMucmVwbGF5ICYmICF0aGlzLlIucGF1c2VkKSB7XG4gICAgICAgIHRoaXMuUi5wYXVzZWQgPSB0cnVlO1xuICAgICAgICB0aGlzLnNldFBhdXNlSWNvbigpO1xuICAgICAgfVxuICAgICAgaWYgKHNob3duKCdydWxlcycpKSB7XG4gICAgICAgIHRoaXMuY2xvc2VSdWxlcygpO1xuICAgICAgICByZXR1cm4gdGhpcy5hcm1CYWNrKCk7XG4gICAgICB9XG4gICAgICBjb25zdCB0b3AgPSBbJ3dpbk8nLCAnbWVudSddLmZpbmQoc2hvd24pO1xuICAgICAgaWYgKHRvcCkge1xuICAgICAgICB0aGlzLmh1ZC5oaWRlKHRvcCk7XG4gICAgICAgIHRoaXMuYmFja1RvR2FtZSgpO1xuICAgICAgICByZXR1cm4gdGhpcy5hcm1CYWNrKCk7XG4gICAgICB9XG4gICAgICBpZiAoc2hvd24oJ3NldHVwJykgJiYgdGhpcy5nICYmICF0aGlzLmcub3ZlciAmJiB0aGlzLmcucGxheWVycy5zb21lKChwOiBhbnkpID0+IHAucG9zID4gMCkpIHtcbiAgICAgICAgdGhpcy5odWQuaGlkZSgnc2V0dXAnKTtcbiAgICAgICAgdGhpcy5iYWNrVG9HYW1lKCk7XG4gICAgICAgIHJldHVybiB0aGlzLmFybUJhY2soKTtcbiAgICAgIH1cbiAgICAgIHRoaXMuaHVkLmNsb3NlT3ZlcmxheXMoKTtcbiAgICAgIHRoaXMuaHVkLnNob3coJ2V4aXRPJyk7IC8vIG5vdCByZS1hcm1lZDogcHJlc3NpbmcgYmFjayBhZ2FpbiBsZWF2ZXNcbiAgICB9KTtcbiAgICAkKCdleFN0YXknKS5vbmNsaWNrID0gKCkgPT4ge1xuICAgICAgdGhpcy5odWQuaGlkZSgnZXhpdE8nKTtcbiAgICAgIGlmICh0aGlzLmcgJiYgIXRoaXMuZy5vdmVyICYmIHRoaXMuZy5wbGF5ZXJzLnNvbWUoKHA6IGFueSkgPT4gcC5wb3MgPiAwKSkgdGhpcy5iYWNrVG9HYW1lKCk7XG4gICAgICBlbHNlIHRoaXMub3BlblNldHVwKCk7XG4gICAgICB0aGlzLmFybUJhY2soKTtcbiAgICB9O1xuICAgICQoJ2V4TGVhdmUnKS5vbmNsaWNrID0gKCkgPT4ge1xuICAgICAgdGhpcy5zYXZlKCk7XG4gICAgICB0aGlzLmxlYXZpbmcgPSB0cnVlO1xuICAgICAgdGhpcy5odWQuaGlkZSgnZXhpdE8nKTtcbiAgICAgIGlmICh0aGlzLmZzRWwoKSkgdGhpcy5leGl0RnVsbCgpO1xuICAgICAgdHJ5IHtcbiAgICAgICAgd2luZG93LmNsb3NlKCk7XG4gICAgICB9IGNhdGNoIHtcbiAgICAgICAgLy8gaWdub3JlXG4gICAgICB9XG4gICAgICB0aGlzLmh1ZC5zaG93KCdieWVPJyk7XG4gICAgfTtcbiAgICAkKCdieWVPJykub25jbGljayA9ICgpID0+IHtcbiAgICAgIHRoaXMubGVhdmluZyA9IGZhbHNlO1xuICAgICAgdGhpcy5odWQuaGlkZSgnYnllTycpO1xuICAgICAgaWYgKCF0aGlzLmcgfHwgdGhpcy5nLm92ZXIpIHRoaXMub3BlblNldHVwKCk7XG4gICAgICB0aGlzLmFybUJhY2soKTtcbiAgICB9O1xuICB9XG5cbiAgLy8gPT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PSBhbmltYXRpb24gbG9vcFxuICBwcml2YXRlIHN0ZXBTaW11bGF0aW9uKGR0OiBudW1iZXIpOiB2b2lkIHtcbiAgICB0aGlzLnBvbGxHYW1lcGFkKCk7XG4gICAgY29uc3QgYSA9IHRoaXMuYWN0aXZlQW5pbTtcbiAgICBpZiAoIWEpIHJldHVybjtcbiAgICBhLmVsYXBzZWQgKz0gZHQ7XG4gICAgY29uc3QgZmluaXNoID0gKCkgPT4ge1xuICAgICAgdGhpcy5hY3RpdmVBbmltID0gbnVsbDtcbiAgICAgIGEuZG9uZSgpO1xuICAgIH07XG4gICAgaWYgKGEua2luZCA9PT0gJ3dhaXQnKSB7XG4gICAgICBpZiAoYS5lbGFwc2VkID49IGEuZHVyYXRpb24pIGZpbmlzaCgpO1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICBjb25zdCBjb2luID0gdGhpcy5ib2FyZFNjZW5lLmNvaW5zLmdldENvaW4oYS5wbGF5ZXJJbmRleCk7XG4gICAgaWYgKCFjb2luKSByZXR1cm4gZmluaXNoKCk7XG5cbiAgICBpZiAoYS5raW5kID09PSAnaG9wJyAmJiBhLnBhdGhTcXVhcmVzKSB7XG4gICAgICBjb25zdCBzdGVwSWR4ID0gYS5zdGVwSW5kZXggPz8gMDtcbiAgICAgIGNvbnN0IGZyb21TcSA9IHN0ZXBJZHggPT09IDAgPyBhLmZyb21TcXVhcmUgPz8gMCA6IGEucGF0aFNxdWFyZXNbc3RlcElkeCAtIDFdO1xuICAgICAgY29uc3QgdG9TcSA9IGEucGF0aFNxdWFyZXNbc3RlcElkeF07XG4gICAgICBjb25zdCB0ID0gTWF0aC5taW4oMSwgYS5lbGFwc2VkIC8gYS5kdXJhdGlvbik7XG4gICAgICBjb2luLnJvb3QucG9zaXRpb24uY29weSh0aGlzLmJvYXJkU2NlbmUuY29pbnMuZ2V0U3F1YXJlSG9wUG9zKGZyb21TcSwgdG9TcSwgdCwgdGhpcy5wbGF5ZXJzLCBhLnBsYXllckluZGV4KSk7XG4gICAgICBpZiAodCA+PSAxKSB7XG4gICAgICAgIHRoaXMuYXVkaW8ucGxheSgnY29pbl9ob3AnLCAwLjY1LCAwLjk2ICsgTWF0aC5taW4oc3RlcElkeCwgMTIpICogMC4wNCk7XG4gICAgICAgIGlmIChzdGVwSWR4ICsgMSA8IGEucGF0aFNxdWFyZXMubGVuZ3RoKSB7XG4gICAgICAgICAgYS5zdGVwSW5kZXggPSBzdGVwSWR4ICsgMTtcbiAgICAgICAgICBhLmVsYXBzZWQgPSAwO1xuICAgICAgICAgIGEuZHVyYXRpb24gPSAwLjI0O1xuICAgICAgICB9IGVsc2UgZmluaXNoKCk7XG4gICAgICB9XG4gICAgfSBlbHNlIGlmIChhLmtpbmQgPT09ICdsYWRkZXInICYmIGEubGFkZGVyRm9vdCAhPT0gdW5kZWZpbmVkKSB7XG4gICAgICBjb25zdCB0ID0gTWF0aC5taW4oMSwgYS5lbGFwc2VkIC8gYS5kdXJhdGlvbik7XG4gICAgICBjb2luLnJvb3QucG9zaXRpb24uY29weSh0aGlzLmJvYXJkU2NlbmUubGFkZGVycy5nZXRDbGltYlBvaW50KGEubGFkZGVyRm9vdCwgdCkpO1xuICAgICAgY29uc3QgbGFkZGVyID0gdGhpcy5ib2FyZFNjZW5lLmxhZGRlcnMuZ2V0TGFkZGVyQnlGb290KGEubGFkZGVyRm9vdCk7XG4gICAgICBjb25zdCBydW5ncyA9IGxhZGRlciA/IGxhZGRlci5ydW5nQ291bnQgOiA2O1xuICAgICAgY29uc3QgcnVuZ0lkeCA9IE1hdGguZmxvb3IodCAqIHJ1bmdzKTtcbiAgICAgIGlmIChydW5nSWR4ICE9PSBhLmxhc3RSdW5nU291bmQgJiYgcnVuZ0lkeCA8IHJ1bmdzKSB7XG4gICAgICAgIGEubGFzdFJ1bmdTb3VuZCA9IHJ1bmdJZHg7XG4gICAgICAgIHRoaXMuYXVkaW8ucGxheSgnbGFkZGVyX3N0ZXAnLCAwLjYyLCAwLjkyICsgKHJ1bmdJZHggLyBNYXRoLm1heCgxLCBydW5ncykpICogMC4zNSk7XG4gICAgICB9XG4gICAgICBpZiAodCA+PSAxKSBmaW5pc2goKTtcbiAgICB9IGVsc2UgaWYgKGEua2luZCA9PT0gJ3NuYWtlJyAmJiBhLnNuYWtlSGVhZCAhPT0gdW5kZWZpbmVkKSB7XG4gICAgICBjb25zdCB0b3RhbFQgPSBNYXRoLm1pbigxLCBhLmVsYXBzZWQgLyBhLmR1cmF0aW9uKTtcbiAgICAgIGNvbnN0IGhlYWRQb3MgPSB0aGlzLmJvYXJkU2NlbmUuc25ha2VzLmdldFNwaW5lUG9pbnQoYS5zbmFrZUhlYWQsIDApO1xuICAgICAgY29uc3QgdGFpbFBvcyA9IHRoaXMuYm9hcmRTY2VuZS5zbmFrZXMuZ2V0U3BpbmVQb2ludChhLnNuYWtlSGVhZCwgMSk7XG4gICAgICBpZiAodG90YWxUIDwgMC4yNCkge1xuICAgICAgICAvLyB0aGUgc2VycGVudCBvcGVucyBpdHMgamF3czsgdGhlIGNvaW4gaXMgcHVsbGVkIGludG8gdGhlIG1vdXRoIGFuZCBzaHJpbmtzXG4gICAgICAgIGNvbnN0IHUgPSB0b3RhbFQgLyAwLjI0O1xuICAgICAgICB0aGlzLmJvYXJkU2NlbmUuc25ha2VzLnNldFN3YWxsb3dTdGF0ZShhLnNuYWtlSGVhZCwgMC4wLCB1ICogMC40NSwgTWF0aC5zaW4odSAqIE1hdGguUEkgKiAwLjg1KSk7XG4gICAgICAgIGNvaW4ucm9vdC52aXNpYmxlID0gdHJ1ZTtcbiAgICAgICAgY29pbi5yb290LnBvc2l0aW9uLmxlcnAoaGVhZFBvcywgTWF0aC5taW4oMSwgdSAqIDEuNCkpO1xuICAgICAgICBjb2luLm1vZGVsLnNjYWxlLnNldFNjYWxhcihjb2luLmJhc2VTY2FsZSAqIE1hdGgubWF4KDAuMDgsIDEgLSB1ICogMC45MikpO1xuICAgICAgfSBlbHNlIGlmICh0b3RhbFQgPCAwLjg4KSB7XG4gICAgICAgIC8vIGEgYnVsZ2Ugc2xpZGVzIGZyb20gaGVhZCB0byB0YWlsXG4gICAgICAgIGlmICghYS5zd2FsbG93U291bmRQbGF5ZWQpIHtcbiAgICAgICAgICBhLnN3YWxsb3dTb3VuZFBsYXllZCA9IHRydWU7XG4gICAgICAgICAgdGhpcy5hdWRpby5wbGF5KCdzbmFrZV9zd2FsbG93JywgMC44OCk7XG4gICAgICAgIH1cbiAgICAgICAgY29pbi5yb290LnZpc2libGUgPSBmYWxzZTtcbiAgICAgICAgY29uc3QgdSA9ICh0b3RhbFQgLSAwLjI0KSAvICgwLjg4IC0gMC4yNCk7XG4gICAgICAgIHRoaXMuYm9hcmRTY2VuZS5zbmFrZXMuc2V0U3dhbGxvd1N0YXRlKGEuc25ha2VIZWFkLCB1ICogdSAqICgzIC0gMiAqIHUpLCAxLjAsIE1hdGgubWF4KDAsIDEgLSB1ICogNS4wKSk7XG4gICAgICB9IGVsc2Uge1xuICAgICAgICAvLyB0aGUgY29pbiBwb3BzIG91dCBhdCB0aGUgdGFpbFxuICAgICAgICBjb25zdCB1ID0gKHRvdGFsVCAtIDAuODgpIC8gMC4xMjtcbiAgICAgICAgdGhpcy5ib2FyZFNjZW5lLnNuYWtlcy5zZXRTd2FsbG93U3RhdGUoYS5zbmFrZUhlYWQsIDEuMCwgTWF0aC5tYXgoMCwgMSAtIHUpLCAwKTtcbiAgICAgICAgY29pbi5yb290LnZpc2libGUgPSB0cnVlO1xuICAgICAgICBjb2luLnJvb3QucG9zaXRpb24uY29weSh0YWlsUG9zKTtcbiAgICAgICAgY29pbi5yb290LnBvc2l0aW9uLnkgKz0gTWF0aC5zaW4odSAqIE1hdGguUEkpICogMC4zNTtcbiAgICAgICAgY29pbi5tb2RlbC5zY2FsZS5zZXRTY2FsYXIoY29pbi5iYXNlU2NhbGUgKiAoMC4yNSArIDAuNzUgKiB1KSk7XG4gICAgICB9XG4gICAgICBpZiAodG90YWxUID49IDEpIHtcbiAgICAgICAgdGhpcy5ib2FyZFNjZW5lLnNuYWtlcy5zZXRTd2FsbG93U3RhdGUoYS5zbmFrZUhlYWQsIC0xLCAwLCAwKTtcbiAgICAgICAgY29pbi5yb290LnZpc2libGUgPSB0cnVlO1xuICAgICAgICBjb2luLm1vZGVsLnNjYWxlLnNldFNjYWxhcihjb2luLmJhc2VTY2FsZSk7XG4gICAgICAgIGZpbmlzaCgpO1xuICAgICAgfVxuICAgIH0gZWxzZSBpZiAoYS5raW5kID09PSAnd2lnZ2xlJykge1xuICAgICAgY29uc3QgdCA9IE1hdGgubWluKDEsIGEuZWxhcHNlZCAvIGEuZHVyYXRpb24pO1xuICAgICAgY29pbi5tb2RlbC5yb3RhdGlvbi56ID0gTWF0aC5zaW4odCAqIE1hdGguUEkgKiA1KSAqIDAuMzIgKiAoMSAtIHQpO1xuICAgICAgaWYgKHQgPj0gMSkge1xuICAgICAgICBjb2luLm1vZGVsLnJvdGF0aW9uLnogPSAwO1xuICAgICAgICBmaW5pc2goKTtcbiAgICAgIH1cbiAgICB9IGVsc2UgaWYgKGEua2luZCA9PT0gJ3JldHVybicpIHtcbiAgICAgIGNvbnN0IHQgPSBNYXRoLm1pbigxLCBhLmVsYXBzZWQgLyBhLmR1cmF0aW9uKTtcbiAgICAgIGNvbnN0IGUgPSB0ICogdCAqICgzIC0gMiAqIHQpO1xuICAgICAgY29uc3QgcG9zID0gdGhpcy5ib2FyZFNjZW5lLmNvaW5zLmdldFNxdWFyZUhvcFBvcyhhLmZyb21TcXVhcmUgPz8gMSwgYS50b1NxdWFyZSA/PyAwLCBlLCB0aGlzLnBsYXllcnMsIGEucGxheWVySW5kZXgpO1xuICAgICAgcG9zLnkgKz0gTWF0aC5zaW4odCAqIE1hdGguUEkpICogMC45O1xuICAgICAgY29pbi5yb290LnBvc2l0aW9uLmNvcHkocG9zKTtcbiAgICAgIGNvaW4ubW9kZWwucm90YXRpb24ueSA9IC10ICogTWF0aC5QSSAqIDQ7XG4gICAgICBpZiAodCA+PSAxKSB7XG4gICAgICAgIGNvaW4ubW9kZWwucm90YXRpb24ueSA9IDA7XG4gICAgICAgIGZpbmlzaCgpO1xuICAgICAgfVxuICAgIH1cbiAgfVxuXG4gIHByaXZhdGUgcG9sbEdhbWVwYWQoKTogdm9pZCB7XG4gICAgaWYgKCF0aGlzLmcgfHwgIW5hdmlnYXRvci5nZXRHYW1lcGFkcykgcmV0dXJuO1xuICAgIGxldCBwcmVzc2VkID0gZmFsc2U7XG4gICAgZm9yIChjb25zdCBwYWQgb2YgbmF2aWdhdG9yLmdldEdhbWVwYWRzKCkpIHtcbiAgICAgIGlmIChwYWQgJiYgcGFkLmJ1dHRvbnNbMF0/LnByZXNzZWQpIHtcbiAgICAgICAgcHJlc3NlZCA9IHRydWU7XG4gICAgICAgIGJyZWFrO1xuICAgICAgfVxuICAgIH1cbiAgICBpZiAocHJlc3NlZCAmJiAhdGhpcy5nYW1lcGFkV2FzUHJlc3NlZCAmJiAhdGhpcy5odWQub3ZlcmxheU9wZW4oKSAmJiAhRS5jdXIodGhpcy5nKS5hdXRvKSB2b2lkIHRoaXMuZG9Sb2xsKCk7XG4gICAgdGhpcy5nYW1lcGFkV2FzUHJlc3NlZCA9IHByZXNzZWQ7XG4gIH1cblxuICBwcml2YXRlIHN5bmNXaW5kb3dTdGF0ZSgpOiB2b2lkIHtcbiAgICBpZiAoIXdpbmRvdy5nYW1lIHx8ICF0aGlzLmcpIHJldHVybjtcbiAgICBjb25zdCBnID0gdGhpcy5nO1xuICAgIGNvbnN0IHNjcmVlbjogU2NyZWVuTW9kZSA9IHRoaXMuaHVkLnNob3duKCdzZXR1cCcpID8gJ3RpdGxlJyA6IGcub3ZlciA/ICdnYW1lb3ZlcicgOiAncGxheWluZyc7XG4gICAgY29uc3Qga2luZCA9IHRoaXMuYWN0aXZlQW5pbT8ua2luZDtcbiAgICBjb25zdCBwaGFzZTogVHVyblBoYXNlID0gdGhpcy5idXN5XG4gICAgICA/IGtpbmQgPT09ICdzbmFrZSdcbiAgICAgICAgPyAnc3dhbGxvd2luZydcbiAgICAgICAgOiBraW5kID09PSAnbGFkZGVyJ1xuICAgICAgICA/ICdjbGltYmluZydcbiAgICAgICAgOiBraW5kID09PSAncmV0dXJuJ1xuICAgICAgICA/ICdyZXR1cm5pbmcnXG4gICAgICAgIDoga2luZFxuICAgICAgICA/ICdtb3ZpbmcnXG4gICAgICAgIDogJ3JvbGxpbmcnXG4gICAgICA6IGcub3ZlclxuICAgICAgPyAndmljdG9yeSdcbiAgICAgIDogZy5waGFzZSA9PT0gJ25leHQnXG4gICAgICA/ICduZXh0J1xuICAgICAgOiBnLnBoYXNlID09PSAnYXNrJ1xuICAgICAgPyAnYXNrJ1xuICAgICAgOiBFLmN1cihnKS5hdXRvXG4gICAgICA/ICdhaV90aGlua2luZydcbiAgICAgIDogJ2lkbGUnO1xuICAgIGNvbnN0IGZpcnN0ID0gZy5wbGF5ZXJzLmZpbmQoKHE6IGFueSkgPT4gcS5yYW5rID09PSAxKTtcbiAgICB3aW5kb3cuZ2FtZS5zdGF0ZSA9IHtcbiAgICAgIHNjcmVlbixcbiAgICAgIHBoYXNlLFxuICAgICAgc2NvcmU6IGcucGxheWVyc1swXT8ucG9zID8/IDAsXG4gICAgICBsaXZlczogMSxcbiAgICAgIGN1cnJlbnRQbGF5ZXI6IGcudHVybixcbiAgICAgIHBsYXllcnM6IGcucGxheWVycy5tYXAoKHE6IGFueSwgaTogbnVtYmVyKSA9PiAoe1xuICAgICAgICBuYW1lOiBxLm5hbWUsXG4gICAgICAgIGNvbG9yOiBxLmNvbG9yLFxuICAgICAgICBzcXVhcmU6IHRoaXMucGxheWVyc1tpXT8uc3F1YXJlID8/IHEucG9zLFxuICAgICAgICBpc0FJOiAhIXEuYXV0byxcbiAgICAgICAgZmluaXNoZWRSYW5rOiBxLnJhbmsgPz8gbnVsbCxcbiAgICAgIH0pKSxcbiAgICAgIGxhc3RSb2xsOiB0aGlzLnJvbGxWYWwgPyBOdW1iZXIodGhpcy5yb2xsVmFsKSA6IG51bGwsXG4gICAgICB3aW5uZXI6IGZpcnN0ID8gZmlyc3QubmFtZSA6IG51bGwsXG4gICAgICBtb2RlOiBnLm1vZGUsXG4gICAgICBhdXRvUGFzczogZy5hdXRvUGFzcyxcbiAgICAgIGJ1c3k6IHRoaXMuYnVzeSxcbiAgICAgIG92ZXI6IGcub3ZlcixcbiAgICB9O1xuICB9XG5cbiAgcHJpdmF0ZSByZWdpc3RlcldpbmRvd0hhbmRsZSgpOiB2b2lkIHtcbiAgICB3aW5kb3cuZ2FtZSA9IHtcbiAgICAgIHN0YXRlOiB7IHNjcmVlbjogJ3RpdGxlJywgcGhhc2U6ICdpZGxlJywgc2NvcmU6IDAsIGxpdmVzOiAxLCBjdXJyZW50UGxheWVyOiAwLCBwbGF5ZXJzOiBbXSwgbGFzdFJvbGw6IG51bGwsIHdpbm5lcjogbnVsbCB9LFxuICAgICAgc2ltOiAoc2Vjb25kczogbnVtYmVyKSA9PiB7XG4gICAgICAgIGNvbnN0IGR0ID0gMSAvIDYwO1xuICAgICAgICBjb25zdCBzdGVwcyA9IE1hdGgubWF4KDEsIE1hdGgucm91bmQoc2Vjb25kcyAvIGR0KSk7XG4gICAgICAgIGZvciAobGV0IGkgPSAwOyBpIDwgc3RlcHM7IGkrKykge1xuICAgICAgICAgIHRoaXMuc3RlcFNpbXVsYXRpb24oZHQpO1xuICAgICAgICAgIHRoaXMuZGljZVRyYXkudXBkYXRlKGR0KTtcbiAgICAgICAgfVxuICAgICAgICB0aGlzLnN5bmNXaW5kb3dTdGF0ZSgpO1xuICAgICAgfSxcbiAgICAgIHBhdXNlOiAoKSA9PiB7XG4gICAgICAgIHRoaXMucGF1c2VkID0gdHJ1ZTtcbiAgICAgIH0sXG4gICAgICByZXN1bWU6ICgpID0+IHtcbiAgICAgICAgdGhpcy5wYXVzZWQgPSBmYWxzZTtcbiAgICAgIH0sXG4gICAgICByb2xsRGljZTogKGQxPzogMCB8IDEgfCAyIHwgMywgZDI/OiAwIHwgMSB8IDIgfCAzKSA9PiB7XG4gICAgICAgIGlmIChkMSA9PT0gdW5kZWZpbmVkIHx8IGQyID09PSB1bmRlZmluZWQpIHtcbiAgICAgICAgICB2b2lkIHRoaXMuZG9Sb2xsKCk7XG4gICAgICAgICAgcmV0dXJuO1xuICAgICAgICB9XG4gICAgICAgIGNvbnN0IHYgPSBkMSArIGQyID09PSAwID8gMTIgOiBkMSArIGQyO1xuICAgICAgICB2b2lkIHRoaXMuZG9Sb2xsKHsgYTogZDEsIGI6IGQyLCB2IH0pO1xuICAgICAgfSxcbiAgICAgIHRlbGVwb3J0UGxheWVyOiAocGxheWVySW5kZXg6IG51bWJlciwgc3F1YXJlOiBudW1iZXIpID0+IHtcbiAgICAgICAgY29uc3QgcSA9IHRoaXMuZz8ucGxheWVyc1twbGF5ZXJJbmRleF07XG4gICAgICAgIGlmICghcSB8fCB0aGlzLmJ1c3kpIHJldHVybjtcbiAgICAgICAgcS5wb3MgPSBNYXRoLm1heCgwLCBNYXRoLm1pbigxMzIsIHNxdWFyZSkpO1xuICAgICAgICB0aGlzLmxheW91dCgpO1xuICAgICAgICB0aGlzLnJlZnJlc2goKTtcbiAgICAgIH0sXG4gICAgICBlbmdpbmU6ICgpID0+IHRoaXMuZyxcbiAgICB9IGFzIGFueTtcbiAgfVxuXG4gIHByaXZhdGUgbG9vcCA9ICh0aW1lOiBudW1iZXIpOiB2b2lkID0+IHtcbiAgICByZXF1ZXN0QW5pbWF0aW9uRnJhbWUodGhpcy5sb29wKTtcbiAgICB0aGlzLnRpbWVyLnVwZGF0ZSh0aW1lKTtcbiAgICBjb25zdCBkdCA9IE1hdGgubWluKHRoaXMudGltZXIuZ2V0RGVsdGEoKSwgMC4wNSk7XG4gICAgaWYgKCF0aGlzLnBhdXNlZCkgdGhpcy5zdGVwU2ltdWxhdGlvbihkdCk7XG4gICAgaWYgKHRoaXMuYm9hcmRTY2VuZS5pc0ZvbGxvd2luZygpKSB7XG4gICAgICBjb25zdCBmID0gdGhpcy5mb2N1c0NvaW5Qb3MoKTtcbiAgICAgIGlmIChmKSB0aGlzLmJvYXJkU2NlbmUuc2V0Rm9jdXMoZik7XG4gICAgfVxuICAgIHRoaXMuYm9hcmRTY2VuZS51cGRhdGUoZHQpO1xuICAgIHRoaXMuZGljZVRyYXkudXBkYXRlKGR0KTtcbiAgfTtcbn1cblxuLy8gV2FpdCBmb3IgdGhlIGJ1bmRsZWQgU3BlY3RyYWwgZm9udHMgKHdpdGggYSBzaG9ydCBmYWxsYmFjaykgYmVmb3JlIHN0YXJ0aW5nXG5kb2N1bWVudC5mb250cz8ucmVhZHk/LmNhdGNoKCgpID0+IHt9KS5maW5hbGx5KCgpID0+IHtcbiAgbmV3IFBhcmFtYXBhZGhhbUdhbWUoKTtcbn0pO1xuIiwgIi8vIFBhcmFtYXBhZGhhbSBydWxlcyBlbmdpbmUsIGNvcGllZCB1bmNoYW5nZWQgZnJvbSB0aGUgMkQgZ2FtZSAoYmthcjgxL1BhcmFtYXBhZGhhbSwgc3JjL2VuZ2luZS5qcykuXG4vLyBPbmx5IHRoZSBleHBvcnQgbGluZSBhdCB0aGUgZW5kIGRpZmZlcnMsIHNvIGJvdGggZ2FtZXMgcGxheSBieSBleGFjdGx5IHRoZSBzYW1lIHJ1bGVzLlxuLy8gV2hlbiB0aGUgMkQgcnVsZXMgY2hhbmdlLCBjb3B5IHRoZSBuZXcgZW5naW5lLmpzIGhlcmUgYW5kIGtlZXAgdGhpcyBleHBvcnQgbGluZS5cbi8vIFBhcmFtYXBhZGhhbSBydWxlcyBlbmdpbmUgXHUyMDE0IHB1cmUgbG9naWMsIG5vIERPTS4gV29ya3MgaW4gdGhlIGJyb3dzZXIgYW5kIGluIG5vZGUgKGZvciB0ZXN0cykuXG5jb25zdCBFbmdpbmUgPSAoKCkgPT4ge1xuICBjb25zdCBDT0xPUlMgPSBbJ3JlZCcsICdibHVlJywgJ2dyZWVuJywgJ2hvbmV5JywgJ2RpYW1vbmQnLCAncGVhcmwnLCAnYmxhY2snLCAndmlvbGV0JywgJ3BpbmsnLCAnbGF2ZW5kZXInXTtcbiAgY29uc3QgU05BS0VTID0geyAxNzogNiwgMjY6IDMsIDQzOiAyMSwgNDc6IDI1LCA1NTogMzMsIDU5OiA4LCA3NTogMTAsIDk3OiA3MywgMTA2OiAxLCAxMTE6IDg4LCAxMTM6IDEwOSwgMTE5OiA5NSwgMTIxOiAxMDAgfTtcbiAgY29uc3QgTEFEREVSUyA9IHsgMTY6IDI4LCAxOTogMzksIDMwOiA1MCwgNDE6IDYxLCA1MjogNzIsIDYzOiA4MywgNjU6IDEwNSwgNzQ6IDk0LCA3OTogMTE3LCA4NzogMTE1IH07XG4gIGNvbnN0IFpPTkUgPSAxMjIsIExBU1QgPSAxMzI7XG4gIGNvbnN0IEVYVFJBID0gbmV3IFNldChbMSwgNSwgNiwgMTJdKTsgICAgICAgICAgLy8gdGhlc2UgZ2l2ZSBhbm90aGVyIHJvbGw7IDIsIDMsIDQgZW5kIHRoZSB0dXJuXG5cbiAgLy8gdHdvIGJyYXNzIGRoYXlha2F0dGFpLCBlYWNoIHNob3dzIDAtMzsgdHdvIGJsYW5rcyBjb3VudCBhcyAxMlxuICBmdW5jdGlvbiByb2xsVmFsdWUocmFuZCA9IE1hdGgucmFuZG9tKSB7IGNvbnN0IGEgPSBNYXRoLmZsb29yKHJhbmQoKSAqIDQpLCBiID0gTWF0aC5mbG9vcihyYW5kKCkgKiA0KTsgcmV0dXJuIHsgYSwgYiwgdjogKGEgKyBiKSA9PT0gMCA/IDEyIDogYSArIGIgfTsgfVxuXG4gIGZ1bmN0aW9uIG5ld0dhbWUocGxheWVycywgb3B0ID0ge30pIHtcbiAgICByZXR1cm4ge1xuICAgICAgdjogMSwgbW9kZTogb3B0Lm1vZGUgPT09ICd0b3RhbCcgPyAndG90YWwnIDogJ2VhY2gnLCBhdXRvUGFzczogb3B0LmF1dG9QYXNzICE9PSBmYWxzZSxcbiAgICAgIHBsYXllcnM6IHBsYXllcnMubWFwKHAgPT4gKHsgbmFtZTogcC5uYW1lLCBjb2xvcjogcC5jb2xvciwgYXV0bzogISFwLmF1dG8sIHBvczogMCwgcmFuazogbnVsbCB9KSksXG4gICAgICB0dXJuOiAwLCBwaGFzZTogJ3JvbGwnLCBzZXJpZXM6IG51bGwsIGxhc3Q6IG51bGwsIG5leHRSYW5rOiAxLCBhc2tlZENwdTogZmFsc2UsIGFzazogbnVsbCwgb3ZlcjogZmFsc2UsXG4gICAgICBtc2c6ICcnXG4gICAgfTtcbiAgfVxuICBjb25zdCBjdXIgPSBnID0+IGcucGxheWVyc1tnLnR1cm5dO1xuICBjb25zdCBjYW5Sb2xsID0gZyA9PiAhZy5vdmVyICYmIGcucGhhc2UgPT09ICdyb2xsJztcbiAgY29uc3QgcmFuZ2UgPSAoYSwgYikgPT4geyBjb25zdCByID0gW107IGlmIChhIDwgYikgZm9yIChsZXQgaSA9IGEgKyAxOyBpIDw9IGI7IGkrKykgci5wdXNoKGkpOyByZXR1cm4gcjsgfTtcbiAgY29uc3Qgc3BlY2lhbCA9IG4gPT4gTEFEREVSU1tuXSA/IHsgdDogJ2xhZGRlcicsIGZyb206IG4sIHRvOiBMQURERVJTW25dIH0gOiBTTkFLRVNbbl0gPyB7IHQ6ICdzbmFrZScsIGZyb206IG4sIHRvOiBTTkFLRVNbbl0gfSA6IG51bGw7XG5cbiAgLy8gT25lIHRocm93IG9mIHRoZSBkaGF5YWthdHRhaS4gUmV0dXJucyBhbmltYXRpb24gZXZlbnRzOiBlbnRlciwgaG9wLCBsYWRkZXIsIHNuYWtlLCBmaW5pc2guXG4gIGZ1bmN0aW9uIGFwcGx5Um9sbChnLCByKSB7XG4gICAgaWYgKCFjYW5Sb2xsKGcpKSB0aHJvdyBuZXcgRXJyb3IoJ2Nhbm5vdCByb2xsIG5vdycpO1xuICAgIGNvbnN0IHYgPSB0eXBlb2YgciA9PT0gJ251bWJlcicgPyByIDogci52O1xuICAgIGNvbnN0IHAgPSBjdXIoZyksIGVhY2ggPSBnLm1vZGUgPT09ICdlYWNoJywgZXYgPSBbXTtcbiAgICBpZiAoIWcuc2VyaWVzKSBnLnNlcmllcyA9IHsgcDogZy50dXJuLCBzdGFydDogcC5wb3MsIHZwb3M6IHAucG9zLCBjaGFpbjogZmFsc2UsIHdhc3RlZDogZmFsc2UsIHJvbGxzOiBbXSB9O1xuICAgIGNvbnN0IFMgPSBnLnNlcmllcywgcmVjID0geyB2LCBzdDogJ3VzZWQnLCBub3RlOiAnJyB9O1xuICAgIFMucm9sbHMucHVzaChyZWMpO1xuICAgIGxldCBlbmQgPSAhRVhUUkEuaGFzKHYpO1xuXG4gICAgaWYgKFMudnBvcyA9PT0gMCkgeyAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAvLyBub3Qgb24gdGhlIGJvYXJkIHlldFxuICAgICAgaWYgKHYgPT09IDEpIHsgUy52cG9zID0gMTsgcmVjLnN0ID0gJ2VudGVyJzsgcmVjLm5vdGUgPSAnZW50ZXJzJzsgaWYgKGVhY2gpIHsgcC5wb3MgPSAxOyBldi5wdXNoKHsgdDogJ2VudGVyJywgcDogZy50dXJuIH0pOyB9IH1cbiAgICAgIGVsc2UgeyByZWMuc3QgPSAndW51c2VkJzsgcmVjLm5vdGUgPSAnbmVlZHMgMSBmaXJzdCc7IH1cbiAgICB9IGVsc2UgaWYgKFMudnBvcyA8IFpPTkUpIHsgICAgICAgICAgICAgICAgICAgICAgICAgICAgIC8vIG11c3QgbGFuZCBleGFjdGx5IG9uIDEyMlxuICAgICAgY29uc3QgdCA9IFMudnBvcyArIHY7XG4gICAgICBpZiAodCA+IFpPTkUpIHsgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAvLyBwYXN0IDEyMjogdGhlIHdob2xlIHJvdW5kIGlzIHdhc3RlZCwgaW4gYm90aCBtb2Rlc1xuICAgICAgICByZWMuc3QgPSAndW51c2VkJzsgcmVjLm5vdGUgPSAncGFzdCAxMjIgXHUyMDE0IHJvdW5kIHdhc3RlZCc7IFMud2FzdGVkID0gdHJ1ZTsgZW5kID0gdHJ1ZTtcbiAgICAgICAgZXYucHVzaCh7IHQ6ICd3YXN0ZScsIHA6IGcudHVybiwgZnJvbTogZWFjaCA/IHAucG9zIDogUy5zdGFydCwgdG86IFMuc3RhcnQgfSk7XG4gICAgICAgIGlmIChlYWNoKSBwLnBvcyA9IFMuc3RhcnQ7ICAgICAgICAgICAgICAgICAgICAgICAgICAvLyB1bmRvIGV2ZXJ5IG1vdmUgb2YgdGhpcyByb3VuZCwgbGFkZGVycyBhbmQgc25ha2VzIHRvb1xuICAgICAgICBTLnZwb3MgPSBTLnN0YXJ0O1xuICAgICAgfSBlbHNlIGlmIChlYWNoKSB7XG4gICAgICAgIGV2LnB1c2goeyB0OiAnaG9wJywgcDogZy50dXJuLCBwYXRoOiByYW5nZShTLnZwb3MsIHQpIH0pO1xuICAgICAgICBsZXQgbGFuZCA9IHQ7IGNvbnN0IHNwID0gc3BlY2lhbCh0KTtcbiAgICAgICAgaWYgKHNwKSB7IGV2LnB1c2goeyAuLi5zcCwgcDogZy50dXJuIH0pOyBsYW5kID0gc3AudG87IH1cbiAgICAgICAgUy52cG9zID0gbGFuZDsgcC5wb3MgPSBsYW5kO1xuICAgICAgICBpZiAobGFuZCA9PT0gWk9ORSkgUy5jaGFpbiA9IHRydWU7ICAgICAgICAgICAgICAgICAgLy8gYXJyaXZlZCBvbiAxMjI6IHRoZSB2ZXJ5IG5leHQgcm9sbCBtdXN0IGJlIGEgMVxuICAgICAgfSBlbHNlIHtcbiAgICAgICAgUy52cG9zID0gdDsgaWYgKHQgPT09IFpPTkUpIFMuY2hhaW4gPSB0cnVlO1xuICAgICAgfVxuICAgIH0gZWxzZSB7ICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgLy8gMTIyXHUyMDEzMTMyOiBvbmx5IDFzIGNvdW50XG4gICAgICBpZiAodiA9PT0gMSkge1xuICAgICAgICBpZiAoZWFjaCkgZXYucHVzaCh7IHQ6ICdob3AnLCBwOiBnLnR1cm4sIHBhdGg6IFtTLnZwb3MgKyAxXSB9KTtcbiAgICAgICAgUy52cG9zKys7IFMuY2hhaW4gPSB0cnVlOyBpZiAoZWFjaCkgcC5wb3MgPSBTLnZwb3M7XG4gICAgICAgIGlmIChTLnZwb3MgPT09IExBU1QpIGVuZCA9IHRydWU7XG4gICAgICB9IGVsc2UgaWYgKFMuY2hhaW4pIHsgcmVjLnN0ID0gJ3VudXNlZCc7IHJlYy5ub3RlID0gJ25lZWRlZCBhbm90aGVyIDEnOyBlbmQgPSB0cnVlOyB9XG4gICAgICBlbHNlIHsgcmVjLnN0ID0gJ3VudXNlZCc7IHJlYy5ub3RlID0gJ29ubHkgMSBjb3VudHMnOyB9XG4gICAgfVxuXG4gICAgaWYgKGVhY2gpIHtcbiAgICAgIGlmIChwLnBvcyA9PT0gTEFTVCkgZW5kID0gdHJ1ZTtcbiAgICAgIGlmIChlbmQpIGZpbmlzaFNlcmllcyhnLCBldik7XG4gICAgfSBlbHNlIGlmIChlbmQpIHtcbiAgICAgIGlmICghUy53YXN0ZWQgJiYgUy52cG9zICE9PSBTLnN0YXJ0KSB7XG4gICAgICAgIGxldCBmcm9tID0gUy5zdGFydDtcbiAgICAgICAgaWYgKGZyb20gPT09IDApIHsgZXYucHVzaCh7IHQ6ICdlbnRlcicsIHA6IGcudHVybiB9KTsgZnJvbSA9IDE7IH1cbiAgICAgICAgY29uc3QgcGF0aCA9IHJhbmdlKGZyb20sIFMudnBvcyk7IGlmIChwYXRoLmxlbmd0aCkgZXYucHVzaCh7IHQ6ICdob3AnLCBwOiBnLnR1cm4sIHBhdGggfSk7XG4gICAgICAgIGxldCBsYW5kID0gUy52cG9zOyBjb25zdCBzcCA9IGxhbmQgPCBaT05FID8gc3BlY2lhbChsYW5kKSA6IG51bGw7XG4gICAgICAgIGlmIChzcCkgeyBldi5wdXNoKHsgLi4uc3AsIHA6IGcudHVybiB9KTsgbGFuZCA9IHNwLnRvOyB9XG4gICAgICAgIHAucG9zID0gbGFuZDtcbiAgICAgIH1cbiAgICAgIGZpbmlzaFNlcmllcyhnLCBldik7XG4gICAgfVxuICAgIGcubXNnID0gbXNnRm9yKGcsIHJlYywgZW5kKTtcbiAgICByZXR1cm4gZXY7XG4gIH1cblxuICBmdW5jdGlvbiBtc2dGb3IoZywgcmVjLCBlbmQpIHtcbiAgICBjb25zdCBTID0gZy5sYXN0ICYmIGVuZCA/IGcubGFzdCA6IGcuc2VyaWVzO1xuICAgIGlmIChTICYmIFMud2FzdGVkKSByZXR1cm4gJ1dlbnQgcGFzdCAxMjIgXHUyMDE0IHRoaXMgcm91bmQgaXMgd2FzdGVkJztcbiAgICBpZiAoIWVuZCkgcmV0dXJuIEVYVFJBLmhhcyhyZWMudikgPyBgJHtyZWMudn0gXHUyMDE0IHJvbGwgYWdhaW5gIDogJyc7XG4gICAgcmV0dXJuICcnO1xuICB9XG5cbiAgZnVuY3Rpb24gZmluaXNoU2VyaWVzKGcsIGV2KSB7XG4gICAgY29uc3QgcCA9IGN1cihnKSwgUyA9IGcuc2VyaWVzO1xuICAgIFMuZW5kID0gcC5wb3M7IGcubGFzdCA9IFM7IGcuc2VyaWVzID0gbnVsbDtcbiAgICBpZiAocC5wb3MgPT09IExBU1QgJiYgcC5yYW5rID09IG51bGwpIHsgcC5yYW5rID0gZy5uZXh0UmFuaysrOyBldi5wdXNoKHsgdDogJ2ZpbmlzaCcsIHA6IGcudHVybiwgcmFuazogcC5yYW5rIH0pOyB9XG4gICAgYWZ0ZXJUdXJuKGcsIHAucG9zID09PSBMQVNUKTtcbiAgfVxuXG4gIGZ1bmN0aW9uIGFmdGVyVHVybihnLCBzb21lb25lRmluaXNoZWQpIHtcbiAgICBjb25zdCBsZWZ0ID0gZy5wbGF5ZXJzLmZpbHRlcihxID0+IHEucmFuayA9PSBudWxsKTtcbiAgICBpZiAobGVmdC5sZW5ndGggPT09IDApIHsgZy5vdmVyID0gdHJ1ZTsgZy5waGFzZSA9ICdvdmVyJzsgcmV0dXJuOyB9XG4gICAgaWYgKHNvbWVvbmVGaW5pc2hlZCkge1xuICAgICAgY29uc3QgaHVtYW5zTGVmdCA9IGxlZnQuZmlsdGVyKHEgPT4gIXEuYXV0bykubGVuZ3RoLCBoYWRIdW1hbnMgPSBnLnBsYXllcnMuc29tZShxID0+ICFxLmF1dG8pO1xuICAgICAgaWYgKGxlZnQubGVuZ3RoID09PSAxKSB7IGcucGhhc2UgPSAnYXNrJzsgZy5hc2sgPSBsZWZ0WzBdLmF1dG8gJiYgaGFkSHVtYW5zID8gJ2NwdUxhc3QnIDogJ2xhc3QnOyBpZiAoZy5hc2tlZENwdSkgeyBnLnBoYXNlID0gJ3JvbGwnOyBnLmFzayA9IG51bGw7IH0gZWxzZSByZXR1cm47IH1cbiAgICAgIGVsc2UgaWYgKGh1bWFuc0xlZnQgPT09IDAgJiYgaGFkSHVtYW5zICYmICFnLmFza2VkQ3B1KSB7IGcucGhhc2UgPSAnYXNrJzsgZy5hc2sgPSAnY3B1JzsgcmV0dXJuOyB9XG4gICAgfVxuICAgIGlmIChnLmF1dG9QYXNzKSBhZHZhbmNlKGcpOyBlbHNlIGcucGhhc2UgPSAnbmV4dCc7XG4gIH1cblxuICBmdW5jdGlvbiBhbnN3ZXIoZywgeWVzKSB7XG4gICAgaWYgKGcucGhhc2UgIT09ICdhc2snKSByZXR1cm4gZmFsc2U7XG4gICAgaWYgKCF5ZXMpIHsgZW5kR2FtZShnKTsgcmV0dXJuIHRydWU7IH1cbiAgICBpZiAoZy5hc2sgIT09ICdsYXN0JykgZy5hc2tlZENwdSA9IHRydWU7XG4gICAgZy5hc2sgPSBudWxsO1xuICAgIGlmIChnLmF1dG9QYXNzKSBhZHZhbmNlKGcpOyBlbHNlIGcucGhhc2UgPSAnbmV4dCc7XG4gICAgcmV0dXJuIHRydWU7XG4gIH1cbiAgZnVuY3Rpb24gZW5kR2FtZShnKSB7IGcub3ZlciA9IHRydWU7IGcucGhhc2UgPSAnb3Zlcic7IGcuYXNrID0gbnVsbDsgfVxuXG4gIGZ1bmN0aW9uIGFkdmFuY2UoZykge1xuICAgIGNvbnN0IG4gPSBnLnBsYXllcnMubGVuZ3RoO1xuICAgIGZvciAobGV0IGkgPSAxOyBpIDw9IG47IGkrKykgeyBjb25zdCBrID0gKGcudHVybiArIGkpICUgbjsgaWYgKGcucGxheWVyc1trXS5yYW5rID09IG51bGwpIHsgZy50dXJuID0gazsgZy5waGFzZSA9ICdyb2xsJzsgZy5tc2cgPSAnJzsgcmV0dXJuOyB9IH1cbiAgICBlbmRHYW1lKGcpO1xuICB9XG4gIGZ1bmN0aW9uIG5leHQoZykgeyBpZiAoZy5waGFzZSAhPT0gJ25leHQnKSByZXR1cm4gZmFsc2U7IGFkdmFuY2UoZyk7IHJldHVybiB0cnVlOyB9XG5cbiAgLy8gd2hhdCB0aGUgcm9sbCBzdHJpcCBzaG93czogdGhlIHNlcmllcyBpbiBwcm9ncmVzcywgb3IgdGhlIG9uZSB0aGF0IGp1c3QgZW5kZWRcbiAgZnVuY3Rpb24gc3RyaXAoZykge1xuICAgIGNvbnN0IFMgPSBnLnNlcmllcyB8fCBnLmxhc3Q7IGlmICghUykgcmV0dXJuIG51bGw7XG4gICAgY29uc3QgdXNlZCA9IFMucm9sbHMuZmlsdGVyKHIgPT4gci5zdCA9PT0gJ3VzZWQnKS5yZWR1Y2UoKGEsIHIpID0+IGEgKyByLnYsIDApO1xuICAgIHJldHVybiB7IHA6IFMucCwgcm9sbHM6IFMucm9sbHMsIHRvdGFsOiB1c2VkLCBsaXZlOiAhIWcuc2VyaWVzLCB3YXN0ZWQ6IFMud2FzdGVkLCBzdGFydDogUy5zdGFydCwgdnBvczogUy52cG9zLCBlbmQ6IFMuZW5kIH07XG4gIH1cblxuICAvLyBzdGFydCBmcm9tIGEgcmFuZG9tIG1pZC1nYW1lIHBvc2l0aW9uOiBub2JvZHkgZmluaXNoZWQsIG5ldmVyIG9uIGEgc25ha2UgaGVhZCBvciBsYWRkZXIgZm9vdFxuICBmdW5jdGlvbiByYW5kb21HYW1lKHBsYXllcnMsIG9wdCA9IHt9LCByYW5kID0gTWF0aC5yYW5kb20pIHtcbiAgICBjb25zdCBnID0gbmV3R2FtZShwbGF5ZXJzLCBvcHQpO1xuICAgIGNvbnN0IHNhZmUgPSBbXTsgZm9yIChsZXQgbiA9IDI7IG4gPCBaT05FOyBuKyspIGlmICghU05BS0VTW25dICYmICFMQURERVJTW25dKSBzYWZlLnB1c2gobik7XG4gICAgZy5wbGF5ZXJzLmZvckVhY2gocCA9PiB7IGNvbnN0IHIgPSByYW5kKCk7XG4gICAgICBwLnBvcyA9IHIgPCAwLjEyID8gMCA6IHIgPCAwLjIyID8gWk9ORSArIE1hdGguZmxvb3IocmFuZCgpICogNikgOiBzYWZlW01hdGguZmxvb3IocmFuZCgpICogc2FmZS5sZW5ndGgpXTsgfSk7XG4gICAgZy50dXJuID0gTWF0aC5mbG9vcihyYW5kKCkgKiBnLnBsYXllcnMubGVuZ3RoKTtcbiAgICByZXR1cm4gZztcbiAgfVxuXG4gIGNvbnN0IGNsb25lID0geCA9PiBKU09OLnBhcnNlKEpTT04uc3RyaW5naWZ5KHgpKTtcblxuICAvLyBjaGVjayAoYW5kIHRpZHkpIGEgZ2FtZSByZWFkIGZyb20gYSBmaWxlOyByZXR1cm5zIGFuIGVycm9yIG1lc3NhZ2Ugb3IgbnVsbFxuICBmdW5jdGlvbiB2YWxpZGF0ZSh4KSB7XG4gICAgdHJ5IHtcbiAgICAgIGlmICgheCB8fCAhQXJyYXkuaXNBcnJheSh4LnBsYXllcnMpIHx8IHgucGxheWVycy5sZW5ndGggPCAyIHx8IHgucGxheWVycy5sZW5ndGggPiA3KSByZXR1cm4gJ3BsYXllcnMgbWlzc2luZyc7XG4gICAgICBjb25zdCBzZWVuID0gbmV3IFNldCgpO1xuICAgICAgZm9yIChjb25zdCBwIG9mIHgucGxheWVycykge1xuICAgICAgICBpZiAocC5jb2xvciA9PT0gJ2dvbGQnIHx8IHAuY29sb3IgPT09ICdwdXJwbGUnKSB7IHAuY29sb3IgPSAndmlvbGV0JzsgaWYgKHAubmFtZSA9PT0gJ0dvbGQnIHx8IHAubmFtZSA9PT0gJ1B1cnBsZScpIHAubmFtZSA9ICdWaW9sZXQnOyB9ICAgLy8gb2xkZXIgZmlsZXNcbiAgICAgICAgaWYgKCFDT0xPUlMuaW5jbHVkZXMocC5jb2xvcikgfHwgc2Vlbi5oYXMocC5jb2xvcikpIHJldHVybiAnYmFkIGNvbG91cic7IHNlZW4uYWRkKHAuY29sb3IpO1xuICAgICAgICBpZiAoIU51bWJlci5pc0ludGVnZXIocC5wb3MpIHx8IHAucG9zIDwgMCB8fCBwLnBvcyA+IExBU1QpIHJldHVybiAnYmFkIHNxdWFyZSBmb3IgJyArIHAubmFtZTtcbiAgICAgICAgaWYgKHAucmFuayAhPSBudWxsICYmICEoTnVtYmVyLmlzSW50ZWdlcihwLnJhbmspICYmIHAucmFuayA+PSAxICYmIHAucmFuayA8PSA3KSkgcmV0dXJuICdiYWQgcmFuayBmb3IgJyArIHAubmFtZTtcbiAgICAgICAgaWYgKHAucG9zID09PSBMQVNUICYmIHAucmFuayA9PSBudWxsKSByZXR1cm4gcC5uYW1lICsgJyBpcyBvbiAxMzIgd2l0aG91dCBhIHJhbmsnO1xuICAgICAgICBwLm5hbWUgPSBTdHJpbmcocC5uYW1lIHx8IHAuY29sb3IpLnNsaWNlKDAsIDE0KTsgcC5hdXRvID0gISFwLmF1dG87IGlmIChwLnJhbmsgPT09IHVuZGVmaW5lZCkgcC5yYW5rID0gbnVsbDtcbiAgICAgIH1cbiAgICAgIGlmICghWydlYWNoJywgJ3RvdGFsJ10uaW5jbHVkZXMoeC5tb2RlKSkgcmV0dXJuICdiYWQgbW92ZSBtb2RlJztcbiAgICAgIGlmICghTnVtYmVyLmlzSW50ZWdlcih4LnR1cm4pIHx8IHgudHVybiA8IDAgfHwgeC50dXJuID49IHgucGxheWVycy5sZW5ndGgpIHJldHVybiAnYmFkIHR1cm4nO1xuICAgICAgaWYgKCFbJ3JvbGwnLCAnbmV4dCcsICdhc2snLCAnb3ZlciddLmluY2x1ZGVzKHgucGhhc2UpKSByZXR1cm4gJ2JhZCBwaGFzZSc7XG4gICAgICBpZiAoeC5waGFzZSA9PT0gJ2FzaycgJiYgIVsnbGFzdCcsICdjcHUnLCAnY3B1TGFzdCddLmluY2x1ZGVzKHguYXNrKSkgcmV0dXJuICdiYWQgcXVlc3Rpb24nO1xuICAgICAgaWYgKHgucGhhc2UgIT09ICdhc2snKSB4LmFzayA9IG51bGw7XG4gICAgICB4LmF1dG9QYXNzID0geC5hdXRvUGFzcyAhPT0gZmFsc2U7IHgub3ZlciA9IHgucGhhc2UgPT09ICdvdmVyJyB8fCAhIXgub3ZlcjsgaWYgKHgub3ZlcikgeC5waGFzZSA9ICdvdmVyJztcbiAgICAgIHguYXNrZWRDcHUgPSAhIXguYXNrZWRDcHU7IHgubXNnID0geC5tc2cgfHwgJyc7XG4gICAgICB4Lm5leHRSYW5rID0gTWF0aC5tYXgoMCwgLi4ueC5wbGF5ZXJzLm1hcChwID0+IHAucmFuayB8fCAwKSkgKyAxO1xuICAgICAgY29uc3Qgb2tTZXJpZXMgPSBTID0+IFMgJiYgQXJyYXkuaXNBcnJheShTLnJvbGxzKSAmJiBTLnJvbGxzLmV2ZXJ5KHIgPT4gciAmJiBbMSwgMiwgMywgNCwgNSwgNiwgMTJdLmluY2x1ZGVzKHIudikpICYmIE51bWJlci5pc0ludGVnZXIoUy52cG9zKSAmJiBOdW1iZXIuaXNJbnRlZ2VyKFMuc3RhcnQpO1xuICAgICAgaWYgKHguc2VyaWVzICYmICEob2tTZXJpZXMoeC5zZXJpZXMpICYmIHgucGhhc2UgPT09ICdyb2xsJyAmJiB4LnNlcmllcy5wID09PSB4LnR1cm4pKSB4LnNlcmllcyA9IG51bGw7XG4gICAgICBpZiAoeC5sYXN0ICYmICFva1Nlcmllcyh4Lmxhc3QpKSB4Lmxhc3QgPSBudWxsO1xuICAgICAgaWYgKHguc2VyaWVzID09IG51bGwpIHguc2VyaWVzID0gbnVsbDsgaWYgKHgubGFzdCA9PSBudWxsKSB4Lmxhc3QgPSBudWxsO1xuICAgICAgaWYgKCF4Lm92ZXIgJiYgeC5wbGF5ZXJzW3gudHVybl0ucmFuayAhPSBudWxsICYmIHgucGhhc2UgPT09ICdyb2xsJykgcmV0dXJuICdpdCBpcyB0aGUgdHVybiBvZiBhIHBsYXllciB3aG8gaGFzIGZpbmlzaGVkJztcbiAgICAgIHgudiA9IDE7IHJldHVybiBudWxsO1xuICAgIH0gY2F0Y2ggKGUpIHsgcmV0dXJuICd1bnJlYWRhYmxlJzsgfVxuICB9XG5cbiAgcmV0dXJuIHsgcmFuZG9tR2FtZSwgY2xvbmUsIHZhbGlkYXRlLCBDT0xPUlMsIFNOQUtFUywgTEFEREVSUywgWk9ORSwgTEFTVCwgRVhUUkEsIHJvbGxWYWx1ZSwgbmV3R2FtZSwgY3VyLCBjYW5Sb2xsLCBhcHBseVJvbGwsIGFuc3dlciwgbmV4dCwgc3RyaXAsIGVuZEdhbWUgfTtcbn0pKCk7XG5leHBvcnQgZGVmYXVsdCBFbmdpbmU7XG4iLCAiY29uc3QgbWVtU3RvcmUgPSBuZXcgTWFwPHN0cmluZywgc3RyaW5nPigpO1xuXG5leHBvcnQgZnVuY3Rpb24gc2FmZUxvYWRTZXR0aW5nKGtleTogc3RyaW5nLCBmYWxsYmFjazogc3RyaW5nKTogc3RyaW5nIHtcbiAgdHJ5IHtcbiAgICBjb25zdCB2YWwgPSB3aW5kb3cubG9jYWxTdG9yYWdlPy5nZXRJdGVtKGtleSk7XG4gICAgaWYgKHZhbCAhPT0gbnVsbCAmJiB2YWwgIT09IHVuZGVmaW5lZCkgcmV0dXJuIHZhbDtcbiAgfSBjYXRjaCB7XG4gICAgLy8gU2FuZGJveGVkIGlmcmFtZSBmYWxsYmFja1xuICB9XG4gIHJldHVybiBtZW1TdG9yZS5nZXQoa2V5KSA/PyBmYWxsYmFjaztcbn1cblxuZXhwb3J0IGZ1bmN0aW9uIHNhZmVTYXZlU2V0dGluZyhrZXk6IHN0cmluZywgdmFsdWU6IHN0cmluZyk6IHZvaWQge1xuICBtZW1TdG9yZS5zZXQoa2V5LCB2YWx1ZSk7XG4gIHRyeSB7XG4gICAgd2luZG93LmxvY2FsU3RvcmFnZT8uc2V0SXRlbShrZXksIHZhbHVlKTtcbiAgfSBjYXRjaCB7XG4gICAgLy8gSWdub3JlIFNlY3VyaXR5RXJyb3IgaW4gc2FuZGJveGVkIGlmcmFtZXNcbiAgfVxuICB0cnkge1xuICAgIHdpbmRvdy5waWxsb3dmb3J0Py5zdG9yYWdlPy5zZXRJdGVtPy4oa2V5LCB2YWx1ZSk7XG4gIH0gY2F0Y2gge1xuICAgIC8vIElnbm9yZSBwbGF0Zm9ybSBzdG9yYWdlIGVycm9yc1xuICB9XG59XG5cbmV4cG9ydCBmdW5jdGlvbiB2aWJyYXRlTGlnaHQobXMgPSAxNSk6IHZvaWQge1xuICB0cnkge1xuICAgIG5hdmlnYXRvci52aWJyYXRlPy4obXMpO1xuICB9IGNhdGNoIHtcbiAgICAvLyBJZ25vcmUgdW5zdXBwb3J0ZWQgZGV2aWNlc1xuICB9XG59XG4iLCAiaW1wb3J0IHsgc2FmZUxvYWRTZXR0aW5nLCBzYWZlU2F2ZVNldHRpbmcgfSBmcm9tICcuL3BsYXRmb3JtJztcblxuZXhwb3J0IHR5cGUgU2Z4TmFtZSA9XG4gIHwgJ2RpY2Vfcm9sbCdcbiAgfCAnY29pbl9ob3AnXG4gIHwgJ2xhZGRlcl9zdGVwJ1xuICB8ICdsYWRkZXJfY29tcGxldGUnXG4gIHwgJ3NuYWtlX2hpc3MnXG4gIHwgJ3NuYWtlX3N3YWxsb3cnXG4gIHwgJ3dpbl9mYW5mYXJlJ1xuICB8ICd0dXJuX2NoaW1lJ1xuICB8ICd1aV9jbGljaydcbiAgfCAnY2VsZWJyYXRlJ1xuICB8ICdjZWxlYnJhdGVfZmlyc3QnO1xuXG5jb25zdCBTRlhfRklMRVM6IFJlY29yZDxTZnhOYW1lLCBzdHJpbmc+ID0ge1xuICBkaWNlX3JvbGw6ICdhc3NldHMvYXVkaW8vZGljZV9yb2xsLndhdicsXG4gIGNvaW5faG9wOiAnYXNzZXRzL2F1ZGlvL2NvaW5faG9wLndhdicsXG4gIGxhZGRlcl9zdGVwOiAnYXNzZXRzL2F1ZGlvL2xhZGRlcl9zdGVwLndhdicsXG4gIGxhZGRlcl9jb21wbGV0ZTogJ2Fzc2V0cy9hdWRpby9sYWRkZXJfY29tcGxldGUud2F2JyxcbiAgc25ha2VfaGlzczogJ2Fzc2V0cy9hdWRpby9zbmFrZV9oaXNzLndhdicsXG4gIHNuYWtlX3N3YWxsb3c6ICdhc3NldHMvYXVkaW8vc25ha2Vfc3dhbGxvdy53YXYnLFxuICB3aW5fZmFuZmFyZTogJ2Fzc2V0cy9hdWRpby93aW5fZmFuZmFyZS53YXYnLFxuICB0dXJuX2NoaW1lOiAnYXNzZXRzL2F1ZGlvL3R1cm5fY2hpbWUud2F2JyxcbiAgdWlfY2xpY2s6ICdhc3NldHMvYXVkaW8vdWlfY2xpY2sud2F2JyxcbiAgY2VsZWJyYXRlOiAnYXNzZXRzL2F1ZGlvL2NlbGVicmF0ZS5tcDMnLFxuICBjZWxlYnJhdGVfZmlyc3Q6ICdhc3NldHMvYXVkaW8vY2VsZWJyYXRlX2ZpcnN0Lm1wMycsXG59O1xuXG5leHBvcnQgY2xhc3MgQXVkaW9NYW5hZ2VyIHtcbiAgcHJpdmF0ZSBjdHg6IEF1ZGlvQ29udGV4dCB8IG51bGwgPSBudWxsO1xuICBwcml2YXRlIGJ1ZmZlcnMgPSBuZXcgTWFwPFNmeE5hbWUsIEF1ZGlvQnVmZmVyPigpO1xuICBwcml2YXRlIGJnbUVsOiBIVE1MQXVkaW9FbGVtZW50IHwgbnVsbCA9IG51bGw7XG4gIHByaXZhdGUgbXV0ZWQ6IGJvb2xlYW47XG4gIHByaXZhdGUgdW5sb2NrZWQgPSBmYWxzZTtcbiAgcHJpdmF0ZSBsb2FkaW5nU3RhcnRlZCA9IGZhbHNlO1xuXG4gIGNvbnN0cnVjdG9yKCkge1xuICAgIHRoaXMubXV0ZWQgPSBzYWZlTG9hZFNldHRpbmcoJ3BhcmFtYXBhZGhhbV9tdXRlZCcsICcwJykgPT09ICcxJztcbiAgfVxuXG4gIHB1YmxpYyBpc011dGVkKCk6IGJvb2xlYW4ge1xuICAgIHJldHVybiB0aGlzLm11dGVkO1xuICB9XG5cbiAgcHVibGljIHVubG9jaygpOiB2b2lkIHtcbiAgICBpZiAodGhpcy51bmxvY2tlZCkge1xuICAgICAgaWYgKHRoaXMuY3R4ICYmIHRoaXMuY3R4LnN0YXRlID09PSAnc3VzcGVuZGVkJykge1xuICAgICAgICB2b2lkIHRoaXMuY3R4LnJlc3VtZSgpO1xuICAgICAgfVxuICAgICAgaWYgKCF0aGlzLm11dGVkICYmIHRoaXMuYmdtRWwgJiYgdGhpcy5iZ21FbC5wYXVzZWQpIHtcbiAgICAgICAgdm9pZCB0aGlzLmJnbUVsLnBsYXkoKS5jYXRjaCgoKSA9PiB7fSk7XG4gICAgICB9XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgdGhpcy51bmxvY2tlZCA9IHRydWU7XG4gICAgY29uc3QgQXVkaW9DdHggPSB3aW5kb3cuQXVkaW9Db250ZXh0IHx8ICh3aW5kb3cgYXMgdW5rbm93biBhcyB7IHdlYmtpdEF1ZGlvQ29udGV4dDogdHlwZW9mIEF1ZGlvQ29udGV4dCB9KS53ZWJraXRBdWRpb0NvbnRleHQ7XG4gICAgaWYgKEF1ZGlvQ3R4KSB7XG4gICAgICB0aGlzLmN0eCA9IG5ldyBBdWRpb0N0eCgpO1xuICAgICAgaWYgKHRoaXMuY3R4LnN0YXRlID09PSAnc3VzcGVuZGVkJykge1xuICAgICAgICB2b2lkIHRoaXMuY3R4LnJlc3VtZSgpO1xuICAgICAgfVxuICAgIH1cblxuICAgIGlmICghdGhpcy5sb2FkaW5nU3RhcnRlZCkge1xuICAgICAgdGhpcy5sb2FkaW5nU3RhcnRlZCA9IHRydWU7XG4gICAgICB2b2lkIHRoaXMucHJlbG9hZEFsbFNmeCgpO1xuICAgIH1cblxuICAgIC8vIExvb3BpbmcgdHJhZGl0aW9uYWwgSW5kaWFuIGFtYmllbnQgYmFja2dyb3VuZCBtdXNpY1xuICAgIGlmICghdGhpcy5iZ21FbCkge1xuICAgICAgdGhpcy5iZ21FbCA9IG5ldyBBdWRpbygnYXNzZXRzL2F1ZGlvL3RlbXBsZV9iZ20ubXAzJyk7XG4gICAgICB0aGlzLmJnbUVsLmxvb3AgPSB0cnVlO1xuICAgICAgdGhpcy5iZ21FbC52b2x1bWUgPSAwLjI0O1xuICAgIH1cbiAgICBpZiAoIXRoaXMubXV0ZWQpIHtcbiAgICAgIHZvaWQgdGhpcy5iZ21FbC5wbGF5KCkuY2F0Y2goKCkgPT4ge30pO1xuICAgIH1cbiAgfVxuXG4gIHByaXZhdGUgYXN5bmMgcHJlbG9hZEFsbFNmeCgpOiBQcm9taXNlPHZvaWQ+IHtcbiAgICBpZiAoIXRoaXMuY3R4KSByZXR1cm47XG4gICAgY29uc3QgZW50cmllcyA9IE9iamVjdC5lbnRyaWVzKFNGWF9GSUxFUykgYXMgW1NmeE5hbWUsIHN0cmluZ11bXTtcbiAgICBhd2FpdCBQcm9taXNlLmFsbChcbiAgICAgIGVudHJpZXMubWFwKGFzeW5jIChbbmFtZSwgdXJsXSkgPT4ge1xuICAgICAgICB0cnkge1xuICAgICAgICAgIGNvbnN0IHJlcyA9IGF3YWl0IGZldGNoKHVybCk7XG4gICAgICAgICAgaWYgKCFyZXMub2spIHJldHVybjtcbiAgICAgICAgICBjb25zdCBhcnIgPSBhd2FpdCByZXMuYXJyYXlCdWZmZXIoKTtcbiAgICAgICAgICBpZiAoIXRoaXMuY3R4KSByZXR1cm47XG4gICAgICAgICAgY29uc3QgZGVjb2RlZCA9IGF3YWl0IHRoaXMuY3R4LmRlY29kZUF1ZGlvRGF0YShhcnIpO1xuICAgICAgICAgIHRoaXMuYnVmZmVycy5zZXQobmFtZSwgZGVjb2RlZCk7XG4gICAgICAgIH0gY2F0Y2gge1xuICAgICAgICAgIC8vIElnbm9yZSBpbmRpdmlkdWFsIGF1ZGlvIGRlY29kZSBmYWlsdXJlXG4gICAgICAgIH1cbiAgICAgIH0pXG4gICAgKTtcbiAgfVxuXG4gIHB1YmxpYyB0b2dnbGVNdXRlKCk6IGJvb2xlYW4ge1xuICAgIHRoaXMubXV0ZWQgPSAhdGhpcy5tdXRlZDtcbiAgICBzYWZlU2F2ZVNldHRpbmcoJ3BhcmFtYXBhZGhhbV9tdXRlZCcsIHRoaXMubXV0ZWQgPyAnMScgOiAnMCcpO1xuICAgIGlmICh0aGlzLmJnbUVsKSB7XG4gICAgICBpZiAodGhpcy5tdXRlZCkge1xuICAgICAgICB0aGlzLmJnbUVsLnBhdXNlKCk7XG4gICAgICB9IGVsc2UgaWYgKHRoaXMudW5sb2NrZWQpIHtcbiAgICAgICAgdm9pZCB0aGlzLmJnbUVsLnBsYXkoKS5jYXRjaCgoKSA9PiB7fSk7XG4gICAgICB9XG4gICAgfVxuICAgIHJldHVybiB0aGlzLm11dGVkO1xuICB9XG5cbiAgLyoqIExvd2VycyB0aGUgYmFja2dyb3VuZCBtdXNpYyBmb3IgYSB3aGlsZSAoc28gYSBjZWxlYnJhdGlvbiB0dW5lIGNhbiBiZSBoZWFyZCksIHRoZW4gYnJpbmdzIGl0IGJhY2suICovXG4gIHB1YmxpYyBkdWNrTXVzaWMobXM6IG51bWJlcik6IHZvaWQge1xuICAgIGNvbnN0IGVsID0gdGhpcy5iZ21FbDtcbiAgICBpZiAoIWVsKSByZXR1cm47XG4gICAgZWwudm9sdW1lID0gMC4wNTtcbiAgICB3aW5kb3cuY2xlYXJUaW1lb3V0KHRoaXMuZHVja1RpbWVyKTtcbiAgICB0aGlzLmR1Y2tUaW1lciA9IHdpbmRvdy5zZXRUaW1lb3V0KCgpID0+IHtcbiAgICAgIGVsLnZvbHVtZSA9IDAuMjQ7XG4gICAgfSwgbXMpO1xuICB9XG4gIHByaXZhdGUgZHVja1RpbWVyID0gMDtcblxuICBwdWJsaWMgcGxheShuYW1lOiBTZnhOYW1lLCB2b2x1bWUgPSAwLjc4LCBwbGF5YmFja1JhdGUgPSAxLjApOiB2b2lkIHtcbiAgICBpZiAodGhpcy5tdXRlZCB8fCAhdGhpcy51bmxvY2tlZCB8fCAhdGhpcy5jdHgpIHJldHVybjtcbiAgICBpZiAodGhpcy5jdHguc3RhdGUgPT09ICdzdXNwZW5kZWQnKSB7XG4gICAgICB2b2lkIHRoaXMuY3R4LnJlc3VtZSgpO1xuICAgIH1cbiAgICBjb25zdCBidWYgPSB0aGlzLmJ1ZmZlcnMuZ2V0KG5hbWUpO1xuICAgIGlmICghYnVmKSByZXR1cm47XG4gICAgdHJ5IHtcbiAgICAgIGNvbnN0IHNyYyA9IHRoaXMuY3R4LmNyZWF0ZUJ1ZmZlclNvdXJjZSgpO1xuICAgICAgc3JjLmJ1ZmZlciA9IGJ1ZjtcbiAgICAgIHNyYy5wbGF5YmFja1JhdGUudmFsdWUgPSBwbGF5YmFja1JhdGU7XG4gICAgICBjb25zdCBnYWluID0gdGhpcy5jdHguY3JlYXRlR2FpbigpO1xuICAgICAgZ2Fpbi5nYWluLnZhbHVlID0gdm9sdW1lO1xuICAgICAgc3JjLmNvbm5lY3QoZ2Fpbik7XG4gICAgICBnYWluLmNvbm5lY3QodGhpcy5jdHguZGVzdGluYXRpb24pO1xuICAgICAgc3JjLnN0YXJ0KDApO1xuICAgIH0gY2F0Y2gge1xuICAgICAgLy8gSWdub3JlIHBsYXliYWNrIHJhY2UgY29uZGl0aW9uc1xuICAgIH1cbiAgfVxuXG4gIC8vIC0tLS0gU3ludGhlc2lzZWQgc291bmRzIHBvcnRlZCBmcm9tIHRoZSAyRCBnYW1lIC0tLS1cblxuICAvKiogVGhlIGNvbWljYWwgXCJyb3VuZCB3YXN0ZWRcIiBzb3VuZCBmb3Iga2lkczogYSBmYWxsaW5nIHNsaWRlIHdoaXN0bGUsIHR3byBib2luZ3MgYW5kIGEgcmFzcGJlcnJ5IChhcyBpbiAyRCkuICovXG4gIHB1YmxpYyBwbGF5V2FzdGUoKTogdm9pZCB7XG4gICAgY29uc3QgYSA9IHRoaXMuc3ludGhDdHgoKTtcbiAgICBpZiAoIWEpIHJldHVybjtcbiAgICBjb25zdCB0ID0gYS5jdXJyZW50VGltZTtcbiAgICB7XG4gICAgICBjb25zdCBvID0gYS5jcmVhdGVPc2NpbGxhdG9yKCksIGduID0gYS5jcmVhdGVHYWluKCksIGxmbyA9IGEuY3JlYXRlT3NjaWxsYXRvcigpLCBsZyA9IGEuY3JlYXRlR2FpbigpO1xuICAgICAgby50eXBlID0gJ3NpbmUnO1xuICAgICAgby5mcmVxdWVuY3kuc2V0VmFsdWVBdFRpbWUoMTkwMCwgdCk7XG4gICAgICBvLmZyZXF1ZW5jeS5leHBvbmVudGlhbFJhbXBUb1ZhbHVlQXRUaW1lKDI2MCwgdCArIDAuNzUpO1xuICAgICAgbGZvLmZyZXF1ZW5jeS52YWx1ZSA9IDk7IGxnLmdhaW4udmFsdWUgPSAyNTsgbGZvLmNvbm5lY3QobGcpOyBsZy5jb25uZWN0KG8uZnJlcXVlbmN5KTtcbiAgICAgIGduLmdhaW4uc2V0VmFsdWVBdFRpbWUoMCwgdCk7IGduLmdhaW4ubGluZWFyUmFtcFRvVmFsdWVBdFRpbWUoMC4yMiwgdCArIDAuMDMpOyBnbi5nYWluLnNldFZhbHVlQXRUaW1lKDAuMjIsIHQgKyAwLjYpOyBnbi5nYWluLmV4cG9uZW50aWFsUmFtcFRvVmFsdWVBdFRpbWUoMC4wMDEsIHQgKyAwLjgpO1xuICAgICAgby5jb25uZWN0KGduKTsgZ24uY29ubmVjdChhLmRlc3RpbmF0aW9uKTsgby5zdGFydCh0KTsgby5zdG9wKHQgKyAwLjg1KTsgbGZvLnN0YXJ0KHQpOyBsZm8uc3RvcCh0ICsgMC44NSk7XG4gICAgfVxuICAgIFswLjksIDEuMTVdLmZvckVhY2goKGQsIGkpID0+IHtcbiAgICAgIGNvbnN0IG8gPSBhLmNyZWF0ZU9zY2lsbGF0b3IoKSwgZ24gPSBhLmNyZWF0ZUdhaW4oKSwgZiA9IGkgPyAzMDAgOiAzODA7XG4gICAgICBvLnR5cGUgPSAnc2luZSc7XG4gICAgICBvLmZyZXF1ZW5jeS5zZXRWYWx1ZUF0VGltZShmICogMC42LCB0ICsgZCk7IG8uZnJlcXVlbmN5LmV4cG9uZW50aWFsUmFtcFRvVmFsdWVBdFRpbWUoZiAqIDEuNiwgdCArIGQgKyAwLjA2KTsgby5mcmVxdWVuY3kuZXhwb25lbnRpYWxSYW1wVG9WYWx1ZUF0VGltZShmICogMC44LCB0ICsgZCArIDAuMjIpO1xuICAgICAgZ24uZ2Fpbi5zZXRWYWx1ZUF0VGltZSgwLjI4LCB0ICsgZCk7IGduLmdhaW4uZXhwb25lbnRpYWxSYW1wVG9WYWx1ZUF0VGltZSgwLjAwMSwgdCArIGQgKyAwLjI1KTtcbiAgICAgIG8uY29ubmVjdChnbik7IGduLmNvbm5lY3QoYS5kZXN0aW5hdGlvbik7IG8uc3RhcnQodCArIGQpOyBvLnN0b3AodCArIGQgKyAwLjMpO1xuICAgIH0pO1xuICAgIHtcbiAgICAgIGNvbnN0IGQgPSAxLjQ1LCBvID0gYS5jcmVhdGVPc2NpbGxhdG9yKCksIGxwID0gYS5jcmVhdGVCaXF1YWRGaWx0ZXIoKSwgZ24gPSBhLmNyZWF0ZUdhaW4oKSwgbGZvID0gYS5jcmVhdGVPc2NpbGxhdG9yKCksIGxnID0gYS5jcmVhdGVHYWluKCk7XG4gICAgICBvLnR5cGUgPSAnc2F3dG9vdGgnOyBvLmZyZXF1ZW5jeS52YWx1ZSA9IDk1OyBsZm8udHlwZSA9ICdzcXVhcmUnOyBsZm8uZnJlcXVlbmN5LnZhbHVlID0gMjg7IGxnLmdhaW4udmFsdWUgPSAzMDsgbGZvLmNvbm5lY3QobGcpOyBsZy5jb25uZWN0KG8uZnJlcXVlbmN5KTtcbiAgICAgIGxwLnR5cGUgPSAnbG93cGFzcyc7IGxwLmZyZXF1ZW5jeS52YWx1ZSA9IDkwMDtcbiAgICAgIGduLmdhaW4uc2V0VmFsdWVBdFRpbWUoMCwgdCArIGQpOyBnbi5nYWluLmxpbmVhclJhbXBUb1ZhbHVlQXRUaW1lKDAuMiwgdCArIGQgKyAwLjAzKTsgZ24uZ2Fpbi5leHBvbmVudGlhbFJhbXBUb1ZhbHVlQXRUaW1lKDAuMDAxLCB0ICsgZCArIDAuNSk7XG4gICAgICBvLmNvbm5lY3QobHApOyBscC5jb25uZWN0KGduKTsgZ24uY29ubmVjdChhLmRlc3RpbmF0aW9uKTsgby5zdGFydCh0ICsgZCk7IG8uc3RvcCh0ICsgZCArIDAuNTUpOyBsZm8uc3RhcnQodCArIGQpOyBsZm8uc3RvcCh0ICsgZCArIDAuNTUpO1xuICAgIH1cbiAgfVxuXG4gIC8qKiBBIHNob3J0IGJyYXNzIGNsaW5rIHdoZW4gYSBjb2luIGVudGVycyB0aGUgYm9hcmQgd2l0aCBhIDEgKERoYXlhbSkuICovXG4gIHB1YmxpYyBwbGF5RW50ZXIoKTogdm9pZCB7XG4gICAgY29uc3QgYSA9IHRoaXMuc3ludGhDdHgoKTtcbiAgICBpZiAoIWEpIHJldHVybjtcbiAgICBjb25zdCB0ID0gYS5jdXJyZW50VGltZTtcbiAgICBbWzAsIDE3MDAsIDAuOV0sIFswLjEyLCAyMzAwLCAwLjddXS5mb3JFYWNoKChbZHQsIGJhc2UsIGFtcF0pID0+IHtcbiAgICAgIGNvbnN0IG91dCA9IGEuY3JlYXRlR2FpbigpOyBvdXQuZ2Fpbi52YWx1ZSA9IDAuMjIgKiBhbXA7IG91dC5jb25uZWN0KGEuZGVzdGluYXRpb24pO1xuICAgICAgWzEsIDIuNDEsIDMuOTgsIDUuODVdLmZvckVhY2goKHIsIGkpID0+IHtcbiAgICAgICAgY29uc3QgbyA9IGEuY3JlYXRlT3NjaWxsYXRvcigpLCBnbiA9IGEuY3JlYXRlR2FpbigpLCBkID0gMC41IC0gaSAqIDAuMDg7XG4gICAgICAgIG8udHlwZSA9ICdzaW5lJzsgby5mcmVxdWVuY3kudmFsdWUgPSBiYXNlICogcjtcbiAgICAgICAgZ24uZ2Fpbi5zZXRWYWx1ZUF0VGltZSgwLCB0ICsgZHQpOyBnbi5nYWluLmxpbmVhclJhbXBUb1ZhbHVlQXRUaW1lKDEgLyAoaSArIDEuMiksIHQgKyBkdCArIDAuMDAyKTsgZ24uZ2Fpbi5leHBvbmVudGlhbFJhbXBUb1ZhbHVlQXRUaW1lKDAuMDAwOCwgdCArIGR0ICsgZCk7XG4gICAgICAgIG8uY29ubmVjdChnbik7IGduLmNvbm5lY3Qob3V0KTsgby5zdGFydCh0ICsgZHQpOyBvLnN0b3AodCArIGR0ICsgZCArIDAuMDUpO1xuICAgICAgfSk7XG4gICAgfSk7XG4gIH1cblxuICBwcml2YXRlIHN5bnRoQ3R4KCk6IEF1ZGlvQ29udGV4dCB8IG51bGwge1xuICAgIGlmICh0aGlzLm11dGVkIHx8ICF0aGlzLnVubG9ja2VkIHx8ICF0aGlzLmN0eCkgcmV0dXJuIG51bGw7XG4gICAgaWYgKHRoaXMuY3R4LnN0YXRlID09PSAnc3VzcGVuZGVkJykgdm9pZCB0aGlzLmN0eC5yZXN1bWUoKTtcbiAgICByZXR1cm4gdGhpcy5jdHg7XG4gIH1cbn1cbiIsICJpbXBvcnQgKiBhcyBUSFJFRSBmcm9tICd0aHJlZSc7XG5pbXBvcnQgeyBMYWRkZXJEZWYsIFBsYXllclBhbGV0dGUsIFNuYWtlRGVmIH0gZnJvbSAnLi90eXBlcyc7XG5cbi8vIEV4YWN0IGJvYXJkIHRleHR1cmUgZGltZW5zaW9uczogMTE2MiB4IDEzNTMgcHhcbmV4cG9ydCBjb25zdCBCT0FSRF9JTUdfVyA9IDExNjI7XG5leHBvcnQgY29uc3QgQk9BUkRfSU1HX0ggPSAxMzUzO1xuXG4vLyBXb3JsZCBkaW1lbnNpb25zIG9mIHRoZSBib2FyZCBhcnR3b3JrIHBsYW5lIChoZWlnaHQgPSAxNC4wIHVuaXRzLCB3aWR0aCBwcm9wb3J0aW9uYWwpXG5leHBvcnQgY29uc3QgQk9BUkRfV09STERfSCA9IDE0LjA7XG5leHBvcnQgY29uc3QgQk9BUkRfV09STERfVyA9IEJPQVJEX1dPUkxEX0ggKiAoQk9BUkRfSU1HX1cgLyBCT0FSRF9JTUdfSCk7IC8vIH4xMi4wMjQgdW5pdHNcbmV4cG9ydCBjb25zdCBCT0FSRF9TVVJGQUNFX1kgPSAwLjI0OyAvLyBUb3Agc3VyZmFjZSBoZWlnaHQgb2YgdGhlIHdvb2RlbiBib2FyZFxuXG4vLyBQaXhlbC1leGFjdCBncmlkIGxpbmUgY29vcmRpbmF0ZXMgbWVhc3VyZWQgZnJvbSBhc3NldHMvdGV4dHVyZXMvYm9hcmQucG5nXG4vLyAxMiB2ZXJ0aWNhbCBsaW5lcyAtPiAxMSBjb2x1bW5zICgwLi4xMCBsZWZ0IHRvIHJpZ2h0KVxuY29uc3QgWF9MSU5FUyA9IFsxOC4wLCAxMTkuNSwgMjIxLjUsIDMyMy41LCA0MjMuNSwgNTI1LjAsIDYzMC4wLCA3MzMuMCwgODM0LjUsIDkzOC41LCAxMDQyLjUsIDExNDQuNV07XG4vLyAxMyBob3Jpem9udGFsIGxpbmVzIC0+IDEyIHJvd3MgKDAuLjExIHRvcCB0byBib3R0b20pXG5jb25zdCBZX0xJTkVTID0gWzE4OS41LCAyNjkuMCwgMzY5LjUsIDQ2Mi4wLCA1NTguNSwgNjUyLjAsIDc0NC4wLCA4MzQuMCwgOTIxLjUsIDEwMDkuMCwgMTA5Ni4wLCAxMTg1LjAsIDEyNjkuMF07XG5cbi8vIFRoZSAxMCBwYXducyBvZiB0aGUgMkQgZ2FtZSwgc2FtZSBpZHMgc28gc2F2ZWQgZ2FtZXMgYW5kIHJlY29yZGluZ3MgbG9hZCBpbiBib3RoIGdhbWVzLlxuLy8gRGVmYXVsdCBvcmRlcjogUmVkLCBCbHVlLCBHcmVlbiwgQW1iZXIsIERpYW1vbmQsIFBlYXJsLCBCbGFjaywgVmlvbGV0LCBQaW5rLCBMYXZlbmRlci5cbmV4cG9ydCBjb25zdCBQTEFZRVJfUEFMRVRURVM6IFBsYXllclBhbGV0dGVbXSA9IFtcbiAgeyBpZDogJ3JlZCcsIG5hbWU6ICdSZWQnLCBoZXg6ICcjZDkyYjNhJywgZW1pc3NpdmVIZXg6ICcjNWEwYzE0JywgdmVsdmV0SGV4OiAnIzdkMTgyNCcsIGNzc0NvbG9yOiAnI2Q5MmIzYScgfSxcbiAgeyBpZDogJ2JsdWUnLCBuYW1lOiAnQmx1ZScsIGhleDogJyMxZTY0ZTYnLCBlbWlzc2l2ZUhleDogJyMwYTI0NjgnLCB2ZWx2ZXRIZXg6ICcjMGUyZDhhJywgY3NzQ29sb3I6ICcjMjU3MGY1JyB9LFxuICB7IGlkOiAnZ3JlZW4nLCBuYW1lOiAnR3JlZW4nLCBoZXg6ICcjMWVhODRjJywgZW1pc3NpdmVIZXg6ICcjMGE0NDFlJywgdmVsdmV0SGV4OiAnIzEyNWUyZScsIGNzc0NvbG9yOiAnIzI0YjU1NicgfSxcbiAgeyBpZDogJ2hvbmV5JywgbmFtZTogJ0FtYmVyJywgaGV4OiAnI2U2OTExOCcsIGVtaXNzaXZlSGV4OiAnIzVjMzMwNScsIHZlbHZldEhleDogJyM3YTQ1MDgnLCBjc3NDb2xvcjogJyNlYjk5MjEnIH0sXG4gIHsgaWQ6ICdkaWFtb25kJywgbmFtZTogJ0RpYW1vbmQnLCBoZXg6ICcjZDZmMGZiJywgZW1pc3NpdmVIZXg6ICcjM2Q1YTY2JywgdmVsdmV0SGV4OiAnIzJkNWY3MycsIGNzc0NvbG9yOiAnI2NmZWVmYicgfSxcbiAgeyBpZDogJ3BlYXJsJywgbmFtZTogJ1BlYXJsJywgaGV4OiAnI2U2ZTBkMicsIGVtaXNzaXZlSGV4OiAnIzUyNGIzZCcsIHZlbHZldEhleDogJyMyYzRmNTknLCBjc3NDb2xvcjogJyNlOGUyZDUnIH0sXG4gIHsgaWQ6ICdibGFjaycsIG5hbWU6ICdCbGFjaycsIGhleDogJyMxYzFjMjInLCBlbWlzc2l2ZUhleDogJyMwODA4MGMnLCB2ZWx2ZXRIZXg6ICcjMmEyYTMwJywgY3NzQ29sb3I6ICcjMjYyNjJjJyB9LFxuICB7IGlkOiAndmlvbGV0JywgbmFtZTogJ1Zpb2xldCcsIGhleDogJyM4YjQ2ZDknLCBlbWlzc2l2ZUhleDogJyMzNTEyNjMnLCB2ZWx2ZXRIZXg6ICcjNTYyMThhJywgY3NzQ29sb3I6ICcjOTg1NGU2JyB9LFxuICB7IGlkOiAncGluaycsIG5hbWU6ICdQaW5rJywgaGV4OiAnI2UwNDc5YScsIGVtaXNzaXZlSGV4OiAnIzVjMGYzOCcsIHZlbHZldEhleDogJyM4YTFmNTUnLCBjc3NDb2xvcjogJyNlYzVhYTgnIH0sXG4gIHsgaWQ6ICdsYXZlbmRlcicsIG5hbWU6ICdMYXZlbmRlcicsIGhleDogJyNiODliZTgnLCBlbWlzc2l2ZUhleDogJyM0NjM1NmEnLCB2ZWx2ZXRIZXg6ICcjNWI0Njg1JywgY3NzQ29sb3I6ICcjYzJhOGYwJyB9LFxuXTtcbmV4cG9ydCBjb25zdCBQQUxFVFRFX0JZX0lEID0gbmV3IE1hcDxzdHJpbmcsIFBsYXllclBhbGV0dGU+KFBMQVlFUl9QQUxFVFRFUy5tYXAoKHApID0+IFtwLmlkLCBwXSkpO1xuXG4vKipcbiAqIEV4YWN0IDEzIFNuYWtlcyAoaGVhZCAtPiB0YWlsKSBmcm9tIFBhcmFtYXBhZGhhbSBydWxlcyAocF8wMy5wbmcpXG4gKiBJbnRlcm1lZGlhdGUgdmlhU3F1YXJlcyBjdXJ2ZSBlYWNoIDNEIHNlcnBlbnQgZ3JhY2VmdWxseSBhbG9uZyB0aGUgcGFpbnRlZCBib2FyZCBhcnR3b3JrLlxuICovXG5leHBvcnQgY29uc3QgU05BS0VTOiBTbmFrZURlZltdID0gW1xuICB7IGlkOiAnc18xN182JywgaGVhZDogMTcsIHRhaWw6IDYsIGNvbG9yUHJpbWFyeTogMHgyZjdkNGQsIGNvbG9yU2Vjb25kYXJ5OiAweGQ5Yjg0YSwgYmVsbHlDb2xvcjogMHhlOGQ5OWIsIGhvb2RlZDogZmFsc2UgfSxcbiAgeyBpZDogJ3NfMjZfMycsIGhlYWQ6IDI2LCB0YWlsOiAzLCBjb2xvclByaW1hcnk6IDB4M2I3YTU3LCBjb2xvclNlY29uZGFyeTogMHhlM2MyNWIsIGJlbGx5Q29sb3I6IDB4ZWFkYzllLCBob29kZWQ6IGZhbHNlLCB2aWFTcXVhcmVzOiBbMjBdIH0sXG4gIHsgaWQ6ICdzXzQzXzIxJywgaGVhZDogNDMsIHRhaWw6IDIxLCBjb2xvclByaW1hcnk6IDB4MmQ2YjRmLCBjb2xvclNlY29uZGFyeTogMHhkNGFkNDIsIGJlbGx5Q29sb3I6IDB4ZThkNjlhLCBob29kZWQ6IGZhbHNlLCB2aWFTcXVhcmVzOiBbMjRdIH0sXG4gIHsgaWQ6ICdzXzQ3XzI1JywgaGVhZDogNDcsIHRhaWw6IDI1LCBjb2xvclByaW1hcnk6IDB4M2M4MjU4LCBjb2xvclNlY29uZGFyeTogMHhkZWI5NGUsIGJlbGx5Q29sb3I6IDB4ZWFkY2EyLCBob29kZWQ6IGZhbHNlLCB2aWFTcXVhcmVzOiBbNDJdIH0sXG4gIHsgaWQ6ICdzXzU1XzMzJywgaGVhZDogNTUsIHRhaWw6IDMzLCBjb2xvclByaW1hcnk6IDB4MmU2ZTQ4LCBjb2xvclNlY29uZGFyeTogMHhkOWI0NGEsIGJlbGx5Q29sb3I6IDB4ZTNkNDk0LCBob29kZWQ6IGZhbHNlLCB2aWFTcXVhcmVzOiBbMzRdIH0sXG4gIHsgaWQ6ICdzXzU5XzgnLCBoZWFkOiA1OSwgdGFpbDogOCwgY29sb3JQcmltYXJ5OiAweDhmNGUyMiwgY29sb3JTZWNvbmRhcnk6IDB4ZThiZTVhLCBiZWxseUNvbG9yOiAweGYyZGZhOCwgaG9vZGVkOiB0cnVlLCB2aWFTcXVhcmVzOiBbNTMsIDM2LCAxNF0gfSxcbiAgeyBpZDogJ3NfNzVfMTAnLCBoZWFkOiA3NSwgdGFpbDogMTAsIGNvbG9yUHJpbWFyeTogMHg5YzU1MjQsIGNvbG9yU2Vjb25kYXJ5OiAweGVkYzM1YywgYmVsbHlDb2xvcjogMHhmNWUyYWIsIGhvb2RlZDogdHJ1ZSwgdmlhU3F1YXJlczogWzU3LCAzNSwgMTNdIH0sXG4gIHsgaWQ6ICdzXzk3XzczJywgaGVhZDogOTcsIHRhaWw6IDczLCBjb2xvclByaW1hcnk6IDB4NDU3ZDQ3LCBjb2xvclNlY29uZGFyeTogMHhlMGJkNTMsIGJlbGx5Q29sb3I6IDB4ZWJkYmEyLCBob29kZWQ6IGZhbHNlLCB2aWFTcXVhcmVzOiBbODBdIH0sXG4gIHsgaWQ6ICdzXzEwNl8xJywgaGVhZDogMTA2LCB0YWlsOiAxLCBjb2xvclByaW1hcnk6IDB4YTg0ZDIyLCBjb2xvclNlY29uZGFyeTogMHhmMGMyNTQsIGJlbGx5Q29sb3I6IDB4ZjdlM2FjLCBob29kZWQ6IHRydWUsIHZpYVNxdWFyZXM6IFs5MiwgODYsIDY4LCA2NywgNDUsIDIyXSB9LFxuICB7IGlkOiAnc18xMTFfODgnLCBoZWFkOiAxMTEsIHRhaWw6IDg4LCBjb2xvclByaW1hcnk6IDB4Mzg3ODRlLCBjb2xvclNlY29uZGFyeTogMHhkZWMwNTQsIGJlbGx5Q29sb3I6IDB4ZWJkY2EwLCBob29kZWQ6IGZhbHNlLCB2aWFTcXVhcmVzOiBbMTEwXSB9LFxuICB7IGlkOiAnc18xMTNfMTA5JywgaGVhZDogMTEzLCB0YWlsOiAxMDksIGNvbG9yUHJpbWFyeTogMHg1YzdjMzIsIGNvbG9yU2Vjb25kYXJ5OiAweGU1YzM1MiwgYmVsbHlDb2xvcjogMHhlZGUwYTYsIGhvb2RlZDogZmFsc2UgfSxcbiAgeyBpZDogJ3NfMTE5Xzk1JywgaGVhZDogMTE5LCB0YWlsOiA5NSwgY29sb3JQcmltYXJ5OiAweDMyN2E1MiwgY29sb3JTZWNvbmRhcnk6IDB4ZDliZTUyLCBiZWxseUNvbG9yOiAweGU4ZGE5ZSwgaG9vZGVkOiBmYWxzZSwgdmlhU3F1YXJlczogWzEwM10gfSxcbiAgeyBpZDogJ3NfMTIxXzEwMCcsIGhlYWQ6IDEyMSwgdGFpbDogMTAwLCBjb2xvclByaW1hcnk6IDB4NDI3NTQ1LCBjb2xvclNlY29uZGFyeTogMHhkOWI4NGEsIGJlbGx5Q29sb3I6IDB4ZThkNzliLCBob29kZWQ6IGZhbHNlIH0sXG5dO1xuXG4vKipcbiAqIEV4YWN0IDEwIExhZGRlcnMgKGZvb3QgLT4gdG9wKSBmcm9tIFBhcmFtYXBhZGhhbSBydWxlcyAocF8wMy5wbmcpXG4gKi9cbmV4cG9ydCBjb25zdCBMQURERVJTOiBMYWRkZXJEZWZbXSA9IFtcbiAgeyBpZDogJ2xfMTZfMjgnLCBmb290OiAxNiwgdG9wOiAyOCB9LFxuICB7IGlkOiAnbF8xOV8zOScsIGZvb3Q6IDE5LCB0b3A6IDM5IH0sXG4gIHsgaWQ6ICdsXzMwXzUwJywgZm9vdDogMzAsIHRvcDogNTAgfSxcbiAgeyBpZDogJ2xfNDFfNjEnLCBmb290OiA0MSwgdG9wOiA2MSB9LFxuICB7IGlkOiAnbF81Ml83MicsIGZvb3Q6IDUyLCB0b3A6IDcyIH0sXG4gIHsgaWQ6ICdsXzYzXzgzJywgZm9vdDogNjMsIHRvcDogODMgfSxcbiAgeyBpZDogJ2xfNjVfMTA1JywgZm9vdDogNjUsIHRvcDogMTA1IH0sXG4gIHsgaWQ6ICdsXzc0Xzk0JywgZm9vdDogNzQsIHRvcDogOTQgfSxcbiAgeyBpZDogJ2xfNzlfMTE3JywgZm9vdDogNzksIHRvcDogMTE3IH0sXG4gIHsgaWQ6ICdsXzg3XzExNScsIGZvb3Q6IDg3LCB0b3A6IDExNSB9LFxuXTtcblxuZXhwb3J0IGNvbnN0IFNOQUtFX0JZX0hFQUQgPSBuZXcgTWFwPG51bWJlciwgU25ha2VEZWY+KFNOQUtFUy5tYXAoKHMpID0+IFtzLmhlYWQsIHNdKSk7XG5leHBvcnQgY29uc3QgTEFEREVSX0JZX0ZPT1QgPSBuZXcgTWFwPG51bWJlciwgTGFkZGVyRGVmPihMQURERVJTLm1hcCgobCkgPT4gW2wuZm9vdCwgbF0pKTtcblxuLyoqXG4gKiBDb252ZXJ0IHNxdWFyZSAxLi4xMzIgdG8gaXRzIGV4YWN0IDNEIHdvcmxkIGNlbnRlciBvbiB0aGUgYm9hcmQgdG9wIHN1cmZhY2UuXG4gKiBVc2VzIHNlcnBlbnRpbmUgKGJvdXN0cm9waGVkb24pIDExeDEyIGxheW91dCBtYXRjaGluZyBib2FyZC5wbmcuXG4gKi9cbmV4cG9ydCBmdW5jdGlvbiBnZXRTcXVhcmVXb3JsZFBvcyhzcXVhcmU6IG51bWJlciwgeU9mZnNldCA9IDApOiBUSFJFRS5WZWN0b3IzIHtcbiAgY29uc3QgY2xhbXBlZCA9IE1hdGgubWF4KDEsIE1hdGgubWluKDEzMiwgTWF0aC5yb3VuZChzcXVhcmUpKSk7XG4gIGNvbnN0IHJvd0Zyb21Cb3R0b20gPSBNYXRoLmZsb29yKChjbGFtcGVkIC0gMSkgLyAxMSk7IC8vIDAuLjExXG4gIGNvbnN0IGNvbEluUm93ID0gKGNsYW1wZWQgLSAxKSAlIDExOyAvLyAwLi4xMFxuICBjb25zdCBjb2wgPSByb3dGcm9tQm90dG9tICUgMiA9PT0gMCA/IGNvbEluUm93IDogMTAgLSBjb2xJblJvdztcbiAgY29uc3Qgcm93RnJvbVRvcCA9IDExIC0gcm93RnJvbUJvdHRvbTsgLy8gMC4uMTFcblxuICBjb25zdCBweENlbnRlciA9IChYX0xJTkVTW2NvbF0gKyBYX0xJTkVTW2NvbCArIDFdKSAqIDAuNTtcbiAgY29uc3QgcHlDZW50ZXIgPSAoWV9MSU5FU1tyb3dGcm9tVG9wXSArIFlfTElORVNbcm93RnJvbVRvcCArIDFdKSAqIDAuNTtcblxuICBjb25zdCB1ID0gcHhDZW50ZXIgLyBCT0FSRF9JTUdfVzsgLy8gMCAobGVmdCkgLT4gMSAocmlnaHQpXG4gIGNvbnN0IHYgPSBweUNlbnRlciAvIEJPQVJEX0lNR19IOyAvLyAwICh0b3ApIC0+IDEgKGJvdHRvbSlcblxuICBjb25zdCB3b3JsZFggPSAodSAtIDAuNSkgKiBCT0FSRF9XT1JMRF9XO1xuICBjb25zdCB3b3JsZFogPSAodiAtIDAuNSkgKiBCT0FSRF9XT1JMRF9IO1xuXG4gIHJldHVybiBuZXcgVEhSRUUuVmVjdG9yMyh3b3JsZFgsIEJPQVJEX1NVUkZBQ0VfWSArIHlPZmZzZXQsIHdvcmxkWik7XG59XG5cbi8qKlxuICogV2FpdGluZyBwb3NpdGlvbiBvZmYgdGhlIGJvdHRvbS1sZWZ0IGVkZ2Ugb2YgdGhlIGJvYXJkIGZvciBjb2lucyBub3QgeWV0IGVudGVyZWQgKHNxdWFyZSA9PT0gMCkuXG4gKi9cbmV4cG9ydCBmdW5jdGlvbiBnZXRXYWl0aW5nV29ybGRQb3MocGxheWVySW5kZXg6IG51bWJlciwgdG90YWxQbGF5ZXJzOiBudW1iZXIpOiBUSFJFRS5WZWN0b3IzIHtcbiAgY29uc3Qgc3ByZWFkID0gTWF0aC5taW4odG90YWxQbGF5ZXJzLCA3KTtcbiAgY29uc3Qgc3BhY2luZyA9IDAuODI7XG4gIGNvbnN0IHN0YXJ0WCA9IC0oKHNwcmVhZCAtIDEpICogc3BhY2luZykgKiAwLjUgLSAxLjY7XG4gIGNvbnN0IHggPSBzdGFydFggKyBwbGF5ZXJJbmRleCAqIHNwYWNpbmc7XG4gIGNvbnN0IHogPSBCT0FSRF9XT1JMRF9IICogMC41ICsgMC43MjtcbiAgcmV0dXJuIG5ldyBUSFJFRS5WZWN0b3IzKHgsIEJPQVJEX1NVUkZBQ0VfWSAtIDAuMTQsIHopO1xufVxuXG4vKipcbiAqIE5lYXQgY2lyY3VsYXIgb2Zmc2V0IHdoZW4gbXVsdGlwbGUgY29pbnMgc2hhcmUgdGhlIHNhbWUgc3F1YXJlLlxuICovXG5leHBvcnQgZnVuY3Rpb24gZ2V0TXVsdGlDb2luT2Zmc2V0KHNsb3RJbmRleDogbnVtYmVyLCBzbG90Q291bnQ6IG51bWJlcik6IFRIUkVFLlZlY3RvcjMge1xuICBpZiAoc2xvdENvdW50IDw9IDEpIHJldHVybiBuZXcgVEhSRUUuVmVjdG9yMygwLCAwLCAwKTtcbiAgY29uc3QgcmFkaXVzID0gc2xvdENvdW50ID09PSAyID8gMC4yMSA6IHNsb3RDb3VudCA8PSA0ID8gMC4yNSA6IDAuMjg7XG4gIGNvbnN0IGFuZ2xlID0gKHNsb3RJbmRleCAvIHNsb3RDb3VudCkgKiBNYXRoLlBJICogMiArIE1hdGguUEkgKiAwLjI1O1xuICByZXR1cm4gbmV3IFRIUkVFLlZlY3RvcjMoTWF0aC5jb3MoYW5nbGUpICogcmFkaXVzLCAwLCBNYXRoLnNpbihhbmdsZSkgKiByYWRpdXMpO1xufVxuIiwgImltcG9ydCAqIGFzIFRIUkVFIGZyb20gJ3RocmVlJztcbmltcG9ydCB7IE9yYml0Q29udHJvbHMgfSBmcm9tICd0aHJlZS9hZGRvbnMvY29udHJvbHMvT3JiaXRDb250cm9scy5qcyc7XG5pbXBvcnQgeyBCT0FSRF9TVVJGQUNFX1ksIEJPQVJEX1dPUkxEX0gsIEJPQVJEX1dPUkxEX1cgfSBmcm9tICcuLi9ib2FyZERhdGEnO1xuaW1wb3J0IHsgQ29pbnMzRE1hbmFnZXIgfSBmcm9tICcuL0NvaW5zM0QnO1xuaW1wb3J0IHsgTGFkZGVyczNETWFuYWdlciB9IGZyb20gJy4vTGFkZGVyczNEJztcbmltcG9ydCB7IFNuYWtlczNETWFuYWdlciB9IGZyb20gJy4vU25ha2VzM0QnO1xuXG5leHBvcnQgY2xhc3MgQm9hcmRTY2VuZSB7XG4gIHB1YmxpYyByZWFkb25seSByZW5kZXJlcjogVEhSRUUuV2ViR0xSZW5kZXJlcjtcbiAgcHVibGljIHJlYWRvbmx5IHNjZW5lOiBUSFJFRS5TY2VuZTtcbiAgcHVibGljIHJlYWRvbmx5IGNhbWVyYTogVEhSRUUuUGVyc3BlY3RpdmVDYW1lcmE7XG4gIHB1YmxpYyByZWFkb25seSBjb250cm9sczogT3JiaXRDb250cm9scztcblxuICBwdWJsaWMgcmVhZG9ubHkgc25ha2VzOiBTbmFrZXMzRE1hbmFnZXI7XG4gIHB1YmxpYyByZWFkb25seSBsYWRkZXJzOiBMYWRkZXJzM0RNYW5hZ2VyO1xuICBwdWJsaWMgcmVhZG9ubHkgY29pbnM6IENvaW5zM0RNYW5hZ2VyO1xuXG4gIHByaXZhdGUgY2FudmFzOiBIVE1MQ2FudmFzRWxlbWVudDtcbiAgcHJpdmF0ZSBkaXlhTGlnaHRzOiBUSFJFRS5Qb2ludExpZ2h0W10gPSBbXTtcbiAgcHJpdmF0ZSBjb25mZXR0aUdyb3VwOiBUSFJFRS5Hcm91cCB8IG51bGwgPSBudWxsO1xuICBwcml2YXRlIGNvbmZldHRpVmVsb2NpdGllczogVEhSRUUuVmVjdG9yM1tdID0gW107XG4gIHByaXZhdGUgZWxhcHNlZCA9IDA7XG5cbiAgcHJpdmF0ZSBmb2xsb3dPbiA9IGZhbHNlO1xuICBwcml2YXRlIGZvbGxvd0ZvY3VzOiBUSFJFRS5WZWN0b3IzIHwgbnVsbCA9IG51bGw7XG4gIHByaXZhdGUgZGVmYXVsdENhbVBvcyA9IG5ldyBUSFJFRS5WZWN0b3IzKDAsIDE1LjYsIDguOCk7XG4gIHByaXZhdGUgZGVmYXVsdFRhcmdldCA9IG5ldyBUSFJFRS5WZWN0b3IzKDAsIDAuMiwgMC4zNSk7XG5cbiAgY29uc3RydWN0b3IoY2FudmFzOiBIVE1MQ2FudmFzRWxlbWVudCkge1xuICAgIHRoaXMuY2FudmFzID0gY2FudmFzO1xuXG4gICAgdGhpcy5yZW5kZXJlciA9IG5ldyBUSFJFRS5XZWJHTFJlbmRlcmVyKHtcbiAgICAgIGNhbnZhcyxcbiAgICAgIGFudGlhbGlhczogdHJ1ZSxcbiAgICAgIHBvd2VyUHJlZmVyZW5jZTogJ2hpZ2gtcGVyZm9ybWFuY2UnLFxuICAgIH0pO1xuICAgIHRoaXMucmVuZGVyZXIuc2V0UGl4ZWxSYXRpbyhNYXRoLm1pbih3aW5kb3cuZGV2aWNlUGl4ZWxSYXRpbyB8fCAxLCAyKSk7XG4gICAgdGhpcy5yZW5kZXJlci5vdXRwdXRDb2xvclNwYWNlID0gVEhSRUUuU1JHQkNvbG9yU3BhY2U7XG4gICAgdGhpcy5yZW5kZXJlci50b25lTWFwcGluZyA9IFRIUkVFLkFDRVNGaWxtaWNUb25lTWFwcGluZztcbiAgICB0aGlzLnJlbmRlcmVyLnRvbmVNYXBwaW5nRXhwb3N1cmUgPSAxLjEyO1xuICAgIHRoaXMucmVuZGVyZXIuc2hhZG93TWFwLmVuYWJsZWQgPSB0cnVlO1xuICAgIHRoaXMucmVuZGVyZXIuc2hhZG93TWFwLnR5cGUgPSBUSFJFRS5QQ0ZTaGFkb3dNYXA7XG5cbiAgICB0aGlzLnNjZW5lID0gbmV3IFRIUkVFLlNjZW5lKCk7XG4gICAgdGhpcy5zY2VuZS5iYWNrZ3JvdW5kID0gbmV3IFRIUkVFLkNvbG9yKDB4MjExMTA4KTtcbiAgICB0aGlzLnNjZW5lLmZvZyA9IG5ldyBUSFJFRS5Gb2dFeHAyKDB4MjExMTA4LCAwLjAxNSk7XG5cbiAgICB0aGlzLmNhbWVyYSA9IG5ldyBUSFJFRS5QZXJzcGVjdGl2ZUNhbWVyYSg0MCwgMS4zMywgMC4yLCAxMDApO1xuICAgIHRoaXMuY2FtZXJhLnBvc2l0aW9uLmNvcHkodGhpcy5kZWZhdWx0Q2FtUG9zKTtcblxuICAgIHRoaXMuY29udHJvbHMgPSBuZXcgT3JiaXRDb250cm9scyh0aGlzLmNhbWVyYSwgY2FudmFzKTtcbiAgICB0aGlzLmNvbnRyb2xzLmVuYWJsZURhbXBpbmcgPSB0cnVlO1xuICAgIHRoaXMuY29udHJvbHMuZGFtcGluZ0ZhY3RvciA9IDAuMDg7XG4gICAgdGhpcy5jb250cm9scy50YXJnZXQuY29weSh0aGlzLmRlZmF1bHRUYXJnZXQpO1xuICAgIHRoaXMuY29udHJvbHMubWluRGlzdGFuY2UgPSA4LjA7XG4gICAgdGhpcy5jb250cm9scy5tYXhEaXN0YW5jZSA9IDI2LjA7XG4gICAgdGhpcy5jb250cm9scy5taW5Qb2xhckFuZ2xlID0gMC4wODtcbiAgICB0aGlzLmNvbnRyb2xzLm1heFBvbGFyQW5nbGUgPSAxLjA4O1xuICAgIHRoaXMuY29udHJvbHMucGFuU3BlZWQgPSAwLjc7XG5cbiAgICB0aGlzLnNldHVwTGlnaHRpbmcoKTtcbiAgICB0aGlzLmJ1aWxkVGFibGVBbmRCb2FyZCgpO1xuXG4gICAgdGhpcy5sYWRkZXJzID0gbmV3IExhZGRlcnMzRE1hbmFnZXIoKTtcbiAgICB0aGlzLnNuYWtlcyA9IG5ldyBTbmFrZXMzRE1hbmFnZXIoKTtcbiAgICB0aGlzLmNvaW5zID0gbmV3IENvaW5zM0RNYW5hZ2VyKCk7XG5cbiAgICB0aGlzLnNjZW5lLmFkZCh0aGlzLmxhZGRlcnMuZ3JvdXApO1xuICAgIHRoaXMuc2NlbmUuYWRkKHRoaXMuc25ha2VzLmdyb3VwKTtcbiAgICB0aGlzLnNjZW5lLmFkZCh0aGlzLmNvaW5zLmdyb3VwKTtcblxuICAgIGNhbnZhcy5hZGRFdmVudExpc3RlbmVyKCd3ZWJnbGNvbnRleHRsb3N0JywgKGUpID0+IGUucHJldmVudERlZmF1bHQoKSk7XG4gICAgdGhpcy5yZXNpemUoKTtcbiAgICB0aGlzLnJlc2V0VmlldygpO1xuICB9XG5cbiAgcHJpdmF0ZSBzZXR1cExpZ2h0aW5nKCk6IHZvaWQge1xuICAgIGNvbnN0IGhlbWkgPSBuZXcgVEhSRUUuSGVtaXNwaGVyZUxpZ2h0KDB4ZmZmNWRlLCAweDNiMjIxMiwgMS41NSk7XG4gICAgdGhpcy5zY2VuZS5hZGQoaGVtaSk7XG5cbiAgICBjb25zdCBzdW4gPSBuZXcgVEhSRUUuRGlyZWN0aW9uYWxMaWdodCgweGZmZjBjZiwgMi4zNSk7XG4gICAgc3VuLnBvc2l0aW9uLnNldCg3LjUsIDE5LjAsIDkuNSk7XG4gICAgc3VuLmNhc3RTaGFkb3cgPSB0cnVlO1xuICAgIHN1bi5zaGFkb3cubWFwU2l6ZS5zZXQoMjA0OCwgMjA0OCk7XG4gICAgc3VuLnNoYWRvdy5jYW1lcmEubmVhciA9IDQ7XG4gICAgc3VuLnNoYWRvdy5jYW1lcmEuZmFyID0gNDI7XG4gICAgc3VuLnNoYWRvdy5jYW1lcmEubGVmdCA9IC0xMDtcbiAgICBzdW4uc2hhZG93LmNhbWVyYS5yaWdodCA9IDEwO1xuICAgIHN1bi5zaGFkb3cuY2FtZXJhLnRvcCA9IDEwO1xuICAgIHN1bi5zaGFkb3cuY2FtZXJhLmJvdHRvbSA9IC0xMDtcbiAgICBzdW4uc2hhZG93LmJpYXMgPSAtMC4wMDA1O1xuICAgIHRoaXMuc2NlbmUuYWRkKHN1bik7XG5cbiAgICBjb25zdCByaW0gPSBuZXcgVEhSRUUuRGlyZWN0aW9uYWxMaWdodCgweGZmY2I3OCwgMC43NSk7XG4gICAgcmltLnBvc2l0aW9uLnNldCgtOSwgMTAsIC0xMCk7XG4gICAgdGhpcy5zY2VuZS5hZGQocmltKTtcbiAgfVxuXG4gIHByaXZhdGUgYnVpbGRUYWJsZUFuZEJvYXJkKCk6IHZvaWQge1xuICAgIGNvbnN0IHRleExvYWRlciA9IG5ldyBUSFJFRS5UZXh0dXJlTG9hZGVyKCk7XG5cbiAgICAvLyAxLiBDYXJ2ZWQgSW5kaWFuIFJvc2V3b29kIC8gVGVhayBUYWJsZXRvcFxuICAgIGNvbnN0IHdvb2RUZXggPSB0ZXhMb2FkZXIubG9hZCgnYXNzZXRzL3RleHR1cmVzL3RhYmxlX3dvb2QucG5nJyk7XG4gICAgd29vZFRleC5jb2xvclNwYWNlID0gVEhSRUUuU1JHQkNvbG9yU3BhY2U7XG4gICAgd29vZFRleC53cmFwUyA9IFRIUkVFLlJlcGVhdFdyYXBwaW5nO1xuICAgIHdvb2RUZXgud3JhcFQgPSBUSFJFRS5SZXBlYXRXcmFwcGluZztcbiAgICB3b29kVGV4LnJlcGVhdC5zZXQoMywgMyk7XG4gICAgd29vZFRleC5hbmlzb3Ryb3B5ID0gNDtcblxuICAgIGNvbnN0IHRhYmxlR2VvID0gbmV3IFRIUkVFLlBsYW5lR2VvbWV0cnkoNTIsIDUyKTtcbiAgICBjb25zdCB0YWJsZU1hdCA9IG5ldyBUSFJFRS5NZXNoU3RhbmRhcmRNYXRlcmlhbCh7XG4gICAgICBtYXA6IHdvb2RUZXgsXG4gICAgICByb3VnaG5lc3M6IDAuNjIsXG4gICAgICBtZXRhbG5lc3M6IDAuMDgsXG4gICAgfSk7XG4gICAgY29uc3QgdGFibGUgPSBuZXcgVEhSRUUuTWVzaCh0YWJsZUdlbywgdGFibGVNYXQpO1xuICAgIHRhYmxlLnJvdGF0aW9uLnggPSAtTWF0aC5QSSAvIDI7XG4gICAgdGFibGUucG9zaXRpb24ueSA9IDA7XG4gICAgdGFibGUucmVjZWl2ZVNoYWRvdyA9IHRydWU7XG4gICAgdGhpcy5zY2VuZS5hZGQodGFibGUpO1xuXG4gICAgLy8gMi4gT3JuYXRlIDNEIFdvb2RlbiBUZW1wbGUgRnJhbWUgYXJvdW5kIHRoZSAxMzItc3F1YXJlIEJvYXJkXG4gICAgY29uc3QgZnJhbWVQYWQgPSAwLjU2O1xuICAgIGNvbnN0IGZyYW1lVyA9IEJPQVJEX1dPUkxEX1cgKyBmcmFtZVBhZCAqIDI7XG4gICAgY29uc3QgZnJhbWVIID0gQk9BUkRfV09STERfSCArIGZyYW1lUGFkICogMjtcblxuICAgIGNvbnN0IGZyYW1lTWF0ID0gbmV3IFRIUkVFLk1lc2hTdGFuZGFyZE1hdGVyaWFsKHtcbiAgICAgIGNvbG9yOiAweDQ1MjEwZSxcbiAgICAgIHJvdWdobmVzczogMC40MixcbiAgICAgIG1ldGFsbmVzczogMC4xNCxcbiAgICB9KTtcbiAgICBjb25zdCBicmFzc1RyaW1NYXQgPSBuZXcgVEhSRUUuTWVzaFN0YW5kYXJkTWF0ZXJpYWwoe1xuICAgICAgY29sb3I6IDB4ZGJhODQyLFxuICAgICAgcm91Z2huZXNzOiAwLjI4LFxuICAgICAgbWV0YWxuZXNzOiAwLjg2LFxuICAgIH0pO1xuXG4gICAgY29uc3QgYm9hcmRCYXNlID0gbmV3IFRIUkVFLk1lc2goXG4gICAgICBuZXcgVEhSRUUuQm94R2VvbWV0cnkoZnJhbWVXLCBCT0FSRF9TVVJGQUNFX1ksIGZyYW1lSCksXG4gICAgICBmcmFtZU1hdFxuICAgICk7XG4gICAgYm9hcmRCYXNlLnBvc2l0aW9uLnkgPSBCT0FSRF9TVVJGQUNFX1kgKiAwLjU7XG4gICAgYm9hcmRCYXNlLmNhc3RTaGFkb3cgPSB0cnVlO1xuICAgIGJvYXJkQmFzZS5yZWNlaXZlU2hhZG93ID0gdHJ1ZTtcbiAgICB0aGlzLnNjZW5lLmFkZChib2FyZEJhc2UpO1xuXG4gICAgLy8gUmFpc2VkIGJldmVsZWQgb3V0ZXIgYnJhc3MgdHJpbSBib3JkZXJcbiAgICBjb25zdCBib3JkZXJIID0gMC4wNztcbiAgICBjb25zdCBib3JkZXJUaGljayA9IDAuMTI7XG4gICAgY29uc3QgdG9wQmFyID0gbmV3IFRIUkVFLk1lc2gobmV3IFRIUkVFLkJveEdlb21ldHJ5KGZyYW1lVyArIDAuMDQsIGJvcmRlckgsIGJvcmRlclRoaWNrKSwgYnJhc3NUcmltTWF0KTtcbiAgICB0b3BCYXIucG9zaXRpb24uc2V0KDAsIEJPQVJEX1NVUkZBQ0VfWSArIGJvcmRlckggKiAwLjMsIC1mcmFtZUggKiAwLjUgKyBib3JkZXJUaGljayAqIDAuNSk7XG4gICAgdGhpcy5zY2VuZS5hZGQodG9wQmFyKTtcblxuICAgIGNvbnN0IGJvdEJhciA9IHRvcEJhci5jbG9uZSgpO1xuICAgIGJvdEJhci5wb3NpdGlvbi56ID0gZnJhbWVIICogMC41IC0gYm9yZGVyVGhpY2sgKiAwLjU7XG4gICAgdGhpcy5zY2VuZS5hZGQoYm90QmFyKTtcblxuICAgIGNvbnN0IGxlZnRCYXIgPSBuZXcgVEhSRUUuTWVzaChuZXcgVEhSRUUuQm94R2VvbWV0cnkoYm9yZGVyVGhpY2ssIGJvcmRlckgsIGZyYW1lSCksIGJyYXNzVHJpbU1hdCk7XG4gICAgbGVmdEJhci5wb3NpdGlvbi5zZXQoLWZyYW1lVyAqIDAuNSArIGJvcmRlclRoaWNrICogMC41LCBCT0FSRF9TVVJGQUNFX1kgKyBib3JkZXJIICogMC4zLCAwKTtcbiAgICB0aGlzLnNjZW5lLmFkZChsZWZ0QmFyKTtcblxuICAgIGNvbnN0IHJpZ2h0QmFyID0gbGVmdEJhci5jbG9uZSgpO1xuICAgIHJpZ2h0QmFyLnBvc2l0aW9uLnggPSBmcmFtZVcgKiAwLjUgLSBib3JkZXJUaGljayAqIDAuNTtcbiAgICB0aGlzLnNjZW5lLmFkZChyaWdodEJhcik7XG5cbiAgICAvLyBEZWNvcmF0aXZlIGJyYXNzIGNvcm5lciBtZWRhbGxpb25zXG4gICAgY29uc3QgY29ybmVyR2VvID0gbmV3IFRIUkVFLkN5bGluZGVyR2VvbWV0cnkoMC4yNCwgMC4yOCwgMC4xLCAxNik7XG4gICAgZm9yIChjb25zdCBzeCBvZiBbLTEsIDFdKSB7XG4gICAgICBmb3IgKGNvbnN0IHN6IG9mIFstMSwgMV0pIHtcbiAgICAgICAgY29uc3QgY29ybmVyID0gbmV3IFRIUkVFLk1lc2goY29ybmVyR2VvLCBicmFzc1RyaW1NYXQpO1xuICAgICAgICBjb3JuZXIucG9zaXRpb24uc2V0KHN4ICogKGZyYW1lVyAqIDAuNSAtIDAuMDYpLCBCT0FSRF9TVVJGQUNFX1kgKyAwLjA0LCBzeiAqIChmcmFtZUggKiAwLjUgLSAwLjA2KSk7XG4gICAgICAgIGNvcm5lci5jYXN0U2hhZG93ID0gdHJ1ZTtcbiAgICAgICAgdGhpcy5zY2VuZS5hZGQoY29ybmVyKTtcbiAgICAgIH1cbiAgICB9XG5cbiAgICAvLyAzLiBIaWdoLVJlc29sdXRpb24gVHJhZGl0aW9uYWwgUGFyYW1hcGFkaGFtIEJvYXJkIEFydHdvcmsgU3VyZmFjZVxuICAgIGNvbnN0IGJvYXJkVGV4ID0gdGV4TG9hZGVyLmxvYWQoJ2Fzc2V0cy90ZXh0dXJlcy9ib2FyZC5wbmcnKTtcbiAgICBib2FyZFRleC5jb2xvclNwYWNlID0gVEhSRUUuU1JHQkNvbG9yU3BhY2U7XG4gICAgYm9hcmRUZXguYW5pc290cm9weSA9IHRoaXMucmVuZGVyZXIuY2FwYWJpbGl0aWVzLmdldE1heEFuaXNvdHJvcHkoKTtcblxuICAgIGNvbnN0IGJvYXJkUGxhbmUgPSBuZXcgVEhSRUUuTWVzaChcbiAgICAgIG5ldyBUSFJFRS5QbGFuZUdlb21ldHJ5KEJPQVJEX1dPUkxEX1csIEJPQVJEX1dPUkxEX0gpLFxuICAgICAgbmV3IFRIUkVFLk1lc2hTdGFuZGFyZE1hdGVyaWFsKHtcbiAgICAgICAgbWFwOiBib2FyZFRleCxcbiAgICAgICAgcm91Z2huZXNzOiAwLjU1LFxuICAgICAgICBtZXRhbG5lc3M6IDAuMDQsXG4gICAgICB9KVxuICAgICk7XG4gICAgYm9hcmRQbGFuZS5yb3RhdGlvbi54ID0gLU1hdGguUEkgLyAyO1xuICAgIGJvYXJkUGxhbmUucG9zaXRpb24ueSA9IEJPQVJEX1NVUkZBQ0VfWSArIDAuMDAyO1xuICAgIGJvYXJkUGxhbmUucmVjZWl2ZVNoYWRvdyA9IHRydWU7XG4gICAgdGhpcy5zY2VuZS5hZGQoYm9hcmRQbGFuZSk7XG5cbiAgICAvLyA0LiBUd28gRmxhbmtpbmcgQnJhc3MgVGVtcGxlIERpeWEgTGFtcHMgb24gdGhlIFRhYmxldG9wIGZvciBXYXJtIEF0bW9zcGhlcmVcbiAgICB0aGlzLmJ1aWxkVGVtcGxlRGl5YSgtZnJhbWVXICogMC41IC0gMS4zNSwgLWZyYW1lSCAqIDAuMzQsIGJyYXNzVHJpbU1hdCk7XG4gICAgdGhpcy5idWlsZFRlbXBsZURpeWEoZnJhbWVXICogMC41ICsgMS4zNSwgLWZyYW1lSCAqIDAuMzQsIGJyYXNzVHJpbU1hdCk7XG4gIH1cblxuICBwcml2YXRlIGJ1aWxkVGVtcGxlRGl5YSh4OiBudW1iZXIsIHo6IG51bWJlciwgYnJhc3NNYXQ6IFRIUkVFLk1hdGVyaWFsKTogdm9pZCB7XG4gICAgY29uc3QgZyA9IG5ldyBUSFJFRS5Hcm91cCgpO1xuICAgIGcucG9zaXRpb24uc2V0KHgsIDAsIHopO1xuXG4gICAgY29uc3QgYmFzZSA9IG5ldyBUSFJFRS5NZXNoKG5ldyBUSFJFRS5DeWxpbmRlckdlb21ldHJ5KDAuMzIsIDAuNDQsIDAuMTYsIDIwKSwgYnJhc3NNYXQpO1xuICAgIGJhc2UucG9zaXRpb24ueSA9IDAuMDg7XG4gICAgYmFzZS5jYXN0U2hhZG93ID0gdHJ1ZTtcbiAgICBnLmFkZChiYXNlKTtcblxuICAgIGNvbnN0IGJvd2wgPSBuZXcgVEhSRUUuTWVzaChuZXcgVEhSRUUuQ3lsaW5kZXJHZW9tZXRyeSgwLjU0LCAwLjI4LCAwLjI0LCAyMCksIGJyYXNzTWF0KTtcbiAgICBib3dsLnBvc2l0aW9uLnkgPSAwLjI4O1xuICAgIGJvd2wuY2FzdFNoYWRvdyA9IHRydWU7XG4gICAgZy5hZGQoYm93bCk7XG5cbiAgICBjb25zdCBmbGFtZSA9IG5ldyBUSFJFRS5NZXNoKFxuICAgICAgbmV3IFRIUkVFLkNvbmVHZW9tZXRyeSgwLjExLCAwLjMyLCAxMCksXG4gICAgICBuZXcgVEhSRUUuTWVzaEJhc2ljTWF0ZXJpYWwoeyBjb2xvcjogMHhmZmQyNWEgfSlcbiAgICApO1xuICAgIGZsYW1lLnBvc2l0aW9uLnNldCgwLCAwLjUyLCAwLjE0KTtcbiAgICBnLmFkZChmbGFtZSk7XG5cbiAgICBjb25zdCBsaWdodCA9IG5ldyBUSFJFRS5Qb2ludExpZ2h0KDB4ZmZhNzNiLCA2LjUsIDkuNSwgMik7XG4gICAgbGlnaHQucG9zaXRpb24uc2V0KDAsIDAuODUsIDAuMTQpO1xuICAgIGcuYWRkKGxpZ2h0KTtcbiAgICB0aGlzLmRpeWFMaWdodHMucHVzaChsaWdodCk7XG5cbiAgICB0aGlzLnNjZW5lLmFkZChnKTtcbiAgfVxuXG4gIHB1YmxpYyB0cmlnZ2VyVmljdG9yeVBhcnRpY2xlcygpOiB2b2lkIHtcbiAgICBpZiAodGhpcy5jb25mZXR0aUdyb3VwKSB7XG4gICAgICB0aGlzLnNjZW5lLnJlbW92ZSh0aGlzLmNvbmZldHRpR3JvdXApO1xuICAgIH1cbiAgICBjb25zdCBncm91cCA9IG5ldyBUSFJFRS5Hcm91cCgpO1xuICAgIGNvbnN0IGNvbG9ycyA9IFsweGZmZDg1OSwgMHhmZjZiNGEsIDB4NmVmMDljLCAweDdhYjhmZiwgMHhmZmYzYzRdO1xuICAgIGNvbnN0IGdlbyA9IG5ldyBUSFJFRS5PY3RhaGVkcm9uR2VvbWV0cnkoMC4xMSwgMCk7XG4gICAgdGhpcy5jb25mZXR0aVZlbG9jaXRpZXMgPSBbXTtcblxuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgNjU7IGkrKykge1xuICAgICAgY29uc3QgbWF0ID0gbmV3IFRIUkVFLk1lc2hTdGFuZGFyZE1hdGVyaWFsKHtcbiAgICAgICAgY29sb3I6IGNvbG9yc1tpICUgY29sb3JzLmxlbmd0aF0sXG4gICAgICAgIGVtaXNzaXZlOiBjb2xvcnNbaSAlIGNvbG9ycy5sZW5ndGhdLFxuICAgICAgICBlbWlzc2l2ZUludGVuc2l0eTogMC40NSxcbiAgICAgICAgcm91Z2huZXNzOiAwLjI1LFxuICAgICAgICBtZXRhbG5lc3M6IDAuNixcbiAgICAgIH0pO1xuICAgICAgY29uc3QgbSA9IG5ldyBUSFJFRS5NZXNoKGdlbywgbWF0KTtcbiAgICAgIG0ucG9zaXRpb24uc2V0KFxuICAgICAgICAoTWF0aC5yYW5kb20oKSAtIDAuNSkgKiA5LjUsXG4gICAgICAgIDQuNSArIE1hdGgucmFuZG9tKCkgKiA1LjAsXG4gICAgICAgIChNYXRoLnJhbmRvbSgpIC0gMC41KSAqIDEwLjVcbiAgICAgICk7XG4gICAgICBncm91cC5hZGQobSk7XG4gICAgICB0aGlzLmNvbmZldHRpVmVsb2NpdGllcy5wdXNoKFxuICAgICAgICBuZXcgVEhSRUUuVmVjdG9yMygoTWF0aC5yYW5kb20oKSAtIDAuNSkgKiAxLjQsIC0xLjUgLSBNYXRoLnJhbmRvbSgpICogMS41LCAoTWF0aC5yYW5kb20oKSAtIDAuNSkgKiAxLjQpXG4gICAgICApO1xuICAgIH1cbiAgICB0aGlzLmNvbmZldHRpR3JvdXAgPSBncm91cDtcbiAgICB0aGlzLnNjZW5lLmFkZChncm91cCk7XG4gIH1cblxuICBwdWJsaWMgY2xlYXJWaWN0b3J5UGFydGljbGVzKCk6IHZvaWQge1xuICAgIGlmICh0aGlzLmNvbmZldHRpR3JvdXApIHtcbiAgICAgIHRoaXMuc2NlbmUucmVtb3ZlKHRoaXMuY29uZmV0dGlHcm91cCk7XG4gICAgICB0aGlzLmNvbmZldHRpR3JvdXAgPSBudWxsO1xuICAgICAgdGhpcy5jb25mZXR0aVZlbG9jaXRpZXMgPSBbXTtcbiAgICB9XG4gIH1cblxuICBwdWJsaWMgcmVzZXRWaWV3KCk6IHZvaWQge1xuICAgIGNvbnN0IGFzcGVjdCA9IHRoaXMuY2FtZXJhLmFzcGVjdCB8fCAxLjM7XG4gICAgLy8gQXV0b21hdGljYWxseSBwdWxsIGJhY2sgb24gbmFycm93ZXIgdmlld3BvcnRzIHNvIHRoZSBmdWxsIDEzMi1zcXVhcmUgYm9hcmQgJiB3YWl0aW5nIHJhaWwgZml0IGNsZWFubHlcbiAgICBjb25zdCBkaXN0U2NhbGUgPSBhc3BlY3QgPCAxLjA1ID8gMS4yNCA6IGFzcGVjdCA8IDEuMjUgPyAxLjEyIDogMS4wO1xuICAgIHRoaXMuZGVmYXVsdFRhcmdldC5zZXQoMCwgMC4yLCAwLjU1KTtcbiAgICB0aGlzLmRlZmF1bHRDYW1Qb3Muc2V0KDAsIDE3LjUgKiBkaXN0U2NhbGUsIDkuMiAqIGRpc3RTY2FsZSk7XG4gICAgdGhpcy5jYW1lcmEucG9zaXRpb24uY29weSh0aGlzLmRlZmF1bHRDYW1Qb3MpO1xuICAgIHRoaXMuY29udHJvbHMudGFyZ2V0LmNvcHkodGhpcy5kZWZhdWx0VGFyZ2V0KTtcbiAgICB0aGlzLmNvbnRyb2xzLnVwZGF0ZSgpO1xuICB9XG5cbiAgLyoqXG4gICAqIFpvb20gbW9kZSAodGhlIDJEIGdhbWUncyBcdUQ4M0RcdUREMEQgYnV0dG9uKTogdGhlIGNhbWVyYSBtb3ZlcyBpbiBjbG9zZSBhbmQga2VlcHMgZm9sbG93aW5nIHRoZSBjb2luIHRoYXRcbiAgICogaXMgbW92aW5nLCBvciB0aGUgY29pbiB3aG9zZSB0dXJuIGl0IGlzLiBUdXJuaW5nIGl0IG9mZiBnb2VzIGJhY2sgdG8gdGhlIHdob2xlLWJvYXJkIHZpZXcuXG4gICAqL1xuICBwdWJsaWMgc2V0Rm9sbG93KG9uOiBib29sZWFuLCBmb2N1cz86IFRIUkVFLlZlY3RvcjMpOiB2b2lkIHtcbiAgICB0aGlzLmZvbGxvd09uID0gb247XG4gICAgaWYgKG9uKSB7XG4gICAgICBjb25zdCBmID0gZm9jdXMgPz8gdGhpcy5jb250cm9scy50YXJnZXQuY2xvbmUoKTtcbiAgICAgIHRoaXMuZm9sbG93Rm9jdXMgPSBmLmNsb25lKCk7XG4gICAgICBjb25zdCBvZmZzZXQgPSBuZXcgVEhSRUUuVmVjdG9yMygwLCA3LjIsIDQuNik7XG4gICAgICB0aGlzLmNvbnRyb2xzLnRhcmdldC5jb3B5KGYpO1xuICAgICAgdGhpcy5jYW1lcmEucG9zaXRpb24uY29weShmKS5hZGQob2Zmc2V0KTtcbiAgICAgIHRoaXMuY29udHJvbHMudXBkYXRlKCk7XG4gICAgfSBlbHNlIHtcbiAgICAgIHRoaXMuZm9sbG93Rm9jdXMgPSBudWxsO1xuICAgICAgdGhpcy5yZXNldFZpZXcoKTtcbiAgICB9XG4gIH1cblxuICBwdWJsaWMgaXNGb2xsb3dpbmcoKTogYm9vbGVhbiB7XG4gICAgcmV0dXJuIHRoaXMuZm9sbG93T247XG4gIH1cblxuICAvKiogVGhlIHBvaW50IHRoZSB6b29tZWQgY2FtZXJhIHNob3VsZCBrZWVwIGluIHZpZXcuICovXG4gIHB1YmxpYyBzZXRGb2N1cyhwOiBUSFJFRS5WZWN0b3IzKTogdm9pZCB7XG4gICAgaWYgKCF0aGlzLmZvbGxvd09uKSByZXR1cm47XG4gICAgaWYgKCF0aGlzLmZvbGxvd0ZvY3VzKSB0aGlzLmZvbGxvd0ZvY3VzID0gbmV3IFRIUkVFLlZlY3RvcjMoKTtcbiAgICB0aGlzLmZvbGxvd0ZvY3VzLnNldChcbiAgICAgIFRIUkVFLk1hdGhVdGlscy5jbGFtcChwLngsIC01LjUsIDUuNSksXG4gICAgICBUSFJFRS5NYXRoVXRpbHMuY2xhbXAocC55LCAwLjAsIDEuNSksXG4gICAgICBUSFJFRS5NYXRoVXRpbHMuY2xhbXAocC56LCAtNi41LCA3LjgpXG4gICAgKTtcbiAgfVxuXG4gIHB1YmxpYyByZXNpemUoKTogdm9pZCB7XG4gICAgY29uc3QgcGFyZW50ID0gdGhpcy5jYW52YXMucGFyZW50RWxlbWVudDtcbiAgICBpZiAoIXBhcmVudCkgcmV0dXJuO1xuICAgIGNvbnN0IHcgPSBNYXRoLm1heCgyMDAsIHBhcmVudC5jbGllbnRXaWR0aCk7XG4gICAgY29uc3QgaCA9IE1hdGgubWF4KDIwMCwgcGFyZW50LmNsaWVudEhlaWdodCk7XG4gICAgdGhpcy5jYW1lcmEuYXNwZWN0ID0gdyAvIGg7XG4gICAgdGhpcy5jYW1lcmEudXBkYXRlUHJvamVjdGlvbk1hdHJpeCgpO1xuICAgIHRoaXMucmVuZGVyZXIuc2V0U2l6ZSh3LCBoLCBmYWxzZSk7XG4gIH1cblxuICBwdWJsaWMgdXBkYXRlKGR0OiBudW1iZXIpOiB2b2lkIHtcbiAgICB0aGlzLmVsYXBzZWQgKz0gZHQ7XG5cbiAgICAvLyBHZW50bGUgZmxpY2tlciBvbiB0ZW1wbGUgZGl5YSBsYW1wc1xuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgdGhpcy5kaXlhTGlnaHRzLmxlbmd0aDsgaSsrKSB7XG4gICAgICB0aGlzLmRpeWFMaWdodHNbaV0uaW50ZW5zaXR5ID0gNi4yICsgTWF0aC5zaW4odGhpcy5lbGFwc2VkICogNy41ICsgaSAqIDIuMSkgKiAwLjk7XG4gICAgfVxuXG4gICAgdGhpcy5zbmFrZXMudXBkYXRlSWRsZSh0aGlzLmVsYXBzZWQpO1xuICAgIHRoaXMuY29pbnMudXBkYXRlSWRsZSh0aGlzLmVsYXBzZWQpO1xuXG4gICAgaWYgKHRoaXMuY29uZmV0dGlHcm91cCkge1xuICAgICAgZm9yIChsZXQgaSA9IDA7IGkgPCB0aGlzLmNvbmZldHRpR3JvdXAuY2hpbGRyZW4ubGVuZ3RoOyBpKyspIHtcbiAgICAgICAgY29uc3QgcCA9IHRoaXMuY29uZmV0dGlHcm91cC5jaGlsZHJlbltpXTtcbiAgICAgICAgY29uc3QgdiA9IHRoaXMuY29uZmV0dGlWZWxvY2l0aWVzW2ldO1xuICAgICAgICBwLnBvc2l0aW9uLmFkZFNjYWxlZFZlY3Rvcih2LCBkdCk7XG4gICAgICAgIHAucm90YXRpb24ueCArPSBkdCAqIDMuNTtcbiAgICAgICAgcC5yb3RhdGlvbi55ICs9IGR0ICogMi43O1xuICAgICAgICBpZiAocC5wb3NpdGlvbi55IDwgQk9BUkRfU1VSRkFDRV9ZICsgMC4xKSB7XG4gICAgICAgICAgcC5wb3NpdGlvbi55ID0gNy41ICsgTWF0aC5yYW5kb20oKSAqIDIuNTtcbiAgICAgICAgfVxuICAgICAgfVxuICAgIH1cblxuICAgIC8vIFpvb20gbW9kZTogZ2xpZGUgdGhlIGNhbWVyYSAoa2VlcGluZyB0aGUgcGxheWVyJ3Mgb3duIGFuZ2xlIGFuZCBkaXN0YW5jZSkgdG93YXJkcyB0aGUgY29pbiBpbiBmb2N1c1xuICAgIGlmICh0aGlzLmZvbGxvd09uICYmIHRoaXMuZm9sbG93Rm9jdXMpIHtcbiAgICAgIGNvbnN0IGsgPSAxIC0gTWF0aC5leHAoLWR0ICogMy4yKTtcbiAgICAgIGNvbnN0IGRlbHRhID0gdGhpcy5mb2xsb3dGb2N1cy5jbG9uZSgpLnN1Yih0aGlzLmNvbnRyb2xzLnRhcmdldCkubXVsdGlwbHlTY2FsYXIoayk7XG4gICAgICB0aGlzLmNvbnRyb2xzLnRhcmdldC5hZGQoZGVsdGEpO1xuICAgICAgdGhpcy5jYW1lcmEucG9zaXRpb24uYWRkKGRlbHRhKTtcbiAgICB9XG5cbiAgICAvLyBDbGFtcCBPcmJpdENvbnRyb2xzIHRhcmdldCBvdmVyIHRoZSBib2FyZCBhcmVhXG4gICAgdGhpcy5jb250cm9scy50YXJnZXQueCA9IFRIUkVFLk1hdGhVdGlscy5jbGFtcCh0aGlzLmNvbnRyb2xzLnRhcmdldC54LCAtNS41LCA1LjUpO1xuICAgIHRoaXMuY29udHJvbHMudGFyZ2V0LnogPSBUSFJFRS5NYXRoVXRpbHMuY2xhbXAodGhpcy5jb250cm9scy50YXJnZXQueiwgLTYuNSwgNy44KTtcbiAgICB0aGlzLmNvbnRyb2xzLnRhcmdldC55ID0gVEhSRUUuTWF0aFV0aWxzLmNsYW1wKHRoaXMuY29udHJvbHMudGFyZ2V0LnksIDAuMCwgMS41KTtcbiAgICB0aGlzLmNvbnRyb2xzLnVwZGF0ZSgpO1xuXG4gICAgdGhpcy5yZW5kZXJlci5yZW5kZXIodGhpcy5zY2VuZSwgdGhpcy5jYW1lcmEpO1xuICB9XG59XG4iLCAiaW1wb3J0ICogYXMgVEhSRUUgZnJvbSAndGhyZWUnO1xuaW1wb3J0IHsgUm9vbUVudmlyb25tZW50IH0gZnJvbSAndGhyZWUvYWRkb25zL2Vudmlyb25tZW50cy9Sb29tRW52aXJvbm1lbnQuanMnO1xuaW1wb3J0IHsgR0xURkxvYWRlciB9IGZyb20gJ3RocmVlL2FkZG9ucy9sb2FkZXJzL0dMVEZMb2FkZXIuanMnO1xuaW1wb3J0IHtcbiAgQk9BUkRfU1VSRkFDRV9ZLFxuICBnZXRNdWx0aUNvaW5PZmZzZXQsXG4gIGdldFNxdWFyZVdvcmxkUG9zLFxuICBnZXRXYWl0aW5nV29ybGRQb3MsXG59IGZyb20gJy4uL2JvYXJkRGF0YSc7XG5pbXBvcnQgeyBQbGF5ZXJTdGF0ZSB9IGZyb20gJy4uL3R5cGVzJztcblxuZXhwb3J0IGludGVyZmFjZSBDb2luVmlzdWFsIHtcbiAgcGxheWVySW5kZXg6IG51bWJlcjtcbiAgcm9vdDogVEhSRUUuR3JvdXA7XG4gIG1vZGVsOiBUSFJFRS5PYmplY3QzRDtcbiAgaGFsb1Jpbmc6IFRIUkVFLk1lc2g7XG4gIGJhc2VTY2FsZTogbnVtYmVyO1xufVxuXG5leHBvcnQgY2xhc3MgQ29pbnMzRE1hbmFnZXIge1xuICBwdWJsaWMgcmVhZG9ubHkgZ3JvdXAgPSBuZXcgVEhSRUUuR3JvdXAoKTtcbiAgcHJpdmF0ZSB0ZW1wbGF0ZVNjZW5lOiBUSFJFRS5PYmplY3QzRCB8IG51bGwgPSBudWxsO1xuICBwcml2YXRlIGNvaW5zOiBDb2luVmlzdWFsW10gPSBbXTtcbiAgcHJpdmF0ZSBhY3RpdmVQbGF5ZXJJbmRleCA9IDA7XG5cbiAgY29uc3RydWN0b3IoKSB7XG4gICAgdGhpcy5ncm91cC5uYW1lID0gJ1BsYXllckNvaW5zM0QnO1xuICB9XG5cbiAgcHVibGljIGFzeW5jIGxvYWRNb2RlbCgpOiBQcm9taXNlPHZvaWQ+IHtcbiAgICBjb25zdCBsb2FkZXIgPSBuZXcgR0xURkxvYWRlcigpO1xuICAgIHRyeSB7XG4gICAgICBjb25zdCBnbHRmID0gYXdhaXQgbG9hZGVyLmxvYWRBc3luYygnYXNzZXRzL21vZGVscy9jb2luLmdsYicpO1xuICAgICAgdGhpcy50ZW1wbGF0ZVNjZW5lID0gZ2x0Zi5zY2VuZTtcbiAgICB9IGNhdGNoIHtcbiAgICAgIHRoaXMudGVtcGxhdGVTY2VuZSA9IHRoaXMuY3JlYXRlRmFsbGJhY2tDb2luKCk7XG4gICAgfVxuICB9XG5cbiAgcHJpdmF0ZSBjcmVhdGVGYWxsYmFja0NvaW4oKTogVEhSRUUuR3JvdXAge1xuICAgIGNvbnN0IGcgPSBuZXcgVEhSRUUuR3JvdXAoKTtcbiAgICBjb25zdCBiYXNlID0gbmV3IFRIUkVFLk1lc2goXG4gICAgICBuZXcgVEhSRUUuQ3lsaW5kZXJHZW9tZXRyeSgwLjQ1LCAwLjUsIDAuMjIsIDI0KSxcbiAgICAgIG5ldyBUSFJFRS5NZXNoU3RhbmRhcmRNYXRlcmlhbCh7IGNvbG9yOiAweGQ0YTIzYywgbWV0YWxuZXNzOiAwLjg1LCByb3VnaG5lc3M6IDAuMjUgfSlcbiAgICApO1xuICAgIGJhc2UucG9zaXRpb24ueSA9IDAuMTE7XG4gICAgZy5hZGQoYmFzZSk7XG5cbiAgICBjb25zdCBib2R5ID0gbmV3IFRIUkVFLk1lc2goXG4gICAgICBuZXcgVEhSRUUuQ3lsaW5kZXJHZW9tZXRyeSgwLjE4LCAwLjQyLCAwLjY1LCAyNCksXG4gICAgICBuZXcgVEhSRUUuTWVzaFN0YW5kYXJkTWF0ZXJpYWwoeyBuYW1lOiAnQ29pbkpld2VsJywgY29sb3I6IDB4ZmZmZmZmLCBtZXRhbG5lc3M6IDAuMjUsIHJvdWdobmVzczogMC4xNSB9KVxuICAgICk7XG4gICAgYm9keS5wb3NpdGlvbi55ID0gMC41MjtcbiAgICBnLmFkZChib2R5KTtcblxuICAgIGNvbnN0IHRvcCA9IG5ldyBUSFJFRS5NZXNoKFxuICAgICAgbmV3IFRIUkVFLlNwaGVyZUdlb21ldHJ5KDAuMjIsIDIwLCAxNiksXG4gICAgICBuZXcgVEhSRUUuTWVzaFN0YW5kYXJkTWF0ZXJpYWwoeyBuYW1lOiAnQ29pbkpld2VsJywgY29sb3I6IDB4ZmZmZmZmLCBtZXRhbG5lc3M6IDAuMjUsIHJvdWdobmVzczogMC4xNSB9KVxuICAgICk7XG4gICAgdG9wLnBvc2l0aW9uLnkgPSAxLjA7XG4gICAgZy5hZGQodG9wKTtcbiAgICByZXR1cm4gZztcbiAgfVxuXG4gIHB1YmxpYyByZWJ1aWxkRm9yUGxheWVycyhwbGF5ZXJzOiBQbGF5ZXJTdGF0ZVtdKTogdm9pZCB7XG4gICAgLy8gQ2xlYXIgcHJldmlvdXMgY29pbnNcbiAgICB3aGlsZSAodGhpcy5ncm91cC5jaGlsZHJlbi5sZW5ndGggPiAwKSB7XG4gICAgICB0aGlzLmdyb3VwLnJlbW92ZSh0aGlzLmdyb3VwLmNoaWxkcmVuWzBdKTtcbiAgICB9XG4gICAgdGhpcy5jb2lucyA9IFtdO1xuICAgIHRoaXMuc2hvdHMuY2xlYXIoKTtcblxuICAgIGNvbnN0IHNvdXJjZSA9IHRoaXMudGVtcGxhdGVTY2VuZSA/PyB0aGlzLmNyZWF0ZUZhbGxiYWNrQ29pbigpO1xuICAgIGNvbnN0IGNvaW5TY2FsZSA9IDAuNTQ7XG5cbiAgICBmb3IgKGNvbnN0IHAgb2YgcGxheWVycykge1xuICAgICAgY29uc3Qgcm9vdCA9IG5ldyBUSFJFRS5Hcm91cCgpO1xuICAgICAgcm9vdC5uYW1lID0gYENvaW5fJHtwLmNvbmZpZy5uYW1lfWA7XG5cbiAgICAgIGNvbnN0IG1vZGVsID0gc291cmNlLmNsb25lKHRydWUpO1xuICAgICAgbW9kZWwuc2NhbGUuc2V0U2NhbGFyKGNvaW5TY2FsZSk7XG5cbiAgICAgIGNvbnN0IGpld2VsTWF0ID0gbmV3IFRIUkVFLk1lc2hQaHlzaWNhbE1hdGVyaWFsKHtcbiAgICAgICAgY29sb3I6IG5ldyBUSFJFRS5Db2xvcihwLmNvbmZpZy5wYWxldHRlLmhleCksXG4gICAgICAgIGVtaXNzaXZlOiBuZXcgVEhSRUUuQ29sb3IocC5jb25maWcucGFsZXR0ZS5lbWlzc2l2ZUhleCksXG4gICAgICAgIGVtaXNzaXZlSW50ZW5zaXR5OiAwLjI4LFxuICAgICAgICBtZXRhbG5lc3M6IDAuMjIsXG4gICAgICAgIHJvdWdobmVzczogMC4xNCxcbiAgICAgICAgY2xlYXJjb2F0OiAwLjg1LFxuICAgICAgICBjbGVhcmNvYXRSb3VnaG5lc3M6IDAuMTIsXG4gICAgICB9KTtcblxuICAgICAgY29uc3QgYnJhc3NNYXQgPSBuZXcgVEhSRUUuTWVzaFN0YW5kYXJkTWF0ZXJpYWwoe1xuICAgICAgICBjb2xvcjogMHhlMGIyNDgsXG4gICAgICAgIG1ldGFsbmVzczogMC44OCxcbiAgICAgICAgcm91Z2huZXNzOiAwLjI2LFxuICAgICAgfSk7XG5cbiAgICAgIG1vZGVsLnRyYXZlcnNlKChvYmopID0+IHtcbiAgICAgICAgaWYgKChvYmogYXMgVEhSRUUuTWVzaCkuaXNNZXNoKSB7XG4gICAgICAgICAgY29uc3QgbWVzaCA9IG9iaiBhcyBUSFJFRS5NZXNoO1xuICAgICAgICAgIG1lc2guY2FzdFNoYWRvdyA9IHRydWU7XG4gICAgICAgICAgbWVzaC5yZWNlaXZlU2hhZG93ID0gdHJ1ZTtcbiAgICAgICAgICBjb25zdCBvcmlnTmFtZSA9IChtZXNoLm1hdGVyaWFsIGFzIFRIUkVFLk1hdGVyaWFsKT8ubmFtZSB8fCAnJztcbiAgICAgICAgICBpZiAob3JpZ05hbWUuaW5jbHVkZXMoJ0pld2VsJykgfHwgbWVzaC5uYW1lLmluY2x1ZGVzKCdCb2R5JykgfHwgbWVzaC5uYW1lLmluY2x1ZGVzKCdGaW5pYWwnKSkge1xuICAgICAgICAgICAgbWVzaC5tYXRlcmlhbCA9IGpld2VsTWF0O1xuICAgICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgICBtZXNoLm1hdGVyaWFsID0gYnJhc3NNYXQ7XG4gICAgICAgICAgfVxuICAgICAgICB9XG4gICAgICB9KTtcblxuICAgICAgcm9vdC5hZGQobW9kZWwpO1xuXG4gICAgICAvLyBTdWJ0bGUgZ2xvd2luZyBnb2xkZW4gaGFsbyByaW5nIHVuZGVyIGFjdGl2ZSBwbGF5ZXIncyBjb2luXG4gICAgICBjb25zdCBoYWxvR2VvID0gbmV3IFRIUkVFLlJpbmdHZW9tZXRyeSgwLjI4LCAwLjM4LCAyOCk7XG4gICAgICBoYWxvR2VvLnJvdGF0ZVgoLU1hdGguUEkgLyAyKTtcbiAgICAgIGNvbnN0IGhhbG9NYXQgPSBuZXcgVEhSRUUuTWVzaEJhc2ljTWF0ZXJpYWwoe1xuICAgICAgICBjb2xvcjogMHhmZmQ3NmIsXG4gICAgICAgIHRyYW5zcGFyZW50OiB0cnVlLFxuICAgICAgICBvcGFjaXR5OiAwLjg1LFxuICAgICAgICBzaWRlOiBUSFJFRS5Eb3VibGVTaWRlLFxuICAgICAgfSk7XG4gICAgICBjb25zdCBoYWxvUmluZyA9IG5ldyBUSFJFRS5NZXNoKGhhbG9HZW8sIGhhbG9NYXQpO1xuICAgICAgaGFsb1JpbmcucG9zaXRpb24ueSA9IDAuMDI7XG4gICAgICBoYWxvUmluZy52aXNpYmxlID0gZmFsc2U7XG4gICAgICByb290LmFkZChoYWxvUmluZyk7XG5cbiAgICAgIHRoaXMuZ3JvdXAuYWRkKHJvb3QpO1xuICAgICAgdGhpcy5jb2lucy5wdXNoKHtcbiAgICAgICAgcGxheWVySW5kZXg6IHAuaW5kZXgsXG4gICAgICAgIHJvb3QsXG4gICAgICAgIG1vZGVsLFxuICAgICAgICBoYWxvUmluZyxcbiAgICAgICAgYmFzZVNjYWxlOiBjb2luU2NhbGUsXG4gICAgICB9KTtcbiAgICB9XG5cbiAgICB0aGlzLmxheW91dEFsbFJlc3RpbmcocGxheWVycyk7XG4gIH1cblxuICBwcml2YXRlIHNob3RSZW5kZXJlcjogVEhSRUUuV2ViR0xSZW5kZXJlciB8IG51bGwgPSBudWxsO1xuICBwcml2YXRlIHNob3RzID0gbmV3IE1hcDxudW1iZXIsIHN0cmluZz4oKTtcblxuICAvKiogQSBwaWN0dXJlIG9mIGEgcGxheWVyJ3Mgb3duIDNEIHBhd24gKGZvciB0aGUgY2VsZWJyYXRpb24gY2FyZCkuIE1hZGUgb25jZSBwZXIgcGF3biwgdGhlbiByZXVzZWQuICovXG4gIHB1YmxpYyBzbmFwc2hvdChwbGF5ZXJJbmRleDogbnVtYmVyKTogc3RyaW5nIHtcbiAgICBjb25zdCBjb2luID0gdGhpcy5nZXRDb2luKHBsYXllckluZGV4KTtcbiAgICBpZiAoIWNvaW4pIHJldHVybiAnJztcbiAgICBjb25zdCBrZXkgPSBwbGF5ZXJJbmRleDtcbiAgICBjb25zdCBjYWNoZWQgPSB0aGlzLnNob3RzLmdldChrZXkpO1xuICAgIGlmIChjYWNoZWQpIHJldHVybiBjYWNoZWQ7XG4gICAgdHJ5IHtcbiAgICAgIGlmICghdGhpcy5zaG90UmVuZGVyZXIpIHtcbiAgICAgICAgdGhpcy5zaG90UmVuZGVyZXIgPSBuZXcgVEhSRUUuV2ViR0xSZW5kZXJlcih7IGFscGhhOiB0cnVlLCBhbnRpYWxpYXM6IHRydWUsIHByZXNlcnZlRHJhd2luZ0J1ZmZlcjogdHJ1ZSB9KTtcbiAgICAgICAgdGhpcy5zaG90UmVuZGVyZXIuc2V0UGl4ZWxSYXRpbygxKTtcbiAgICAgICAgdGhpcy5zaG90UmVuZGVyZXIuc2V0U2l6ZSgzMjAsIDQwMCwgZmFsc2UpO1xuICAgICAgICB0aGlzLnNob3RSZW5kZXJlci5vdXRwdXRDb2xvclNwYWNlID0gVEhSRUUuU1JHQkNvbG9yU3BhY2U7XG4gICAgICAgIHRoaXMuc2hvdFJlbmRlcmVyLnRvbmVNYXBwaW5nID0gVEhSRUUuQUNFU0ZpbG1pY1RvbmVNYXBwaW5nO1xuICAgICAgICB0aGlzLnNob3RSZW5kZXJlci50b25lTWFwcGluZ0V4cG9zdXJlID0gMS4xNTtcbiAgICAgIH1cbiAgICAgIGNvbnN0IHIgPSB0aGlzLnNob3RSZW5kZXJlcjtcbiAgICAgIGNvbnN0IHNjZW5lID0gbmV3IFRIUkVFLlNjZW5lKCk7XG4gICAgICBjb25zdCBwbXJlbSA9IG5ldyBUSFJFRS5QTVJFTUdlbmVyYXRvcihyKTtcbiAgICAgIGNvbnN0IGVudiA9IHBtcmVtLmZyb21TY2VuZShuZXcgUm9vbUVudmlyb25tZW50KCksIDAuMDQpLnRleHR1cmU7XG4gICAgICBzY2VuZS5lbnZpcm9ubWVudCA9IGVudjtcbiAgICAgIHNjZW5lLmFkZChuZXcgVEhSRUUuSGVtaXNwaGVyZUxpZ2h0KDB4ZmZmNWRlLCAweDNiMjIxMiwgMS4zKSk7XG4gICAgICBjb25zdCBrZXkxID0gbmV3IFRIUkVFLkRpcmVjdGlvbmFsTGlnaHQoMHhmZmYwY2YsIDIuMik7XG4gICAgICBrZXkxLnBvc2l0aW9uLnNldCgyLCA0LCAzKTtcbiAgICAgIHNjZW5lLmFkZChrZXkxKTtcbiAgICAgIGNvbnN0IHJpbSA9IG5ldyBUSFJFRS5EaXJlY3Rpb25hbExpZ2h0KDB4ZmZjYjc4LCAxLjApO1xuICAgICAgcmltLnBvc2l0aW9uLnNldCgtMywgMiwgLTIpO1xuICAgICAgc2NlbmUuYWRkKHJpbSk7XG4gICAgICBjb25zdCBtb2RlbCA9IGNvaW4ubW9kZWwuY2xvbmUodHJ1ZSk7XG4gICAgICBtb2RlbC5wb3NpdGlvbi5zZXQoMCwgMCwgMCk7XG4gICAgICBtb2RlbC5yb3RhdGlvbi5zZXQoMCwgMC41LCAwKTtcbiAgICAgIG1vZGVsLnNjYWxlLnNldFNjYWxhcigxKTtcbiAgICAgIHNjZW5lLmFkZChtb2RlbCk7XG4gICAgICBjb25zdCBib3ggPSBuZXcgVEhSRUUuQm94MygpLnNldEZyb21PYmplY3QobW9kZWwpO1xuICAgICAgY29uc3Qgc2l6ZSA9IGJveC5nZXRTaXplKG5ldyBUSFJFRS5WZWN0b3IzKCkpO1xuICAgICAgY29uc3QgY2VudHJlID0gYm94LmdldENlbnRlcihuZXcgVEhSRUUuVmVjdG9yMygpKTtcbiAgICAgIGNvbnN0IGNhbSA9IG5ldyBUSFJFRS5QZXJzcGVjdGl2ZUNhbWVyYSgzMCwgMzIwIC8gNDAwLCAwLjAxLCAxMDApO1xuICAgICAgY29uc3QgZGlzdCA9IChNYXRoLm1heChzaXplLnksIHNpemUueCAqIDEuMjUpIC8gMiAvIE1hdGgudGFuKCgzMCAqIE1hdGguUEkpIC8gMzYwKSkgKiAxLjA7XG4gICAgICBjYW0ucG9zaXRpb24uc2V0KGNlbnRyZS54LCBjZW50cmUueSArIHNpemUueSAqIDAuMTgsIGNlbnRyZS56ICsgZGlzdCk7XG4gICAgICBjYW0ubG9va0F0KGNlbnRyZSk7XG4gICAgICByLnNldENsZWFyQ29sb3IoMHgwMDAwMDAsIDApO1xuICAgICAgci5yZW5kZXIoc2NlbmUsIGNhbSk7XG4gICAgICBjb25zdCB1cmwgPSByLmRvbUVsZW1lbnQudG9EYXRhVVJMKCdpbWFnZS9wbmcnKTtcbiAgICAgIGVudi5kaXNwb3NlKCk7XG4gICAgICBwbXJlbS5kaXNwb3NlKCk7XG4gICAgICB0aGlzLnNob3RzLnNldChrZXksIHVybCk7XG4gICAgICByZXR1cm4gdXJsO1xuICAgIH0gY2F0Y2gge1xuICAgICAgcmV0dXJuICcnO1xuICAgIH1cbiAgfVxuXG4gIHB1YmxpYyBzZXRBY3RpdmVQbGF5ZXIoaW5kZXg6IG51bWJlcik6IHZvaWQge1xuICAgIHRoaXMuYWN0aXZlUGxheWVySW5kZXggPSBpbmRleDtcbiAgICBmb3IgKGNvbnN0IGMgb2YgdGhpcy5jb2lucykge1xuICAgICAgYy5oYWxvUmluZy52aXNpYmxlID0gYy5wbGF5ZXJJbmRleCA9PT0gaW5kZXg7XG4gICAgfVxuICB9XG5cbiAgcHVibGljIGdldENvaW4ocGxheWVySW5kZXg6IG51bWJlcik6IENvaW5WaXN1YWwgfCB1bmRlZmluZWQge1xuICAgIHJldHVybiB0aGlzLmNvaW5zW3BsYXllckluZGV4XTtcbiAgfVxuXG4gIHB1YmxpYyBnZXRSZXN0aW5nUG9zaXRpb24ocGxheWVyczogUGxheWVyU3RhdGVbXSwgcGxheWVySW5kZXg6IG51bWJlcik6IFRIUkVFLlZlY3RvcjMge1xuICAgIGNvbnN0IHAgPSBwbGF5ZXJzW3BsYXllckluZGV4XTtcbiAgICBpZiAoIXApIHJldHVybiBuZXcgVEhSRUUuVmVjdG9yMygpO1xuICAgIGlmIChwLnNxdWFyZSA8PSAwKSB7XG4gICAgICByZXR1cm4gZ2V0V2FpdGluZ1dvcmxkUG9zKHBsYXllckluZGV4LCBwbGF5ZXJzLmxlbmd0aCk7XG4gICAgfVxuICAgIGNvbnN0IHNhbWVTcSA9IHBsYXllcnMuZmlsdGVyKChvdGhlcikgPT4gb3RoZXIuc3F1YXJlID09PSBwLnNxdWFyZSk7XG4gICAgY29uc3Qgc2xvdCA9IHNhbWVTcS5maW5kSW5kZXgoKG90aGVyKSA9PiBvdGhlci5pbmRleCA9PT0gcGxheWVySW5kZXgpO1xuICAgIGNvbnN0IGJhc2UgPSBnZXRTcXVhcmVXb3JsZFBvcyhwLnNxdWFyZSwgMCk7XG4gICAgY29uc3Qgb2ZmID0gZ2V0TXVsdGlDb2luT2Zmc2V0KHNsb3QsIHNhbWVTcS5sZW5ndGgpO1xuICAgIHJldHVybiBiYXNlLmFkZChvZmYpO1xuICB9XG5cbiAgcHVibGljIGxheW91dEFsbFJlc3RpbmcocGxheWVyczogUGxheWVyU3RhdGVbXSwgZXhjbHVkZVBsYXllckluZGV4ID0gLTEpOiB2b2lkIHtcbiAgICBmb3IgKGNvbnN0IHAgb2YgcGxheWVycykge1xuICAgICAgaWYgKHAuaW5kZXggPT09IGV4Y2x1ZGVQbGF5ZXJJbmRleCkgY29udGludWU7XG4gICAgICBjb25zdCBjb2luID0gdGhpcy5jb2luc1twLmluZGV4XTtcbiAgICAgIGlmICghY29pbikgY29udGludWU7XG4gICAgICBjb25zdCBwb3MgPSB0aGlzLmdldFJlc3RpbmdQb3NpdGlvbihwbGF5ZXJzLCBwLmluZGV4KTtcbiAgICAgIGNvaW4ucm9vdC5wb3NpdGlvbi5jb3B5KHBvcyk7XG4gICAgICBjb2luLnJvb3QudmlzaWJsZSA9IHRydWU7XG4gICAgICBjb2luLm1vZGVsLnNjYWxlLnNldFNjYWxhcihjb2luLmJhc2VTY2FsZSk7XG4gICAgICBjb2luLm1vZGVsLnJvdGF0aW9uLnNldCgwLCAwLCAwKTtcbiAgICB9XG4gIH1cblxuICBwdWJsaWMgdXBkYXRlSWRsZShlbGFwc2VkOiBudW1iZXIpOiB2b2lkIHtcbiAgICBjb25zdCBhY3RpdmUgPSB0aGlzLmNvaW5zW3RoaXMuYWN0aXZlUGxheWVySW5kZXhdO1xuICAgIGlmIChhY3RpdmUgJiYgYWN0aXZlLmhhbG9SaW5nLnZpc2libGUpIHtcbiAgICAgIGNvbnN0IHB1bHNlID0gMS4wICsgMC4xICogTWF0aC5zaW4oZWxhcHNlZCAqIDQuNSk7XG4gICAgICBhY3RpdmUuaGFsb1Jpbmcuc2NhbGUuc2V0U2NhbGFyKHB1bHNlKTtcbiAgICAgIChhY3RpdmUuaGFsb1JpbmcubWF0ZXJpYWwgYXMgVEhSRUUuTWVzaEJhc2ljTWF0ZXJpYWwpLm9wYWNpdHkgPSAwLjU1ICsgMC4zICogTWF0aC5zaW4oZWxhcHNlZCAqIDQuNSk7XG4gICAgfVxuICB9XG5cbiAgcHVibGljIGdldFNxdWFyZUhvcFBvcyhmcm9tU3E6IG51bWJlciwgdG9TcTogbnVtYmVyLCB0OiBudW1iZXIsIHBsYXllcnM6IFBsYXllclN0YXRlW10sIHBsYXllckluZGV4OiBudW1iZXIpOiBUSFJFRS5WZWN0b3IzIHtcbiAgICBjb25zdCBwMCA9IGZyb21TcSA8PSAwID8gZ2V0V2FpdGluZ1dvcmxkUG9zKHBsYXllckluZGV4LCBwbGF5ZXJzLmxlbmd0aCkgOiBnZXRTcXVhcmVXb3JsZFBvcyhmcm9tU3EsIDApO1xuICAgIGNvbnN0IHAxID0gdG9TcSA8PSAwID8gZ2V0V2FpdGluZ1dvcmxkUG9zKHBsYXllckluZGV4LCBwbGF5ZXJzLmxlbmd0aCkgOiBnZXRTcXVhcmVXb3JsZFBvcyh0b1NxLCAwKTtcbiAgICBjb25zdCBwb3MgPSBwMC5jbG9uZSgpLmxlcnAocDEsIHQpO1xuICAgIGNvbnN0IGFyY0hlaWdodCA9IGZyb21TcSA8PSAwID8gMC42NSA6IDAuNDQ7XG4gICAgcG9zLnkgPSBNYXRoLm1heChCT0FSRF9TVVJGQUNFX1ksIHBvcy55KSArIE1hdGguc2luKHQgKiBNYXRoLlBJKSAqIGFyY0hlaWdodDtcbiAgICByZXR1cm4gcG9zO1xuICB9XG59XG4iLCAiaW1wb3J0ICogYXMgVEhSRUUgZnJvbSAndGhyZWUnO1xuaW1wb3J0IHsgQk9BUkRfU1VSRkFDRV9ZLCBnZXRTcXVhcmVXb3JsZFBvcywgTEFEREVSUyB9IGZyb20gJy4uL2JvYXJkRGF0YSc7XG5pbXBvcnQgeyBMYWRkZXJEZWYgfSBmcm9tICcuLi90eXBlcyc7XG5cbmV4cG9ydCBpbnRlcmZhY2UgTGFkZGVyM0RJbnN0YW5jZSB7XG4gIGRlZjogTGFkZGVyRGVmO1xuICBncm91cDogVEhSRUUuR3JvdXA7XG4gIHN0YXJ0UG9zOiBUSFJFRS5WZWN0b3IzO1xuICBlbmRQb3M6IFRIUkVFLlZlY3RvcjM7XG4gIHJ1bmdDb3VudDogbnVtYmVyO1xufVxuXG5leHBvcnQgY2xhc3MgTGFkZGVyczNETWFuYWdlciB7XG4gIHB1YmxpYyByZWFkb25seSBncm91cCA9IG5ldyBUSFJFRS5Hcm91cCgpO1xuICBwcml2YXRlIGluc3RhbmNlcyA9IG5ldyBNYXA8bnVtYmVyLCBMYWRkZXIzREluc3RhbmNlPigpO1xuXG4gIGNvbnN0cnVjdG9yKCkge1xuICAgIHRoaXMuZ3JvdXAubmFtZSA9ICdMYWRkZXJzM0QnO1xuXG4gICAgY29uc3QgcmFpbE1hdCA9IG5ldyBUSFJFRS5NZXNoU3RhbmRhcmRNYXRlcmlhbCh7XG4gICAgICBjb2xvcjogMHg5YzY1MmMsXG4gICAgICByb3VnaG5lc3M6IDAuNTIsXG4gICAgICBtZXRhbG5lc3M6IDAuMDgsXG4gICAgfSk7XG4gICAgY29uc3QgcnVuZ01hdCA9IG5ldyBUSFJFRS5NZXNoU3RhbmRhcmRNYXRlcmlhbCh7XG4gICAgICBjb2xvcjogMHhiOTgyM2YsXG4gICAgICByb3VnaG5lc3M6IDAuNDgsXG4gICAgICBtZXRhbG5lc3M6IDAuMDgsXG4gICAgfSk7XG4gICAgY29uc3QgbGFzaGluZ01hdCA9IG5ldyBUSFJFRS5NZXNoU3RhbmRhcmRNYXRlcmlhbCh7XG4gICAgICBjb2xvcjogMHgzYjIxMGQsXG4gICAgICByb3VnaG5lc3M6IDAuNzUsXG4gICAgICBtZXRhbG5lc3M6IDAuMDUsXG4gICAgfSk7XG5cbiAgICBmb3IgKGNvbnN0IGRlZiBvZiBMQURERVJTKSB7XG4gICAgICBjb25zdCBpbnN0ID0gdGhpcy5idWlsZExhZGRlcihkZWYsIHJhaWxNYXQsIHJ1bmdNYXQsIGxhc2hpbmdNYXQpO1xuICAgICAgdGhpcy5pbnN0YW5jZXMuc2V0KGRlZi5mb290LCBpbnN0KTtcbiAgICAgIHRoaXMuZ3JvdXAuYWRkKGluc3QuZ3JvdXApO1xuICAgIH1cbiAgfVxuXG4gIHB1YmxpYyBnZXRMYWRkZXJCeUZvb3QoZm9vdFNxdWFyZTogbnVtYmVyKTogTGFkZGVyM0RJbnN0YW5jZSB8IHVuZGVmaW5lZCB7XG4gICAgcmV0dXJuIHRoaXMuaW5zdGFuY2VzLmdldChmb290U3F1YXJlKTtcbiAgfVxuXG4gIHB1YmxpYyBnZXRDbGltYlBvaW50KGZvb3RTcXVhcmU6IG51bWJlciwgdDogbnVtYmVyKTogVEhSRUUuVmVjdG9yMyB7XG4gICAgY29uc3QgaW5zdCA9IHRoaXMuaW5zdGFuY2VzLmdldChmb290U3F1YXJlKTtcbiAgICBpZiAoIWluc3QpIHJldHVybiBuZXcgVEhSRUUuVmVjdG9yMygpO1xuICAgIGNvbnN0IGNsYW1wZWQgPSBNYXRoLm1heCgwLCBNYXRoLm1pbigxLCB0KSk7XG4gICAgY29uc3QgcCA9IGluc3Quc3RhcnRQb3MuY2xvbmUoKS5sZXJwKGluc3QuZW5kUG9zLCBjbGFtcGVkKTtcbiAgICAvLyBTdWJ0bGUgaG9wIGFyYyBwZXIgcnVuZyB3aGlsZSBjbGltYmluZ1xuICAgIGNvbnN0IHJ1bmdCb3VuY2UgPSBNYXRoLmFicyhNYXRoLnNpbihjbGFtcGVkICogaW5zdC5ydW5nQ291bnQgKiBNYXRoLlBJKSkgKiAwLjA5O1xuICAgIHAueSArPSAwLjA5ICsgcnVuZ0JvdW5jZTtcbiAgICByZXR1cm4gcDtcbiAgfVxuXG4gIHByaXZhdGUgYnVpbGRMYWRkZXIoXG4gICAgZGVmOiBMYWRkZXJEZWYsXG4gICAgcmFpbE1hdDogVEhSRUUuTWF0ZXJpYWwsXG4gICAgcnVuZ01hdDogVEhSRUUuTWF0ZXJpYWwsXG4gICAgbGFzaGluZ01hdDogVEhSRUUuTWF0ZXJpYWxcbiAgKTogTGFkZGVyM0RJbnN0YW5jZSB7XG4gICAgY29uc3QgbGFkZGVyR3JvdXAgPSBuZXcgVEhSRUUuR3JvdXAoKTtcbiAgICBsYWRkZXJHcm91cC5uYW1lID0gYExhZGRlcl8ke2RlZi5mb290fV8ke2RlZi50b3B9YDtcblxuICAgIC8vIEZvb3QgcmVzdHMgc2xpZ2h0bHkgbG93ZXIsIHRvcCByZXN0cyBzbGlnaHRseSBoaWdoZXIgZm9yIHJlYWxpc3RpYyAzRCBkZXB0aFxuICAgIGNvbnN0IHN0YXJ0UG9zID0gZ2V0U3F1YXJlV29ybGRQb3MoZGVmLmZvb3QsIDAuMDYpO1xuICAgIGNvbnN0IGVuZFBvcyA9IGdldFNxdWFyZVdvcmxkUG9zKGRlZi50b3AsIDAuMTQpO1xuXG4gICAgY29uc3QgZGVsdGEgPSBuZXcgVEhSRUUuVmVjdG9yMygpLnN1YlZlY3RvcnMoZW5kUG9zLCBzdGFydFBvcyk7XG4gICAgY29uc3QgbGVuZ3RoID0gZGVsdGEubGVuZ3RoKCk7XG4gICAgY29uc3QgbWlkID0gc3RhcnRQb3MuY2xvbmUoKS5hZGQoZW5kUG9zKS5tdWx0aXBseVNjYWxhcigwLjUpO1xuXG4gICAgY29uc3QgZGlyID0gZGVsdGEuY2xvbmUoKS5ub3JtYWxpemUoKTtcbiAgICBjb25zdCB1cCA9IG5ldyBUSFJFRS5WZWN0b3IzKDAsIDEsIDApO1xuICAgIGNvbnN0IHJpZ2h0ID0gbmV3IFRIUkVFLlZlY3RvcjMoKS5jcm9zc1ZlY3RvcnMoZGlyLCB1cCkubm9ybWFsaXplKCk7XG5cbiAgICBjb25zdCBoYWxmV2lkdGggPSAwLjIxO1xuICAgIGNvbnN0IHJhaWxSYWRpdXMgPSAwLjAzMjtcblxuICAgIC8vIEJ1aWxkIG9yaWVudGF0aW9uIHF1YXRlcm5pb24gc28gbG9jYWwgK1kgYWxpZ25zIHdpdGggbGFkZGVyIGRpcmVjdGlvblxuICAgIGNvbnN0IHF1YXQgPSBuZXcgVEhSRUUuUXVhdGVybmlvbigpLnNldEZyb21Vbml0VmVjdG9ycyhuZXcgVEhSRUUuVmVjdG9yMygwLCAxLCAwKSwgZGlyKTtcblxuICAgIC8vIFR3byBjYXJ2ZWQgd29vZGVuL2JhbWJvbyBzaWRlIHJhaWxzXG4gICAgY29uc3QgcmFpbEdlbyA9IG5ldyBUSFJFRS5DeWxpbmRlckdlb21ldHJ5KHJhaWxSYWRpdXMsIHJhaWxSYWRpdXMgKiAxLjA2LCBsZW5ndGggKyAwLjE2LCAxMCk7XG4gICAgZm9yIChjb25zdCBzaWRlIG9mIFstMSwgMV0pIHtcbiAgICAgIGNvbnN0IHJhaWwgPSBuZXcgVEhSRUUuTWVzaChyYWlsR2VvLCByYWlsTWF0KTtcbiAgICAgIHJhaWwucG9zaXRpb24uY29weShtaWQpLmFkZFNjYWxlZFZlY3RvcihyaWdodCwgc2lkZSAqIGhhbGZXaWR0aCk7XG4gICAgICByYWlsLnF1YXRlcm5pb24uY29weShxdWF0KTtcbiAgICAgIHJhaWwuY2FzdFNoYWRvdyA9IHRydWU7XG4gICAgICByYWlsLnJlY2VpdmVTaGFkb3cgPSB0cnVlO1xuICAgICAgbGFkZGVyR3JvdXAuYWRkKHJhaWwpO1xuICAgIH1cblxuICAgIC8vIEV2ZW5seSBzcGFjZWQgM0QgcnVuZ3MgKyB0d2luZSBsYXNoaW5ncyBhdCBlYWNoIHJhaWwganVuY3Rpb25cbiAgICBjb25zdCBydW5nU3BhY2luZyA9IDAuMzY7XG4gICAgY29uc3QgcnVuZ0NvdW50ID0gTWF0aC5tYXgoNCwgTWF0aC5mbG9vcihsZW5ndGggLyBydW5nU3BhY2luZykpO1xuICAgIGNvbnN0IHJ1bmdHZW8gPSBuZXcgVEhSRUUuQ3lsaW5kZXJHZW9tZXRyeSgwLjAyMiwgMC4wMjIsIGhhbGZXaWR0aCAqIDIuMTgsIDgpO1xuICAgIGNvbnN0IHJ1bmdRdWF0ID0gbmV3IFRIUkVFLlF1YXRlcm5pb24oKS5zZXRGcm9tVW5pdFZlY3RvcnMobmV3IFRIUkVFLlZlY3RvcjMoMCwgMSwgMCksIHJpZ2h0KTtcbiAgICBjb25zdCBsYXNoR2VvID0gbmV3IFRIUkVFLlRvcnVzR2VvbWV0cnkocmFpbFJhZGl1cyAqIDEuMTUsIDAuMDEyLCA2LCAxMik7XG5cbiAgICBmb3IgKGxldCBpID0gMTsgaSA8PSBydW5nQ291bnQ7IGkrKykge1xuICAgICAgY29uc3QgZnJhYyA9IGkgLyAocnVuZ0NvdW50ICsgMSk7XG4gICAgICBjb25zdCBwb3MgPSBzdGFydFBvcy5jbG9uZSgpLmxlcnAoZW5kUG9zLCBmcmFjKTtcbiAgICAgIHBvcy55ID0gTWF0aC5tYXgoQk9BUkRfU1VSRkFDRV9ZICsgMC4wNDUsIHBvcy55KTtcblxuICAgICAgY29uc3QgcnVuZyA9IG5ldyBUSFJFRS5NZXNoKHJ1bmdHZW8sIHJ1bmdNYXQpO1xuICAgICAgcnVuZy5wb3NpdGlvbi5jb3B5KHBvcyk7XG4gICAgICBydW5nLnF1YXRlcm5pb24uY29weShydW5nUXVhdCk7XG4gICAgICBydW5nLmNhc3RTaGFkb3cgPSB0cnVlO1xuICAgICAgcnVuZy5yZWNlaXZlU2hhZG93ID0gdHJ1ZTtcbiAgICAgIGxhZGRlckdyb3VwLmFkZChydW5nKTtcblxuICAgICAgLy8gQmluZGluZ3Mgb24gYm90aCByYWlsc1xuICAgICAgZm9yIChjb25zdCBzaWRlIG9mIFstMSwgMV0pIHtcbiAgICAgICAgY29uc3QgbGFzaCA9IG5ldyBUSFJFRS5NZXNoKGxhc2hHZW8sIGxhc2hpbmdNYXQpO1xuICAgICAgICBsYXNoLnBvc2l0aW9uLmNvcHkocG9zKS5hZGRTY2FsZWRWZWN0b3IocmlnaHQsIHNpZGUgKiBoYWxmV2lkdGgpO1xuICAgICAgICBsYXNoLnF1YXRlcm5pb24uY29weShxdWF0KTtcbiAgICAgICAgbGFkZGVyR3JvdXAuYWRkKGxhc2gpO1xuICAgICAgfVxuICAgIH1cblxuICAgIHJldHVybiB7XG4gICAgICBkZWYsXG4gICAgICBncm91cDogbGFkZGVyR3JvdXAsXG4gICAgICBzdGFydFBvcyxcbiAgICAgIGVuZFBvcyxcbiAgICAgIHJ1bmdDb3VudCxcbiAgICB9O1xuICB9XG59XG4iLCAiaW1wb3J0ICogYXMgVEhSRUUgZnJvbSAndGhyZWUnO1xuaW1wb3J0IHsgQk9BUkRfU1VSRkFDRV9ZLCBnZXRTcXVhcmVXb3JsZFBvcywgU05BS0VTIH0gZnJvbSAnLi4vYm9hcmREYXRhJztcbmltcG9ydCB7IFNuYWtlRGVmIH0gZnJvbSAnLi4vdHlwZXMnO1xuXG5leHBvcnQgaW50ZXJmYWNlIFNuYWtlM0RJbnN0YW5jZSB7XG4gIGRlZjogU25ha2VEZWY7XG4gIGdyb3VwOiBUSFJFRS5Hcm91cDtcbiAgY3VydmU6IFRIUkVFLkNhdG11bGxSb21DdXJ2ZTM7XG4gIGJvZHlNZXNoOiBUSFJFRS5NZXNoO1xuICBib2R5R2VvOiBUSFJFRS5CdWZmZXJHZW9tZXRyeTtcbiAgaGVhZEdyb3VwOiBUSFJFRS5Hcm91cDtcbiAgamF3R3JvdXA6IFRIUkVFLkdyb3VwO1xuICB0b25ndWVNZXNoOiBUSFJFRS5PYmplY3QzRDtcbiAgLy8gUHJlY29tcHV0ZWQgdHVidWxhciBmcmFtZSBkYXRhIGZvciBmYXN0IHJlYWwtdGltZSBzd2FsbG93aW5nIGJ1bGdlIGRlZm9ybWF0aW9uXG4gIHR1YnVsYXJTZWdzOiBudW1iZXI7XG4gIHJhZGlhbFNlZ3M6IG51bWJlcjtcbiAgc3BpbmVQb2ludHM6IFRIUkVFLlZlY3RvcjNbXTtcbiAgc3BpbmVOb3JtYWxzOiBUSFJFRS5WZWN0b3IzW107XG4gIHNwaW5lQmlub3JtYWxzOiBUSFJFRS5WZWN0b3IzW107XG4gIGJhc2VSYWRpaTogbnVtYmVyW107XG4gIC8vIEFuaW1hdGlvbiBzdGF0ZXNcbiAgYnVsZ2VUOiBudW1iZXI7IC8vIC0xID0gaW5hY3RpdmUsIDAuLjEgPSBjb2luIHRyYXZlbGluZyBoZWFkIC0+IHRhaWxcbiAgYnVsZ2VTdHJlbmd0aDogbnVtYmVyO1xuICBqYXdPcGVuOiBudW1iZXI7IC8vIDAuLjFcbiAgYmFzZUhlYWRQb3M6IFRIUkVFLlZlY3RvcjM7XG4gIHBoYXNlT2Zmc2V0OiBudW1iZXI7XG59XG5cbmZ1bmN0aW9uIGNyZWF0ZVNuYWtlU2NhbGVUZXh0dXJlKHByaW1hcnlIZXg6IG51bWJlciwgc2Vjb25kYXJ5SGV4OiBudW1iZXIsIGJlbGx5SGV4OiBudW1iZXIpOiBUSFJFRS5DYW52YXNUZXh0dXJlIHtcbiAgY29uc3QgYyA9IGRvY3VtZW50LmNyZWF0ZUVsZW1lbnQoJ2NhbnZhcycpO1xuICBjLndpZHRoID0gMjU2O1xuICBjLmhlaWdodCA9IDI1NjtcbiAgY29uc3QgY3R4ID0gYy5nZXRDb250ZXh0KCcyZCcpITtcblxuICBjb25zdCBwQ29sID0gbmV3IFRIUkVFLkNvbG9yKHByaW1hcnlIZXgpO1xuICBjb25zdCBzQ29sID0gbmV3IFRIUkVFLkNvbG9yKHNlY29uZGFyeUhleCk7XG4gIGNvbnN0IGJDb2wgPSBuZXcgVEhSRUUuQ29sb3IoYmVsbHlIZXgpO1xuXG4gIC8vIEJhc2UgZ3JhZGllbnQgKGJlbGx5IGFsb25nIGJvdHRvbSBlZGdlLCBkb3JzYWwgc2NhbGVzIGFsb25nIG1pZGRsZS90b3ApXG4gIGNvbnN0IGdyYWQgPSBjdHguY3JlYXRlTGluZWFyR3JhZGllbnQoMCwgMCwgMCwgMjU2KTtcbiAgZ3JhZC5hZGRDb2xvclN0b3AoMC4wLCAnIycgKyBwQ29sLmdldEhleFN0cmluZygpKTtcbiAgZ3JhZC5hZGRDb2xvclN0b3AoMC4zOCwgJyMnICsgcENvbC5jbG9uZSgpLm11bHRpcGx5U2NhbGFyKDAuODIpLmdldEhleFN0cmluZygpKTtcbiAgZ3JhZC5hZGRDb2xvclN0b3AoMC41NSwgJyMnICsgYkNvbC5nZXRIZXhTdHJpbmcoKSk7XG4gIGdyYWQuYWRkQ29sb3JTdG9wKDAuNzIsICcjJyArIHBDb2wuY2xvbmUoKS5tdWx0aXBseVNjYWxhcigwLjgyKS5nZXRIZXhTdHJpbmcoKSk7XG4gIGdyYWQuYWRkQ29sb3JTdG9wKDEuMCwgJyMnICsgcENvbC5nZXRIZXhTdHJpbmcoKSk7XG4gIGN0eC5maWxsU3R5bGUgPSBncmFkO1xuICBjdHguZmlsbFJlY3QoMCwgMCwgMjU2LCAyNTYpO1xuXG4gIC8vIERpYW1vbmQgLyBjaGV2cm9uIHRlbXBsZSBzZXJwZW50IHNjYWxlIHBhdHRlcm5cbiAgY29uc3QgY29scyA9IDEwO1xuICBjb25zdCByb3dzID0gODtcbiAgY29uc3QgY3cgPSAyNTYgLyBjb2xzO1xuICBjb25zdCBjaCA9IDI1NiAvIHJvd3M7XG5cbiAgZm9yIChsZXQgciA9IDA7IHIgPCByb3dzOyByKyspIHtcbiAgICBmb3IgKGxldCBjb2wgPSAwOyBjb2wgPCBjb2xzOyBjb2wrKykge1xuICAgICAgY29uc3QgY3ggPSAoY29sICsgKHIgJSAyID09PSAwID8gMC41IDogMCkpICogY3c7XG4gICAgICBjb25zdCBjeSA9IChyICsgMC41KSAqIGNoO1xuICAgICAgY3R4LmJlZ2luUGF0aCgpO1xuICAgICAgY3R4Lm1vdmVUbyhjeCwgY3kgLSBjaCAqIDAuNDgpO1xuICAgICAgY3R4LmxpbmVUbyhjeCArIGN3ICogMC40OCwgY3kpO1xuICAgICAgY3R4LmxpbmVUbyhjeCwgY3kgKyBjaCAqIDAuNDgpO1xuICAgICAgY3R4LmxpbmVUbyhjeCAtIGN3ICogMC40OCwgY3kpO1xuICAgICAgY3R4LmNsb3NlUGF0aCgpO1xuXG4gICAgICAvLyBBbHRlcm5hdGluZyBkaWFtb25kIGFjY2VudCBtYXJrcyBhbG9uZyBkb3JzYWwgcmlkZ2VcbiAgICAgIGlmICgociA9PT0gMCB8fCByID09PSAxIHx8IHIgPT09IDYgfHwgciA9PT0gNykgJiYgKGNvbCArIHIpICUgMiA9PT0gMCkge1xuICAgICAgICBjdHguZmlsbFN0eWxlID0gJyMnICsgc0NvbC5nZXRIZXhTdHJpbmcoKTtcbiAgICAgICAgY3R4Lmdsb2JhbEFscGhhID0gMC43MjtcbiAgICAgICAgY3R4LmZpbGwoKTtcbiAgICAgIH1cbiAgICAgIGN0eC5nbG9iYWxBbHBoYSA9IDAuMzI7XG4gICAgICBjdHguc3Ryb2tlU3R5bGUgPSAnIzFiMTEwNic7XG4gICAgICBjdHgubGluZVdpZHRoID0gMS42O1xuICAgICAgY3R4LnN0cm9rZSgpO1xuICAgIH1cbiAgfVxuICBjdHguZ2xvYmFsQWxwaGEgPSAxLjA7XG5cbiAgY29uc3QgdGV4ID0gbmV3IFRIUkVFLkNhbnZhc1RleHR1cmUoYyk7XG4gIHRleC5jb2xvclNwYWNlID0gVEhSRUUuU1JHQkNvbG9yU3BhY2U7XG4gIHRleC53cmFwUyA9IFRIUkVFLlJlcGVhdFdyYXBwaW5nO1xuICB0ZXgud3JhcFQgPSBUSFJFRS5SZXBlYXRXcmFwcGluZztcbiAgdGV4LnJlcGVhdC5zZXQoOSwgMSk7XG4gIHRleC5hbmlzb3Ryb3B5ID0gNDtcbiAgcmV0dXJuIHRleDtcbn1cblxuLyoqXG4gKiBTa2luIGZvciB0aGUgaGVhZDogdG9wIGhhbGYgb2YgdGhlIHBpY3R1cmUgaXMgdGhlIGNyb3duIChzZWVuIGZyb20gYWJvdmUsIHNub3V0IGF0IHRoZSB0b3ApLFxuICogYm90dG9tIGhhbGYgaXMgdGhlIHBhbGUgdW5kZXJzaWRlIG9mIHRoZSBqYXcuXG4gKi9cbmZ1bmN0aW9uIGNyZWF0ZVNuYWtlSGVhZFRleHR1cmUocHJpbWFyeUhleDogbnVtYmVyLCBzZWNvbmRhcnlIZXg6IG51bWJlciwgYmVsbHlIZXg6IG51bWJlcik6IFRIUkVFLkNhbnZhc1RleHR1cmUge1xuICBjb25zdCBjID0gZG9jdW1lbnQuY3JlYXRlRWxlbWVudCgnY2FudmFzJyk7XG4gIGMud2lkdGggPSAyNTY7XG4gIGMuaGVpZ2h0ID0gMjU2O1xuICBjb25zdCBjdHggPSBjLmdldENvbnRleHQoJzJkJykhO1xuICBjb25zdCBwID0gbmV3IFRIUkVFLkNvbG9yKHByaW1hcnlIZXgpO1xuICBjb25zdCBkYXJrID0gcC5jbG9uZSgpLm11bHRpcGx5U2NhbGFyKDAuNjIpO1xuICBjb25zdCBzZWMgPSBuZXcgVEhSRUUuQ29sb3Ioc2Vjb25kYXJ5SGV4KTtcbiAgY29uc3QgYmVsbHkgPSBuZXcgVEhSRUUuQ29sb3IoYmVsbHlIZXgpO1xuICBjb25zdCBoZXggPSAoY29sOiBUSFJFRS5Db2xvcikgPT4gJyMnICsgY29sLmdldEhleFN0cmluZygpO1xuXG4gIC8vIHVuZGVyc2lkZVxuICBjdHguZmlsbFN0eWxlID0gaGV4KGJlbGx5KTtcbiAgY3R4LmZpbGxSZWN0KDAsIDEyOCwgMjU2LCAxMjgpO1xuICBjdHguc3Ryb2tlU3R5bGUgPSAncmdiYSg0MCwyNSwxMCwwLjI1KSc7XG4gIGN0eC5saW5lV2lkdGggPSAxLjI7XG4gIGZvciAobGV0IHkgPSAxMzY7IHkgPCAyNTY7IHkgKz0gOSkge1xuICAgIGN0eC5iZWdpblBhdGgoKTtcbiAgICBjdHgubW92ZVRvKDAsIHkpO1xuICAgIGN0eC5saW5lVG8oMjU2LCB5KTtcbiAgICBjdHguc3Ryb2tlKCk7XG4gIH1cblxuICAvLyBjcm93bjogZGFya2VyIGFsb25nIHRoZSBtaWRkbGUsIGxpZ2h0ZXIgdG93YXJkcyB0aGUgbGlwc1xuICBjb25zdCBnID0gY3R4LmNyZWF0ZUxpbmVhckdyYWRpZW50KDAsIDAsIDI1NiwgMCk7XG4gIGcuYWRkQ29sb3JTdG9wKDAsIGhleChiZWxseSkpO1xuICBnLmFkZENvbG9yU3RvcCgwLjA3LCBoZXgocCkpO1xuICBnLmFkZENvbG9yU3RvcCgwLjUsIGhleChkYXJrKSk7XG4gIGcuYWRkQ29sb3JTdG9wKDAuOTMsIGhleChwKSk7XG4gIGcuYWRkQ29sb3JTdG9wKDEsIGhleChiZWxseSkpO1xuICBjdHguZmlsbFN0eWxlID0gZztcbiAgY3R4LmZpbGxSZWN0KDAsIDAsIDI1NiwgMTI4KTtcblxuICAvLyBkYXJrIHN0cmlwZSBmcm9tIHRoZSBleWUgYmFjayB0byB0aGUgamF3IG9uIGVhY2ggc2lkZSwgZWRnZWQgd2l0aCB0aGUgYWNjZW50IGNvbG91clxuICBmb3IgKGNvbnN0IHggb2YgWzM0LCAyMjJdKSB7XG4gICAgY3R4LmZpbGxTdHlsZSA9IGhleChzZWMpO1xuICAgIGN0eC5nbG9iYWxBbHBoYSA9IDAuODU7XG4gICAgY3R4LmZpbGxSZWN0KHggLSAxMSwgMzQsIDIyLCA5NCk7XG4gICAgY3R4LmZpbGxTdHlsZSA9IGhleChkYXJrLmNsb25lKCkubXVsdGlwbHlTY2FsYXIoMC43KSk7XG4gICAgY3R4Lmdsb2JhbEFscGhhID0gMTtcbiAgICBjdHguZmlsbFJlY3QoeCAtIDYsIDMwLCAxMiwgOTgpO1xuICB9XG4gIC8vIFYgbWFyayBvbiB0aGUgYmFjayBvZiB0aGUgaGVhZFxuICBjdHguc3Ryb2tlU3R5bGUgPSBoZXgoc2VjKTtcbiAgY3R4LmxpbmVXaWR0aCA9IDk7XG4gIGN0eC5nbG9iYWxBbHBoYSA9IDAuOTtcbiAgY3R4LmJlZ2luUGF0aCgpO1xuICBjdHgubW92ZVRvKDcwLCAxMjQpO1xuICBjdHgubGluZVRvKDEyOCwgNzApO1xuICBjdHgubGluZVRvKDE4NiwgMTI0KTtcbiAgY3R4LnN0cm9rZSgpO1xuICBjdHguZ2xvYmFsQWxwaGEgPSAxO1xuXG4gIC8vIHNtYWxsIHNjYWxlcyBiZWhpbmQsIGJpZyBwbGF0ZXMgb24gdGhlIHNub3V0XG4gIGN0eC5zdHJva2VTdHlsZSA9ICdyZ2JhKDE1LDgsMiwwLjM1KSc7XG4gIGN0eC5saW5lV2lkdGggPSAxO1xuICBmb3IgKGxldCByb3cgPSAwOyByb3cgPCA3OyByb3crKykge1xuICAgIGNvbnN0IHkgPSAxMjggLSByb3cgKiA4O1xuICAgIGZvciAobGV0IHggPSAocm93ICUgMikgKiA1OyB4IDwgMjU2OyB4ICs9IDEwKSB7XG4gICAgICBjdHguYmVnaW5QYXRoKCk7XG4gICAgICBjdHguYXJjKHgsIHksIDUuNSwgTWF0aC5QSSwgMCk7XG4gICAgICBjdHguc3Ryb2tlKCk7XG4gICAgfVxuICB9XG4gIGN0eC5zdHJva2VTdHlsZSA9ICdyZ2JhKDE1LDgsMiwwLjQ1KSc7XG4gIGN0eC5saW5lV2lkdGggPSAxLjY7XG4gIGNvbnN0IHBsYXRlczogW251bWJlciwgbnVtYmVyLCBudW1iZXIsIG51bWJlcl1bXSA9IFtcbiAgICBbOTYsIDUyLCA2NCwgMjZdLCBbMTAwLCAyNiwgNTYsIDIyXSwgWzEwOCwgNCwgNDAsIDE4XSwgWzcwLCA0OCwgMjQsIDMwXSwgWzE2MiwgNDgsIDI0LCAzMF0sXG4gIF07XG4gIGZvciAoY29uc3QgW3gsIHksIHcsIGhdIG9mIHBsYXRlcykge1xuICAgIGN0eC5iZWdpblBhdGgoKTtcbiAgICBjdHgucm91bmRSZWN0KHgsIHksIHcsIGgsIDYpO1xuICAgIGN0eC5zdHJva2UoKTtcbiAgfVxuXG4gIGNvbnN0IHRleCA9IG5ldyBUSFJFRS5DYW52YXNUZXh0dXJlKGMpO1xuICB0ZXguY29sb3JTcGFjZSA9IFRIUkVFLlNSR0JDb2xvclNwYWNlO1xuICB0ZXguYW5pc290cm9weSA9IDQ7XG4gIHJldHVybiB0ZXg7XG59XG5cbi8qKlxuICogU2N1bHB0ZWQgc25ha2UgaGVhZDogd2lkZSBhdCB0aGUgamF3LCBuYXJyb3dpbmcgdG8gYSByb3VuZGVkIHNub3V0LCBmbGF0IGNoaW4sIGJyb3cgcmlkZ2VzLlxuICogK1ogaXMgZm9yd2FyZC4gVVZzIG1hcCB0aGUgc2tpbiBmcm9tIGFib3ZlIChiYWNrIHBhdHRlcm4gb24gdG9wLCBiZWxseSBjb2xvdXIgdW5kZXJuZWF0aCkuXG4gKi9cbmZ1bmN0aW9uIGNyZWF0ZUhlYWRHZW9tZXRyeShsZW46IG51bWJlciwgd2lkOiBudW1iZXIsIGhndDogbnVtYmVyKTogVEhSRUUuQnVmZmVyR2VvbWV0cnkge1xuICBjb25zdCBnZW8gPSBuZXcgVEhSRUUuU3BoZXJlR2VvbWV0cnkoMSwgNDgsIDMyKTtcbiAgY29uc3QgcG9zID0gZ2VvLmdldEF0dHJpYnV0ZSgncG9zaXRpb24nKSBhcyBUSFJFRS5CdWZmZXJBdHRyaWJ1dGU7XG4gIGNvbnN0IHV2ID0gZ2VvLmdldEF0dHJpYnV0ZSgndXYnKSBhcyBUSFJFRS5CdWZmZXJBdHRyaWJ1dGU7XG4gIGNvbnN0IHYgPSBuZXcgVEhSRUUuVmVjdG9yMygpO1xuICBmb3IgKGxldCBpID0gMDsgaSA8IHBvcy5jb3VudDsgaSsrKSB7XG4gICAgdi5mcm9tQnVmZmVyQXR0cmlidXRlKHBvcywgaSk7XG4gICAgY29uc3QgZiA9ICh2LnogKyAxKSAvIDI7IC8vIDAgYmFjayAuLiAxIHNub3V0XG4gICAgY29uc3QgdGFwZXIgPSAxIC0gMC41OCAqIE1hdGgucG93KGYsIDEuMDUpO1xuICAgIGNvbnN0IGNoZWVrcyA9IDEgKyAwLjE0ICogTWF0aC5leHAoLU1hdGgucG93KChmIC0gMC4zKSAvIDAuMTgsIDIpKTtcbiAgICBjb25zdCB4ID0gdi54ICogd2lkICogdGFwZXIgKiBjaGVla3M7XG4gICAgbGV0IHkgPSB2LnkgKiBoZ3QgKiAoMSAtIDAuNCAqIE1hdGgucG93KGYsIDEuMykpO1xuICAgIGlmICh5ID4gMCkgeSA9IGhndCAqICgxIC0gMC40ICogTWF0aC5wb3coZiwgMS4zKSkgKiBNYXRoLnBvdyh2LnksIDAuNzUpICogMC45MjsgLy8gZmxhdHRlciBjcm93blxuICAgIGVsc2UgeSAqPSAwLjc1O1xuICAgIHkgKz0gTWF0aC5tYXgoMCwgdi55KSAqIGhndCAqIDAuMyAqIE1hdGguZXhwKC1NYXRoLnBvdygoZiAtIDAuNjQpIC8gMC4xMiwgMikpICogTWF0aC5wb3coTWF0aC5hYnModi54KSwgMik7XG4gICAgY29uc3QgeiA9IHYueiAqIGxlbjtcbiAgICBwb3Muc2V0WFlaKGksIHgsIHksIHopO1xuICAgIGNvbnN0IHNpZGUgPSBNYXRoLm1heCgtMSwgTWF0aC5taW4oMSwgdi54KSk7IC8vIC0xIHJpZ2h0IC4uIDEgbGVmdFxuICAgIGNvbnN0IGFjcm9zcyA9IChzaWRlICsgMSkgLyAyO1xuICAgIC8vIGNyb3duIGluIHRoZSB0b3AgaGFsZiBvZiB0aGUgcGljdHVyZSAoc25vdXQgYXQgdGhlIHRvcCksIHVuZGVyc2lkZSBpbiB0aGUgYm90dG9tIGhhbGZcbiAgICB1di5zZXRYWShpLCBhY3Jvc3MsIHYueSA+PSAwID8gMC41ICsgMC41ICogZiA6IDAuNSAtIDAuNSAqIGYpO1xuICB9XG4gIGdlby5jb21wdXRlVmVydGV4Tm9ybWFscygpO1xuICByZXR1cm4gZ2VvO1xufVxuXG5leHBvcnQgY2xhc3MgU25ha2VzM0RNYW5hZ2VyIHtcbiAgcHVibGljIHJlYWRvbmx5IGdyb3VwID0gbmV3IFRIUkVFLkdyb3VwKCk7XG4gIHByaXZhdGUgaW5zdGFuY2VzID0gbmV3IE1hcDxudW1iZXIsIFNuYWtlM0RJbnN0YW5jZT4oKTtcblxuICBjb25zdHJ1Y3RvcigpIHtcbiAgICB0aGlzLmdyb3VwLm5hbWUgPSAnU25ha2VzM0QnO1xuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgU05BS0VTLmxlbmd0aDsgaSsrKSB7XG4gICAgICBjb25zdCBpbnN0ID0gdGhpcy5idWlsZFNuYWtlKFNOQUtFU1tpXSwgaSk7XG4gICAgICB0aGlzLmluc3RhbmNlcy5zZXQoU05BS0VTW2ldLmhlYWQsIGluc3QpO1xuICAgICAgdGhpcy5ncm91cC5hZGQoaW5zdC5ncm91cCk7XG4gICAgfVxuICB9XG5cbiAgcHVibGljIGdldFNuYWtlQnlIZWFkKGhlYWRTcXVhcmU6IG51bWJlcik6IFNuYWtlM0RJbnN0YW5jZSB8IHVuZGVmaW5lZCB7XG4gICAgcmV0dXJuIHRoaXMuaW5zdGFuY2VzLmdldChoZWFkU3F1YXJlKTtcbiAgfVxuXG4gIHByaXZhdGUgYnVpbGRTbmFrZShkZWY6IFNuYWtlRGVmLCBpbmRleDogbnVtYmVyKTogU25ha2UzREluc3RhbmNlIHtcbiAgICBjb25zdCBzbmFrZUdyb3VwID0gbmV3IFRIUkVFLkdyb3VwKCk7XG4gICAgc25ha2VHcm91cC5uYW1lID0gYFNuYWtlXyR7ZGVmLmhlYWR9XyR7ZGVmLnRhaWx9YDtcblxuICAgIC8vIEJ1aWxkIG9yZ2FuaWMgY3VydmVkIHBhdGggZnJvbSBoZWFkIC0+IHZpYVNxdWFyZXMgLT4gdGFpbFxuICAgIGNvbnN0IGhlYWRQb3MgPSBnZXRTcXVhcmVXb3JsZFBvcyhkZWYuaGVhZCwgMC4yOCk7XG4gICAgY29uc3QgdGFpbFBvcyA9IGdldFNxdWFyZVdvcmxkUG9zKGRlZi50YWlsLCAwLjA1KTtcblxuICAgIGNvbnN0IGN0cmxQdHM6IFRIUkVFLlZlY3RvcjNbXSA9IFtoZWFkUG9zLmNsb25lKCldO1xuICAgIGlmIChkZWYudmlhU3F1YXJlcyAmJiBkZWYudmlhU3F1YXJlcy5sZW5ndGggPiAwKSB7XG4gICAgICBmb3IgKGxldCBpID0gMDsgaSA8IGRlZi52aWFTcXVhcmVzLmxlbmd0aDsgaSsrKSB7XG4gICAgICAgIGNvbnN0IHAgPSBnZXRTcXVhcmVXb3JsZFBvcyhkZWYudmlhU3F1YXJlc1tpXSwgMC4xNCk7XG4gICAgICAgIC8vIEdlbnRsZSBsYXRlcmFsIFMtd2F2ZSBvZmZzZXQgc28gdGhlIHNlcnBlbnQgdW5kdWxhdGVzIG9yZ2FuaWNhbGx5XG4gICAgICAgIGNvbnN0IHNpZ24gPSBpICUgMiA9PT0gMCA/IDEgOiAtMTtcbiAgICAgICAgcC54ICs9IHNpZ24gKiAwLjE2O1xuICAgICAgICBjdHJsUHRzLnB1c2gocCk7XG4gICAgICB9XG4gICAgfSBlbHNlIHtcbiAgICAgIC8vIFNob3J0IHNuYWtlOiBpbnNlcnQgdHdvIG5hdHVyYWwgUy1jdXJ2ZSBpbmZsZWN0aW9uIHBvaW50c1xuICAgICAgY29uc3QgZGlyID0gbmV3IFRIUkVFLlZlY3RvcjMoKS5zdWJWZWN0b3JzKHRhaWxQb3MsIGhlYWRQb3MpO1xuICAgICAgY29uc3QgcGVycCA9IG5ldyBUSFJFRS5WZWN0b3IzKC1kaXIueiwgMCwgZGlyLngpLm5vcm1hbGl6ZSgpO1xuICAgICAgY29uc3Qgc3dheSA9IE1hdGgubWluKDAuNDUsIGRpci5sZW5ndGgoKSAqIDAuMjIpO1xuICAgICAgY29uc3QgcDEgPSBoZWFkUG9zLmNsb25lKCkubGVycCh0YWlsUG9zLCAwLjMzKS5hZGRTY2FsZWRWZWN0b3IocGVycCwgc3dheSk7XG4gICAgICBwMS55ID0gQk9BUkRfU1VSRkFDRV9ZICsgMC4xNTtcbiAgICAgIGNvbnN0IHAyID0gaGVhZFBvcy5jbG9uZSgpLmxlcnAodGFpbFBvcywgMC42OCkuYWRkU2NhbGVkVmVjdG9yKHBlcnAsIC1zd2F5ICogMC44NSk7XG4gICAgICBwMi55ID0gQk9BUkRfU1VSRkFDRV9ZICsgMC4xMTtcbiAgICAgIGN0cmxQdHMucHVzaChwMSwgcDIpO1xuICAgIH1cbiAgICBjdHJsUHRzLnB1c2godGFpbFBvcy5jbG9uZSgpKTtcblxuICAgIGNvbnN0IGN1cnZlID0gbmV3IFRIUkVFLkNhdG11bGxSb21DdXJ2ZTMoY3RybFB0cywgZmFsc2UsICdjYXRtdWxscm9tJywgMC41KTtcbiAgICBjb25zdCBjdXJ2ZUxlbiA9IGN1cnZlLmdldExlbmd0aCgpO1xuXG4gICAgY29uc3QgdHVidWxhclNlZ3MgPSBNYXRoLm1heCgzNiwgTWF0aC5taW4oOTYsIE1hdGgucm91bmQoY3VydmVMZW4gKiAxMCkpKTtcbiAgICBjb25zdCByYWRpYWxTZWdzID0gMTI7XG5cbiAgICBjb25zdCBzcGluZVBvaW50czogVEhSRUUuVmVjdG9yM1tdID0gW107XG4gICAgY29uc3Qgc3BpbmVOb3JtYWxzOiBUSFJFRS5WZWN0b3IzW10gPSBbXTtcbiAgICBjb25zdCBzcGluZUJpbm9ybWFsczogVEhSRUUuVmVjdG9yM1tdID0gW107XG4gICAgY29uc3QgYmFzZVJhZGlpOiBudW1iZXJbXSA9IFtdO1xuXG4gICAgY29uc3QgZnJhbWVzID0gY3VydmUuY29tcHV0ZUZyZW5ldEZyYW1lcyh0dWJ1bGFyU2VncywgZmFsc2UpO1xuICAgIGNvbnN0IG1heFJhZGl1cyA9IGRlZi5ob29kZWQgPyAwLjE0NSA6IDAuMTA1O1xuXG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPD0gdHVidWxhclNlZ3M7IGkrKykge1xuICAgICAgY29uc3QgdCA9IGkgLyB0dWJ1bGFyU2VncztcbiAgICAgIGNvbnN0IHB0ID0gY3VydmUuZ2V0UG9pbnRBdCh0KTtcbiAgICAgIC8vIEtlZXAgc2VycGVudCByZXN0aW5nIG5hdHVyYWxseSBvbiBib2FyZCB3aXRoIHNsaWdodCByYWlzZWQgbmVjayBuZWFyIGhlYWRcbiAgICAgIGNvbnN0IG5lY2tMaWZ0ID0gTWF0aC5leHAoLXQgKiAxNCkgKiAoZGVmLmhvb2RlZCA/IDAuMjYgOiAwLjE0KTtcbiAgICAgIGNvbnN0IHJhZGl1cyA9IG1heFJhZGl1cyAqICgwLjM1ICsgMC42NSAqIE1hdGguc2luKE1hdGgucG93KDEgLSB0LCAwLjcyKSAqIE1hdGguUEkgKiAwLjgyKSkgKiAoMSAtIDAuODIgKiBNYXRoLnBvdyh0LCAyLjIpKTtcbiAgICAgIGNvbnN0IGNsYW1wZWRSID0gTWF0aC5tYXgoMC4wMTgsIHJhZGl1cyk7XG4gICAgICBwdC55ID0gQk9BUkRfU1VSRkFDRV9ZICsgY2xhbXBlZFIgKiAwLjg4ICsgbmVja0xpZnQ7XG5cbiAgICAgIHNwaW5lUG9pbnRzLnB1c2gocHQpO1xuICAgICAgc3BpbmVOb3JtYWxzLnB1c2goZnJhbWVzLm5vcm1hbHNbaV0uY2xvbmUoKSk7XG4gICAgICBzcGluZUJpbm9ybWFscy5wdXNoKGZyYW1lcy5iaW5vcm1hbHNbaV0uY2xvbmUoKSk7XG4gICAgICBiYXNlUmFkaWkucHVzaChjbGFtcGVkUik7XG4gICAgfVxuXG4gICAgLy8gQnVpbGQgZGVmb3JtYWJsZSB0dWJlIEJ1ZmZlckdlb21ldHJ5XG4gICAgY29uc3QgdmVydENvdW50ID0gKHR1YnVsYXJTZWdzICsgMSkgKiAocmFkaWFsU2VncyArIDEpO1xuICAgIGNvbnN0IHBvc2l0aW9ucyA9IG5ldyBGbG9hdDMyQXJyYXkodmVydENvdW50ICogMyk7XG4gICAgY29uc3QgdXZzID0gbmV3IEZsb2F0MzJBcnJheSh2ZXJ0Q291bnQgKiAyKTtcbiAgICBjb25zdCBpbmRpY2VzOiBudW1iZXJbXSA9IFtdO1xuXG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPD0gdHVidWxhclNlZ3M7IGkrKykge1xuICAgICAgY29uc3QgdSA9IGkgLyB0dWJ1bGFyU2VncztcbiAgICAgIGZvciAobGV0IGogPSAwOyBqIDw9IHJhZGlhbFNlZ3M7IGorKykge1xuICAgICAgICBjb25zdCB2ID0gaiAvIHJhZGlhbFNlZ3M7XG4gICAgICAgIGNvbnN0IGlkeCA9IGkgKiAocmFkaWFsU2VncyArIDEpICsgajtcbiAgICAgICAgdXZzW2lkeCAqIDJdID0gdTtcbiAgICAgICAgdXZzW2lkeCAqIDIgKyAxXSA9IHY7XG4gICAgICB9XG4gICAgfVxuXG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCB0dWJ1bGFyU2VnczsgaSsrKSB7XG4gICAgICBmb3IgKGxldCBqID0gMDsgaiA8IHJhZGlhbFNlZ3M7IGorKykge1xuICAgICAgICBjb25zdCBhID0gaSAqIChyYWRpYWxTZWdzICsgMSkgKyBqO1xuICAgICAgICBjb25zdCBiID0gKGkgKyAxKSAqIChyYWRpYWxTZWdzICsgMSkgKyBqO1xuICAgICAgICBjb25zdCBjID0gKGkgKyAxKSAqIChyYWRpYWxTZWdzICsgMSkgKyAoaiArIDEpO1xuICAgICAgICBjb25zdCBkID0gaSAqIChyYWRpYWxTZWdzICsgMSkgKyAoaiArIDEpO1xuICAgICAgICBpbmRpY2VzLnB1c2goYSwgYiwgZCk7XG4gICAgICAgIGluZGljZXMucHVzaChiLCBjLCBkKTtcbiAgICAgIH1cbiAgICB9XG5cbiAgICBjb25zdCBib2R5R2VvID0gbmV3IFRIUkVFLkJ1ZmZlckdlb21ldHJ5KCk7XG4gICAgYm9keUdlby5zZXRBdHRyaWJ1dGUoJ3Bvc2l0aW9uJywgbmV3IFRIUkVFLkJ1ZmZlckF0dHJpYnV0ZShwb3NpdGlvbnMsIDMpKTtcbiAgICBib2R5R2VvLnNldEF0dHJpYnV0ZSgndXYnLCBuZXcgVEhSRUUuQnVmZmVyQXR0cmlidXRlKHV2cywgMikpO1xuICAgIGJvZHlHZW8uc2V0SW5kZXgoaW5kaWNlcyk7XG5cbiAgICBjb25zdCBzY2FsZVRleCA9IGNyZWF0ZVNuYWtlU2NhbGVUZXh0dXJlKGRlZi5jb2xvclByaW1hcnksIGRlZi5jb2xvclNlY29uZGFyeSwgZGVmLmJlbGx5Q29sb3IpO1xuICAgIGNvbnN0IGJvZHlNYXQgPSBuZXcgVEhSRUUuTWVzaFN0YW5kYXJkTWF0ZXJpYWwoe1xuICAgICAgbWFwOiBzY2FsZVRleCxcbiAgICAgIHJvdWdobmVzczogMC4zNCxcbiAgICAgIG1ldGFsbmVzczogMC4xNCxcbiAgICB9KTtcblxuICAgIGNvbnN0IGJvZHlNZXNoID0gbmV3IFRIUkVFLk1lc2goYm9keUdlbywgYm9keU1hdCk7XG4gICAgYm9keU1lc2guY2FzdFNoYWRvdyA9IHRydWU7XG4gICAgYm9keU1lc2gucmVjZWl2ZVNoYWRvdyA9IHRydWU7XG4gICAgc25ha2VHcm91cC5hZGQoYm9keU1lc2gpO1xuXG4gICAgLy8gU2N1bHB0ZWQgc25ha2UgaGVhZCAobm8gaG9vZCkgKyBzd2FsbG93aW5nIGphd1xuICAgIGNvbnN0IGhlYWRHcm91cCA9IG5ldyBUSFJFRS5Hcm91cCgpO1xuICAgIGNvbnN0IGhlYWRCYXNlUG9zID0gc3BpbmVQb2ludHNbMF0uY2xvbmUoKTtcbiAgICBoZWFkR3JvdXAucG9zaXRpb24uY29weShoZWFkQmFzZVBvcyk7XG4gICAgY29uc3QgbmVja1RhbmdlbnQgPSBuZXcgVEhSRUUuVmVjdG9yMygpLnN1YlZlY3RvcnMoc3BpbmVQb2ludHNbMF0sIHNwaW5lUG9pbnRzWzJdKTtcbiAgICBuZWNrVGFuZ2VudC55ID0gMDtcbiAgICBuZWNrVGFuZ2VudC5ub3JtYWxpemUoKTtcbiAgICBoZWFkR3JvdXAucm90YXRpb24ueSA9IE1hdGguYXRhbjIobmVja1RhbmdlbnQueCwgbmVja1RhbmdlbnQueik7XG4gICAgaGVhZEdyb3VwLnJvdGF0aW9uLnggPSAtMC4wNjsgLy8gbm9zZSBhIGxpdHRsZSB1cFxuXG4gICAgLy8gc2l6ZWQgdG8gdGhlIG5lY2sgc28gdGhlIGhlYWQgaXMganVzdCBhIGxpdHRsZSB3aWRlciB0aGFuIHRoZSBib2R5IGJlaGluZCBpdFxuICAgIGNvbnN0IGhzID0gZGVmLmhvb2RlZCA/IDEuMzggOiAxLjA7IC8vIGZvbGxvd3MgdGhlIG5lY2sgdGhpY2tuZXNzXG4gICAgY29uc3QgTCA9IDAuMTYgKiBocywgV2QgPSAwLjEwOCAqIGhzLCBIaCA9IDAuMDggKiBocztcblxuICAgIGNvbnN0IGhlYWRTa2luID0gY3JlYXRlU25ha2VIZWFkVGV4dHVyZShkZWYuY29sb3JQcmltYXJ5LCBkZWYuY29sb3JTZWNvbmRhcnksIGRlZi5iZWxseUNvbG9yKTtcbiAgICBjb25zdCBoZWFkTWF0ID0gbmV3IFRIUkVFLk1lc2hTdGFuZGFyZE1hdGVyaWFsKHsgbWFwOiBoZWFkU2tpbiwgcm91Z2huZXNzOiAwLjMyLCBtZXRhbG5lc3M6IDAuMTQgfSk7XG4gICAgY29uc3QgaGVhZCA9IG5ldyBUSFJFRS5NZXNoKGNyZWF0ZUhlYWRHZW9tZXRyeShMLCBXZCwgSGgpLCBoZWFkTWF0KTtcbiAgICBoZWFkLnBvc2l0aW9uLnNldCgwLCAtMC4wMDQgKiBocywgTCAqIDAuNDIpO1xuICAgIGhlYWQuY2FzdFNoYWRvdyA9IHRydWU7XG4gICAgaGVhZEdyb3VwLmFkZChoZWFkKTtcblxuICAgIC8vIHJlZCBtb3V0aCBpbnNpZGUsIGFuZCB0aGUgbG93ZXIgamF3IHRoYXQgb3BlbnMgdG8gc3dhbGxvdyBhIGNvaW5cbiAgICBjb25zdCBtb3V0aElubmVyTWF0ID0gbmV3IFRIUkVFLk1lc2hTdGFuZGFyZE1hdGVyaWFsKHsgY29sb3I6IDB4N2ExMjFiLCByb3VnaG5lc3M6IDAuNjUgfSk7XG4gICAgY29uc3QgY2F2aXR5R2VvID0gbmV3IFRIUkVFLlNwaGVyZUdlb21ldHJ5KDEsIDE2LCAxMCk7XG4gICAgY2F2aXR5R2VvLnNjYWxlKFdkICogMC40MiwgSGggKiAwLjIyLCBMICogMC42Mik7XG4gICAgY29uc3QgY2F2aXR5ID0gbmV3IFRIUkVFLk1lc2goY2F2aXR5R2VvLCBtb3V0aElubmVyTWF0KTtcbiAgICBjYXZpdHkucG9zaXRpb24uc2V0KDAsIC0wLjAxICogaHMsIEwgKiAwLjQyKTtcbiAgICBoZWFkR3JvdXAuYWRkKGNhdml0eSk7XG4gICAgY29uc3QgamF3R3JvdXAgPSBuZXcgVEhSRUUuR3JvdXAoKTtcbiAgICBqYXdHcm91cC5wb3NpdGlvbi5zZXQoMCwgLTAuMDA4ICogaHMsIDApO1xuICAgIGNvbnN0IGphd01hdCA9IG5ldyBUSFJFRS5NZXNoU3RhbmRhcmRNYXRlcmlhbCh7IGNvbG9yOiBkZWYuYmVsbHlDb2xvciwgcm91Z2huZXNzOiAwLjQgfSk7XG4gICAgY29uc3QgamF3R2VvID0gbmV3IFRIUkVFLlNwaGVyZUdlb21ldHJ5KDEsIDIwLCAxMiwgMCwgTWF0aC5QSSAqIDIsIE1hdGguUEkgKiAwLjUsIE1hdGguUEkgKiAwLjUpO1xuICAgIGphd0dlby5zY2FsZShXZCAqIDAuODIsIEhoICogMC40LCBMICogMC45Mik7XG4gICAgY29uc3QgamF3TWVzaCA9IG5ldyBUSFJFRS5NZXNoKGphd0dlbywgamF3TWF0KTtcbiAgICBqYXdNZXNoLnBvc2l0aW9uLnNldCgwLCAtMC4wMDYgKiBocywgTCAqIDAuNDUpO1xuICAgIGphd0dyb3VwLmFkZChqYXdNZXNoKTtcbiAgICBoZWFkR3JvdXAuYWRkKGphd0dyb3VwKTtcblxuICAgIC8vIGFtYmVyIGV5ZXMgd2l0aCBhIGJsYWNrIHNsaXQgcHVwaWxcbiAgICBjb25zdCBleWVNYXQgPSBuZXcgVEhSRUUuTWVzaFN0YW5kYXJkTWF0ZXJpYWwoeyBjb2xvcjogMHhmMmMyMWEsIGVtaXNzaXZlOiAweDZhM2EwMCwgZW1pc3NpdmVJbnRlbnNpdHk6IDAuMzUsIHJvdWdobmVzczogMC4xIH0pO1xuICAgIGNvbnN0IHB1cGlsTWF0ID0gbmV3IFRIUkVFLk1lc2hTdGFuZGFyZE1hdGVyaWFsKHsgY29sb3I6IDB4MDUwMzAyLCByb3VnaG5lc3M6IDAuMSB9KTtcbiAgICBjb25zdCBleWVHZW8gPSBuZXcgVEhSRUUuU3BoZXJlR2VvbWV0cnkoMC4wMTMgKiBocywgMTYsIDEyKTtcbiAgICBjb25zdCBwdXBpbEdlbyA9IG5ldyBUSFJFRS5TcGhlcmVHZW9tZXRyeSgwLjAxNDUgKiBocywgMTIsIDEwKTtcbiAgICBwdXBpbEdlby5zY2FsZSgwLjMsIDAuODUsIDAuMyk7XG4gICAgZm9yIChjb25zdCBzeCBvZiBbLTEsIDFdKSB7XG4gICAgICBjb25zdCBleWUgPSBuZXcgVEhSRUUuTWVzaChleWVHZW8sIGV5ZU1hdCk7XG4gICAgICBleWUucG9zaXRpb24uc2V0KHN4ICogV2QgKiAwLjUsIEhoICogMC40MiwgTCAqIDAuNzIpO1xuICAgICAgaGVhZEdyb3VwLmFkZChleWUpO1xuICAgICAgY29uc3QgcHVwaWwgPSBuZXcgVEhSRUUuTWVzaChwdXBpbEdlbywgcHVwaWxNYXQpO1xuICAgICAgcHVwaWwucG9zaXRpb24uc2V0KHN4ICogKFdkICogMC41ICsgMC4wMDggKiBocyksIEhoICogMC40MywgTCAqIDAuNzUpO1xuICAgICAgcHVwaWwucm90YXRpb24ueSA9IHN4ICogMC45O1xuICAgICAgaGVhZEdyb3VwLmFkZChwdXBpbCk7XG4gICAgfVxuICAgIC8vIG5vc3RyaWxzXG4gICAgY29uc3Qgbm9zR2VvID0gbmV3IFRIUkVFLlNwaGVyZUdlb21ldHJ5KDAuMDAzMiAqIGhzLCA4LCA2KTtcbiAgICBmb3IgKGNvbnN0IHN4IG9mIFstMSwgMV0pIHtcbiAgICAgIGNvbnN0IG4gPSBuZXcgVEhSRUUuTWVzaChub3NHZW8sIHB1cGlsTWF0KTtcbiAgICAgIG4ucG9zaXRpb24uc2V0KHN4ICogMC4wMTMgKiBocywgSGggKiAwLjIsIEwgKiAxLjMzKTtcbiAgICAgIGhlYWRHcm91cC5hZGQobik7XG4gICAgfVxuXG4gICAgLy8gZm9ya2VkIHJlZCB0b25ndWVcbiAgICBjb25zdCB0b25ndWVNYXQgPSBuZXcgVEhSRUUuTWVzaFN0YW5kYXJkTWF0ZXJpYWwoeyBjb2xvcjogMHhkMDE0MmEsIHJvdWdobmVzczogMC40NSB9KTtcbiAgICBjb25zdCB0b25ndWVNZXNoID0gbmV3IFRIUkVFLkdyb3VwKCk7XG4gICAgY29uc3Qgc3RlbUdlbyA9IG5ldyBUSFJFRS5DeWxpbmRlckdlb21ldHJ5KDAuMDA1LCAwLjAwNiwgMC4xLCA2KTtcbiAgICBzdGVtR2VvLnJvdGF0ZVgoTWF0aC5QSSAvIDIpO1xuICAgIHN0ZW1HZW8udHJhbnNsYXRlKDAsIDAsIDAuMDUpO1xuICAgIHRvbmd1ZU1lc2guYWRkKG5ldyBUSFJFRS5NZXNoKHN0ZW1HZW8sIHRvbmd1ZU1hdCkpO1xuICAgIGNvbnN0IGZvcmtHZW8gPSBuZXcgVEhSRUUuQ3lsaW5kZXJHZW9tZXRyeSgwLjAwMjUsIDAuMDA0NSwgMC4wNSwgNik7XG4gICAgZm9ya0dlby5yb3RhdGVYKE1hdGguUEkgLyAyKTtcbiAgICBmb3JrR2VvLnRyYW5zbGF0ZSgwLCAwLCAwLjAyNSk7XG4gICAgZm9yIChjb25zdCBzeCBvZiBbLTEsIDFdKSB7XG4gICAgICBjb25zdCBmayA9IG5ldyBUSFJFRS5NZXNoKGZvcmtHZW8sIHRvbmd1ZU1hdCk7XG4gICAgICBmay5wb3NpdGlvbi5zZXQoMCwgMCwgMC4wOTUpO1xuICAgICAgZmsucm90YXRpb24ueSA9IHN4ICogMC4zODtcbiAgICAgIHRvbmd1ZU1lc2guYWRkKGZrKTtcbiAgICB9XG4gICAgdG9uZ3VlTWVzaC5wb3NpdGlvbi5zZXQoMCwgLTAuMDEyICogaHMsIEwgKiAxLjMpO1xuICAgIHRvbmd1ZU1lc2guc2NhbGUuc2V0U2NhbGFyKGhzKTtcbiAgICBoZWFkR3JvdXAuYWRkKHRvbmd1ZU1lc2gpO1xuXG4gICAgc25ha2VHcm91cC5hZGQoaGVhZEdyb3VwKTtcblxuICAgIGNvbnN0IGluc3Q6IFNuYWtlM0RJbnN0YW5jZSA9IHtcbiAgICAgIGRlZixcbiAgICAgIGdyb3VwOiBzbmFrZUdyb3VwLFxuICAgICAgY3VydmUsXG4gICAgICBib2R5TWVzaCxcbiAgICAgIGJvZHlHZW8sXG4gICAgICBoZWFkR3JvdXAsXG4gICAgICBqYXdHcm91cCxcbiAgICAgIHRvbmd1ZU1lc2gsXG4gICAgICB0dWJ1bGFyU2VncyxcbiAgICAgIHJhZGlhbFNlZ3MsXG4gICAgICBzcGluZVBvaW50cyxcbiAgICAgIHNwaW5lTm9ybWFscyxcbiAgICAgIHNwaW5lQmlub3JtYWxzLFxuICAgICAgYmFzZVJhZGlpLFxuICAgICAgYnVsZ2VUOiAtMSxcbiAgICAgIGJ1bGdlU3RyZW5ndGg6IDAsXG4gICAgICBqYXdPcGVuOiAwLFxuICAgICAgYmFzZUhlYWRQb3M6IGhlYWRCYXNlUG9zLmNsb25lKCksXG4gICAgICBwaGFzZU9mZnNldDogaW5kZXggKiAxLjE3LFxuICAgIH07XG5cbiAgICB0aGlzLnVwZGF0ZVNuYWtlQm9keUdlb21ldHJ5KGluc3QpO1xuICAgIHJldHVybiBpbnN0O1xuICB9XG5cbiAgLyoqXG4gICAqIFJlYnVpbGRzIHZlcnRleCBwb3NpdGlvbnMgYWxvbmcgdGhlIHNlcnBlbnQgdHViZSwgYXBwbHlpbmcgdGhlIHJlYWwtdGltZVxuICAgKiBtdXNjdWxhciBzd2FsbG93aW5nIGJ1bGdlIGF0IGluc3QuYnVsZ2VUICgwID0gaGVhZCwgMSA9IHRhaWwpLlxuICAgKi9cbiAgcHVibGljIHVwZGF0ZVNuYWtlQm9keUdlb21ldHJ5KGluc3Q6IFNuYWtlM0RJbnN0YW5jZSk6IHZvaWQge1xuICAgIGNvbnN0IHBvc0F0dHIgPSBpbnN0LmJvZHlHZW8uZ2V0QXR0cmlidXRlKCdwb3NpdGlvbicpIGFzIFRIUkVFLkJ1ZmZlckF0dHJpYnV0ZTtcbiAgICBjb25zdCBhcnIgPSBwb3NBdHRyLmFycmF5IGFzIEZsb2F0MzJBcnJheTtcbiAgICBjb25zdCB7IHR1YnVsYXJTZWdzLCByYWRpYWxTZWdzLCBzcGluZVBvaW50cywgc3BpbmVOb3JtYWxzLCBzcGluZUJpbm9ybWFscywgYmFzZVJhZGlpLCBidWxnZVQsIGJ1bGdlU3RyZW5ndGggfSA9IGluc3Q7XG5cbiAgICBjb25zdCBzaWdtYSA9IDAuMDY1OyAvLyBXaWR0aCBvZiB0aGUgc3dhbGxvd2VkIGNvaW4gYnVsZ2UgYWxvbmcgdGhlIHNuYWtlXG4gICAgY29uc3QgaW52MlNpZzIgPSAxIC8gKDIgKiBzaWdtYSAqIHNpZ21hKTtcblxuICAgIGZvciAobGV0IGkgPSAwOyBpIDw9IHR1YnVsYXJTZWdzOyBpKyspIHtcbiAgICAgIGNvbnN0IHQgPSBpIC8gdHVidWxhclNlZ3M7XG4gICAgICBjb25zdCBjZW50ZXIgPSBzcGluZVBvaW50c1tpXTtcbiAgICAgIGNvbnN0IE4gPSBzcGluZU5vcm1hbHNbaV07XG4gICAgICBjb25zdCBCID0gc3BpbmVCaW5vcm1hbHNbaV07XG5cbiAgICAgIGxldCByID0gYmFzZVJhZGlpW2ldO1xuICAgICAgbGV0IGxpZnRZID0gMDtcbiAgICAgIGlmIChidWxnZVQgPj0gMCAmJiBidWxnZVN0cmVuZ3RoID4gMC4wMDEpIHtcbiAgICAgICAgY29uc3QgZHQgPSB0IC0gYnVsZ2VUO1xuICAgICAgICBjb25zdCBnYXVzcyA9IE1hdGguZXhwKC1kdCAqIGR0ICogaW52MlNpZzIpICogYnVsZ2VTdHJlbmd0aDtcbiAgICAgICAgLy8gRHJhbWF0aWMgdmlzaWJsZSBzd2FsbG93aW5nIGx1bXAgdHJhdmVsaW5nIGRvd24gdGhlIHNlcnBlbnQhXG4gICAgICAgIHIgKz0gZ2F1c3MgKiAwLjI0O1xuICAgICAgICBsaWZ0WSA9IGdhdXNzICogMC4xNTtcbiAgICAgIH1cblxuICAgICAgZm9yIChsZXQgaiA9IDA7IGogPD0gcmFkaWFsU2VnczsgaisrKSB7XG4gICAgICAgIGNvbnN0IGFuZ2xlID0gKGogLyByYWRpYWxTZWdzKSAqIE1hdGguUEkgKiAyO1xuICAgICAgICBjb25zdCBjb3NBID0gTWF0aC5jb3MoYW5nbGUpO1xuICAgICAgICBjb25zdCBzaW5BID0gTWF0aC5zaW4oYW5nbGUpO1xuXG4gICAgICAgIGNvbnN0IHZ4ID0gY2VudGVyLnggKyByICogKGNvc0EgKiBOLnggKyBzaW5BICogQi54KTtcbiAgICAgICAgY29uc3QgdnkgPSBjZW50ZXIueSArIGxpZnRZICsgciAqIChjb3NBICogTi55ICsgc2luQSAqIEIueSk7XG4gICAgICAgIGNvbnN0IHZ6ID0gY2VudGVyLnogKyByICogKGNvc0EgKiBOLnogKyBzaW5BICogQi56KTtcblxuICAgICAgICBjb25zdCBpZHggPSAoaSAqIChyYWRpYWxTZWdzICsgMSkgKyBqKSAqIDM7XG4gICAgICAgIGFycltpZHhdID0gdng7XG4gICAgICAgIGFycltpZHggKyAxXSA9IE1hdGgubWF4KEJPQVJEX1NVUkZBQ0VfWSArIDAuMDEsIHZ5KTtcbiAgICAgICAgYXJyW2lkeCArIDJdID0gdno7XG4gICAgICB9XG4gICAgfVxuXG4gICAgcG9zQXR0ci5uZWVkc1VwZGF0ZSA9IHRydWU7XG4gICAgaW5zdC5ib2R5R2VvLmNvbXB1dGVWZXJ0ZXhOb3JtYWxzKCk7XG4gIH1cblxuICAvKipcbiAgICogU2V0IHN3YWxsb3dpbmcgc3RhdGUgZm9yIGEgc3BlY2lmaWMgc25ha2UgKGNhbGxlZCBkdXJpbmcgc3dhbGxvd2luZyBhbmltYXRpb24pLlxuICAgKi9cbiAgcHVibGljIHNldFN3YWxsb3dTdGF0ZShoZWFkU3F1YXJlOiBudW1iZXIsIGJ1bGdlVDogbnVtYmVyLCBidWxnZVN0cmVuZ3RoOiBudW1iZXIsIGphd09wZW46IG51bWJlcik6IHZvaWQge1xuICAgIGNvbnN0IGluc3QgPSB0aGlzLmluc3RhbmNlcy5nZXQoaGVhZFNxdWFyZSk7XG4gICAgaWYgKCFpbnN0KSByZXR1cm47XG4gICAgaW5zdC5idWxnZVQgPSBidWxnZVQ7XG4gICAgaW5zdC5idWxnZVN0cmVuZ3RoID0gYnVsZ2VTdHJlbmd0aDtcbiAgICBpbnN0Lmphd09wZW4gPSBqYXdPcGVuO1xuICAgIGluc3QuamF3R3JvdXAucm90YXRpb24ueCA9IGphd09wZW4gKiAwLjk7IC8vIFdpZGUgb3BlbiBndWxwaW5nIGphdyFcbiAgICB0aGlzLnVwZGF0ZVNuYWtlQm9keUdlb21ldHJ5KGluc3QpO1xuICB9XG5cbiAgcHVibGljIGdldFNwaW5lUG9pbnQoaGVhZFNxdWFyZTogbnVtYmVyLCB0OiBudW1iZXIpOiBUSFJFRS5WZWN0b3IzIHtcbiAgICBjb25zdCBpbnN0ID0gdGhpcy5pbnN0YW5jZXMuZ2V0KGhlYWRTcXVhcmUpO1xuICAgIGlmICghaW5zdCkgcmV0dXJuIG5ldyBUSFJFRS5WZWN0b3IzKCk7XG4gICAgY29uc3QgY2xhbXBlZCA9IE1hdGgubWF4KDAsIE1hdGgubWluKDEsIHQpKTtcbiAgICBjb25zdCBpZHhGbG9hdCA9IGNsYW1wZWQgKiBpbnN0LnR1YnVsYXJTZWdzO1xuICAgIGNvbnN0IGkwID0gTWF0aC5mbG9vcihpZHhGbG9hdCk7XG4gICAgY29uc3QgaTEgPSBNYXRoLm1pbihpbnN0LnR1YnVsYXJTZWdzLCBpMCArIDEpO1xuICAgIGNvbnN0IGZyYWMgPSBpZHhGbG9hdCAtIGkwO1xuICAgIHJldHVybiBpbnN0LnNwaW5lUG9pbnRzW2kwXS5jbG9uZSgpLmxlcnAoaW5zdC5zcGluZVBvaW50c1tpMV0sIGZyYWMpO1xuICB9XG5cbiAgcHVibGljIHVwZGF0ZUlkbGUoZWxhcHNlZDogbnVtYmVyKTogdm9pZCB7XG4gICAgZm9yIChjb25zdCBpbnN0IG9mIHRoaXMuaW5zdGFuY2VzLnZhbHVlcygpKSB7XG4gICAgICBjb25zdCBwID0gZWxhcHNlZCAqIDIuMiArIGluc3QucGhhc2VPZmZzZXQ7XG4gICAgICAvLyBTdWJ0bGUgbGl2aW5nIGJyZWF0aCBzd2F5IG9uIGhlYWRcbiAgICAgIGluc3QuaGVhZEdyb3VwLnBvc2l0aW9uLnkgPSBpbnN0LmJhc2VIZWFkUG9zLnkgKyBNYXRoLnNpbihwKSAqIDAuMDE4O1xuICAgICAgLy8gUGVyaW9kaWMgdG9uZ3VlIGZsaWNrXG4gICAgICBjb25zdCBmbGlja0N5Y2xlID0gKGVsYXBzZWQgKiAwLjU1ICsgaW5zdC5waGFzZU9mZnNldCkgJSAzLjQ7XG4gICAgICBjb25zdCBzaG93VG9uZ3VlID0gZmxpY2tDeWNsZSA8IDAuMzUgJiYgaW5zdC5qYXdPcGVuIDwgMC4xO1xuICAgICAgaW5zdC50b25ndWVNZXNoLnZpc2libGUgPSBzaG93VG9uZ3VlO1xuICAgICAgaWYgKHNob3dUb25ndWUpIHtcbiAgICAgICAgaW5zdC50b25ndWVNZXNoLnNjYWxlLnogPSBpbnN0LnRvbmd1ZU1lc2guc2NhbGUueCAqICgwLjcgKyAwLjMgKiBNYXRoLnNpbihmbGlja0N5Y2xlICogTWF0aC5QSSAqIDEyKSk7XG4gICAgICB9XG4gICAgICAvLyBLZWVwIGphdyBhbmdsZSBzeW5jZWRcbiAgICAgIGluc3QuamF3R3JvdXAucm90YXRpb24ueCA9IGluc3QuamF3T3BlbiAqIDAuOTtcbiAgICB9XG4gIH1cbn1cbiIsICJpbXBvcnQgKiBhcyBUSFJFRSBmcm9tICd0aHJlZSc7XG5pbXBvcnQgeyBHTFRGTG9hZGVyIH0gZnJvbSAndGhyZWUvYWRkb25zL2xvYWRlcnMvR0xURkxvYWRlci5qcyc7XG5cbmludGVyZmFjZSBEaWVBbmltIHtcbiAgbWVzaDogVEhSRUUuT2JqZWN0M0Q7XG4gIHN0YXJ0UG9zOiBUSFJFRS5WZWN0b3IzO1xuICBlbmRQb3M6IFRIUkVFLlZlY3RvcjM7XG4gIHN0YXJ0Um90OiBUSFJFRS5FdWxlcjtcbiAgdGFyZ2V0Um90WDogbnVtYmVyO1xuICB0YXJnZXRSb3RZOiBudW1iZXI7XG4gIHNwaW5UdXJuc1g6IG51bWJlcjtcbiAgc3BpblR1cm5zWTogbnVtYmVyO1xuICBib3VuY2VQaGFzZTogbnVtYmVyO1xufVxuXG4vKipcbiAqIE1hcHMgZGhheWFrYXR0YWkgZmFjZSB2YWx1ZSAoMCwgMSwgMiwgMyBkb3RzKSB0byB0aGUgWC1heGlzIHJvdGF0aW9uXG4gKiB0aGF0IHB1dHMgdGhhdCBmYWNlIHBvaW50aW5nIHN0cmFpZ2h0IFVQICgrWSkgdG93YXJkIHRoZSB0cmF5IGNhbWVyYS5cbiAqIFZlcmlmaWVkIGFnYWluc3QgZGhheWFrYXR0YWkuZ2xiIGdlb21ldHJ5OlxuICogICAwIGRvdHMgKGJsYW5rKSA9ICtZIGZhY2UgLT4gcm90WCA9IDBcbiAqICAgMSBkb3QgICAgICAgICAgPSAtWiBmYWNlIC0+IHJvdFggPSArUEkvMlxuICogICAyIGRvdHMgICAgICAgICA9IC1ZIGZhY2UgLT4gcm90WCA9IFBJXG4gKiAgIDMgZG90cyAgICAgICAgID0gK1ogZmFjZSAtPiByb3RYID0gLVBJLzJcbiAqL1xuZnVuY3Rpb24gZmFjZVRvVGFyZ2V0Um90WChmYWNlOiAwIHwgMSB8IDIgfCAzKTogbnVtYmVyIHtcbiAgc3dpdGNoIChmYWNlKSB7XG4gICAgY2FzZSAwOlxuICAgICAgcmV0dXJuIDA7XG4gICAgY2FzZSAxOlxuICAgICAgcmV0dXJuIE1hdGguUEkgKiAwLjU7XG4gICAgY2FzZSAyOlxuICAgICAgcmV0dXJuIE1hdGguUEk7XG4gICAgY2FzZSAzOlxuICAgICAgcmV0dXJuIC1NYXRoLlBJICogMC41O1xuICB9XG59XG5cbmV4cG9ydCBjbGFzcyBEaWNlVHJheTNEIHtcbiAgcHJpdmF0ZSBjYW52YXM6IEhUTUxDYW52YXNFbGVtZW50O1xuICBwcml2YXRlIHJlbmRlcmVyOiBUSFJFRS5XZWJHTFJlbmRlcmVyO1xuICBwcml2YXRlIHNjZW5lOiBUSFJFRS5TY2VuZTtcbiAgcHJpdmF0ZSBjYW1lcmE6IFRIUkVFLlBlcnNwZWN0aXZlQ2FtZXJhO1xuICBwcml2YXRlIGRpZTE6IFRIUkVFLk9iamVjdDNEIHwgbnVsbCA9IG51bGw7XG4gIHByaXZhdGUgZGllMjogVEhSRUUuT2JqZWN0M0QgfCBudWxsID0gbnVsbDtcblxuICBwcml2YXRlIHJvbGxpbmcgPSBmYWxzZTtcbiAgcHJpdmF0ZSByb2xsRWxhcHNlZCA9IDA7XG4gIHByaXZhdGUgcmVhZG9ubHkgcm9sbER1cmF0aW9uID0gMC44ODtcbiAgcHJpdmF0ZSBhbmltczogRGllQW5pbVtdID0gW107XG4gIHByaXZhdGUgb25Sb2xsQ29tcGxldGU6ICgoKSA9PiB2b2lkKSB8IG51bGwgPSBudWxsO1xuICBwcml2YXRlIGlkbGVUaW1lID0gMDtcblxuICBjb25zdHJ1Y3RvcihjYW52YXM6IEhUTUxDYW52YXNFbGVtZW50KSB7XG4gICAgdGhpcy5jYW52YXMgPSBjYW52YXM7XG4gICAgdGhpcy5yZW5kZXJlciA9IG5ldyBUSFJFRS5XZWJHTFJlbmRlcmVyKHtcbiAgICAgIGNhbnZhcyxcbiAgICAgIGFudGlhbGlhczogdHJ1ZSxcbiAgICAgIGFscGhhOiB0cnVlLFxuICAgICAgcG93ZXJQcmVmZXJlbmNlOiAnaGlnaC1wZXJmb3JtYW5jZScsXG4gICAgfSk7XG4gICAgdGhpcy5yZW5kZXJlci5zZXRQaXhlbFJhdGlvKE1hdGgubWluKHdpbmRvdy5kZXZpY2VQaXhlbFJhdGlvIHx8IDEsIDIpKTtcbiAgICB0aGlzLnJlbmRlcmVyLm91dHB1dENvbG9yU3BhY2UgPSBUSFJFRS5TUkdCQ29sb3JTcGFjZTtcbiAgICB0aGlzLnJlbmRlcmVyLnRvbmVNYXBwaW5nID0gVEhSRUUuQUNFU0ZpbG1pY1RvbmVNYXBwaW5nO1xuICAgIHRoaXMucmVuZGVyZXIudG9uZU1hcHBpbmdFeHBvc3VyZSA9IDEuMjU7XG4gICAgdGhpcy5yZW5kZXJlci5zaGFkb3dNYXAuZW5hYmxlZCA9IHRydWU7XG4gICAgdGhpcy5yZW5kZXJlci5zaGFkb3dNYXAudHlwZSA9IFRIUkVFLlBDRlNoYWRvd01hcDtcblxuICAgIHRoaXMuc2NlbmUgPSBuZXcgVEhSRUUuU2NlbmUoKTtcblxuICAgIC8vIFNsaWdodCB0b3AtZG93biAzRCBhbmdsZSBsb29raW5nIGludG8gdGhlIHZlbHZldCBkaWNlIHRyYXlcbiAgICB0aGlzLmNhbWVyYSA9IG5ldyBUSFJFRS5QZXJzcGVjdGl2ZUNhbWVyYSgzNCwgMi4xLCAwLjEsIDMwKTtcbiAgICB0aGlzLmNhbWVyYS5wb3NpdGlvbi5zZXQoMCwgNi40LCAyLjMpO1xuICAgIHRoaXMuY2FtZXJhLmxvb2tBdCgwLCAwLjEsIDApO1xuXG4gICAgLy8gV2FybSBzdHVkaW8gbGlnaHRpbmcgZm9yIGdsZWFtaW5nIG1ldGFsbGljIGJyYXNzIGRpY2VcbiAgICBjb25zdCBoZW1pID0gbmV3IFRIUkVFLkhlbWlzcGhlcmVMaWdodCgweGZmZjRkNiwgMHgzYjIzMTAsIDEuODUpO1xuICAgIHRoaXMuc2NlbmUuYWRkKGhlbWkpO1xuXG4gICAgY29uc3Qga2V5ID0gbmV3IFRIUkVFLkRpcmVjdGlvbmFsTGlnaHQoMHhmZmU5YmEsIDMuMik7XG4gICAga2V5LnBvc2l0aW9uLnNldCgyLjgsIDcuNSwgMy4yKTtcbiAgICBrZXkuY2FzdFNoYWRvdyA9IHRydWU7XG4gICAga2V5LnNoYWRvdy5tYXBTaXplLnNldCg1MTIsIDUxMik7XG4gICAga2V5LnNoYWRvdy5jYW1lcmEubGVmdCA9IC00O1xuICAgIGtleS5zaGFkb3cuY2FtZXJhLnJpZ2h0ID0gNDtcbiAgICBrZXkuc2hhZG93LmNhbWVyYS50b3AgPSAzO1xuICAgIGtleS5zaGFkb3cuY2FtZXJhLmJvdHRvbSA9IC0zO1xuICAgIHRoaXMuc2NlbmUuYWRkKGtleSk7XG5cbiAgICBjb25zdCByaW0gPSBuZXcgVEhSRUUuRGlyZWN0aW9uYWxMaWdodCgweGZmY2Y3MCwgMS40KTtcbiAgICByaW0ucG9zaXRpb24uc2V0KC0zLjUsIDQuMCwgLTIuNSk7XG4gICAgdGhpcy5zY2VuZS5hZGQocmltKTtcblxuICAgIC8vIFNoYWRvdy1jYXRjaGluZyB0cmFuc3BhcmVudCBmbG9vciBwbGFuZSBpbnNpZGUgdGhlIHZlbHZldCB0cmF5XG4gICAgY29uc3Qgc2hhZG93UGxhbmUgPSBuZXcgVEhSRUUuTWVzaChcbiAgICAgIG5ldyBUSFJFRS5QbGFuZUdlb21ldHJ5KDEyLCA2KSxcbiAgICAgIG5ldyBUSFJFRS5TaGFkb3dNYXRlcmlhbCh7IG9wYWNpdHk6IDAuNDIgfSlcbiAgICApO1xuICAgIHNoYWRvd1BsYW5lLnJvdGF0aW9uLnggPSAtTWF0aC5QSSAvIDI7XG4gICAgc2hhZG93UGxhbmUucG9zaXRpb24ueSA9IDA7XG4gICAgc2hhZG93UGxhbmUucmVjZWl2ZVNoYWRvdyA9IHRydWU7XG4gICAgdGhpcy5zY2VuZS5hZGQoc2hhZG93UGxhbmUpO1xuXG4gICAgY2FudmFzLmFkZEV2ZW50TGlzdGVuZXIoJ3dlYmdsY29udGV4dGxvc3QnLCAoZSkgPT4gZS5wcmV2ZW50RGVmYXVsdCgpKTtcbiAgICB0aGlzLnJlc2l6ZSgpO1xuICB9XG5cbiAgcHVibGljIGFzeW5jIGxvYWRNb2RlbHMoKTogUHJvbWlzZTx2b2lkPiB7XG4gICAgY29uc3QgbG9hZGVyID0gbmV3IEdMVEZMb2FkZXIoKTtcbiAgICBsZXQgYmFzZURpZTogVEhSRUUuT2JqZWN0M0Q7XG4gICAgdHJ5IHtcbiAgICAgIGNvbnN0IGdsdGYgPSBhd2FpdCBsb2FkZXIubG9hZEFzeW5jKCdhc3NldHMvbW9kZWxzL2RoYXlha2F0dGFpLmdsYicpO1xuICAgICAgYmFzZURpZSA9IGdsdGYuc2NlbmU7XG4gICAgfSBjYXRjaCB7XG4gICAgICBiYXNlRGllID0gdGhpcy5jcmVhdGVGYWxsYmFja0RpZSgpO1xuICAgIH1cblxuICAgIGNvbnN0IHNldHVwRGllID0gKHg6IG51bWJlciwgejogbnVtYmVyLCByb3RZOiBudW1iZXIsIGluaXRpYWxGYWNlOiAwIHwgMSB8IDIgfCAzKSA9PiB7XG4gICAgICBjb25zdCBkID0gYmFzZURpZS5jbG9uZSh0cnVlKTtcbiAgICAgIGQudHJhdmVyc2UoKG9iaikgPT4ge1xuICAgICAgICBpZiAoKG9iaiBhcyBUSFJFRS5NZXNoKS5pc01lc2gpIHtcbiAgICAgICAgICBjb25zdCBtID0gb2JqIGFzIFRIUkVFLk1lc2g7XG4gICAgICAgICAgbS5jYXN0U2hhZG93ID0gdHJ1ZTtcbiAgICAgICAgICBtLnJlY2VpdmVTaGFkb3cgPSB0cnVlO1xuICAgICAgICB9XG4gICAgICB9KTtcbiAgICAgIGQucG9zaXRpb24uc2V0KHgsIDAuMzksIHopO1xuICAgICAgZC5yb3RhdGlvbi5zZXQoZmFjZVRvVGFyZ2V0Um90WChpbml0aWFsRmFjZSksIHJvdFksIDApO1xuICAgICAgdGhpcy5zY2VuZS5hZGQoZCk7XG4gICAgICByZXR1cm4gZDtcbiAgICB9O1xuXG4gICAgdGhpcy5kaWUxID0gc2V0dXBEaWUoLTEuMzgsIC0wLjA1LCAwLjA4LCAxKTtcbiAgICB0aGlzLmRpZTIgPSBzZXR1cERpZSgxLjM4LCAwLjA4LCAtMC4xNCwgMik7XG4gIH1cblxuICBwcml2YXRlIGNyZWF0ZUZhbGxiYWNrRGllKCk6IFRIUkVFLkdyb3VwIHtcbiAgICBjb25zdCBnID0gbmV3IFRIUkVFLkdyb3VwKCk7XG4gICAgY29uc3QgYm94ID0gbmV3IFRIUkVFLk1lc2goXG4gICAgICBuZXcgVEhSRUUuQm94R2VvbWV0cnkoMi4zLCAwLjcyLCAwLjcyKSxcbiAgICAgIG5ldyBUSFJFRS5NZXNoU3RhbmRhcmRNYXRlcmlhbCh7IGNvbG9yOiAweGQ5YTczZSwgbWV0YWxuZXNzOiAwLjg1LCByb3VnaG5lc3M6IDAuMjggfSlcbiAgICApO1xuICAgIGcuYWRkKGJveCk7XG4gICAgcmV0dXJuIGc7XG4gIH1cblxuICBwdWJsaWMgcmVzaXplKCk6IHZvaWQge1xuICAgIGNvbnN0IHBhcmVudCA9IHRoaXMuY2FudmFzLnBhcmVudEVsZW1lbnQ7XG4gICAgaWYgKCFwYXJlbnQpIHJldHVybjtcbiAgICBjb25zdCB3ID0gTWF0aC5tYXgoMTIwLCBwYXJlbnQuY2xpZW50V2lkdGgpO1xuICAgIGNvbnN0IGggPSBNYXRoLm1heCg4MCwgcGFyZW50LmNsaWVudEhlaWdodCk7XG4gICAgdGhpcy5jYW1lcmEuYXNwZWN0ID0gdyAvIGg7XG4gICAgdGhpcy5jYW1lcmEudXBkYXRlUHJvamVjdGlvbk1hdHJpeCgpO1xuICAgIHRoaXMucmVuZGVyZXIuc2V0U2l6ZSh3LCBoLCBmYWxzZSk7XG4gIH1cblxuICBwdWJsaWMgc3RhcnRSb2xsKGQxOiAwIHwgMSB8IDIgfCAzLCBkMjogMCB8IDEgfCAyIHwgMywgb25Db21wbGV0ZTogKCkgPT4gdm9pZCk6IHZvaWQge1xuICAgIHRoaXMub25Sb2xsQ29tcGxldGUgPSBvbkNvbXBsZXRlO1xuICAgIHRoaXMucm9sbGluZyA9IHRydWU7XG4gICAgdGhpcy5yb2xsRWxhcHNlZCA9IDA7XG5cbiAgICBpZiAoIXRoaXMuZGllMSB8fCAhdGhpcy5kaWUyKSB7XG4gICAgICB0aGlzLnJvbGxpbmcgPSBmYWxzZTtcbiAgICAgIG9uQ29tcGxldGUoKTtcbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICBjb25zdCByMXkgPSAoTWF0aC5yYW5kb20oKSAtIDAuNSkgKiAwLjM4O1xuICAgIGNvbnN0IHIyeSA9IChNYXRoLnJhbmRvbSgpIC0gMC41KSAqIDAuMzg7XG5cbiAgICB0aGlzLmFuaW1zID0gW1xuICAgICAge1xuICAgICAgICBtZXNoOiB0aGlzLmRpZTEsXG4gICAgICAgIHN0YXJ0UG9zOiB0aGlzLmRpZTEucG9zaXRpb24uY2xvbmUoKSxcbiAgICAgICAgZW5kUG9zOiBuZXcgVEhSRUUuVmVjdG9yMygtMS4zOCArIChNYXRoLnJhbmRvbSgpIC0gMC41KSAqIDAuMjQsIDAuMzksIChNYXRoLnJhbmRvbSgpIC0gMC41KSAqIDAuMzgpLFxuICAgICAgICBzdGFydFJvdDogdGhpcy5kaWUxLnJvdGF0aW9uLmNsb25lKCksXG4gICAgICAgIHRhcmdldFJvdFg6IGZhY2VUb1RhcmdldFJvdFgoZDEpLFxuICAgICAgICB0YXJnZXRSb3RZOiByMXksXG4gICAgICAgIHNwaW5UdXJuc1g6IDMgKyBNYXRoLmZsb29yKE1hdGgucmFuZG9tKCkgKiAyKSxcbiAgICAgICAgc3BpblR1cm5zWTogMSxcbiAgICAgICAgYm91bmNlUGhhc2U6IDAuMCxcbiAgICAgIH0sXG4gICAgICB7XG4gICAgICAgIG1lc2g6IHRoaXMuZGllMixcbiAgICAgICAgc3RhcnRQb3M6IHRoaXMuZGllMi5wb3NpdGlvbi5jbG9uZSgpLFxuICAgICAgICBlbmRQb3M6IG5ldyBUSFJFRS5WZWN0b3IzKDEuMzggKyAoTWF0aC5yYW5kb20oKSAtIDAuNSkgKiAwLjI0LCAwLjM5LCAoTWF0aC5yYW5kb20oKSAtIDAuNSkgKiAwLjM4KSxcbiAgICAgICAgc3RhcnRSb3Q6IHRoaXMuZGllMi5yb3RhdGlvbi5jbG9uZSgpLFxuICAgICAgICB0YXJnZXRSb3RYOiBmYWNlVG9UYXJnZXRSb3RYKGQyKSxcbiAgICAgICAgdGFyZ2V0Um90WTogcjJ5LFxuICAgICAgICBzcGluVHVybnNYOiA0ICsgTWF0aC5mbG9vcihNYXRoLnJhbmRvbSgpICogMiksXG4gICAgICAgIHNwaW5UdXJuc1k6IC0xLFxuICAgICAgICBib3VuY2VQaGFzZTogMC4xOCxcbiAgICAgIH0sXG4gICAgXTtcbiAgfVxuXG4gIHB1YmxpYyB1cGRhdGUoZHQ6IG51bWJlcik6IHZvaWQge1xuICAgIHRoaXMuaWRsZVRpbWUgKz0gZHQ7XG5cbiAgICBpZiAodGhpcy5yb2xsaW5nKSB7XG4gICAgICB0aGlzLnJvbGxFbGFwc2VkICs9IGR0O1xuICAgICAgY29uc3QgdCA9IE1hdGgubWluKDEsIHRoaXMucm9sbEVsYXBzZWQgLyB0aGlzLnJvbGxEdXJhdGlvbik7XG4gICAgICBjb25zdCBlYXNlT3V0ID0gMSAtIE1hdGgucG93KDEgLSB0LCAzKTtcblxuICAgICAgZm9yIChjb25zdCBhIG9mIHRoaXMuYW5pbXMpIHtcbiAgICAgICAgLy8gSG9yaXpvbnRhbCBzbGlkZSBhY3Jvc3MgdmVsdmV0IHRyYXlcbiAgICAgICAgYS5tZXNoLnBvc2l0aW9uLnggPSBUSFJFRS5NYXRoVXRpbHMubGVycChhLnN0YXJ0UG9zLngsIGEuZW5kUG9zLngsIGVhc2VPdXQpO1xuICAgICAgICBhLm1lc2gucG9zaXRpb24ueiA9IFRIUkVFLk1hdGhVdGlscy5sZXJwKGEuc3RhcnRQb3MueiwgYS5lbmRQb3MueiwgZWFzZU91dCk7XG5cbiAgICAgICAgLy8gTXVsdGktYm91bmNlIHZlcnRpY2FsIGFyY1xuICAgICAgICBjb25zdCBib3VuY2UgPSBNYXRoLmFicyhNYXRoLnNpbigodCAqIDIuNiArIGEuYm91bmNlUGhhc2UpICogTWF0aC5QSSkpICogKDEgLSB0KSAqIDEuNDU7XG4gICAgICAgIGEubWVzaC5wb3NpdGlvbi55ID0gMC4zOSArIGJvdW5jZTtcblxuICAgICAgICAvLyBUdW1ibGluZyByb3RhdGlvbiBzZXR0bGluZyBjbGVhbmx5IG9udG8gdGhlIHJvbGxlZCBmYWNlXG4gICAgICAgIGNvbnN0IHRvdGFsWCA9IGEudGFyZ2V0Um90WCArIGEuc3BpblR1cm5zWCAqIE1hdGguUEkgKiAyO1xuICAgICAgICBhLm1lc2gucm90YXRpb24ueCA9IFRIUkVFLk1hdGhVdGlscy5sZXJwKGEuc3RhcnRSb3QueCwgdG90YWxYLCBlYXNlT3V0KTtcbiAgICAgICAgYS5tZXNoLnJvdGF0aW9uLnkgPSBUSFJFRS5NYXRoVXRpbHMubGVycChhLnN0YXJ0Um90LnksIGEudGFyZ2V0Um90WSArIGEuc3BpblR1cm5zWSAqIE1hdGguUEkgKiAyLCBlYXNlT3V0KTtcbiAgICAgICAgYS5tZXNoLnJvdGF0aW9uLnogPSBNYXRoLnNpbih0ICogTWF0aC5QSSAqIDMpICogKDEgLSB0KSAqIDAuMzI7XG4gICAgICB9XG5cbiAgICAgIGlmICh0ID49IDEpIHtcbiAgICAgICAgZm9yIChjb25zdCBhIG9mIHRoaXMuYW5pbXMpIHtcbiAgICAgICAgICBhLm1lc2gucG9zaXRpb24uY29weShhLmVuZFBvcyk7XG4gICAgICAgICAgYS5tZXNoLnJvdGF0aW9uLnNldChhLnRhcmdldFJvdFgsIGEudGFyZ2V0Um90WSwgMCk7XG4gICAgICAgIH1cbiAgICAgICAgdGhpcy5yb2xsaW5nID0gZmFsc2U7XG4gICAgICAgIGNvbnN0IGNiID0gdGhpcy5vblJvbGxDb21wbGV0ZTtcbiAgICAgICAgdGhpcy5vblJvbGxDb21wbGV0ZSA9IG51bGw7XG4gICAgICAgIGNiPy4oKTtcbiAgICAgIH1cbiAgICB9IGVsc2UgaWYgKHRoaXMuZGllMSAmJiB0aGlzLmRpZTIpIHtcbiAgICAgIC8vIFZlcnkgZ2VudGxlIGdsZWFtaW5nIGJyZWF0aGluZyB0aWx0IHdoaWxlIHdhaXRpbmcgZm9yIHRhcFxuICAgICAgdGhpcy5kaWUxLnBvc2l0aW9uLnkgPSAwLjM5ICsgTWF0aC5zaW4odGhpcy5pZGxlVGltZSAqIDIuMikgKiAwLjAxMjtcbiAgICAgIHRoaXMuZGllMi5wb3NpdGlvbi55ID0gMC4zOSArIE1hdGguc2luKHRoaXMuaWRsZVRpbWUgKiAyLjIgKyAxLjEpICogMC4wMTI7XG4gICAgfVxuXG4gICAgdGhpcy5yZW5kZXJlci5yZW5kZXIodGhpcy5zY2VuZSwgdGhpcy5jYW1lcmEpO1xuICB9XG59XG4iLCAiaW1wb3J0IEVuZ2luZSBmcm9tICcuLi9lbmdpbmUuanMnO1xuaW1wb3J0IHsgUEFMRVRURV9CWV9JRCwgUExBWUVSX1BBTEVUVEVTIH0gZnJvbSAnLi4vYm9hcmREYXRhJztcbmltcG9ydCB7IHNhZmVMb2FkU2V0dGluZywgc2FmZVNhdmVTZXR0aW5nIH0gZnJvbSAnLi4vcGxhdGZvcm0nO1xuXG5jb25zdCBFID0gRW5naW5lO1xuZXhwb3J0IGNvbnN0ICQgPSAoaWQ6IHN0cmluZykgPT4gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoaWQpIGFzIEhUTUxFbGVtZW50O1xuZXhwb3J0IGNvbnN0IGVzYyA9IChzOiB1bmtub3duKSA9PlxuICBTdHJpbmcocykucmVwbGFjZSgvWyY8PlwiXS9nLCAoYykgPT4gKHsgJyYnOiAnJmFtcDsnLCAnPCc6ICcmbHQ7JywgJz4nOiAnJmd0OycsICdcIic6ICcmcXVvdDsnIH1bY10gYXMgc3RyaW5nKSk7XG5leHBvcnQgY29uc3Qgb3JkaW5hbCA9IChuOiBudW1iZXIpID0+IG4gKyAoKHsgMTogJ3N0JywgMjogJ25kJywgMzogJ3JkJyB9IGFzIFJlY29yZDxudW1iZXIsIHN0cmluZz4pW25dIHx8ICd0aCcpO1xuXG4vKiogVGhlIGNvbXB1dGVyIHBsYXllcidzIGljb24sIHRoZSBzYW1lIHBpY3R1cmUgYXMgaW4gdGhlIDJEIGdhbWUuICovXG5leHBvcnQgY29uc3QgQk9UID0gJzxpbWcgY2xhc3M9XCJib3RcIiBzcmM9XCJhc3NldHMvaW1hZ2VzL3JvYm90LnN2Z1wiIGFsdD1cImNvbXB1dGVyXCI+JztcblxuZXhwb3J0IGNvbnN0IE5BTUVTOiBSZWNvcmQ8c3RyaW5nLCBzdHJpbmc+ID0gT2JqZWN0LmZyb21FbnRyaWVzKFBMQVlFUl9QQUxFVFRFUy5tYXAoKHApID0+IFtwLmlkLCBwLm5hbWVdKSk7XG5jb25zdCBjc3NPZiA9IChjb2xvcjogc3RyaW5nKSA9PiBQQUxFVFRFX0JZX0lELmdldChjb2xvcik/LmNzc0NvbG9yID8/ICcjYzhhMDUwJztcbi8qKiBBIHJvdW5kIGpld2VsIHN3YXRjaCBmb3IgYSBwYXduIGNvbG91ciAoc3RhbmRzIGluIGZvciB0aGUgMkQgZ2FtZSdzIGNvaW4gcGljdHVyZSkuICovXG5leHBvcnQgY29uc3QgZ2VtID0gKGNvbG9yOiBzdHJpbmcsIGNscyA9ICdnZW0nKSA9PiBgPHNwYW4gY2xhc3M9XCIke2Nsc31cIiBzdHlsZT1cIi0tZ2VtOiR7Y3NzT2YoY29sb3IpfVwiPjwvc3Bhbj5gO1xuXG5leHBvcnQgaW50ZXJmYWNlIFNlYXQge1xuICBjb2xvcjogc3RyaW5nO1xuICBuYW1lOiBzdHJpbmc7XG4gIGF1dG86IGJvb2xlYW47XG59XG5leHBvcnQgaW50ZXJmYWNlIFNldHVwU3RhdGUge1xuICBjb3VudDogbnVtYmVyO1xuICBzZWF0czogU2VhdFtdO1xufVxuXG5jb25zdCBTRVRVUF9LRVkgPSAncHAzZF9zZXR1cCc7XG5jb25zdCBpc0RlZmF1bHROYW1lID0gKG46IHN0cmluZykgPT4gIW4gfHwgT2JqZWN0LnZhbHVlcyhOQU1FUykuaW5jbHVkZXMobikgfHwgWydHb2xkJywgJ1B1cnBsZSddLmluY2x1ZGVzKG4pO1xuXG5leHBvcnQgY2xhc3MgSHVkQ29udHJvbGxlciB7XG4gIHByaXZhdGUgYmFubmVyVGltZXI6IG51bWJlciB8IG51bGwgPSBudWxsO1xuICBwcml2YXRlIHRvYXN0VGltZXI6IG51bWJlciB8IG51bGwgPSBudWxsO1xuICBwdWJsaWMgc2VhdHNTdDogU2V0dXBTdGF0ZSA9IHRoaXMubG9hZFNlYXRzKCk7XG5cbiAgY29uc3RydWN0b3IoKSB7XG4gICAgJCgnc2xTJykuaW5uZXJIVE1MID0gT2JqZWN0LmVudHJpZXMoRS5TTkFLRVMgYXMgUmVjb3JkPHN0cmluZywgbnVtYmVyPilcbiAgICAgIC5tYXAoKFthLCBiXSkgPT4gYDxzcGFuPlx1RDgzRFx1REMwRCAke2F9IFx1MjE5MiAke2J9PC9zcGFuPmApXG4gICAgICAuam9pbignJyk7XG4gICAgJCgnc2xMJykuaW5uZXJIVE1MID0gT2JqZWN0LmVudHJpZXMoRS5MQURERVJTIGFzIFJlY29yZDxzdHJpbmcsIG51bWJlcj4pXG4gICAgICAubWFwKChbYSwgYl0pID0+IGA8c3Bhbj5cdUQ4M0VcdURFOUMgJHthfSBcdTIxOTIgJHtifTwvc3Bhbj5gKVxuICAgICAgLmpvaW4oJycpO1xuICAgICgkKCdwQ291bnQnKSBhcyBIVE1MU2VsZWN0RWxlbWVudCkub25jaGFuZ2UgPSAoKSA9PiB7XG4gICAgICB0aGlzLnNlYXRzU3QuY291bnQgPSArKCQoJ3BDb3VudCcpIGFzIEhUTUxTZWxlY3RFbGVtZW50KS52YWx1ZTtcbiAgICAgIHRoaXMuc2F2ZVNlYXRzKCk7XG4gICAgICB0aGlzLmRyYXdTZWF0cygpO1xuICAgIH07XG4gICAgJCgncGlja0Nsb3NlJykub25jbGljayA9ICgpID0+IHRoaXMuaGlkZSgncGlja08nKTtcbiAgICBkb2N1bWVudC5xdWVyeVNlbGVjdG9yQWxsPEhUTUxJbnB1dEVsZW1lbnQ+KCdpbnB1dFtuYW1lPW1vZGVdJykuZm9yRWFjaCgocikgPT4ge1xuICAgICAgci5vbmNoYW5nZSA9ICgpID0+XG4gICAgICAgIFsnckVhY2gnLCAnclRvdGFsJ10uZm9yRWFjaCgoaWQpID0+ICQoaWQpLmNsYXNzTGlzdC50b2dnbGUoJ3MnLCAoJChpZCkucXVlcnlTZWxlY3RvcignaW5wdXQnKSBhcyBIVE1MSW5wdXRFbGVtZW50KS5jaGVja2VkKSk7XG4gICAgfSk7XG4gIH1cblxuICAvLyAtLS0tLS0tLS0tLS0tLS0tIG92ZXJsYXlzIC0tLS0tLS0tLS0tLS0tLS1cbiAgcHVibGljIHNob3coaWQ6IHN0cmluZyk6IHZvaWQge1xuICAgICQoaWQpLmNsYXNzTGlzdC5hZGQoJ3Nob3cnKTtcbiAgICBjb25zdCBjYXJkID0gJChpZCkucXVlcnlTZWxlY3RvcignLnRlbXBsZS1tb2RhbCcpIGFzIEhUTUxFbGVtZW50IHwgbnVsbDtcbiAgICBpZiAoY2FyZCkgY2FyZC5zY3JvbGxUb3AgPSAwO1xuICB9XG4gIHB1YmxpYyBoaWRlKGlkOiBzdHJpbmcpOiB2b2lkIHtcbiAgICAkKGlkKS5jbGFzc0xpc3QucmVtb3ZlKCdzaG93Jyk7XG4gIH1cbiAgcHVibGljIHNob3duKGlkOiBzdHJpbmcpOiBib29sZWFuIHtcbiAgICByZXR1cm4gJChpZCkuY2xhc3NMaXN0LmNvbnRhaW5zKCdzaG93Jyk7XG4gIH1cbiAgcHVibGljIG92ZXJsYXlPcGVuKCk6IGJvb2xlYW4ge1xuICAgIHJldHVybiAhIWRvY3VtZW50LnF1ZXJ5U2VsZWN0b3IoJy5vdmVybGF5LnNob3cnKTtcbiAgfVxuICBwdWJsaWMgY2xvc2VPdmVybGF5cygpOiB2b2lkIHtcbiAgICBkb2N1bWVudC5xdWVyeVNlbGVjdG9yQWxsKCcub3ZlcmxheS5zaG93JykuZm9yRWFjaCgobykgPT4gby5jbGFzc0xpc3QucmVtb3ZlKCdzaG93JykpO1xuICB9XG5cbiAgcHVibGljIHRvYXN0KHQ6IHN0cmluZywgbXMgPSAyNjAwKTogdm9pZCB7XG4gICAgY29uc3QgZWwgPSAkKCd0b2FzdCcpO1xuICAgIGVsLnRleHRDb250ZW50ID0gdDtcbiAgICBlbC5jbGFzc0xpc3QuYWRkKCdvbicpO1xuICAgIGlmICh0aGlzLnRvYXN0VGltZXIgIT09IG51bGwpIHdpbmRvdy5jbGVhclRpbWVvdXQodGhpcy50b2FzdFRpbWVyKTtcbiAgICB0aGlzLnRvYXN0VGltZXIgPSB3aW5kb3cuc2V0VGltZW91dCgoKSA9PiBlbC5jbGFzc0xpc3QucmVtb3ZlKCdvbicpLCBtcyk7XG4gIH1cblxuICBwdWJsaWMgc2hvd0Jhbm5lcih0ZXh0OiBzdHJpbmcsIHZhcmlhbnQ6ICdkZWZhdWx0JyB8ICdzbmFrZScgfCAnbGFkZGVyJyA9ICdkZWZhdWx0JywgZHVyYXRpb25NcyA9IDI2MDApOiB2b2lkIHtcbiAgICBjb25zdCBiID0gJCgnZXZlbnQtYmFubmVyJyk7XG4gICAgYi50ZXh0Q29udGVudCA9IHRleHQ7XG4gICAgYi5jbGFzc05hbWUgPSBgdmlzaWJsZSAke3ZhcmlhbnQgPT09ICdkZWZhdWx0JyA/ICcnIDogdmFyaWFudH1gO1xuICAgIGlmICh0aGlzLmJhbm5lclRpbWVyICE9PSBudWxsKSB3aW5kb3cuY2xlYXJUaW1lb3V0KHRoaXMuYmFubmVyVGltZXIpO1xuICAgIHRoaXMuYmFubmVyVGltZXIgPSB3aW5kb3cuc2V0VGltZW91dCgoKSA9PiB7XG4gICAgICBiLmNsYXNzTGlzdC5yZW1vdmUoJ3Zpc2libGUnKTtcbiAgICAgIHRoaXMuYmFubmVyVGltZXIgPSBudWxsO1xuICAgIH0sIGR1cmF0aW9uTXMpO1xuICB9XG5cbiAgcHVibGljIGNvbmZpcm1Cb3godGl0bGU6IHN0cmluZywgbXNnOiBzdHJpbmcsIG9rID0gJ09LJywgY2FuY2VsOiBzdHJpbmcgfCBudWxsID0gJ0NhbmNlbCcpOiBQcm9taXNlPGJvb2xlYW4+IHtcbiAgICByZXR1cm4gbmV3IFByb21pc2UoKHJlcykgPT4ge1xuICAgICAgJCgnY29uZlQnKS50ZXh0Q29udGVudCA9IHRpdGxlO1xuICAgICAgJCgnY29uZlAnKS50ZXh0Q29udGVudCA9IG1zZztcbiAgICAgICQoJ2NvbmZPaycpLnRleHRDb250ZW50ID0gb2s7XG4gICAgICAkKCdjb25mTm8nKS50ZXh0Q29udGVudCA9IGNhbmNlbCB8fCAnJztcbiAgICAgICQoJ2NvbmZObycpLnN0eWxlLmRpc3BsYXkgPSBjYW5jZWwgPyAnJyA6ICdub25lJztcbiAgICAgIHRoaXMuc2hvdygnY29uZk8nKTtcbiAgICAgIGNvbnN0IGRvbmUgPSAodjogYm9vbGVhbikgPT4ge1xuICAgICAgICB0aGlzLmhpZGUoJ2NvbmZPJyk7XG4gICAgICAgICQoJ2NvbmZPaycpLm9uY2xpY2sgPSAkKCdjb25mTm8nKS5vbmNsaWNrID0gbnVsbDtcbiAgICAgICAgcmVzKHYpO1xuICAgICAgfTtcbiAgICAgICQoJ2NvbmZPaycpLm9uY2xpY2sgPSAoKSA9PiBkb25lKHRydWUpO1xuICAgICAgJCgnY29uZk5vJykub25jbGljayA9ICgpID0+IGRvbmUoZmFsc2UpO1xuICAgIH0pO1xuICB9XG5cbiAgLy8gLS0tLS0tLS0tLS0tLS0tLSBzaWRlIHBhbmVsIC0tLS0tLS0tLS0tLS0tLS1cbiAgLyoqIERyYXdzIHRoZSBwbGF5ZXIgY2FyZHMsIHJvbGwgc3RyaXAsIGRpY2UgcHJvbXB0IGFuZCB0dXJuIGNhcmQgZnJvbSB0aGUgZW5naW5lIHN0YXRlIChhcyB0aGUgMkQgcmVmcmVzaCgpKS4gKi9cbiAgcHVibGljIHJlbmRlcihvOiB7XG4gICAgZzogYW55O1xuICAgIGRpc3A6IG51bWJlcltdO1xuICAgIGJ1c3k6IGJvb2xlYW47XG4gICAgYWN0b3I6IG51bWJlcjtcbiAgICBjYW5Sb2xsOiBib29sZWFuO1xuICAgIGNwdVJvbGxpbmc6IGJvb2xlYW47XG4gICAgbWVzc2FnZTogc3RyaW5nO1xuICAgIHJvbGxWYWw6IHN0cmluZztcbiAgfSk6IHZvaWQge1xuICAgIGNvbnN0IHsgZyB9ID0gbztcbiAgICBjb25zdCB0aSA9IG8uYnVzeSA/IG8uYWN0b3IgOiBnLnR1cm47XG4gICAgY29uc3QgcCA9IGcucGxheWVyc1t0aV07XG5cbiAgICAvLyBwbGF5ZXIgY2FyZHNcbiAgICBjb25zdCBncmlkID0gJCgncGxheWVycy1ncmlkJyk7XG4gICAgZ3JpZC5pbm5lckhUTUwgPSAnJztcbiAgICBnLnBsYXllcnMuZm9yRWFjaCgocTogYW55LCBpOiBudW1iZXIpID0+IHtcbiAgICAgIGNvbnN0IHBvcyA9IG8uYnVzeSA/IG8uZGlzcFtpXSA6IHEucG9zO1xuICAgICAgY29uc3QgcmsgPSBxLnJhbmsgJiYgIShvLmJ1c3kgJiYgaSA9PT0gdGkpID8gcS5yYW5rIDogbnVsbDtcbiAgICAgIGNvbnN0IHN0ID0gcmsgPyBgXHVEODNDXHVERkM2ICR7b3JkaW5hbChyayl9YCA6IHBvcyA9PT0gMCA/ICdcdTIzRjMgbmVlZHMgMScgOiBwb3MgPj0gRS5aT05FID8gYCR7cG9zfSBcdTAwQjcgMXMgb25seWAgOiBgU3F1YXJlICR7cG9zfWA7XG4gICAgICBjb25zdCBkID0gZG9jdW1lbnQuY3JlYXRlRWxlbWVudCgnZGl2Jyk7XG4gICAgICBkLmNsYXNzTmFtZSA9ICdwbGF5ZXItY2FyZCcgKyAoaSA9PT0gdGkgJiYgIWcub3ZlciA/ICcgYWN0aXZlJyA6ICcnKSArIChyayA/ICcgZmluaXNoZWQnIDogJycpO1xuICAgICAgZC5pbm5lckhUTUwgPSBgJHtnZW0ocS5jb2xvciwgJ2NvaW4tc3dhdGNoJyl9PGRpdiBjbGFzcz1cInBsYXllci1tZXRhXCI+PGRpdiBjbGFzcz1cInBsYXllci1uYW1lLXJvd1wiPiR7cS5hdXRvID8gQk9UIDogJyd9PHNwYW4gY2xhc3M9XCJwbmFtZVwiPiR7ZXNjKHEubmFtZSl9PC9zcGFuPjwvZGl2PjxkaXYgY2xhc3M9XCJwbGF5ZXItcG9zXCI+JHtzdH08L2Rpdj48L2Rpdj5gO1xuICAgICAgZ3JpZC5hcHBlbmRDaGlsZChkKTtcbiAgICB9KTtcblxuICAgIC8vIHJvbGwgc3RyaXBcbiAgICBjb25zdCBzID0gRS5zdHJpcChnKTtcbiAgICBjb25zdCBjaGlwcyA9ICQoJ3JvbGwtY2hpcHMnKTtcbiAgICBjb25zdCBub3RlcyA9ICQoJ3JvbGwtbm90ZXMnKTtcbiAgICBjaGlwcy5pbm5lckhUTUwgPSAnJztcbiAgICBub3Rlcy5pbm5lckhUTUwgPSAnJztcbiAgICBpZiAoIXMpIHtcbiAgICAgICQoJ3JvbGxzLXRpdGxlJykudGV4dENvbnRlbnQgPSAnUm9sbHMnO1xuICAgICAgJCgncm9sbHMtc3RhdHVzJykudGV4dENvbnRlbnQgPSAnJztcbiAgICB9IGVsc2Uge1xuICAgICAgJCgncm9sbHMtdGl0bGUnKS50ZXh0Q29udGVudCA9IGAke2cucGxheWVyc1tzLnBdLm5hbWV9J3Mgcm9sbHNgO1xuICAgICAgJCgncm9sbHMtc3RhdHVzJykudGV4dENvbnRlbnQgPSBzLmxpdmUgPyAncm9sbGluZ1x1MjAyNicgOiAndHVybiBvdmVyJztcbiAgICAgIHMucm9sbHMuZm9yRWFjaCgocjogYW55LCBrOiBudW1iZXIpID0+IHtcbiAgICAgICAgaWYgKGspIHtcbiAgICAgICAgICBjb25zdCBzcCA9IGRvY3VtZW50LmNyZWF0ZUVsZW1lbnQoJ3NwYW4nKTtcbiAgICAgICAgICBzcC5jbGFzc05hbWUgPSAncm9sbC1zZXAnO1xuICAgICAgICAgIHNwLnRleHRDb250ZW50ID0gZy5tb2RlID09PSAndG90YWwnID8gJysnIDogJ1x1MjAzQSc7XG4gICAgICAgICAgY2hpcHMuYXBwZW5kQ2hpbGQoc3ApO1xuICAgICAgICB9XG4gICAgICAgIGNvbnN0IGMgPSBkb2N1bWVudC5jcmVhdGVFbGVtZW50KCdzcGFuJyk7XG4gICAgICAgIGMuY2xhc3NOYW1lID0gJ3JvbGwtY2hpcCAnICsgKHMud2FzdGVkICYmIHIuc3QgIT09ICdlbnRlcicgPyAndW51c2VkJyA6IHIuc3QpICsgKGsgPT09IHMucm9sbHMubGVuZ3RoIC0gMSA/ICcgbGFzdCcgOiAnJyk7XG4gICAgICAgIGMudGV4dENvbnRlbnQgPSBTdHJpbmcoci52KTtcbiAgICAgICAgYy50aXRsZSA9IHIubm90ZTtcbiAgICAgICAgY2hpcHMuYXBwZW5kQ2hpbGQoYyk7XG4gICAgICB9KTtcbiAgICAgIGlmIChnLm1vZGUgPT09ICd0b3RhbCcgfHwgcy53YXN0ZWQpIHtcbiAgICAgICAgY29uc3QgdCA9IGRvY3VtZW50LmNyZWF0ZUVsZW1lbnQoJ3NwYW4nKTtcbiAgICAgICAgdC5jbGFzc05hbWUgPSAncm9sbC10b3RhbCcgKyAocy53YXN0ZWQgPyAnIGJhZCcgOiAnJyk7XG4gICAgICAgIHQudGV4dENvbnRlbnQgPSBzLndhc3RlZCA/ICdXYXN0ZWQnIDogJ1RvdGFsICcgKyBzLnRvdGFsO1xuICAgICAgICBjaGlwcy5hcHBlbmRDaGlsZCh0KTtcbiAgICAgIH1cbiAgICAgIGNvbnN0IHVuID0gcy5yb2xscy5maWx0ZXIoKHI6IGFueSkgPT4gci5zdCA9PT0gJ3VudXNlZCcpO1xuICAgICAgbGV0IGh0bWwgPSAnJztcbiAgICAgIGlmIChzLnJvbGxzLnNvbWUoKHI6IGFueSkgPT4gci5zdCA9PT0gJ2VudGVyJykpIGh0bWwgKz0gJzEgXHUyMTkyIGVudGVyZWQuICc7XG4gICAgICBpZiAodW4ubGVuZ3RoKVxuICAgICAgICBodG1sICs9IHVuXG4gICAgICAgICAgLm1hcCgocjogYW55KSA9PiBgPHNwYW4gY2xhc3M9XCIke3Mud2FzdGVkICYmIHIubm90ZS5pbmNsdWRlcygnd2FzdGVkJykgPyAnYmFkJyA6ICcnfVwiPiR7ci52fSBub3QgdXNlZCAoJHtlc2Moci5ub3RlKX0pPC9zcGFuPmApXG4gICAgICAgICAgLmpvaW4oJyBcdTAwQjcgJyk7XG4gICAgICBpZiAoIXMubGl2ZSAmJiBnLm1vZGUgPT09ICd0b3RhbCcgJiYgIXMud2FzdGVkICYmIHMuZW5kICE9PSB1bmRlZmluZWQgJiYgcy5lbmQgIT09IHMuc3RhcnQpXG4gICAgICAgIGh0bWwgKz0gKGh0bWwgPyAnIFx1MDBCNyAnIDogJycpICsgYCR7cy5zdGFydCB8fCAnc3RhcnQnfSBcdTIxOTIgJHtzLmVuZH1gO1xuICAgICAgbm90ZXMuaW5uZXJIVE1MID0gaHRtbDtcbiAgICB9XG5cbiAgICAvLyBkaWNlIHRyYXlcbiAgICBjb25zdCBwYWwgPSBQQUxFVFRFX0JZX0lELmdldChwLmNvbG9yKTtcbiAgICBjb25zdCB0cmF5ID0gJCgnZGljZS10cmF5LXdyYXAnKTtcbiAgICBpZiAocGFsKSB0cmF5LnN0eWxlLnNldFByb3BlcnR5KCctLXZlbHZldC1hY2NlbnQnLCBwYWwudmVsdmV0SGV4KTtcbiAgICB0cmF5LmNsYXNzTGlzdC50b2dnbGUoJ2Rpc2FibGVkJywgIW8uY2FuUm9sbCk7XG4gICAgdHJheS5jbGFzc0xpc3QudG9nZ2xlKCdyZWFkeScsIG8uY2FuUm9sbCk7XG4gICAgJCgnZGljZS10b3RhbC1iYWRnZScpLnRleHRDb250ZW50ID0gby5yb2xsVmFsO1xuICAgIGNvbnN0IGNvYXJzZSA9IHdpbmRvdy5tYXRjaE1lZGlhPy4oJyhwb2ludGVyOiBjb2Fyc2UpJykubWF0Y2hlcyA/PyBmYWxzZTtcbiAgICAkKCdkaWNlLXByb21wdCcpLmlubmVySFRNTCA9IG8uY2FuUm9sbFxuICAgICAgPyBnLnNlcmllc1xuICAgICAgICA/ICdSb2xsIGFnYWluIFx1MjAxNCB0YXAgdGhlIGRpY2UnXG4gICAgICAgIDogY29hcnNlXG4gICAgICAgID8gJ1RhcCB0aGUgZGljZSB0byByb2xsJ1xuICAgICAgICA6ICdUYXAgdGhlIGRpY2Ugb3IgcHJlc3MgU3BhY2UnXG4gICAgICA6IG8uY3B1Um9sbGluZyAmJiAhby5idXN5XG4gICAgICA/IGAke0JPVH0ke2VzYyhwLm5hbWUpfSBpcyByb2xsaW5nXHUyMDI2YFxuICAgICAgOiAnJztcblxuICAgIC8vIE5leHQgYnV0dG9uICh3aGVuIGF1dG8tcGFzcyBpcyBvZmYpXG4gICAgJCgnbmV4dEJ0bicpLmNsYXNzTGlzdC50b2dnbGUoJ3Nob3cnLCBnLnBoYXNlID09PSAnbmV4dCcgJiYgIW8uYnVzeSk7XG5cbiAgICAvLyB0dXJuIGNhcmRcbiAgICAkKCd0dXJuLXN3YXRjaCcpLnN0eWxlLnNldFByb3BlcnR5KCctLWdlbScsIHBhbD8uY3NzQ29sb3IgPz8gJyNjOGEwNTAnKTtcbiAgICAkKCd0dXJuLXBsYXllci10aXRsZScpLmlubmVySFRNTCA9IGcub3ZlciA/ICdHYW1lIG92ZXInIDogKHAuYXV0byA/IEJPVCA6ICcnKSArIGVzYyhwLm5hbWUpO1xuICAgICQoJ3R1cm4tZGV0YWlsJykudGV4dENvbnRlbnQgPSBvLm1lc3NhZ2U7XG5cbiAgICAvLyBoZWFkZXIgKyBtZW51IGxhYmVsc1xuICAgICQoJ21vZGVCYWRnZScpLnRleHRDb250ZW50ID0gZy5tb2RlID09PSAnZWFjaCcgPyAnRWFjaCByb2xsJyA6ICdGaW5hbCBjb3VudCc7XG4gICAgJCgnbUF1dG8nKS50ZXh0Q29udGVudCA9ICdBdXRvLXBhc3MgdG8gbmV4dCBwbGF5ZXI6ICcgKyAoZy5hdXRvUGFzcyA/ICdPbicgOiAnT2ZmJyk7XG4gICAgJCgnbWVudU1vZGUnKS50ZXh0Q29udGVudCA9ICdDb2lucyBtb3ZlOiAnICsgKGcubW9kZSA9PT0gJ2VhY2gnID8gJ2ZvciBlYWNoIHJvbGwnIDogJ29uIGZpbmFsIGNvdW50JykgKyAnIChsb2NrZWQpJztcbiAgfVxuXG4gIHB1YmxpYyBzZXRUZXN0QmFkZ2UobjogbnVtYmVyKTogdm9pZCB7XG4gICAgY29uc3QgYiA9ICQoJ3Rlc3RCYWRnZScpO1xuICAgIGIudGV4dENvbnRlbnQgPSBgXHVEODNFXHVEREVBICR7bn1gO1xuICAgIGIudGl0bGUgPSBgJHtufSB0ZXN0IGRpY2UgdmFsdWVzIGxlZnRgO1xuICAgIGIuY2xhc3NMaXN0LnRvZ2dsZSgnb24nLCBuID4gMCk7XG4gIH1cblxuICAvLyAtLS0tLS0tLS0tLS0tLS0tIGFzayAvIHJhbmtzIC0tLS0tLS0tLS0tLS0tLS1cbiAgcHVibGljIHNob3dBc2soZzogYW55KTogdm9pZCB7XG4gICAgY29uc3QgbGVmdCA9IGcucGxheWVycy5maWx0ZXIoKHE6IGFueSkgPT4gcS5yYW5rID09IG51bGwpO1xuICAgIGNvbnN0IG5hbWVzID0gbGVmdC5tYXAoKHE6IGFueSkgPT4gcS5uYW1lKS5qb2luKCcsICcpO1xuICAgIGlmIChnLmFzayA9PT0gJ2xhc3QnKSB7XG4gICAgICAkKCdhc2tUJykudGV4dENvbnRlbnQgPSAnXHVEODNDXHVERkMxIE9uZSBwbGF5ZXIgbGVmdCc7XG4gICAgICAkKCdhc2tQJykuaW5uZXJIVE1MID0gYE9ubHkgPGI+JHtlc2MobGVmdFswXS5uYW1lKX08L2I+IGlzIHN0aWxsIHBsYXlpbmcuIERvIHlvdSB3YW50IHRvIGNvbnRpbnVlIGZvciAke2VzYyhsZWZ0WzBdLm5hbWUpfT9gO1xuICAgICAgJCgnYXNrWWVzJykudGV4dENvbnRlbnQgPSAnWWVzLCBjb250aW51ZSc7XG4gICAgfSBlbHNlIGlmIChnLmFzayA9PT0gJ2NwdUxhc3QnKSB7XG4gICAgICAkKCdhc2tUJykuaW5uZXJIVE1MID0gQk9UICsgJ09ubHkgdGhlIGNvbXB1dGVyIGlzIGxlZnQnO1xuICAgICAgJCgnYXNrUCcpLmlubmVySFRNTCA9IGBPbmx5IHRoZSBjb21wdXRlciBwbGF5ZXIgPGI+JHtlc2MobGVmdFswXS5uYW1lKX08L2I+IGlzIGxlZnQuIERvIHlvdSB3YW50IHRvIHdhdGNoIGl0IHBsYXkgdG8gdGhlIGVuZD9gO1xuICAgICAgJCgnYXNrWWVzJykudGV4dENvbnRlbnQgPSAnV2F0Y2ggaXQgcGxheSc7XG4gICAgfSBlbHNlIHtcbiAgICAgICQoJ2Fza1QnKS5pbm5lckhUTUwgPSBCT1QgKyAnT25seSBjb21wdXRlcnMgYXJlIGxlZnQnO1xuICAgICAgJCgnYXNrUCcpLmlubmVySFRNTCA9IGBBbGwgdGhlIHJlYWwgcGxheWVycyBoYXZlIGZpbmlzaGVkLiBPbmx5IHRoZSBjb21wdXRlciBwbGF5ZXJzICg8Yj4ke2VzYyhuYW1lcyl9PC9iPikgYXJlIGxlZnQuIERvIHlvdSB3YW50IHRvIHdhdGNoIHRoZSBjb21wdXRlcnMgcGxheT9gO1xuICAgICAgJCgnYXNrWWVzJykudGV4dENvbnRlbnQgPSAnV2F0Y2ggdGhlbSBwbGF5JztcbiAgICB9XG4gICAgdGhpcy5zaG93KCdhc2tPJyk7XG4gIH1cblxuICBwdWJsaWMgc2hvd1dpbihnOiBhbnkpOiB2b2lkIHtcbiAgICBjb25zdCByID0gJCgncmFua3MnKTtcbiAgICByLmlubmVySFRNTCA9ICcnO1xuICAgIFsuLi5nLnBsYXllcnNdXG4gICAgICAuc29ydCgoYTogYW55LCBiOiBhbnkpID0+IChhLnJhbmsgfHwgOTkpIC0gKGIucmFuayB8fCA5OSkgfHwgYi5wb3MgLSBhLnBvcylcbiAgICAgIC5mb3JFYWNoKChxOiBhbnkpID0+IHtcbiAgICAgICAgci5pbm5lckhUTUwgKz0gYDxkaXYgY2xhc3M9XCJyYW5rXCI+PHNwYW4gY2xhc3M9XCJtZWRhbFwiPiR7XG4gICAgICAgICAgcS5yYW5rID8gWydcdUQ4M0VcdURENDcnLCAnXHVEODNFXHVERDQ4JywgJ1x1RDgzRVx1REQ0OScsICc0XHVGRTBGXHUyMEUzJywgJzVcdUZFMEZcdTIwRTMnLCAnNlx1RkUwRlx1MjBFMycsICc3XHVGRTBGXHUyMEUzJ11bcS5yYW5rIC0gMV0gOiAnXHUyMDE0J1xuICAgICAgICB9PC9zcGFuPiR7Z2VtKHEuY29sb3IpfSA8c3BhbiBjbGFzcz1cInBuYW1lXCI+JHtxLmF1dG8gPyBCT1QgOiAnJ30ke2VzYyhxLm5hbWUpfTwvc3Bhbj48c3BhbiBjbGFzcz1cInJhbmstc3FcIj4ke3EucmFuayA/ICcnIDogJ3NxdWFyZSAnICsgcS5wb3N9PC9zcGFuPjwvZGl2PmA7XG4gICAgICB9KTtcbiAgICB0aGlzLnNob3coJ3dpbk8nKTtcbiAgfVxuXG4gIC8vIC0tLS0tLS0tLS0tLS0tLS0gc2V0dXA6IDJcdTIwMTM3IHBsYXllcnMsIGVhY2ggd2l0aCBvbmUgb2YgdGhlIDEwIHBhd25zIChubyB0d28gdGhlIHNhbWUpIC0tLS0tLS0tLS0tLS0tLS1cbiAgcHJpdmF0ZSBsb2FkU2VhdHMoKTogU2V0dXBTdGF0ZSB7XG4gICAgbGV0IHM6IFNldHVwU3RhdGUgfCBudWxsID0gbnVsbDtcbiAgICB0cnkge1xuICAgICAgcyA9IEpTT04ucGFyc2Uoc2FmZUxvYWRTZXR0aW5nKFNFVFVQX0tFWSwgJ251bGwnKSk7XG4gICAgfSBjYXRjaCB7XG4gICAgICBzID0gbnVsbDtcbiAgICB9XG4gICAgaWYgKCFzIHx8ICFBcnJheS5pc0FycmF5KHMuc2VhdHMpIHx8IHMuc2VhdHMubGVuZ3RoIDwgMikgcyA9IHsgY291bnQ6IDQsIHNlYXRzOiBbXSB9O1xuICAgIGNvbnN0IENPTE9SUzogc3RyaW5nW10gPSBFLkNPTE9SUztcbiAgICBDT0xPUlMuZm9yRWFjaCgoYykgPT4ge1xuICAgICAgaWYgKCFzIS5zZWF0cy5zb21lKCh4KSA9PiB4LmNvbG9yID09PSBjKSkgcyEuc2VhdHMucHVzaCh7IGNvbG9yOiBjLCBuYW1lOiBOQU1FU1tjXSwgYXV0bzogZmFsc2UgfSk7XG4gICAgfSk7XG4gICAgY29uc3QgbiA9IE1hdGgubWluKDcsIE1hdGgubWF4KDIsICtzLmNvdW50IHx8IDQpKTtcbiAgICBjb25zdCByZXN0ID0gcy5zZWF0cy5zbGljZShuKS5zb3J0KCh4LCB5KSA9PiBDT0xPUlMuaW5kZXhPZih4LmNvbG9yKSAtIENPTE9SUy5pbmRleE9mKHkuY29sb3IpKTtcbiAgICBzLnNlYXRzID0gcy5zZWF0cy5zbGljZSgwLCBuKS5jb25jYXQocmVzdCk7XG4gICAgY29uc3Qgc2VlbiA9IG5ldyBTZXQ8c3RyaW5nPigpO1xuICAgIHMuc2VhdHMuZm9yRWFjaCgoeCkgPT4ge1xuICAgICAgaWYgKCFDT0xPUlMuaW5jbHVkZXMoeC5jb2xvcikgfHwgc2Vlbi5oYXMoeC5jb2xvcikpXG4gICAgICAgIHguY29sb3IgPVxuICAgICAgICAgIENPTE9SUy5maW5kKChjKSA9PiAhc2Vlbi5oYXMoYykgJiYgIXMhLnNlYXRzLnNvbWUoKHkpID0+IHkgIT09IHggJiYgeS5jb2xvciA9PT0gYykpIHx8XG4gICAgICAgICAgKENPTE9SUy5maW5kKChjKSA9PiAhc2Vlbi5oYXMoYykpIGFzIHN0cmluZyk7XG4gICAgICBzZWVuLmFkZCh4LmNvbG9yKTtcbiAgICB9KTtcbiAgICBzLmNvdW50ID0gbjtcbiAgICByZXR1cm4gcztcbiAgfVxuICBwcml2YXRlIHNhdmVTZWF0cygpOiB2b2lkIHtcbiAgICBzYWZlU2F2ZVNldHRpbmcoU0VUVVBfS0VZLCBKU09OLnN0cmluZ2lmeSh0aGlzLnNlYXRzU3QpKTtcbiAgfVxuXG4gIHB1YmxpYyBvcGVuU2V0dXAoaGFzU2F2ZTogYm9vbGVhbik6IHZvaWQge1xuICAgIHRoaXMuc2VhdHNTdCA9IHRoaXMubG9hZFNlYXRzKCk7XG4gICAgKCQoJ3BDb3VudCcpIGFzIEhUTUxTZWxlY3RFbGVtZW50KS52YWx1ZSA9IFN0cmluZyh0aGlzLnNlYXRzU3QuY291bnQpO1xuICAgIHRoaXMuZHJhd1NlYXRzKCk7XG4gICAgJCgncmVzdW1lQnRuJykuc3R5bGUuZGlzcGxheSA9IGhhc1NhdmUgPyAnJyA6ICdub25lJztcbiAgICB0aGlzLmNsb3NlT3ZlcmxheXMoKTtcbiAgICB0aGlzLnNob3coJ3NldHVwJyk7XG4gIH1cblxuICBwcml2YXRlIGRyYXdTZWF0cygpOiB2b2lkIHtcbiAgICBjb25zdCBib3ggPSAkKCdzZWF0cycpO1xuICAgIGJveC5pbm5lckhUTUwgPSAnJztcbiAgICB0aGlzLnNlYXRzU3Quc2VhdHMuc2xpY2UoMCwgdGhpcy5zZWF0c1N0LmNvdW50KS5mb3JFYWNoKChzdCwgaykgPT4ge1xuICAgICAgY29uc3QgZCA9IGRvY3VtZW50LmNyZWF0ZUVsZW1lbnQoJ2RpdicpO1xuICAgICAgZC5jbGFzc05hbWUgPSAnc2VhdCc7XG4gICAgICBkLmlubmVySFRNTCA9IGA8YnV0dG9uIHR5cGU9XCJidXR0b25cIiBjbGFzcz1cInBpY2tcIiB0aXRsZT1cIkNoYW5nZSBwYXduXCI+JHtnZW0oc3QuY29sb3IpfTwvYnV0dG9uPjxpbnB1dCB0eXBlPVwidGV4dFwiIG1heGxlbmd0aD1cIjE0XCIgdmFsdWU9XCIke2VzYyhcbiAgICAgICAgc3QubmFtZVxuICAgICAgKX1cIiBhcmlhLWxhYmVsPVwiUGxheWVyICR7ayArIDF9IG5hbWVcIj48bGFiZWwgY2xhc3M9XCJhdXRvXCIgdGl0bGU9XCJDb21wdXRlciBwbGF5ZXJcIj48aW5wdXQgdHlwZT1cImNoZWNrYm94XCIgJHtzdC5hdXRvID8gJ2NoZWNrZWQnIDogJyd9IGFyaWEtbGFiZWw9XCJDb21wdXRlciBwbGF5ZXJcIj48L2xhYmVsPmA7XG4gICAgICAoZC5xdWVyeVNlbGVjdG9yKCcucGljaycpIGFzIEhUTUxFbGVtZW50KS5vbmNsaWNrID0gKCkgPT4gdGhpcy5vcGVuUGlja2VyKGspO1xuICAgICAgKGQucXVlcnlTZWxlY3RvcignaW5wdXRbdHlwZT10ZXh0XScpIGFzIEhUTUxJbnB1dEVsZW1lbnQpLm9uaW5wdXQgPSAoZXYpID0+IHtcbiAgICAgICAgc3QubmFtZSA9IChldi50YXJnZXQgYXMgSFRNTElucHV0RWxlbWVudCkudmFsdWU7XG4gICAgICAgIHRoaXMuc2F2ZVNlYXRzKCk7XG4gICAgICB9O1xuICAgICAgKGQucXVlcnlTZWxlY3RvcignaW5wdXRbdHlwZT1jaGVja2JveF0nKSBhcyBIVE1MSW5wdXRFbGVtZW50KS5vbmNoYW5nZSA9IChldikgPT4ge1xuICAgICAgICBzdC5hdXRvID0gKGV2LnRhcmdldCBhcyBIVE1MSW5wdXRFbGVtZW50KS5jaGVja2VkO1xuICAgICAgICB0aGlzLnNhdmVTZWF0cygpO1xuICAgICAgfTtcbiAgICAgIGJveC5hcHBlbmRDaGlsZChkKTtcbiAgICB9KTtcbiAgfVxuXG4gIHByaXZhdGUgb3BlblBpY2tlcihrOiBudW1iZXIpOiB2b2lkIHtcbiAgICBjb25zdCBncmlkID0gJCgncGdyaWQnKTtcbiAgICBncmlkLmlubmVySFRNTCA9ICcnO1xuICAgIGNvbnN0IFMgPSB0aGlzLnNlYXRzU3Q7XG4gICAgY29uc3QgdXNlZCA9IFMuc2VhdHMuc2xpY2UoMCwgUy5jb3VudCkubWFwKChzLCBpKSA9PiAoaSA9PT0gayA/IG51bGwgOiBzLmNvbG9yKSk7XG4gICAgKEUuQ09MT1JTIGFzIHN0cmluZ1tdKS5mb3JFYWNoKChjKSA9PiB7XG4gICAgICBjb25zdCBvd25lciA9IHVzZWQuaW5kZXhPZihjKTtcbiAgICAgIGNvbnN0IG8gPSBkb2N1bWVudC5jcmVhdGVFbGVtZW50KCdkaXYnKTtcbiAgICAgIG8uY2xhc3NOYW1lID0gJ3BvcHQnICsgKFMuc2VhdHNba10uY29sb3IgPT09IGMgPyAnIHNlbCcgOiAnJykgKyAob3duZXIgPj0gMCA/ICcgdGFrZW4nIDogJycpO1xuICAgICAgby5pbm5lckhUTUwgPSBgJHtnZW0oYyl9PHNwYW4+JHtOQU1FU1tjXX08L3NwYW4+JHtvd25lciA+PSAwID8gYDxzbWFsbD4ke2VzYyhTLnNlYXRzW293bmVyXS5uYW1lIHx8IE5BTUVTW2NdKX08L3NtYWxsPmAgOiAnJ31gO1xuICAgICAgaWYgKG93bmVyIDwgMClcbiAgICAgICAgby5vbmNsaWNrID0gKCkgPT4ge1xuICAgICAgICAgIGNvbnN0IHN0ID0gUy5zZWF0c1trXTtcbiAgICAgICAgICBjb25zdCBoaWRkZW4gPSBTLnNlYXRzLmZpbmRJbmRleCgocywgaSkgPT4gaSA+PSBTLmNvdW50ICYmIHMuY29sb3IgPT09IGMpO1xuICAgICAgICAgIGlmIChoaWRkZW4gPj0gMCkgUy5zZWF0c1toaWRkZW5dLmNvbG9yID0gc3QuY29sb3I7IC8vIGtlZXAgZXZlcnkgY29sb3VyIHVuaXF1ZVxuICAgICAgICAgIGlmIChpc0RlZmF1bHROYW1lKHN0Lm5hbWUpIHx8IHN0Lm5hbWUgPT09IE5BTUVTW3N0LmNvbG9yXSkgc3QubmFtZSA9IE5BTUVTW2NdO1xuICAgICAgICAgIGlmIChoaWRkZW4gPj0gMCAmJiBpc0RlZmF1bHROYW1lKFMuc2VhdHNbaGlkZGVuXS5uYW1lKSkgUy5zZWF0c1toaWRkZW5dLm5hbWUgPSBOQU1FU1tTLnNlYXRzW2hpZGRlbl0uY29sb3JdO1xuICAgICAgICAgIHN0LmNvbG9yID0gYztcbiAgICAgICAgICB0aGlzLnNhdmVTZWF0cygpO1xuICAgICAgICAgIHRoaXMuZHJhd1NlYXRzKCk7XG4gICAgICAgICAgdGhpcy5oaWRlKCdwaWNrTycpO1xuICAgICAgICB9O1xuICAgICAgZ3JpZC5hcHBlbmRDaGlsZChvKTtcbiAgICB9KTtcbiAgICB0aGlzLnNob3coJ3BpY2tPJyk7XG4gIH1cblxuICAvKiogVGhlIHBsYXllcnMgYW5kIG9wdGlvbnMgY2hvc2VuIG9uIHRoZSBzZXR1cCBzY3JlZW4uICovXG4gIHB1YmxpYyBjaG9zZW4oKTogeyBzZWF0czogU2VhdFtdOyBtb2RlOiAnZWFjaCcgfCAndG90YWwnOyBhdXRvUGFzczogYm9vbGVhbjsgcmVjb3JkOiBib29sZWFuIH0ge1xuICAgIHRoaXMuc2F2ZVNlYXRzKCk7XG4gICAgY29uc3Qgc2VhdHMgPSB0aGlzLnNlYXRzU3Quc2VhdHMuc2xpY2UoMCwgdGhpcy5zZWF0c1N0LmNvdW50KS5tYXAoKHMpID0+ICh7XG4gICAgICBuYW1lOiAocy5uYW1lIHx8ICcnKS50cmltKCkgfHwgTkFNRVNbcy5jb2xvcl0sXG4gICAgICBjb2xvcjogcy5jb2xvcixcbiAgICAgIGF1dG86ICEhcy5hdXRvLFxuICAgIH0pKTtcbiAgICBjb25zdCBtb2RlID0gKGRvY3VtZW50LnF1ZXJ5U2VsZWN0b3IoJ2lucHV0W25hbWU9bW9kZV06Y2hlY2tlZCcpIGFzIEhUTUxJbnB1dEVsZW1lbnQpLnZhbHVlID09PSAndG90YWwnID8gJ3RvdGFsJyA6ICdlYWNoJztcbiAgICByZXR1cm4ge1xuICAgICAgc2VhdHMsXG4gICAgICBtb2RlLFxuICAgICAgYXV0b1Bhc3M6ICgkKCdhdXRvUGFzc05ldycpIGFzIEhUTUxJbnB1dEVsZW1lbnQpLmNoZWNrZWQsXG4gICAgICByZWNvcmQ6ICgkKCdyZWNOZXcnKSBhcyBIVE1MSW5wdXRFbGVtZW50KS5jaGVja2VkLFxuICAgIH07XG4gIH1cbn1cbiJdLAogICJtYXBwaW5ncyI6ICI7QUFBQSxZQUFZQSxZQUFXOzs7QUNJdkIsSUFBTSxTQUFVLHVCQUFNO0FBQ3BCLFFBQU0sU0FBUyxDQUFDLE9BQU8sUUFBUSxTQUFTLFNBQVMsV0FBVyxTQUFTLFNBQVMsVUFBVSxRQUFRLFVBQVU7QUFDMUcsUUFBTUMsVUFBUyxFQUFFLElBQUksR0FBRyxJQUFJLEdBQUcsSUFBSSxJQUFJLElBQUksSUFBSSxJQUFJLElBQUksSUFBSSxHQUFHLElBQUksSUFBSSxJQUFJLElBQUksS0FBSyxHQUFHLEtBQUssSUFBSSxLQUFLLEtBQUssS0FBSyxJQUFJLEtBQUssSUFBSTtBQUMzSCxRQUFNQyxXQUFVLEVBQUUsSUFBSSxJQUFJLElBQUksSUFBSSxJQUFJLElBQUksSUFBSSxJQUFJLElBQUksSUFBSSxJQUFJLElBQUksSUFBSSxLQUFLLElBQUksSUFBSSxJQUFJLEtBQUssSUFBSSxJQUFJO0FBQ3BHLFFBQU0sT0FBTyxLQUFLLE9BQU87QUFDekIsUUFBTSxRQUFRLG9CQUFJLElBQUksQ0FBQyxHQUFHLEdBQUcsR0FBRyxFQUFFLENBQUM7QUFHbkMsV0FBUyxVQUFVLE9BQU8sS0FBSyxRQUFRO0FBQUUsVUFBTSxJQUFJLEtBQUssTUFBTSxLQUFLLElBQUksQ0FBQyxHQUFHLElBQUksS0FBSyxNQUFNLEtBQUssSUFBSSxDQUFDO0FBQUcsV0FBTyxFQUFFLEdBQUcsR0FBRyxHQUFJLElBQUksTUFBTyxJQUFJLEtBQUssSUFBSSxFQUFFO0FBQUEsRUFBRztBQUV2SixXQUFTLFFBQVEsU0FBUyxNQUFNLENBQUMsR0FBRztBQUNsQyxXQUFPO0FBQUEsTUFDTCxHQUFHO0FBQUEsTUFBRyxNQUFNLElBQUksU0FBUyxVQUFVLFVBQVU7QUFBQSxNQUFRLFVBQVUsSUFBSSxhQUFhO0FBQUEsTUFDaEYsU0FBUyxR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TztBQUNoRCxVQUFJLENBQUMsT0FBTyxVQUFVLEVBQUUsSUFBSSxLQUFLLEVBQUUsT0FBTyxLQUFLLEVBQUUsUUFBUSxFQUFFLFFBQVEsT0FBUSxRQUFPO0FBQ2xGLFVBQUksQ0FBQyxDQUFDLFFBQVEsUUFBUSxPQUFPLE1BQU0sRUFBRSxTQUFTLEVBQUUsS0FBSyxFQUFHLFFBQU87QUFDL0QsVUFBSSxFQUFFLFVBQVUsU0FBUyxDQUFDLENBQUMsUUFBUSxPQUFPLFNBQVMsRUFBRSxTQUFTLEVBQUUsR0FBRyxFQUFHLFFBQU87QUFDN0UsVUFBSSxFQUFFLFVBQVUsTUFBTyxHQUFFLE1BQU07QUFDL0IsUUFBRSxXQUFXLEVBQUUsYUFBYTtBQUFPLFFBQUUsT0FBTyxFQUFFLFVBQVUsVUFBVSxDQUFDLENBQUMsRUFBRTtBQUFNLFVBQUksRUFBRSxLQUFNLEdBQUUsUUFBUTtBQUNsRyxRQUFFLFdBQVcsQ0FBQyxDQUFDLEVBQUU7QUFBVSxRQUFFLE1BQU0sRUFBRSxPQUFPO0FBQzVDLFFBQUUsV0FBVyxLQUFLLElBQUksR0FBRyxHQUFHLEVBQUUsUUFBUSxJQUFJLE9BQUssRUFBRSxRQUFRLENBQUMsQ0FBQyxJQUFJO0FBQy9ELFlBQU0sV0FBVyxPQUFLLEtBQUssTUFBTSxRQUFRLEVBQUUsS0FBSyxLQUFLLEVBQUUsTUFBTSxNQUFNLE9BQUssS0FBSyxDQUFDLEdBQUcsR0FBRyxHQUFHLEdBQUcsR0FBRyxHQUFHLEVBQUUsRUFBRSxTQUFTLEVBQUUsQ0FBQyxDQUFDLEtBQUssT0FBTyxVQUFVLEVBQUUsSUFBSSxLQUFLLE9BQU8sVUFBVSxFQUFFLEtBQUs7QUFDMUssVUFBSSxFQUFFLFVBQVUsRUFBRSxTQUFTLEVBQUUsTUFBTSxLQUFLLEVBQUUsVUFBVSxVQUFVLEVBQUUsT0FBTyxNQUFNLEVBQUUsTUFBTyxHQUFFLFNBQVM7QUFDakcsVUFBSSxFQUFFLFFBQVEsQ0FBQyxTQUFTLEVBQUUsSUFBSSxFQUFHLEdBQUUsT0FBTztBQUMxQyxVQUFJLEVBQUUsVUFBVSxLQUFNLEdBQUUsU0FBUztBQUFNLFVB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LFdBQVc7QUFDckMsWUFBSSxDQUFDLEtBQUssS0FBSyxLQUFNO0FBQ3JCLFVBQUUsTUFBTSxLQUFLLElBQUksR0FBRyxLQUFLLElBQUksS0FBSyxNQUFNLENBQUM7QUFDekMsYUFBSyxPQUFPO0FBQ1osYUFBSyxRQUFRO0FBQUEsTUFDZjtBQUFBLE1BQ0EsUUFBUSxNQUFNLEtBQUs7QUFBQSxJQUNyQjtBQUFBLEVBQ0Y7QUFBQSxFQUVRLE9BQU8sQ0FBQyxTQUF1QjtBQUNyQywwQkFBc0IsS0FBSyxJQUFJO0FBQy9CLFNBQUssTUFBTSxPQUFPLElBQUk7QUFDdEIsVUFBTSxLQUFLLEtBQUssSUFBSSxLQUFLLE1BQU0sU0FBUyxHQUFHLElBQUk7QUFDL0MsUUFBSSxDQUFDLEtBQUssT0FBUSxNQUFLLGVBQWUsRUFBRTtBQUN4QyxRQUFJLEtBQUssV0FBVyxZQUFZLEdBQUc7QUFDakMsWUFBTSxJQUFJLEtBQUssYUFBYTtBQUM1QixVQUFJLEVBQUcsTUFBSyxXQUFXLFNBQVMsQ0FBQztBQUFBLElBQ25DO0FBQ0EsU0FBSyxXQUFXLE9BQU8sRUFBRTtBQUN6QixTQUFLLFNBQVMsT0FBTyxFQUFFO0FBQUEsRUFDekI7QUFDRjtBQUdBLFNBQVMsT0FBTyxPQUFPLE1BQU0sTUFBTTtBQUFDLENBQUMsRUFBRSxRQUFRLE1BQU07QUFDbkQsTUFBSSxpQkFBaUI7QUFDdkIsQ0FBQzsiLAogICJuYW1lcyI6IFsiVEhSRUUiLCAiU05BS0VTIiwgIkxBRERFUlMiLCAiVEhSRUUiLCAiVEhSRUUiLCAiVEhSRUUiLCAiVEhSRUUiLCAiVEhSRUUiLCAiR0xURkxvYWRlciIsICJFIl0KfQo=
