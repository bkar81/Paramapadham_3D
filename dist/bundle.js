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
  ui_click: "assets/audio/ui_click.wav"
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
    const neckTangent = new THREE4.Vector3().subVectors(spinePoints[0], spinePoints[2]).normalize();
    const yaw = Math.atan2(neckTangent.x, neckTangent.z);
    headGroup.rotation.y = yaw;
    const headScale = def.hooded ? 1.28 : 0.94;
    const headMat = new THREE4.MeshStandardMaterial({
      color: def.colorPrimary,
      roughness: 0.32,
      metalness: 0.18
    });
    const accentMat = new THREE4.MeshStandardMaterial({
      color: def.colorSecondary,
      roughness: 0.38,
      metalness: 0.25
    });
    const mouthInnerMat = new THREE4.MeshStandardMaterial({
      color: 8000027,
      roughness: 0.65
    });
    const skullGeo = new THREE4.SphereGeometry(0.15 * headScale, 16, 12);
    skullGeo.scale(1.08, 0.65, 1.48);
    const skull = new THREE4.Mesh(skullGeo, headMat);
    skull.position.set(0, 0.045 * headScale, 0.08 * headScale);
    skull.castShadow = true;
    headGroup.add(skull);
    const cavityGeo = new THREE4.SphereGeometry(0.11 * headScale, 12, 10);
    cavityGeo.scale(0.95, 0.55, 1.15);
    const cavity = new THREE4.Mesh(cavityGeo, mouthInnerMat);
    cavity.position.set(0, 0.01 * headScale, 0.07 * headScale);
    headGroup.add(cavity);
    const jawGroup = new THREE4.Group();
    jawGroup.position.set(0, -0.01 * headScale, 0);
    const jawGeo = new THREE4.SphereGeometry(0.12 * headScale, 14, 10);
    jawGeo.scale(0.95, 0.42, 1.38);
    const jawMesh = new THREE4.Mesh(jawGeo, accentMat);
    jawMesh.position.set(0, -0.02 * headScale, 0.09 * headScale);
    jawGroup.add(jawMesh);
    const fangGeo = new THREE4.ConeGeometry(0.014 * headScale, 0.065 * headScale, 6);
    const fangMat = new THREE4.MeshStandardMaterial({ color: 16775399, roughness: 0.25 });
    for (const sx of [-0.065, 0.065]) {
      const fang = new THREE4.Mesh(fangGeo, fangMat);
      fang.rotation.x = Math.PI;
      fang.position.set(sx * headScale, -5e-3 * headScale, 0.18 * headScale);
      headGroup.add(fang);
    }
    headGroup.add(jawGroup);
    const eyeMat = new THREE4.MeshStandardMaterial({
      color: 16764966,
      emissive: 10242048,
      emissiveIntensity: 0.6,
      roughness: 0.15
    });
    const pupilMat = new THREE4.MeshBasicMaterial({ color: 656900 });
    const eyeGeo = new THREE4.SphereGeometry(0.032 * headScale, 10, 8);
    const pupilGeo = new THREE4.SphereGeometry(0.016 * headScale, 8, 6);
    for (const sx of [-0.095, 0.095]) {
      const eye = new THREE4.Mesh(eyeGeo, eyeMat);
      eye.position.set(sx * headScale, 0.08 * headScale, 0.11 * headScale);
      headGroup.add(eye);
      const pupil = new THREE4.Mesh(pupilGeo, pupilMat);
      pupil.position.set(sx * headScale * 1.12, 0.082 * headScale, 0.132 * headScale);
      headGroup.add(pupil);
    }
    if (def.hooded) {
      const hoodGeo = new THREE4.SphereGeometry(0.27, 18, 12);
      hoodGeo.scale(1.18, 0.24, 1.35);
      const hood = new THREE4.Mesh(hoodGeo, accentMat);
      hood.position.set(0, -0.02, -0.14);
      hood.rotation.x = 0.28;
      hood.castShadow = true;
      headGroup.add(hood);
      const markGeo = new THREE4.TorusGeometry(0.055, 0.014, 8, 16);
      const markMat = new THREE4.MeshStandardMaterial({ color: 3872776, roughness: 0.5 });
      for (const sx of [-0.11, 0.11]) {
        const mark = new THREE4.Mesh(markGeo, markMat);
        mark.rotation.x = Math.PI / 2 + 0.28;
        mark.position.set(sx, 0.04, -0.14);
        headGroup.add(mark);
      }
    }
    const tongueGeo = new THREE4.BoxGeometry(0.022 * headScale, 8e-3 * headScale, 0.18 * headScale);
    const tongueMat = new THREE4.MeshBasicMaterial({ color: 15080494 });
    const tongueMesh = new THREE4.Mesh(tongueGeo, tongueMat);
    tongueMesh.position.set(0, 8e-3 * headScale, 0.25 * headScale);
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
    inst.jawGroup.rotation.x = jawOpen * 1.15;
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
        inst.tongueMesh.scale.z = 0.65 + 0.55 * Math.sin(flickCycle * Math.PI * 12);
      }
      inst.jawGroup.rotation.x = inst.jawOpen * 1.15;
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
        this.audio.play("win_fanfare", 0.9);
        this.boardScene.triggerVictoryParticles();
        this.hud.showBanner(`\u{1F3C6} ${name} reached Paramapadham \u2014 ${ordinal(e.rank)}!`, "ladder", 3500);
        await this.wait(1.6);
      }
      if (gen !== this.gen) return;
      this.boardScene.coins.layoutAllResting(this.players);
    }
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
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vc3JjL21haW4udHMiLCAiLi4vc3JjL2VuZ2luZS5qcyIsICIuLi9zcmMvcGxhdGZvcm0udHMiLCAiLi4vc3JjL2F1ZGlvLnRzIiwgIi4uL3NyYy9ib2FyZERhdGEudHMiLCAiLi4vc3JjL3NjZW5lL0JvYXJkU2NlbmUudHMiLCAiLi4vc3JjL3NjZW5lL0NvaW5zM0QudHMiLCAiLi4vc3JjL3NjZW5lL0xhZGRlcnMzRC50cyIsICIuLi9zcmMvc2NlbmUvU25ha2VzM0QudHMiLCAiLi4vc3JjL3NjZW5lL0RpY2VUcmF5M0QudHMiLCAiLi4vc3JjL3VpL0h1ZENvbnRyb2xsZXIudHMiXSwKICAic291cmNlc0NvbnRlbnQiOiBbImltcG9ydCAqIGFzIFRIUkVFIGZyb20gJ3RocmVlJztcbmltcG9ydCBFbmdpbmUgZnJvbSAnLi9lbmdpbmUuanMnO1xuaW1wb3J0IHsgQXVkaW9NYW5hZ2VyIH0gZnJvbSAnLi9hdWRpbyc7XG5pbXBvcnQgeyBQQUxFVFRFX0JZX0lEIH0gZnJvbSAnLi9ib2FyZERhdGEnO1xuaW1wb3J0IHsgc2FmZUxvYWRTZXR0aW5nLCBzYWZlU2F2ZVNldHRpbmcsIHZpYnJhdGVMaWdodCB9IGZyb20gJy4vcGxhdGZvcm0nO1xuaW1wb3J0IHsgQm9hcmRTY2VuZSB9IGZyb20gJy4vc2NlbmUvQm9hcmRTY2VuZSc7XG5pbXBvcnQgeyBEaWNlVHJheTNEIH0gZnJvbSAnLi9zY2VuZS9EaWNlVHJheTNEJztcbmltcG9ydCB7IFBsYXllclN0YXRlLCBTY3JlZW5Nb2RlLCBUdXJuUGhhc2UgfSBmcm9tICcuL3R5cGVzJztcbmltcG9ydCB7ICQsIEh1ZENvbnRyb2xsZXIsIG9yZGluYWwgfSBmcm9tICcuL3VpL0h1ZENvbnRyb2xsZXInO1xuXG4vKipcbiAqIFBhcmFtYXBhZGhhbSAzRC5cbiAqIFRoZSBydWxlcyBjb21lIGZyb20gdGhlIHNoYXJlZCBlbmdpbmUgKHNyYy9lbmdpbmUuanMsIGNvcGllZCB1bmNoYW5nZWQgZnJvbSB0aGUgMkQgZ2FtZSksIHNvIGJvdGggZ2FtZXNcbiAqIHBsYXkgZXhhY3RseSB0aGUgc2FtZSBhbmQgcmVhZCBlYWNoIG90aGVyJ3Mgc2F2ZWQgZ2FtZXMgYW5kIHJlY29yZGluZ3MuIFRoaXMgZmlsZSB0dXJucyB0aGUgZW5naW5lJ3NcbiAqIGV2ZW50cyBpbnRvIHRoZSAzRCBhbmltYXRpb25zIGFuZCBydW5zIHRoZSBzY3JlZW5zIChzZXR1cCwgbWVudSwgc2F2ZS9sb2FkLCByZWNvcmRpbmcsIHJlcGxheVx1MjAyNikuXG4gKi9cblxuY29uc3QgRSA9IEVuZ2luZTtcbi8vIFRoZSAyRCBnYW1lIHVzZXMgcHBfKiBrZXlzOyB0aGUgM0QgZ2FtZSBrZWVwcyBpdHMgb3duIHNvIHRoZSB0d28gbmV2ZXIgb3ZlcndyaXRlIGVhY2ggb3RoZXIncyBzYXZlZCBnYW1lLlxuY29uc3QgS0VZID0geyBzYXZlOiAncHAzZF9zYXZlJywgcmVjOiAncHAzZF9yZWMnLCBmdWxsOiAncHAzZF9mdWxsJyB9O1xuLy8gZGljZSBmYWNlcyB0aGF0IGdpdmUgZWFjaCB0b3RhbCwgZm9yIHRlc3QgZmlsZXMgdGhhdCBzZXQgdGhlIG5leHQgZGljZSB2YWx1ZXMgKHNhbWUgYXMgMkQpXG5jb25zdCBGQUNFUzogUmVjb3JkPG51bWJlciwgW251bWJlciwgbnVtYmVyXT4gPSB7IDE6IFsxLCAwXSwgMjogWzEsIDFdLCAzOiBbMiwgMV0sIDQ6IFsyLCAyXSwgNTogWzMsIDJdLCA2OiBbMywgM10sIDEyOiBbMCwgMF0gfTtcblxudHlwZSBSb2xsID0geyBhOiBudW1iZXI7IGI6IG51bWJlcjsgdjogbnVtYmVyIH07XG50eXBlIFJlY0V2ZW50ID0geyBrOiAncm9sbCc7IGE6IG51bWJlcjsgYjogbnVtYmVyOyB2OiBudW1iZXIgfSB8IHsgazogJ25leHQnIH0gfCB7IGs6ICdhbnN3ZXInOyB5ZXM6IGJvb2xlYW4gfSB8IHsgazogJ2F1dG9QYXNzJzsgb246IGJvb2xlYW4gfTtcblxuaW50ZXJmYWNlIEFjdGl2ZUFuaW0ge1xuICBraW5kOiAnaG9wJyB8ICdsYWRkZXInIHwgJ3NuYWtlJyB8ICdyZXR1cm4nIHwgJ3dpZ2dsZScgfCAnd2FpdCc7XG4gIHBsYXllckluZGV4OiBudW1iZXI7XG4gIGVsYXBzZWQ6IG51bWJlcjtcbiAgZHVyYXRpb246IG51bWJlcjtcbiAgcGF0aFNxdWFyZXM/OiBudW1iZXJbXTtcbiAgc3RlcEluZGV4PzogbnVtYmVyO1xuICBsYWRkZXJGb290PzogbnVtYmVyO1xuICBsYXN0UnVuZ1NvdW5kPzogbnVtYmVyO1xuICBzbmFrZUhlYWQ/OiBudW1iZXI7XG4gIHN3YWxsb3dTb3VuZFBsYXllZD86IGJvb2xlYW47XG4gIGZyb21TcXVhcmU/OiBudW1iZXI7XG4gIHRvU3F1YXJlPzogbnVtYmVyO1xuICBkb25lOiAoKSA9PiB2b2lkO1xufVxuXG5jb25zdCBJQ09OX1BBVVNFID1cbiAgJzxzdmcgdmlld0JveD1cIjAgMCAyMCAyMFwiIHdpZHRoPVwiMTZcIiBoZWlnaHQ9XCIxNlwiPjxyZWN0IHg9XCI0XCIgeT1cIjNcIiB3aWR0aD1cIjRcIiBoZWlnaHQ9XCIxNFwiIHJ4PVwiMVwiIGZpbGw9XCIjZmZlNGFkXCIvPjxyZWN0IHg9XCIxMlwiIHk9XCIzXCIgd2lkdGg9XCI0XCIgaGVpZ2h0PVwiMTRcIiByeD1cIjFcIiBmaWxsPVwiI2ZmZTRhZFwiLz48L3N2Zz4nO1xuY29uc3QgSUNPTl9QTEFZID0gJzxzdmcgdmlld0JveD1cIjAgMCAyMCAyMFwiIHdpZHRoPVwiMTZcIiBoZWlnaHQ9XCIxNlwiPjxwYXRoIGQ9XCJNNSAzIEwxNyAxMCBMNSAxNyBaXCIgZmlsbD1cIiNmZmU0YWRcIi8+PC9zdmc+JztcblxuY29uc3Qgc3RhbXAgPSAoKSA9PiB7XG4gIGNvbnN0IGQgPSBuZXcgRGF0ZSgpO1xuICBjb25zdCB6ID0gKG46IG51bWJlcikgPT4gU3RyaW5nKG4pLnBhZFN0YXJ0KDIsICcwJyk7XG4gIHJldHVybiBgJHtkLmdldEZ1bGxZZWFyKCl9LSR7eihkLmdldE1vbnRoKCkgKyAxKX0tJHt6KGQuZ2V0RGF0ZSgpKX0tJHt6KGQuZ2V0SG91cnMoKSl9JHt6KGQuZ2V0TWludXRlcygpKX1gO1xufTtcblxuY2xhc3MgUGFyYW1hcGFkaGFtR2FtZSB7XG4gIHByaXZhdGUgYm9hcmRTY2VuZTogQm9hcmRTY2VuZTtcbiAgcHJpdmF0ZSBkaWNlVHJheTogRGljZVRyYXkzRDtcbiAgcHJpdmF0ZSBhdWRpbzogQXVkaW9NYW5hZ2VyO1xuICBwcml2YXRlIGh1ZDogSHVkQ29udHJvbGxlcjtcblxuICAvLyBlbmdpbmUgc3RhdGUgKHRoZSBzYW1lIG9iamVjdCB0aGUgMkQgZ2FtZSBzYXZlcykgYW5kIHdoYXQgdGhlIDNEIGJvYXJkIHNob3dzXG4gIHByaXZhdGUgZzogYW55ID0gbnVsbDtcbiAgcHJpdmF0ZSBnZW4gPSAwOyAvLyBidW1wcyB3aGVuIGEgbmV3IGdhbWUgcmVwbGFjZXMgdGhlIGN1cnJlbnQgb25lLCBzbyBhIHJvbGwgc3RpbGwgYW5pbWF0aW5nIHN0b3BzXG4gIHByaXZhdGUgcGxheWVyczogUGxheWVyU3RhdGVbXSA9IFtdO1xuXG4gIHByaXZhdGUgYnVzeSA9IGZhbHNlO1xuICBwcml2YXRlIGFjdG9yID0gMDtcbiAgcHJpdmF0ZSBsYXN0QWN0b3IgPSAwO1xuICBwcml2YXRlIGhvbGQgPSBmYWxzZTtcbiAgcHJpdmF0ZSBob2xkVDogbnVtYmVyIHwgdW5kZWZpbmVkO1xuICBwcml2YXRlIGZvY3VzVHVybiA9IC0xO1xuICBwcml2YXRlIG5vdGUgPSAnJztcbiAgcHJpdmF0ZSBub3RlQnkgPSAwO1xuICBwcml2YXRlIHJvbGxWYWwgPSAnJztcbiAgcHJpdmF0ZSBmb3JjZWQ6IG51bWJlcltdIHwgbnVsbCA9IG51bGw7XG4gIHByaXZhdGUgcmVwbGF5ID0gZmFsc2U7XG4gIHByaXZhdGUgUiA9IHsgcGF1c2VkOiBmYWxzZSwgc3RvcDogZmFsc2UgfTtcbiAgcHJpdmF0ZSByZWM6IHsgc3RhcnRlZEF0OiBzdHJpbmc7IHN0YXJ0OiBhbnk7IGV2ZW50czogUmVjRXZlbnRbXSB9IHwgbnVsbCA9IG51bGw7XG4gIHByaXZhdGUgYWlUOiBudW1iZXIgfCB1bmRlZmluZWQ7XG4gIHByaXZhdGUgcnVsZXNGcm9tOiBzdHJpbmcgfCBudWxsID0gbnVsbDtcbiAgcHJpdmF0ZSBpbmZvRnJvbTogc3RyaW5nIHwgbnVsbCA9IG51bGw7XG4gIHByaXZhdGUgZmlsZVBpY2s6ICgoZDogYW55KSA9PiB2b2lkKSB8IG51bGwgPSBudWxsO1xuXG4gIHByaXZhdGUgcGF1c2VkID0gZmFsc2U7XG4gIHByaXZhdGUgYWN0aXZlQW5pbTogQWN0aXZlQW5pbSB8IG51bGwgPSBudWxsO1xuICBwcml2YXRlIHRpbWVyID0gbmV3IFRIUkVFLlRpbWVyKCk7XG4gIHByaXZhdGUgZ2FtZXBhZFdhc1ByZXNzZWQgPSBmYWxzZTtcblxuICAvLyBmdWxsIHNjcmVlbiAvIGJhY2sgYnV0dG9uXG4gIHByaXZhdGUgZnVsbFByZWYgPSBzYWZlTG9hZFNldHRpbmcoS0VZLmZ1bGwsICcxJykgIT09ICcwJztcbiAgcHJpdmF0ZSBiYWNrQXJtZWQgPSBmYWxzZTtcbiAgcHJpdmF0ZSBsZWF2aW5nID0gZmFsc2U7XG4gIHByaXZhdGUgd2FrZTogYW55ID0gbnVsbDtcblxuICBjb25zdHJ1Y3RvcigpIHtcbiAgICB0aGlzLmF1ZGlvID0gbmV3IEF1ZGlvTWFuYWdlcigpO1xuICAgIHRoaXMuYm9hcmRTY2VuZSA9IG5ldyBCb2FyZFNjZW5lKCQoJ2JvYXJkLWNhbnZhcycpIGFzIEhUTUxDYW52YXNFbGVtZW50KTtcbiAgICB0aGlzLmRpY2VUcmF5ID0gbmV3IERpY2VUcmF5M0QoJCgnZGljZS1jYW52YXMnKSBhcyBIVE1MQ2FudmFzRWxlbWVudCk7XG4gICAgdGhpcy5odWQgPSBuZXcgSHVkQ29udHJvbGxlcigpO1xuXG4gICAgdHJ5IHtcbiAgICAgIHRoaXMucmVjID0gSlNPTi5wYXJzZShzYWZlTG9hZFNldHRpbmcoS0VZLnJlYywgJ251bGwnKSk7XG4gICAgfSBjYXRjaCB7XG4gICAgICB0aGlzLnJlYyA9IG51bGw7XG4gICAgfVxuXG4gICAgdGhpcy5iaW5kVWkoKTtcbiAgICB0aGlzLmJpbmRBcHBTaGVsbCgpO1xuICAgIHRoaXMuc291bmRMYWJlbCgpO1xuICAgIHRoaXMuZnVsbExhYmVsKCk7XG4gICAgdGhpcy5yZWNMYWJlbCgpO1xuICAgIHRoaXMucmVnaXN0ZXJXaW5kb3dIYW5kbGUoKTtcbiAgICB2b2lkIHRoaXMuaW5pdEFzc2V0cygpO1xuICB9XG5cbiAgcHJpdmF0ZSBhc3luYyBpbml0QXNzZXRzKCk6IFByb21pc2U8dm9pZD4ge1xuICAgIGF3YWl0IFByb21pc2UuYWxsKFt0aGlzLmJvYXJkU2NlbmUuY29pbnMubG9hZE1vZGVsKCksIHRoaXMuZGljZVRyYXkubG9hZE1vZGVscygpXSk7XG4gICAgLy8gcHJldmlldyBjb2lucyBvbiB0aGUgYm9hcmQgYmVoaW5kIHRoZSBzZXR1cCBzY3JlZW5cbiAgICB0aGlzLmcgPSBFLm5ld0dhbWUoXG4gICAgICB0aGlzLmh1ZC5zZWF0c1N0LnNlYXRzLnNsaWNlKDAsIHRoaXMuaHVkLnNlYXRzU3QuY291bnQpLm1hcCgocykgPT4gKHsgbmFtZTogcy5uYW1lLCBjb2xvcjogcy5jb2xvciwgYXV0bzogcy5hdXRvIH0pKSxcbiAgICAgIHt9XG4gICAgKTtcbiAgICB0aGlzLmJ1aWxkQ29pbnMoKTtcbiAgICB0aGlzLm9wZW5TZXR1cCgpO1xuICAgIHRoaXMudGltZXIucmVzZXQoKTtcbiAgICByZXF1ZXN0QW5pbWF0aW9uRnJhbWUodGhpcy5sb29wKTtcbiAgfVxuXG4gIC8vID09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT0gc3RvcmFnZVxuICBwcml2YXRlIHNhdmUoKTogdm9pZCB7XG4gICAgaWYgKHRoaXMuZykgc2FmZVNhdmVTZXR0aW5nKEtFWS5zYXZlLCBKU09OLnN0cmluZ2lmeSh0aGlzLmcpKTtcbiAgfVxuICBwcml2YXRlIGhhc1NhdmUoKTogYm9vbGVhbiB7XG4gICAgdHJ5IHtcbiAgICAgIGNvbnN0IHMgPSBKU09OLnBhcnNlKHNhZmVMb2FkU2V0dGluZyhLRVkuc2F2ZSwgJ251bGwnKSk7XG4gICAgICByZXR1cm4gISFzICYmICFzLm92ZXIgJiYgIUUudmFsaWRhdGUocyk7XG4gICAgfSBjYXRjaCB7XG4gICAgICByZXR1cm4gZmFsc2U7XG4gICAgfVxuICB9XG5cbiAgLy8gPT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PSBjb2lucyBvbiB0aGUgM0QgYm9hcmRcbiAgcHJpdmF0ZSBidWlsZENvaW5zKCk6IHZvaWQge1xuICAgIGNvbnN0IGcgPSB0aGlzLmc7XG4gICAgdGhpcy5hY3RpdmVBbmltID0gbnVsbDtcbiAgICB0aGlzLnBsYXllcnMgPSBnLnBsYXllcnMubWFwKChxOiBhbnksIGk6IG51bWJlcikgPT4gKHtcbiAgICAgIGluZGV4OiBpLFxuICAgICAgY29uZmlnOiB7IGlkOiBxLmNvbG9yLCBuYW1lOiBxLm5hbWUsIGlzQUk6ICEhcS5hdXRvLCBwYWxldHRlOiBQQUxFVFRFX0JZX0lELmdldChxLmNvbG9yKSEgfSxcbiAgICAgIHNxdWFyZTogcS5wb3MsXG4gICAgfSkpO1xuICAgIHRoaXMuZm9jdXNUdXJuID0gLTE7XG4gICAgdGhpcy5ob2xkID0gZmFsc2U7XG4gICAgd2luZG93LmNsZWFyVGltZW91dCh0aGlzLmhvbGRUKTtcbiAgICB0aGlzLmJvYXJkU2NlbmUuY29pbnMucmVidWlsZEZvclBsYXllcnModGhpcy5wbGF5ZXJzKTtcbiAgICB0aGlzLmxheW91dCgpO1xuICB9XG5cbiAgcHJpdmF0ZSBsYXlvdXQoKTogdm9pZCB7XG4gICAgaWYgKCF0aGlzLmcpIHJldHVybjtcbiAgICBpZiAoIXRoaXMuYnVzeSkgdGhpcy5nLnBsYXllcnMuZm9yRWFjaCgocTogYW55LCBpOiBudW1iZXIpID0+ICh0aGlzLnBsYXllcnNbaV0uc3F1YXJlID0gcS5wb3MpKTtcbiAgICB0aGlzLmJvYXJkU2NlbmUuY29pbnMubGF5b3V0QWxsUmVzdGluZyh0aGlzLnBsYXllcnMpO1xuICAgIHRoaXMuYm9hcmRTY2VuZS5jb2lucy5zZXRBY3RpdmVQbGF5ZXIodGhpcy5nLm92ZXIgPyAtMSA6IHRoaXMuYnVzeSA/IHRoaXMuYWN0b3IgOiB0aGlzLmcudHVybik7XG4gIH1cblxuICBwcml2YXRlIGFuaW0oYTogT21pdDxBY3RpdmVBbmltLCAnZWxhcHNlZCcgfCAnZG9uZSc+KTogUHJvbWlzZTx2b2lkPiB7XG4gICAgcmV0dXJuIG5ldyBQcm9taXNlKChkb25lKSA9PiB7XG4gICAgICB0aGlzLmFjdGl2ZUFuaW0gPSB7IC4uLmEsIGVsYXBzZWQ6IDAsIGRvbmUgfTtcbiAgICB9KTtcbiAgfVxuICBwcml2YXRlIHdhaXQoc2VjOiBudW1iZXIpOiBQcm9taXNlPHZvaWQ+IHtcbiAgICByZXR1cm4gdGhpcy5hbmltKHsga2luZDogJ3dhaXQnLCBwbGF5ZXJJbmRleDogLTEsIGR1cmF0aW9uOiBzZWMgfSk7XG4gIH1cblxuICAvKiogUGxheXMgdGhlIGVuZ2luZSdzIGV2ZW50cyB3aXRoIHRoZSAzRCBhbmltYXRpb25zLCBsaWtlIHRoZSAyRCBnYW1lJ3MgcGxheSgpLiAqL1xuICBwcml2YXRlIGFzeW5jIHBsYXkoZXY6IGFueVtdLCBnZW46IG51bWJlcik6IFByb21pc2U8dm9pZD4ge1xuICAgIGZvciAoY29uc3QgZSBvZiBldikge1xuICAgICAgaWYgKGdlbiAhPT0gdGhpcy5nZW4pIHJldHVybjtcbiAgICAgIGNvbnN0IGk6IG51bWJlciA9IGUucDtcbiAgICAgIGNvbnN0IHAgPSB0aGlzLnBsYXllcnNbaV07XG4gICAgICBjb25zdCBuYW1lID0gdGhpcy5nLnBsYXllcnNbaV0ubmFtZTtcbiAgICAgIGlmIChlLnQgPT09ICdlbnRlcicpIHtcbiAgICAgICAgdGhpcy5hdWRpby5wbGF5RW50ZXIoKTtcbiAgICAgICAgYXdhaXQgdGhpcy5hbmltKHsga2luZDogJ2hvcCcsIHBsYXllckluZGV4OiBpLCBkdXJhdGlvbjogMC40LCBmcm9tU3F1YXJlOiAwLCBwYXRoU3F1YXJlczogWzFdLCBzdGVwSW5kZXg6IDAgfSk7XG4gICAgICAgIHAuc3F1YXJlID0gMTtcbiAgICAgICAgdGhpcy5ub3RlID0gJ0RoYXlhbSEgRW50ZXJlZCB0aGUgYm9hcmQnO1xuICAgICAgfSBlbHNlIGlmIChlLnQgPT09ICdob3AnKSB7XG4gICAgICAgIGF3YWl0IHRoaXMuYW5pbSh7IGtpbmQ6ICdob3AnLCBwbGF5ZXJJbmRleDogaSwgZHVyYXRpb246IDAuMjQsIGZyb21TcXVhcmU6IHAuc3F1YXJlLCBwYXRoU3F1YXJlczogZS5wYXRoLCBzdGVwSW5kZXg6IDAgfSk7XG4gICAgICAgIHAuc3F1YXJlID0gZS5wYXRoW2UucGF0aC5sZW5ndGggLSAxXTtcbiAgICAgIH0gZWxzZSBpZiAoZS50ID09PSAnbGFkZGVyJykge1xuICAgICAgICBhd2FpdCB0aGlzLndhaXQoMC4xMik7XG4gICAgICAgIHRoaXMuaHVkLnNob3dCYW5uZXIoYFx1RDgzRVx1REU5QyAke25hbWV9IGNsaW1icyB0aGUgbGFkZGVyICR7ZS5mcm9tfSBcdTIxOTIgJHtlLnRvfSFgLCAnbGFkZGVyJywgMjgwMCk7XG4gICAgICAgIGNvbnN0IGxhZGRlciA9IHRoaXMuYm9hcmRTY2VuZS5sYWRkZXJzLmdldExhZGRlckJ5Rm9vdChlLmZyb20pO1xuICAgICAgICBjb25zdCBydW5ncyA9IGxhZGRlciA/IGxhZGRlci5ydW5nQ291bnQgOiA2O1xuICAgICAgICBhd2FpdCB0aGlzLmFuaW0oe1xuICAgICAgICAgIGtpbmQ6ICdsYWRkZXInLFxuICAgICAgICAgIHBsYXllckluZGV4OiBpLFxuICAgICAgICAgIGR1cmF0aW9uOiBNYXRoLm1heCgwLjk1LCBNYXRoLm1pbigxLjg1LCBydW5ncyAqIDAuMTYpKSxcbiAgICAgICAgICBsYWRkZXJGb290OiBlLmZyb20sXG4gICAgICAgICAgbGFzdFJ1bmdTb3VuZDogLTEsXG4gICAgICAgIH0pO1xuICAgICAgICB0aGlzLmF1ZGlvLnBsYXkoJ2xhZGRlcl9jb21wbGV0ZScsIDAuODUpO1xuICAgICAgICBwLnNxdWFyZSA9IGUudG87XG4gICAgICAgIHRoaXMubm90ZSA9IGBcdUQ4M0VcdURFOUMgTGFkZGVyISAke2UuZnJvbX0gXHUyMTkyICR7ZS50b31gO1xuICAgICAgfSBlbHNlIGlmIChlLnQgPT09ICdzbmFrZScpIHtcbiAgICAgICAgYXdhaXQgdGhpcy53YWl0KDAuMTIpO1xuICAgICAgICB0aGlzLmh1ZC5zaG93QmFubmVyKGBcdUQ4M0RcdURDMEQgJHtuYW1lfSBpcyBzd2FsbG93ZWQgYnkgdGhlIHNuYWtlICR7ZS5mcm9tfSBcdTIxOTIgJHtlLnRvfSFgLCAnc25ha2UnLCAzMjAwKTtcbiAgICAgICAgdGhpcy5hdWRpby5wbGF5KCdzbmFrZV9oaXNzJywgMC44NSk7XG4gICAgICAgIHZpYnJhdGVMaWdodCgzNSk7XG4gICAgICAgIGF3YWl0IHRoaXMuYW5pbSh7IGtpbmQ6ICdzbmFrZScsIHBsYXllckluZGV4OiBpLCBkdXJhdGlvbjogMi4zNSwgc25ha2VIZWFkOiBlLmZyb20sIHN3YWxsb3dTb3VuZFBsYXllZDogZmFsc2UgfSk7XG4gICAgICAgIHAuc3F1YXJlID0gZS50bztcbiAgICAgICAgdGhpcy5ub3RlID0gYFx1RDgzRFx1REMwRCBTbmFrZSBiaXRlISAke2UuZnJvbX0gXHUyMTkyICR7ZS50b31gO1xuICAgICAgfSBlbHNlIGlmIChlLnQgPT09ICd3YXN0ZScpIHtcbiAgICAgICAgYXdhaXQgdGhpcy53YWl0KDAuMTUpO1xuICAgICAgICB0aGlzLmF1ZGlvLnBsYXlXYXN0ZSgpO1xuICAgICAgICB0aGlzLmh1ZC5zaG93QmFubmVyKGUudG8gPyBgXHVEODNEXHVEQ0E4IFJvdW5kIHdhc3RlZCEgJHtuYW1lfSBnb2VzIGJhY2sgdG8gJHtlLnRvfWAgOiBgXHVEODNEXHVEQ0E4IFJvdW5kIHdhc3RlZCEgJHtuYW1lfSBnb2VzIGJhY2sgb2ZmIHRoZSBib2FyZGAsICdzbmFrZScsIDMwMDApO1xuICAgICAgICBhd2FpdCB0aGlzLmFuaW0oeyBraW5kOiAnd2lnZ2xlJywgcGxheWVySW5kZXg6IGksIGR1cmF0aW9uOiAwLjY1IH0pO1xuICAgICAgICBpZiAoZS5mcm9tICE9PSBlLnRvKSB7XG4gICAgICAgICAgYXdhaXQgdGhpcy5hbmltKHsga2luZDogJ3JldHVybicsIHBsYXllckluZGV4OiBpLCBkdXJhdGlvbjogMC44LCBmcm9tU3F1YXJlOiBlLmZyb20sIHRvU3F1YXJlOiBlLnRvIH0pO1xuICAgICAgICAgIHAuc3F1YXJlID0gZS50bztcbiAgICAgICAgfSBlbHNlIGF3YWl0IHRoaXMud2FpdCgwLjkpO1xuICAgICAgICBhd2FpdCB0aGlzLndhaXQoMC41KTtcbiAgICAgICAgdGhpcy5ub3RlID0gYFx1RDgzRFx1RENBOCBQYXN0IDEyMiBcdTIwMTQgcm91bmQgd2FzdGVkJHtlLnRvID8gJywgYmFjayB0byAnICsgZS50byA6ICcnfWA7XG4gICAgICB9IGVsc2UgaWYgKGUudCA9PT0gJ2ZpbmlzaCcpIHtcbiAgICAgICAgdGhpcy5hdWRpby5wbGF5KCd3aW5fZmFuZmFyZScsIDAuOSk7XG4gICAgICAgIHRoaXMuYm9hcmRTY2VuZS50cmlnZ2VyVmljdG9yeVBhcnRpY2xlcygpO1xuICAgICAgICB0aGlzLmh1ZC5zaG93QmFubmVyKGBcdUQ4M0NcdURGQzYgJHtuYW1lfSByZWFjaGVkIFBhcmFtYXBhZGhhbSBcdTIwMTQgJHtvcmRpbmFsKGUucmFuayl9IWAsICdsYWRkZXInLCAzNTAwKTtcbiAgICAgICAgYXdhaXQgdGhpcy53YWl0KDEuNik7XG4gICAgICB9XG4gICAgICBpZiAoZ2VuICE9PSB0aGlzLmdlbikgcmV0dXJuO1xuICAgICAgdGhpcy5ib2FyZFNjZW5lLmNvaW5zLmxheW91dEFsbFJlc3RpbmcodGhpcy5wbGF5ZXJzKTtcbiAgICB9XG4gIH1cblxuICAvLyA9PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09IHR1cm4gZmxvdyAoYXMgdGhlIDJEIGdhbWUpXG4gIHByaXZhdGUgdGVzdEJhZGdlKCk6IHZvaWQge1xuICAgIHRoaXMuaHVkLnNldFRlc3RCYWRnZSh0aGlzLmZvcmNlZCA/IHRoaXMuZm9yY2VkLmxlbmd0aCA6IDApO1xuICB9XG4gIHByaXZhdGUgZm9yY2VkUm9sbCgpOiBSb2xsIHwgbnVsbCB7XG4gICAgaWYgKCF0aGlzLmZvcmNlZCB8fCAhdGhpcy5mb3JjZWQubGVuZ3RoKSByZXR1cm4gbnVsbDtcbiAgICBjb25zdCB2ID0gdGhpcy5mb3JjZWQuc2hpZnQoKSBhcyBudW1iZXI7XG4gICAgdGhpcy50ZXN0QmFkZ2UoKTtcbiAgICBjb25zdCBmID0gRkFDRVNbdl0gfHwgRkFDRVNbMl07XG4gICAgcmV0dXJuIHsgYTogZlswXSwgYjogZlsxXSwgdjogRkFDRVNbdl0gPyB2IDogMiB9O1xuICB9XG5cbiAgcHJpdmF0ZSBhc3luYyBkb1JvbGwoZ2l2ZW4/OiBSb2xsKTogUHJvbWlzZTxib29sZWFuPiB7XG4gICAgY29uc3QgZyA9IHRoaXMuZztcbiAgICBpZiAoIWcgfHwgdGhpcy5idXN5IHx8ICh0aGlzLmhvbGQgJiYgIWdpdmVuKSB8fCAhRS5jYW5Sb2xsKGcpKSByZXR1cm4gZmFsc2U7XG4gICAgaWYgKHRoaXMucmVwbGF5ICYmICFnaXZlbikgcmV0dXJuIGZhbHNlO1xuICAgIGNvbnN0IGdlbiA9IHRoaXMuZ2VuO1xuICAgIHRoaXMuYXVkaW8udW5sb2NrKCk7XG4gICAgdGhpcy5hY3RvciA9IHRoaXMubm90ZUJ5ID0gdGhpcy5sYXN0QWN0b3IgPSBnLnR1cm47XG4gICAgdGhpcy5idXN5ID0gdHJ1ZTtcbiAgICB0aGlzLm5vdGUgPSAnJztcbiAgICB0aGlzLnJvbGxWYWwgPSAnJztcbiAgICB0aGlzLmJvYXJkU2NlbmUuY2xlYXJWaWN0b3J5UGFydGljbGVzKCk7XG4gICAgdGhpcy5yZWZyZXNoKCk7XG4gICAgY29uc3QgciA9IGdpdmVuIHx8IHRoaXMuZm9yY2VkUm9sbCgpIHx8IChFLnJvbGxWYWx1ZSgpIGFzIFJvbGwpO1xuICAgIHZpYnJhdGVMaWdodCgxOCk7XG4gICAgdGhpcy5hdWRpby5wbGF5KCdkaWNlX3JvbGwnLCAwLjg1LCAwLjk0ICsgTWF0aC5yYW5kb20oKSAqIDAuMTIpO1xuICAgIGF3YWl0IG5ldyBQcm9taXNlPHZvaWQ+KChyZXMpID0+IHRoaXMuZGljZVRyYXkuc3RhcnRSb2xsKHIuYSBhcyAwLCByLmIgYXMgMCwgcmVzKSk7XG4gICAgaWYgKGdlbiAhPT0gdGhpcy5nZW4pIHJldHVybiBmYWxzZTtcbiAgICB0aGlzLnJvbGxWYWwgPSBTdHJpbmcoci52KTtcbiAgICBjb25zdCB0dXJuQmVmb3JlID0gZy50dXJuO1xuICAgIGNvbnN0IGV2ID0gRS5hcHBseVJvbGwoZywgcik7XG4gICAgdGhpcy5yZWNFdih7IGs6ICdyb2xsJywgYTogci5hLCBiOiByLmIsIHY6IHIudiB9KTtcbiAgICBpZiAoZy5tb2RlID09PSAndG90YWwnICYmIGcuc2VyaWVzKSB0aGlzLm5vdGUgPSBgJHtyLnZ9IFx1MjAxNCByb2xsIGFnYWluYDtcbiAgICB0aGlzLnJlZnJlc2goKTtcbiAgICBhd2FpdCB0aGlzLnBsYXkoZXYsIGdlbik7XG4gICAgaWYgKGdlbiAhPT0gdGhpcy5nZW4pIHJldHVybiBmYWxzZTtcbiAgICBpZiAoIWcuc2VyaWVzICYmIGcubGFzdCAmJiBnLmxhc3Qud2FzdGVkICYmICF0aGlzLm5vdGUpIHRoaXMubm90ZSA9ICdcdUQ4M0RcdURDQTggUGFzdCAxMjIgXHUyMDE0IHJvdW5kIHdhc3RlZCc7XG4gICAgaWYgKGcuc2VyaWVzICYmIGcudHVybiA9PT0gdHVybkJlZm9yZSkgdGhpcy5hdWRpby5wbGF5KCd0dXJuX2NoaW1lJywgMC41LCAxLjE4KTtcbiAgICB0aGlzLmJ1c3kgPSBmYWxzZTtcbiAgICB0aGlzLnNhdmUoKTtcbiAgICB0aGlzLmxheW91dCgpO1xuICAgIHRoaXMucmVmcmVzaCgpO1xuICAgIHRoaXMuYWZ0ZXJTdGVwKCk7XG4gICAgcmV0dXJuIHRydWU7XG4gIH1cblxuICBwcml2YXRlIGFmdGVyU3RlcCgpOiB2b2lkIHtcbiAgICBpZiAodGhpcy5yZXBsYXkgfHwgIXRoaXMuZykgcmV0dXJuO1xuICAgIGlmICh0aGlzLmcucGhhc2UgPT09ICdhc2snKSByZXR1cm4gdGhpcy5odWQuc2hvd0Fzayh0aGlzLmcpO1xuICAgIGlmICh0aGlzLmcub3ZlcikgcmV0dXJuIHRoaXMuc2hvd1dpbigpO1xuICAgIHRoaXMuYWlLaWNrKCk7XG4gIH1cblxuICBwcml2YXRlIGFpS2ljaygpOiB2b2lkIHtcbiAgICB3aW5kb3cuY2xlYXJUaW1lb3V0KHRoaXMuYWlUKTtcbiAgICB0aGlzLmFpVCA9IHdpbmRvdy5zZXRUaW1lb3V0KCgpID0+IHtcbiAgICAgIGNvbnN0IGcgPSB0aGlzLmc7XG4gICAgICBpZiAoZyAmJiAhdGhpcy5idXN5ICYmICF0aGlzLmhvbGQgJiYgIXRoaXMucmVwbGF5ICYmICF0aGlzLmh1ZC5vdmVybGF5T3BlbigpICYmIGcucGhhc2UgPT09ICdyb2xsJyAmJiBFLmN1cihnKS5hdXRvKSB2b2lkIHRoaXMuZG9Sb2xsKCk7XG4gICAgfSwgNzAwKTtcbiAgfVxuXG4gIHByaXZhdGUgc2hvd1dpbigpOiB2b2lkIHtcbiAgICB0aGlzLmh1ZC5zaG93V2luKHRoaXMuZyk7XG4gICAgdGhpcy5yZWZyZXNoKCk7XG4gIH1cblxuICBwcml2YXRlIGNhbkh1bWFuUm9sbCgpOiBib29sZWFuIHtcbiAgICBjb25zdCBnID0gdGhpcy5nO1xuICAgIHJldHVybiAhIWcgJiYgIXRoaXMuYnVzeSAmJiAhdGhpcy5ob2xkICYmICF0aGlzLnJlcGxheSAmJiBFLmNhblJvbGwoZykgJiYgIUUuY3VyKGcpLmF1dG8gJiYgIXRoaXMuaHVkLm92ZXJsYXlPcGVuKCk7XG4gIH1cblxuICBwcml2YXRlIG1lc3NhZ2UoKTogc3RyaW5nIHtcbiAgICBjb25zdCBnID0gdGhpcy5nO1xuICAgIGNvbnN0IHAgPSBFLmN1cihnKTtcbiAgICBjb25zdCBwcmUgPSB0aGlzLm5vdGUgPyAodGhpcy5ub3RlQnkgIT09IGcudHVybiAmJiAhdGhpcy5idXN5ID8gZy5wbGF5ZXJzW3RoaXMubm90ZUJ5XS5uYW1lICsgJzogJyA6ICcnKSArIHRoaXMubm90ZSArICcgXHUwMEI3ICcgOiAnJztcbiAgICBpZiAoZy5vdmVyKSByZXR1cm4gJ1RhcCBcdTI2MzAgZm9yIGEgbmV3IGdhbWUnO1xuICAgIGlmICh0aGlzLmJ1c3kpIHJldHVybiB0aGlzLm5vdGUgfHwgJyc7XG4gICAgaWYgKHRoaXMucmVwbGF5KSByZXR1cm4gJ1x1MjVCNiBSZXBsYXlpbmcgdGhlIHJlY29yZGluZ1x1MjAyNic7XG4gICAgaWYgKGcucGhhc2UgPT09ICduZXh0JykgcmV0dXJuIHByZSArICdUdXJuIG92ZXIgXHUyMDE0IHRhcCBOZXh0IFx1Mjc5Qyc7XG4gICAgaWYgKGcucGhhc2UgPT09ICdhc2snKSByZXR1cm4gJyc7XG4gICAgaWYgKGcuc2VyaWVzKSByZXR1cm4gcHJlICsgKGcubXNnIHx8ICdSb2xsIGFnYWluJyk7XG4gICAgaWYgKHAuYXV0bykgcmV0dXJuIHByZSArICdDb21wdXRlciBpcyByb2xsaW5nXHUyMDI2JztcbiAgICBpZiAocC5wb3MgPT09IDApIHJldHVybiBwcmUgKyAnUm9sbCBhIDEgKFx1MEJBNFx1MEJCRVx1MEJBRlx1MEJBRVx1MEJDRCkgdG8gZW50ZXIgdGhlIGJvYXJkJztcbiAgICBpZiAocC5wb3MgPj0gRS5aT05FKSByZXR1cm4gcHJlICsgJ09ubHkgMXMgY291bnQgbm93JztcbiAgICByZXR1cm4gcHJlICsgJ1RhcCB0aGUgZGljZSB0byByb2xsJztcbiAgfVxuXG4gIHByaXZhdGUgcmVmcmVzaCgpOiB2b2lkIHtcbiAgICBjb25zdCBnID0gdGhpcy5nO1xuICAgIGlmICghZykgcmV0dXJuO1xuICAgIGNvbnN0IHRpID0gdGhpcy5idXN5ID8gdGhpcy5hY3RvciA6IGcudHVybjtcbiAgICBpZiAoIXRoaXMuYnVzeSAmJiAhZy5vdmVyICYmIHRoaXMucGxheWVycy5sZW5ndGggJiYgdGkgIT09IHRoaXMuZm9jdXNUdXJuKSB7XG4gICAgICBjb25zdCB6b29tZWQgPSB0aGlzLmJvYXJkU2NlbmUuaXNGb2xsb3dpbmcoKTtcbiAgICAgIGNvbnN0IGZpcnN0ID0gdGhpcy5mb2N1c1R1cm4gPCAwO1xuICAgICAgdGhpcy5mb2N1c1R1cm4gPSB0aTtcbiAgICAgIC8vIHpvb21lZDogc3RheSAyIHMgb24gdGhlIGxhc3QgY29pbjsgYXV0by1wYXNzOiBpZ25vcmUgdGFwcyBmb3IgMS41IHMgc28gYW4gZXh0cmEgdGFwIGNhbid0IHVzZSB0aGUgbmV4dCBwbGF5ZXIncyByb2xsXG4gICAgICBjb25zdCBob2xkTXMgPSBmaXJzdCB8fCB0aGlzLnJlcGxheSA/IDAgOiB6b29tZWQgPyAyMDAwIDogZy5hdXRvUGFzcyA/IDE1MDAgOiAwO1xuICAgICAgaWYgKGhvbGRNcykge1xuICAgICAgICB0aGlzLmhvbGQgPSB0cnVlO1xuICAgICAgICB3aW5kb3cuY2xlYXJUaW1lb3V0KHRoaXMuaG9sZFQpO1xuICAgICAgICB0aGlzLmhvbGRUID0gd2luZG93LnNldFRpbWVvdXQoKCkgPT4ge1xuICAgICAgICAgIHRoaXMuaG9sZCA9IGZhbHNlO1xuICAgICAgICAgIHRoaXMucmVmcmVzaCgpO1xuICAgICAgICAgIHRoaXMuYWlLaWNrKCk7XG4gICAgICAgIH0sIGhvbGRNcyk7XG4gICAgICB9XG4gICAgICBpZiAoIWZpcnN0KSB0aGlzLmF1ZGlvLnBsYXkoJ3R1cm5fY2hpbWUnLCAwLjQ1LCAwLjk2KTtcbiAgICB9XG4gICAgY29uc3QgY3AgPSBFLmN1cihnKTtcbiAgICB0aGlzLmh1ZC5yZW5kZXIoe1xuICAgICAgZyxcbiAgICAgIGRpc3A6IHRoaXMucGxheWVycy5tYXAoKHApID0+IHAuc3F1YXJlKSxcbiAgICAgIGJ1c3k6IHRoaXMuYnVzeSxcbiAgICAgIGFjdG9yOiB0aGlzLmFjdG9yLFxuICAgICAgY2FuUm9sbDogdGhpcy5jYW5IdW1hblJvbGwoKSxcbiAgICAgIGNwdVJvbGxpbmc6ICFnLm92ZXIgJiYgIXRoaXMucmVwbGF5ICYmIGNwLmF1dG8gJiYgZy5waGFzZSA9PT0gJ3JvbGwnLFxuICAgICAgbWVzc2FnZTogdGhpcy5tZXNzYWdlKCksXG4gICAgICByb2xsVmFsOiB0aGlzLnJvbGxWYWwsXG4gICAgfSk7XG4gICAgdGhpcy5ib2FyZFNjZW5lLmNvaW5zLnNldEFjdGl2ZVBsYXllcihnLm92ZXIgPyAtMSA6IHRpKTtcbiAgICB0aGlzLnN5bmNXaW5kb3dTdGF0ZSgpO1xuICB9XG5cbiAgLy8gPT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PSBzZXR1cCAvIG5ldyBnYW1lXG4gIHByaXZhdGUgb3BlblNldHVwKCk6IHZvaWQge1xuICAgIHRoaXMuaHVkLm9wZW5TZXR1cCh0aGlzLmhhc1NhdmUoKSk7XG4gIH1cblxuICBwcml2YXRlIHN0YXJ0R2FtZShyYW5kb206IGJvb2xlYW4pOiB2b2lkIHtcbiAgICBjb25zdCBjID0gdGhpcy5odWQuY2hvc2VuKCk7XG4gICAgdGhpcy5zdG9wUmVjb3JkaW5nKCk7XG4gICAgdGhpcy5uZXdHYW1lU3RhdGUocmFuZG9tID8gRS5yYW5kb21HYW1lKGMuc2VhdHMsIHsgbW9kZTogYy5tb2RlLCBhdXRvUGFzczogYy5hdXRvUGFzcyB9KSA6IEUubmV3R2FtZShjLnNlYXRzLCB7IG1vZGU6IGMubW9kZSwgYXV0b1Bhc3M6IGMuYXV0b1Bhc3MgfSkpO1xuICAgIHRoaXMuZm9yY2VkID0gbnVsbDtcbiAgICB0aGlzLnRlc3RCYWRnZSgpO1xuICAgIHRoaXMuaHVkLmhpZGUoJ3NldHVwJyk7XG4gICAgdGhpcy5zYXZlKCk7XG4gICAgdGhpcy5yZWZyZXNoKCk7XG4gICAgdGhpcy5hdWRpby5wbGF5KCd0dXJuX2NoaW1lJywgMC42NSk7XG4gICAgaWYgKHJhbmRvbSkgdGhpcy5odWQudG9hc3QoJ1x1RDgzQ1x1REZCMiBSYW5kb20gc3RhcnQgXHUyMDE0IGV2ZXJ5b25lIGlzIHNvbWV3aGVyZSBvbiB0aGUgYm9hcmQgYWxyZWFkeScpO1xuICAgIGVsc2UgdGhpcy5odWQuc2hvd0Jhbm5lcihgJHt0aGlzLmcucGxheWVyc1swXS5uYW1lfSdzIHR1cm4gXHUyMDE0IHJvbGwgYSAxIHRvIGVudGVyIWApO1xuICAgIGlmIChjLnJlY29yZCkgdGhpcy5zdGFydFJlY29yZGluZygpO1xuICAgIHRoaXMuYWlLaWNrKCk7XG4gIH1cblxuICAvKiogUHV0cyBhIG5ldyBlbmdpbmUgc3RhdGUgb24gdGhlIGJvYXJkIChuZXcgZ2FtZSwgc2F2ZWQgZ2FtZSwgcmVjb3JkaW5nKS4gKi9cbiAgcHJpdmF0ZSBuZXdHYW1lU3RhdGUoeDogYW55KTogdm9pZCB7XG4gICAgdGhpcy5nZW4rKztcbiAgICB0aGlzLmJ1c3kgPSBmYWxzZTtcbiAgICB3aW5kb3cuY2xlYXJUaW1lb3V0KHRoaXMuYWlUKTtcbiAgICB0aGlzLmJvYXJkU2NlbmUuY2xlYXJWaWN0b3J5UGFydGljbGVzKCk7XG4gICAgdGhpcy5nID0geDtcbiAgICB0aGlzLm5vdGUgPSAnJztcbiAgICB0aGlzLnJvbGxWYWwgPSAnJztcbiAgICB0aGlzLmF1ZGlvLnVubG9jaygpO1xuICAgIHRoaXMuYnVpbGRDb2lucygpO1xuICB9XG5cbiAgcHJpdmF0ZSByZXN1bWUoKTogdm9pZCB7XG4gICAgbGV0IHg6IGFueSA9IG51bGw7XG4gICAgdHJ5IHtcbiAgICAgIHggPSBKU09OLnBhcnNlKHNhZmVMb2FkU2V0dGluZyhLRVkuc2F2ZSwgJ251bGwnKSk7XG4gICAgfSBjYXRjaCB7XG4gICAgICB4ID0gbnVsbDtcbiAgICB9XG4gICAgaWYgKCF4IHx8IEUudmFsaWRhdGUoeCkpIHtcbiAgICAgIHRoaXMuaHVkLnRvYXN0KCdUaGUgc2F2ZWQgZ2FtZSBjb3VsZCBub3QgYmUgcmVhZCcpO1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICB0aGlzLm5ld0dhbWVTdGF0ZSh4KTtcbiAgICB0aGlzLmh1ZC5oaWRlKCdzZXR1cCcpO1xuICAgIHRoaXMucmVmcmVzaCgpO1xuICAgIHRoaXMuYWZ0ZXJTdGVwKCk7XG4gIH1cblxuICAvLyA9PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09IHNhdmUgLyBsb2FkIC8gcmVjb3JkIC8gcmVwbGF5ICgyRCBmaWxlIGZvcm1hdHMpXG4gIHByaXZhdGUgZG93bmxvYWRKU09OKG9iajogdW5rbm93biwgbmFtZTogc3RyaW5nKTogdm9pZCB7XG4gICAgY29uc3QgYmxvYiA9IG5ldyBCbG9iKFtKU09OLnN0cmluZ2lmeShvYmosIG51bGwsIDEpXSwgeyB0eXBlOiAnYXBwbGljYXRpb24vanNvbicgfSk7XG4gICAgY29uc3QgYSA9IGRvY3VtZW50LmNyZWF0ZUVsZW1lbnQoJ2EnKTtcbiAgICBhLmhyZWYgPSBVUkwuY3JlYXRlT2JqZWN0VVJMKGJsb2IpO1xuICAgIGEuZG93bmxvYWQgPSBuYW1lO1xuICAgIGRvY3VtZW50LmJvZHkuYXBwZW5kQ2hpbGQoYSk7XG4gICAgYS5jbGljaygpO1xuICAgIHNldFRpbWVvdXQoKCkgPT4ge1xuICAgICAgVVJMLnJldm9rZU9iamVjdFVSTChhLmhyZWYpO1xuICAgICAgYS5yZW1vdmUoKTtcbiAgICB9LCAxNTAwKTtcbiAgfVxuICBwcml2YXRlIGNob29zZUZpbGUoY2I6IChkOiBhbnkpID0+IHZvaWQpOiB2b2lkIHtcbiAgICB0aGlzLmZpbGVQaWNrID0gY2I7XG4gICAgKCQoJ2ZpbGVJbicpIGFzIEhUTUxJbnB1dEVsZW1lbnQpLmNsaWNrKCk7XG4gIH1cbiAgcHJpdmF0ZSBpblByb2dyZXNzKCk6IGJvb2xlYW4ge1xuICAgIGNvbnN0IGcgPSB0aGlzLmc7XG4gICAgcmV0dXJuICEhZyAmJiAhZy5vdmVyICYmICF0aGlzLmh1ZC5zaG93bignc2V0dXAnKSAmJiBnLnBsYXllcnMuc29tZSgocDogYW55KSA9PiBwLnBvcyA+IDApO1xuICB9XG5cbiAgcHJpdmF0ZSBzYXZlVG9GaWxlKCk6IHZvaWQge1xuICAgIGlmICghdGhpcy5nKSByZXR1cm47XG4gICAgdGhpcy5kb3dubG9hZEpTT04oXG4gICAgICB7IGFwcDogJ3BhcmFtYXBhZGhhbScsIHR5cGU6ICdzYXZlJywgdmVyc2lvbjogMSwgc2F2ZWRBdDogbmV3IERhdGUoKS50b0lTT1N0cmluZygpLCBnYW1lOiBFLmNsb25lKHRoaXMuZykgfSxcbiAgICAgIGBwYXJhbWFwYWRoYW0tJHtzdGFtcCgpfS5qc29uYFxuICAgICk7XG4gICAgdGhpcy5odWQudG9hc3QoJ0dhbWUgc2F2ZWQgdG8geW91ciBEb3dubG9hZHMnKTtcbiAgfVxuXG4gIHByaXZhdGUgbG9hZEZsb3coKTogdm9pZCB7XG4gICAgY29uc3QgZnJvbVNldHVwID0gdGhpcy5odWQuc2hvd24oJ3NldHVwJyk7XG4gICAgdGhpcy5jaG9vc2VGaWxlKGFzeW5jIChkKSA9PiB7XG4gICAgICBpZiAoIWQgfHwgZC5hcHAgIT09ICdwYXJhbWFwYWRoYW0nKSByZXR1cm4gdGhpcy5odWQudG9hc3QoJ1RoYXQgaXMgbm90IGEgUGFyYW1hcGFkaGFtIGZpbGUnKTtcbiAgICAgIGlmIChkLnR5cGUgPT09ICdyZWNvcmRpbmcnKSByZXR1cm4gdGhpcy5odWQudG9hc3QoJ1RoYXQgZmlsZSBpcyBhIHJlY29yZGluZyBcdTIwMTQgdXNlIFwiUGxheSBhIHJlY29yZGluZ1wiJyk7XG4gICAgICBjb25zdCB4ID0gZC5nYW1lO1xuICAgICAgY29uc3QgZXJyID0gRS52YWxpZGF0ZSh4KTtcbiAgICAgIGlmIChlcnIpIHJldHVybiB0aGlzLmh1ZC50b2FzdCgnQ2Fubm90IGxvYWQ6ICcgKyBlcnIsIDQwMDApO1xuICAgICAgaWYgKHRoaXMuaW5Qcm9ncmVzcygpICYmICFmcm9tU2V0dXAgJiYgIShhd2FpdCB0aGlzLmh1ZC5jb25maXJtQm94KCdMb2FkIHNhdmVkIGdhbWU/JywgJ1RoaXMgd2lsbCByZXBsYWNlIHRoZSBjdXJyZW50IGdhbWUuJywgJ0xvYWQgc2F2ZWQgZ2FtZScpKSkgcmV0dXJuO1xuICAgICAgdGhpcy5zdG9wUmVjb3JkaW5nKHRydWUpO1xuICAgICAgdGhpcy5odWQuY2xvc2VPdmVybGF5cygpO1xuICAgICAgdGhpcy5uZXdHYW1lU3RhdGUoeCk7XG4gICAgICB0aGlzLmZvcmNlZCA9IGQudGVzdCAmJiBBcnJheS5pc0FycmF5KGQudGVzdC5yb2xscykgPyBkLnRlc3Qucm9sbHMuc2xpY2UoKSA6IG51bGw7XG4gICAgICB0aGlzLnRlc3RCYWRnZSgpO1xuICAgICAgdGhpcy5zYXZlKCk7XG4gICAgICB0aGlzLnJlZnJlc2goKTtcbiAgICAgIGlmIChkLnRlc3QpIHtcbiAgICAgICAgYXdhaXQgdGhpcy5odWQuY29uZmlybUJveChcbiAgICAgICAgICAnXHVEODNFXHVEREVBICcgKyBkLnRlc3QudGl0bGUsXG4gICAgICAgICAgZC50ZXN0LmV4cGVjdCArICh0aGlzLmZvcmNlZCAmJiB0aGlzLmZvcmNlZC5sZW5ndGggPyBgXFxuXFxuVGhlIGRpY2Ugd2lsbCBzaG93OiAke3RoaXMuZm9yY2VkLmpvaW4oJywgJyl9ICh0aGVuIHJhbmRvbSkuYCA6ICcnKSxcbiAgICAgICAgICAnU3RhcnQgdGVzdCcsXG4gICAgICAgICAgbnVsbFxuICAgICAgICApO1xuICAgICAgICB0aGlzLnJlZnJlc2goKTtcbiAgICAgICAgdGhpcy5hZnRlclN0ZXAoKTtcbiAgICAgIH0gZWxzZSB7XG4gICAgICAgIHRoaXMuaHVkLnRvYXN0KCdTYXZlZCBnYW1lIGxvYWRlZCBcdTIwMTQgY2Fycnkgb24hJyk7XG4gICAgICAgIHRoaXMuYWZ0ZXJTdGVwKCk7XG4gICAgICB9XG4gICAgfSk7XG4gIH1cblxuICBwcml2YXRlIHBlcnNpc3RSZWMoKTogdm9pZCB7XG4gICAgc2FmZVNhdmVTZXR0aW5nKEtFWS5yZWMsIHRoaXMucmVjID8gSlNPTi5zdHJpbmdpZnkodGhpcy5yZWMpIDogJ251bGwnKTtcbiAgfVxuICBwcml2YXRlIHJlY0xhYmVsKCk6IHZvaWQge1xuICAgICQoJ21SZWMnKS50ZXh0Q29udGVudCA9IHRoaXMucmVjID8gYFx1MjNGOSBTdG9wIHJlY29yZGluZyAmIHNhdmUgKCR7dGhpcy5yZWMuZXZlbnRzLmxlbmd0aH0gc3RlcHMpYCA6ICdcdTIzRkEgU3RhcnQgcmVjb3JkaW5nJztcbiAgICAkKCdyZWNEb3QnKS5jbGFzc0xpc3QudG9nZ2xlKCdvbicsICEhdGhpcy5yZWMgJiYgIXRoaXMucmVwbGF5KTtcbiAgfVxuICBwcml2YXRlIHN0YXJ0UmVjb3JkaW5nKCk6IHZvaWQge1xuICAgIGlmICghdGhpcy5nKSByZXR1cm47XG4gICAgdGhpcy5yZWMgPSB7IHN0YXJ0ZWRBdDogbmV3IERhdGUoKS50b0lTT1N0cmluZygpLCBzdGFydDogRS5jbG9uZSh0aGlzLmcpLCBldmVudHM6IFtdIH07XG4gICAgdGhpcy5wZXJzaXN0UmVjKCk7XG4gICAgdGhpcy5yZWNMYWJlbCgpO1xuICAgIHRoaXMuaHVkLnRvYXN0KCdcdTIzRkEgUmVjb3JkaW5nIHN0YXJ0ZWQnKTtcbiAgfVxuICBwcml2YXRlIHN0b3BSZWNvcmRpbmcoc2lsZW50ID0gZmFsc2UpOiB2b2lkIHtcbiAgICBpZiAoIXRoaXMucmVjKSByZXR1cm47XG4gICAgY29uc3QgciA9IHRoaXMucmVjO1xuICAgIHRoaXMucmVjID0gbnVsbDtcbiAgICB0aGlzLnBlcnNpc3RSZWMoKTtcbiAgICB0aGlzLnJlY0xhYmVsKCk7XG4gICAgaWYgKCFyLmV2ZW50cy5sZW5ndGgpIHtcbiAgICAgIGlmICghc2lsZW50KSB0aGlzLmh1ZC50b2FzdCgnTm90aGluZyB3YXMgcmVjb3JkZWQnKTtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgdGhpcy5kb3dubG9hZEpTT04oXG4gICAgICB7IGFwcDogJ3BhcmFtYXBhZGhhbScsIHR5cGU6ICdyZWNvcmRpbmcnLCB2ZXJzaW9uOiAxLCByZWNvcmRlZEF0OiByLnN0YXJ0ZWRBdCwgc3RlcHM6IHIuZXZlbnRzLmxlbmd0aCwgc3RhcnQ6IHIuc3RhcnQsIGV2ZW50czogci5ldmVudHMgfSxcbiAgICAgIGBwYXJhbWFwYWRoYW0tcmVjb3JkaW5nLSR7c3RhbXAoKX0uanNvbmBcbiAgICApO1xuICAgIHRoaXMuaHVkLnRvYXN0KGBSZWNvcmRpbmcgc2F2ZWQgdG8gRG93bmxvYWRzICgke3IuZXZlbnRzLmxlbmd0aH0gc3RlcHMpYCk7XG4gIH1cbiAgcHJpdmF0ZSByZWNFdihlOiBSZWNFdmVudCk6IHZvaWQge1xuICAgIGlmICghdGhpcy5yZWMgfHwgdGhpcy5yZXBsYXkpIHJldHVybjtcbiAgICB0aGlzLnJlYy5ldmVudHMucHVzaChlKTtcbiAgICB0aGlzLnBlcnNpc3RSZWMoKTtcbiAgICB0aGlzLnJlY0xhYmVsKCk7XG4gICAgaWYgKHRoaXMuZy5vdmVyKSBzZXRUaW1lb3V0KCgpID0+IHRoaXMuc3RvcFJlY29yZGluZygpLCAxNTAwKTtcbiAgfVxuXG4gIHByaXZhdGUgc2V0UGF1c2VJY29uKCk6IHZvaWQge1xuICAgICQoJ3JQYXVzZScpLmlubmVySFRNTCA9IHRoaXMuUi5wYXVzZWQgPyBJQ09OX1BMQVkgOiBJQ09OX1BBVVNFO1xuICAgICQoJ3JQYXVzZScpLnNldEF0dHJpYnV0ZSgnYXJpYS1sYWJlbCcsIHRoaXMuUi5wYXVzZWQgPyAnUGxheScgOiAnUGF1c2UnKTtcbiAgfVxuXG4gIHByaXZhdGUgcGxheUZsb3coKTogdm9pZCB7XG4gICAgY29uc3QgZnJvbVNldHVwID0gdGhpcy5odWQuc2hvd24oJ3NldHVwJyk7XG4gICAgdGhpcy5jaG9vc2VGaWxlKGFzeW5jIChkKSA9PiB7XG4gICAgICBpZiAoIWQgfHwgZC5hcHAgIT09ICdwYXJhbWFwYWRoYW0nKSByZXR1cm4gdGhpcy5odWQudG9hc3QoJ1RoYXQgaXMgbm90IGEgUGFyYW1hcGFkaGFtIGZpbGUnKTtcbiAgICAgIGlmIChkLnR5cGUgIT09ICdyZWNvcmRpbmcnIHx8ICFBcnJheS5pc0FycmF5KGQuZXZlbnRzKSkgcmV0dXJuIHRoaXMuaHVkLnRvYXN0KCdUaGF0IGZpbGUgaXMgYSBzYXZlZCBnYW1lIFx1MjAxNCB1c2UgXCJMb2FkIHNhdmVkIGdhbWVcIicpO1xuICAgICAgY29uc3QgZXJyID0gRS52YWxpZGF0ZShkLnN0YXJ0KTtcbiAgICAgIGlmIChlcnIpIHJldHVybiB0aGlzLmh1ZC50b2FzdCgnQ2Fubm90IHBsYXk6ICcgKyBlcnIsIDQwMDApO1xuICAgICAgaWYgKHRoaXMuaW5Qcm9ncmVzcygpICYmICFmcm9tU2V0dXAgJiYgIShhd2FpdCB0aGlzLmh1ZC5jb25maXJtQm94KCdQbGF5IHRoZSByZWNvcmRpbmc/JywgJ1BsYXlpbmcgdGhlIHJlY29yZGluZyB3aWxsIHJlcGxhY2UgdGhlIGN1cnJlbnQgZ2FtZS4nLCAnUGxheSByZWNvcmRpbmcnKSkpXG4gICAgICAgIHJldHVybjtcbiAgICAgIHRoaXMuc3RvcFJlY29yZGluZyh0cnVlKTtcbiAgICAgIHRoaXMuaHVkLmNsb3NlT3ZlcmxheXMoKTtcbiAgICAgIHZvaWQgdGhpcy5wbGF5UmVjb3JkaW5nKGQpO1xuICAgIH0pO1xuICB9XG5cbiAgcHJpdmF0ZSBzbGVlcChtczogbnVtYmVyKTogUHJvbWlzZTx2b2lkPiB7XG4gICAgcmV0dXJuIG5ldyBQcm9taXNlKChyKSA9PiBzZXRUaW1lb3V0KHIsIG1zKSk7XG4gIH1cblxuICBwcml2YXRlIGFzeW5jIHBsYXlSZWNvcmRpbmcoZDogYW55KTogUHJvbWlzZTx2b2lkPiB7XG4gICAgdGhpcy5uZXdHYW1lU3RhdGUoZC5zdGFydCk7XG4gICAgdGhpcy5mb3JjZWQgPSBudWxsO1xuICAgIHRoaXMudGVzdEJhZGdlKCk7XG4gICAgdGhpcy5yZXBsYXkgPSB0cnVlO1xuICAgIHRoaXMuUi5wYXVzZWQgPSBmYWxzZTtcbiAgICB0aGlzLlIuc3RvcCA9IGZhbHNlO1xuICAgICQoJ3NoaWVsZCcpLmNsYXNzTGlzdC5hZGQoJ29uJyk7XG4gICAgJCgncmJhcicpLmNsYXNzTGlzdC5hZGQoJ29uJyk7XG4gICAgZG9jdW1lbnQuYm9keS5jbGFzc0xpc3QuYWRkKCdyZXBsYXlpbmcnKTtcbiAgICB0aGlzLnNldFBhdXNlSWNvbigpO1xuICAgIHRoaXMucmVjTGFiZWwoKTtcbiAgICB0aGlzLnJlZnJlc2goKTtcbiAgICBhd2FpdCB0aGlzLnNsZWVwKDkwMCk7XG4gICAgY29uc3QgbiA9IGQuZXZlbnRzLmxlbmd0aDtcbiAgICBsZXQgb2sgPSB0cnVlO1xuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgbjsgaSsrKSB7XG4gICAgICB3aGlsZSAodGhpcy5SLnBhdXNlZCAmJiAhdGhpcy5SLnN0b3ApIGF3YWl0IHRoaXMuc2xlZXAoMTAwKTtcbiAgICAgIGlmICh0aGlzLlIuc3RvcCkgYnJlYWs7XG4gICAgICAkKCdySW5mbycpLnRleHRDb250ZW50ID0gYFx1MjVCNiBSZXBsYXkgJHtpICsgMX0gLyAke259YDtcbiAgICAgIHdoaWxlICh0aGlzLmhvbGQgJiYgIXRoaXMuUi5zdG9wKSBhd2FpdCB0aGlzLnNsZWVwKDUwKTtcbiAgICAgIGlmICghKGF3YWl0IHRoaXMucmVwbGF5U3RlcChkLmV2ZW50c1tpXSkpKSB7XG4gICAgICAgIG9rID0gZmFsc2U7XG4gICAgICAgIHRoaXMuaHVkLnRvYXN0KGBSZWNvcmRpbmcgc3RvcHBlZCBhdCBzdGVwICR7aSArIDF9OiBpdCBkb2VzIG5vdCBtYXRjaCB0aGUgZ2FtZWAsIDUwMDApO1xuICAgICAgICBicmVhaztcbiAgICAgIH1cbiAgICAgIGF3YWl0IHRoaXMuc2xlZXAoNTAwKTtcbiAgICB9XG4gICAgdGhpcy5yZXBsYXkgPSBmYWxzZTtcbiAgICAkKCdzaGllbGQnKS5jbGFzc0xpc3QucmVtb3ZlKCdvbicpO1xuICAgICQoJ3JiYXInKS5jbGFzc0xpc3QucmVtb3ZlKCdvbicpO1xuICAgIGRvY3VtZW50LmJvZHkuY2xhc3NMaXN0LnJlbW92ZSgncmVwbGF5aW5nJyk7XG4gICAgdGhpcy5yZWNMYWJlbCgpO1xuICAgIHRoaXMuc2F2ZSgpO1xuICAgIHRoaXMucmVmcmVzaCgpO1xuICAgIGlmIChvayAmJiAhdGhpcy5SLnN0b3ApIHtcbiAgICAgIHRoaXMuaHVkLnRvYXN0KCdSZXBsYXkgZmluaXNoZWQgXHUyMDE0IHlvdSBjYW4gY2Fycnkgb24gcGxheWluZyBmcm9tIGhlcmUnKTtcbiAgICAgIHNldFRpbWVvdXQoKCkgPT4gKHRoaXMuZy5vdmVyID8gdGhpcy5zaG93V2luKCkgOiB0aGlzLmFmdGVyU3RlcCgpKSwgNjAwKTtcbiAgICB9IGVsc2UgdGhpcy5hZnRlclN0ZXAoKTtcbiAgfVxuXG4gIHByaXZhdGUgYXN5bmMgcmVwbGF5U3RlcChlOiBSZWNFdmVudCk6IFByb21pc2U8Ym9vbGVhbj4ge1xuICAgIGNvbnN0IGcgPSB0aGlzLmc7XG4gICAgaWYgKGUuayA9PT0gJ3JvbGwnKSB7XG4gICAgICBpZiAoIUUuY2FuUm9sbChnKSB8fCAhRkFDRVNbZS52XSkgcmV0dXJuIGZhbHNlO1xuICAgICAgcmV0dXJuIGF3YWl0IHRoaXMuZG9Sb2xsKHsgYTogZS5hLCBiOiBlLmIsIHY6IGUudiB9KTtcbiAgICB9XG4gICAgaWYgKGUuayA9PT0gJ25leHQnKSB7XG4gICAgICBjb25zdCBva2sgPSBFLm5leHQoZyk7XG4gICAgICB0aGlzLm5vdGUgPSAnJztcbiAgICAgIHRoaXMubGF5b3V0KCk7XG4gICAgICB0aGlzLnJlZnJlc2goKTtcbiAgICAgIHJldHVybiBva2s7XG4gICAgfVxuICAgIGlmIChlLmsgPT09ICdhbnN3ZXInKSB7XG4gICAgICBpZiAoZy5waGFzZSAhPT0gJ2FzaycpIHJldHVybiBmYWxzZTtcbiAgICAgIHRoaXMuaHVkLnRvYXN0KGUueWVzID8gJ1x1MjcxNCBDYXJyeSBvbiBwbGF5aW5nJyA6ICdcdTI3MTYgR2FtZSBlbmRlZCcsIDE0MDApO1xuICAgICAgRS5hbnN3ZXIoZywgISFlLnllcyk7XG4gICAgICB0aGlzLmxheW91dCgpO1xuICAgICAgdGhpcy5yZWZyZXNoKCk7XG4gICAgICByZXR1cm4gdHJ1ZTtcbiAgICB9XG4gICAgaWYgKGUuayA9PT0gJ2F1dG9QYXNzJykge1xuICAgICAgZy5hdXRvUGFzcyA9ICEhZS5vbjtcbiAgICAgIGlmIChnLmF1dG9QYXNzICYmIGcucGhhc2UgPT09ICduZXh0JykgRS5uZXh0KGcpO1xuICAgICAgdGhpcy5odWQudG9hc3QoJ0F1dG8tcGFzcyAnICsgKGcuYXV0b1Bhc3MgPyAnb24nIDogJ29mZicpLCAxMjAwKTtcbiAgICAgIHRoaXMubGF5b3V0KCk7XG4gICAgICB0aGlzLnJlZnJlc2goKTtcbiAgICAgIHJldHVybiB0cnVlO1xuICAgIH1cbiAgICByZXR1cm4gZmFsc2U7XG4gIH1cblxuICAvLyA9PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09IGJ1dHRvbnMgYW5kIHNjcmVlbnNcbiAgcHJpdmF0ZSBzb3VuZExhYmVsKCk6IHZvaWQge1xuICAgIGNvbnN0IG9uID0gIXRoaXMuYXVkaW8uaXNNdXRlZCgpO1xuICAgICQoJ3NvdW5kQnRuJykudGV4dENvbnRlbnQgPSBvbiA/ICdcdUQ4M0RcdUREMEEnIDogJ1x1RDgzRFx1REQwNyc7XG4gICAgJCgnbVNvdW5kJykudGV4dENvbnRlbnQgPSAob24gPyAnXHVEODNEXHVERDBBJyA6ICdcdUQ4M0RcdUREMDcnKSArICcgU291bmQ6ICcgKyAob24gPyAnT24nIDogJ09mZicpO1xuICB9XG4gIHByaXZhdGUgdG9nZ2xlU291bmQoKTogdm9pZCB7XG4gICAgdGhpcy5hdWRpby51bmxvY2soKTtcbiAgICB0aGlzLmF1ZGlvLnRvZ2dsZU11dGUoKTtcbiAgICB0aGlzLnNvdW5kTGFiZWwoKTtcbiAgICBpZiAoIXRoaXMuYXVkaW8uaXNNdXRlZCgpKSB0aGlzLmF1ZGlvLnBsYXlFbnRlcigpO1xuICB9XG4gIHByaXZhdGUgdG9nZ2xlWm9vbSgpOiB2b2lkIHtcbiAgICBjb25zdCBvbiA9ICF0aGlzLmJvYXJkU2NlbmUuaXNGb2xsb3dpbmcoKTtcbiAgICB0aGlzLmJvYXJkU2NlbmUuc2V0Rm9sbG93KG9uLCB0aGlzLmZvY3VzQ29pblBvcygpID8/IHVuZGVmaW5lZCk7XG4gICAgJCgnem9vbUJ0bicpLnRleHRDb250ZW50ID0gb24gPyAnXHVEODNEXHVERDBFJyA6ICdcdUQ4M0RcdUREMEQnO1xuICAgICQoJ3pvb21CdG4nKS5jbGFzc0xpc3QudG9nZ2xlKCdvbicsIG9uKTtcbiAgfVxuICBwcml2YXRlIGZvY3VzQ29pblBvcygpOiBUSFJFRS5WZWN0b3IzIHwgbnVsbCB7XG4gICAgaWYgKCF0aGlzLmcgfHwgIXRoaXMucGxheWVycy5sZW5ndGgpIHJldHVybiBudWxsO1xuICAgIGNvbnN0IGkgPSB0aGlzLmJ1c3kgPyB0aGlzLmFjdG9yIDogdGhpcy5ob2xkID8gdGhpcy5sYXN0QWN0b3IgOiB0aGlzLmcudHVybjtcbiAgICBjb25zdCBjb2luID0gdGhpcy5ib2FyZFNjZW5lLmNvaW5zLmdldENvaW4oaSk7XG4gICAgcmV0dXJuIGNvaW4gPyBjb2luLnJvb3QucG9zaXRpb24uY2xvbmUoKSA6IG51bGw7XG4gIH1cblxuICBwcml2YXRlIG9wZW5SdWxlcyhmcm9tOiBzdHJpbmcpOiB2b2lkIHtcbiAgICB0aGlzLnJ1bGVzRnJvbSA9IGZyb207XG4gICAgdGhpcy5odWQuY2xvc2VPdmVybGF5cygpO1xuICAgIHRoaXMuaHVkLnNob3coJ3J1bGVzJyk7XG4gIH1cbiAgcHJpdmF0ZSBjbG9zZVJ1bGVzKCk6IHZvaWQge1xuICAgIHRoaXMuaHVkLmhpZGUoJ3J1bGVzJyk7XG4gICAgaWYgKHRoaXMucnVsZXNGcm9tID09PSAnc2V0dXAnKSB0aGlzLmh1ZC5zaG93KCdzZXR1cCcpO1xuICAgIGVsc2UgdGhpcy5iYWNrVG9HYW1lKCk7XG4gIH1cbiAgcHJpdmF0ZSBvcGVuSW5mbyhpZDogc3RyaW5nLCBmcm9tOiBzdHJpbmcpOiB2b2lkIHtcbiAgICB0aGlzLmluZm9Gcm9tID0gZnJvbTtcbiAgICB0aGlzLmh1ZC5jbG9zZU92ZXJsYXlzKCk7XG4gICAgdGhpcy5odWQuc2hvdyhpZCk7XG4gIH1cbiAgcHJpdmF0ZSBjbG9zZUluZm8oaWQ6IHN0cmluZyk6IHZvaWQge1xuICAgIHRoaXMuaHVkLmhpZGUoaWQpO1xuICAgIGlmICh0aGlzLmluZm9Gcm9tID09PSAnc2V0dXAnKSB0aGlzLmh1ZC5zaG93KCdzZXR1cCcpO1xuICAgIGVsc2UgaWYgKHRoaXMuaW5mb0Zyb20gPT09ICdtZW51JykgdGhpcy5odWQuc2hvdygnbWVudScpO1xuICAgIGVsc2UgdGhpcy5iYWNrVG9HYW1lKCk7XG4gIH1cbiAgcHJpdmF0ZSBiYWNrVG9HYW1lKCk6IHZvaWQge1xuICAgIHRoaXMucmVmcmVzaCgpO1xuICAgIHRoaXMuYWlLaWNrKCk7XG4gIH1cbiAgcHJpdmF0ZSBjbGljaygpOiB2b2lkIHtcbiAgICB0aGlzLmF1ZGlvLnVubG9jaygpO1xuICAgIHRoaXMuYXVkaW8ucGxheSgndWlfY2xpY2snLCAwLjUpO1xuICB9XG5cbiAgcHJpdmF0ZSBiaW5kVWkoKTogdm9pZCB7XG4gICAgY29uc3Qgb24gPSAoaWQ6IHN0cmluZywgZm46ICgpID0+IHZvaWQsIHNvdW5kID0gdHJ1ZSkgPT4ge1xuICAgICAgJChpZCkuYWRkRXZlbnRMaXN0ZW5lcignY2xpY2snLCAoKSA9PiB7XG4gICAgICAgIGlmIChzb3VuZCkgdGhpcy5jbGljaygpO1xuICAgICAgICBmbigpO1xuICAgICAgfSk7XG4gICAgfTtcbiAgICAvLyBoZWFkZXJcbiAgICBvbignYnRuLXJlc2V0LXZpZXcnLCAoKSA9PiB7XG4gICAgICBpZiAodGhpcy5ib2FyZFNjZW5lLmlzRm9sbG93aW5nKCkpIHRoaXMudG9nZ2xlWm9vbSgpO1xuICAgICAgZWxzZSB0aGlzLmJvYXJkU2NlbmUucmVzZXRWaWV3KCk7XG4gICAgfSk7XG4gICAgb24oJ3pvb21CdG4nLCAoKSA9PiB0aGlzLnRvZ2dsZVpvb20oKSk7XG4gICAgb24oJ3NvdW5kQnRuJywgKCkgPT4gdGhpcy50b2dnbGVTb3VuZCgpLCBmYWxzZSk7XG4gICAgb24oJ21lbnVCdG4nLCAoKSA9PiB7XG4gICAgICB0aGlzLnJlZnJlc2goKTtcbiAgICAgIHRoaXMuaHVkLnNob3coJ21lbnUnKTtcbiAgICB9KTtcbiAgICAvLyBkaWNlIHRyYXksIE5leHRcbiAgICAkKCdkaWNlLXRyYXktd3JhcCcpLmFkZEV2ZW50TGlzdGVuZXIoJ2NsaWNrJywgKCkgPT4ge1xuICAgICAgaWYgKHRoaXMuZyAmJiAhRS5jdXIodGhpcy5nKS5hdXRvKSB2b2lkIHRoaXMuZG9Sb2xsKCk7XG4gICAgfSk7XG4gICAgb24oJ25leHRCdG4nLCAoKSA9PiB7XG4gICAgICBpZiAodGhpcy5nICYmICF0aGlzLnJlcGxheSAmJiBFLm5leHQodGhpcy5nKSkge1xuICAgICAgICB0aGlzLnJlY0V2KHsgazogJ25leHQnIH0pO1xuICAgICAgICB0aGlzLm5vdGUgPSAnJztcbiAgICAgICAgdGhpcy5zYXZlKCk7XG4gICAgICAgIHRoaXMubGF5b3V0KCk7XG4gICAgICAgIHRoaXMucmVmcmVzaCgpO1xuICAgICAgICB0aGlzLmFpS2ljaygpO1xuICAgICAgfVxuICAgIH0pO1xuICAgIC8vIG1lbnVcbiAgICBvbignbUNsb3NlJywgKCkgPT4ge1xuICAgICAgdGhpcy5odWQuaGlkZSgnbWVudScpO1xuICAgICAgdGhpcy5iYWNrVG9HYW1lKCk7XG4gICAgfSk7XG4gICAgb24oJ21BdXRvJywgKCkgPT4ge1xuICAgICAgY29uc3QgZyA9IHRoaXMuZztcbiAgICAgIGlmICghZykgcmV0dXJuO1xuICAgICAgZy5hdXRvUGFzcyA9ICFnLmF1dG9QYXNzO1xuICAgICAgdGhpcy5yZWNFdih7IGs6ICdhdXRvUGFzcycsIG9uOiBnLmF1dG9QYXNzIH0pO1xuICAgICAgaWYgKGcuYXV0b1Bhc3MgJiYgZy5waGFzZSA9PT0gJ25leHQnKSBFLm5leHQoZyk7XG4gICAgICB0aGlzLnNhdmUoKTtcbiAgICAgIHRoaXMubGF5b3V0KCk7XG4gICAgICB0aGlzLnJlZnJlc2goKTtcbiAgICB9KTtcbiAgICBvbignbVNvdW5kJywgKCkgPT4gdGhpcy50b2dnbGVTb3VuZCgpLCBmYWxzZSk7XG4gICAgb24oJ21GdWxsJywgKCkgPT4gdGhpcy50b2dnbGVGdWxsKCkpO1xuICAgIG9uKCdtTmV3JywgKCkgPT4ge1xuICAgICAgdGhpcy5odWQuaGlkZSgnbWVudScpO1xuICAgICAgdGhpcy5vcGVuU2V0dXAoKTtcbiAgICB9KTtcbiAgICBvbignbVJ1bGVzJywgKCkgPT4gdGhpcy5vcGVuUnVsZXMoJ21lbnUnKSk7XG4gICAgb24oJ21QSGlzdCcsICgpID0+IHRoaXMub3BlbkluZm8oJ3BoaXN0JywgJ21lbnUnKSk7XG4gICAgb24oJ21IaXN0JywgKCkgPT4gdGhpcy5vcGVuSW5mbygnaGlzdCcsICdtZW51JykpO1xuICAgIG9uKCdtU2F2ZScsICgpID0+IHRoaXMuc2F2ZVRvRmlsZSgpKTtcbiAgICBvbignbUxvYWQnLCAoKSA9PiB0aGlzLmxvYWRGbG93KCkpO1xuICAgIG9uKCdtUmVjJywgKCkgPT4ge1xuICAgICAgaWYgKHRoaXMucmVjKSB0aGlzLnN0b3BSZWNvcmRpbmcoKTtcbiAgICAgIGVsc2UgdGhpcy5zdGFydFJlY29yZGluZygpO1xuICAgICAgdGhpcy5odWQuaGlkZSgnbWVudScpO1xuICAgICAgdGhpcy5iYWNrVG9HYW1lKCk7XG4gICAgfSk7XG4gICAgb24oJ21QbGF5JywgKCkgPT4gdGhpcy5wbGF5RmxvdygpKTtcbiAgICBvbigncnVsZXNDbG9zZScsICgpID0+IHRoaXMuY2xvc2VSdWxlcygpKTtcbiAgICBvbigncGhDbG9zZScsICgpID0+IHRoaXMuY2xvc2VJbmZvKCdwaGlzdCcpKTtcbiAgICBvbignaENsb3NlJywgKCkgPT4gdGhpcy5jbG9zZUluZm8oJ2hpc3QnKSk7XG4gICAgLy8gc2V0dXBcbiAgICBvbignc3RhcnRCdG4nLCAoKSA9PiB0aGlzLnN0YXJ0R2FtZShmYWxzZSkpO1xuICAgIG9uKCdyYW5kQnRuJywgKCkgPT4gdGhpcy5zdGFydEdhbWUodHJ1ZSkpO1xuICAgIG9uKCdyZXN1bWVCdG4nLCAoKSA9PiB0aGlzLnJlc3VtZSgpKTtcbiAgICBvbignbG9hZEJ0bjInLCAoKSA9PiB0aGlzLmxvYWRGbG93KCkpO1xuICAgIG9uKCdwbGF5QnRuMicsICgpID0+IHRoaXMucGxheUZsb3coKSk7XG4gICAgb24oJ3J1bGVzQnRuMicsICgpID0+IHRoaXMub3BlblJ1bGVzKCdzZXR1cCcpKTtcbiAgICBvbigncGhCdG4yJywgKCkgPT4gdGhpcy5vcGVuSW5mbygncGhpc3QnLCAnc2V0dXAnKSk7XG4gICAgLy8gcXVlc3Rpb25zIGFuZCByZXN1bHRzXG4gICAgb24oJ2Fza1llcycsICgpID0+IHtcbiAgICAgIHRoaXMuaHVkLmhpZGUoJ2Fza08nKTtcbiAgICAgIEUuYW5zd2VyKHRoaXMuZywgdHJ1ZSk7XG4gICAgICB0aGlzLnJlY0V2KHsgazogJ2Fuc3dlcicsIHllczogdHJ1ZSB9KTtcbiAgICAgIHRoaXMuc2F2ZSgpO1xuICAgICAgdGhpcy5sYXlvdXQoKTtcbiAgICAgIHRoaXMucmVmcmVzaCgpO1xuICAgICAgdGhpcy5hZnRlclN0ZXAoKTtcbiAgICB9KTtcbiAgICBvbignYXNrTm8nLCAoKSA9PiB7XG4gICAgICB0aGlzLmh1ZC5oaWRlKCdhc2tPJyk7XG4gICAgICBFLmFuc3dlcih0aGlzLmcsIGZhbHNlKTtcbiAgICAgIHRoaXMucmVjRXYoeyBrOiAnYW5zd2VyJywgeWVzOiBmYWxzZSB9KTtcbiAgICAgIHRoaXMuc2F2ZSgpO1xuICAgICAgdGhpcy5yZWZyZXNoKCk7XG4gICAgICB0aGlzLnNob3dXaW4oKTtcbiAgICB9KTtcbiAgICBvbignd2luTmV3JywgKCkgPT4ge1xuICAgICAgdGhpcy5odWQuaGlkZSgnd2luTycpO1xuICAgICAgdGhpcy5vcGVuU2V0dXAoKTtcbiAgICB9KTtcbiAgICBvbignd2luQ2xvc2UnLCAoKSA9PiB0aGlzLmh1ZC5oaWRlKCd3aW5PJykpO1xuICAgIC8vIHJlcGxheSBiYXJcbiAgICBvbignclBhdXNlJywgKCkgPT4ge1xuICAgICAgdGhpcy5SLnBhdXNlZCA9ICF0aGlzLlIucGF1c2VkO1xuICAgICAgdGhpcy5zZXRQYXVzZUljb24oKTtcbiAgICB9KTtcbiAgICBvbignclN0b3AnLCAoKSA9PiB7XG4gICAgICB0aGlzLlIuc3RvcCA9IHRydWU7XG4gICAgICB0aGlzLlIucGF1c2VkID0gZmFsc2U7XG4gICAgICB0aGlzLmh1ZC50b2FzdCgnUmVwbGF5IHN0b3BwZWQgXHUyMDE0IHRoZSBnYW1lIHN0YXlzIGF0IHRoaXMgcG9pbnQnKTtcbiAgICB9KTtcbiAgICAvLyBmaWxlIHBpY2tlclxuICAgICgkKCdmaWxlSW4nKSBhcyBIVE1MSW5wdXRFbGVtZW50KS5vbmNoYW5nZSA9IChlKSA9PiB7XG4gICAgICBjb25zdCBpbnB1dCA9IGUudGFyZ2V0IGFzIEhUTUxJbnB1dEVsZW1lbnQ7XG4gICAgICBjb25zdCBmID0gaW5wdXQuZmlsZXM/LlswXTtcbiAgICAgIGlucHV0LnZhbHVlID0gJyc7XG4gICAgICBpZiAoIWYgfHwgIXRoaXMuZmlsZVBpY2spIHJldHVybjtcbiAgICAgIGNvbnN0IGNiID0gdGhpcy5maWxlUGljaztcbiAgICAgIGNvbnN0IHIgPSBuZXcgRmlsZVJlYWRlcigpO1xuICAgICAgci5vbmxvYWQgPSAoKSA9PiB7XG4gICAgICAgIGxldCBkID0gbnVsbDtcbiAgICAgICAgdHJ5IHtcbiAgICAgICAgICBkID0gSlNPTi5wYXJzZShTdHJpbmcoci5yZXN1bHQpKTtcbiAgICAgICAgfSBjYXRjaCB7XG4gICAgICAgICAgZCA9IG51bGw7XG4gICAgICAgIH1cbiAgICAgICAgY2IoZCk7XG4gICAgICB9O1xuICAgICAgci5yZWFkQXNUZXh0KGYpO1xuICAgIH07XG5cbiAgICAvLyBrZXlib2FyZDogU3BhY2UgLyBFbnRlciByb2xsLCBSIHJlc2V0cyB0aGUgY2FtZXJhXG4gICAgd2luZG93LmFkZEV2ZW50TGlzdGVuZXIoJ2tleWRvd24nLCAoZSkgPT4ge1xuICAgICAgY29uc3QgdGFnID0gKGRvY3VtZW50LmFjdGl2ZUVsZW1lbnQgYXMgSFRNTEVsZW1lbnQgfCBudWxsKT8udGFnTmFtZSB8fCAnJztcbiAgICAgIGlmICgvSU5QVVR8VEVYVEFSRUF8U0VMRUNUfEJVVFRPTi8udGVzdCh0YWcpIHx8IHRoaXMuaHVkLm92ZXJsYXlPcGVuKCkgfHwgIXRoaXMuZykgcmV0dXJuO1xuICAgICAgaWYgKGUuY29kZSA9PT0gJ1NwYWNlJyB8fCBlLmNvZGUgPT09ICdFbnRlcicpIHtcbiAgICAgICAgZS5wcmV2ZW50RGVmYXVsdCgpO1xuICAgICAgICBpZiAoIUUuY3VyKHRoaXMuZykuYXV0bykgdm9pZCB0aGlzLmRvUm9sbCgpO1xuICAgICAgfSBlbHNlIGlmIChlLmNvZGUgPT09ICdLZXlSJykge1xuICAgICAgICB0aGlzLmJvYXJkU2NlbmUucmVzZXRWaWV3KCk7XG4gICAgICB9XG4gICAgfSk7XG4gICAgd2luZG93LmFkZEV2ZW50TGlzdGVuZXIoJ3Jlc2l6ZScsICgpID0+IHtcbiAgICAgIHRoaXMuYm9hcmRTY2VuZS5yZXNpemUoKTtcbiAgICAgIHRoaXMuZGljZVRyYXkucmVzaXplKCk7XG4gICAgfSk7XG4gICAgd2luZG93LmFkZEV2ZW50TGlzdGVuZXIoJ3BvaW50ZXJkb3duJywgKCkgPT4gdGhpcy5hdWRpby51bmxvY2soKSwgeyBwYXNzaXZlOiB0cnVlIH0pO1xuICB9XG5cbiAgLy8gPT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PSBmdWxsIHNjcmVlbiwga2VlcCBhd2FrZSwgcGhvbmUgYmFjayBidXR0b24gKGFzIDJEKVxuICBwcml2YXRlIGZzRWwoKTogRWxlbWVudCB8IG51bGwge1xuICAgIHJldHVybiBkb2N1bWVudC5mdWxsc2NyZWVuRWxlbWVudCB8fCAoZG9jdW1lbnQgYXMgYW55KS53ZWJraXRGdWxsc2NyZWVuRWxlbWVudCB8fCBudWxsO1xuICB9XG4gIHByaXZhdGUgZnNBdmFpbCgpOiBib29sZWFuIHtcbiAgICBjb25zdCBkID0gZG9jdW1lbnQuZG9jdW1lbnRFbGVtZW50IGFzIGFueTtcbiAgICByZXR1cm4gISEoZC5yZXF1ZXN0RnVsbHNjcmVlbiB8fCBkLndlYmtpdFJlcXVlc3RGdWxsc2NyZWVuKTtcbiAgfVxuICBwcml2YXRlIGVudGVyRnVsbCgpOiBQcm9taXNlPHZvaWQ+IHtcbiAgICBjb25zdCBkID0gZG9jdW1lbnQuZG9jdW1lbnRFbGVtZW50IGFzIGFueTtcbiAgICBjb25zdCBmID0gZC5yZXF1ZXN0RnVsbHNjcmVlbiB8fCBkLndlYmtpdFJlcXVlc3RGdWxsc2NyZWVuO1xuICAgIGlmICghZikgcmV0dXJuIFByb21pc2UucmVqZWN0KCk7XG4gICAgdHJ5IHtcbiAgICAgIHJldHVybiBQcm9taXNlLnJlc29sdmUoZi5jYWxsKGQsIHsgbmF2aWdhdGlvblVJOiAnaGlkZScgfSkpO1xuICAgIH0gY2F0Y2ggKGUpIHtcbiAgICAgIHJldHVybiBQcm9taXNlLnJlamVjdChlKTtcbiAgICB9XG4gIH1cbiAgcHJpdmF0ZSBleGl0RnVsbCgpOiB2b2lkIHtcbiAgICBjb25zdCBmID0gZG9jdW1lbnQuZXhpdEZ1bGxzY3JlZW4gfHwgKGRvY3VtZW50IGFzIGFueSkud2Via2l0RXhpdEZ1bGxzY3JlZW47XG4gICAgaWYgKGYgJiYgdGhpcy5mc0VsKCkpIGYuY2FsbChkb2N1bWVudCk7XG4gIH1cbiAgcHJpdmF0ZSBmdWxsTGFiZWwoKTogdm9pZCB7XG4gICAgJCgnbUZ1bGwnKS50ZXh0Q29udGVudCA9ICdcdTI2RjYgRnVsbCBzY3JlZW46ICcgKyAodGhpcy5mdWxsUHJlZiA/ICdPbicgOiAnT2ZmJyk7XG4gIH1cbiAgcHJpdmF0ZSB0b2dnbGVGdWxsKCk6IHZvaWQge1xuICAgIHRoaXMuZnVsbFByZWYgPSAhdGhpcy5mdWxsUHJlZjtcbiAgICBpZiAodGhpcy5mdWxsUHJlZikge1xuICAgICAgaWYgKCF0aGlzLmZzQXZhaWwoKSkgdGhpcy5odWQudG9hc3QoJ1RoaXMgYnJvd3NlciBjYW5ub3QgZ28gZnVsbCBzY3JlZW4nKTtcbiAgICAgIGVsc2UgdGhpcy5lbnRlckZ1bGwoKS5jYXRjaCgoKSA9PiB7fSk7XG4gICAgfSBlbHNlIHtcbiAgICAgIHRoaXMuZXhpdEZ1bGwoKTtcbiAgICAgIHRoaXMuaHVkLnRvYXN0KCdGdWxsIHNjcmVlbiBvZmYnKTtcbiAgICB9XG4gICAgc2FmZVNhdmVTZXR0aW5nKEtFWS5mdWxsLCB0aGlzLmZ1bGxQcmVmID8gJzEnIDogJzAnKTtcbiAgICB0aGlzLmZ1bGxMYWJlbCgpO1xuICB9XG4gIHByaXZhdGUga2VlcEF3YWtlKCk6IHZvaWQge1xuICAgIHRyeSB7XG4gICAgICBjb25zdCBuYXYgPSBuYXZpZ2F0b3IgYXMgYW55O1xuICAgICAgaWYgKCd3YWtlTG9jaycgaW4gbmF2ICYmIGRvY3VtZW50LnZpc2liaWxpdHlTdGF0ZSA9PT0gJ3Zpc2libGUnICYmICF0aGlzLndha2UpXG4gICAgICAgIG5hdi53YWtlTG9ja1xuICAgICAgICAgIC5yZXF1ZXN0KCdzY3JlZW4nKVxuICAgICAgICAgIC50aGVuKCh3OiBhbnkpID0+IHtcbiAgICAgICAgICAgIHRoaXMud2FrZSA9IHc7XG4gICAgICAgICAgICB3LmFkZEV2ZW50TGlzdGVuZXIoJ3JlbGVhc2UnLCAoKSA9PiAodGhpcy53YWtlID0gbnVsbCkpO1xuICAgICAgICAgIH0pXG4gICAgICAgICAgLmNhdGNoKCgpID0+IHt9KTtcbiAgICB9IGNhdGNoIHtcbiAgICAgIC8vIG5vdCBzdXBwb3J0ZWRcbiAgICB9XG4gIH1cbiAgcHJpdmF0ZSBhcm1CYWNrKCk6IHZvaWQge1xuICAgIGlmICghdGhpcy5iYWNrQXJtZWQgJiYgIXRoaXMubGVhdmluZyAmJiAhdGhpcy5odWQuc2hvd24oJ2V4aXRPJykpIHtcbiAgICAgIHRyeSB7XG4gICAgICAgIGhpc3RvcnkucHVzaFN0YXRlKHsgcHAzZDogMSB9LCAnJyk7XG4gICAgICAgIHRoaXMuYmFja0FybWVkID0gdHJ1ZTtcbiAgICAgIH0gY2F0Y2gge1xuICAgICAgICAvLyBpZ25vcmVcbiAgICAgIH1cbiAgICB9XG4gIH1cblxuICBwcml2YXRlIGJpbmRBcHBTaGVsbCgpOiB2b2lkIHtcbiAgICBbJ2Z1bGxzY3JlZW5jaGFuZ2UnLCAnd2Via2l0ZnVsbHNjcmVlbmNoYW5nZSddLmZvckVhY2goKGV2KSA9PlxuICAgICAgZG9jdW1lbnQuYWRkRXZlbnRMaXN0ZW5lcihldiwgKCkgPT4ge1xuICAgICAgICB0aGlzLmZ1bGxMYWJlbCgpO1xuICAgICAgICBzZXRUaW1lb3V0KCgpID0+IHtcbiAgICAgICAgICB0aGlzLmJvYXJkU2NlbmUucmVzaXplKCk7XG4gICAgICAgICAgdGhpcy5kaWNlVHJheS5yZXNpemUoKTtcbiAgICAgICAgfSwgMTIwKTtcbiAgICAgIH0pXG4gICAgKTtcbiAgICAvLyBicm93c2VycyBhbGxvdyBmdWxsIHNjcmVlbiBvbmx5IGFmdGVyIGEgdGFwLCBzbyBpdCBpcyAocmUtKWVudGVyZWQgb24gYSB0YXBcbiAgICBkb2N1bWVudC5hZGRFdmVudExpc3RlbmVyKFxuICAgICAgJ3BvaW50ZXJkb3duJyxcbiAgICAgIChlKSA9PiB7XG4gICAgICAgIGlmICghdGhpcy5mdWxsUHJlZiB8fCB0aGlzLmZzRWwoKSB8fCAhdGhpcy5mc0F2YWlsKCkgfHwgdGhpcy5sZWF2aW5nKSByZXR1cm47XG4gICAgICAgIC8vIGdvaW5nIGZ1bGwgc2NyZWVuIHVzZXMgdXAgdGhlIHRhcCwgYW5kIHRoZSBmaWxlIHBpY2tlciBuZWVkcyBpdCwgc28gc2tpcCBpdCBvbiB0aGUgZmlsZSBidXR0b25zXG4gICAgICAgIGNvbnN0IHQgPSBlLnRhcmdldCBhcyBFbGVtZW50IHwgbnVsbDtcbiAgICAgICAgaWYgKHQgJiYgdC5jbG9zZXN0ICYmIHQuY2xvc2VzdCgnI2xvYWRCdG4yLCNtTG9hZCwjcGxheUJ0bjIsI21QbGF5JykpIHJldHVybjtcbiAgICAgICAgdGhpcy5lbnRlckZ1bGwoKS5jYXRjaCgoKSA9PiB7fSk7XG4gICAgICB9LFxuICAgICAgdHJ1ZVxuICAgICk7XG4gICAgZG9jdW1lbnQuYWRkRXZlbnRMaXN0ZW5lcigndmlzaWJpbGl0eWNoYW5nZScsICgpID0+IHRoaXMua2VlcEF3YWtlKCkpO1xuICAgIGRvY3VtZW50LmFkZEV2ZW50TGlzdGVuZXIoJ3BvaW50ZXJkb3duJywgKCkgPT4gdGhpcy5rZWVwQXdha2UoKSwgeyBvbmNlOiB0cnVlIH0pO1xuXG4gICAgZG9jdW1lbnQuYWRkRXZlbnRMaXN0ZW5lcigncG9pbnRlcmRvd24nLCAoKSA9PiB0aGlzLmFybUJhY2soKSwgdHJ1ZSk7XG4gICAgY29uc3Qgc2hvd24gPSAoaWQ6IHN0cmluZykgPT4gdGhpcy5odWQuc2hvd24oaWQpO1xuICAgIHdpbmRvdy5hZGRFdmVudExpc3RlbmVyKCdwb3BzdGF0ZScsICgpID0+IHtcbiAgICAgIHRoaXMuYmFja0FybWVkID0gZmFsc2U7XG4gICAgICBpZiAodGhpcy5sZWF2aW5nIHx8IHNob3duKCdleGl0TycpKSByZXR1cm47IC8vIHNlY29uZCBiYWNrIHdoaWxlIGFza2luZzogbGV0IHRoZSBhcHAgY2xvc2VcbiAgICAgIGlmIChzaG93bigncGlja08nKSkge1xuICAgICAgICB0aGlzLmh1ZC5oaWRlKCdwaWNrTycpO1xuICAgICAgICByZXR1cm4gdGhpcy5hcm1CYWNrKCk7XG4gICAgICB9XG4gICAgICBpZiAoc2hvd24oJ2Fza08nKSkgcmV0dXJuIHRoaXMuYXJtQmFjaygpOyAvLyBhIHF1ZXN0aW9uIG11c3QgYmUgYW5zd2VyZWQgd2l0aCB0aGUgYnV0dG9uc1xuICAgICAgaWYgKHNob3duKCdjb25mTycpKSB7XG4gICAgICAgICgkKCdjb25mTm8nKS5zdHlsZS5kaXNwbGF5ICE9PSAnbm9uZScgPyAkKCdjb25mTm8nKSA6ICQoJ2NvbmZPaycpKS5jbGljaygpO1xuICAgICAgICByZXR1cm4gdGhpcy5hcm1CYWNrKCk7XG4gICAgICB9XG4gICAgICBpZiAoc2hvd24oJ3BoaXN0JykpIHtcbiAgICAgICAgdGhpcy5jbG9zZUluZm8oJ3BoaXN0Jyk7XG4gICAgICAgIHJldHVybiB0aGlzLmFybUJhY2soKTtcbiAgICAgIH1cbiAgICAgIGlmIChzaG93bignaGlzdCcpKSB7XG4gICAgICAgIHRoaXMuY2xvc2VJbmZvKCdoaXN0Jyk7XG4gICAgICAgIHJldHVybiB0aGlzLmFybUJhY2soKTtcbiAgICAgIH1cbiAgICAgIGlmICh0aGlzLnJlcGxheSAmJiAhdGhpcy5SLnBhdXNlZCkge1xuICAgICAgICB0aGlzLlIucGF1c2VkID0gdHJ1ZTtcbiAgICAgICAgdGhpcy5zZXRQYXVzZUljb24oKTtcbiAgICAgIH1cbiAgICAgIGlmIChzaG93bigncnVsZXMnKSkge1xuICAgICAgICB0aGlzLmNsb3NlUnVsZXMoKTtcbiAgICAgICAgcmV0dXJuIHRoaXMuYXJtQmFjaygpO1xuICAgICAgfVxuICAgICAgY29uc3QgdG9wID0gWyd3aW5PJywgJ21lbnUnXS5maW5kKHNob3duKTtcbiAgICAgIGlmICh0b3ApIHtcbiAgICAgICAgdGhpcy5odWQuaGlkZSh0b3ApO1xuICAgICAgICB0aGlzLmJhY2tUb0dhbWUoKTtcbiAgICAgICAgcmV0dXJuIHRoaXMuYXJtQmFjaygpO1xuICAgICAgfVxuICAgICAgaWYgKHNob3duKCdzZXR1cCcpICYmIHRoaXMuZyAmJiAhdGhpcy5nLm92ZXIgJiYgdGhpcy5nLnBsYXllcnMuc29tZSgocDogYW55KSA9PiBwLnBvcyA+IDApKSB7XG4gICAgICAgIHRoaXMuaHVkLmhpZGUoJ3NldHVwJyk7XG4gICAgICAgIHRoaXMuYmFja1RvR2FtZSgpO1xuICAgICAgICByZXR1cm4gdGhpcy5hcm1CYWNrKCk7XG4gICAgICB9XG4gICAgICB0aGlzLmh1ZC5jbG9zZU92ZXJsYXlzKCk7XG4gICAgICB0aGlzLmh1ZC5zaG93KCdleGl0TycpOyAvLyBub3QgcmUtYXJtZWQ6IHByZXNzaW5nIGJhY2sgYWdhaW4gbGVhdmVzXG4gICAgfSk7XG4gICAgJCgnZXhTdGF5Jykub25jbGljayA9ICgpID0+IHtcbiAgICAgIHRoaXMuaHVkLmhpZGUoJ2V4aXRPJyk7XG4gICAgICBpZiAodGhpcy5nICYmICF0aGlzLmcub3ZlciAmJiB0aGlzLmcucGxheWVycy5zb21lKChwOiBhbnkpID0+IHAucG9zID4gMCkpIHRoaXMuYmFja1RvR2FtZSgpO1xuICAgICAgZWxzZSB0aGlzLm9wZW5TZXR1cCgpO1xuICAgICAgdGhpcy5hcm1CYWNrKCk7XG4gICAgfTtcbiAgICAkKCdleExlYXZlJykub25jbGljayA9ICgpID0+IHtcbiAgICAgIHRoaXMuc2F2ZSgpO1xuICAgICAgdGhpcy5sZWF2aW5nID0gdHJ1ZTtcbiAgICAgIHRoaXMuaHVkLmhpZGUoJ2V4aXRPJyk7XG4gICAgICBpZiAodGhpcy5mc0VsKCkpIHRoaXMuZXhpdEZ1bGwoKTtcbiAgICAgIHRyeSB7XG4gICAgICAgIHdpbmRvdy5jbG9zZSgpO1xuICAgICAgfSBjYXRjaCB7XG4gICAgICAgIC8vIGlnbm9yZVxuICAgICAgfVxuICAgICAgdGhpcy5odWQuc2hvdygnYnllTycpO1xuICAgIH07XG4gICAgJCgnYnllTycpLm9uY2xpY2sgPSAoKSA9PiB7XG4gICAgICB0aGlzLmxlYXZpbmcgPSBmYWxzZTtcbiAgICAgIHRoaXMuaHVkLmhpZGUoJ2J5ZU8nKTtcbiAgICAgIGlmICghdGhpcy5nIHx8IHRoaXMuZy5vdmVyKSB0aGlzLm9wZW5TZXR1cCgpO1xuICAgICAgdGhpcy5hcm1CYWNrKCk7XG4gICAgfTtcbiAgfVxuXG4gIC8vID09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT0gYW5pbWF0aW9uIGxvb3BcbiAgcHJpdmF0ZSBzdGVwU2ltdWxhdGlvbihkdDogbnVtYmVyKTogdm9pZCB7XG4gICAgdGhpcy5wb2xsR2FtZXBhZCgpO1xuICAgIGNvbnN0IGEgPSB0aGlzLmFjdGl2ZUFuaW07XG4gICAgaWYgKCFhKSByZXR1cm47XG4gICAgYS5lbGFwc2VkICs9IGR0O1xuICAgIGNvbnN0IGZpbmlzaCA9ICgpID0+IHtcbiAgICAgIHRoaXMuYWN0aXZlQW5pbSA9IG51bGw7XG4gICAgICBhLmRvbmUoKTtcbiAgICB9O1xuICAgIGlmIChhLmtpbmQgPT09ICd3YWl0Jykge1xuICAgICAgaWYgKGEuZWxhcHNlZCA+PSBhLmR1cmF0aW9uKSBmaW5pc2goKTtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgY29uc3QgY29pbiA9IHRoaXMuYm9hcmRTY2VuZS5jb2lucy5nZXRDb2luKGEucGxheWVySW5kZXgpO1xuICAgIGlmICghY29pbikgcmV0dXJuIGZpbmlzaCgpO1xuXG4gICAgaWYgKGEua2luZCA9PT0gJ2hvcCcgJiYgYS5wYXRoU3F1YXJlcykge1xuICAgICAgY29uc3Qgc3RlcElkeCA9IGEuc3RlcEluZGV4ID8/IDA7XG4gICAgICBjb25zdCBmcm9tU3EgPSBzdGVwSWR4ID09PSAwID8gYS5mcm9tU3F1YXJlID8/IDAgOiBhLnBhdGhTcXVhcmVzW3N0ZXBJZHggLSAxXTtcbiAgICAgIGNvbnN0IHRvU3EgPSBhLnBhdGhTcXVhcmVzW3N0ZXBJZHhdO1xuICAgICAgY29uc3QgdCA9IE1hdGgubWluKDEsIGEuZWxhcHNlZCAvIGEuZHVyYXRpb24pO1xuICAgICAgY29pbi5yb290LnBvc2l0aW9uLmNvcHkodGhpcy5ib2FyZFNjZW5lLmNvaW5zLmdldFNxdWFyZUhvcFBvcyhmcm9tU3EsIHRvU3EsIHQsIHRoaXMucGxheWVycywgYS5wbGF5ZXJJbmRleCkpO1xuICAgICAgaWYgKHQgPj0gMSkge1xuICAgICAgICB0aGlzLmF1ZGlvLnBsYXkoJ2NvaW5faG9wJywgMC42NSwgMC45NiArIE1hdGgubWluKHN0ZXBJZHgsIDEyKSAqIDAuMDQpO1xuICAgICAgICBpZiAoc3RlcElkeCArIDEgPCBhLnBhdGhTcXVhcmVzLmxlbmd0aCkge1xuICAgICAgICAgIGEuc3RlcEluZGV4ID0gc3RlcElkeCArIDE7XG4gICAgICAgICAgYS5lbGFwc2VkID0gMDtcbiAgICAgICAgICBhLmR1cmF0aW9uID0gMC4yNDtcbiAgICAgICAgfSBlbHNlIGZpbmlzaCgpO1xuICAgICAgfVxuICAgIH0gZWxzZSBpZiAoYS5raW5kID09PSAnbGFkZGVyJyAmJiBhLmxhZGRlckZvb3QgIT09IHVuZGVmaW5lZCkge1xuICAgICAgY29uc3QgdCA9IE1hdGgubWluKDEsIGEuZWxhcHNlZCAvIGEuZHVyYXRpb24pO1xuICAgICAgY29pbi5yb290LnBvc2l0aW9uLmNvcHkodGhpcy5ib2FyZFNjZW5lLmxhZGRlcnMuZ2V0Q2xpbWJQb2ludChhLmxhZGRlckZvb3QsIHQpKTtcbiAgICAgIGNvbnN0IGxhZGRlciA9IHRoaXMuYm9hcmRTY2VuZS5sYWRkZXJzLmdldExhZGRlckJ5Rm9vdChhLmxhZGRlckZvb3QpO1xuICAgICAgY29uc3QgcnVuZ3MgPSBsYWRkZXIgPyBsYWRkZXIucnVuZ0NvdW50IDogNjtcbiAgICAgIGNvbnN0IHJ1bmdJZHggPSBNYXRoLmZsb29yKHQgKiBydW5ncyk7XG4gICAgICBpZiAocnVuZ0lkeCAhPT0gYS5sYXN0UnVuZ1NvdW5kICYmIHJ1bmdJZHggPCBydW5ncykge1xuICAgICAgICBhLmxhc3RSdW5nU291bmQgPSBydW5nSWR4O1xuICAgICAgICB0aGlzLmF1ZGlvLnBsYXkoJ2xhZGRlcl9zdGVwJywgMC42MiwgMC45MiArIChydW5nSWR4IC8gTWF0aC5tYXgoMSwgcnVuZ3MpKSAqIDAuMzUpO1xuICAgICAgfVxuICAgICAgaWYgKHQgPj0gMSkgZmluaXNoKCk7XG4gICAgfSBlbHNlIGlmIChhLmtpbmQgPT09ICdzbmFrZScgJiYgYS5zbmFrZUhlYWQgIT09IHVuZGVmaW5lZCkge1xuICAgICAgY29uc3QgdG90YWxUID0gTWF0aC5taW4oMSwgYS5lbGFwc2VkIC8gYS5kdXJhdGlvbik7XG4gICAgICBjb25zdCBoZWFkUG9zID0gdGhpcy5ib2FyZFNjZW5lLnNuYWtlcy5nZXRTcGluZVBvaW50KGEuc25ha2VIZWFkLCAwKTtcbiAgICAgIGNvbnN0IHRhaWxQb3MgPSB0aGlzLmJvYXJkU2NlbmUuc25ha2VzLmdldFNwaW5lUG9pbnQoYS5zbmFrZUhlYWQsIDEpO1xuICAgICAgaWYgKHRvdGFsVCA8IDAuMjQpIHtcbiAgICAgICAgLy8gdGhlIHNlcnBlbnQgb3BlbnMgaXRzIGphd3M7IHRoZSBjb2luIGlzIHB1bGxlZCBpbnRvIHRoZSBtb3V0aCBhbmQgc2hyaW5rc1xuICAgICAgICBjb25zdCB1ID0gdG90YWxUIC8gMC4yNDtcbiAgICAgICAgdGhpcy5ib2FyZFNjZW5lLnNuYWtlcy5zZXRTd2FsbG93U3RhdGUoYS5zbmFrZUhlYWQsIDAuMCwgdSAqIDAuNDUsIE1hdGguc2luKHUgKiBNYXRoLlBJICogMC44NSkpO1xuICAgICAgICBjb2luLnJvb3QudmlzaWJsZSA9IHRydWU7XG4gICAgICAgIGNvaW4ucm9vdC5wb3NpdGlvbi5sZXJwKGhlYWRQb3MsIE1hdGgubWluKDEsIHUgKiAxLjQpKTtcbiAgICAgICAgY29pbi5tb2RlbC5zY2FsZS5zZXRTY2FsYXIoY29pbi5iYXNlU2NhbGUgKiBNYXRoLm1heCgwLjA4LCAxIC0gdSAqIDAuOTIpKTtcbiAgICAgIH0gZWxzZSBpZiAodG90YWxUIDwgMC44OCkge1xuICAgICAgICAvLyBhIGJ1bGdlIHNsaWRlcyBmcm9tIGhlYWQgdG8gdGFpbFxuICAgICAgICBpZiAoIWEuc3dhbGxvd1NvdW5kUGxheWVkKSB7XG4gICAgICAgICAgYS5zd2FsbG93U291bmRQbGF5ZWQgPSB0cnVlO1xuICAgICAgICAgIHRoaXMuYXVkaW8ucGxheSgnc25ha2Vfc3dhbGxvdycsIDAuODgpO1xuICAgICAgICB9XG4gICAgICAgIGNvaW4ucm9vdC52aXNpYmxlID0gZmFsc2U7XG4gICAgICAgIGNvbnN0IHUgPSAodG90YWxUIC0gMC4yNCkgLyAoMC44OCAtIDAuMjQpO1xuICAgICAgICB0aGlzLmJvYXJkU2NlbmUuc25ha2VzLnNldFN3YWxsb3dTdGF0ZShhLnNuYWtlSGVhZCwgdSAqIHUgKiAoMyAtIDIgKiB1KSwgMS4wLCBNYXRoLm1heCgwLCAxIC0gdSAqIDUuMCkpO1xuICAgICAgfSBlbHNlIHtcbiAgICAgICAgLy8gdGhlIGNvaW4gcG9wcyBvdXQgYXQgdGhlIHRhaWxcbiAgICAgICAgY29uc3QgdSA9ICh0b3RhbFQgLSAwLjg4KSAvIDAuMTI7XG4gICAgICAgIHRoaXMuYm9hcmRTY2VuZS5zbmFrZXMuc2V0U3dhbGxvd1N0YXRlKGEuc25ha2VIZWFkLCAxLjAsIE1hdGgubWF4KDAsIDEgLSB1KSwgMCk7XG4gICAgICAgIGNvaW4ucm9vdC52aXNpYmxlID0gdHJ1ZTtcbiAgICAgICAgY29pbi5yb290LnBvc2l0aW9uLmNvcHkodGFpbFBvcyk7XG4gICAgICAgIGNvaW4ucm9vdC5wb3NpdGlvbi55ICs9IE1hdGguc2luKHUgKiBNYXRoLlBJKSAqIDAuMzU7XG4gICAgICAgIGNvaW4ubW9kZWwuc2NhbGUuc2V0U2NhbGFyKGNvaW4uYmFzZVNjYWxlICogKDAuMjUgKyAwLjc1ICogdSkpO1xuICAgICAgfVxuICAgICAgaWYgKHRvdGFsVCA+PSAxKSB7XG4gICAgICAgIHRoaXMuYm9hcmRTY2VuZS5zbmFrZXMuc2V0U3dhbGxvd1N0YXRlKGEuc25ha2VIZWFkLCAtMSwgMCwgMCk7XG4gICAgICAgIGNvaW4ucm9vdC52aXNpYmxlID0gdHJ1ZTtcbiAgICAgICAgY29pbi5tb2RlbC5zY2FsZS5zZXRTY2FsYXIoY29pbi5iYXNlU2NhbGUpO1xuICAgICAgICBmaW5pc2goKTtcbiAgICAgIH1cbiAgICB9IGVsc2UgaWYgKGEua2luZCA9PT0gJ3dpZ2dsZScpIHtcbiAgICAgIGNvbnN0IHQgPSBNYXRoLm1pbigxLCBhLmVsYXBzZWQgLyBhLmR1cmF0aW9uKTtcbiAgICAgIGNvaW4ubW9kZWwucm90YXRpb24ueiA9IE1hdGguc2luKHQgKiBNYXRoLlBJICogNSkgKiAwLjMyICogKDEgLSB0KTtcbiAgICAgIGlmICh0ID49IDEpIHtcbiAgICAgICAgY29pbi5tb2RlbC5yb3RhdGlvbi56ID0gMDtcbiAgICAgICAgZmluaXNoKCk7XG4gICAgICB9XG4gICAgfSBlbHNlIGlmIChhLmtpbmQgPT09ICdyZXR1cm4nKSB7XG4gICAgICBjb25zdCB0ID0gTWF0aC5taW4oMSwgYS5lbGFwc2VkIC8gYS5kdXJhdGlvbik7XG4gICAgICBjb25zdCBlID0gdCAqIHQgKiAoMyAtIDIgKiB0KTtcbiAgICAgIGNvbnN0IHBvcyA9IHRoaXMuYm9hcmRTY2VuZS5jb2lucy5nZXRTcXVhcmVIb3BQb3MoYS5mcm9tU3F1YXJlID8/IDEsIGEudG9TcXVhcmUgPz8gMCwgZSwgdGhpcy5wbGF5ZXJzLCBhLnBsYXllckluZGV4KTtcbiAgICAgIHBvcy55ICs9IE1hdGguc2luKHQgKiBNYXRoLlBJKSAqIDAuOTtcbiAgICAgIGNvaW4ucm9vdC5wb3NpdGlvbi5jb3B5KHBvcyk7XG4gICAgICBjb2luLm1vZGVsLnJvdGF0aW9uLnkgPSAtdCAqIE1hdGguUEkgKiA0O1xuICAgICAgaWYgKHQgPj0gMSkge1xuICAgICAgICBjb2luLm1vZGVsLnJvdGF0aW9uLnkgPSAwO1xuICAgICAgICBmaW5pc2goKTtcbiAgICAgIH1cbiAgICB9XG4gIH1cblxuICBwcml2YXRlIHBvbGxHYW1lcGFkKCk6IHZvaWQge1xuICAgIGlmICghdGhpcy5nIHx8ICFuYXZpZ2F0b3IuZ2V0R2FtZXBhZHMpIHJldHVybjtcbiAgICBsZXQgcHJlc3NlZCA9IGZhbHNlO1xuICAgIGZvciAoY29uc3QgcGFkIG9mIG5hdmlnYXRvci5nZXRHYW1lcGFkcygpKSB7XG4gICAgICBpZiAocGFkICYmIHBhZC5idXR0b25zWzBdPy5wcmVzc2VkKSB7XG4gICAgICAgIHByZXNzZWQgPSB0cnVlO1xuICAgICAgICBicmVhaztcbiAgICAgIH1cbiAgICB9XG4gICAgaWYgKHByZXNzZWQgJiYgIXRoaXMuZ2FtZXBhZFdhc1ByZXNzZWQgJiYgIXRoaXMuaHVkLm92ZXJsYXlPcGVuKCkgJiYgIUUuY3VyKHRoaXMuZykuYXV0bykgdm9pZCB0aGlzLmRvUm9sbCgpO1xuICAgIHRoaXMuZ2FtZXBhZFdhc1ByZXNzZWQgPSBwcmVzc2VkO1xuICB9XG5cbiAgcHJpdmF0ZSBzeW5jV2luZG93U3RhdGUoKTogdm9pZCB7XG4gICAgaWYgKCF3aW5kb3cuZ2FtZSB8fCAhdGhpcy5nKSByZXR1cm47XG4gICAgY29uc3QgZyA9IHRoaXMuZztcbiAgICBjb25zdCBzY3JlZW46IFNjcmVlbk1vZGUgPSB0aGlzLmh1ZC5zaG93bignc2V0dXAnKSA/ICd0aXRsZScgOiBnLm92ZXIgPyAnZ2FtZW92ZXInIDogJ3BsYXlpbmcnO1xuICAgIGNvbnN0IGtpbmQgPSB0aGlzLmFjdGl2ZUFuaW0/LmtpbmQ7XG4gICAgY29uc3QgcGhhc2U6IFR1cm5QaGFzZSA9IHRoaXMuYnVzeVxuICAgICAgPyBraW5kID09PSAnc25ha2UnXG4gICAgICAgID8gJ3N3YWxsb3dpbmcnXG4gICAgICAgIDoga2luZCA9PT0gJ2xhZGRlcidcbiAgICAgICAgPyAnY2xpbWJpbmcnXG4gICAgICAgIDoga2luZCA9PT0gJ3JldHVybidcbiAgICAgICAgPyAncmV0dXJuaW5nJ1xuICAgICAgICA6IGtpbmRcbiAgICAgICAgPyAnbW92aW5nJ1xuICAgICAgICA6ICdyb2xsaW5nJ1xuICAgICAgOiBnLm92ZXJcbiAgICAgID8gJ3ZpY3RvcnknXG4gICAgICA6IGcucGhhc2UgPT09ICduZXh0J1xuICAgICAgPyAnbmV4dCdcbiAgICAgIDogZy5waGFzZSA9PT0gJ2FzaydcbiAgICAgID8gJ2FzaydcbiAgICAgIDogRS5jdXIoZykuYXV0b1xuICAgICAgPyAnYWlfdGhpbmtpbmcnXG4gICAgICA6ICdpZGxlJztcbiAgICBjb25zdCBmaXJzdCA9IGcucGxheWVycy5maW5kKChxOiBhbnkpID0+IHEucmFuayA9PT0gMSk7XG4gICAgd2luZG93LmdhbWUuc3RhdGUgPSB7XG4gICAgICBzY3JlZW4sXG4gICAgICBwaGFzZSxcbiAgICAgIHNjb3JlOiBnLnBsYXllcnNbMF0/LnBvcyA/PyAwLFxuICAgICAgbGl2ZXM6IDEsXG4gICAgICBjdXJyZW50UGxheWVyOiBnLnR1cm4sXG4gICAgICBwbGF5ZXJzOiBnLnBsYXllcnMubWFwKChxOiBhbnksIGk6IG51bWJlcikgPT4gKHtcbiAgICAgICAgbmFtZTogcS5uYW1lLFxuICAgICAgICBjb2xvcjogcS5jb2xvcixcbiAgICAgICAgc3F1YXJlOiB0aGlzLnBsYXllcnNbaV0/LnNxdWFyZSA/PyBxLnBvcyxcbiAgICAgICAgaXNBSTogISFxLmF1dG8sXG4gICAgICAgIGZpbmlzaGVkUmFuazogcS5yYW5rID8/IG51bGwsXG4gICAgICB9KSksXG4gICAgICBsYXN0Um9sbDogdGhpcy5yb2xsVmFsID8gTnVtYmVyKHRoaXMucm9sbFZhbCkgOiBudWxsLFxuICAgICAgd2lubmVyOiBmaXJzdCA/IGZpcnN0Lm5hbWUgOiBudWxsLFxuICAgICAgbW9kZTogZy5tb2RlLFxuICAgICAgYXV0b1Bhc3M6IGcuYXV0b1Bhc3MsXG4gICAgICBidXN5OiB0aGlzLmJ1c3ksXG4gICAgICBvdmVyOiBnLm92ZXIsXG4gICAgfTtcbiAgfVxuXG4gIHByaXZhdGUgcmVnaXN0ZXJXaW5kb3dIYW5kbGUoKTogdm9pZCB7XG4gICAgd2luZG93LmdhbWUgPSB7XG4gICAgICBzdGF0ZTogeyBzY3JlZW46ICd0aXRsZScsIHBoYXNlOiAnaWRsZScsIHNjb3JlOiAwLCBsaXZlczogMSwgY3VycmVudFBsYXllcjogMCwgcGxheWVyczogW10sIGxhc3RSb2xsOiBudWxsLCB3aW5uZXI6IG51bGwgfSxcbiAgICAgIHNpbTogKHNlY29uZHM6IG51bWJlcikgPT4ge1xuICAgICAgICBjb25zdCBkdCA9IDEgLyA2MDtcbiAgICAgICAgY29uc3Qgc3RlcHMgPSBNYXRoLm1heCgxLCBNYXRoLnJvdW5kKHNlY29uZHMgLyBkdCkpO1xuICAgICAgICBmb3IgKGxldCBpID0gMDsgaSA8IHN0ZXBzOyBpKyspIHtcbiAgICAgICAgICB0aGlzLnN0ZXBTaW11bGF0aW9uKGR0KTtcbiAgICAgICAgICB0aGlzLmRpY2VUcmF5LnVwZGF0ZShkdCk7XG4gICAgICAgIH1cbiAgICAgICAgdGhpcy5zeW5jV2luZG93U3RhdGUoKTtcbiAgICAgIH0sXG4gICAgICBwYXVzZTogKCkgPT4ge1xuICAgICAgICB0aGlzLnBhdXNlZCA9IHRydWU7XG4gICAgICB9LFxuICAgICAgcmVzdW1lOiAoKSA9PiB7XG4gICAgICAgIHRoaXMucGF1c2VkID0gZmFsc2U7XG4gICAgICB9LFxuICAgICAgcm9sbERpY2U6IChkMT86IDAgfCAxIHwgMiB8IDMsIGQyPzogMCB8IDEgfCAyIHwgMykgPT4ge1xuICAgICAgICBpZiAoZDEgPT09IHVuZGVmaW5lZCB8fCBkMiA9PT0gdW5kZWZpbmVkKSB7XG4gICAgICAgICAgdm9pZCB0aGlzLmRvUm9sbCgpO1xuICAgICAgICAgIHJldHVybjtcbiAgICAgICAgfVxuICAgICAgICBjb25zdCB2ID0gZDEgKyBkMiA9PT0gMCA/IDEyIDogZDEgKyBkMjtcbiAgICAgICAgdm9pZCB0aGlzLmRvUm9sbCh7IGE6IGQxLCBiOiBkMiwgdiB9KTtcbiAgICAgIH0sXG4gICAgICB0ZWxlcG9ydFBsYXllcjogKHBsYXllckluZGV4OiBudW1iZXIsIHNxdWFyZTogbnVtYmVyKSA9PiB7XG4gICAgICAgIGNvbnN0IHEgPSB0aGlzLmc/LnBsYXllcnNbcGxheWVySW5kZXhdO1xuICAgICAgICBpZiAoIXEgfHwgdGhpcy5idXN5KSByZXR1cm47XG4gICAgICAgIHEucG9zID0gTWF0aC5tYXgoMCwgTWF0aC5taW4oMTMyLCBzcXVhcmUpKTtcbiAgICAgICAgdGhpcy5sYXlvdXQoKTtcbiAgICAgICAgdGhpcy5yZWZyZXNoKCk7XG4gICAgICB9LFxuICAgICAgZW5naW5lOiAoKSA9PiB0aGlzLmcsXG4gICAgfSBhcyBhbnk7XG4gIH1cblxuICBwcml2YXRlIGxvb3AgPSAodGltZTogbnVtYmVyKTogdm9pZCA9PiB7XG4gICAgcmVxdWVzdEFuaW1hdGlvbkZyYW1lKHRoaXMubG9vcCk7XG4gICAgdGhpcy50aW1lci51cGRhdGUodGltZSk7XG4gICAgY29uc3QgZHQgPSBNYXRoLm1pbih0aGlzLnRpbWVyLmdldERlbHRhKCksIDAuMDUpO1xuICAgIGlmICghdGhpcy5wYXVzZWQpIHRoaXMuc3RlcFNpbXVsYXRpb24oZHQpO1xuICAgIGlmICh0aGlzLmJvYXJkU2NlbmUuaXNGb2xsb3dpbmcoKSkge1xuICAgICAgY29uc3QgZiA9IHRoaXMuZm9jdXNDb2luUG9zKCk7XG4gICAgICBpZiAoZikgdGhpcy5ib2FyZFNjZW5lLnNldEZvY3VzKGYpO1xuICAgIH1cbiAgICB0aGlzLmJvYXJkU2NlbmUudXBkYXRlKGR0KTtcbiAgICB0aGlzLmRpY2VUcmF5LnVwZGF0ZShkdCk7XG4gIH07XG59XG5cbi8vIFdhaXQgZm9yIHRoZSBidW5kbGVkIFNwZWN0cmFsIGZvbnRzICh3aXRoIGEgc2hvcnQgZmFsbGJhY2spIGJlZm9yZSBzdGFydGluZ1xuZG9jdW1lbnQuZm9udHM/LnJlYWR5Py5jYXRjaCgoKSA9PiB7fSkuZmluYWxseSgoKSA9PiB7XG4gIG5ldyBQYXJhbWFwYWRoYW1HYW1lKCk7XG59KTtcbiIsICIvLyBQYXJhbWFwYWRoYW0gcnVsZXMgZW5naW5lLCBjb3BpZWQgdW5jaGFuZ2VkIGZyb20gdGhlIDJEIGdhbWUgKGJrYXI4MS9QYXJhbWFwYWRoYW0sIHNyYy9lbmdpbmUuanMpLlxuLy8gT25seSB0aGUgZXhwb3J0IGxpbmUgYXQgdGhlIGVuZCBkaWZmZXJzLCBzbyBib3RoIGdhbWVzIHBsYXkgYnkgZXhhY3RseSB0aGUgc2FtZSBydWxlcy5cbi8vIFdoZW4gdGhlIDJEIHJ1bGVzIGNoYW5nZSwgY29weSB0aGUgbmV3IGVuZ2luZS5qcyBoZXJlIGFuZCBrZWVwIHRoaXMgZXhwb3J0IGxpbmUuXG4vLyBQYXJhbWFwYWRoYW0gcnVsZXMgZW5naW5lIFx1MjAxNCBwdXJlIGxvZ2ljLCBubyBET00uIFdvcmtzIGluIHRoZSBicm93c2VyIGFuZCBpbiBub2RlIChmb3IgdGVzdHMpLlxuY29uc3QgRW5naW5lID0gKCgpID0+IHtcbiAgY29uc3QgQ09MT1JTID0gWydyZWQnLCAnYmx1ZScsICdncmVlbicsICdob25leScsICdkaWFtb25kJywgJ3BlYXJsJywgJ2JsYWNrJywgJ3Zpb2xldCcsICdwaW5rJywgJ2xhdmVuZGVyJ107XG4gIGNvbnN0IFNOQUtFUyA9IHsgMTc6IDYsIDI2OiAzLCA0MzogMjEsIDQ3OiAyNSwgNTU6IDMzLCA1OTogOCwgNzU6IDEwLCA5NzogNzMsIDEwNjogMSwgMTExOiA4OCwgMTEzOiAxMDksIDExOTogOTUsIDEyMTogMTAwIH07XG4gIGNvbnN0IExBRERFUlMgPSB7IDE2OiAyOCwgMTk6IDM5LCAzMDogNTAsIDQxOiA2MSwgNTI6IDcyLCA2MzogODMsIDY1OiAxMDUsIDc0OiA5NCwgNzk6IDExNywgODc6IDExNSB9O1xuICBjb25zdCBaT05FID0gMTIyLCBMQVNUID0gMTMyO1xuICBjb25zdCBFWFRSQSA9IG5ldyBTZXQoWzEsIDUsIDYsIDEyXSk7ICAgICAgICAgIC8vIHRoZXNlIGdpdmUgYW5vdGhlciByb2xsOyAyLCAzLCA0IGVuZCB0aGUgdHVyblxuXG4gIC8vIHR3byBicmFzcyBkaGF5YWthdHRhaSwgZWFjaCBzaG93cyAwLTM7IHR3byBibGFua3MgY291bnQgYXMgMTJcbiAgZnVuY3Rpb24gcm9sbFZhbHVlKHJhbmQgPSBNYXRoLnJhbmRvbSkgeyBjb25zdCBhID0gTWF0aC5mbG9vcihyYW5kKCkgKiA0KSwgYiA9IE1hdGguZmxvb3IocmFuZCgpICogNCk7IHJldHVybiB7IGEsIGIsIHY6IChhICsgYikgPT09IDAgPyAxMiA6IGEgKyBiIH07IH1cblxuICBmdW5jdGlvbiBuZXdHYW1lKHBsYXllcnMsIG9wdCA9IHt9KSB7XG4gICAgcmV0dXJuIHtcbiAgICAgIHY6IDEsIG1vZGU6IG9wdC5tb2RlID09PSAndG90YWwnID8gJ3RvdGFsJyA6ICdlYWNoJywgYXV0b1Bhc3M6IG9wdC5hdXRvUGFzcyAhPT0gZmFsc2UsXG4gICAgICBwbGF5ZXJzOiBwbGF5ZXJzLm1hcChwID0+ICh7IG5hbWU6IHAubmFtZSwgY29sb3I6IHAuY29sb3IsIGF1dG86ICEhcC5hdXRvLCBwb3M6IDAsIHJhbms6IG51bGwgfSkpLFxuICAgICAgdHVybjogMCwgcGhhc2U6ICdyb2xsJywgc2VyaWVzOiBudWxsLCBsYXN0OiBudWxsLCBuZXh0UmFuazogMSwgYXNrZWRDcHU6IGZhbHNlLCBhc2s6IG51bGwsIG92ZXI6IGZhbHNlLFxuICAgICAgbXNnOiAnJ1xuICAgIH07XG4gIH1cbiAgY29uc3QgY3VyID0gZyA9PiBnLnBsYXllcnNbZy50dXJuXTtcbiAgY29uc3QgY2FuUm9sbCA9IGcgPT4gIWcub3ZlciAmJiBnLnBoYXNlID09PSAncm9sbCc7XG4gIGNvbnN0IHJhbmdlID0gKGEsIGIpID0+IHsgY29uc3QgciA9IFtdOyBpZiAoYSA8IGIpIGZvciAobGV0IGkgPSBhICsgMTsgaSA8PSBiOyBpKyspIHIucHVzaChpKTsgcmV0dXJuIHI7IH07XG4gIGNvbnN0IHNwZWNpYWwgPSBuID0+IExBRERFUlNbbl0gPyB7IHQ6ICdsYWRkZXInLCBmcm9tOiBuLCB0bzogTEFEREVSU1tuXSB9IDogU05BS0VTW25dID8geyB0OiAnc25ha2UnLCBmcm9tOiBuLCB0bzogU05BS0VTW25dIH0gOiBudWxsO1xuXG4gIC8vIE9uZSB0aHJvdyBvZiB0aGUgZGhheWFrYXR0YWkuIFJldHVybnMgYW5pbWF0aW9uIGV2ZW50czogZW50ZXIsIGhvcCwgbGFkZGVyLCBzbmFrZSwgZmluaXNoLlxuICBmdW5jdGlvbiBhcHBseVJvbGwoZywgcikge1xuICAgIGlmICghY2FuUm9sbChnKSkgdGhyb3cgbmV3IEVycm9yKCdjYW5ub3Qgcm9sbCBub3cnKTtcbiAgICBjb25zdCB2ID0gdHlwZW9mIHIgPT09ICdudW1iZXInID8gciA6IHIudjtcbiAgICBjb25zdCBwID0gY3VyKGcpLCBlYWNoID0gZy5tb2RlID09PSAnZWFjaCcsIGV2ID0gW107XG4gICAgaWYgKCFnLnNlcmllcykgZy5zZXJpZXMgPSB7IHA6IGcudHVybiwgc3RhcnQ6IHAucG9zLCB2cG9zOiBwLnBvcywgY2hhaW46IGZhbHNlLCB3YXN0ZWQ6IGZhbHNlLCByb2xsczogW10gfTtcbiAgICBjb25zdCBTID0gZy5zZXJpZXMsIHJlYyA9IHsgdiwgc3Q6ICd1c2VkJywgbm90ZTogJycgfTtcbiAgICBTLnJvbGxzLnB1c2gocmVjKTtcbiAgICBsZXQgZW5kID0gIUVYVFJBLmhhcyh2KTtcblxuICAgIGlmIChTLnZwb3MgPT09IDApIHsgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgLy8gbm90IG9uIHRoZSBib2FyZCB5ZXRcbiAgICAgIGlmICh2ID09PSAxKSB7IFMudnBvcyA9IDE7IHJlYy5zdCA9ICdlbnRlcic7IHJlYy5ub3RlID0gJ2VudGVycyc7IGlmIChlYWNoKSB7IHAucG9zID0gMTsgZXYucHVzaCh7IHQ6ICdlbnRlcicsIHA6IGcudHVybiB9KTsgfSB9XG4gICAgICBlbHNlIHsgcmVjLnN0ID0gJ3VudXNlZCc7IHJlYy5ub3RlID0gJ25lZWRzIDEgZmlyc3QnOyB9XG4gICAgfSBlbHNlIGlmIChTLnZwb3MgPCBaT05FKSB7ICAgICAgICAgICAgICAgICAgICAgICAgICAgICAvLyBtdXN0IGxhbmQgZXhhY3RseSBvbiAxMjJcbiAgICAgIGNvbnN0IHQgPSBTLnZwb3MgKyB2O1xuICAgICAgaWYgKHQgPiBaT05FKSB7ICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgLy8gcGFzdCAxMjI6IHRoZSB3aG9sZSByb3VuZCBpcyB3YXN0ZWQsIGluIGJvdGggbW9kZXNcbiAgICAgICAgcmVjLnN0ID0gJ3VudXNlZCc7IHJlYy5ub3RlID0gJ3Bhc3QgMTIyIFx1MjAxNCByb3VuZCB3YXN0ZWQnOyBTLndhc3RlZCA9IHRydWU7IGVuZCA9IHRydWU7XG4gICAgICAgIGV2LnB1c2goeyB0OiAnd2FzdGUnLCBwOiBnLnR1cm4sIGZyb206IGVhY2ggPyBwLnBvcyA6IFMuc3RhcnQsIHRvOiBTLnN0YXJ0IH0pO1xuICAgICAgICBpZiAoZWFjaCkgcC5wb3MgPSBTLnN0YXJ0OyAgICAgICAgICAgICAgICAgICAgICAgICAgLy8gdW5kbyBldmVyeSBtb3ZlIG9mIHRoaXMgcm91bmQsIGxhZGRlcnMgYW5kIHNuYWtlcyB0b29cbiAgICAgICAgUy52cG9zID0gUy5zdGFydDtcbiAgICAgIH0gZWxzZSBpZiAoZWFjaCkge1xuICAgICAgICBldi5wdXNoKHsgdDogJ2hvcCcsIHA6IGcudHVybiwgcGF0aDogcmFuZ2UoUy52cG9zLCB0KSB9KTtcbiAgICAgICAgbGV0IGxhbmQgPSB0OyBjb25zdCBzcCA9IHNwZWNpYWwodCk7XG4gICAgICAgIGlmIChzcCkgeyBldi5wdXNoKHsgLi4uc3AsIHA6IGcudHVybiB9KTsgbGFuZCA9IHNwLnRvOyB9XG4gICAgICAgIFMudnBvcyA9IGxhbmQ7IHAucG9zID0gbGFuZDtcbiAgICAgICAgaWYgKGxhbmQgPT09IFpPTkUpIFMuY2hhaW4gPSB0cnVlOyAgICAgICAgICAgICAgICAgIC8vIGFycml2ZWQgb24gMTIyOiB0aGUgdmVyeSBuZXh0IHJvbGwgbXVzdCBiZSBhIDFcbiAgICAgIH0gZWxzZSB7XG4gICAgICAgIFMudnBvcyA9IHQ7IGlmICh0ID09PSBaT05FKSBTLmNoYWluID0gdHJ1ZTtcbiAgICAgIH1cbiAgICB9IGVsc2UgeyAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIC8vIDEyMlx1MjAxMzEzMjogb25seSAxcyBjb3VudFxuICAgICAgaWYgKHYgPT09IDEpIHtcbiAgICAgICAgaWYgKGVhY2gpIGV2LnB1c2goeyB0OiAnaG9wJywgcDogZy50dXJuLCBwYXRoOiBbUy52cG9zICsgMV0gfSk7XG4gICAgICAgIFMudnBvcysrOyBTLmNoYWluID0gdHJ1ZTsgaWYgKGVhY2gpIHAucG9zID0gUy52cG9zO1xuICAgICAgICBpZiAoUy52cG9zID09PSBMQVNUKSBlbmQgPSB0cnVlO1xuICAgICAgfSBlbHNlIGlmIChTLmNoYWluKSB7IHJlYy5zdCA9ICd1bnVzZWQnOyByZWMubm90ZSA9ICduZWVkZWQgYW5vdGhlciAxJzsgZW5kID0gdHJ1ZTsgfVxuICAgICAgZWxzZSB7IHJlYy5zdCA9ICd1bnVzZWQnOyByZWMubm90ZSA9ICdvbmx5IDEgY291bnRzJzsgfVxuICAgIH1cblxuICAgIGlmIChlYWNoKSB7XG4gICAgICBpZiAocC5wb3MgPT09IExBU1QpIGVuZCA9IHRydWU7XG4gICAgICBpZiAoZW5kKSBmaW5pc2hTZXJpZXMoZywgZXYpO1xuICAgIH0gZWxzZSBpZiAoZW5kKSB7XG4gICAgICBpZiAoIVMud2FzdGVkICYmIFMudnBvcyAhPT0gUy5zdGFydCkge1xuICAgICAgICBsZXQgZnJvbSA9IFMuc3RhcnQ7XG4gICAgICAgIGlmIChmcm9tID09PSAwKSB7IGV2LnB1c2goeyB0OiAnZW50ZXInLCBwOiBnLnR1cm4gfSk7IGZyb20gPSAxOyB9XG4gICAgICAgIGNvbnN0IHBhdGggPSByYW5nZShmcm9tLCBTLnZwb3MpOyBpZiAocGF0aC5sZW5ndGgpIGV2LnB1c2goeyB0OiAnaG9wJywgcDogZy50dXJuLCBwYXRoIH0pO1xuICAgICAgICBsZXQgbGFuZCA9IFMudnBvczsgY29uc3Qgc3AgPSBsYW5kIDwgWk9ORSA/IHNwZWNpYWwobGFuZCkgOiBudWxsO1xuICAgICAgICBpZiAoc3ApIHsgZXYucHVzaCh7IC4uLnNwLCBwOiBnLnR1cm4gfSk7IGxhbmQgPSBzcC50bzsgfVxuICAgICAgICBwLnBvcyA9IGxhbmQ7XG4gICAgICB9XG4gICAgICBmaW5pc2hTZXJpZXMoZywgZXYpO1xuICAgIH1cbiAgICBnLm1zZyA9IG1zZ0ZvcihnLCByZWMsIGVuZCk7XG4gICAgcmV0dXJuIGV2O1xuICB9XG5cbiAgZnVuY3Rpb24gbXNnRm9yKGcsIHJlYywgZW5kKSB7XG4gICAgY29uc3QgUyA9IGcubGFzdCAmJiBlbmQgPyBnLmxhc3QgOiBnLnNlcmllcztcbiAgICBpZiAoUyAmJiBTLndhc3RlZCkgcmV0dXJuICdXZW50IHBhc3QgMTIyIFx1MjAxNCB0aGlzIHJvdW5kIGlzIHdhc3RlZCc7XG4gICAgaWYgKCFlbmQpIHJldHVybiBFWFRSQS5oYXMocmVjLnYpID8gYCR7cmVjLnZ9IFx1MjAxNCByb2xsIGFnYWluYCA6ICcnO1xuICAgIHJldHVybiAnJztcbiAgfVxuXG4gIGZ1bmN0aW9uIGZpbmlzaFNlcmllcyhnLCBldikge1xuICAgIGNvbnN0IHAgPSBjdXIoZyksIFMgPSBnLnNlcmllcztcbiAgICBTLmVuZCA9IHAucG9zOyBnLmxhc3QgPSBTOyBnLnNlcmllcyA9IG51bGw7XG4gICAgaWYgKHAucG9zID09PSBMQVNUICYmIHAucmFuayA9PSBudWxsKSB7IHAucmFuayA9IGcubmV4dFJhbmsrKzsgZXYucHVzaCh7IHQ6ICdmaW5pc2gnLCBwOiBnLnR1cm4sIHJhbms6IHAucmFuayB9KTsgfVxuICAgIGFmdGVyVHVybihnLCBwLnBvcyA9PT0gTEFTVCk7XG4gIH1cblxuICBmdW5jdGlvbiBhZnRlclR1cm4oZywgc29tZW9uZUZpbmlzaGVkKSB7XG4gICAgY29uc3QgbGVmdCA9IGcucGxheWVycy5maWx0ZXIocSA9PiBxLnJhbmsgPT0gbnVsbCk7XG4gICAgaWYgKGxlZnQubGVuZ3RoID09PSAwKSB7IGcub3ZlciA9IHRydWU7IGcucGhhc2UgPSAnb3Zlcic7IHJldHVybjsgfVxuICAgIGlmIChzb21lb25lRmluaXNoZWQpIHtcbiAgICAgIGNvbnN0IGh1bWFuc0xlZnQgPSBsZWZ0LmZpbHRlcihxID0+ICFxLmF1dG8pLmxlbmd0aCwgaGFkSHVtYW5zID0gZy5wbGF5ZXJzLnNvbWUocSA9PiAhcS5hdXRvKTtcbiAgICAgIGlmIChsZWZ0Lmxlbmd0aCA9PT0gMSkgeyBnLnBoYXNlID0gJ2Fzayc7IGcuYXNrID0gbGVmdFswXS5hdXRvICYmIGhhZEh1bWFucyA/ICdjcHVMYXN0JyA6ICdsYXN0JzsgaWYgKGcuYXNrZWRDcHUpIHsgZy5waGFzZSA9ICdyb2xsJzsgZy5hc2sgPSBudWxsOyB9IGVsc2UgcmV0dXJuOyB9XG4gICAgICBlbHNlIGlmIChodW1hbnNMZWZ0ID09PSAwICYmIGhhZEh1bWFucyAmJiAhZy5hc2tlZENwdSkgeyBnLnBoYXNlID0gJ2Fzayc7IGcuYXNrID0gJ2NwdSc7IHJldHVybjsgfVxuICAgIH1cbiAgICBpZiAoZy5hdXRvUGFzcykgYWR2YW5jZShnKTsgZWxzZSBnLnBoYXNlID0gJ25leHQnO1xuICB9XG5cbiAgZnVuY3Rpb24gYW5zd2VyKGcsIHllcykge1xuICAgIGlmIChnLnBoYXNlICE9PSAnYXNrJykgcmV0dXJuIGZhbHNlO1xuICAgIGlmICgheWVzKSB7IGVuZEdhbWUoZyk7IHJldHVybiB0cnVlOyB9XG4gICAgaWYgKGcuYXNrICE9PSAnbGFzdCcpIGcuYXNrZWRDcHUgPSB0cnVlO1xuICAgIGcuYXNrID0gbnVsbDtcbiAgICBpZiAoZy5hdXRvUGFzcykgYWR2YW5jZShnKTsgZWxzZSBnLnBoYXNlID0gJ25leHQnO1xuICAgIHJldHVybiB0cnVlO1xuICB9XG4gIGZ1bmN0aW9uIGVuZEdhbWUoZykgeyBnLm92ZXIgPSB0cnVlOyBnLnBoYXNlID0gJ292ZXInOyBnLmFzayA9IG51bGw7IH1cblxuICBmdW5jdGlvbiBhZHZhbmNlKGcpIHtcbiAgICBjb25zdCBuID0gZy5wbGF5ZXJzLmxlbmd0aDtcbiAgICBmb3IgKGxldCBpID0gMTsgaSA8PSBuOyBpKyspIHsgY29uc3QgayA9IChnLnR1cm4gKyBpKSAlIG47IGlmIChnLnBsYXllcnNba10ucmFuayA9PSBudWxsKSB7IGcudHVybiA9IGs7IGcucGhhc2UgPSAncm9sbCc7IGcubXNnID0gJyc7IHJldHVybjsgfSB9XG4gICAgZW5kR2FtZShnKTtcbiAgfVxuICBmdW5jdGlvbiBuZXh0KGcpIHsgaWYgKGcucGhhc2UgIT09ICduZXh0JykgcmV0dXJuIGZhbHNlOyBhZHZhbmNlKGcpOyByZXR1cm4gdHJ1ZTsgfVxuXG4gIC8vIHdoYXQgdGhlIHJvbGwgc3RyaXAgc2hvd3M6IHRoZSBzZXJpZXMgaW4gcHJvZ3Jlc3MsIG9yIHRoZSBvbmUgdGhhdCBqdXN0IGVuZGVkXG4gIGZ1bmN0aW9uIHN0cmlwKGcpIHtcbiAgICBjb25zdCBTID0gZy5zZXJpZXMgfHwgZy5sYXN0OyBpZiAoIVMpIHJldHVybiBudWxsO1xuICAgIGNvbnN0IHVzZWQgPSBTLnJvbGxzLmZpbHRlcihyID0+IHIuc3QgPT09ICd1c2VkJykucmVkdWNlKChhLCByKSA9PiBhICsgci52LCAwKTtcbiAgICByZXR1cm4geyBwOiBTLnAsIHJvbGxzOiBTLnJvbGxzLCB0b3RhbDogdXNlZCwgbGl2ZTogISFnLnNlcmllcywgd2FzdGVkOiBTLndhc3RlZCwgc3RhcnQ6IFMuc3RhcnQsIHZwb3M6IFMudnBvcywgZW5kOiBTLmVuZCB9O1xuICB9XG5cbiAgLy8gc3RhcnQgZnJvbSBhIHJhbmRvbSBtaWQtZ2FtZSBwb3NpdGlvbjogbm9ib2R5IGZpbmlzaGVkLCBuZXZlciBvbiBhIHNuYWtlIGhlYWQgb3IgbGFkZGVyIGZvb3RcbiAgZnVuY3Rpb24gcmFuZG9tR2FtZShwbGF5ZXJzLCBvcHQgPSB7fSwgcmFuZCA9IE1hdGgucmFuZG9tKSB7XG4gICAgY29uc3QgZyA9IG5ld0dhbWUocGxheWVycywgb3B0KTtcbiAgICBjb25zdCBzYWZlID0gW107IGZvciAobGV0IG4gPSAyOyBuIDwgWk9ORTsgbisrKSBpZiAoIVNOQUtFU1tuXSAmJiAhTEFEREVSU1tuXSkgc2FmZS5wdXNoKG4pO1xuICAgIGcucGxheWVycy5mb3JFYWNoKHAgPT4geyBjb25zdCByID0gcmFuZCgpO1xuICAgICAgcC5wb3MgPSByIDwgMC4xMiA/IDAgOiByIDwgMC4yMiA/IFpPTkUgKyBNYXRoLmZsb29yKHJhbmQoKSAqIDYpIDogc2FmZVtNYXRoLmZsb29yKHJhbmQoKSAqIHNhZmUubGVuZ3RoKV07IH0pO1xuICAgIGcudHVybiA9IE1hdGguZmxvb3IocmFuZCgpICogZy5wbGF5ZXJzLmxlbmd0aCk7XG4gICAgcmV0dXJuIGc7XG4gIH1cblxuICBjb25zdCBjbG9uZSA9IHggPT4gSlNPTi5wYXJzZShKU09OLnN0cmluZ2lmeSh4KSk7XG5cbiAgLy8gY2hlY2sgKGFuZCB0aWR5KSBhIGdhbWUgcmVhZCBmcm9tIGEgZmlsZTsgcmV0dXJucyBhbiBlcnJvciBtZXNzYWdlIG9yIG51bGxcbiAgZnVuY3Rpb24gdmFsaWRhdGUoeCkge1xuICAgIHRyeSB7XG4gICAgICBpZiAoIXggfHwgIUFycmF5LmlzQXJyYXkoeC5wbGF5ZXJzKSB8fCB4LnBsYXllcnMubGVuZ3RoIDwgMiB8fCB4LnBsYXllcnMubGVuZ3RoID4gNykgcmV0dXJuICdwbGF5ZXJzIG1pc3NpbmcnO1xuICAgICAgY29uc3Qgc2VlbiA9IG5ldyBTZXQoKTtcbiAgICAgIGZvciAoY29uc3QgcCBvZiB4LnBsYXllcnMpIHtcbiAgICAgICAgaWYgKHAuY29sb3IgPT09ICdnb2xkJyB8fCBwLmNvbG9yID09PSAncHVycGxlJykgeyBwLmNvbG9yID0gJ3Zpb2xldCc7IGlmIChwLm5hbWUgPT09ICdHb2xkJyB8fCBwLm5hbWUgPT09ICdQdXJwbGUnKSBwLm5hbWUgPSAnVmlvbGV0JzsgfSAgIC8vIG9sZGVyIGZpbGVzXG4gICAgICAgIGlmICghQ09MT1JTLmluY2x1ZGVzKHAuY29sb3IpIHx8IHNlZW4uaGFzKHAuY29sb3IpKSByZXR1cm4gJ2JhZCBjb2xvdXInOyBzZWVuLmFkZChwLmNvbG9yKTtcbiAgICAgICAgaWYgKCFOdW1iZXIuaXNJbnRlZ2VyKHAucG9zKSB8fCBwLnBvcyA8IDAgfHwgcC5wb3MgPiBMQVNUKSByZXR1cm4gJ2JhZCBzcXVhcmUgZm9yICcgKyBwLm5hbWU7XG4gICAgICAgIGlmIChwLnJhbmsgIT0gbnVsbCAmJiAhKE51bWJlci5pc0ludGVnZXIocC5yYW5rKSAmJiBwLnJhbmsgPj0gMSAmJiBwLnJhbmsgPD0gNykpIHJldHVybiAnYmFkIHJhbmsgZm9yICcgKyBwLm5hbWU7XG4gICAgICAgIGlmIChwLnBvcyA9PT0gTEFTVCAmJiBwLnJhbmsgPT0gbnVsbCkgcmV0dXJuIHAubmFtZSArICcgaXMgb24gMTMyIHdpdGhvdXQgYSByYW5rJztcbiAgICAgICAgcC5uYW1lID0gU3RyaW5nKHAubmFtZSB8fCBwLmNvbG9yKS5zbGljZSgwLCAxNCk7IHAuYXV0byA9ICEhcC5hdXRvOyBpZiAocC5yYW5rID09PSB1bmRlZmluZWQpIHAucmFuayA9IG51bGw7XG4gICAgICB9XG4gICAgICBpZiAoIVsnZWFjaCcsICd0b3RhbCddLmluY2x1ZGVzKHgubW9kZSkpIHJldHVybiAnYmFkIG1vdmUgbW9kZSc7XG4gICAgICBpZiAoIU51bWJlci5pc0ludGVnZXIoeC50dXJuKSB8fCB4LnR1cm4gPCAwIHx8IHgudHVybiA+PSB4LnBsYXllcnMubGVuZ3RoKSByZXR1cm4gJ2JhZCB0dXJuJztcbiAgICAgIGlmICghWydyb2xsJywgJ25leHQnLCAnYXNrJywgJ292ZXInXS5pbmNsdWRlcyh4LnBoYXNlKSkgcmV0dXJuICdiYWQgcGhhc2UnO1xuICAgICAgaWYgKHgucGhhc2UgPT09ICdhc2snICYmICFbJ2xhc3QnLCAnY3B1JywgJ2NwdUxhc3QnXS5pbmNsdWRlcyh4LmFzaykpIHJldHVybiAnYmFkIHF1ZXN0aW9uJztcbiAgICAgIGlmICh4LnBoYXNlICE9PSAnYXNrJykgeC5hc2sgPSBudWxsO1xuICAgICAgeC5hdXRvUGFzcyA9IHguYXV0b1Bhc3MgIT09IGZhbHNlOyB4Lm92ZXIgPSB4LnBoYXNlID09PSAnb3ZlcicgfHwgISF4Lm92ZXI7IGlmICh4Lm92ZXIpIHgucGhhc2UgPSAnb3Zlcic7XG4gICAgICB4LmFza2VkQ3B1ID0gISF4LmFza2VkQ3B1OyB4Lm1zZyA9IHgubXNnIHx8ICcnO1xuICAgICAgeC5uZXh0UmFuayA9IE1hdGgubWF4KDAsIC4uLngucGxheWVycy5tYXAocCA9PiBwLnJhbmsgfHwgMCkpICsgMTtcbiAgICAgIGNvbnN0IG9rU2VyaWVzID0gUyA9PiBTICYmIEFycmF5LmlzQXJyYXkoUy5yb2xscykgJiYgUy5yb2xscy5ldmVyeShyID0+IHIgJiYgWzEsIDIsIDMsIDQsIDUsIDYsIDEyXS5pbmNsdWRlcyhyLnYpKSAmJiBOdW1iZXIuaXNJbnRlZ2VyKFMudnBvcykgJiYgTnVtYmVyLmlzSW50ZWdlcihTLnN0YXJ0KTtcbiAgICAgIGlmICh4LnNlcmllcyAmJiAhKG9rU2VyaWVzKHguc2VyaWVzKSAmJiB4LnBoYXNlID09PSAncm9sbCcgJiYgeC5zZXJpZXMucCA9PT0geC50dXJuKSkgeC5zZXJpZXMgPSBudWxsO1xuICAgICAgaWYgKHgubGFzdCAmJiAhb2tTZXJpZXMoeC5sYXN0KSkgeC5sYXN0ID0gbnVsbDtcbiAgICAgIGlmICh4LnNlcmllcyA9PSBudWxsKSB4LnNlcmllcyA9IG51bGw7IGlmICh4Lmxhc3QgPT0gbnVsbCkgeC5sYXN0ID0gbnVsbDtcbiAgICAgIGlmICgheC5vdmVyICYmIHgucGxheWVyc1t4LnR1cm5dLnJhbmsgIT0gbnVsbCAmJiB4LnBoYXNlID09PSAncm9sbCcpIHJldHVybiAnaXQgaXMgdGhlIHR1cm4gb2YgYSBwbGF5ZXIgd2hvIGhhcyBmaW5pc2hlZCc7XG4gICAgICB4LnYgPSAxOyByZXR1cm4gbnVsbDtcbiAgICB9IGNhdGNoIChlKSB7IHJldHVybiAndW5yZWFkYWJsZSc7IH1cbiAgfVxuXG4gIHJldHVybiB7IHJhbmRvbUdhbWUsIGNsb25lLCB2YWxpZGF0ZSwgQ09MT1JTLCBTTkFLRVMsIExBRERFUlMsIFpPTkUsIExBU1QsIEVYVFJBLCByb2xsVmFsdWUsIG5ld0dhbWUsIGN1ciwgY2FuUm9sbCwgYXBwbHlSb2xsLCBhbnN3ZXIsIG5leHQsIHN0cmlwLCBlbmRHYW1lIH07XG59KSgpO1xuZXhwb3J0IGRlZmF1bHQgRW5naW5lO1xuIiwgImNvbnN0IG1lbVN0b3JlID0gbmV3IE1hcDxzdHJpbmcsIHN0cmluZz4oKTtcblxuZXhwb3J0IGZ1bmN0aW9uIHNhZmVMb2FkU2V0dGluZyhrZXk6IHN0cmluZywgZmFsbGJhY2s6IHN0cmluZyk6IHN0cmluZyB7XG4gIHRyeSB7XG4gICAgY29uc3QgdmFsID0gd2luZG93LmxvY2FsU3RvcmFnZT8uZ2V0SXRlbShrZXkpO1xuICAgIGlmICh2YWwgIT09IG51bGwgJiYgdmFsICE9PSB1bmRlZmluZWQpIHJldHVybiB2YWw7XG4gIH0gY2F0Y2gge1xuICAgIC8vIFNhbmRib3hlZCBpZnJhbWUgZmFsbGJhY2tcbiAgfVxuICByZXR1cm4gbWVtU3RvcmUuZ2V0KGtleSkgPz8gZmFsbGJhY2s7XG59XG5cbmV4cG9ydCBmdW5jdGlvbiBzYWZlU2F2ZVNldHRpbmcoa2V5OiBzdHJpbmcsIHZhbHVlOiBzdHJpbmcpOiB2b2lkIHtcbiAgbWVtU3RvcmUuc2V0KGtleSwgdmFsdWUpO1xuICB0cnkge1xuICAgIHdpbmRvdy5sb2NhbFN0b3JhZ2U/LnNldEl0ZW0oa2V5LCB2YWx1ZSk7XG4gIH0gY2F0Y2gge1xuICAgIC8vIElnbm9yZSBTZWN1cml0eUVycm9yIGluIHNhbmRib3hlZCBpZnJhbWVzXG4gIH1cbiAgdHJ5IHtcbiAgICB3aW5kb3cucGlsbG93Zm9ydD8uc3RvcmFnZT8uc2V0SXRlbT8uKGtleSwgdmFsdWUpO1xuICB9IGNhdGNoIHtcbiAgICAvLyBJZ25vcmUgcGxhdGZvcm0gc3RvcmFnZSBlcnJvcnNcbiAgfVxufVxuXG5leHBvcnQgZnVuY3Rpb24gdmlicmF0ZUxpZ2h0KG1zID0gMTUpOiB2b2lkIHtcbiAgdHJ5IHtcbiAgICBuYXZpZ2F0b3IudmlicmF0ZT8uKG1zKTtcbiAgfSBjYXRjaCB7XG4gICAgLy8gSWdub3JlIHVuc3VwcG9ydGVkIGRldmljZXNcbiAgfVxufVxuIiwgImltcG9ydCB7IHNhZmVMb2FkU2V0dGluZywgc2FmZVNhdmVTZXR0aW5nIH0gZnJvbSAnLi9wbGF0Zm9ybSc7XG5cbmV4cG9ydCB0eXBlIFNmeE5hbWUgPVxuICB8ICdkaWNlX3JvbGwnXG4gIHwgJ2NvaW5faG9wJ1xuICB8ICdsYWRkZXJfc3RlcCdcbiAgfCAnbGFkZGVyX2NvbXBsZXRlJ1xuICB8ICdzbmFrZV9oaXNzJ1xuICB8ICdzbmFrZV9zd2FsbG93J1xuICB8ICd3aW5fZmFuZmFyZSdcbiAgfCAndHVybl9jaGltZSdcbiAgfCAndWlfY2xpY2snO1xuXG5jb25zdCBTRlhfRklMRVM6IFJlY29yZDxTZnhOYW1lLCBzdHJpbmc+ID0ge1xuICBkaWNlX3JvbGw6ICdhc3NldHMvYXVkaW8vZGljZV9yb2xsLndhdicsXG4gIGNvaW5faG9wOiAnYXNzZXRzL2F1ZGlvL2NvaW5faG9wLndhdicsXG4gIGxhZGRlcl9zdGVwOiAnYXNzZXRzL2F1ZGlvL2xhZGRlcl9zdGVwLndhdicsXG4gIGxhZGRlcl9jb21wbGV0ZTogJ2Fzc2V0cy9hdWRpby9sYWRkZXJfY29tcGxldGUud2F2JyxcbiAgc25ha2VfaGlzczogJ2Fzc2V0cy9hdWRpby9zbmFrZV9oaXNzLndhdicsXG4gIHNuYWtlX3N3YWxsb3c6ICdhc3NldHMvYXVkaW8vc25ha2Vfc3dhbGxvdy53YXYnLFxuICB3aW5fZmFuZmFyZTogJ2Fzc2V0cy9hdWRpby93aW5fZmFuZmFyZS53YXYnLFxuICB0dXJuX2NoaW1lOiAnYXNzZXRzL2F1ZGlvL3R1cm5fY2hpbWUud2F2JyxcbiAgdWlfY2xpY2s6ICdhc3NldHMvYXVkaW8vdWlfY2xpY2sud2F2Jyxcbn07XG5cbmV4cG9ydCBjbGFzcyBBdWRpb01hbmFnZXIge1xuICBwcml2YXRlIGN0eDogQXVkaW9Db250ZXh0IHwgbnVsbCA9IG51bGw7XG4gIHByaXZhdGUgYnVmZmVycyA9IG5ldyBNYXA8U2Z4TmFtZSwgQXVkaW9CdWZmZXI+KCk7XG4gIHByaXZhdGUgYmdtRWw6IEhUTUxBdWRpb0VsZW1lbnQgfCBudWxsID0gbnVsbDtcbiAgcHJpdmF0ZSBtdXRlZDogYm9vbGVhbjtcbiAgcHJpdmF0ZSB1bmxvY2tlZCA9IGZhbHNlO1xuICBwcml2YXRlIGxvYWRpbmdTdGFydGVkID0gZmFsc2U7XG5cbiAgY29uc3RydWN0b3IoKSB7XG4gICAgdGhpcy5tdXRlZCA9IHNhZmVMb2FkU2V0dGluZygncGFyYW1hcGFkaGFtX211dGVkJywgJzAnKSA9PT0gJzEnO1xuICB9XG5cbiAgcHVibGljIGlzTXV0ZWQoKTogYm9vbGVhbiB7XG4gICAgcmV0dXJuIHRoaXMubXV0ZWQ7XG4gIH1cblxuICBwdWJsaWMgdW5sb2NrKCk6IHZvaWQge1xuICAgIGlmICh0aGlzLnVubG9ja2VkKSB7XG4gICAgICBpZiAodGhpcy5jdHggJiYgdGhpcy5jdHguc3RhdGUgPT09ICdzdXNwZW5kZWQnKSB7XG4gICAgICAgIHZvaWQgdGhpcy5jdHgucmVzdW1lKCk7XG4gICAgICB9XG4gICAgICBpZiAoIXRoaXMubXV0ZWQgJiYgdGhpcy5iZ21FbCAmJiB0aGlzLmJnbUVsLnBhdXNlZCkge1xuICAgICAgICB2b2lkIHRoaXMuYmdtRWwucGxheSgpLmNhdGNoKCgpID0+IHt9KTtcbiAgICAgIH1cbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICB0aGlzLnVubG9ja2VkID0gdHJ1ZTtcbiAgICBjb25zdCBBdWRpb0N0eCA9IHdpbmRvdy5BdWRpb0NvbnRleHQgfHwgKHdpbmRvdyBhcyB1bmtub3duIGFzIHsgd2Via2l0QXVkaW9Db250ZXh0OiB0eXBlb2YgQXVkaW9Db250ZXh0IH0pLndlYmtpdEF1ZGlvQ29udGV4dDtcbiAgICBpZiAoQXVkaW9DdHgpIHtcbiAgICAgIHRoaXMuY3R4ID0gbmV3IEF1ZGlvQ3R4KCk7XG4gICAgICBpZiAodGhpcy5jdHguc3RhdGUgPT09ICdzdXNwZW5kZWQnKSB7XG4gICAgICAgIHZvaWQgdGhpcy5jdHgucmVzdW1lKCk7XG4gICAgICB9XG4gICAgfVxuXG4gICAgaWYgKCF0aGlzLmxvYWRpbmdTdGFydGVkKSB7XG4gICAgICB0aGlzLmxvYWRpbmdTdGFydGVkID0gdHJ1ZTtcbiAgICAgIHZvaWQgdGhpcy5wcmVsb2FkQWxsU2Z4KCk7XG4gICAgfVxuXG4gICAgLy8gTG9vcGluZyB0cmFkaXRpb25hbCBJbmRpYW4gYW1iaWVudCBiYWNrZ3JvdW5kIG11c2ljXG4gICAgaWYgKCF0aGlzLmJnbUVsKSB7XG4gICAgICB0aGlzLmJnbUVsID0gbmV3IEF1ZGlvKCdhc3NldHMvYXVkaW8vdGVtcGxlX2JnbS5tcDMnKTtcbiAgICAgIHRoaXMuYmdtRWwubG9vcCA9IHRydWU7XG4gICAgICB0aGlzLmJnbUVsLnZvbHVtZSA9IDAuMjQ7XG4gICAgfVxuICAgIGlmICghdGhpcy5tdXRlZCkge1xuICAgICAgdm9pZCB0aGlzLmJnbUVsLnBsYXkoKS5jYXRjaCgoKSA9PiB7fSk7XG4gICAgfVxuICB9XG5cbiAgcHJpdmF0ZSBhc3luYyBwcmVsb2FkQWxsU2Z4KCk6IFByb21pc2U8dm9pZD4ge1xuICAgIGlmICghdGhpcy5jdHgpIHJldHVybjtcbiAgICBjb25zdCBlbnRyaWVzID0gT2JqZWN0LmVudHJpZXMoU0ZYX0ZJTEVTKSBhcyBbU2Z4TmFtZSwgc3RyaW5nXVtdO1xuICAgIGF3YWl0IFByb21pc2UuYWxsKFxuICAgICAgZW50cmllcy5tYXAoYXN5bmMgKFtuYW1lLCB1cmxdKSA9PiB7XG4gICAgICAgIHRyeSB7XG4gICAgICAgICAgY29uc3QgcmVzID0gYXdhaXQgZmV0Y2godXJsKTtcbiAgICAgICAgICBpZiAoIXJlcy5vaykgcmV0dXJuO1xuICAgICAgICAgIGNvbnN0IGFyciA9IGF3YWl0IHJlcy5hcnJheUJ1ZmZlcigpO1xuICAgICAgICAgIGlmICghdGhpcy5jdHgpIHJldHVybjtcbiAgICAgICAgICBjb25zdCBkZWNvZGVkID0gYXdhaXQgdGhpcy5jdHguZGVjb2RlQXVkaW9EYXRhKGFycik7XG4gICAgICAgICAgdGhpcy5idWZmZXJzLnNldChuYW1lLCBkZWNvZGVkKTtcbiAgICAgICAgfSBjYXRjaCB7XG4gICAgICAgICAgLy8gSWdub3JlIGluZGl2aWR1YWwgYXVkaW8gZGVjb2RlIGZhaWx1cmVcbiAgICAgICAgfVxuICAgICAgfSlcbiAgICApO1xuICB9XG5cbiAgcHVibGljIHRvZ2dsZU11dGUoKTogYm9vbGVhbiB7XG4gICAgdGhpcy5tdXRlZCA9ICF0aGlzLm11dGVkO1xuICAgIHNhZmVTYXZlU2V0dGluZygncGFyYW1hcGFkaGFtX211dGVkJywgdGhpcy5tdXRlZCA/ICcxJyA6ICcwJyk7XG4gICAgaWYgKHRoaXMuYmdtRWwpIHtcbiAgICAgIGlmICh0aGlzLm11dGVkKSB7XG4gICAgICAgIHRoaXMuYmdtRWwucGF1c2UoKTtcbiAgICAgIH0gZWxzZSBpZiAodGhpcy51bmxvY2tlZCkge1xuICAgICAgICB2b2lkIHRoaXMuYmdtRWwucGxheSgpLmNhdGNoKCgpID0+IHt9KTtcbiAgICAgIH1cbiAgICB9XG4gICAgcmV0dXJuIHRoaXMubXV0ZWQ7XG4gIH1cblxuICBwdWJsaWMgcGxheShuYW1lOiBTZnhOYW1lLCB2b2x1bWUgPSAwLjc4LCBwbGF5YmFja1JhdGUgPSAxLjApOiB2b2lkIHtcbiAgICBpZiAodGhpcy5tdXRlZCB8fCAhdGhpcy51bmxvY2tlZCB8fCAhdGhpcy5jdHgpIHJldHVybjtcbiAgICBpZiAodGhpcy5jdHguc3RhdGUgPT09ICdzdXNwZW5kZWQnKSB7XG4gICAgICB2b2lkIHRoaXMuY3R4LnJlc3VtZSgpO1xuICAgIH1cbiAgICBjb25zdCBidWYgPSB0aGlzLmJ1ZmZlcnMuZ2V0KG5hbWUpO1xuICAgIGlmICghYnVmKSByZXR1cm47XG4gICAgdHJ5IHtcbiAgICAgIGNvbnN0IHNyYyA9IHRoaXMuY3R4LmNyZWF0ZUJ1ZmZlclNvdXJjZSgpO1xuICAgICAgc3JjLmJ1ZmZlciA9IGJ1ZjtcbiAgICAgIHNyYy5wbGF5YmFja1JhdGUudmFsdWUgPSBwbGF5YmFja1JhdGU7XG4gICAgICBjb25zdCBnYWluID0gdGhpcy5jdHguY3JlYXRlR2FpbigpO1xuICAgICAgZ2Fpbi5nYWluLnZhbHVlID0gdm9sdW1lO1xuICAgICAgc3JjLmNvbm5lY3QoZ2Fpbik7XG4gICAgICBnYWluLmNvbm5lY3QodGhpcy5jdHguZGVzdGluYXRpb24pO1xuICAgICAgc3JjLnN0YXJ0KDApO1xuICAgIH0gY2F0Y2gge1xuICAgICAgLy8gSWdub3JlIHBsYXliYWNrIHJhY2UgY29uZGl0aW9uc1xuICAgIH1cbiAgfVxuXG4gIC8vIC0tLS0gU3ludGhlc2lzZWQgc291bmRzIHBvcnRlZCBmcm9tIHRoZSAyRCBnYW1lIC0tLS1cblxuICAvKiogVGhlIGNvbWljYWwgXCJyb3VuZCB3YXN0ZWRcIiBzb3VuZCBmb3Iga2lkczogYSBmYWxsaW5nIHNsaWRlIHdoaXN0bGUsIHR3byBib2luZ3MgYW5kIGEgcmFzcGJlcnJ5IChhcyBpbiAyRCkuICovXG4gIHB1YmxpYyBwbGF5V2FzdGUoKTogdm9pZCB7XG4gICAgY29uc3QgYSA9IHRoaXMuc3ludGhDdHgoKTtcbiAgICBpZiAoIWEpIHJldHVybjtcbiAgICBjb25zdCB0ID0gYS5jdXJyZW50VGltZTtcbiAgICB7XG4gICAgICBjb25zdCBvID0gYS5jcmVhdGVPc2NpbGxhdG9yKCksIGduID0gYS5jcmVhdGVHYWluKCksIGxmbyA9IGEuY3JlYXRlT3NjaWxsYXRvcigpLCBsZyA9IGEuY3JlYXRlR2FpbigpO1xuICAgICAgby50eXBlID0gJ3NpbmUnO1xuICAgICAgby5mcmVxdWVuY3kuc2V0VmFsdWVBdFRpbWUoMTkwMCwgdCk7XG4gICAgICBvLmZyZXF1ZW5jeS5leHBvbmVudGlhbFJhbXBUb1ZhbHVlQXRUaW1lKDI2MCwgdCArIDAuNzUpO1xuICAgICAgbGZvLmZyZXF1ZW5jeS52YWx1ZSA9IDk7IGxnLmdhaW4udmFsdWUgPSAyNTsgbGZvLmNvbm5lY3QobGcpOyBsZy5jb25uZWN0KG8uZnJlcXVlbmN5KTtcbiAgICAgIGduLmdhaW4uc2V0VmFsdWVBdFRpbWUoMCwgdCk7IGduLmdhaW4ubGluZWFyUmFtcFRvVmFsdWVBdFRpbWUoMC4yMiwgdCArIDAuMDMpOyBnbi5nYWluLnNldFZhbHVlQXRUaW1lKDAuMjIsIHQgKyAwLjYpOyBnbi5nYWluLmV4cG9uZW50aWFsUmFtcFRvVmFsdWVBdFRpbWUoMC4wMDEsIHQgKyAwLjgpO1xuICAgICAgby5jb25uZWN0KGduKTsgZ24uY29ubmVjdChhLmRlc3RpbmF0aW9uKTsgby5zdGFydCh0KTsgby5zdG9wKHQgKyAwLjg1KTsgbGZvLnN0YXJ0KHQpOyBsZm8uc3RvcCh0ICsgMC44NSk7XG4gICAgfVxuICAgIFswLjksIDEuMTVdLmZvckVhY2goKGQsIGkpID0+IHtcbiAgICAgIGNvbnN0IG8gPSBhLmNyZWF0ZU9zY2lsbGF0b3IoKSwgZ24gPSBhLmNyZWF0ZUdhaW4oKSwgZiA9IGkgPyAzMDAgOiAzODA7XG4gICAgICBvLnR5cGUgPSAnc2luZSc7XG4gICAgICBvLmZyZXF1ZW5jeS5zZXRWYWx1ZUF0VGltZShmICogMC42LCB0ICsgZCk7IG8uZnJlcXVlbmN5LmV4cG9uZW50aWFsUmFtcFRvVmFsdWVBdFRpbWUoZiAqIDEuNiwgdCArIGQgKyAwLjA2KTsgby5mcmVxdWVuY3kuZXhwb25lbnRpYWxSYW1wVG9WYWx1ZUF0VGltZShmICogMC44LCB0ICsgZCArIDAuMjIpO1xuICAgICAgZ24uZ2Fpbi5zZXRWYWx1ZUF0VGltZSgwLjI4LCB0ICsgZCk7IGduLmdhaW4uZXhwb25lbnRpYWxSYW1wVG9WYWx1ZUF0VGltZSgwLjAwMSwgdCArIGQgKyAwLjI1KTtcbiAgICAgIG8uY29ubmVjdChnbik7IGduLmNvbm5lY3QoYS5kZXN0aW5hdGlvbik7IG8uc3RhcnQodCArIGQpOyBvLnN0b3AodCArIGQgKyAwLjMpO1xuICAgIH0pO1xuICAgIHtcbiAgICAgIGNvbnN0IGQgPSAxLjQ1LCBvID0gYS5jcmVhdGVPc2NpbGxhdG9yKCksIGxwID0gYS5jcmVhdGVCaXF1YWRGaWx0ZXIoKSwgZ24gPSBhLmNyZWF0ZUdhaW4oKSwgbGZvID0gYS5jcmVhdGVPc2NpbGxhdG9yKCksIGxnID0gYS5jcmVhdGVHYWluKCk7XG4gICAgICBvLnR5cGUgPSAnc2F3dG9vdGgnOyBvLmZyZXF1ZW5jeS52YWx1ZSA9IDk1OyBsZm8udHlwZSA9ICdzcXVhcmUnOyBsZm8uZnJlcXVlbmN5LnZhbHVlID0gMjg7IGxnLmdhaW4udmFsdWUgPSAzMDsgbGZvLmNvbm5lY3QobGcpOyBsZy5jb25uZWN0KG8uZnJlcXVlbmN5KTtcbiAgICAgIGxwLnR5cGUgPSAnbG93cGFzcyc7IGxwLmZyZXF1ZW5jeS52YWx1ZSA9IDkwMDtcbiAgICAgIGduLmdhaW4uc2V0VmFsdWVBdFRpbWUoMCwgdCArIGQpOyBnbi5nYWluLmxpbmVhclJhbXBUb1ZhbHVlQXRUaW1lKDAuMiwgdCArIGQgKyAwLjAzKTsgZ24uZ2Fpbi5leHBvbmVudGlhbFJhbXBUb1ZhbHVlQXRUaW1lKDAuMDAxLCB0ICsgZCArIDAuNSk7XG4gICAgICBvLmNvbm5lY3QobHApOyBscC5jb25uZWN0KGduKTsgZ24uY29ubmVjdChhLmRlc3RpbmF0aW9uKTsgby5zdGFydCh0ICsgZCk7IG8uc3RvcCh0ICsgZCArIDAuNTUpOyBsZm8uc3RhcnQodCArIGQpOyBsZm8uc3RvcCh0ICsgZCArIDAuNTUpO1xuICAgIH1cbiAgfVxuXG4gIC8qKiBBIHNob3J0IGJyYXNzIGNsaW5rIHdoZW4gYSBjb2luIGVudGVycyB0aGUgYm9hcmQgd2l0aCBhIDEgKERoYXlhbSkuICovXG4gIHB1YmxpYyBwbGF5RW50ZXIoKTogdm9pZCB7XG4gICAgY29uc3QgYSA9IHRoaXMuc3ludGhDdHgoKTtcbiAgICBpZiAoIWEpIHJldHVybjtcbiAgICBjb25zdCB0ID0gYS5jdXJyZW50VGltZTtcbiAgICBbWzAsIDE3MDAsIDAuOV0sIFswLjEyLCAyMzAwLCAwLjddXS5mb3JFYWNoKChbZHQsIGJhc2UsIGFtcF0pID0+IHtcbiAgICAgIGNvbnN0IG91dCA9IGEuY3JlYXRlR2FpbigpOyBvdXQuZ2Fpbi52YWx1ZSA9IDAuMjIgKiBhbXA7IG91dC5jb25uZWN0KGEuZGVzdGluYXRpb24pO1xuICAgICAgWzEsIDIuNDEsIDMuOTgsIDUuODVdLmZvckVhY2goKHIsIGkpID0+IHtcbiAgICAgICAgY29uc3QgbyA9IGEuY3JlYXRlT3NjaWxsYXRvcigpLCBnbiA9IGEuY3JlYXRlR2FpbigpLCBkID0gMC41IC0gaSAqIDAuMDg7XG4gICAgICAgIG8udHlwZSA9ICdzaW5lJzsgby5mcmVxdWVuY3kudmFsdWUgPSBiYXNlICogcjtcbiAgICAgICAgZ24uZ2Fpbi5zZXRWYWx1ZUF0VGltZSgwLCB0ICsgZHQpOyBnbi5nYWluLmxpbmVhclJhbXBUb1ZhbHVlQXRUaW1lKDEgLyAoaSArIDEuMiksIHQgKyBkdCArIDAuMDAyKTsgZ24uZ2Fpbi5leHBvbmVudGlhbFJhbXBUb1ZhbHVlQXRUaW1lKDAuMDAwOCwgdCArIGR0ICsgZCk7XG4gICAgICAgIG8uY29ubmVjdChnbik7IGduLmNvbm5lY3Qob3V0KTsgby5zdGFydCh0ICsgZHQpOyBvLnN0b3AodCArIGR0ICsgZCArIDAuMDUpO1xuICAgICAgfSk7XG4gICAgfSk7XG4gIH1cblxuICBwcml2YXRlIHN5bnRoQ3R4KCk6IEF1ZGlvQ29udGV4dCB8IG51bGwge1xuICAgIGlmICh0aGlzLm11dGVkIHx8ICF0aGlzLnVubG9ja2VkIHx8ICF0aGlzLmN0eCkgcmV0dXJuIG51bGw7XG4gICAgaWYgKHRoaXMuY3R4LnN0YXRlID09PSAnc3VzcGVuZGVkJykgdm9pZCB0aGlzLmN0eC5yZXN1bWUoKTtcbiAgICByZXR1cm4gdGhpcy5jdHg7XG4gIH1cbn1cbiIsICJpbXBvcnQgKiBhcyBUSFJFRSBmcm9tICd0aHJlZSc7XG5pbXBvcnQgeyBMYWRkZXJEZWYsIFBsYXllclBhbGV0dGUsIFNuYWtlRGVmIH0gZnJvbSAnLi90eXBlcyc7XG5cbi8vIEV4YWN0IGJvYXJkIHRleHR1cmUgZGltZW5zaW9uczogMTE2MiB4IDEzNTMgcHhcbmV4cG9ydCBjb25zdCBCT0FSRF9JTUdfVyA9IDExNjI7XG5leHBvcnQgY29uc3QgQk9BUkRfSU1HX0ggPSAxMzUzO1xuXG4vLyBXb3JsZCBkaW1lbnNpb25zIG9mIHRoZSBib2FyZCBhcnR3b3JrIHBsYW5lIChoZWlnaHQgPSAxNC4wIHVuaXRzLCB3aWR0aCBwcm9wb3J0aW9uYWwpXG5leHBvcnQgY29uc3QgQk9BUkRfV09STERfSCA9IDE0LjA7XG5leHBvcnQgY29uc3QgQk9BUkRfV09STERfVyA9IEJPQVJEX1dPUkxEX0ggKiAoQk9BUkRfSU1HX1cgLyBCT0FSRF9JTUdfSCk7IC8vIH4xMi4wMjQgdW5pdHNcbmV4cG9ydCBjb25zdCBCT0FSRF9TVVJGQUNFX1kgPSAwLjI0OyAvLyBUb3Agc3VyZmFjZSBoZWlnaHQgb2YgdGhlIHdvb2RlbiBib2FyZFxuXG4vLyBQaXhlbC1leGFjdCBncmlkIGxpbmUgY29vcmRpbmF0ZXMgbWVhc3VyZWQgZnJvbSBhc3NldHMvdGV4dHVyZXMvYm9hcmQucG5nXG4vLyAxMiB2ZXJ0aWNhbCBsaW5lcyAtPiAxMSBjb2x1bW5zICgwLi4xMCBsZWZ0IHRvIHJpZ2h0KVxuY29uc3QgWF9MSU5FUyA9IFsxOC4wLCAxMTkuNSwgMjIxLjUsIDMyMy41LCA0MjMuNSwgNTI1LjAsIDYzMC4wLCA3MzMuMCwgODM0LjUsIDkzOC41LCAxMDQyLjUsIDExNDQuNV07XG4vLyAxMyBob3Jpem9udGFsIGxpbmVzIC0+IDEyIHJvd3MgKDAuLjExIHRvcCB0byBib3R0b20pXG5jb25zdCBZX0xJTkVTID0gWzE4OS41LCAyNjkuMCwgMzY5LjUsIDQ2Mi4wLCA1NTguNSwgNjUyLjAsIDc0NC4wLCA4MzQuMCwgOTIxLjUsIDEwMDkuMCwgMTA5Ni4wLCAxMTg1LjAsIDEyNjkuMF07XG5cbi8vIFRoZSAxMCBwYXducyBvZiB0aGUgMkQgZ2FtZSwgc2FtZSBpZHMgc28gc2F2ZWQgZ2FtZXMgYW5kIHJlY29yZGluZ3MgbG9hZCBpbiBib3RoIGdhbWVzLlxuLy8gRGVmYXVsdCBvcmRlcjogUmVkLCBCbHVlLCBHcmVlbiwgQW1iZXIsIERpYW1vbmQsIFBlYXJsLCBCbGFjaywgVmlvbGV0LCBQaW5rLCBMYXZlbmRlci5cbmV4cG9ydCBjb25zdCBQTEFZRVJfUEFMRVRURVM6IFBsYXllclBhbGV0dGVbXSA9IFtcbiAgeyBpZDogJ3JlZCcsIG5hbWU6ICdSZWQnLCBoZXg6ICcjZDkyYjNhJywgZW1pc3NpdmVIZXg6ICcjNWEwYzE0JywgdmVsdmV0SGV4OiAnIzdkMTgyNCcsIGNzc0NvbG9yOiAnI2Q5MmIzYScgfSxcbiAgeyBpZDogJ2JsdWUnLCBuYW1lOiAnQmx1ZScsIGhleDogJyMxZTY0ZTYnLCBlbWlzc2l2ZUhleDogJyMwYTI0NjgnLCB2ZWx2ZXRIZXg6ICcjMGUyZDhhJywgY3NzQ29sb3I6ICcjMjU3MGY1JyB9LFxuICB7IGlkOiAnZ3JlZW4nLCBuYW1lOiAnR3JlZW4nLCBoZXg6ICcjMWVhODRjJywgZW1pc3NpdmVIZXg6ICcjMGE0NDFlJywgdmVsdmV0SGV4OiAnIzEyNWUyZScsIGNzc0NvbG9yOiAnIzI0YjU1NicgfSxcbiAgeyBpZDogJ2hvbmV5JywgbmFtZTogJ0FtYmVyJywgaGV4OiAnI2U2OTExOCcsIGVtaXNzaXZlSGV4OiAnIzVjMzMwNScsIHZlbHZldEhleDogJyM3YTQ1MDgnLCBjc3NDb2xvcjogJyNlYjk5MjEnIH0sXG4gIHsgaWQ6ICdkaWFtb25kJywgbmFtZTogJ0RpYW1vbmQnLCBoZXg6ICcjZDZmMGZiJywgZW1pc3NpdmVIZXg6ICcjM2Q1YTY2JywgdmVsdmV0SGV4OiAnIzJkNWY3MycsIGNzc0NvbG9yOiAnI2NmZWVmYicgfSxcbiAgeyBpZDogJ3BlYXJsJywgbmFtZTogJ1BlYXJsJywgaGV4OiAnI2U2ZTBkMicsIGVtaXNzaXZlSGV4OiAnIzUyNGIzZCcsIHZlbHZldEhleDogJyMyYzRmNTknLCBjc3NDb2xvcjogJyNlOGUyZDUnIH0sXG4gIHsgaWQ6ICdibGFjaycsIG5hbWU6ICdCbGFjaycsIGhleDogJyMxYzFjMjInLCBlbWlzc2l2ZUhleDogJyMwODA4MGMnLCB2ZWx2ZXRIZXg6ICcjMmEyYTMwJywgY3NzQ29sb3I6ICcjMjYyNjJjJyB9LFxuICB7IGlkOiAndmlvbGV0JywgbmFtZTogJ1Zpb2xldCcsIGhleDogJyM4YjQ2ZDknLCBlbWlzc2l2ZUhleDogJyMzNTEyNjMnLCB2ZWx2ZXRIZXg6ICcjNTYyMThhJywgY3NzQ29sb3I6ICcjOTg1NGU2JyB9LFxuICB7IGlkOiAncGluaycsIG5hbWU6ICdQaW5rJywgaGV4OiAnI2UwNDc5YScsIGVtaXNzaXZlSGV4OiAnIzVjMGYzOCcsIHZlbHZldEhleDogJyM4YTFmNTUnLCBjc3NDb2xvcjogJyNlYzVhYTgnIH0sXG4gIHsgaWQ6ICdsYXZlbmRlcicsIG5hbWU6ICdMYXZlbmRlcicsIGhleDogJyNiODliZTgnLCBlbWlzc2l2ZUhleDogJyM0NjM1NmEnLCB2ZWx2ZXRIZXg6ICcjNWI0Njg1JywgY3NzQ29sb3I6ICcjYzJhOGYwJyB9LFxuXTtcbmV4cG9ydCBjb25zdCBQQUxFVFRFX0JZX0lEID0gbmV3IE1hcDxzdHJpbmcsIFBsYXllclBhbGV0dGU+KFBMQVlFUl9QQUxFVFRFUy5tYXAoKHApID0+IFtwLmlkLCBwXSkpO1xuXG4vKipcbiAqIEV4YWN0IDEzIFNuYWtlcyAoaGVhZCAtPiB0YWlsKSBmcm9tIFBhcmFtYXBhZGhhbSBydWxlcyAocF8wMy5wbmcpXG4gKiBJbnRlcm1lZGlhdGUgdmlhU3F1YXJlcyBjdXJ2ZSBlYWNoIDNEIHNlcnBlbnQgZ3JhY2VmdWxseSBhbG9uZyB0aGUgcGFpbnRlZCBib2FyZCBhcnR3b3JrLlxuICovXG5leHBvcnQgY29uc3QgU05BS0VTOiBTbmFrZURlZltdID0gW1xuICB7IGlkOiAnc18xN182JywgaGVhZDogMTcsIHRhaWw6IDYsIGNvbG9yUHJpbWFyeTogMHgyZjdkNGQsIGNvbG9yU2Vjb25kYXJ5OiAweGQ5Yjg0YSwgYmVsbHlDb2xvcjogMHhlOGQ5OWIsIGhvb2RlZDogZmFsc2UgfSxcbiAgeyBpZDogJ3NfMjZfMycsIGhlYWQ6IDI2LCB0YWlsOiAzLCBjb2xvclByaW1hcnk6IDB4M2I3YTU3LCBjb2xvclNlY29uZGFyeTogMHhlM2MyNWIsIGJlbGx5Q29sb3I6IDB4ZWFkYzllLCBob29kZWQ6IGZhbHNlLCB2aWFTcXVhcmVzOiBbMjBdIH0sXG4gIHsgaWQ6ICdzXzQzXzIxJywgaGVhZDogNDMsIHRhaWw6IDIxLCBjb2xvclByaW1hcnk6IDB4MmQ2YjRmLCBjb2xvclNlY29uZGFyeTogMHhkNGFkNDIsIGJlbGx5Q29sb3I6IDB4ZThkNjlhLCBob29kZWQ6IGZhbHNlLCB2aWFTcXVhcmVzOiBbMjRdIH0sXG4gIHsgaWQ6ICdzXzQ3XzI1JywgaGVhZDogNDcsIHRhaWw6IDI1LCBjb2xvclByaW1hcnk6IDB4M2M4MjU4LCBjb2xvclNlY29uZGFyeTogMHhkZWI5NGUsIGJlbGx5Q29sb3I6IDB4ZWFkY2EyLCBob29kZWQ6IGZhbHNlLCB2aWFTcXVhcmVzOiBbNDJdIH0sXG4gIHsgaWQ6ICdzXzU1XzMzJywgaGVhZDogNTUsIHRhaWw6IDMzLCBjb2xvclByaW1hcnk6IDB4MmU2ZTQ4LCBjb2xvclNlY29uZGFyeTogMHhkOWI0NGEsIGJlbGx5Q29sb3I6IDB4ZTNkNDk0LCBob29kZWQ6IGZhbHNlLCB2aWFTcXVhcmVzOiBbMzRdIH0sXG4gIHsgaWQ6ICdzXzU5XzgnLCBoZWFkOiA1OSwgdGFpbDogOCwgY29sb3JQcmltYXJ5OiAweDhmNGUyMiwgY29sb3JTZWNvbmRhcnk6IDB4ZThiZTVhLCBiZWxseUNvbG9yOiAweGYyZGZhOCwgaG9vZGVkOiB0cnVlLCB2aWFTcXVhcmVzOiBbNTMsIDM2LCAxNF0gfSxcbiAgeyBpZDogJ3NfNzVfMTAnLCBoZWFkOiA3NSwgdGFpbDogMTAsIGNvbG9yUHJpbWFyeTogMHg5YzU1MjQsIGNvbG9yU2Vjb25kYXJ5OiAweGVkYzM1YywgYmVsbHlDb2xvcjogMHhmNWUyYWIsIGhvb2RlZDogdHJ1ZSwgdmlhU3F1YXJlczogWzU3LCAzNSwgMTNdIH0sXG4gIHsgaWQ6ICdzXzk3XzczJywgaGVhZDogOTcsIHRhaWw6IDczLCBjb2xvclByaW1hcnk6IDB4NDU3ZDQ3LCBjb2xvclNlY29uZGFyeTogMHhlMGJkNTMsIGJlbGx5Q29sb3I6IDB4ZWJkYmEyLCBob29kZWQ6IGZhbHNlLCB2aWFTcXVhcmVzOiBbODBdIH0sXG4gIHsgaWQ6ICdzXzEwNl8xJywgaGVhZDogMTA2LCB0YWlsOiAxLCBjb2xvclByaW1hcnk6IDB4YTg0ZDIyLCBjb2xvclNlY29uZGFyeTogMHhmMGMyNTQsIGJlbGx5Q29sb3I6IDB4ZjdlM2FjLCBob29kZWQ6IHRydWUsIHZpYVNxdWFyZXM6IFs5MiwgODYsIDY4LCA2NywgNDUsIDIyXSB9LFxuICB7IGlkOiAnc18xMTFfODgnLCBoZWFkOiAxMTEsIHRhaWw6IDg4LCBjb2xvclByaW1hcnk6IDB4Mzg3ODRlLCBjb2xvclNlY29uZGFyeTogMHhkZWMwNTQsIGJlbGx5Q29sb3I6IDB4ZWJkY2EwLCBob29kZWQ6IGZhbHNlLCB2aWFTcXVhcmVzOiBbMTEwXSB9LFxuICB7IGlkOiAnc18xMTNfMTA5JywgaGVhZDogMTEzLCB0YWlsOiAxMDksIGNvbG9yUHJpbWFyeTogMHg1YzdjMzIsIGNvbG9yU2Vjb25kYXJ5OiAweGU1YzM1MiwgYmVsbHlDb2xvcjogMHhlZGUwYTYsIGhvb2RlZDogZmFsc2UgfSxcbiAgeyBpZDogJ3NfMTE5Xzk1JywgaGVhZDogMTE5LCB0YWlsOiA5NSwgY29sb3JQcmltYXJ5OiAweDMyN2E1MiwgY29sb3JTZWNvbmRhcnk6IDB4ZDliZTUyLCBiZWxseUNvbG9yOiAweGU4ZGE5ZSwgaG9vZGVkOiBmYWxzZSwgdmlhU3F1YXJlczogWzEwM10gfSxcbiAgeyBpZDogJ3NfMTIxXzEwMCcsIGhlYWQ6IDEyMSwgdGFpbDogMTAwLCBjb2xvclByaW1hcnk6IDB4NDI3NTQ1LCBjb2xvclNlY29uZGFyeTogMHhkOWI4NGEsIGJlbGx5Q29sb3I6IDB4ZThkNzliLCBob29kZWQ6IGZhbHNlIH0sXG5dO1xuXG4vKipcbiAqIEV4YWN0IDEwIExhZGRlcnMgKGZvb3QgLT4gdG9wKSBmcm9tIFBhcmFtYXBhZGhhbSBydWxlcyAocF8wMy5wbmcpXG4gKi9cbmV4cG9ydCBjb25zdCBMQURERVJTOiBMYWRkZXJEZWZbXSA9IFtcbiAgeyBpZDogJ2xfMTZfMjgnLCBmb290OiAxNiwgdG9wOiAyOCB9LFxuICB7IGlkOiAnbF8xOV8zOScsIGZvb3Q6IDE5LCB0b3A6IDM5IH0sXG4gIHsgaWQ6ICdsXzMwXzUwJywgZm9vdDogMzAsIHRvcDogNTAgfSxcbiAgeyBpZDogJ2xfNDFfNjEnLCBmb290OiA0MSwgdG9wOiA2MSB9LFxuICB7IGlkOiAnbF81Ml83MicsIGZvb3Q6IDUyLCB0b3A6IDcyIH0sXG4gIHsgaWQ6ICdsXzYzXzgzJywgZm9vdDogNjMsIHRvcDogODMgfSxcbiAgeyBpZDogJ2xfNjVfMTA1JywgZm9vdDogNjUsIHRvcDogMTA1IH0sXG4gIHsgaWQ6ICdsXzc0Xzk0JywgZm9vdDogNzQsIHRvcDogOTQgfSxcbiAgeyBpZDogJ2xfNzlfMTE3JywgZm9vdDogNzksIHRvcDogMTE3IH0sXG4gIHsgaWQ6ICdsXzg3XzExNScsIGZvb3Q6IDg3LCB0b3A6IDExNSB9LFxuXTtcblxuZXhwb3J0IGNvbnN0IFNOQUtFX0JZX0hFQUQgPSBuZXcgTWFwPG51bWJlciwgU25ha2VEZWY+KFNOQUtFUy5tYXAoKHMpID0+IFtzLmhlYWQsIHNdKSk7XG5leHBvcnQgY29uc3QgTEFEREVSX0JZX0ZPT1QgPSBuZXcgTWFwPG51bWJlciwgTGFkZGVyRGVmPihMQURERVJTLm1hcCgobCkgPT4gW2wuZm9vdCwgbF0pKTtcblxuLyoqXG4gKiBDb252ZXJ0IHNxdWFyZSAxLi4xMzIgdG8gaXRzIGV4YWN0IDNEIHdvcmxkIGNlbnRlciBvbiB0aGUgYm9hcmQgdG9wIHN1cmZhY2UuXG4gKiBVc2VzIHNlcnBlbnRpbmUgKGJvdXN0cm9waGVkb24pIDExeDEyIGxheW91dCBtYXRjaGluZyBib2FyZC5wbmcuXG4gKi9cbmV4cG9ydCBmdW5jdGlvbiBnZXRTcXVhcmVXb3JsZFBvcyhzcXVhcmU6IG51bWJlciwgeU9mZnNldCA9IDApOiBUSFJFRS5WZWN0b3IzIHtcbiAgY29uc3QgY2xhbXBlZCA9IE1hdGgubWF4KDEsIE1hdGgubWluKDEzMiwgTWF0aC5yb3VuZChzcXVhcmUpKSk7XG4gIGNvbnN0IHJvd0Zyb21Cb3R0b20gPSBNYXRoLmZsb29yKChjbGFtcGVkIC0gMSkgLyAxMSk7IC8vIDAuLjExXG4gIGNvbnN0IGNvbEluUm93ID0gKGNsYW1wZWQgLSAxKSAlIDExOyAvLyAwLi4xMFxuICBjb25zdCBjb2wgPSByb3dGcm9tQm90dG9tICUgMiA9PT0gMCA/IGNvbEluUm93IDogMTAgLSBjb2xJblJvdztcbiAgY29uc3Qgcm93RnJvbVRvcCA9IDExIC0gcm93RnJvbUJvdHRvbTsgLy8gMC4uMTFcblxuICBjb25zdCBweENlbnRlciA9IChYX0xJTkVTW2NvbF0gKyBYX0xJTkVTW2NvbCArIDFdKSAqIDAuNTtcbiAgY29uc3QgcHlDZW50ZXIgPSAoWV9MSU5FU1tyb3dGcm9tVG9wXSArIFlfTElORVNbcm93RnJvbVRvcCArIDFdKSAqIDAuNTtcblxuICBjb25zdCB1ID0gcHhDZW50ZXIgLyBCT0FSRF9JTUdfVzsgLy8gMCAobGVmdCkgLT4gMSAocmlnaHQpXG4gIGNvbnN0IHYgPSBweUNlbnRlciAvIEJPQVJEX0lNR19IOyAvLyAwICh0b3ApIC0+IDEgKGJvdHRvbSlcblxuICBjb25zdCB3b3JsZFggPSAodSAtIDAuNSkgKiBCT0FSRF9XT1JMRF9XO1xuICBjb25zdCB3b3JsZFogPSAodiAtIDAuNSkgKiBCT0FSRF9XT1JMRF9IO1xuXG4gIHJldHVybiBuZXcgVEhSRUUuVmVjdG9yMyh3b3JsZFgsIEJPQVJEX1NVUkZBQ0VfWSArIHlPZmZzZXQsIHdvcmxkWik7XG59XG5cbi8qKlxuICogV2FpdGluZyBwb3NpdGlvbiBvZmYgdGhlIGJvdHRvbS1sZWZ0IGVkZ2Ugb2YgdGhlIGJvYXJkIGZvciBjb2lucyBub3QgeWV0IGVudGVyZWQgKHNxdWFyZSA9PT0gMCkuXG4gKi9cbmV4cG9ydCBmdW5jdGlvbiBnZXRXYWl0aW5nV29ybGRQb3MocGxheWVySW5kZXg6IG51bWJlciwgdG90YWxQbGF5ZXJzOiBudW1iZXIpOiBUSFJFRS5WZWN0b3IzIHtcbiAgY29uc3Qgc3ByZWFkID0gTWF0aC5taW4odG90YWxQbGF5ZXJzLCA3KTtcbiAgY29uc3Qgc3BhY2luZyA9IDAuODI7XG4gIGNvbnN0IHN0YXJ0WCA9IC0oKHNwcmVhZCAtIDEpICogc3BhY2luZykgKiAwLjUgLSAxLjY7XG4gIGNvbnN0IHggPSBzdGFydFggKyBwbGF5ZXJJbmRleCAqIHNwYWNpbmc7XG4gIGNvbnN0IHogPSBCT0FSRF9XT1JMRF9IICogMC41ICsgMC43MjtcbiAgcmV0dXJuIG5ldyBUSFJFRS5WZWN0b3IzKHgsIEJPQVJEX1NVUkZBQ0VfWSAtIDAuMTQsIHopO1xufVxuXG4vKipcbiAqIE5lYXQgY2lyY3VsYXIgb2Zmc2V0IHdoZW4gbXVsdGlwbGUgY29pbnMgc2hhcmUgdGhlIHNhbWUgc3F1YXJlLlxuICovXG5leHBvcnQgZnVuY3Rpb24gZ2V0TXVsdGlDb2luT2Zmc2V0KHNsb3RJbmRleDogbnVtYmVyLCBzbG90Q291bnQ6IG51bWJlcik6IFRIUkVFLlZlY3RvcjMge1xuICBpZiAoc2xvdENvdW50IDw9IDEpIHJldHVybiBuZXcgVEhSRUUuVmVjdG9yMygwLCAwLCAwKTtcbiAgY29uc3QgcmFkaXVzID0gc2xvdENvdW50ID09PSAyID8gMC4yMSA6IHNsb3RDb3VudCA8PSA0ID8gMC4yNSA6IDAuMjg7XG4gIGNvbnN0IGFuZ2xlID0gKHNsb3RJbmRleCAvIHNsb3RDb3VudCkgKiBNYXRoLlBJICogMiArIE1hdGguUEkgKiAwLjI1O1xuICByZXR1cm4gbmV3IFRIUkVFLlZlY3RvcjMoTWF0aC5jb3MoYW5nbGUpICogcmFkaXVzLCAwLCBNYXRoLnNpbihhbmdsZSkgKiByYWRpdXMpO1xufVxuIiwgImltcG9ydCAqIGFzIFRIUkVFIGZyb20gJ3RocmVlJztcbmltcG9ydCB7IE9yYml0Q29udHJvbHMgfSBmcm9tICd0aHJlZS9hZGRvbnMvY29udHJvbHMvT3JiaXRDb250cm9scy5qcyc7XG5pbXBvcnQgeyBCT0FSRF9TVVJGQUNFX1ksIEJPQVJEX1dPUkxEX0gsIEJPQVJEX1dPUkxEX1cgfSBmcm9tICcuLi9ib2FyZERhdGEnO1xuaW1wb3J0IHsgQ29pbnMzRE1hbmFnZXIgfSBmcm9tICcuL0NvaW5zM0QnO1xuaW1wb3J0IHsgTGFkZGVyczNETWFuYWdlciB9IGZyb20gJy4vTGFkZGVyczNEJztcbmltcG9ydCB7IFNuYWtlczNETWFuYWdlciB9IGZyb20gJy4vU25ha2VzM0QnO1xuXG5leHBvcnQgY2xhc3MgQm9hcmRTY2VuZSB7XG4gIHB1YmxpYyByZWFkb25seSByZW5kZXJlcjogVEhSRUUuV2ViR0xSZW5kZXJlcjtcbiAgcHVibGljIHJlYWRvbmx5IHNjZW5lOiBUSFJFRS5TY2VuZTtcbiAgcHVibGljIHJlYWRvbmx5IGNhbWVyYTogVEhSRUUuUGVyc3BlY3RpdmVDYW1lcmE7XG4gIHB1YmxpYyByZWFkb25seSBjb250cm9sczogT3JiaXRDb250cm9scztcblxuICBwdWJsaWMgcmVhZG9ubHkgc25ha2VzOiBTbmFrZXMzRE1hbmFnZXI7XG4gIHB1YmxpYyByZWFkb25seSBsYWRkZXJzOiBMYWRkZXJzM0RNYW5hZ2VyO1xuICBwdWJsaWMgcmVhZG9ubHkgY29pbnM6IENvaW5zM0RNYW5hZ2VyO1xuXG4gIHByaXZhdGUgY2FudmFzOiBIVE1MQ2FudmFzRWxlbWVudDtcbiAgcHJpdmF0ZSBkaXlhTGlnaHRzOiBUSFJFRS5Qb2ludExpZ2h0W10gPSBbXTtcbiAgcHJpdmF0ZSBjb25mZXR0aUdyb3VwOiBUSFJFRS5Hcm91cCB8IG51bGwgPSBudWxsO1xuICBwcml2YXRlIGNvbmZldHRpVmVsb2NpdGllczogVEhSRUUuVmVjdG9yM1tdID0gW107XG4gIHByaXZhdGUgZWxhcHNlZCA9IDA7XG5cbiAgcHJpdmF0ZSBmb2xsb3dPbiA9IGZhbHNlO1xuICBwcml2YXRlIGZvbGxvd0ZvY3VzOiBUSFJFRS5WZWN0b3IzIHwgbnVsbCA9IG51bGw7XG4gIHByaXZhdGUgZGVmYXVsdENhbVBvcyA9IG5ldyBUSFJFRS5WZWN0b3IzKDAsIDE1LjYsIDguOCk7XG4gIHByaXZhdGUgZGVmYXVsdFRhcmdldCA9IG5ldyBUSFJFRS5WZWN0b3IzKDAsIDAuMiwgMC4zNSk7XG5cbiAgY29uc3RydWN0b3IoY2FudmFzOiBIVE1MQ2FudmFzRWxlbWVudCkge1xuICAgIHRoaXMuY2FudmFzID0gY2FudmFzO1xuXG4gICAgdGhpcy5yZW5kZXJlciA9IG5ldyBUSFJFRS5XZWJHTFJlbmRlcmVyKHtcbiAgICAgIGNhbnZhcyxcbiAgICAgIGFudGlhbGlhczogdHJ1ZSxcbiAgICAgIHBvd2VyUHJlZmVyZW5jZTogJ2hpZ2gtcGVyZm9ybWFuY2UnLFxuICAgIH0pO1xuICAgIHRoaXMucmVuZGVyZXIuc2V0UGl4ZWxSYXRpbyhNYXRoLm1pbih3aW5kb3cuZGV2aWNlUGl4ZWxSYXRpbyB8fCAxLCAyKSk7XG4gICAgdGhpcy5yZW5kZXJlci5vdXRwdXRDb2xvclNwYWNlID0gVEhSRUUuU1JHQkNvbG9yU3BhY2U7XG4gICAgdGhpcy5yZW5kZXJlci50b25lTWFwcGluZyA9IFRIUkVFLkFDRVNGaWxtaWNUb25lTWFwcGluZztcbiAgICB0aGlzLnJlbmRlcmVyLnRvbmVNYXBwaW5nRXhwb3N1cmUgPSAxLjEyO1xuICAgIHRoaXMucmVuZGVyZXIuc2hhZG93TWFwLmVuYWJsZWQgPSB0cnVlO1xuICAgIHRoaXMucmVuZGVyZXIuc2hhZG93TWFwLnR5cGUgPSBUSFJFRS5QQ0ZTaGFkb3dNYXA7XG5cbiAgICB0aGlzLnNjZW5lID0gbmV3IFRIUkVFLlNjZW5lKCk7XG4gICAgdGhpcy5zY2VuZS5iYWNrZ3JvdW5kID0gbmV3IFRIUkVFLkNvbG9yKDB4MjExMTA4KTtcbiAgICB0aGlzLnNjZW5lLmZvZyA9IG5ldyBUSFJFRS5Gb2dFeHAyKDB4MjExMTA4LCAwLjAxNSk7XG5cbiAgICB0aGlzLmNhbWVyYSA9IG5ldyBUSFJFRS5QZXJzcGVjdGl2ZUNhbWVyYSg0MCwgMS4zMywgMC4yLCAxMDApO1xuICAgIHRoaXMuY2FtZXJhLnBvc2l0aW9uLmNvcHkodGhpcy5kZWZhdWx0Q2FtUG9zKTtcblxuICAgIHRoaXMuY29udHJvbHMgPSBuZXcgT3JiaXRDb250cm9scyh0aGlzLmNhbWVyYSwgY2FudmFzKTtcbiAgICB0aGlzLmNvbnRyb2xzLmVuYWJsZURhbXBpbmcgPSB0cnVlO1xuICAgIHRoaXMuY29udHJvbHMuZGFtcGluZ0ZhY3RvciA9IDAuMDg7XG4gICAgdGhpcy5jb250cm9scy50YXJnZXQuY29weSh0aGlzLmRlZmF1bHRUYXJnZXQpO1xuICAgIHRoaXMuY29udHJvbHMubWluRGlzdGFuY2UgPSA4LjA7XG4gICAgdGhpcy5jb250cm9scy5tYXhEaXN0YW5jZSA9IDI2LjA7XG4gICAgdGhpcy5jb250cm9scy5taW5Qb2xhckFuZ2xlID0gMC4wODtcbiAgICB0aGlzLmNvbnRyb2xzLm1heFBvbGFyQW5nbGUgPSAxLjA4O1xuICAgIHRoaXMuY29udHJvbHMucGFuU3BlZWQgPSAwLjc7XG5cbiAgICB0aGlzLnNldHVwTGlnaHRpbmcoKTtcbiAgICB0aGlzLmJ1aWxkVGFibGVBbmRCb2FyZCgpO1xuXG4gICAgdGhpcy5sYWRkZXJzID0gbmV3IExhZGRlcnMzRE1hbmFnZXIoKTtcbiAgICB0aGlzLnNuYWtlcyA9IG5ldyBTbmFrZXMzRE1hbmFnZXIoKTtcbiAgICB0aGlzLmNvaW5zID0gbmV3IENvaW5zM0RNYW5hZ2VyKCk7XG5cbiAgICB0aGlzLnNjZW5lLmFkZCh0aGlzLmxhZGRlcnMuZ3JvdXApO1xuICAgIHRoaXMuc2NlbmUuYWRkKHRoaXMuc25ha2VzLmdyb3VwKTtcbiAgICB0aGlzLnNjZW5lLmFkZCh0aGlzLmNvaW5zLmdyb3VwKTtcblxuICAgIGNhbnZhcy5hZGRFdmVudExpc3RlbmVyKCd3ZWJnbGNvbnRleHRsb3N0JywgKGUpID0+IGUucHJldmVudERlZmF1bHQoKSk7XG4gICAgdGhpcy5yZXNpemUoKTtcbiAgICB0aGlzLnJlc2V0VmlldygpO1xuICB9XG5cbiAgcHJpdmF0ZSBzZXR1cExpZ2h0aW5nKCk6IHZvaWQge1xuICAgIGNvbnN0IGhlbWkgPSBuZXcgVEhSRUUuSGVtaXNwaGVyZUxpZ2h0KDB4ZmZmNWRlLCAweDNiMjIxMiwgMS41NSk7XG4gICAgdGhpcy5zY2VuZS5hZGQoaGVtaSk7XG5cbiAgICBjb25zdCBzdW4gPSBuZXcgVEhSRUUuRGlyZWN0aW9uYWxMaWdodCgweGZmZjBjZiwgMi4zNSk7XG4gICAgc3VuLnBvc2l0aW9uLnNldCg3LjUsIDE5LjAsIDkuNSk7XG4gICAgc3VuLmNhc3RTaGFkb3cgPSB0cnVlO1xuICAgIHN1bi5zaGFkb3cubWFwU2l6ZS5zZXQoMjA0OCwgMjA0OCk7XG4gICAgc3VuLnNoYWRvdy5jYW1lcmEubmVhciA9IDQ7XG4gICAgc3VuLnNoYWRvdy5jYW1lcmEuZmFyID0gNDI7XG4gICAgc3VuLnNoYWRvdy5jYW1lcmEubGVmdCA9IC0xMDtcbiAgICBzdW4uc2hhZG93LmNhbWVyYS5yaWdodCA9IDEwO1xuICAgIHN1bi5zaGFkb3cuY2FtZXJhLnRvcCA9IDEwO1xuICAgIHN1bi5zaGFkb3cuY2FtZXJhLmJvdHRvbSA9IC0xMDtcbiAgICBzdW4uc2hhZG93LmJpYXMgPSAtMC4wMDA1O1xuICAgIHRoaXMuc2NlbmUuYWRkKHN1bik7XG5cbiAgICBjb25zdCByaW0gPSBuZXcgVEhSRUUuRGlyZWN0aW9uYWxMaWdodCgweGZmY2I3OCwgMC43NSk7XG4gICAgcmltLnBvc2l0aW9uLnNldCgtOSwgMTAsIC0xMCk7XG4gICAgdGhpcy5zY2VuZS5hZGQocmltKTtcbiAgfVxuXG4gIHByaXZhdGUgYnVpbGRUYWJsZUFuZEJvYXJkKCk6IHZvaWQge1xuICAgIGNvbnN0IHRleExvYWRlciA9IG5ldyBUSFJFRS5UZXh0dXJlTG9hZGVyKCk7XG5cbiAgICAvLyAxLiBDYXJ2ZWQgSW5kaWFuIFJvc2V3b29kIC8gVGVhayBUYWJsZXRvcFxuICAgIGNvbnN0IHdvb2RUZXggPSB0ZXhMb2FkZXIubG9hZCgnYXNzZXRzL3RleHR1cmVzL3RhYmxlX3dvb2QucG5nJyk7XG4gICAgd29vZFRleC5jb2xvclNwYWNlID0gVEhSRUUuU1JHQkNvbG9yU3BhY2U7XG4gICAgd29vZFRleC53cmFwUyA9IFRIUkVFLlJlcGVhdFdyYXBwaW5nO1xuICAgIHdvb2RUZXgud3JhcFQgPSBUSFJFRS5SZXBlYXRXcmFwcGluZztcbiAgICB3b29kVGV4LnJlcGVhdC5zZXQoMywgMyk7XG4gICAgd29vZFRleC5hbmlzb3Ryb3B5ID0gNDtcblxuICAgIGNvbnN0IHRhYmxlR2VvID0gbmV3IFRIUkVFLlBsYW5lR2VvbWV0cnkoNTIsIDUyKTtcbiAgICBjb25zdCB0YWJsZU1hdCA9IG5ldyBUSFJFRS5NZXNoU3RhbmRhcmRNYXRlcmlhbCh7XG4gICAgICBtYXA6IHdvb2RUZXgsXG4gICAgICByb3VnaG5lc3M6IDAuNjIsXG4gICAgICBtZXRhbG5lc3M6IDAuMDgsXG4gICAgfSk7XG4gICAgY29uc3QgdGFibGUgPSBuZXcgVEhSRUUuTWVzaCh0YWJsZUdlbywgdGFibGVNYXQpO1xuICAgIHRhYmxlLnJvdGF0aW9uLnggPSAtTWF0aC5QSSAvIDI7XG4gICAgdGFibGUucG9zaXRpb24ueSA9IDA7XG4gICAgdGFibGUucmVjZWl2ZVNoYWRvdyA9IHRydWU7XG4gICAgdGhpcy5zY2VuZS5hZGQodGFibGUpO1xuXG4gICAgLy8gMi4gT3JuYXRlIDNEIFdvb2RlbiBUZW1wbGUgRnJhbWUgYXJvdW5kIHRoZSAxMzItc3F1YXJlIEJvYXJkXG4gICAgY29uc3QgZnJhbWVQYWQgPSAwLjU2O1xuICAgIGNvbnN0IGZyYW1lVyA9IEJPQVJEX1dPUkxEX1cgKyBmcmFtZVBhZCAqIDI7XG4gICAgY29uc3QgZnJhbWVIID0gQk9BUkRfV09STERfSCArIGZyYW1lUGFkICogMjtcblxuICAgIGNvbnN0IGZyYW1lTWF0ID0gbmV3IFRIUkVFLk1lc2hTdGFuZGFyZE1hdGVyaWFsKHtcbiAgICAgIGNvbG9yOiAweDQ1MjEwZSxcbiAgICAgIHJvdWdobmVzczogMC40MixcbiAgICAgIG1ldGFsbmVzczogMC4xNCxcbiAgICB9KTtcbiAgICBjb25zdCBicmFzc1RyaW1NYXQgPSBuZXcgVEhSRUUuTWVzaFN0YW5kYXJkTWF0ZXJpYWwoe1xuICAgICAgY29sb3I6IDB4ZGJhODQyLFxuICAgICAgcm91Z2huZXNzOiAwLjI4LFxuICAgICAgbWV0YWxuZXNzOiAwLjg2LFxuICAgIH0pO1xuXG4gICAgY29uc3QgYm9hcmRCYXNlID0gbmV3IFRIUkVFLk1lc2goXG4gICAgICBuZXcgVEhSRUUuQm94R2VvbWV0cnkoZnJhbWVXLCBCT0FSRF9TVVJGQUNFX1ksIGZyYW1lSCksXG4gICAgICBmcmFtZU1hdFxuICAgICk7XG4gICAgYm9hcmRCYXNlLnBvc2l0aW9uLnkgPSBCT0FSRF9TVVJGQUNFX1kgKiAwLjU7XG4gICAgYm9hcmRCYXNlLmNhc3RTaGFkb3cgPSB0cnVlO1xuICAgIGJvYXJkQmFzZS5yZWNlaXZlU2hhZG93ID0gdHJ1ZTtcbiAgICB0aGlzLnNjZW5lLmFkZChib2FyZEJhc2UpO1xuXG4gICAgLy8gUmFpc2VkIGJldmVsZWQgb3V0ZXIgYnJhc3MgdHJpbSBib3JkZXJcbiAgICBjb25zdCBib3JkZXJIID0gMC4wNztcbiAgICBjb25zdCBib3JkZXJUaGljayA9IDAuMTI7XG4gICAgY29uc3QgdG9wQmFyID0gbmV3IFRIUkVFLk1lc2gobmV3IFRIUkVFLkJveEdlb21ldHJ5KGZyYW1lVyArIDAuMDQsIGJvcmRlckgsIGJvcmRlclRoaWNrKSwgYnJhc3NUcmltTWF0KTtcbiAgICB0b3BCYXIucG9zaXRpb24uc2V0KDAsIEJPQVJEX1NVUkZBQ0VfWSArIGJvcmRlckggKiAwLjMsIC1mcmFtZUggKiAwLjUgKyBib3JkZXJUaGljayAqIDAuNSk7XG4gICAgdGhpcy5zY2VuZS5hZGQodG9wQmFyKTtcblxuICAgIGNvbnN0IGJvdEJhciA9IHRvcEJhci5jbG9uZSgpO1xuICAgIGJvdEJhci5wb3NpdGlvbi56ID0gZnJhbWVIICogMC41IC0gYm9yZGVyVGhpY2sgKiAwLjU7XG4gICAgdGhpcy5zY2VuZS5hZGQoYm90QmFyKTtcblxuICAgIGNvbnN0IGxlZnRCYXIgPSBuZXcgVEhSRUUuTWVzaChuZXcgVEhSRUUuQm94R2VvbWV0cnkoYm9yZGVyVGhpY2ssIGJvcmRlckgsIGZyYW1lSCksIGJyYXNzVHJpbU1hdCk7XG4gICAgbGVmdEJhci5wb3NpdGlvbi5zZXQoLWZyYW1lVyAqIDAuNSArIGJvcmRlclRoaWNrICogMC41LCBCT0FSRF9TVVJGQUNFX1kgKyBib3JkZXJIICogMC4zLCAwKTtcbiAgICB0aGlzLnNjZW5lLmFkZChsZWZ0QmFyKTtcblxuICAgIGNvbnN0IHJpZ2h0QmFyID0gbGVmdEJhci5jbG9uZSgpO1xuICAgIHJpZ2h0QmFyLnBvc2l0aW9uLnggPSBmcmFtZVcgKiAwLjUgLSBib3JkZXJUaGljayAqIDAuNTtcbiAgICB0aGlzLnNjZW5lLmFkZChyaWdodEJhcik7XG5cbiAgICAvLyBEZWNvcmF0aXZlIGJyYXNzIGNvcm5lciBtZWRhbGxpb25zXG4gICAgY29uc3QgY29ybmVyR2VvID0gbmV3IFRIUkVFLkN5bGluZGVyR2VvbWV0cnkoMC4yNCwgMC4yOCwgMC4xLCAxNik7XG4gICAgZm9yIChjb25zdCBzeCBvZiBbLTEsIDFdKSB7XG4gICAgICBmb3IgKGNvbnN0IHN6IG9mIFstMSwgMV0pIHtcbiAgICAgICAgY29uc3QgY29ybmVyID0gbmV3IFRIUkVFLk1lc2goY29ybmVyR2VvLCBicmFzc1RyaW1NYXQpO1xuICAgICAgICBjb3JuZXIucG9zaXRpb24uc2V0KHN4ICogKGZyYW1lVyAqIDAuNSAtIDAuMDYpLCBCT0FSRF9TVVJGQUNFX1kgKyAwLjA0LCBzeiAqIChmcmFtZUggKiAwLjUgLSAwLjA2KSk7XG4gICAgICAgIGNvcm5lci5jYXN0U2hhZG93ID0gdHJ1ZTtcbiAgICAgICAgdGhpcy5zY2VuZS5hZGQoY29ybmVyKTtcbiAgICAgIH1cbiAgICB9XG5cbiAgICAvLyAzLiBIaWdoLVJlc29sdXRpb24gVHJhZGl0aW9uYWwgUGFyYW1hcGFkaGFtIEJvYXJkIEFydHdvcmsgU3VyZmFjZVxuICAgIGNvbnN0IGJvYXJkVGV4ID0gdGV4TG9hZGVyLmxvYWQoJ2Fzc2V0cy90ZXh0dXJlcy9ib2FyZC5wbmcnKTtcbiAgICBib2FyZFRleC5jb2xvclNwYWNlID0gVEhSRUUuU1JHQkNvbG9yU3BhY2U7XG4gICAgYm9hcmRUZXguYW5pc290cm9weSA9IHRoaXMucmVuZGVyZXIuY2FwYWJpbGl0aWVzLmdldE1heEFuaXNvdHJvcHkoKTtcblxuICAgIGNvbnN0IGJvYXJkUGxhbmUgPSBuZXcgVEhSRUUuTWVzaChcbiAgICAgIG5ldyBUSFJFRS5QbGFuZUdlb21ldHJ5KEJPQVJEX1dPUkxEX1csIEJPQVJEX1dPUkxEX0gpLFxuICAgICAgbmV3IFRIUkVFLk1lc2hTdGFuZGFyZE1hdGVyaWFsKHtcbiAgICAgICAgbWFwOiBib2FyZFRleCxcbiAgICAgICAgcm91Z2huZXNzOiAwLjU1LFxuICAgICAgICBtZXRhbG5lc3M6IDAuMDQsXG4gICAgICB9KVxuICAgICk7XG4gICAgYm9hcmRQbGFuZS5yb3RhdGlvbi54ID0gLU1hdGguUEkgLyAyO1xuICAgIGJvYXJkUGxhbmUucG9zaXRpb24ueSA9IEJPQVJEX1NVUkZBQ0VfWSArIDAuMDAyO1xuICAgIGJvYXJkUGxhbmUucmVjZWl2ZVNoYWRvdyA9IHRydWU7XG4gICAgdGhpcy5zY2VuZS5hZGQoYm9hcmRQbGFuZSk7XG5cbiAgICAvLyA0LiBUd28gRmxhbmtpbmcgQnJhc3MgVGVtcGxlIERpeWEgTGFtcHMgb24gdGhlIFRhYmxldG9wIGZvciBXYXJtIEF0bW9zcGhlcmVcbiAgICB0aGlzLmJ1aWxkVGVtcGxlRGl5YSgtZnJhbWVXICogMC41IC0gMS4zNSwgLWZyYW1lSCAqIDAuMzQsIGJyYXNzVHJpbU1hdCk7XG4gICAgdGhpcy5idWlsZFRlbXBsZURpeWEoZnJhbWVXICogMC41ICsgMS4zNSwgLWZyYW1lSCAqIDAuMzQsIGJyYXNzVHJpbU1hdCk7XG4gIH1cblxuICBwcml2YXRlIGJ1aWxkVGVtcGxlRGl5YSh4OiBudW1iZXIsIHo6IG51bWJlciwgYnJhc3NNYXQ6IFRIUkVFLk1hdGVyaWFsKTogdm9pZCB7XG4gICAgY29uc3QgZyA9IG5ldyBUSFJFRS5Hcm91cCgpO1xuICAgIGcucG9zaXRpb24uc2V0KHgsIDAsIHopO1xuXG4gICAgY29uc3QgYmFzZSA9IG5ldyBUSFJFRS5NZXNoKG5ldyBUSFJFRS5DeWxpbmRlckdlb21ldHJ5KDAuMzIsIDAuNDQsIDAuMTYsIDIwKSwgYnJhc3NNYXQpO1xuICAgIGJhc2UucG9zaXRpb24ueSA9IDAuMDg7XG4gICAgYmFzZS5jYXN0U2hhZG93ID0gdHJ1ZTtcbiAgICBnLmFkZChiYXNlKTtcblxuICAgIGNvbnN0IGJvd2wgPSBuZXcgVEhSRUUuTWVzaChuZXcgVEhSRUUuQ3lsaW5kZXJHZW9tZXRyeSgwLjU0LCAwLjI4LCAwLjI0LCAyMCksIGJyYXNzTWF0KTtcbiAgICBib3dsLnBvc2l0aW9uLnkgPSAwLjI4O1xuICAgIGJvd2wuY2FzdFNoYWRvdyA9IHRydWU7XG4gICAgZy5hZGQoYm93bCk7XG5cbiAgICBjb25zdCBmbGFtZSA9IG5ldyBUSFJFRS5NZXNoKFxuICAgICAgbmV3IFRIUkVFLkNvbmVHZW9tZXRyeSgwLjExLCAwLjMyLCAxMCksXG4gICAgICBuZXcgVEhSRUUuTWVzaEJhc2ljTWF0ZXJpYWwoeyBjb2xvcjogMHhmZmQyNWEgfSlcbiAgICApO1xuICAgIGZsYW1lLnBvc2l0aW9uLnNldCgwLCAwLjUyLCAwLjE0KTtcbiAgICBnLmFkZChmbGFtZSk7XG5cbiAgICBjb25zdCBsaWdodCA9IG5ldyBUSFJFRS5Qb2ludExpZ2h0KDB4ZmZhNzNiLCA2LjUsIDkuNSwgMik7XG4gICAgbGlnaHQucG9zaXRpb24uc2V0KDAsIDAuODUsIDAuMTQpO1xuICAgIGcuYWRkKGxpZ2h0KTtcbiAgICB0aGlzLmRpeWFMaWdodHMucHVzaChsaWdodCk7XG5cbiAgICB0aGlzLnNjZW5lLmFkZChnKTtcbiAgfVxuXG4gIHB1YmxpYyB0cmlnZ2VyVmljdG9yeVBhcnRpY2xlcygpOiB2b2lkIHtcbiAgICBpZiAodGhpcy5jb25mZXR0aUdyb3VwKSB7XG4gICAgICB0aGlzLnNjZW5lLnJlbW92ZSh0aGlzLmNvbmZldHRpR3JvdXApO1xuICAgIH1cbiAgICBjb25zdCBncm91cCA9IG5ldyBUSFJFRS5Hcm91cCgpO1xuICAgIGNvbnN0IGNvbG9ycyA9IFsweGZmZDg1OSwgMHhmZjZiNGEsIDB4NmVmMDljLCAweDdhYjhmZiwgMHhmZmYzYzRdO1xuICAgIGNvbnN0IGdlbyA9IG5ldyBUSFJFRS5PY3RhaGVkcm9uR2VvbWV0cnkoMC4xMSwgMCk7XG4gICAgdGhpcy5jb25mZXR0aVZlbG9jaXRpZXMgPSBbXTtcblxuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgNjU7IGkrKykge1xuICAgICAgY29uc3QgbWF0ID0gbmV3IFRIUkVFLk1lc2hTdGFuZGFyZE1hdGVyaWFsKHtcbiAgICAgICAgY29sb3I6IGNvbG9yc1tpICUgY29sb3JzLmxlbmd0aF0sXG4gICAgICAgIGVtaXNzaXZlOiBjb2xvcnNbaSAlIGNvbG9ycy5sZW5ndGhdLFxuICAgICAgICBlbWlzc2l2ZUludGVuc2l0eTogMC40NSxcbiAgICAgICAgcm91Z2huZXNzOiAwLjI1LFxuICAgICAgICBtZXRhbG5lc3M6IDAuNixcbiAgICAgIH0pO1xuICAgICAgY29uc3QgbSA9IG5ldyBUSFJFRS5NZXNoKGdlbywgbWF0KTtcbiAgICAgIG0ucG9zaXRpb24uc2V0KFxuICAgICAgICAoTWF0aC5yYW5kb20oKSAtIDAuNSkgKiA5LjUsXG4gICAgICAgIDQuNSArIE1hdGgucmFuZG9tKCkgKiA1LjAsXG4gICAgICAgIChNYXRoLnJhbmRvbSgpIC0gMC41KSAqIDEwLjVcbiAgICAgICk7XG4gICAgICBncm91cC5hZGQobSk7XG4gICAgICB0aGlzLmNvbmZldHRpVmVsb2NpdGllcy5wdXNoKFxuICAgICAgICBuZXcgVEhSRUUuVmVjdG9yMygoTWF0aC5yYW5kb20oKSAtIDAuNSkgKiAxLjQsIC0xLjUgLSBNYXRoLnJhbmRvbSgpICogMS41LCAoTWF0aC5yYW5kb20oKSAtIDAuNSkgKiAxLjQpXG4gICAgICApO1xuICAgIH1cbiAgICB0aGlzLmNvbmZldHRpR3JvdXAgPSBncm91cDtcbiAgICB0aGlzLnNjZW5lLmFkZChncm91cCk7XG4gIH1cblxuICBwdWJsaWMgY2xlYXJWaWN0b3J5UGFydGljbGVzKCk6IHZvaWQge1xuICAgIGlmICh0aGlzLmNvbmZldHRpR3JvdXApIHtcbiAgICAgIHRoaXMuc2NlbmUucmVtb3ZlKHRoaXMuY29uZmV0dGlHcm91cCk7XG4gICAgICB0aGlzLmNvbmZldHRpR3JvdXAgPSBudWxsO1xuICAgICAgdGhpcy5jb25mZXR0aVZlbG9jaXRpZXMgPSBbXTtcbiAgICB9XG4gIH1cblxuICBwdWJsaWMgcmVzZXRWaWV3KCk6IHZvaWQge1xuICAgIGNvbnN0IGFzcGVjdCA9IHRoaXMuY2FtZXJhLmFzcGVjdCB8fCAxLjM7XG4gICAgLy8gQXV0b21hdGljYWxseSBwdWxsIGJhY2sgb24gbmFycm93ZXIgdmlld3BvcnRzIHNvIHRoZSBmdWxsIDEzMi1zcXVhcmUgYm9hcmQgJiB3YWl0aW5nIHJhaWwgZml0IGNsZWFubHlcbiAgICBjb25zdCBkaXN0U2NhbGUgPSBhc3BlY3QgPCAxLjA1ID8gMS4yNCA6IGFzcGVjdCA8IDEuMjUgPyAxLjEyIDogMS4wO1xuICAgIHRoaXMuZGVmYXVsdFRhcmdldC5zZXQoMCwgMC4yLCAwLjU1KTtcbiAgICB0aGlzLmRlZmF1bHRDYW1Qb3Muc2V0KDAsIDE3LjUgKiBkaXN0U2NhbGUsIDkuMiAqIGRpc3RTY2FsZSk7XG4gICAgdGhpcy5jYW1lcmEucG9zaXRpb24uY29weSh0aGlzLmRlZmF1bHRDYW1Qb3MpO1xuICAgIHRoaXMuY29udHJvbHMudGFyZ2V0LmNvcHkodGhpcy5kZWZhdWx0VGFyZ2V0KTtcbiAgICB0aGlzLmNvbnRyb2xzLnVwZGF0ZSgpO1xuICB9XG5cbiAgLyoqXG4gICAqIFpvb20gbW9kZSAodGhlIDJEIGdhbWUncyBcdUQ4M0RcdUREMEQgYnV0dG9uKTogdGhlIGNhbWVyYSBtb3ZlcyBpbiBjbG9zZSBhbmQga2VlcHMgZm9sbG93aW5nIHRoZSBjb2luIHRoYXRcbiAgICogaXMgbW92aW5nLCBvciB0aGUgY29pbiB3aG9zZSB0dXJuIGl0IGlzLiBUdXJuaW5nIGl0IG9mZiBnb2VzIGJhY2sgdG8gdGhlIHdob2xlLWJvYXJkIHZpZXcuXG4gICAqL1xuICBwdWJsaWMgc2V0Rm9sbG93KG9uOiBib29sZWFuLCBmb2N1cz86IFRIUkVFLlZlY3RvcjMpOiB2b2lkIHtcbiAgICB0aGlzLmZvbGxvd09uID0gb247XG4gICAgaWYgKG9uKSB7XG4gICAgICBjb25zdCBmID0gZm9jdXMgPz8gdGhpcy5jb250cm9scy50YXJnZXQuY2xvbmUoKTtcbiAgICAgIHRoaXMuZm9sbG93Rm9jdXMgPSBmLmNsb25lKCk7XG4gICAgICBjb25zdCBvZmZzZXQgPSBuZXcgVEhSRUUuVmVjdG9yMygwLCA3LjIsIDQuNik7XG4gICAgICB0aGlzLmNvbnRyb2xzLnRhcmdldC5jb3B5KGYpO1xuICAgICAgdGhpcy5jYW1lcmEucG9zaXRpb24uY29weShmKS5hZGQob2Zmc2V0KTtcbiAgICAgIHRoaXMuY29udHJvbHMudXBkYXRlKCk7XG4gICAgfSBlbHNlIHtcbiAgICAgIHRoaXMuZm9sbG93Rm9jdXMgPSBudWxsO1xuICAgICAgdGhpcy5yZXNldFZpZXcoKTtcbiAgICB9XG4gIH1cblxuICBwdWJsaWMgaXNGb2xsb3dpbmcoKTogYm9vbGVhbiB7XG4gICAgcmV0dXJuIHRoaXMuZm9sbG93T247XG4gIH1cblxuICAvKiogVGhlIHBvaW50IHRoZSB6b29tZWQgY2FtZXJhIHNob3VsZCBrZWVwIGluIHZpZXcuICovXG4gIHB1YmxpYyBzZXRGb2N1cyhwOiBUSFJFRS5WZWN0b3IzKTogdm9pZCB7XG4gICAgaWYgKCF0aGlzLmZvbGxvd09uKSByZXR1cm47XG4gICAgaWYgKCF0aGlzLmZvbGxvd0ZvY3VzKSB0aGlzLmZvbGxvd0ZvY3VzID0gbmV3IFRIUkVFLlZlY3RvcjMoKTtcbiAgICB0aGlzLmZvbGxvd0ZvY3VzLnNldChcbiAgICAgIFRIUkVFLk1hdGhVdGlscy5jbGFtcChwLngsIC01LjUsIDUuNSksXG4gICAgICBUSFJFRS5NYXRoVXRpbHMuY2xhbXAocC55LCAwLjAsIDEuNSksXG4gICAgICBUSFJFRS5NYXRoVXRpbHMuY2xhbXAocC56LCAtNi41LCA3LjgpXG4gICAgKTtcbiAgfVxuXG4gIHB1YmxpYyByZXNpemUoKTogdm9pZCB7XG4gICAgY29uc3QgcGFyZW50ID0gdGhpcy5jYW52YXMucGFyZW50RWxlbWVudDtcbiAgICBpZiAoIXBhcmVudCkgcmV0dXJuO1xuICAgIGNvbnN0IHcgPSBNYXRoLm1heCgyMDAsIHBhcmVudC5jbGllbnRXaWR0aCk7XG4gICAgY29uc3QgaCA9IE1hdGgubWF4KDIwMCwgcGFyZW50LmNsaWVudEhlaWdodCk7XG4gICAgdGhpcy5jYW1lcmEuYXNwZWN0ID0gdyAvIGg7XG4gICAgdGhpcy5jYW1lcmEudXBkYXRlUHJvamVjdGlvbk1hdHJpeCgpO1xuICAgIHRoaXMucmVuZGVyZXIuc2V0U2l6ZSh3LCBoLCBmYWxzZSk7XG4gIH1cblxuICBwdWJsaWMgdXBkYXRlKGR0OiBudW1iZXIpOiB2b2lkIHtcbiAgICB0aGlzLmVsYXBzZWQgKz0gZHQ7XG5cbiAgICAvLyBHZW50bGUgZmxpY2tlciBvbiB0ZW1wbGUgZGl5YSBsYW1wc1xuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgdGhpcy5kaXlhTGlnaHRzLmxlbmd0aDsgaSsrKSB7XG4gICAgICB0aGlzLmRpeWFMaWdodHNbaV0uaW50ZW5zaXR5ID0gNi4yICsgTWF0aC5zaW4odGhpcy5lbGFwc2VkICogNy41ICsgaSAqIDIuMSkgKiAwLjk7XG4gICAgfVxuXG4gICAgdGhpcy5zbmFrZXMudXBkYXRlSWRsZSh0aGlzLmVsYXBzZWQpO1xuICAgIHRoaXMuY29pbnMudXBkYXRlSWRsZSh0aGlzLmVsYXBzZWQpO1xuXG4gICAgaWYgKHRoaXMuY29uZmV0dGlHcm91cCkge1xuICAgICAgZm9yIChsZXQgaSA9IDA7IGkgPCB0aGlzLmNvbmZldHRpR3JvdXAuY2hpbGRyZW4ubGVuZ3RoOyBpKyspIHtcbiAgICAgICAgY29uc3QgcCA9IHRoaXMuY29uZmV0dGlHcm91cC5jaGlsZHJlbltpXTtcbiAgICAgICAgY29uc3QgdiA9IHRoaXMuY29uZmV0dGlWZWxvY2l0aWVzW2ldO1xuICAgICAgICBwLnBvc2l0aW9uLmFkZFNjYWxlZFZlY3Rvcih2LCBkdCk7XG4gICAgICAgIHAucm90YXRpb24ueCArPSBkdCAqIDMuNTtcbiAgICAgICAgcC5yb3RhdGlvbi55ICs9IGR0ICogMi43O1xuICAgICAgICBpZiAocC5wb3NpdGlvbi55IDwgQk9BUkRfU1VSRkFDRV9ZICsgMC4xKSB7XG4gICAgICAgICAgcC5wb3NpdGlvbi55ID0gNy41ICsgTWF0aC5yYW5kb20oKSAqIDIuNTtcbiAgICAgICAgfVxuICAgICAgfVxuICAgIH1cblxuICAgIC8vIFpvb20gbW9kZTogZ2xpZGUgdGhlIGNhbWVyYSAoa2VlcGluZyB0aGUgcGxheWVyJ3Mgb3duIGFuZ2xlIGFuZCBkaXN0YW5jZSkgdG93YXJkcyB0aGUgY29pbiBpbiBmb2N1c1xuICAgIGlmICh0aGlzLmZvbGxvd09uICYmIHRoaXMuZm9sbG93Rm9jdXMpIHtcbiAgICAgIGNvbnN0IGsgPSAxIC0gTWF0aC5leHAoLWR0ICogMy4yKTtcbiAgICAgIGNvbnN0IGRlbHRhID0gdGhpcy5mb2xsb3dGb2N1cy5jbG9uZSgpLnN1Yih0aGlzLmNvbnRyb2xzLnRhcmdldCkubXVsdGlwbHlTY2FsYXIoayk7XG4gICAgICB0aGlzLmNvbnRyb2xzLnRhcmdldC5hZGQoZGVsdGEpO1xuICAgICAgdGhpcy5jYW1lcmEucG9zaXRpb24uYWRkKGRlbHRhKTtcbiAgICB9XG5cbiAgICAvLyBDbGFtcCBPcmJpdENvbnRyb2xzIHRhcmdldCBvdmVyIHRoZSBib2FyZCBhcmVhXG4gICAgdGhpcy5jb250cm9scy50YXJnZXQueCA9IFRIUkVFLk1hdGhVdGlscy5jbGFtcCh0aGlzLmNvbnRyb2xzLnRhcmdldC54LCAtNS41LCA1LjUpO1xuICAgIHRoaXMuY29udHJvbHMudGFyZ2V0LnogPSBUSFJFRS5NYXRoVXRpbHMuY2xhbXAodGhpcy5jb250cm9scy50YXJnZXQueiwgLTYuNSwgNy44KTtcbiAgICB0aGlzLmNvbnRyb2xzLnRhcmdldC55ID0gVEhSRUUuTWF0aFV0aWxzLmNsYW1wKHRoaXMuY29udHJvbHMudGFyZ2V0LnksIDAuMCwgMS41KTtcbiAgICB0aGlzLmNvbnRyb2xzLnVwZGF0ZSgpO1xuXG4gICAgdGhpcy5yZW5kZXJlci5yZW5kZXIodGhpcy5zY2VuZSwgdGhpcy5jYW1lcmEpO1xuICB9XG59XG4iLCAiaW1wb3J0ICogYXMgVEhSRUUgZnJvbSAndGhyZWUnO1xuaW1wb3J0IHsgR0xURkxvYWRlciB9IGZyb20gJ3RocmVlL2FkZG9ucy9sb2FkZXJzL0dMVEZMb2FkZXIuanMnO1xuaW1wb3J0IHtcbiAgQk9BUkRfU1VSRkFDRV9ZLFxuICBnZXRNdWx0aUNvaW5PZmZzZXQsXG4gIGdldFNxdWFyZVdvcmxkUG9zLFxuICBnZXRXYWl0aW5nV29ybGRQb3MsXG59IGZyb20gJy4uL2JvYXJkRGF0YSc7XG5pbXBvcnQgeyBQbGF5ZXJTdGF0ZSB9IGZyb20gJy4uL3R5cGVzJztcblxuZXhwb3J0IGludGVyZmFjZSBDb2luVmlzdWFsIHtcbiAgcGxheWVySW5kZXg6IG51bWJlcjtcbiAgcm9vdDogVEhSRUUuR3JvdXA7XG4gIG1vZGVsOiBUSFJFRS5PYmplY3QzRDtcbiAgaGFsb1Jpbmc6IFRIUkVFLk1lc2g7XG4gIGJhc2VTY2FsZTogbnVtYmVyO1xufVxuXG5leHBvcnQgY2xhc3MgQ29pbnMzRE1hbmFnZXIge1xuICBwdWJsaWMgcmVhZG9ubHkgZ3JvdXAgPSBuZXcgVEhSRUUuR3JvdXAoKTtcbiAgcHJpdmF0ZSB0ZW1wbGF0ZVNjZW5lOiBUSFJFRS5PYmplY3QzRCB8IG51bGwgPSBudWxsO1xuICBwcml2YXRlIGNvaW5zOiBDb2luVmlzdWFsW10gPSBbXTtcbiAgcHJpdmF0ZSBhY3RpdmVQbGF5ZXJJbmRleCA9IDA7XG5cbiAgY29uc3RydWN0b3IoKSB7XG4gICAgdGhpcy5ncm91cC5uYW1lID0gJ1BsYXllckNvaW5zM0QnO1xuICB9XG5cbiAgcHVibGljIGFzeW5jIGxvYWRNb2RlbCgpOiBQcm9taXNlPHZvaWQ+IHtcbiAgICBjb25zdCBsb2FkZXIgPSBuZXcgR0xURkxvYWRlcigpO1xuICAgIHRyeSB7XG4gICAgICBjb25zdCBnbHRmID0gYXdhaXQgbG9hZGVyLmxvYWRBc3luYygnYXNzZXRzL21vZGVscy9jb2luLmdsYicpO1xuICAgICAgdGhpcy50ZW1wbGF0ZVNjZW5lID0gZ2x0Zi5zY2VuZTtcbiAgICB9IGNhdGNoIHtcbiAgICAgIHRoaXMudGVtcGxhdGVTY2VuZSA9IHRoaXMuY3JlYXRlRmFsbGJhY2tDb2luKCk7XG4gICAgfVxuICB9XG5cbiAgcHJpdmF0ZSBjcmVhdGVGYWxsYmFja0NvaW4oKTogVEhSRUUuR3JvdXAge1xuICAgIGNvbnN0IGcgPSBuZXcgVEhSRUUuR3JvdXAoKTtcbiAgICBjb25zdCBiYXNlID0gbmV3IFRIUkVFLk1lc2goXG4gICAgICBuZXcgVEhSRUUuQ3lsaW5kZXJHZW9tZXRyeSgwLjQ1LCAwLjUsIDAuMjIsIDI0KSxcbiAgICAgIG5ldyBUSFJFRS5NZXNoU3RhbmRhcmRNYXRlcmlhbCh7IGNvbG9yOiAweGQ0YTIzYywgbWV0YWxuZXNzOiAwLjg1LCByb3VnaG5lc3M6IDAuMjUgfSlcbiAgICApO1xuICAgIGJhc2UucG9zaXRpb24ueSA9IDAuMTE7XG4gICAgZy5hZGQoYmFzZSk7XG5cbiAgICBjb25zdCBib2R5ID0gbmV3IFRIUkVFLk1lc2goXG4gICAgICBuZXcgVEhSRUUuQ3lsaW5kZXJHZW9tZXRyeSgwLjE4LCAwLjQyLCAwLjY1LCAyNCksXG4gICAgICBuZXcgVEhSRUUuTWVzaFN0YW5kYXJkTWF0ZXJpYWwoeyBuYW1lOiAnQ29pbkpld2VsJywgY29sb3I6IDB4ZmZmZmZmLCBtZXRhbG5lc3M6IDAuMjUsIHJvdWdobmVzczogMC4xNSB9KVxuICAgICk7XG4gICAgYm9keS5wb3NpdGlvbi55ID0gMC41MjtcbiAgICBnLmFkZChib2R5KTtcblxuICAgIGNvbnN0IHRvcCA9IG5ldyBUSFJFRS5NZXNoKFxuICAgICAgbmV3IFRIUkVFLlNwaGVyZUdlb21ldHJ5KDAuMjIsIDIwLCAxNiksXG4gICAgICBuZXcgVEhSRUUuTWVzaFN0YW5kYXJkTWF0ZXJpYWwoeyBuYW1lOiAnQ29pbkpld2VsJywgY29sb3I6IDB4ZmZmZmZmLCBtZXRhbG5lc3M6IDAuMjUsIHJvdWdobmVzczogMC4xNSB9KVxuICAgICk7XG4gICAgdG9wLnBvc2l0aW9uLnkgPSAxLjA7XG4gICAgZy5hZGQodG9wKTtcbiAgICByZXR1cm4gZztcbiAgfVxuXG4gIHB1YmxpYyByZWJ1aWxkRm9yUGxheWVycyhwbGF5ZXJzOiBQbGF5ZXJTdGF0ZVtdKTogdm9pZCB7XG4gICAgLy8gQ2xlYXIgcHJldmlvdXMgY29pbnNcbiAgICB3aGlsZSAodGhpcy5ncm91cC5jaGlsZHJlbi5sZW5ndGggPiAwKSB7XG4gICAgICB0aGlzLmdyb3VwLnJlbW92ZSh0aGlzLmdyb3VwLmNoaWxkcmVuWzBdKTtcbiAgICB9XG4gICAgdGhpcy5jb2lucyA9IFtdO1xuXG4gICAgY29uc3Qgc291cmNlID0gdGhpcy50ZW1wbGF0ZVNjZW5lID8/IHRoaXMuY3JlYXRlRmFsbGJhY2tDb2luKCk7XG4gICAgY29uc3QgY29pblNjYWxlID0gMC41NDtcblxuICAgIGZvciAoY29uc3QgcCBvZiBwbGF5ZXJzKSB7XG4gICAgICBjb25zdCByb290ID0gbmV3IFRIUkVFLkdyb3VwKCk7XG4gICAgICByb290Lm5hbWUgPSBgQ29pbl8ke3AuY29uZmlnLm5hbWV9YDtcblxuICAgICAgY29uc3QgbW9kZWwgPSBzb3VyY2UuY2xvbmUodHJ1ZSk7XG4gICAgICBtb2RlbC5zY2FsZS5zZXRTY2FsYXIoY29pblNjYWxlKTtcblxuICAgICAgY29uc3QgamV3ZWxNYXQgPSBuZXcgVEhSRUUuTWVzaFBoeXNpY2FsTWF0ZXJpYWwoe1xuICAgICAgICBjb2xvcjogbmV3IFRIUkVFLkNvbG9yKHAuY29uZmlnLnBhbGV0dGUuaGV4KSxcbiAgICAgICAgZW1pc3NpdmU6IG5ldyBUSFJFRS5Db2xvcihwLmNvbmZpZy5wYWxldHRlLmVtaXNzaXZlSGV4KSxcbiAgICAgICAgZW1pc3NpdmVJbnRlbnNpdHk6IDAuMjgsXG4gICAgICAgIG1ldGFsbmVzczogMC4yMixcbiAgICAgICAgcm91Z2huZXNzOiAwLjE0LFxuICAgICAgICBjbGVhcmNvYXQ6IDAuODUsXG4gICAgICAgIGNsZWFyY29hdFJvdWdobmVzczogMC4xMixcbiAgICAgIH0pO1xuXG4gICAgICBjb25zdCBicmFzc01hdCA9IG5ldyBUSFJFRS5NZXNoU3RhbmRhcmRNYXRlcmlhbCh7XG4gICAgICAgIGNvbG9yOiAweGUwYjI0OCxcbiAgICAgICAgbWV0YWxuZXNzOiAwLjg4LFxuICAgICAgICByb3VnaG5lc3M6IDAuMjYsXG4gICAgICB9KTtcblxuICAgICAgbW9kZWwudHJhdmVyc2UoKG9iaikgPT4ge1xuICAgICAgICBpZiAoKG9iaiBhcyBUSFJFRS5NZXNoKS5pc01lc2gpIHtcbiAgICAgICAgICBjb25zdCBtZXNoID0gb2JqIGFzIFRIUkVFLk1lc2g7XG4gICAgICAgICAgbWVzaC5jYXN0U2hhZG93ID0gdHJ1ZTtcbiAgICAgICAgICBtZXNoLnJlY2VpdmVTaGFkb3cgPSB0cnVlO1xuICAgICAgICAgIGNvbnN0IG9yaWdOYW1lID0gKG1lc2gubWF0ZXJpYWwgYXMgVEhSRUUuTWF0ZXJpYWwpPy5uYW1lIHx8ICcnO1xuICAgICAgICAgIGlmIChvcmlnTmFtZS5pbmNsdWRlcygnSmV3ZWwnKSB8fCBtZXNoLm5hbWUuaW5jbHVkZXMoJ0JvZHknKSB8fCBtZXNoLm5hbWUuaW5jbHVkZXMoJ0ZpbmlhbCcpKSB7XG4gICAgICAgICAgICBtZXNoLm1hdGVyaWFsID0gamV3ZWxNYXQ7XG4gICAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICAgIG1lc2gubWF0ZXJpYWwgPSBicmFzc01hdDtcbiAgICAgICAgICB9XG4gICAgICAgIH1cbiAgICAgIH0pO1xuXG4gICAgICByb290LmFkZChtb2RlbCk7XG5cbiAgICAgIC8vIFN1YnRsZSBnbG93aW5nIGdvbGRlbiBoYWxvIHJpbmcgdW5kZXIgYWN0aXZlIHBsYXllcidzIGNvaW5cbiAgICAgIGNvbnN0IGhhbG9HZW8gPSBuZXcgVEhSRUUuUmluZ0dlb21ldHJ5KDAuMjgsIDAuMzgsIDI4KTtcbiAgICAgIGhhbG9HZW8ucm90YXRlWCgtTWF0aC5QSSAvIDIpO1xuICAgICAgY29uc3QgaGFsb01hdCA9IG5ldyBUSFJFRS5NZXNoQmFzaWNNYXRlcmlhbCh7XG4gICAgICAgIGNvbG9yOiAweGZmZDc2YixcbiAgICAgICAgdHJhbnNwYXJlbnQ6IHRydWUsXG4gICAgICAgIG9wYWNpdHk6IDAuODUsXG4gICAgICAgIHNpZGU6IFRIUkVFLkRvdWJsZVNpZGUsXG4gICAgICB9KTtcbiAgICAgIGNvbnN0IGhhbG9SaW5nID0gbmV3IFRIUkVFLk1lc2goaGFsb0dlbywgaGFsb01hdCk7XG4gICAgICBoYWxvUmluZy5wb3NpdGlvbi55ID0gMC4wMjtcbiAgICAgIGhhbG9SaW5nLnZpc2libGUgPSBmYWxzZTtcbiAgICAgIHJvb3QuYWRkKGhhbG9SaW5nKTtcblxuICAgICAgdGhpcy5ncm91cC5hZGQocm9vdCk7XG4gICAgICB0aGlzLmNvaW5zLnB1c2goe1xuICAgICAgICBwbGF5ZXJJbmRleDogcC5pbmRleCxcbiAgICAgICAgcm9vdCxcbiAgICAgICAgbW9kZWwsXG4gICAgICAgIGhhbG9SaW5nLFxuICAgICAgICBiYXNlU2NhbGU6IGNvaW5TY2FsZSxcbiAgICAgIH0pO1xuICAgIH1cblxuICAgIHRoaXMubGF5b3V0QWxsUmVzdGluZyhwbGF5ZXJzKTtcbiAgfVxuXG4gIHB1YmxpYyBzZXRBY3RpdmVQbGF5ZXIoaW5kZXg6IG51bWJlcik6IHZvaWQge1xuICAgIHRoaXMuYWN0aXZlUGxheWVySW5kZXggPSBpbmRleDtcbiAgICBmb3IgKGNvbnN0IGMgb2YgdGhpcy5jb2lucykge1xuICAgICAgYy5oYWxvUmluZy52aXNpYmxlID0gYy5wbGF5ZXJJbmRleCA9PT0gaW5kZXg7XG4gICAgfVxuICB9XG5cbiAgcHVibGljIGdldENvaW4ocGxheWVySW5kZXg6IG51bWJlcik6IENvaW5WaXN1YWwgfCB1bmRlZmluZWQge1xuICAgIHJldHVybiB0aGlzLmNvaW5zW3BsYXllckluZGV4XTtcbiAgfVxuXG4gIHB1YmxpYyBnZXRSZXN0aW5nUG9zaXRpb24ocGxheWVyczogUGxheWVyU3RhdGVbXSwgcGxheWVySW5kZXg6IG51bWJlcik6IFRIUkVFLlZlY3RvcjMge1xuICAgIGNvbnN0IHAgPSBwbGF5ZXJzW3BsYXllckluZGV4XTtcbiAgICBpZiAoIXApIHJldHVybiBuZXcgVEhSRUUuVmVjdG9yMygpO1xuICAgIGlmIChwLnNxdWFyZSA8PSAwKSB7XG4gICAgICByZXR1cm4gZ2V0V2FpdGluZ1dvcmxkUG9zKHBsYXllckluZGV4LCBwbGF5ZXJzLmxlbmd0aCk7XG4gICAgfVxuICAgIGNvbnN0IHNhbWVTcSA9IHBsYXllcnMuZmlsdGVyKChvdGhlcikgPT4gb3RoZXIuc3F1YXJlID09PSBwLnNxdWFyZSk7XG4gICAgY29uc3Qgc2xvdCA9IHNhbWVTcS5maW5kSW5kZXgoKG90aGVyKSA9PiBvdGhlci5pbmRleCA9PT0gcGxheWVySW5kZXgpO1xuICAgIGNvbnN0IGJhc2UgPSBnZXRTcXVhcmVXb3JsZFBvcyhwLnNxdWFyZSwgMCk7XG4gICAgY29uc3Qgb2ZmID0gZ2V0TXVsdGlDb2luT2Zmc2V0KHNsb3QsIHNhbWVTcS5sZW5ndGgpO1xuICAgIHJldHVybiBiYXNlLmFkZChvZmYpO1xuICB9XG5cbiAgcHVibGljIGxheW91dEFsbFJlc3RpbmcocGxheWVyczogUGxheWVyU3RhdGVbXSwgZXhjbHVkZVBsYXllckluZGV4ID0gLTEpOiB2b2lkIHtcbiAgICBmb3IgKGNvbnN0IHAgb2YgcGxheWVycykge1xuICAgICAgaWYgKHAuaW5kZXggPT09IGV4Y2x1ZGVQbGF5ZXJJbmRleCkgY29udGludWU7XG4gICAgICBjb25zdCBjb2luID0gdGhpcy5jb2luc1twLmluZGV4XTtcbiAgICAgIGlmICghY29pbikgY29udGludWU7XG4gICAgICBjb25zdCBwb3MgPSB0aGlzLmdldFJlc3RpbmdQb3NpdGlvbihwbGF5ZXJzLCBwLmluZGV4KTtcbiAgICAgIGNvaW4ucm9vdC5wb3NpdGlvbi5jb3B5KHBvcyk7XG4gICAgICBjb2luLnJvb3QudmlzaWJsZSA9IHRydWU7XG4gICAgICBjb2luLm1vZGVsLnNjYWxlLnNldFNjYWxhcihjb2luLmJhc2VTY2FsZSk7XG4gICAgICBjb2luLm1vZGVsLnJvdGF0aW9uLnNldCgwLCAwLCAwKTtcbiAgICB9XG4gIH1cblxuICBwdWJsaWMgdXBkYXRlSWRsZShlbGFwc2VkOiBudW1iZXIpOiB2b2lkIHtcbiAgICBjb25zdCBhY3RpdmUgPSB0aGlzLmNvaW5zW3RoaXMuYWN0aXZlUGxheWVySW5kZXhdO1xuICAgIGlmIChhY3RpdmUgJiYgYWN0aXZlLmhhbG9SaW5nLnZpc2libGUpIHtcbiAgICAgIGNvbnN0IHB1bHNlID0gMS4wICsgMC4xICogTWF0aC5zaW4oZWxhcHNlZCAqIDQuNSk7XG4gICAgICBhY3RpdmUuaGFsb1Jpbmcuc2NhbGUuc2V0U2NhbGFyKHB1bHNlKTtcbiAgICAgIChhY3RpdmUuaGFsb1JpbmcubWF0ZXJpYWwgYXMgVEhSRUUuTWVzaEJhc2ljTWF0ZXJpYWwpLm9wYWNpdHkgPSAwLjU1ICsgMC4zICogTWF0aC5zaW4oZWxhcHNlZCAqIDQuNSk7XG4gICAgfVxuICB9XG5cbiAgcHVibGljIGdldFNxdWFyZUhvcFBvcyhmcm9tU3E6IG51bWJlciwgdG9TcTogbnVtYmVyLCB0OiBudW1iZXIsIHBsYXllcnM6IFBsYXllclN0YXRlW10sIHBsYXllckluZGV4OiBudW1iZXIpOiBUSFJFRS5WZWN0b3IzIHtcbiAgICBjb25zdCBwMCA9IGZyb21TcSA8PSAwID8gZ2V0V2FpdGluZ1dvcmxkUG9zKHBsYXllckluZGV4LCBwbGF5ZXJzLmxlbmd0aCkgOiBnZXRTcXVhcmVXb3JsZFBvcyhmcm9tU3EsIDApO1xuICAgIGNvbnN0IHAxID0gdG9TcSA8PSAwID8gZ2V0V2FpdGluZ1dvcmxkUG9zKHBsYXllckluZGV4LCBwbGF5ZXJzLmxlbmd0aCkgOiBnZXRTcXVhcmVXb3JsZFBvcyh0b1NxLCAwKTtcbiAgICBjb25zdCBwb3MgPSBwMC5jbG9uZSgpLmxlcnAocDEsIHQpO1xuICAgIGNvbnN0IGFyY0hlaWdodCA9IGZyb21TcSA8PSAwID8gMC42NSA6IDAuNDQ7XG4gICAgcG9zLnkgPSBNYXRoLm1heChCT0FSRF9TVVJGQUNFX1ksIHBvcy55KSArIE1hdGguc2luKHQgKiBNYXRoLlBJKSAqIGFyY0hlaWdodDtcbiAgICByZXR1cm4gcG9zO1xuICB9XG59XG4iLCAiaW1wb3J0ICogYXMgVEhSRUUgZnJvbSAndGhyZWUnO1xuaW1wb3J0IHsgQk9BUkRfU1VSRkFDRV9ZLCBnZXRTcXVhcmVXb3JsZFBvcywgTEFEREVSUyB9IGZyb20gJy4uL2JvYXJkRGF0YSc7XG5pbXBvcnQgeyBMYWRkZXJEZWYgfSBmcm9tICcuLi90eXBlcyc7XG5cbmV4cG9ydCBpbnRlcmZhY2UgTGFkZGVyM0RJbnN0YW5jZSB7XG4gIGRlZjogTGFkZGVyRGVmO1xuICBncm91cDogVEhSRUUuR3JvdXA7XG4gIHN0YXJ0UG9zOiBUSFJFRS5WZWN0b3IzO1xuICBlbmRQb3M6IFRIUkVFLlZlY3RvcjM7XG4gIHJ1bmdDb3VudDogbnVtYmVyO1xufVxuXG5leHBvcnQgY2xhc3MgTGFkZGVyczNETWFuYWdlciB7XG4gIHB1YmxpYyByZWFkb25seSBncm91cCA9IG5ldyBUSFJFRS5Hcm91cCgpO1xuICBwcml2YXRlIGluc3RhbmNlcyA9IG5ldyBNYXA8bnVtYmVyLCBMYWRkZXIzREluc3RhbmNlPigpO1xuXG4gIGNvbnN0cnVjdG9yKCkge1xuICAgIHRoaXMuZ3JvdXAubmFtZSA9ICdMYWRkZXJzM0QnO1xuXG4gICAgY29uc3QgcmFpbE1hdCA9IG5ldyBUSFJFRS5NZXNoU3RhbmRhcmRNYXRlcmlhbCh7XG4gICAgICBjb2xvcjogMHg5YzY1MmMsXG4gICAgICByb3VnaG5lc3M6IDAuNTIsXG4gICAgICBtZXRhbG5lc3M6IDAuMDgsXG4gICAgfSk7XG4gICAgY29uc3QgcnVuZ01hdCA9IG5ldyBUSFJFRS5NZXNoU3RhbmRhcmRNYXRlcmlhbCh7XG4gICAgICBjb2xvcjogMHhiOTgyM2YsXG4gICAgICByb3VnaG5lc3M6IDAuNDgsXG4gICAgICBtZXRhbG5lc3M6IDAuMDgsXG4gICAgfSk7XG4gICAgY29uc3QgbGFzaGluZ01hdCA9IG5ldyBUSFJFRS5NZXNoU3RhbmRhcmRNYXRlcmlhbCh7XG4gICAgICBjb2xvcjogMHgzYjIxMGQsXG4gICAgICByb3VnaG5lc3M6IDAuNzUsXG4gICAgICBtZXRhbG5lc3M6IDAuMDUsXG4gICAgfSk7XG5cbiAgICBmb3IgKGNvbnN0IGRlZiBvZiBMQURERVJTKSB7XG4gICAgICBjb25zdCBpbnN0ID0gdGhpcy5idWlsZExhZGRlcihkZWYsIHJhaWxNYXQsIHJ1bmdNYXQsIGxhc2hpbmdNYXQpO1xuICAgICAgdGhpcy5pbnN0YW5jZXMuc2V0KGRlZi5mb290LCBpbnN0KTtcbiAgICAgIHRoaXMuZ3JvdXAuYWRkKGluc3QuZ3JvdXApO1xuICAgIH1cbiAgfVxuXG4gIHB1YmxpYyBnZXRMYWRkZXJCeUZvb3QoZm9vdFNxdWFyZTogbnVtYmVyKTogTGFkZGVyM0RJbnN0YW5jZSB8IHVuZGVmaW5lZCB7XG4gICAgcmV0dXJuIHRoaXMuaW5zdGFuY2VzLmdldChmb290U3F1YXJlKTtcbiAgfVxuXG4gIHB1YmxpYyBnZXRDbGltYlBvaW50KGZvb3RTcXVhcmU6IG51bWJlciwgdDogbnVtYmVyKTogVEhSRUUuVmVjdG9yMyB7XG4gICAgY29uc3QgaW5zdCA9IHRoaXMuaW5zdGFuY2VzLmdldChmb290U3F1YXJlKTtcbiAgICBpZiAoIWluc3QpIHJldHVybiBuZXcgVEhSRUUuVmVjdG9yMygpO1xuICAgIGNvbnN0IGNsYW1wZWQgPSBNYXRoLm1heCgwLCBNYXRoLm1pbigxLCB0KSk7XG4gICAgY29uc3QgcCA9IGluc3Quc3RhcnRQb3MuY2xvbmUoKS5sZXJwKGluc3QuZW5kUG9zLCBjbGFtcGVkKTtcbiAgICAvLyBTdWJ0bGUgaG9wIGFyYyBwZXIgcnVuZyB3aGlsZSBjbGltYmluZ1xuICAgIGNvbnN0IHJ1bmdCb3VuY2UgPSBNYXRoLmFicyhNYXRoLnNpbihjbGFtcGVkICogaW5zdC5ydW5nQ291bnQgKiBNYXRoLlBJKSkgKiAwLjA5O1xuICAgIHAueSArPSAwLjA5ICsgcnVuZ0JvdW5jZTtcbiAgICByZXR1cm4gcDtcbiAgfVxuXG4gIHByaXZhdGUgYnVpbGRMYWRkZXIoXG4gICAgZGVmOiBMYWRkZXJEZWYsXG4gICAgcmFpbE1hdDogVEhSRUUuTWF0ZXJpYWwsXG4gICAgcnVuZ01hdDogVEhSRUUuTWF0ZXJpYWwsXG4gICAgbGFzaGluZ01hdDogVEhSRUUuTWF0ZXJpYWxcbiAgKTogTGFkZGVyM0RJbnN0YW5jZSB7XG4gICAgY29uc3QgbGFkZGVyR3JvdXAgPSBuZXcgVEhSRUUuR3JvdXAoKTtcbiAgICBsYWRkZXJHcm91cC5uYW1lID0gYExhZGRlcl8ke2RlZi5mb290fV8ke2RlZi50b3B9YDtcblxuICAgIC8vIEZvb3QgcmVzdHMgc2xpZ2h0bHkgbG93ZXIsIHRvcCByZXN0cyBzbGlnaHRseSBoaWdoZXIgZm9yIHJlYWxpc3RpYyAzRCBkZXB0aFxuICAgIGNvbnN0IHN0YXJ0UG9zID0gZ2V0U3F1YXJlV29ybGRQb3MoZGVmLmZvb3QsIDAuMDYpO1xuICAgIGNvbnN0IGVuZFBvcyA9IGdldFNxdWFyZVdvcmxkUG9zKGRlZi50b3AsIDAuMTQpO1xuXG4gICAgY29uc3QgZGVsdGEgPSBuZXcgVEhSRUUuVmVjdG9yMygpLnN1YlZlY3RvcnMoZW5kUG9zLCBzdGFydFBvcyk7XG4gICAgY29uc3QgbGVuZ3RoID0gZGVsdGEubGVuZ3RoKCk7XG4gICAgY29uc3QgbWlkID0gc3RhcnRQb3MuY2xvbmUoKS5hZGQoZW5kUG9zKS5tdWx0aXBseVNjYWxhcigwLjUpO1xuXG4gICAgY29uc3QgZGlyID0gZGVsdGEuY2xvbmUoKS5ub3JtYWxpemUoKTtcbiAgICBjb25zdCB1cCA9IG5ldyBUSFJFRS5WZWN0b3IzKDAsIDEsIDApO1xuICAgIGNvbnN0IHJpZ2h0ID0gbmV3IFRIUkVFLlZlY3RvcjMoKS5jcm9zc1ZlY3RvcnMoZGlyLCB1cCkubm9ybWFsaXplKCk7XG5cbiAgICBjb25zdCBoYWxmV2lkdGggPSAwLjIxO1xuICAgIGNvbnN0IHJhaWxSYWRpdXMgPSAwLjAzMjtcblxuICAgIC8vIEJ1aWxkIG9yaWVudGF0aW9uIHF1YXRlcm5pb24gc28gbG9jYWwgK1kgYWxpZ25zIHdpdGggbGFkZGVyIGRpcmVjdGlvblxuICAgIGNvbnN0IHF1YXQgPSBuZXcgVEhSRUUuUXVhdGVybmlvbigpLnNldEZyb21Vbml0VmVjdG9ycyhuZXcgVEhSRUUuVmVjdG9yMygwLCAxLCAwKSwgZGlyKTtcblxuICAgIC8vIFR3byBjYXJ2ZWQgd29vZGVuL2JhbWJvbyBzaWRlIHJhaWxzXG4gICAgY29uc3QgcmFpbEdlbyA9IG5ldyBUSFJFRS5DeWxpbmRlckdlb21ldHJ5KHJhaWxSYWRpdXMsIHJhaWxSYWRpdXMgKiAxLjA2LCBsZW5ndGggKyAwLjE2LCAxMCk7XG4gICAgZm9yIChjb25zdCBzaWRlIG9mIFstMSwgMV0pIHtcbiAgICAgIGNvbnN0IHJhaWwgPSBuZXcgVEhSRUUuTWVzaChyYWlsR2VvLCByYWlsTWF0KTtcbiAgICAgIHJhaWwucG9zaXRpb24uY29weShtaWQpLmFkZFNjYWxlZFZlY3RvcihyaWdodCwgc2lkZSAqIGhhbGZXaWR0aCk7XG4gICAgICByYWlsLnF1YXRlcm5pb24uY29weShxdWF0KTtcbiAgICAgIHJhaWwuY2FzdFNoYWRvdyA9IHRydWU7XG4gICAgICByYWlsLnJlY2VpdmVTaGFkb3cgPSB0cnVlO1xuICAgICAgbGFkZGVyR3JvdXAuYWRkKHJhaWwpO1xuICAgIH1cblxuICAgIC8vIEV2ZW5seSBzcGFjZWQgM0QgcnVuZ3MgKyB0d2luZSBsYXNoaW5ncyBhdCBlYWNoIHJhaWwganVuY3Rpb25cbiAgICBjb25zdCBydW5nU3BhY2luZyA9IDAuMzY7XG4gICAgY29uc3QgcnVuZ0NvdW50ID0gTWF0aC5tYXgoNCwgTWF0aC5mbG9vcihsZW5ndGggLyBydW5nU3BhY2luZykpO1xuICAgIGNvbnN0IHJ1bmdHZW8gPSBuZXcgVEhSRUUuQ3lsaW5kZXJHZW9tZXRyeSgwLjAyMiwgMC4wMjIsIGhhbGZXaWR0aCAqIDIuMTgsIDgpO1xuICAgIGNvbnN0IHJ1bmdRdWF0ID0gbmV3IFRIUkVFLlF1YXRlcm5pb24oKS5zZXRGcm9tVW5pdFZlY3RvcnMobmV3IFRIUkVFLlZlY3RvcjMoMCwgMSwgMCksIHJpZ2h0KTtcbiAgICBjb25zdCBsYXNoR2VvID0gbmV3IFRIUkVFLlRvcnVzR2VvbWV0cnkocmFpbFJhZGl1cyAqIDEuMTUsIDAuMDEyLCA2LCAxMik7XG5cbiAgICBmb3IgKGxldCBpID0gMTsgaSA8PSBydW5nQ291bnQ7IGkrKykge1xuICAgICAgY29uc3QgZnJhYyA9IGkgLyAocnVuZ0NvdW50ICsgMSk7XG4gICAgICBjb25zdCBwb3MgPSBzdGFydFBvcy5jbG9uZSgpLmxlcnAoZW5kUG9zLCBmcmFjKTtcbiAgICAgIHBvcy55ID0gTWF0aC5tYXgoQk9BUkRfU1VSRkFDRV9ZICsgMC4wNDUsIHBvcy55KTtcblxuICAgICAgY29uc3QgcnVuZyA9IG5ldyBUSFJFRS5NZXNoKHJ1bmdHZW8sIHJ1bmdNYXQpO1xuICAgICAgcnVuZy5wb3NpdGlvbi5jb3B5KHBvcyk7XG4gICAgICBydW5nLnF1YXRlcm5pb24uY29weShydW5nUXVhdCk7XG4gICAgICBydW5nLmNhc3RTaGFkb3cgPSB0cnVlO1xuICAgICAgcnVuZy5yZWNlaXZlU2hhZG93ID0gdHJ1ZTtcbiAgICAgIGxhZGRlckdyb3VwLmFkZChydW5nKTtcblxuICAgICAgLy8gQmluZGluZ3Mgb24gYm90aCByYWlsc1xuICAgICAgZm9yIChjb25zdCBzaWRlIG9mIFstMSwgMV0pIHtcbiAgICAgICAgY29uc3QgbGFzaCA9IG5ldyBUSFJFRS5NZXNoKGxhc2hHZW8sIGxhc2hpbmdNYXQpO1xuICAgICAgICBsYXNoLnBvc2l0aW9uLmNvcHkocG9zKS5hZGRTY2FsZWRWZWN0b3IocmlnaHQsIHNpZGUgKiBoYWxmV2lkdGgpO1xuICAgICAgICBsYXNoLnF1YXRlcm5pb24uY29weShxdWF0KTtcbiAgICAgICAgbGFkZGVyR3JvdXAuYWRkKGxhc2gpO1xuICAgICAgfVxuICAgIH1cblxuICAgIHJldHVybiB7XG4gICAgICBkZWYsXG4gICAgICBncm91cDogbGFkZGVyR3JvdXAsXG4gICAgICBzdGFydFBvcyxcbiAgICAgIGVuZFBvcyxcbiAgICAgIHJ1bmdDb3VudCxcbiAgICB9O1xuICB9XG59XG4iLCAiaW1wb3J0ICogYXMgVEhSRUUgZnJvbSAndGhyZWUnO1xuaW1wb3J0IHsgQk9BUkRfU1VSRkFDRV9ZLCBnZXRTcXVhcmVXb3JsZFBvcywgU05BS0VTIH0gZnJvbSAnLi4vYm9hcmREYXRhJztcbmltcG9ydCB7IFNuYWtlRGVmIH0gZnJvbSAnLi4vdHlwZXMnO1xuXG5leHBvcnQgaW50ZXJmYWNlIFNuYWtlM0RJbnN0YW5jZSB7XG4gIGRlZjogU25ha2VEZWY7XG4gIGdyb3VwOiBUSFJFRS5Hcm91cDtcbiAgY3VydmU6IFRIUkVFLkNhdG11bGxSb21DdXJ2ZTM7XG4gIGJvZHlNZXNoOiBUSFJFRS5NZXNoO1xuICBib2R5R2VvOiBUSFJFRS5CdWZmZXJHZW9tZXRyeTtcbiAgaGVhZEdyb3VwOiBUSFJFRS5Hcm91cDtcbiAgamF3R3JvdXA6IFRIUkVFLkdyb3VwO1xuICB0b25ndWVNZXNoOiBUSFJFRS5NZXNoO1xuICAvLyBQcmVjb21wdXRlZCB0dWJ1bGFyIGZyYW1lIGRhdGEgZm9yIGZhc3QgcmVhbC10aW1lIHN3YWxsb3dpbmcgYnVsZ2UgZGVmb3JtYXRpb25cbiAgdHVidWxhclNlZ3M6IG51bWJlcjtcbiAgcmFkaWFsU2VnczogbnVtYmVyO1xuICBzcGluZVBvaW50czogVEhSRUUuVmVjdG9yM1tdO1xuICBzcGluZU5vcm1hbHM6IFRIUkVFLlZlY3RvcjNbXTtcbiAgc3BpbmVCaW5vcm1hbHM6IFRIUkVFLlZlY3RvcjNbXTtcbiAgYmFzZVJhZGlpOiBudW1iZXJbXTtcbiAgLy8gQW5pbWF0aW9uIHN0YXRlc1xuICBidWxnZVQ6IG51bWJlcjsgLy8gLTEgPSBpbmFjdGl2ZSwgMC4uMSA9IGNvaW4gdHJhdmVsaW5nIGhlYWQgLT4gdGFpbFxuICBidWxnZVN0cmVuZ3RoOiBudW1iZXI7XG4gIGphd09wZW46IG51bWJlcjsgLy8gMC4uMVxuICBiYXNlSGVhZFBvczogVEhSRUUuVmVjdG9yMztcbiAgcGhhc2VPZmZzZXQ6IG51bWJlcjtcbn1cblxuZnVuY3Rpb24gY3JlYXRlU25ha2VTY2FsZVRleHR1cmUocHJpbWFyeUhleDogbnVtYmVyLCBzZWNvbmRhcnlIZXg6IG51bWJlciwgYmVsbHlIZXg6IG51bWJlcik6IFRIUkVFLkNhbnZhc1RleHR1cmUge1xuICBjb25zdCBjID0gZG9jdW1lbnQuY3JlYXRlRWxlbWVudCgnY2FudmFzJyk7XG4gIGMud2lkdGggPSAyNTY7XG4gIGMuaGVpZ2h0ID0gMjU2O1xuICBjb25zdCBjdHggPSBjLmdldENvbnRleHQoJzJkJykhO1xuXG4gIGNvbnN0IHBDb2wgPSBuZXcgVEhSRUUuQ29sb3IocHJpbWFyeUhleCk7XG4gIGNvbnN0IHNDb2wgPSBuZXcgVEhSRUUuQ29sb3Ioc2Vjb25kYXJ5SGV4KTtcbiAgY29uc3QgYkNvbCA9IG5ldyBUSFJFRS5Db2xvcihiZWxseUhleCk7XG5cbiAgLy8gQmFzZSBncmFkaWVudCAoYmVsbHkgYWxvbmcgYm90dG9tIGVkZ2UsIGRvcnNhbCBzY2FsZXMgYWxvbmcgbWlkZGxlL3RvcClcbiAgY29uc3QgZ3JhZCA9IGN0eC5jcmVhdGVMaW5lYXJHcmFkaWVudCgwLCAwLCAwLCAyNTYpO1xuICBncmFkLmFkZENvbG9yU3RvcCgwLjAsICcjJyArIHBDb2wuZ2V0SGV4U3RyaW5nKCkpO1xuICBncmFkLmFkZENvbG9yU3RvcCgwLjM4LCAnIycgKyBwQ29sLmNsb25lKCkubXVsdGlwbHlTY2FsYXIoMC44MikuZ2V0SGV4U3RyaW5nKCkpO1xuICBncmFkLmFkZENvbG9yU3RvcCgwLjU1LCAnIycgKyBiQ29sLmdldEhleFN0cmluZygpKTtcbiAgZ3JhZC5hZGRDb2xvclN0b3AoMC43MiwgJyMnICsgcENvbC5jbG9uZSgpLm11bHRpcGx5U2NhbGFyKDAuODIpLmdldEhleFN0cmluZygpKTtcbiAgZ3JhZC5hZGRDb2xvclN0b3AoMS4wLCAnIycgKyBwQ29sLmdldEhleFN0cmluZygpKTtcbiAgY3R4LmZpbGxTdHlsZSA9IGdyYWQ7XG4gIGN0eC5maWxsUmVjdCgwLCAwLCAyNTYsIDI1Nik7XG5cbiAgLy8gRGlhbW9uZCAvIGNoZXZyb24gdGVtcGxlIHNlcnBlbnQgc2NhbGUgcGF0dGVyblxuICBjb25zdCBjb2xzID0gMTA7XG4gIGNvbnN0IHJvd3MgPSA4O1xuICBjb25zdCBjdyA9IDI1NiAvIGNvbHM7XG4gIGNvbnN0IGNoID0gMjU2IC8gcm93cztcblxuICBmb3IgKGxldCByID0gMDsgciA8IHJvd3M7IHIrKykge1xuICAgIGZvciAobGV0IGNvbCA9IDA7IGNvbCA8IGNvbHM7IGNvbCsrKSB7XG4gICAgICBjb25zdCBjeCA9IChjb2wgKyAociAlIDIgPT09IDAgPyAwLjUgOiAwKSkgKiBjdztcbiAgICAgIGNvbnN0IGN5ID0gKHIgKyAwLjUpICogY2g7XG4gICAgICBjdHguYmVnaW5QYXRoKCk7XG4gICAgICBjdHgubW92ZVRvKGN4LCBjeSAtIGNoICogMC40OCk7XG4gICAgICBjdHgubGluZVRvKGN4ICsgY3cgKiAwLjQ4LCBjeSk7XG4gICAgICBjdHgubGluZVRvKGN4LCBjeSArIGNoICogMC40OCk7XG4gICAgICBjdHgubGluZVRvKGN4IC0gY3cgKiAwLjQ4LCBjeSk7XG4gICAgICBjdHguY2xvc2VQYXRoKCk7XG5cbiAgICAgIC8vIEFsdGVybmF0aW5nIGRpYW1vbmQgYWNjZW50IG1hcmtzIGFsb25nIGRvcnNhbCByaWRnZVxuICAgICAgaWYgKChyID09PSAwIHx8IHIgPT09IDEgfHwgciA9PT0gNiB8fCByID09PSA3KSAmJiAoY29sICsgcikgJSAyID09PSAwKSB7XG4gICAgICAgIGN0eC5maWxsU3R5bGUgPSAnIycgKyBzQ29sLmdldEhleFN0cmluZygpO1xuICAgICAgICBjdHguZ2xvYmFsQWxwaGEgPSAwLjcyO1xuICAgICAgICBjdHguZmlsbCgpO1xuICAgICAgfVxuICAgICAgY3R4Lmdsb2JhbEFscGhhID0gMC4zMjtcbiAgICAgIGN0eC5zdHJva2VTdHlsZSA9ICcjMWIxMTA2JztcbiAgICAgIGN0eC5saW5lV2lkdGggPSAxLjY7XG4gICAgICBjdHguc3Ryb2tlKCk7XG4gICAgfVxuICB9XG4gIGN0eC5nbG9iYWxBbHBoYSA9IDEuMDtcblxuICBjb25zdCB0ZXggPSBuZXcgVEhSRUUuQ2FudmFzVGV4dHVyZShjKTtcbiAgdGV4LmNvbG9yU3BhY2UgPSBUSFJFRS5TUkdCQ29sb3JTcGFjZTtcbiAgdGV4LndyYXBTID0gVEhSRUUuUmVwZWF0V3JhcHBpbmc7XG4gIHRleC53cmFwVCA9IFRIUkVFLlJlcGVhdFdyYXBwaW5nO1xuICB0ZXgucmVwZWF0LnNldCg5LCAxKTtcbiAgdGV4LmFuaXNvdHJvcHkgPSA0O1xuICByZXR1cm4gdGV4O1xufVxuXG5leHBvcnQgY2xhc3MgU25ha2VzM0RNYW5hZ2VyIHtcbiAgcHVibGljIHJlYWRvbmx5IGdyb3VwID0gbmV3IFRIUkVFLkdyb3VwKCk7XG4gIHByaXZhdGUgaW5zdGFuY2VzID0gbmV3IE1hcDxudW1iZXIsIFNuYWtlM0RJbnN0YW5jZT4oKTtcblxuICBjb25zdHJ1Y3RvcigpIHtcbiAgICB0aGlzLmdyb3VwLm5hbWUgPSAnU25ha2VzM0QnO1xuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgU05BS0VTLmxlbmd0aDsgaSsrKSB7XG4gICAgICBjb25zdCBpbnN0ID0gdGhpcy5idWlsZFNuYWtlKFNOQUtFU1tpXSwgaSk7XG4gICAgICB0aGlzLmluc3RhbmNlcy5zZXQoU05BS0VTW2ldLmhlYWQsIGluc3QpO1xuICAgICAgdGhpcy5ncm91cC5hZGQoaW5zdC5ncm91cCk7XG4gICAgfVxuICB9XG5cbiAgcHVibGljIGdldFNuYWtlQnlIZWFkKGhlYWRTcXVhcmU6IG51bWJlcik6IFNuYWtlM0RJbnN0YW5jZSB8IHVuZGVmaW5lZCB7XG4gICAgcmV0dXJuIHRoaXMuaW5zdGFuY2VzLmdldChoZWFkU3F1YXJlKTtcbiAgfVxuXG4gIHByaXZhdGUgYnVpbGRTbmFrZShkZWY6IFNuYWtlRGVmLCBpbmRleDogbnVtYmVyKTogU25ha2UzREluc3RhbmNlIHtcbiAgICBjb25zdCBzbmFrZUdyb3VwID0gbmV3IFRIUkVFLkdyb3VwKCk7XG4gICAgc25ha2VHcm91cC5uYW1lID0gYFNuYWtlXyR7ZGVmLmhlYWR9XyR7ZGVmLnRhaWx9YDtcblxuICAgIC8vIEJ1aWxkIG9yZ2FuaWMgY3VydmVkIHBhdGggZnJvbSBoZWFkIC0+IHZpYVNxdWFyZXMgLT4gdGFpbFxuICAgIGNvbnN0IGhlYWRQb3MgPSBnZXRTcXVhcmVXb3JsZFBvcyhkZWYuaGVhZCwgMC4yOCk7XG4gICAgY29uc3QgdGFpbFBvcyA9IGdldFNxdWFyZVdvcmxkUG9zKGRlZi50YWlsLCAwLjA1KTtcblxuICAgIGNvbnN0IGN0cmxQdHM6IFRIUkVFLlZlY3RvcjNbXSA9IFtoZWFkUG9zLmNsb25lKCldO1xuICAgIGlmIChkZWYudmlhU3F1YXJlcyAmJiBkZWYudmlhU3F1YXJlcy5sZW5ndGggPiAwKSB7XG4gICAgICBmb3IgKGxldCBpID0gMDsgaSA8IGRlZi52aWFTcXVhcmVzLmxlbmd0aDsgaSsrKSB7XG4gICAgICAgIGNvbnN0IHAgPSBnZXRTcXVhcmVXb3JsZFBvcyhkZWYudmlhU3F1YXJlc1tpXSwgMC4xNCk7XG4gICAgICAgIC8vIEdlbnRsZSBsYXRlcmFsIFMtd2F2ZSBvZmZzZXQgc28gdGhlIHNlcnBlbnQgdW5kdWxhdGVzIG9yZ2FuaWNhbGx5XG4gICAgICAgIGNvbnN0IHNpZ24gPSBpICUgMiA9PT0gMCA/IDEgOiAtMTtcbiAgICAgICAgcC54ICs9IHNpZ24gKiAwLjE2O1xuICAgICAgICBjdHJsUHRzLnB1c2gocCk7XG4gICAgICB9XG4gICAgfSBlbHNlIHtcbiAgICAgIC8vIFNob3J0IHNuYWtlOiBpbnNlcnQgdHdvIG5hdHVyYWwgUy1jdXJ2ZSBpbmZsZWN0aW9uIHBvaW50c1xuICAgICAgY29uc3QgZGlyID0gbmV3IFRIUkVFLlZlY3RvcjMoKS5zdWJWZWN0b3JzKHRhaWxQb3MsIGhlYWRQb3MpO1xuICAgICAgY29uc3QgcGVycCA9IG5ldyBUSFJFRS5WZWN0b3IzKC1kaXIueiwgMCwgZGlyLngpLm5vcm1hbGl6ZSgpO1xuICAgICAgY29uc3Qgc3dheSA9IE1hdGgubWluKDAuNDUsIGRpci5sZW5ndGgoKSAqIDAuMjIpO1xuICAgICAgY29uc3QgcDEgPSBoZWFkUG9zLmNsb25lKCkubGVycCh0YWlsUG9zLCAwLjMzKS5hZGRTY2FsZWRWZWN0b3IocGVycCwgc3dheSk7XG4gICAgICBwMS55ID0gQk9BUkRfU1VSRkFDRV9ZICsgMC4xNTtcbiAgICAgIGNvbnN0IHAyID0gaGVhZFBvcy5jbG9uZSgpLmxlcnAodGFpbFBvcywgMC42OCkuYWRkU2NhbGVkVmVjdG9yKHBlcnAsIC1zd2F5ICogMC44NSk7XG4gICAgICBwMi55ID0gQk9BUkRfU1VSRkFDRV9ZICsgMC4xMTtcbiAgICAgIGN0cmxQdHMucHVzaChwMSwgcDIpO1xuICAgIH1cbiAgICBjdHJsUHRzLnB1c2godGFpbFBvcy5jbG9uZSgpKTtcblxuICAgIGNvbnN0IGN1cnZlID0gbmV3IFRIUkVFLkNhdG11bGxSb21DdXJ2ZTMoY3RybFB0cywgZmFsc2UsICdjYXRtdWxscm9tJywgMC41KTtcbiAgICBjb25zdCBjdXJ2ZUxlbiA9IGN1cnZlLmdldExlbmd0aCgpO1xuXG4gICAgY29uc3QgdHVidWxhclNlZ3MgPSBNYXRoLm1heCgzNiwgTWF0aC5taW4oOTYsIE1hdGgucm91bmQoY3VydmVMZW4gKiAxMCkpKTtcbiAgICBjb25zdCByYWRpYWxTZWdzID0gMTI7XG5cbiAgICBjb25zdCBzcGluZVBvaW50czogVEhSRUUuVmVjdG9yM1tdID0gW107XG4gICAgY29uc3Qgc3BpbmVOb3JtYWxzOiBUSFJFRS5WZWN0b3IzW10gPSBbXTtcbiAgICBjb25zdCBzcGluZUJpbm9ybWFsczogVEhSRUUuVmVjdG9yM1tdID0gW107XG4gICAgY29uc3QgYmFzZVJhZGlpOiBudW1iZXJbXSA9IFtdO1xuXG4gICAgY29uc3QgZnJhbWVzID0gY3VydmUuY29tcHV0ZUZyZW5ldEZyYW1lcyh0dWJ1bGFyU2VncywgZmFsc2UpO1xuICAgIGNvbnN0IG1heFJhZGl1cyA9IGRlZi5ob29kZWQgPyAwLjE0NSA6IDAuMTA1O1xuXG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPD0gdHVidWxhclNlZ3M7IGkrKykge1xuICAgICAgY29uc3QgdCA9IGkgLyB0dWJ1bGFyU2VncztcbiAgICAgIGNvbnN0IHB0ID0gY3VydmUuZ2V0UG9pbnRBdCh0KTtcbiAgICAgIC8vIEtlZXAgc2VycGVudCByZXN0aW5nIG5hdHVyYWxseSBvbiBib2FyZCB3aXRoIHNsaWdodCByYWlzZWQgbmVjayBuZWFyIGhlYWRcbiAgICAgIGNvbnN0IG5lY2tMaWZ0ID0gTWF0aC5leHAoLXQgKiAxNCkgKiAoZGVmLmhvb2RlZCA/IDAuMjYgOiAwLjE0KTtcbiAgICAgIGNvbnN0IHJhZGl1cyA9IG1heFJhZGl1cyAqICgwLjM1ICsgMC42NSAqIE1hdGguc2luKE1hdGgucG93KDEgLSB0LCAwLjcyKSAqIE1hdGguUEkgKiAwLjgyKSkgKiAoMSAtIDAuODIgKiBNYXRoLnBvdyh0LCAyLjIpKTtcbiAgICAgIGNvbnN0IGNsYW1wZWRSID0gTWF0aC5tYXgoMC4wMTgsIHJhZGl1cyk7XG4gICAgICBwdC55ID0gQk9BUkRfU1VSRkFDRV9ZICsgY2xhbXBlZFIgKiAwLjg4ICsgbmVja0xpZnQ7XG5cbiAgICAgIHNwaW5lUG9pbnRzLnB1c2gocHQpO1xuICAgICAgc3BpbmVOb3JtYWxzLnB1c2goZnJhbWVzLm5vcm1hbHNbaV0uY2xvbmUoKSk7XG4gICAgICBzcGluZUJpbm9ybWFscy5wdXNoKGZyYW1lcy5iaW5vcm1hbHNbaV0uY2xvbmUoKSk7XG4gICAgICBiYXNlUmFkaWkucHVzaChjbGFtcGVkUik7XG4gICAgfVxuXG4gICAgLy8gQnVpbGQgZGVmb3JtYWJsZSB0dWJlIEJ1ZmZlckdlb21ldHJ5XG4gICAgY29uc3QgdmVydENvdW50ID0gKHR1YnVsYXJTZWdzICsgMSkgKiAocmFkaWFsU2VncyArIDEpO1xuICAgIGNvbnN0IHBvc2l0aW9ucyA9IG5ldyBGbG9hdDMyQXJyYXkodmVydENvdW50ICogMyk7XG4gICAgY29uc3QgdXZzID0gbmV3IEZsb2F0MzJBcnJheSh2ZXJ0Q291bnQgKiAyKTtcbiAgICBjb25zdCBpbmRpY2VzOiBudW1iZXJbXSA9IFtdO1xuXG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPD0gdHVidWxhclNlZ3M7IGkrKykge1xuICAgICAgY29uc3QgdSA9IGkgLyB0dWJ1bGFyU2VncztcbiAgICAgIGZvciAobGV0IGogPSAwOyBqIDw9IHJhZGlhbFNlZ3M7IGorKykge1xuICAgICAgICBjb25zdCB2ID0gaiAvIHJhZGlhbFNlZ3M7XG4gICAgICAgIGNvbnN0IGlkeCA9IGkgKiAocmFkaWFsU2VncyArIDEpICsgajtcbiAgICAgICAgdXZzW2lkeCAqIDJdID0gdTtcbiAgICAgICAgdXZzW2lkeCAqIDIgKyAxXSA9IHY7XG4gICAgICB9XG4gICAgfVxuXG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCB0dWJ1bGFyU2VnczsgaSsrKSB7XG4gICAgICBmb3IgKGxldCBqID0gMDsgaiA8IHJhZGlhbFNlZ3M7IGorKykge1xuICAgICAgICBjb25zdCBhID0gaSAqIChyYWRpYWxTZWdzICsgMSkgKyBqO1xuICAgICAgICBjb25zdCBiID0gKGkgKyAxKSAqIChyYWRpYWxTZWdzICsgMSkgKyBqO1xuICAgICAgICBjb25zdCBjID0gKGkgKyAxKSAqIChyYWRpYWxTZWdzICsgMSkgKyAoaiArIDEpO1xuICAgICAgICBjb25zdCBkID0gaSAqIChyYWRpYWxTZWdzICsgMSkgKyAoaiArIDEpO1xuICAgICAgICBpbmRpY2VzLnB1c2goYSwgYiwgZCk7XG4gICAgICAgIGluZGljZXMucHVzaChiLCBjLCBkKTtcbiAgICAgIH1cbiAgICB9XG5cbiAgICBjb25zdCBib2R5R2VvID0gbmV3IFRIUkVFLkJ1ZmZlckdlb21ldHJ5KCk7XG4gICAgYm9keUdlby5zZXRBdHRyaWJ1dGUoJ3Bvc2l0aW9uJywgbmV3IFRIUkVFLkJ1ZmZlckF0dHJpYnV0ZShwb3NpdGlvbnMsIDMpKTtcbiAgICBib2R5R2VvLnNldEF0dHJpYnV0ZSgndXYnLCBuZXcgVEhSRUUuQnVmZmVyQXR0cmlidXRlKHV2cywgMikpO1xuICAgIGJvZHlHZW8uc2V0SW5kZXgoaW5kaWNlcyk7XG5cbiAgICBjb25zdCBzY2FsZVRleCA9IGNyZWF0ZVNuYWtlU2NhbGVUZXh0dXJlKGRlZi5jb2xvclByaW1hcnksIGRlZi5jb2xvclNlY29uZGFyeSwgZGVmLmJlbGx5Q29sb3IpO1xuICAgIGNvbnN0IGJvZHlNYXQgPSBuZXcgVEhSRUUuTWVzaFN0YW5kYXJkTWF0ZXJpYWwoe1xuICAgICAgbWFwOiBzY2FsZVRleCxcbiAgICAgIHJvdWdobmVzczogMC4zNCxcbiAgICAgIG1ldGFsbmVzczogMC4xNCxcbiAgICB9KTtcblxuICAgIGNvbnN0IGJvZHlNZXNoID0gbmV3IFRIUkVFLk1lc2goYm9keUdlbywgYm9keU1hdCk7XG4gICAgYm9keU1lc2guY2FzdFNoYWRvdyA9IHRydWU7XG4gICAgYm9keU1lc2gucmVjZWl2ZVNoYWRvdyA9IHRydWU7XG4gICAgc25ha2VHcm91cC5hZGQoYm9keU1lc2gpO1xuXG4gICAgLy8gU2N1bHB0ZWQgM0QgSGVhZCArIENvYnJhIEhvb2QgKyBBcnRpY3VsYXRlZCBTd2FsbG93aW5nIEphd1xuICAgIGNvbnN0IGhlYWRHcm91cCA9IG5ldyBUSFJFRS5Hcm91cCgpO1xuICAgIGNvbnN0IGhlYWRCYXNlUG9zID0gc3BpbmVQb2ludHNbMF0uY2xvbmUoKTtcbiAgICBoZWFkR3JvdXAucG9zaXRpb24uY29weShoZWFkQmFzZVBvcyk7XG5cbiAgICAvLyBGYWNlIGZvcndhcmQgb3Bwb3NpdGUgdG8gaW5pdGlhbCBuZWNrIHRhbmdlbnQgKGxvb2tpbmcgc2xpZ2h0bHkgdXB3YXJkL291dHdhcmQpXG4gICAgY29uc3QgbmVja1RhbmdlbnQgPSBuZXcgVEhSRUUuVmVjdG9yMygpLnN1YlZlY3RvcnMoc3BpbmVQb2ludHNbMF0sIHNwaW5lUG9pbnRzWzJdKS5ub3JtYWxpemUoKTtcbiAgICBjb25zdCB5YXcgPSBNYXRoLmF0YW4yKG5lY2tUYW5nZW50LngsIG5lY2tUYW5nZW50LnopO1xuICAgIGhlYWRHcm91cC5yb3RhdGlvbi55ID0geWF3O1xuXG4gICAgY29uc3QgaGVhZFNjYWxlID0gZGVmLmhvb2RlZCA/IDEuMjggOiAwLjk0O1xuXG4gICAgY29uc3QgaGVhZE1hdCA9IG5ldyBUSFJFRS5NZXNoU3RhbmRhcmRNYXRlcmlhbCh7XG4gICAgICBjb2xvcjogZGVmLmNvbG9yUHJpbWFyeSxcbiAgICAgIHJvdWdobmVzczogMC4zMixcbiAgICAgIG1ldGFsbmVzczogMC4xOCxcbiAgICB9KTtcbiAgICBjb25zdCBhY2NlbnRNYXQgPSBuZXcgVEhSRUUuTWVzaFN0YW5kYXJkTWF0ZXJpYWwoe1xuICAgICAgY29sb3I6IGRlZi5jb2xvclNlY29uZGFyeSxcbiAgICAgIHJvdWdobmVzczogMC4zOCxcbiAgICAgIG1ldGFsbmVzczogMC4yNSxcbiAgICB9KTtcbiAgICBjb25zdCBtb3V0aElubmVyTWF0ID0gbmV3IFRIUkVFLk1lc2hTdGFuZGFyZE1hdGVyaWFsKHtcbiAgICAgIGNvbG9yOiAweDdhMTIxYixcbiAgICAgIHJvdWdobmVzczogMC42NSxcbiAgICB9KTtcblxuICAgIC8vIFVwcGVyIHNrdWxsIC8gc25vdXRcbiAgICBjb25zdCBza3VsbEdlbyA9IG5ldyBUSFJFRS5TcGhlcmVHZW9tZXRyeSgwLjE1ICogaGVhZFNjYWxlLCAxNiwgMTIpO1xuICAgIHNrdWxsR2VvLnNjYWxlKDEuMDgsIDAuNjUsIDEuNDgpO1xuICAgIGNvbnN0IHNrdWxsID0gbmV3IFRIUkVFLk1lc2goc2t1bGxHZW8sIGhlYWRNYXQpO1xuICAgIHNrdWxsLnBvc2l0aW9uLnNldCgwLCAwLjA0NSAqIGhlYWRTY2FsZSwgMC4wOCAqIGhlYWRTY2FsZSk7XG4gICAgc2t1bGwuY2FzdFNoYWRvdyA9IHRydWU7XG4gICAgaGVhZEdyb3VwLmFkZChza3VsbCk7XG5cbiAgICAvLyBJbm5lciBjcmltc29uIG1vdXRoIGNhdml0eSAodmlzaWJsZSB3aGVuIGphdyBvcGVucyB0byBzd2FsbG93ISlcbiAgICBjb25zdCBjYXZpdHlHZW8gPSBuZXcgVEhSRUUuU3BoZXJlR2VvbWV0cnkoMC4xMSAqIGhlYWRTY2FsZSwgMTIsIDEwKTtcbiAgICBjYXZpdHlHZW8uc2NhbGUoMC45NSwgMC41NSwgMS4xNSk7XG4gICAgY29uc3QgY2F2aXR5ID0gbmV3IFRIUkVFLk1lc2goY2F2aXR5R2VvLCBtb3V0aElubmVyTWF0KTtcbiAgICBjYXZpdHkucG9zaXRpb24uc2V0KDAsIDAuMDEgKiBoZWFkU2NhbGUsIDAuMDcgKiBoZWFkU2NhbGUpO1xuICAgIGhlYWRHcm91cC5hZGQoY2F2aXR5KTtcblxuICAgIC8vIEFydGljdWxhdGVkIExvd2VyIEphdyBwaXZvdFxuICAgIGNvbnN0IGphd0dyb3VwID0gbmV3IFRIUkVFLkdyb3VwKCk7XG4gICAgamF3R3JvdXAucG9zaXRpb24uc2V0KDAsIC0wLjAxICogaGVhZFNjYWxlLCAwLjApO1xuICAgIGNvbnN0IGphd0dlbyA9IG5ldyBUSFJFRS5TcGhlcmVHZW9tZXRyeSgwLjEyICogaGVhZFNjYWxlLCAxNCwgMTApO1xuICAgIGphd0dlby5zY2FsZSgwLjk1LCAwLjQyLCAxLjM4KTtcbiAgICBjb25zdCBqYXdNZXNoID0gbmV3IFRIUkVFLk1lc2goamF3R2VvLCBhY2NlbnRNYXQpO1xuICAgIGphd01lc2gucG9zaXRpb24uc2V0KDAsIC0wLjAyICogaGVhZFNjYWxlLCAwLjA5ICogaGVhZFNjYWxlKTtcbiAgICBqYXdHcm91cC5hZGQoamF3TWVzaCk7XG5cbiAgICAvLyBUd28gdGlueSBwZWFybHkgZmFuZ3Mgb24gdXBwZXIgamF3XG4gICAgY29uc3QgZmFuZ0dlbyA9IG5ldyBUSFJFRS5Db25lR2VvbWV0cnkoMC4wMTQgKiBoZWFkU2NhbGUsIDAuMDY1ICogaGVhZFNjYWxlLCA2KTtcbiAgICBjb25zdCBmYW5nTWF0ID0gbmV3IFRIUkVFLk1lc2hTdGFuZGFyZE1hdGVyaWFsKHsgY29sb3I6IDB4ZmZmOGU3LCByb3VnaG5lc3M6IDAuMjUgfSk7XG4gICAgZm9yIChjb25zdCBzeCBvZiBbLTAuMDY1LCAwLjA2NV0pIHtcbiAgICAgIGNvbnN0IGZhbmcgPSBuZXcgVEhSRUUuTWVzaChmYW5nR2VvLCBmYW5nTWF0KTtcbiAgICAgIGZhbmcucm90YXRpb24ueCA9IE1hdGguUEk7XG4gICAgICBmYW5nLnBvc2l0aW9uLnNldChzeCAqIGhlYWRTY2FsZSwgLTAuMDA1ICogaGVhZFNjYWxlLCAwLjE4ICogaGVhZFNjYWxlKTtcbiAgICAgIGhlYWRHcm91cC5hZGQoZmFuZyk7XG4gICAgfVxuICAgIGhlYWRHcm91cC5hZGQoamF3R3JvdXApO1xuXG4gICAgLy8gR2xvd2luZyBnb2xkZW4vYW1iZXIgZXllc1xuICAgIGNvbnN0IGV5ZU1hdCA9IG5ldyBUSFJFRS5NZXNoU3RhbmRhcmRNYXRlcmlhbCh7XG4gICAgICBjb2xvcjogMHhmZmQwMjYsXG4gICAgICBlbWlzc2l2ZTogMHg5YzQ4MDAsXG4gICAgICBlbWlzc2l2ZUludGVuc2l0eTogMC42LFxuICAgICAgcm91Z2huZXNzOiAwLjE1LFxuICAgIH0pO1xuICAgIGNvbnN0IHB1cGlsTWF0ID0gbmV3IFRIUkVFLk1lc2hCYXNpY01hdGVyaWFsKHsgY29sb3I6IDB4MGEwNjA0IH0pO1xuICAgIGNvbnN0IGV5ZUdlbyA9IG5ldyBUSFJFRS5TcGhlcmVHZW9tZXRyeSgwLjAzMiAqIGhlYWRTY2FsZSwgMTAsIDgpO1xuICAgIGNvbnN0IHB1cGlsR2VvID0gbmV3IFRIUkVFLlNwaGVyZUdlb21ldHJ5KDAuMDE2ICogaGVhZFNjYWxlLCA4LCA2KTtcbiAgICBmb3IgKGNvbnN0IHN4IG9mIFstMC4wOTUsIDAuMDk1XSkge1xuICAgICAgY29uc3QgZXllID0gbmV3IFRIUkVFLk1lc2goZXllR2VvLCBleWVNYXQpO1xuICAgICAgZXllLnBvc2l0aW9uLnNldChzeCAqIGhlYWRTY2FsZSwgMC4wOCAqIGhlYWRTY2FsZSwgMC4xMSAqIGhlYWRTY2FsZSk7XG4gICAgICBoZWFkR3JvdXAuYWRkKGV5ZSk7XG5cbiAgICAgIGNvbnN0IHB1cGlsID0gbmV3IFRIUkVFLk1lc2gocHVwaWxHZW8sIHB1cGlsTWF0KTtcbiAgICAgIHB1cGlsLnBvc2l0aW9uLnNldChzeCAqIGhlYWRTY2FsZSAqIDEuMTIsIDAuMDgyICogaGVhZFNjYWxlLCAwLjEzMiAqIGhlYWRTY2FsZSk7XG4gICAgICBoZWFkR3JvdXAuYWRkKHB1cGlsKTtcbiAgICB9XG5cbiAgICAvLyBGbGFyZWQgQ29icmEgSG9vZCBmb3IgbWFqb3Igc2VycGVudHMgKDEwNi0+MSwgNzUtPjEwLCA1OS0+OClcbiAgICBpZiAoZGVmLmhvb2RlZCkge1xuICAgICAgY29uc3QgaG9vZEdlbyA9IG5ldyBUSFJFRS5TcGhlcmVHZW9tZXRyeSgwLjI3LCAxOCwgMTIpO1xuICAgICAgaG9vZEdlby5zY2FsZSgxLjE4LCAwLjI0LCAxLjM1KTtcbiAgICAgIGNvbnN0IGhvb2QgPSBuZXcgVEhSRUUuTWVzaChob29kR2VvLCBhY2NlbnRNYXQpO1xuICAgICAgaG9vZC5wb3NpdGlvbi5zZXQoMCwgLTAuMDIsIC0wLjE0KTtcbiAgICAgIGhvb2Qucm90YXRpb24ueCA9IDAuMjg7XG4gICAgICBob29kLmNhc3RTaGFkb3cgPSB0cnVlO1xuICAgICAgaGVhZEdyb3VwLmFkZChob29kKTtcblxuICAgICAgLy8gVHJhZGl0aW9uYWwgc3BlY3RhY2xlIG1hcmtpbmdzIG9uIGNvYnJhIGhvb2RcbiAgICAgIGNvbnN0IG1hcmtHZW8gPSBuZXcgVEhSRUUuVG9ydXNHZW9tZXRyeSgwLjA1NSwgMC4wMTQsIDgsIDE2KTtcbiAgICAgIGNvbnN0IG1hcmtNYXQgPSBuZXcgVEhSRUUuTWVzaFN0YW5kYXJkTWF0ZXJpYWwoeyBjb2xvcjogMHgzYjE4MDgsIHJvdWdobmVzczogMC41IH0pO1xuICAgICAgZm9yIChjb25zdCBzeCBvZiBbLTAuMTEsIDAuMTFdKSB7XG4gICAgICAgIGNvbnN0IG1hcmsgPSBuZXcgVEhSRUUuTWVzaChtYXJrR2VvLCBtYXJrTWF0KTtcbiAgICAgICAgbWFyay5yb3RhdGlvbi54ID0gTWF0aC5QSSAvIDIgKyAwLjI4O1xuICAgICAgICBtYXJrLnBvc2l0aW9uLnNldChzeCwgMC4wNCwgLTAuMTQpO1xuICAgICAgICBoZWFkR3JvdXAuYWRkKG1hcmspO1xuICAgICAgfVxuICAgIH1cblxuICAgIC8vIEZvcmtlZCBjcmltc29uIHRvbmd1ZVxuICAgIGNvbnN0IHRvbmd1ZUdlbyA9IG5ldyBUSFJFRS5Cb3hHZW9tZXRyeSgwLjAyMiAqIGhlYWRTY2FsZSwgMC4wMDggKiBoZWFkU2NhbGUsIDAuMTggKiBoZWFkU2NhbGUpO1xuICAgIGNvbnN0IHRvbmd1ZU1hdCA9IG5ldyBUSFJFRS5NZXNoQmFzaWNNYXRlcmlhbCh7IGNvbG9yOiAweGU2MWMyZSB9KTtcbiAgICBjb25zdCB0b25ndWVNZXNoID0gbmV3IFRIUkVFLk1lc2godG9uZ3VlR2VvLCB0b25ndWVNYXQpO1xuICAgIHRvbmd1ZU1lc2gucG9zaXRpb24uc2V0KDAsIDAuMDA4ICogaGVhZFNjYWxlLCAwLjI1ICogaGVhZFNjYWxlKTtcbiAgICBoZWFkR3JvdXAuYWRkKHRvbmd1ZU1lc2gpO1xuXG4gICAgc25ha2VHcm91cC5hZGQoaGVhZEdyb3VwKTtcblxuICAgIGNvbnN0IGluc3Q6IFNuYWtlM0RJbnN0YW5jZSA9IHtcbiAgICAgIGRlZixcbiAgICAgIGdyb3VwOiBzbmFrZUdyb3VwLFxuICAgICAgY3VydmUsXG4gICAgICBib2R5TWVzaCxcbiAgICAgIGJvZHlHZW8sXG4gICAgICBoZWFkR3JvdXAsXG4gICAgICBqYXdHcm91cCxcbiAgICAgIHRvbmd1ZU1lc2gsXG4gICAgICB0dWJ1bGFyU2VncyxcbiAgICAgIHJhZGlhbFNlZ3MsXG4gICAgICBzcGluZVBvaW50cyxcbiAgICAgIHNwaW5lTm9ybWFscyxcbiAgICAgIHNwaW5lQmlub3JtYWxzLFxuICAgICAgYmFzZVJhZGlpLFxuICAgICAgYnVsZ2VUOiAtMSxcbiAgICAgIGJ1bGdlU3RyZW5ndGg6IDAsXG4gICAgICBqYXdPcGVuOiAwLFxuICAgICAgYmFzZUhlYWRQb3M6IGhlYWRCYXNlUG9zLmNsb25lKCksXG4gICAgICBwaGFzZU9mZnNldDogaW5kZXggKiAxLjE3LFxuICAgIH07XG5cbiAgICB0aGlzLnVwZGF0ZVNuYWtlQm9keUdlb21ldHJ5KGluc3QpO1xuICAgIHJldHVybiBpbnN0O1xuICB9XG5cbiAgLyoqXG4gICAqIFJlYnVpbGRzIHZlcnRleCBwb3NpdGlvbnMgYWxvbmcgdGhlIHNlcnBlbnQgdHViZSwgYXBwbHlpbmcgdGhlIHJlYWwtdGltZVxuICAgKiBtdXNjdWxhciBzd2FsbG93aW5nIGJ1bGdlIGF0IGluc3QuYnVsZ2VUICgwID0gaGVhZCwgMSA9IHRhaWwpLlxuICAgKi9cbiAgcHVibGljIHVwZGF0ZVNuYWtlQm9keUdlb21ldHJ5KGluc3Q6IFNuYWtlM0RJbnN0YW5jZSk6IHZvaWQge1xuICAgIGNvbnN0IHBvc0F0dHIgPSBpbnN0LmJvZHlHZW8uZ2V0QXR0cmlidXRlKCdwb3NpdGlvbicpIGFzIFRIUkVFLkJ1ZmZlckF0dHJpYnV0ZTtcbiAgICBjb25zdCBhcnIgPSBwb3NBdHRyLmFycmF5IGFzIEZsb2F0MzJBcnJheTtcbiAgICBjb25zdCB7IHR1YnVsYXJTZWdzLCByYWRpYWxTZWdzLCBzcGluZVBvaW50cywgc3BpbmVOb3JtYWxzLCBzcGluZUJpbm9ybWFscywgYmFzZVJhZGlpLCBidWxnZVQsIGJ1bGdlU3RyZW5ndGggfSA9IGluc3Q7XG5cbiAgICBjb25zdCBzaWdtYSA9IDAuMDY1OyAvLyBXaWR0aCBvZiB0aGUgc3dhbGxvd2VkIGNvaW4gYnVsZ2UgYWxvbmcgdGhlIHNuYWtlXG4gICAgY29uc3QgaW52MlNpZzIgPSAxIC8gKDIgKiBzaWdtYSAqIHNpZ21hKTtcblxuICAgIGZvciAobGV0IGkgPSAwOyBpIDw9IHR1YnVsYXJTZWdzOyBpKyspIHtcbiAgICAgIGNvbnN0IHQgPSBpIC8gdHVidWxhclNlZ3M7XG4gICAgICBjb25zdCBjZW50ZXIgPSBzcGluZVBvaW50c1tpXTtcbiAgICAgIGNvbnN0IE4gPSBzcGluZU5vcm1hbHNbaV07XG4gICAgICBjb25zdCBCID0gc3BpbmVCaW5vcm1hbHNbaV07XG5cbiAgICAgIGxldCByID0gYmFzZVJhZGlpW2ldO1xuICAgICAgbGV0IGxpZnRZID0gMDtcbiAgICAgIGlmIChidWxnZVQgPj0gMCAmJiBidWxnZVN0cmVuZ3RoID4gMC4wMDEpIHtcbiAgICAgICAgY29uc3QgZHQgPSB0IC0gYnVsZ2VUO1xuICAgICAgICBjb25zdCBnYXVzcyA9IE1hdGguZXhwKC1kdCAqIGR0ICogaW52MlNpZzIpICogYnVsZ2VTdHJlbmd0aDtcbiAgICAgICAgLy8gRHJhbWF0aWMgdmlzaWJsZSBzd2FsbG93aW5nIGx1bXAgdHJhdmVsaW5nIGRvd24gdGhlIHNlcnBlbnQhXG4gICAgICAgIHIgKz0gZ2F1c3MgKiAwLjI0O1xuICAgICAgICBsaWZ0WSA9IGdhdXNzICogMC4xNTtcbiAgICAgIH1cblxuICAgICAgZm9yIChsZXQgaiA9IDA7IGogPD0gcmFkaWFsU2VnczsgaisrKSB7XG4gICAgICAgIGNvbnN0IGFuZ2xlID0gKGogLyByYWRpYWxTZWdzKSAqIE1hdGguUEkgKiAyO1xuICAgICAgICBjb25zdCBjb3NBID0gTWF0aC5jb3MoYW5nbGUpO1xuICAgICAgICBjb25zdCBzaW5BID0gTWF0aC5zaW4oYW5nbGUpO1xuXG4gICAgICAgIGNvbnN0IHZ4ID0gY2VudGVyLnggKyByICogKGNvc0EgKiBOLnggKyBzaW5BICogQi54KTtcbiAgICAgICAgY29uc3QgdnkgPSBjZW50ZXIueSArIGxpZnRZICsgciAqIChjb3NBICogTi55ICsgc2luQSAqIEIueSk7XG4gICAgICAgIGNvbnN0IHZ6ID0gY2VudGVyLnogKyByICogKGNvc0EgKiBOLnogKyBzaW5BICogQi56KTtcblxuICAgICAgICBjb25zdCBpZHggPSAoaSAqIChyYWRpYWxTZWdzICsgMSkgKyBqKSAqIDM7XG4gICAgICAgIGFycltpZHhdID0gdng7XG4gICAgICAgIGFycltpZHggKyAxXSA9IE1hdGgubWF4KEJPQVJEX1NVUkZBQ0VfWSArIDAuMDEsIHZ5KTtcbiAgICAgICAgYXJyW2lkeCArIDJdID0gdno7XG4gICAgICB9XG4gICAgfVxuXG4gICAgcG9zQXR0ci5uZWVkc1VwZGF0ZSA9IHRydWU7XG4gICAgaW5zdC5ib2R5R2VvLmNvbXB1dGVWZXJ0ZXhOb3JtYWxzKCk7XG4gIH1cblxuICAvKipcbiAgICogU2V0IHN3YWxsb3dpbmcgc3RhdGUgZm9yIGEgc3BlY2lmaWMgc25ha2UgKGNhbGxlZCBkdXJpbmcgc3dhbGxvd2luZyBhbmltYXRpb24pLlxuICAgKi9cbiAgcHVibGljIHNldFN3YWxsb3dTdGF0ZShoZWFkU3F1YXJlOiBudW1iZXIsIGJ1bGdlVDogbnVtYmVyLCBidWxnZVN0cmVuZ3RoOiBudW1iZXIsIGphd09wZW46IG51bWJlcik6IHZvaWQge1xuICAgIGNvbnN0IGluc3QgPSB0aGlzLmluc3RhbmNlcy5nZXQoaGVhZFNxdWFyZSk7XG4gICAgaWYgKCFpbnN0KSByZXR1cm47XG4gICAgaW5zdC5idWxnZVQgPSBidWxnZVQ7XG4gICAgaW5zdC5idWxnZVN0cmVuZ3RoID0gYnVsZ2VTdHJlbmd0aDtcbiAgICBpbnN0Lmphd09wZW4gPSBqYXdPcGVuO1xuICAgIGluc3QuamF3R3JvdXAucm90YXRpb24ueCA9IGphd09wZW4gKiAxLjE1OyAvLyBXaWRlIG9wZW4gZ3VscGluZyBqYXchXG4gICAgdGhpcy51cGRhdGVTbmFrZUJvZHlHZW9tZXRyeShpbnN0KTtcbiAgfVxuXG4gIHB1YmxpYyBnZXRTcGluZVBvaW50KGhlYWRTcXVhcmU6IG51bWJlciwgdDogbnVtYmVyKTogVEhSRUUuVmVjdG9yMyB7XG4gICAgY29uc3QgaW5zdCA9IHRoaXMuaW5zdGFuY2VzLmdldChoZWFkU3F1YXJlKTtcbiAgICBpZiAoIWluc3QpIHJldHVybiBuZXcgVEhSRUUuVmVjdG9yMygpO1xuICAgIGNvbnN0IGNsYW1wZWQgPSBNYXRoLm1heCgwLCBNYXRoLm1pbigxLCB0KSk7XG4gICAgY29uc3QgaWR4RmxvYXQgPSBjbGFtcGVkICogaW5zdC50dWJ1bGFyU2VncztcbiAgICBjb25zdCBpMCA9IE1hdGguZmxvb3IoaWR4RmxvYXQpO1xuICAgIGNvbnN0IGkxID0gTWF0aC5taW4oaW5zdC50dWJ1bGFyU2VncywgaTAgKyAxKTtcbiAgICBjb25zdCBmcmFjID0gaWR4RmxvYXQgLSBpMDtcbiAgICByZXR1cm4gaW5zdC5zcGluZVBvaW50c1tpMF0uY2xvbmUoKS5sZXJwKGluc3Quc3BpbmVQb2ludHNbaTFdLCBmcmFjKTtcbiAgfVxuXG4gIHB1YmxpYyB1cGRhdGVJZGxlKGVsYXBzZWQ6IG51bWJlcik6IHZvaWQge1xuICAgIGZvciAoY29uc3QgaW5zdCBvZiB0aGlzLmluc3RhbmNlcy52YWx1ZXMoKSkge1xuICAgICAgY29uc3QgcCA9IGVsYXBzZWQgKiAyLjIgKyBpbnN0LnBoYXNlT2Zmc2V0O1xuICAgICAgLy8gU3VidGxlIGxpdmluZyBicmVhdGggc3dheSBvbiBoZWFkXG4gICAgICBpbnN0LmhlYWRHcm91cC5wb3NpdGlvbi55ID0gaW5zdC5iYXNlSGVhZFBvcy55ICsgTWF0aC5zaW4ocCkgKiAwLjAxODtcbiAgICAgIC8vIFBlcmlvZGljIHRvbmd1ZSBmbGlja1xuICAgICAgY29uc3QgZmxpY2tDeWNsZSA9IChlbGFwc2VkICogMC41NSArIGluc3QucGhhc2VPZmZzZXQpICUgMy40O1xuICAgICAgY29uc3Qgc2hvd1Rvbmd1ZSA9IGZsaWNrQ3ljbGUgPCAwLjM1ICYmIGluc3QuamF3T3BlbiA8IDAuMTtcbiAgICAgIGluc3QudG9uZ3VlTWVzaC52aXNpYmxlID0gc2hvd1Rvbmd1ZTtcbiAgICAgIGlmIChzaG93VG9uZ3VlKSB7XG4gICAgICAgIGluc3QudG9uZ3VlTWVzaC5zY2FsZS56ID0gMC42NSArIDAuNTUgKiBNYXRoLnNpbihmbGlja0N5Y2xlICogTWF0aC5QSSAqIDEyKTtcbiAgICAgIH1cbiAgICAgIC8vIEtlZXAgamF3IGFuZ2xlIHN5bmNlZFxuICAgICAgaW5zdC5qYXdHcm91cC5yb3RhdGlvbi54ID0gaW5zdC5qYXdPcGVuICogMS4xNTtcbiAgICB9XG4gIH1cbn1cbiIsICJpbXBvcnQgKiBhcyBUSFJFRSBmcm9tICd0aHJlZSc7XG5pbXBvcnQgeyBHTFRGTG9hZGVyIH0gZnJvbSAndGhyZWUvYWRkb25zL2xvYWRlcnMvR0xURkxvYWRlci5qcyc7XG5cbmludGVyZmFjZSBEaWVBbmltIHtcbiAgbWVzaDogVEhSRUUuT2JqZWN0M0Q7XG4gIHN0YXJ0UG9zOiBUSFJFRS5WZWN0b3IzO1xuICBlbmRQb3M6IFRIUkVFLlZlY3RvcjM7XG4gIHN0YXJ0Um90OiBUSFJFRS5FdWxlcjtcbiAgdGFyZ2V0Um90WDogbnVtYmVyO1xuICB0YXJnZXRSb3RZOiBudW1iZXI7XG4gIHNwaW5UdXJuc1g6IG51bWJlcjtcbiAgc3BpblR1cm5zWTogbnVtYmVyO1xuICBib3VuY2VQaGFzZTogbnVtYmVyO1xufVxuXG4vKipcbiAqIE1hcHMgZGhheWFrYXR0YWkgZmFjZSB2YWx1ZSAoMCwgMSwgMiwgMyBkb3RzKSB0byB0aGUgWC1heGlzIHJvdGF0aW9uXG4gKiB0aGF0IHB1dHMgdGhhdCBmYWNlIHBvaW50aW5nIHN0cmFpZ2h0IFVQICgrWSkgdG93YXJkIHRoZSB0cmF5IGNhbWVyYS5cbiAqIFZlcmlmaWVkIGFnYWluc3QgZGhheWFrYXR0YWkuZ2xiIGdlb21ldHJ5OlxuICogICAwIGRvdHMgKGJsYW5rKSA9ICtZIGZhY2UgLT4gcm90WCA9IDBcbiAqICAgMSBkb3QgICAgICAgICAgPSAtWiBmYWNlIC0+IHJvdFggPSArUEkvMlxuICogICAyIGRvdHMgICAgICAgICA9IC1ZIGZhY2UgLT4gcm90WCA9IFBJXG4gKiAgIDMgZG90cyAgICAgICAgID0gK1ogZmFjZSAtPiByb3RYID0gLVBJLzJcbiAqL1xuZnVuY3Rpb24gZmFjZVRvVGFyZ2V0Um90WChmYWNlOiAwIHwgMSB8IDIgfCAzKTogbnVtYmVyIHtcbiAgc3dpdGNoIChmYWNlKSB7XG4gICAgY2FzZSAwOlxuICAgICAgcmV0dXJuIDA7XG4gICAgY2FzZSAxOlxuICAgICAgcmV0dXJuIE1hdGguUEkgKiAwLjU7XG4gICAgY2FzZSAyOlxuICAgICAgcmV0dXJuIE1hdGguUEk7XG4gICAgY2FzZSAzOlxuICAgICAgcmV0dXJuIC1NYXRoLlBJICogMC41O1xuICB9XG59XG5cbmV4cG9ydCBjbGFzcyBEaWNlVHJheTNEIHtcbiAgcHJpdmF0ZSBjYW52YXM6IEhUTUxDYW52YXNFbGVtZW50O1xuICBwcml2YXRlIHJlbmRlcmVyOiBUSFJFRS5XZWJHTFJlbmRlcmVyO1xuICBwcml2YXRlIHNjZW5lOiBUSFJFRS5TY2VuZTtcbiAgcHJpdmF0ZSBjYW1lcmE6IFRIUkVFLlBlcnNwZWN0aXZlQ2FtZXJhO1xuICBwcml2YXRlIGRpZTE6IFRIUkVFLk9iamVjdDNEIHwgbnVsbCA9IG51bGw7XG4gIHByaXZhdGUgZGllMjogVEhSRUUuT2JqZWN0M0QgfCBudWxsID0gbnVsbDtcblxuICBwcml2YXRlIHJvbGxpbmcgPSBmYWxzZTtcbiAgcHJpdmF0ZSByb2xsRWxhcHNlZCA9IDA7XG4gIHByaXZhdGUgcmVhZG9ubHkgcm9sbER1cmF0aW9uID0gMC44ODtcbiAgcHJpdmF0ZSBhbmltczogRGllQW5pbVtdID0gW107XG4gIHByaXZhdGUgb25Sb2xsQ29tcGxldGU6ICgoKSA9PiB2b2lkKSB8IG51bGwgPSBudWxsO1xuICBwcml2YXRlIGlkbGVUaW1lID0gMDtcblxuICBjb25zdHJ1Y3RvcihjYW52YXM6IEhUTUxDYW52YXNFbGVtZW50KSB7XG4gICAgdGhpcy5jYW52YXMgPSBjYW52YXM7XG4gICAgdGhpcy5yZW5kZXJlciA9IG5ldyBUSFJFRS5XZWJHTFJlbmRlcmVyKHtcbiAgICAgIGNhbnZhcyxcbiAgICAgIGFudGlhbGlhczogdHJ1ZSxcbiAgICAgIGFscGhhOiB0cnVlLFxuICAgICAgcG93ZXJQcmVmZXJlbmNlOiAnaGlnaC1wZXJmb3JtYW5jZScsXG4gICAgfSk7XG4gICAgdGhpcy5yZW5kZXJlci5zZXRQaXhlbFJhdGlvKE1hdGgubWluKHdpbmRvdy5kZXZpY2VQaXhlbFJhdGlvIHx8IDEsIDIpKTtcbiAgICB0aGlzLnJlbmRlcmVyLm91dHB1dENvbG9yU3BhY2UgPSBUSFJFRS5TUkdCQ29sb3JTcGFjZTtcbiAgICB0aGlzLnJlbmRlcmVyLnRvbmVNYXBwaW5nID0gVEhSRUUuQUNFU0ZpbG1pY1RvbmVNYXBwaW5nO1xuICAgIHRoaXMucmVuZGVyZXIudG9uZU1hcHBpbmdFeHBvc3VyZSA9IDEuMjU7XG4gICAgdGhpcy5yZW5kZXJlci5zaGFkb3dNYXAuZW5hYmxlZCA9IHRydWU7XG4gICAgdGhpcy5yZW5kZXJlci5zaGFkb3dNYXAudHlwZSA9IFRIUkVFLlBDRlNoYWRvd01hcDtcblxuICAgIHRoaXMuc2NlbmUgPSBuZXcgVEhSRUUuU2NlbmUoKTtcblxuICAgIC8vIFNsaWdodCB0b3AtZG93biAzRCBhbmdsZSBsb29raW5nIGludG8gdGhlIHZlbHZldCBkaWNlIHRyYXlcbiAgICB0aGlzLmNhbWVyYSA9IG5ldyBUSFJFRS5QZXJzcGVjdGl2ZUNhbWVyYSgzNCwgMi4xLCAwLjEsIDMwKTtcbiAgICB0aGlzLmNhbWVyYS5wb3NpdGlvbi5zZXQoMCwgNi40LCAyLjMpO1xuICAgIHRoaXMuY2FtZXJhLmxvb2tBdCgwLCAwLjEsIDApO1xuXG4gICAgLy8gV2FybSBzdHVkaW8gbGlnaHRpbmcgZm9yIGdsZWFtaW5nIG1ldGFsbGljIGJyYXNzIGRpY2VcbiAgICBjb25zdCBoZW1pID0gbmV3IFRIUkVFLkhlbWlzcGhlcmVMaWdodCgweGZmZjRkNiwgMHgzYjIzMTAsIDEuODUpO1xuICAgIHRoaXMuc2NlbmUuYWRkKGhlbWkpO1xuXG4gICAgY29uc3Qga2V5ID0gbmV3IFRIUkVFLkRpcmVjdGlvbmFsTGlnaHQoMHhmZmU5YmEsIDMuMik7XG4gICAga2V5LnBvc2l0aW9uLnNldCgyLjgsIDcuNSwgMy4yKTtcbiAgICBrZXkuY2FzdFNoYWRvdyA9IHRydWU7XG4gICAga2V5LnNoYWRvdy5tYXBTaXplLnNldCg1MTIsIDUxMik7XG4gICAga2V5LnNoYWRvdy5jYW1lcmEubGVmdCA9IC00O1xuICAgIGtleS5zaGFkb3cuY2FtZXJhLnJpZ2h0ID0gNDtcbiAgICBrZXkuc2hhZG93LmNhbWVyYS50b3AgPSAzO1xuICAgIGtleS5zaGFkb3cuY2FtZXJhLmJvdHRvbSA9IC0zO1xuICAgIHRoaXMuc2NlbmUuYWRkKGtleSk7XG5cbiAgICBjb25zdCByaW0gPSBuZXcgVEhSRUUuRGlyZWN0aW9uYWxMaWdodCgweGZmY2Y3MCwgMS40KTtcbiAgICByaW0ucG9zaXRpb24uc2V0KC0zLjUsIDQuMCwgLTIuNSk7XG4gICAgdGhpcy5zY2VuZS5hZGQocmltKTtcblxuICAgIC8vIFNoYWRvdy1jYXRjaGluZyB0cmFuc3BhcmVudCBmbG9vciBwbGFuZSBpbnNpZGUgdGhlIHZlbHZldCB0cmF5XG4gICAgY29uc3Qgc2hhZG93UGxhbmUgPSBuZXcgVEhSRUUuTWVzaChcbiAgICAgIG5ldyBUSFJFRS5QbGFuZUdlb21ldHJ5KDEyLCA2KSxcbiAgICAgIG5ldyBUSFJFRS5TaGFkb3dNYXRlcmlhbCh7IG9wYWNpdHk6IDAuNDIgfSlcbiAgICApO1xuICAgIHNoYWRvd1BsYW5lLnJvdGF0aW9uLnggPSAtTWF0aC5QSSAvIDI7XG4gICAgc2hhZG93UGxhbmUucG9zaXRpb24ueSA9IDA7XG4gICAgc2hhZG93UGxhbmUucmVjZWl2ZVNoYWRvdyA9IHRydWU7XG4gICAgdGhpcy5zY2VuZS5hZGQoc2hhZG93UGxhbmUpO1xuXG4gICAgY2FudmFzLmFkZEV2ZW50TGlzdGVuZXIoJ3dlYmdsY29udGV4dGxvc3QnLCAoZSkgPT4gZS5wcmV2ZW50RGVmYXVsdCgpKTtcbiAgICB0aGlzLnJlc2l6ZSgpO1xuICB9XG5cbiAgcHVibGljIGFzeW5jIGxvYWRNb2RlbHMoKTogUHJvbWlzZTx2b2lkPiB7XG4gICAgY29uc3QgbG9hZGVyID0gbmV3IEdMVEZMb2FkZXIoKTtcbiAgICBsZXQgYmFzZURpZTogVEhSRUUuT2JqZWN0M0Q7XG4gICAgdHJ5IHtcbiAgICAgIGNvbnN0IGdsdGYgPSBhd2FpdCBsb2FkZXIubG9hZEFzeW5jKCdhc3NldHMvbW9kZWxzL2RoYXlha2F0dGFpLmdsYicpO1xuICAgICAgYmFzZURpZSA9IGdsdGYuc2NlbmU7XG4gICAgfSBjYXRjaCB7XG4gICAgICBiYXNlRGllID0gdGhpcy5jcmVhdGVGYWxsYmFja0RpZSgpO1xuICAgIH1cblxuICAgIGNvbnN0IHNldHVwRGllID0gKHg6IG51bWJlciwgejogbnVtYmVyLCByb3RZOiBudW1iZXIsIGluaXRpYWxGYWNlOiAwIHwgMSB8IDIgfCAzKSA9PiB7XG4gICAgICBjb25zdCBkID0gYmFzZURpZS5jbG9uZSh0cnVlKTtcbiAgICAgIGQudHJhdmVyc2UoKG9iaikgPT4ge1xuICAgICAgICBpZiAoKG9iaiBhcyBUSFJFRS5NZXNoKS5pc01lc2gpIHtcbiAgICAgICAgICBjb25zdCBtID0gb2JqIGFzIFRIUkVFLk1lc2g7XG4gICAgICAgICAgbS5jYXN0U2hhZG93ID0gdHJ1ZTtcbiAgICAgICAgICBtLnJlY2VpdmVTaGFkb3cgPSB0cnVlO1xuICAgICAgICB9XG4gICAgICB9KTtcbiAgICAgIGQucG9zaXRpb24uc2V0KHgsIDAuMzksIHopO1xuICAgICAgZC5yb3RhdGlvbi5zZXQoZmFjZVRvVGFyZ2V0Um90WChpbml0aWFsRmFjZSksIHJvdFksIDApO1xuICAgICAgdGhpcy5zY2VuZS5hZGQoZCk7XG4gICAgICByZXR1cm4gZDtcbiAgICB9O1xuXG4gICAgdGhpcy5kaWUxID0gc2V0dXBEaWUoLTEuMzgsIC0wLjA1LCAwLjA4LCAxKTtcbiAgICB0aGlzLmRpZTIgPSBzZXR1cERpZSgxLjM4LCAwLjA4LCAtMC4xNCwgMik7XG4gIH1cblxuICBwcml2YXRlIGNyZWF0ZUZhbGxiYWNrRGllKCk6IFRIUkVFLkdyb3VwIHtcbiAgICBjb25zdCBnID0gbmV3IFRIUkVFLkdyb3VwKCk7XG4gICAgY29uc3QgYm94ID0gbmV3IFRIUkVFLk1lc2goXG4gICAgICBuZXcgVEhSRUUuQm94R2VvbWV0cnkoMi4zLCAwLjcyLCAwLjcyKSxcbiAgICAgIG5ldyBUSFJFRS5NZXNoU3RhbmRhcmRNYXRlcmlhbCh7IGNvbG9yOiAweGQ5YTczZSwgbWV0YWxuZXNzOiAwLjg1LCByb3VnaG5lc3M6IDAuMjggfSlcbiAgICApO1xuICAgIGcuYWRkKGJveCk7XG4gICAgcmV0dXJuIGc7XG4gIH1cblxuICBwdWJsaWMgcmVzaXplKCk6IHZvaWQge1xuICAgIGNvbnN0IHBhcmVudCA9IHRoaXMuY2FudmFzLnBhcmVudEVsZW1lbnQ7XG4gICAgaWYgKCFwYXJlbnQpIHJldHVybjtcbiAgICBjb25zdCB3ID0gTWF0aC5tYXgoMTIwLCBwYXJlbnQuY2xpZW50V2lkdGgpO1xuICAgIGNvbnN0IGggPSBNYXRoLm1heCg4MCwgcGFyZW50LmNsaWVudEhlaWdodCk7XG4gICAgdGhpcy5jYW1lcmEuYXNwZWN0ID0gdyAvIGg7XG4gICAgdGhpcy5jYW1lcmEudXBkYXRlUHJvamVjdGlvbk1hdHJpeCgpO1xuICAgIHRoaXMucmVuZGVyZXIuc2V0U2l6ZSh3LCBoLCBmYWxzZSk7XG4gIH1cblxuICBwdWJsaWMgc3RhcnRSb2xsKGQxOiAwIHwgMSB8IDIgfCAzLCBkMjogMCB8IDEgfCAyIHwgMywgb25Db21wbGV0ZTogKCkgPT4gdm9pZCk6IHZvaWQge1xuICAgIHRoaXMub25Sb2xsQ29tcGxldGUgPSBvbkNvbXBsZXRlO1xuICAgIHRoaXMucm9sbGluZyA9IHRydWU7XG4gICAgdGhpcy5yb2xsRWxhcHNlZCA9IDA7XG5cbiAgICBpZiAoIXRoaXMuZGllMSB8fCAhdGhpcy5kaWUyKSB7XG4gICAgICB0aGlzLnJvbGxpbmcgPSBmYWxzZTtcbiAgICAgIG9uQ29tcGxldGUoKTtcbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICBjb25zdCByMXkgPSAoTWF0aC5yYW5kb20oKSAtIDAuNSkgKiAwLjM4O1xuICAgIGNvbnN0IHIyeSA9IChNYXRoLnJhbmRvbSgpIC0gMC41KSAqIDAuMzg7XG5cbiAgICB0aGlzLmFuaW1zID0gW1xuICAgICAge1xuICAgICAgICBtZXNoOiB0aGlzLmRpZTEsXG4gICAgICAgIHN0YXJ0UG9zOiB0aGlzLmRpZTEucG9zaXRpb24uY2xvbmUoKSxcbiAgICAgICAgZW5kUG9zOiBuZXcgVEhSRUUuVmVjdG9yMygtMS4zOCArIChNYXRoLnJhbmRvbSgpIC0gMC41KSAqIDAuMjQsIDAuMzksIChNYXRoLnJhbmRvbSgpIC0gMC41KSAqIDAuMzgpLFxuICAgICAgICBzdGFydFJvdDogdGhpcy5kaWUxLnJvdGF0aW9uLmNsb25lKCksXG4gICAgICAgIHRhcmdldFJvdFg6IGZhY2VUb1RhcmdldFJvdFgoZDEpLFxuICAgICAgICB0YXJnZXRSb3RZOiByMXksXG4gICAgICAgIHNwaW5UdXJuc1g6IDMgKyBNYXRoLmZsb29yKE1hdGgucmFuZG9tKCkgKiAyKSxcbiAgICAgICAgc3BpblR1cm5zWTogMSxcbiAgICAgICAgYm91bmNlUGhhc2U6IDAuMCxcbiAgICAgIH0sXG4gICAgICB7XG4gICAgICAgIG1lc2g6IHRoaXMuZGllMixcbiAgICAgICAgc3RhcnRQb3M6IHRoaXMuZGllMi5wb3NpdGlvbi5jbG9uZSgpLFxuICAgICAgICBlbmRQb3M6IG5ldyBUSFJFRS5WZWN0b3IzKDEuMzggKyAoTWF0aC5yYW5kb20oKSAtIDAuNSkgKiAwLjI0LCAwLjM5LCAoTWF0aC5yYW5kb20oKSAtIDAuNSkgKiAwLjM4KSxcbiAgICAgICAgc3RhcnRSb3Q6IHRoaXMuZGllMi5yb3RhdGlvbi5jbG9uZSgpLFxuICAgICAgICB0YXJnZXRSb3RYOiBmYWNlVG9UYXJnZXRSb3RYKGQyKSxcbiAgICAgICAgdGFyZ2V0Um90WTogcjJ5LFxuICAgICAgICBzcGluVHVybnNYOiA0ICsgTWF0aC5mbG9vcihNYXRoLnJhbmRvbSgpICogMiksXG4gICAgICAgIHNwaW5UdXJuc1k6IC0xLFxuICAgICAgICBib3VuY2VQaGFzZTogMC4xOCxcbiAgICAgIH0sXG4gICAgXTtcbiAgfVxuXG4gIHB1YmxpYyB1cGRhdGUoZHQ6IG51bWJlcik6IHZvaWQge1xuICAgIHRoaXMuaWRsZVRpbWUgKz0gZHQ7XG5cbiAgICBpZiAodGhpcy5yb2xsaW5nKSB7XG4gICAgICB0aGlzLnJvbGxFbGFwc2VkICs9IGR0O1xuICAgICAgY29uc3QgdCA9IE1hdGgubWluKDEsIHRoaXMucm9sbEVsYXBzZWQgLyB0aGlzLnJvbGxEdXJhdGlvbik7XG4gICAgICBjb25zdCBlYXNlT3V0ID0gMSAtIE1hdGgucG93KDEgLSB0LCAzKTtcblxuICAgICAgZm9yIChjb25zdCBhIG9mIHRoaXMuYW5pbXMpIHtcbiAgICAgICAgLy8gSG9yaXpvbnRhbCBzbGlkZSBhY3Jvc3MgdmVsdmV0IHRyYXlcbiAgICAgICAgYS5tZXNoLnBvc2l0aW9uLnggPSBUSFJFRS5NYXRoVXRpbHMubGVycChhLnN0YXJ0UG9zLngsIGEuZW5kUG9zLngsIGVhc2VPdXQpO1xuICAgICAgICBhLm1lc2gucG9zaXRpb24ueiA9IFRIUkVFLk1hdGhVdGlscy5sZXJwKGEuc3RhcnRQb3MueiwgYS5lbmRQb3MueiwgZWFzZU91dCk7XG5cbiAgICAgICAgLy8gTXVsdGktYm91bmNlIHZlcnRpY2FsIGFyY1xuICAgICAgICBjb25zdCBib3VuY2UgPSBNYXRoLmFicyhNYXRoLnNpbigodCAqIDIuNiArIGEuYm91bmNlUGhhc2UpICogTWF0aC5QSSkpICogKDEgLSB0KSAqIDEuNDU7XG4gICAgICAgIGEubWVzaC5wb3NpdGlvbi55ID0gMC4zOSArIGJvdW5jZTtcblxuICAgICAgICAvLyBUdW1ibGluZyByb3RhdGlvbiBzZXR0bGluZyBjbGVhbmx5IG9udG8gdGhlIHJvbGxlZCBmYWNlXG4gICAgICAgIGNvbnN0IHRvdGFsWCA9IGEudGFyZ2V0Um90WCArIGEuc3BpblR1cm5zWCAqIE1hdGguUEkgKiAyO1xuICAgICAgICBhLm1lc2gucm90YXRpb24ueCA9IFRIUkVFLk1hdGhVdGlscy5sZXJwKGEuc3RhcnRSb3QueCwgdG90YWxYLCBlYXNlT3V0KTtcbiAgICAgICAgYS5tZXNoLnJvdGF0aW9uLnkgPSBUSFJFRS5NYXRoVXRpbHMubGVycChhLnN0YXJ0Um90LnksIGEudGFyZ2V0Um90WSArIGEuc3BpblR1cm5zWSAqIE1hdGguUEkgKiAyLCBlYXNlT3V0KTtcbiAgICAgICAgYS5tZXNoLnJvdGF0aW9uLnogPSBNYXRoLnNpbih0ICogTWF0aC5QSSAqIDMpICogKDEgLSB0KSAqIDAuMzI7XG4gICAgICB9XG5cbiAgICAgIGlmICh0ID49IDEpIHtcbiAgICAgICAgZm9yIChjb25zdCBhIG9mIHRoaXMuYW5pbXMpIHtcbiAgICAgICAgICBhLm1lc2gucG9zaXRpb24uY29weShhLmVuZFBvcyk7XG4gICAgICAgICAgYS5tZXNoLnJvdGF0aW9uLnNldChhLnRhcmdldFJvdFgsIGEudGFyZ2V0Um90WSwgMCk7XG4gICAgICAgIH1cbiAgICAgICAgdGhpcy5yb2xsaW5nID0gZmFsc2U7XG4gICAgICAgIGNvbnN0IGNiID0gdGhpcy5vblJvbGxDb21wbGV0ZTtcbiAgICAgICAgdGhpcy5vblJvbGxDb21wbGV0ZSA9IG51bGw7XG4gICAgICAgIGNiPy4oKTtcbiAgICAgIH1cbiAgICB9IGVsc2UgaWYgKHRoaXMuZGllMSAmJiB0aGlzLmRpZTIpIHtcbiAgICAgIC8vIFZlcnkgZ2VudGxlIGdsZWFtaW5nIGJyZWF0aGluZyB0aWx0IHdoaWxlIHdhaXRpbmcgZm9yIHRhcFxuICAgICAgdGhpcy5kaWUxLnBvc2l0aW9uLnkgPSAwLjM5ICsgTWF0aC5zaW4odGhpcy5pZGxlVGltZSAqIDIuMikgKiAwLjAxMjtcbiAgICAgIHRoaXMuZGllMi5wb3NpdGlvbi55ID0gMC4zOSArIE1hdGguc2luKHRoaXMuaWRsZVRpbWUgKiAyLjIgKyAxLjEpICogMC4wMTI7XG4gICAgfVxuXG4gICAgdGhpcy5yZW5kZXJlci5yZW5kZXIodGhpcy5zY2VuZSwgdGhpcy5jYW1lcmEpO1xuICB9XG59XG4iLCAiaW1wb3J0IEVuZ2luZSBmcm9tICcuLi9lbmdpbmUuanMnO1xuaW1wb3J0IHsgUEFMRVRURV9CWV9JRCwgUExBWUVSX1BBTEVUVEVTIH0gZnJvbSAnLi4vYm9hcmREYXRhJztcbmltcG9ydCB7IHNhZmVMb2FkU2V0dGluZywgc2FmZVNhdmVTZXR0aW5nIH0gZnJvbSAnLi4vcGxhdGZvcm0nO1xuXG5jb25zdCBFID0gRW5naW5lO1xuZXhwb3J0IGNvbnN0ICQgPSAoaWQ6IHN0cmluZykgPT4gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoaWQpIGFzIEhUTUxFbGVtZW50O1xuZXhwb3J0IGNvbnN0IGVzYyA9IChzOiB1bmtub3duKSA9PlxuICBTdHJpbmcocykucmVwbGFjZSgvWyY8PlwiXS9nLCAoYykgPT4gKHsgJyYnOiAnJmFtcDsnLCAnPCc6ICcmbHQ7JywgJz4nOiAnJmd0OycsICdcIic6ICcmcXVvdDsnIH1bY10gYXMgc3RyaW5nKSk7XG5leHBvcnQgY29uc3Qgb3JkaW5hbCA9IChuOiBudW1iZXIpID0+IG4gKyAoKHsgMTogJ3N0JywgMjogJ25kJywgMzogJ3JkJyB9IGFzIFJlY29yZDxudW1iZXIsIHN0cmluZz4pW25dIHx8ICd0aCcpO1xuXG4vKiogVGhlIGNvbXB1dGVyIHBsYXllcidzIGljb24sIHRoZSBzYW1lIHBpY3R1cmUgYXMgaW4gdGhlIDJEIGdhbWUuICovXG5leHBvcnQgY29uc3QgQk9UID0gJzxpbWcgY2xhc3M9XCJib3RcIiBzcmM9XCJhc3NldHMvaW1hZ2VzL3JvYm90LnN2Z1wiIGFsdD1cImNvbXB1dGVyXCI+JztcblxuZXhwb3J0IGNvbnN0IE5BTUVTOiBSZWNvcmQ8c3RyaW5nLCBzdHJpbmc+ID0gT2JqZWN0LmZyb21FbnRyaWVzKFBMQVlFUl9QQUxFVFRFUy5tYXAoKHApID0+IFtwLmlkLCBwLm5hbWVdKSk7XG5jb25zdCBjc3NPZiA9IChjb2xvcjogc3RyaW5nKSA9PiBQQUxFVFRFX0JZX0lELmdldChjb2xvcik/LmNzc0NvbG9yID8/ICcjYzhhMDUwJztcbi8qKiBBIHJvdW5kIGpld2VsIHN3YXRjaCBmb3IgYSBwYXduIGNvbG91ciAoc3RhbmRzIGluIGZvciB0aGUgMkQgZ2FtZSdzIGNvaW4gcGljdHVyZSkuICovXG5leHBvcnQgY29uc3QgZ2VtID0gKGNvbG9yOiBzdHJpbmcsIGNscyA9ICdnZW0nKSA9PiBgPHNwYW4gY2xhc3M9XCIke2Nsc31cIiBzdHlsZT1cIi0tZ2VtOiR7Y3NzT2YoY29sb3IpfVwiPjwvc3Bhbj5gO1xuXG5leHBvcnQgaW50ZXJmYWNlIFNlYXQge1xuICBjb2xvcjogc3RyaW5nO1xuICBuYW1lOiBzdHJpbmc7XG4gIGF1dG86IGJvb2xlYW47XG59XG5leHBvcnQgaW50ZXJmYWNlIFNldHVwU3RhdGUge1xuICBjb3VudDogbnVtYmVyO1xuICBzZWF0czogU2VhdFtdO1xufVxuXG5jb25zdCBTRVRVUF9LRVkgPSAncHAzZF9zZXR1cCc7XG5jb25zdCBpc0RlZmF1bHROYW1lID0gKG46IHN0cmluZykgPT4gIW4gfHwgT2JqZWN0LnZhbHVlcyhOQU1FUykuaW5jbHVkZXMobikgfHwgWydHb2xkJywgJ1B1cnBsZSddLmluY2x1ZGVzKG4pO1xuXG5leHBvcnQgY2xhc3MgSHVkQ29udHJvbGxlciB7XG4gIHByaXZhdGUgYmFubmVyVGltZXI6IG51bWJlciB8IG51bGwgPSBudWxsO1xuICBwcml2YXRlIHRvYXN0VGltZXI6IG51bWJlciB8IG51bGwgPSBudWxsO1xuICBwdWJsaWMgc2VhdHNTdDogU2V0dXBTdGF0ZSA9IHRoaXMubG9hZFNlYXRzKCk7XG5cbiAgY29uc3RydWN0b3IoKSB7XG4gICAgJCgnc2xTJykuaW5uZXJIVE1MID0gT2JqZWN0LmVudHJpZXMoRS5TTkFLRVMgYXMgUmVjb3JkPHN0cmluZywgbnVtYmVyPilcbiAgICAgIC5tYXAoKFthLCBiXSkgPT4gYDxzcGFuPlx1RDgzRFx1REMwRCAke2F9IFx1MjE5MiAke2J9PC9zcGFuPmApXG4gICAgICAuam9pbignJyk7XG4gICAgJCgnc2xMJykuaW5uZXJIVE1MID0gT2JqZWN0LmVudHJpZXMoRS5MQURERVJTIGFzIFJlY29yZDxzdHJpbmcsIG51bWJlcj4pXG4gICAgICAubWFwKChbYSwgYl0pID0+IGA8c3Bhbj5cdUQ4M0VcdURFOUMgJHthfSBcdTIxOTIgJHtifTwvc3Bhbj5gKVxuICAgICAgLmpvaW4oJycpO1xuICAgICgkKCdwQ291bnQnKSBhcyBIVE1MU2VsZWN0RWxlbWVudCkub25jaGFuZ2UgPSAoKSA9PiB7XG4gICAgICB0aGlzLnNlYXRzU3QuY291bnQgPSArKCQoJ3BDb3VudCcpIGFzIEhUTUxTZWxlY3RFbGVtZW50KS52YWx1ZTtcbiAgICAgIHRoaXMuc2F2ZVNlYXRzKCk7XG4gICAgICB0aGlzLmRyYXdTZWF0cygpO1xuICAgIH07XG4gICAgJCgncGlja0Nsb3NlJykub25jbGljayA9ICgpID0+IHRoaXMuaGlkZSgncGlja08nKTtcbiAgICBkb2N1bWVudC5xdWVyeVNlbGVjdG9yQWxsPEhUTUxJbnB1dEVsZW1lbnQ+KCdpbnB1dFtuYW1lPW1vZGVdJykuZm9yRWFjaCgocikgPT4ge1xuICAgICAgci5vbmNoYW5nZSA9ICgpID0+XG4gICAgICAgIFsnckVhY2gnLCAnclRvdGFsJ10uZm9yRWFjaCgoaWQpID0+ICQoaWQpLmNsYXNzTGlzdC50b2dnbGUoJ3MnLCAoJChpZCkucXVlcnlTZWxlY3RvcignaW5wdXQnKSBhcyBIVE1MSW5wdXRFbGVtZW50KS5jaGVja2VkKSk7XG4gICAgfSk7XG4gIH1cblxuICAvLyAtLS0tLS0tLS0tLS0tLS0tIG92ZXJsYXlzIC0tLS0tLS0tLS0tLS0tLS1cbiAgcHVibGljIHNob3coaWQ6IHN0cmluZyk6IHZvaWQge1xuICAgICQoaWQpLmNsYXNzTGlzdC5hZGQoJ3Nob3cnKTtcbiAgICBjb25zdCBjYXJkID0gJChpZCkucXVlcnlTZWxlY3RvcignLnRlbXBsZS1tb2RhbCcpIGFzIEhUTUxFbGVtZW50IHwgbnVsbDtcbiAgICBpZiAoY2FyZCkgY2FyZC5zY3JvbGxUb3AgPSAwO1xuICB9XG4gIHB1YmxpYyBoaWRlKGlkOiBzdHJpbmcpOiB2b2lkIHtcbiAgICAkKGlkKS5jbGFzc0xpc3QucmVtb3ZlKCdzaG93Jyk7XG4gIH1cbiAgcHVibGljIHNob3duKGlkOiBzdHJpbmcpOiBib29sZWFuIHtcbiAgICByZXR1cm4gJChpZCkuY2xhc3NMaXN0LmNvbnRhaW5zKCdzaG93Jyk7XG4gIH1cbiAgcHVibGljIG92ZXJsYXlPcGVuKCk6IGJvb2xlYW4ge1xuICAgIHJldHVybiAhIWRvY3VtZW50LnF1ZXJ5U2VsZWN0b3IoJy5vdmVybGF5LnNob3cnKTtcbiAgfVxuICBwdWJsaWMgY2xvc2VPdmVybGF5cygpOiB2b2lkIHtcbiAgICBkb2N1bWVudC5xdWVyeVNlbGVjdG9yQWxsKCcub3ZlcmxheS5zaG93JykuZm9yRWFjaCgobykgPT4gby5jbGFzc0xpc3QucmVtb3ZlKCdzaG93JykpO1xuICB9XG5cbiAgcHVibGljIHRvYXN0KHQ6IHN0cmluZywgbXMgPSAyNjAwKTogdm9pZCB7XG4gICAgY29uc3QgZWwgPSAkKCd0b2FzdCcpO1xuICAgIGVsLnRleHRDb250ZW50ID0gdDtcbiAgICBlbC5jbGFzc0xpc3QuYWRkKCdvbicpO1xuICAgIGlmICh0aGlzLnRvYXN0VGltZXIgIT09IG51bGwpIHdpbmRvdy5jbGVhclRpbWVvdXQodGhpcy50b2FzdFRpbWVyKTtcbiAgICB0aGlzLnRvYXN0VGltZXIgPSB3aW5kb3cuc2V0VGltZW91dCgoKSA9PiBlbC5jbGFzc0xpc3QucmVtb3ZlKCdvbicpLCBtcyk7XG4gIH1cblxuICBwdWJsaWMgc2hvd0Jhbm5lcih0ZXh0OiBzdHJpbmcsIHZhcmlhbnQ6ICdkZWZhdWx0JyB8ICdzbmFrZScgfCAnbGFkZGVyJyA9ICdkZWZhdWx0JywgZHVyYXRpb25NcyA9IDI2MDApOiB2b2lkIHtcbiAgICBjb25zdCBiID0gJCgnZXZlbnQtYmFubmVyJyk7XG4gICAgYi50ZXh0Q29udGVudCA9IHRleHQ7XG4gICAgYi5jbGFzc05hbWUgPSBgdmlzaWJsZSAke3ZhcmlhbnQgPT09ICdkZWZhdWx0JyA/ICcnIDogdmFyaWFudH1gO1xuICAgIGlmICh0aGlzLmJhbm5lclRpbWVyICE9PSBudWxsKSB3aW5kb3cuY2xlYXJUaW1lb3V0KHRoaXMuYmFubmVyVGltZXIpO1xuICAgIHRoaXMuYmFubmVyVGltZXIgPSB3aW5kb3cuc2V0VGltZW91dCgoKSA9PiB7XG4gICAgICBiLmNsYXNzTGlzdC5yZW1vdmUoJ3Zpc2libGUnKTtcbiAgICAgIHRoaXMuYmFubmVyVGltZXIgPSBudWxsO1xuICAgIH0sIGR1cmF0aW9uTXMpO1xuICB9XG5cbiAgcHVibGljIGNvbmZpcm1Cb3godGl0bGU6IHN0cmluZywgbXNnOiBzdHJpbmcsIG9rID0gJ09LJywgY2FuY2VsOiBzdHJpbmcgfCBudWxsID0gJ0NhbmNlbCcpOiBQcm9taXNlPGJvb2xlYW4+IHtcbiAgICByZXR1cm4gbmV3IFByb21pc2UoKHJlcykgPT4ge1xuICAgICAgJCgnY29uZlQnKS50ZXh0Q29udGVudCA9IHRpdGxlO1xuICAgICAgJCgnY29uZlAnKS50ZXh0Q29udGVudCA9IG1zZztcbiAgICAgICQoJ2NvbmZPaycpLnRleHRDb250ZW50ID0gb2s7XG4gICAgICAkKCdjb25mTm8nKS50ZXh0Q29udGVudCA9IGNhbmNlbCB8fCAnJztcbiAgICAgICQoJ2NvbmZObycpLnN0eWxlLmRpc3BsYXkgPSBjYW5jZWwgPyAnJyA6ICdub25lJztcbiAgICAgIHRoaXMuc2hvdygnY29uZk8nKTtcbiAgICAgIGNvbnN0IGRvbmUgPSAodjogYm9vbGVhbikgPT4ge1xuICAgICAgICB0aGlzLmhpZGUoJ2NvbmZPJyk7XG4gICAgICAgICQoJ2NvbmZPaycpLm9uY2xpY2sgPSAkKCdjb25mTm8nKS5vbmNsaWNrID0gbnVsbDtcbiAgICAgICAgcmVzKHYpO1xuICAgICAgfTtcbiAgICAgICQoJ2NvbmZPaycpLm9uY2xpY2sgPSAoKSA9PiBkb25lKHRydWUpO1xuICAgICAgJCgnY29uZk5vJykub25jbGljayA9ICgpID0+IGRvbmUoZmFsc2UpO1xuICAgIH0pO1xuICB9XG5cbiAgLy8gLS0tLS0tLS0tLS0tLS0tLSBzaWRlIHBhbmVsIC0tLS0tLS0tLS0tLS0tLS1cbiAgLyoqIERyYXdzIHRoZSBwbGF5ZXIgY2FyZHMsIHJvbGwgc3RyaXAsIGRpY2UgcHJvbXB0IGFuZCB0dXJuIGNhcmQgZnJvbSB0aGUgZW5naW5lIHN0YXRlIChhcyB0aGUgMkQgcmVmcmVzaCgpKS4gKi9cbiAgcHVibGljIHJlbmRlcihvOiB7XG4gICAgZzogYW55O1xuICAgIGRpc3A6IG51bWJlcltdO1xuICAgIGJ1c3k6IGJvb2xlYW47XG4gICAgYWN0b3I6IG51bWJlcjtcbiAgICBjYW5Sb2xsOiBib29sZWFuO1xuICAgIGNwdVJvbGxpbmc6IGJvb2xlYW47XG4gICAgbWVzc2FnZTogc3RyaW5nO1xuICAgIHJvbGxWYWw6IHN0cmluZztcbiAgfSk6IHZvaWQge1xuICAgIGNvbnN0IHsgZyB9ID0gbztcbiAgICBjb25zdCB0aSA9IG8uYnVzeSA/IG8uYWN0b3IgOiBnLnR1cm47XG4gICAgY29uc3QgcCA9IGcucGxheWVyc1t0aV07XG5cbiAgICAvLyBwbGF5ZXIgY2FyZHNcbiAgICBjb25zdCBncmlkID0gJCgncGxheWVycy1ncmlkJyk7XG4gICAgZ3JpZC5pbm5lckhUTUwgPSAnJztcbiAgICBnLnBsYXllcnMuZm9yRWFjaCgocTogYW55LCBpOiBudW1iZXIpID0+IHtcbiAgICAgIGNvbnN0IHBvcyA9IG8uYnVzeSA/IG8uZGlzcFtpXSA6IHEucG9zO1xuICAgICAgY29uc3QgcmsgPSBxLnJhbmsgJiYgIShvLmJ1c3kgJiYgaSA9PT0gdGkpID8gcS5yYW5rIDogbnVsbDtcbiAgICAgIGNvbnN0IHN0ID0gcmsgPyBgXHVEODNDXHVERkM2ICR7b3JkaW5hbChyayl9YCA6IHBvcyA9PT0gMCA/ICdcdTIzRjMgbmVlZHMgMScgOiBwb3MgPj0gRS5aT05FID8gYCR7cG9zfSBcdTAwQjcgMXMgb25seWAgOiBgU3F1YXJlICR7cG9zfWA7XG4gICAgICBjb25zdCBkID0gZG9jdW1lbnQuY3JlYXRlRWxlbWVudCgnZGl2Jyk7XG4gICAgICBkLmNsYXNzTmFtZSA9ICdwbGF5ZXItY2FyZCcgKyAoaSA9PT0gdGkgJiYgIWcub3ZlciA/ICcgYWN0aXZlJyA6ICcnKSArIChyayA/ICcgZmluaXNoZWQnIDogJycpO1xuICAgICAgZC5pbm5lckhUTUwgPSBgJHtnZW0ocS5jb2xvciwgJ2NvaW4tc3dhdGNoJyl9PGRpdiBjbGFzcz1cInBsYXllci1tZXRhXCI+PGRpdiBjbGFzcz1cInBsYXllci1uYW1lLXJvd1wiPiR7cS5hdXRvID8gQk9UIDogJyd9PHNwYW4gY2xhc3M9XCJwbmFtZVwiPiR7ZXNjKHEubmFtZSl9PC9zcGFuPjwvZGl2PjxkaXYgY2xhc3M9XCJwbGF5ZXItcG9zXCI+JHtzdH08L2Rpdj48L2Rpdj5gO1xuICAgICAgZ3JpZC5hcHBlbmRDaGlsZChkKTtcbiAgICB9KTtcblxuICAgIC8vIHJvbGwgc3RyaXBcbiAgICBjb25zdCBzID0gRS5zdHJpcChnKTtcbiAgICBjb25zdCBjaGlwcyA9ICQoJ3JvbGwtY2hpcHMnKTtcbiAgICBjb25zdCBub3RlcyA9ICQoJ3JvbGwtbm90ZXMnKTtcbiAgICBjaGlwcy5pbm5lckhUTUwgPSAnJztcbiAgICBub3Rlcy5pbm5lckhUTUwgPSAnJztcbiAgICBpZiAoIXMpIHtcbiAgICAgICQoJ3JvbGxzLXRpdGxlJykudGV4dENvbnRlbnQgPSAnUm9sbHMnO1xuICAgICAgJCgncm9sbHMtc3RhdHVzJykudGV4dENvbnRlbnQgPSAnJztcbiAgICB9IGVsc2Uge1xuICAgICAgJCgncm9sbHMtdGl0bGUnKS50ZXh0Q29udGVudCA9IGAke2cucGxheWVyc1tzLnBdLm5hbWV9J3Mgcm9sbHNgO1xuICAgICAgJCgncm9sbHMtc3RhdHVzJykudGV4dENvbnRlbnQgPSBzLmxpdmUgPyAncm9sbGluZ1x1MjAyNicgOiAndHVybiBvdmVyJztcbiAgICAgIHMucm9sbHMuZm9yRWFjaCgocjogYW55LCBrOiBudW1iZXIpID0+IHtcbiAgICAgICAgaWYgKGspIHtcbiAgICAgICAgICBjb25zdCBzcCA9IGRvY3VtZW50LmNyZWF0ZUVsZW1lbnQoJ3NwYW4nKTtcbiAgICAgICAgICBzcC5jbGFzc05hbWUgPSAncm9sbC1zZXAnO1xuICAgICAgICAgIHNwLnRleHRDb250ZW50ID0gZy5tb2RlID09PSAndG90YWwnID8gJysnIDogJ1x1MjAzQSc7XG4gICAgICAgICAgY2hpcHMuYXBwZW5kQ2hpbGQoc3ApO1xuICAgICAgICB9XG4gICAgICAgIGNvbnN0IGMgPSBkb2N1bWVudC5jcmVhdGVFbGVtZW50KCdzcGFuJyk7XG4gICAgICAgIGMuY2xhc3NOYW1lID0gJ3JvbGwtY2hpcCAnICsgKHMud2FzdGVkICYmIHIuc3QgIT09ICdlbnRlcicgPyAndW51c2VkJyA6IHIuc3QpICsgKGsgPT09IHMucm9sbHMubGVuZ3RoIC0gMSA/ICcgbGFzdCcgOiAnJyk7XG4gICAgICAgIGMudGV4dENvbnRlbnQgPSBTdHJpbmcoci52KTtcbiAgICAgICAgYy50aXRsZSA9IHIubm90ZTtcbiAgICAgICAgY2hpcHMuYXBwZW5kQ2hpbGQoYyk7XG4gICAgICB9KTtcbiAgICAgIGlmIChnLm1vZGUgPT09ICd0b3RhbCcgfHwgcy53YXN0ZWQpIHtcbiAgICAgICAgY29uc3QgdCA9IGRvY3VtZW50LmNyZWF0ZUVsZW1lbnQoJ3NwYW4nKTtcbiAgICAgICAgdC5jbGFzc05hbWUgPSAncm9sbC10b3RhbCcgKyAocy53YXN0ZWQgPyAnIGJhZCcgOiAnJyk7XG4gICAgICAgIHQudGV4dENvbnRlbnQgPSBzLndhc3RlZCA/ICdXYXN0ZWQnIDogJ1RvdGFsICcgKyBzLnRvdGFsO1xuICAgICAgICBjaGlwcy5hcHBlbmRDaGlsZCh0KTtcbiAgICAgIH1cbiAgICAgIGNvbnN0IHVuID0gcy5yb2xscy5maWx0ZXIoKHI6IGFueSkgPT4gci5zdCA9PT0gJ3VudXNlZCcpO1xuICAgICAgbGV0IGh0bWwgPSAnJztcbiAgICAgIGlmIChzLnJvbGxzLnNvbWUoKHI6IGFueSkgPT4gci5zdCA9PT0gJ2VudGVyJykpIGh0bWwgKz0gJzEgXHUyMTkyIGVudGVyZWQuICc7XG4gICAgICBpZiAodW4ubGVuZ3RoKVxuICAgICAgICBodG1sICs9IHVuXG4gICAgICAgICAgLm1hcCgocjogYW55KSA9PiBgPHNwYW4gY2xhc3M9XCIke3Mud2FzdGVkICYmIHIubm90ZS5pbmNsdWRlcygnd2FzdGVkJykgPyAnYmFkJyA6ICcnfVwiPiR7ci52fSBub3QgdXNlZCAoJHtlc2Moci5ub3RlKX0pPC9zcGFuPmApXG4gICAgICAgICAgLmpvaW4oJyBcdTAwQjcgJyk7XG4gICAgICBpZiAoIXMubGl2ZSAmJiBnLm1vZGUgPT09ICd0b3RhbCcgJiYgIXMud2FzdGVkICYmIHMuZW5kICE9PSB1bmRlZmluZWQgJiYgcy5lbmQgIT09IHMuc3RhcnQpXG4gICAgICAgIGh0bWwgKz0gKGh0bWwgPyAnIFx1MDBCNyAnIDogJycpICsgYCR7cy5zdGFydCB8fCAnc3RhcnQnfSBcdTIxOTIgJHtzLmVuZH1gO1xuICAgICAgbm90ZXMuaW5uZXJIVE1MID0gaHRtbDtcbiAgICB9XG5cbiAgICAvLyBkaWNlIHRyYXlcbiAgICBjb25zdCBwYWwgPSBQQUxFVFRFX0JZX0lELmdldChwLmNvbG9yKTtcbiAgICBjb25zdCB0cmF5ID0gJCgnZGljZS10cmF5LXdyYXAnKTtcbiAgICBpZiAocGFsKSB0cmF5LnN0eWxlLnNldFByb3BlcnR5KCctLXZlbHZldC1hY2NlbnQnLCBwYWwudmVsdmV0SGV4KTtcbiAgICB0cmF5LmNsYXNzTGlzdC50b2dnbGUoJ2Rpc2FibGVkJywgIW8uY2FuUm9sbCk7XG4gICAgdHJheS5jbGFzc0xpc3QudG9nZ2xlKCdyZWFkeScsIG8uY2FuUm9sbCk7XG4gICAgJCgnZGljZS10b3RhbC1iYWRnZScpLnRleHRDb250ZW50ID0gby5yb2xsVmFsO1xuICAgIGNvbnN0IGNvYXJzZSA9IHdpbmRvdy5tYXRjaE1lZGlhPy4oJyhwb2ludGVyOiBjb2Fyc2UpJykubWF0Y2hlcyA/PyBmYWxzZTtcbiAgICAkKCdkaWNlLXByb21wdCcpLmlubmVySFRNTCA9IG8uY2FuUm9sbFxuICAgICAgPyBnLnNlcmllc1xuICAgICAgICA/ICdSb2xsIGFnYWluIFx1MjAxNCB0YXAgdGhlIGRpY2UnXG4gICAgICAgIDogY29hcnNlXG4gICAgICAgID8gJ1RhcCB0aGUgZGljZSB0byByb2xsJ1xuICAgICAgICA6ICdUYXAgdGhlIGRpY2Ugb3IgcHJlc3MgU3BhY2UnXG4gICAgICA6IG8uY3B1Um9sbGluZyAmJiAhby5idXN5XG4gICAgICA/IGAke0JPVH0ke2VzYyhwLm5hbWUpfSBpcyByb2xsaW5nXHUyMDI2YFxuICAgICAgOiAnJztcblxuICAgIC8vIE5leHQgYnV0dG9uICh3aGVuIGF1dG8tcGFzcyBpcyBvZmYpXG4gICAgJCgnbmV4dEJ0bicpLmNsYXNzTGlzdC50b2dnbGUoJ3Nob3cnLCBnLnBoYXNlID09PSAnbmV4dCcgJiYgIW8uYnVzeSk7XG5cbiAgICAvLyB0dXJuIGNhcmRcbiAgICAkKCd0dXJuLXN3YXRjaCcpLnN0eWxlLnNldFByb3BlcnR5KCctLWdlbScsIHBhbD8uY3NzQ29sb3IgPz8gJyNjOGEwNTAnKTtcbiAgICAkKCd0dXJuLXBsYXllci10aXRsZScpLmlubmVySFRNTCA9IGcub3ZlciA/ICdHYW1lIG92ZXInIDogKHAuYXV0byA/IEJPVCA6ICcnKSArIGVzYyhwLm5hbWUpO1xuICAgICQoJ3R1cm4tZGV0YWlsJykudGV4dENvbnRlbnQgPSBvLm1lc3NhZ2U7XG5cbiAgICAvLyBoZWFkZXIgKyBtZW51IGxhYmVsc1xuICAgICQoJ21vZGVCYWRnZScpLnRleHRDb250ZW50ID0gZy5tb2RlID09PSAnZWFjaCcgPyAnRWFjaCByb2xsJyA6ICdGaW5hbCBjb3VudCc7XG4gICAgJCgnbUF1dG8nKS50ZXh0Q29udGVudCA9ICdBdXRvLXBhc3MgdG8gbmV4dCBwbGF5ZXI6ICcgKyAoZy5hdXRvUGFzcyA/ICdPbicgOiAnT2ZmJyk7XG4gICAgJCgnbWVudU1vZGUnKS50ZXh0Q29udGVudCA9ICdDb2lucyBtb3ZlOiAnICsgKGcubW9kZSA9PT0gJ2VhY2gnID8gJ2ZvciBlYWNoIHJvbGwnIDogJ29uIGZpbmFsIGNvdW50JykgKyAnIChsb2NrZWQpJztcbiAgfVxuXG4gIHB1YmxpYyBzZXRUZXN0QmFkZ2UobjogbnVtYmVyKTogdm9pZCB7XG4gICAgY29uc3QgYiA9ICQoJ3Rlc3RCYWRnZScpO1xuICAgIGIudGV4dENvbnRlbnQgPSBgXHVEODNFXHVEREVBICR7bn1gO1xuICAgIGIudGl0bGUgPSBgJHtufSB0ZXN0IGRpY2UgdmFsdWVzIGxlZnRgO1xuICAgIGIuY2xhc3NMaXN0LnRvZ2dsZSgnb24nLCBuID4gMCk7XG4gIH1cblxuICAvLyAtLS0tLS0tLS0tLS0tLS0tIGFzayAvIHJhbmtzIC0tLS0tLS0tLS0tLS0tLS1cbiAgcHVibGljIHNob3dBc2soZzogYW55KTogdm9pZCB7XG4gICAgY29uc3QgbGVmdCA9IGcucGxheWVycy5maWx0ZXIoKHE6IGFueSkgPT4gcS5yYW5rID09IG51bGwpO1xuICAgIGNvbnN0IG5hbWVzID0gbGVmdC5tYXAoKHE6IGFueSkgPT4gcS5uYW1lKS5qb2luKCcsICcpO1xuICAgIGlmIChnLmFzayA9PT0gJ2xhc3QnKSB7XG4gICAgICAkKCdhc2tUJykudGV4dENvbnRlbnQgPSAnXHVEODNDXHVERkMxIE9uZSBwbGF5ZXIgbGVmdCc7XG4gICAgICAkKCdhc2tQJykuaW5uZXJIVE1MID0gYE9ubHkgPGI+JHtlc2MobGVmdFswXS5uYW1lKX08L2I+IGlzIHN0aWxsIHBsYXlpbmcuIERvIHlvdSB3YW50IHRvIGNvbnRpbnVlIGZvciAke2VzYyhsZWZ0WzBdLm5hbWUpfT9gO1xuICAgICAgJCgnYXNrWWVzJykudGV4dENvbnRlbnQgPSAnWWVzLCBjb250aW51ZSc7XG4gICAgfSBlbHNlIGlmIChnLmFzayA9PT0gJ2NwdUxhc3QnKSB7XG4gICAgICAkKCdhc2tUJykuaW5uZXJIVE1MID0gQk9UICsgJ09ubHkgdGhlIGNvbXB1dGVyIGlzIGxlZnQnO1xuICAgICAgJCgnYXNrUCcpLmlubmVySFRNTCA9IGBPbmx5IHRoZSBjb21wdXRlciBwbGF5ZXIgPGI+JHtlc2MobGVmdFswXS5uYW1lKX08L2I+IGlzIGxlZnQuIERvIHlvdSB3YW50IHRvIHdhdGNoIGl0IHBsYXkgdG8gdGhlIGVuZD9gO1xuICAgICAgJCgnYXNrWWVzJykudGV4dENvbnRlbnQgPSAnV2F0Y2ggaXQgcGxheSc7XG4gICAgfSBlbHNlIHtcbiAgICAgICQoJ2Fza1QnKS5pbm5lckhUTUwgPSBCT1QgKyAnT25seSBjb21wdXRlcnMgYXJlIGxlZnQnO1xuICAgICAgJCgnYXNrUCcpLmlubmVySFRNTCA9IGBBbGwgdGhlIHJlYWwgcGxheWVycyBoYXZlIGZpbmlzaGVkLiBPbmx5IHRoZSBjb21wdXRlciBwbGF5ZXJzICg8Yj4ke2VzYyhuYW1lcyl9PC9iPikgYXJlIGxlZnQuIERvIHlvdSB3YW50IHRvIHdhdGNoIHRoZSBjb21wdXRlcnMgcGxheT9gO1xuICAgICAgJCgnYXNrWWVzJykudGV4dENvbnRlbnQgPSAnV2F0Y2ggdGhlbSBwbGF5JztcbiAgICB9XG4gICAgdGhpcy5zaG93KCdhc2tPJyk7XG4gIH1cblxuICBwdWJsaWMgc2hvd1dpbihnOiBhbnkpOiB2b2lkIHtcbiAgICBjb25zdCByID0gJCgncmFua3MnKTtcbiAgICByLmlubmVySFRNTCA9ICcnO1xuICAgIFsuLi5nLnBsYXllcnNdXG4gICAgICAuc29ydCgoYTogYW55LCBiOiBhbnkpID0+IChhLnJhbmsgfHwgOTkpIC0gKGIucmFuayB8fCA5OSkgfHwgYi5wb3MgLSBhLnBvcylcbiAgICAgIC5mb3JFYWNoKChxOiBhbnkpID0+IHtcbiAgICAgICAgci5pbm5lckhUTUwgKz0gYDxkaXYgY2xhc3M9XCJyYW5rXCI+PHNwYW4gY2xhc3M9XCJtZWRhbFwiPiR7XG4gICAgICAgICAgcS5yYW5rID8gWydcdUQ4M0VcdURENDcnLCAnXHVEODNFXHVERDQ4JywgJ1x1RDgzRVx1REQ0OScsICc0XHVGRTBGXHUyMEUzJywgJzVcdUZFMEZcdTIwRTMnLCAnNlx1RkUwRlx1MjBFMycsICc3XHVGRTBGXHUyMEUzJ11bcS5yYW5rIC0gMV0gOiAnXHUyMDE0J1xuICAgICAgICB9PC9zcGFuPiR7Z2VtKHEuY29sb3IpfSA8c3BhbiBjbGFzcz1cInBuYW1lXCI+JHtxLmF1dG8gPyBCT1QgOiAnJ30ke2VzYyhxLm5hbWUpfTwvc3Bhbj48c3BhbiBjbGFzcz1cInJhbmstc3FcIj4ke3EucmFuayA/ICcnIDogJ3NxdWFyZSAnICsgcS5wb3N9PC9zcGFuPjwvZGl2PmA7XG4gICAgICB9KTtcbiAgICB0aGlzLnNob3coJ3dpbk8nKTtcbiAgfVxuXG4gIC8vIC0tLS0tLS0tLS0tLS0tLS0gc2V0dXA6IDJcdTIwMTM3IHBsYXllcnMsIGVhY2ggd2l0aCBvbmUgb2YgdGhlIDEwIHBhd25zIChubyB0d28gdGhlIHNhbWUpIC0tLS0tLS0tLS0tLS0tLS1cbiAgcHJpdmF0ZSBsb2FkU2VhdHMoKTogU2V0dXBTdGF0ZSB7XG4gICAgbGV0IHM6IFNldHVwU3RhdGUgfCBudWxsID0gbnVsbDtcbiAgICB0cnkge1xuICAgICAgcyA9IEpTT04ucGFyc2Uoc2FmZUxvYWRTZXR0aW5nKFNFVFVQX0tFWSwgJ251bGwnKSk7XG4gICAgfSBjYXRjaCB7XG4gICAgICBzID0gbnVsbDtcbiAgICB9XG4gICAgaWYgKCFzIHx8ICFBcnJheS5pc0FycmF5KHMuc2VhdHMpIHx8IHMuc2VhdHMubGVuZ3RoIDwgMikgcyA9IHsgY291bnQ6IDQsIHNlYXRzOiBbXSB9O1xuICAgIGNvbnN0IENPTE9SUzogc3RyaW5nW10gPSBFLkNPTE9SUztcbiAgICBDT0xPUlMuZm9yRWFjaCgoYykgPT4ge1xuICAgICAgaWYgKCFzIS5zZWF0cy5zb21lKCh4KSA9PiB4LmNvbG9yID09PSBjKSkgcyEuc2VhdHMucHVzaCh7IGNvbG9yOiBjLCBuYW1lOiBOQU1FU1tjXSwgYXV0bzogZmFsc2UgfSk7XG4gICAgfSk7XG4gICAgY29uc3QgbiA9IE1hdGgubWluKDcsIE1hdGgubWF4KDIsICtzLmNvdW50IHx8IDQpKTtcbiAgICBjb25zdCByZXN0ID0gcy5zZWF0cy5zbGljZShuKS5zb3J0KCh4LCB5KSA9PiBDT0xPUlMuaW5kZXhPZih4LmNvbG9yKSAtIENPTE9SUy5pbmRleE9mKHkuY29sb3IpKTtcbiAgICBzLnNlYXRzID0gcy5zZWF0cy5zbGljZSgwLCBuKS5jb25jYXQocmVzdCk7XG4gICAgY29uc3Qgc2VlbiA9IG5ldyBTZXQ8c3RyaW5nPigpO1xuICAgIHMuc2VhdHMuZm9yRWFjaCgoeCkgPT4ge1xuICAgICAgaWYgKCFDT0xPUlMuaW5jbHVkZXMoeC5jb2xvcikgfHwgc2Vlbi5oYXMoeC5jb2xvcikpXG4gICAgICAgIHguY29sb3IgPVxuICAgICAgICAgIENPTE9SUy5maW5kKChjKSA9PiAhc2Vlbi5oYXMoYykgJiYgIXMhLnNlYXRzLnNvbWUoKHkpID0+IHkgIT09IHggJiYgeS5jb2xvciA9PT0gYykpIHx8XG4gICAgICAgICAgKENPTE9SUy5maW5kKChjKSA9PiAhc2Vlbi5oYXMoYykpIGFzIHN0cmluZyk7XG4gICAgICBzZWVuLmFkZCh4LmNvbG9yKTtcbiAgICB9KTtcbiAgICBzLmNvdW50ID0gbjtcbiAgICByZXR1cm4gcztcbiAgfVxuICBwcml2YXRlIHNhdmVTZWF0cygpOiB2b2lkIHtcbiAgICBzYWZlU2F2ZVNldHRpbmcoU0VUVVBfS0VZLCBKU09OLnN0cmluZ2lmeSh0aGlzLnNlYXRzU3QpKTtcbiAgfVxuXG4gIHB1YmxpYyBvcGVuU2V0dXAoaGFzU2F2ZTogYm9vbGVhbik6IHZvaWQge1xuICAgIHRoaXMuc2VhdHNTdCA9IHRoaXMubG9hZFNlYXRzKCk7XG4gICAgKCQoJ3BDb3VudCcpIGFzIEhUTUxTZWxlY3RFbGVtZW50KS52YWx1ZSA9IFN0cmluZyh0aGlzLnNlYXRzU3QuY291bnQpO1xuICAgIHRoaXMuZHJhd1NlYXRzKCk7XG4gICAgJCgncmVzdW1lQnRuJykuc3R5bGUuZGlzcGxheSA9IGhhc1NhdmUgPyAnJyA6ICdub25lJztcbiAgICB0aGlzLmNsb3NlT3ZlcmxheXMoKTtcbiAgICB0aGlzLnNob3coJ3NldHVwJyk7XG4gIH1cblxuICBwcml2YXRlIGRyYXdTZWF0cygpOiB2b2lkIHtcbiAgICBjb25zdCBib3ggPSAkKCdzZWF0cycpO1xuICAgIGJveC5pbm5lckhUTUwgPSAnJztcbiAgICB0aGlzLnNlYXRzU3Quc2VhdHMuc2xpY2UoMCwgdGhpcy5zZWF0c1N0LmNvdW50KS5mb3JFYWNoKChzdCwgaykgPT4ge1xuICAgICAgY29uc3QgZCA9IGRvY3VtZW50LmNyZWF0ZUVsZW1lbnQoJ2RpdicpO1xuICAgICAgZC5jbGFzc05hbWUgPSAnc2VhdCc7XG4gICAgICBkLmlubmVySFRNTCA9IGA8YnV0dG9uIHR5cGU9XCJidXR0b25cIiBjbGFzcz1cInBpY2tcIiB0aXRsZT1cIkNoYW5nZSBwYXduXCI+JHtnZW0oc3QuY29sb3IpfTwvYnV0dG9uPjxpbnB1dCB0eXBlPVwidGV4dFwiIG1heGxlbmd0aD1cIjE0XCIgdmFsdWU9XCIke2VzYyhcbiAgICAgICAgc3QubmFtZVxuICAgICAgKX1cIiBhcmlhLWxhYmVsPVwiUGxheWVyICR7ayArIDF9IG5hbWVcIj48bGFiZWwgY2xhc3M9XCJhdXRvXCIgdGl0bGU9XCJDb21wdXRlciBwbGF5ZXJcIj48aW5wdXQgdHlwZT1cImNoZWNrYm94XCIgJHtzdC5hdXRvID8gJ2NoZWNrZWQnIDogJyd9IGFyaWEtbGFiZWw9XCJDb21wdXRlciBwbGF5ZXJcIj48L2xhYmVsPmA7XG4gICAgICAoZC5xdWVyeVNlbGVjdG9yKCcucGljaycpIGFzIEhUTUxFbGVtZW50KS5vbmNsaWNrID0gKCkgPT4gdGhpcy5vcGVuUGlja2VyKGspO1xuICAgICAgKGQucXVlcnlTZWxlY3RvcignaW5wdXRbdHlwZT10ZXh0XScpIGFzIEhUTUxJbnB1dEVsZW1lbnQpLm9uaW5wdXQgPSAoZXYpID0+IHtcbiAgICAgICAgc3QubmFtZSA9IChldi50YXJnZXQgYXMgSFRNTElucHV0RWxlbWVudCkudmFsdWU7XG4gICAgICAgIHRoaXMuc2F2ZVNlYXRzKCk7XG4gICAgICB9O1xuICAgICAgKGQucXVlcnlTZWxlY3RvcignaW5wdXRbdHlwZT1jaGVja2JveF0nKSBhcyBIVE1MSW5wdXRFbGVtZW50KS5vbmNoYW5nZSA9IChldikgPT4ge1xuICAgICAgICBzdC5hdXRvID0gKGV2LnRhcmdldCBhcyBIVE1MSW5wdXRFbGVtZW50KS5jaGVja2VkO1xuICAgICAgICB0aGlzLnNhdmVTZWF0cygpO1xuICAgICAgfTtcbiAgICAgIGJveC5hcHBlbmRDaGlsZChkKTtcbiAgICB9KTtcbiAgfVxuXG4gIHByaXZhdGUgb3BlblBpY2tlcihrOiBudW1iZXIpOiB2b2lkIHtcbiAgICBjb25zdCBncmlkID0gJCgncGdyaWQnKTtcbiAgICBncmlkLmlubmVySFRNTCA9ICcnO1xuICAgIGNvbnN0IFMgPSB0aGlzLnNlYXRzU3Q7XG4gICAgY29uc3QgdXNlZCA9IFMuc2VhdHMuc2xpY2UoMCwgUy5jb3VudCkubWFwKChzLCBpKSA9PiAoaSA9PT0gayA/IG51bGwgOiBzLmNvbG9yKSk7XG4gICAgKEUuQ09MT1JTIGFzIHN0cmluZ1tdKS5mb3JFYWNoKChjKSA9PiB7XG4gICAgICBjb25zdCBvd25lciA9IHVzZWQuaW5kZXhPZihjKTtcbiAgICAgIGNvbnN0IG8gPSBkb2N1bWVudC5jcmVhdGVFbGVtZW50KCdkaXYnKTtcbiAgICAgIG8uY2xhc3NOYW1lID0gJ3BvcHQnICsgKFMuc2VhdHNba10uY29sb3IgPT09IGMgPyAnIHNlbCcgOiAnJykgKyAob3duZXIgPj0gMCA/ICcgdGFrZW4nIDogJycpO1xuICAgICAgby5pbm5lckhUTUwgPSBgJHtnZW0oYyl9PHNwYW4+JHtOQU1FU1tjXX08L3NwYW4+JHtvd25lciA+PSAwID8gYDxzbWFsbD4ke2VzYyhTLnNlYXRzW293bmVyXS5uYW1lIHx8IE5BTUVTW2NdKX08L3NtYWxsPmAgOiAnJ31gO1xuICAgICAgaWYgKG93bmVyIDwgMClcbiAgICAgICAgby5vbmNsaWNrID0gKCkgPT4ge1xuICAgICAgICAgIGNvbnN0IHN0ID0gUy5zZWF0c1trXTtcbiAgICAgICAgICBjb25zdCBoaWRkZW4gPSBTLnNlYXRzLmZpbmRJbmRleCgocywgaSkgPT4gaSA+PSBTLmNvdW50ICYmIHMuY29sb3IgPT09IGMpO1xuICAgICAgICAgIGlmIChoaWRkZW4gPj0gMCkgUy5zZWF0c1toaWRkZW5dLmNvbG9yID0gc3QuY29sb3I7IC8vIGtlZXAgZXZlcnkgY29sb3VyIHVuaXF1ZVxuICAgICAgICAgIGlmIChpc0RlZmF1bHROYW1lKHN0Lm5hbWUpIHx8IHN0Lm5hbWUgPT09IE5BTUVTW3N0LmNvbG9yXSkgc3QubmFtZSA9IE5BTUVTW2NdO1xuICAgICAgICAgIGlmIChoaWRkZW4gPj0gMCAmJiBpc0RlZmF1bHROYW1lKFMuc2VhdHNbaGlkZGVuXS5uYW1lKSkgUy5zZWF0c1toaWRkZW5dLm5hbWUgPSBOQU1FU1tTLnNlYXRzW2hpZGRlbl0uY29sb3JdO1xuICAgICAgICAgIHN0LmNvbG9yID0gYztcbiAgICAgICAgICB0aGlzLnNhdmVTZWF0cygpO1xuICAgICAgICAgIHRoaXMuZHJhd1NlYXRzKCk7XG4gICAgICAgICAgdGhpcy5oaWRlKCdwaWNrTycpO1xuICAgICAgICB9O1xuICAgICAgZ3JpZC5hcHBlbmRDaGlsZChvKTtcbiAgICB9KTtcbiAgICB0aGlzLnNob3coJ3BpY2tPJyk7XG4gIH1cblxuICAvKiogVGhlIHBsYXllcnMgYW5kIG9wdGlvbnMgY2hvc2VuIG9uIHRoZSBzZXR1cCBzY3JlZW4uICovXG4gIHB1YmxpYyBjaG9zZW4oKTogeyBzZWF0czogU2VhdFtdOyBtb2RlOiAnZWFjaCcgfCAndG90YWwnOyBhdXRvUGFzczogYm9vbGVhbjsgcmVjb3JkOiBib29sZWFuIH0ge1xuICAgIHRoaXMuc2F2ZVNlYXRzKCk7XG4gICAgY29uc3Qgc2VhdHMgPSB0aGlzLnNlYXRzU3Quc2VhdHMuc2xpY2UoMCwgdGhpcy5zZWF0c1N0LmNvdW50KS5tYXAoKHMpID0+ICh7XG4gICAgICBuYW1lOiAocy5uYW1lIHx8ICcnKS50cmltKCkgfHwgTkFNRVNbcy5jb2xvcl0sXG4gICAgICBjb2xvcjogcy5jb2xvcixcbiAgICAgIGF1dG86ICEhcy5hdXRvLFxuICAgIH0pKTtcbiAgICBjb25zdCBtb2RlID0gKGRvY3VtZW50LnF1ZXJ5U2VsZWN0b3IoJ2lucHV0W25hbWU9bW9kZV06Y2hlY2tlZCcpIGFzIEhUTUxJbnB1dEVsZW1lbnQpLnZhbHVlID09PSAndG90YWwnID8gJ3RvdGFsJyA6ICdlYWNoJztcbiAgICByZXR1cm4ge1xuICAgICAgc2VhdHMsXG4gICAgICBtb2RlLFxuICAgICAgYXV0b1Bhc3M6ICgkKCdhdXRvUGFzc05ldycpIGFzIEhUTUxJbnB1dEVsZW1lbnQpLmNoZWNrZWQsXG4gICAgICByZWNvcmQ6ICgkKCdyZWNOZXcnKSBhcyBIVE1MSW5wdXRFbGVtZW50KS5jaGVja2VkLFxuICAgIH07XG4gIH1cbn1cbiJdLAogICJtYXBwaW5ncyI6ICI7QUFBQSxZQUFZQSxZQUFXOzs7QUNJdkIsSUFBTSxTQUFVLHVCQUFNO0FBQ3BCLFFBQU0sU0FBUyxDQUFDLE9BQU8sUUFBUSxTQUFTLFNBQVMsV0FBVyxTQUFTLFNBQVMsVUFBVSxRQUFRLFVBQVU7QUFDMUcsUUFBTUMsVUFBUyxFQUFFLElBQUksR0FBRyxJQUFJLEdBQUcsSUFBSSxJQUFJLElBQUksSUFBSSxJQUFJLElBQUksSUFBSSxHQUFHLElBQUksSUFBSSxJQUFJLElBQUksS0FBSyxHQUFHLEtBQUssSUFBSSxLQUFLLEtBQUssS0FBSyxJQUFJLEtBQUssSUFBSTtBQUMzSCxRQUFNQyxXQUFVLEVBQUUsSUFBSSxJQUFJLElBQUksSUFBSSxJQUFJLElBQUksSUFBSSxJQUFJLElBQUksSUFBSSxJQUFJLElBQUksSUFBSSxLQUFLLElBQUksSUFBSSxJQUFJLEtBQUssSUFBSSxJQUFJO0FBQ3BHLFFBQU0sT0FBTyxLQUFLLE9BQU87QUFDekIsUUFBTSxRQUFRLG9CQUFJLElBQUksQ0FBQyxHQUFHLEdBQUcsR0FBRyxFQUFFLENBQUM7QUFHbkMsV0FBUyxVQUFVLE9BQU8sS0FBSyxRQUFRO0FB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LElBQUksS0FBSyxHQUFHLFFBQVEsV0FBVztBQUNyQyxZQUFJLENBQUMsS0FBSyxLQUFLLEtBQU07QUFDckIsVUFBRSxNQUFNLEtBQUssSUFBSSxHQUFHLEtBQUssSUFBSSxLQUFLLE1BQU0sQ0FBQztBQUN6QyxhQUFLLE9BQU87QUFDWixhQUFLLFFBQVE7QUFBQSxNQUNmO0FBQUEsTUFDQSxRQUFRLE1BQU0sS0FBSztBQUFBLElBQ3JCO0FBQUEsRUFDRjtBQUFBLEVBRVEsT0FBTyxDQUFDLFNBQXVCO0FBQ3JDLDBCQUFzQixLQUFLLElBQUk7QUFDL0IsU0FBSyxNQUFNLE9BQU8sSUFBSTtBQUN0QixVQUFNLEtBQUssS0FBSyxJQUFJLEtBQUssTUFBTSxTQUFTLEdBQUcsSUFBSTtBQUMvQyxRQUFJLENBQUMsS0FBSyxPQUFRLE1BQUssZUFBZSxFQUFFO0FBQ3hDLFFBQUksS0FBSyxXQUFXLFlBQVksR0FBRztBQUNqQyxZQUFNLElBQUksS0FBSyxhQUFhO0FBQzVCLFVBQUksRUFBRyxNQUFLLFdBQVcsU0FBUyxDQUFDO0FBQUEsSUFDbkM7QUFDQSxTQUFLLFdBQVcsT0FBTyxFQUFFO0FBQ3pCLFNBQUssU0FBUyxPQUFPLEVBQUU7QUFBQSxFQUN6QjtBQUNGO0FBR0EsU0FBUyxPQUFPLE9BQU8sTUFBTSxNQUFNO0FBQUMsQ0FBQyxFQUFFLFFBQVEsTUFBTTtBQUNuRCxNQUFJLGlCQUFpQjtBQUN2QixDQUFDOyIsCiAgIm5hbWVzIjogWyJUSFJFRSIsICJTTkFLRVMiLCAiTEFEREVSUyIsICJUSFJFRSIsICJUSFJFRSIsICJUSFJFRSIsICJUSFJFRSIsICJUSFJFRSIsICJHTFRGTG9hZGVyIiwgIkUiXQp9Cg==
