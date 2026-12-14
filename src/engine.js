// Paramapadham rules engine, copied unchanged from the 2D game (bkar81/Paramapadham, src/engine.js).
// Only the export line at the end differs, so both games play by exactly the same rules.
// When the 2D rules change, copy the new engine.js here and keep this export line.
// Paramapadham rules engine — pure logic, no DOM. Works in the browser and in node (for tests).
const Engine = (() => {
  const COLORS = ['red', 'blue', 'green', 'honey', 'diamond', 'pearl', 'black', 'violet', 'pink', 'lavender'];
  const SNAKES = { 17: 6, 26: 3, 43: 21, 47: 25, 55: 33, 59: 8, 75: 10, 97: 73, 106: 1, 111: 88, 113: 109, 119: 95, 121: 100 };
  const LADDERS = { 16: 28, 19: 39, 30: 50, 41: 61, 52: 72, 63: 83, 65: 105, 74: 94, 79: 117, 87: 115 };
  const ZONE = 122, LAST = 132;
  const EXTRA = new Set([1, 5, 6, 12]);          // these give another roll; 2, 3, 4 end the turn

  // two brass dhayakattai, each shows 0-3; two blanks count as 12
  function rollValue(rand = Math.random) { const a = Math.floor(rand() * 4), b = Math.floor(rand() * 4); return { a, b, v: (a + b) === 0 ? 12 : a + b }; }

  function newGame(players, opt = {}) {
    return {
      v: 1, mode: opt.mode === 'total' ? 'total' : 'each', autoPass: opt.autoPass !== false,
      players: players.map(p => ({ name: p.name, color: p.color, auto: !!p.auto, pos: 0, rank: null })),
      turn: 0, phase: 'roll', series: null, last: null, nextRank: 1, askedCpu: false, ask: null, over: false,
      msg: ''
    };
  }
  const cur = g => g.players[g.turn];
  const canRoll = g => !g.over && g.phase === 'roll';
  const range = (a, b) => { const r = []; if (a < b) for (let i = a + 1; i <= b; i++) r.push(i); return r; };
  const special = n => LADDERS[n] ? { t: 'ladder', from: n, to: LADDERS[n] } : SNAKES[n] ? { t: 'snake', from: n, to: SNAKES[n] } : null;

  // One throw of the dhayakattai. Returns animation events: enter, hop, ladder, snake, finish.
  function applyRoll(g, r) {
    if (!canRoll(g)) throw new Error('cannot roll now');
    const v = typeof r === 'number' ? r : r.v;
    const p = cur(g), each = g.mode === 'each', ev = [];
    if (!g.series) g.series = { p: g.turn, start: p.pos, vpos: p.pos, chain: false, wasted: false, rolls: [] };
    const S = g.series, rec = { v, st: 'used', note: '' };
    S.rolls.push(rec);
    let end = !EXTRA.has(v);

    if (S.vpos === 0) {                                     // not on the board yet
      if (v === 1) { S.vpos = 1; rec.st = 'enter'; rec.note = 'enters'; if (each) { p.pos = 1; ev.push({ t: 'enter', p: g.turn }); } }
      else { rec.st = 'unused'; rec.note = 'needs 1 first'; }
    } else if (S.vpos < ZONE) {                             // must land exactly on 122
      const t = S.vpos + v;
      if (t > ZONE) {                                       // past 122: the whole round is wasted, in both modes
        rec.st = 'unused'; rec.note = 'past 122 — round wasted'; S.wasted = true; end = true;
        ev.push({ t: 'waste', p: g.turn, from: each ? p.pos : S.start, to: S.start });
        if (each) p.pos = S.start;                          // undo every move of this round, ladders and snakes too
        S.vpos = S.start;
      } else if (each) {
        ev.push({ t: 'hop', p: g.turn, path: range(S.vpos, t) });
        let land = t; const sp = special(t);
        if (sp) { ev.push({ ...sp, p: g.turn }); land = sp.to; }
        S.vpos = land; p.pos = land;
        if (land === ZONE) S.chain = true;                  // arrived on 122: the very next roll must be a 1
      } else {
        S.vpos = t; if (t === ZONE) S.chain = true;
      }
    } else {                                                // 122–132: only 1s count
      if (v === 1) {
        if (each) ev.push({ t: 'hop', p: g.turn, path: [S.vpos + 1] });
        S.vpos++; S.chain = true; if (each) p.pos = S.vpos;
        if (S.vpos === LAST) end = true;
      } else if (S.chain) { rec.st = 'unused'; rec.note = 'needed another 1'; end = true; }
      else { rec.st = 'unused'; rec.note = 'only 1 counts'; }
    }

    if (each) {
      if (p.pos === LAST) end = true;
      if (end) finishSeries(g, ev);
    } else if (end) {
      if (!S.wasted && S.vpos !== S.start) {
        let from = S.start;
        if (from === 0) { ev.push({ t: 'enter', p: g.turn }); from = 1; }
        const path = range(from, S.vpos); if (path.length) ev.push({ t: 'hop', p: g.turn, path });
        let land = S.vpos; const sp = land < ZONE ? special(land) : null;
        if (sp) { ev.push({ ...sp, p: g.turn }); land = sp.to; }
        p.pos = land;
      }
      finishSeries(g, ev);
    }
    g.msg = msgFor(g, rec, end);
    return ev;
  }

  function msgFor(g, rec, end) {
    const S = g.last && end ? g.last : g.series;
    if (S && S.wasted) return 'Went past 122 — this round is wasted';
    if (!end) return EXTRA.has(rec.v) ? `${rec.v} — roll again` : '';
    return '';
  }

  function finishSeries(g, ev) {
    const p = cur(g), S = g.series;
    S.end = p.pos; g.last = S; g.series = null;
    if (p.pos === LAST && p.rank == null) { p.rank = g.nextRank++; ev.push({ t: 'finish', p: g.turn, rank: p.rank }); }
    afterTurn(g, p.pos === LAST);
  }

  function afterTurn(g, someoneFinished) {
    const left = g.players.filter(q => q.rank == null);
    if (left.length === 0) { g.over = true; g.phase = 'over'; return; }
    if (someoneFinished) {
      const humansLeft = left.filter(q => !q.auto).length, hadHumans = g.players.some(q => !q.auto);
      if (left.length === 1) { g.phase = 'ask'; g.ask = left[0].auto && hadHumans ? 'cpuLast' : 'last'; if (g.askedCpu) { g.phase = 'roll'; g.ask = null; } else return; }
      else if (humansLeft === 0 && hadHumans && !g.askedCpu) { g.phase = 'ask'; g.ask = 'cpu'; return; }
    }
    if (g.autoPass) advance(g); else g.phase = 'next';
  }

  function answer(g, yes) {
    if (g.phase !== 'ask') return false;
    if (!yes) { endGame(g); return true; }
    if (g.ask !== 'last') g.askedCpu = true;
    g.ask = null;
    if (g.autoPass) advance(g); else g.phase = 'next';
    return true;
  }
  function endGame(g) { g.over = true; g.phase = 'over'; g.ask = null; }

  function advance(g) {
    const n = g.players.length;
    for (let i = 1; i <= n; i++) { const k = (g.turn + i) % n; if (g.players[k].rank == null) { g.turn = k; g.phase = 'roll'; g.msg = ''; return; } }
    endGame(g);
  }
  function next(g) { if (g.phase !== 'next') return false; advance(g); return true; }

  // what the roll strip shows: the series in progress, or the one that just ended
  function strip(g) {
    const S = g.series || g.last; if (!S) return null;
    const used = S.rolls.filter(r => r.st === 'used').reduce((a, r) => a + r.v, 0);
    return { p: S.p, rolls: S.rolls, total: used, live: !!g.series, wasted: S.wasted, start: S.start, vpos: S.vpos, end: S.end };
  }

  // start from a random mid-game position: nobody finished, never on a snake head or ladder foot
  function randomGame(players, opt = {}, rand = Math.random) {
    const g = newGame(players, opt);
    const safe = []; for (let n = 2; n < ZONE; n++) if (!SNAKES[n] && !LADDERS[n]) safe.push(n);
    g.players.forEach(p => { const r = rand();
      p.pos = r < 0.12 ? 0 : r < 0.22 ? ZONE + Math.floor(rand() * 6) : safe[Math.floor(rand() * safe.length)]; });
    g.turn = Math.floor(rand() * g.players.length);
    return g;
  }

  const clone = x => JSON.parse(JSON.stringify(x));

  // check (and tidy) a game read from a file; returns an error message or null
  function validate(x) {
    try {
      if (!x || !Array.isArray(x.players) || x.players.length < 2 || x.players.length > 7) return 'players missing';
      const seen = new Set();
      for (const p of x.players) {
        if (p.color === 'gold' || p.color === 'purple') { p.color = 'violet'; if (p.name === 'Gold' || p.name === 'Purple') p.name = 'Violet'; }   // older files
        if (!COLORS.includes(p.color) || seen.has(p.color)) return 'bad colour'; seen.add(p.color);
        if (!Number.isInteger(p.pos) || p.pos < 0 || p.pos > LAST) return 'bad square for ' + p.name;
        if (p.rank != null && !(Number.isInteger(p.rank) && p.rank >= 1 && p.rank <= 7)) return 'bad rank for ' + p.name;
        if (p.pos === LAST && p.rank == null) return p.name + ' is on 132 without a rank';
        p.name = String(p.name || p.color).slice(0, 14); p.auto = !!p.auto; if (p.rank === undefined) p.rank = null;
      }
      if (!['each', 'total'].includes(x.mode)) return 'bad move mode';
      if (!Number.isInteger(x.turn) || x.turn < 0 || x.turn >= x.players.length) return 'bad turn';
      if (!['roll', 'next', 'ask', 'over'].includes(x.phase)) return 'bad phase';
      if (x.phase === 'ask' && !['last', 'cpu', 'cpuLast'].includes(x.ask)) return 'bad question';
      if (x.phase !== 'ask') x.ask = null;
      x.autoPass = x.autoPass !== false; x.over = x.phase === 'over' || !!x.over; if (x.over) x.phase = 'over';
      x.askedCpu = !!x.askedCpu; x.msg = x.msg || '';
      x.nextRank = Math.max(0, ...x.players.map(p => p.rank || 0)) + 1;
      const okSeries = S => S && Array.isArray(S.rolls) && S.rolls.every(r => r && [1, 2, 3, 4, 5, 6, 12].includes(r.v)) && Number.isInteger(S.vpos) && Number.isInteger(S.start);
      if (x.series && !(okSeries(x.series) && x.phase === 'roll' && x.series.p === x.turn)) x.series = null;
      if (x.last && !okSeries(x.last)) x.last = null;
      if (x.series == null) x.series = null; if (x.last == null) x.last = null;
      if (!x.over && x.players[x.turn].rank != null && x.phase === 'roll') return 'it is the turn of a player who has finished';
      x.v = 1; return null;
    } catch (e) { return 'unreadable'; }
  }

  return { randomGame, clone, validate, COLORS, SNAKES, LADDERS, ZONE, LAST, EXTRA, rollValue, newGame, cur, canRoll, applyRoll, answer, next, strip, endGame };
})();
export default Engine;
