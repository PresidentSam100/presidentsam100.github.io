/* =====================================================================
   Contrails: the rules. A sky cut into a grid; every jet moves one cell a
   tick, all at once, and leaves its contrail behind in the cell it left.
   A jet is down when it flies into a contrail (its own, another's, or the
   cell another jet's nose is in), off the edge of the sky, or into the
   cell another jet enters on the same tick (both go down).

   Who takes a round: alone, you against the rival jets (you take it as the
   last jet flying, they take it when you go down); two pilots, Red against
   Gold, the rival jets just traffic (the last pilot flying takes it). Two
   going down on the same tick with no one left is a drawn round, flown
   again. The first to WIN rounds takes the match.

   Fade: the contrails thin out and clear, as real ones do; a piece laid
   at the start of a round lasts FADE_BASE seconds, and one laid later
   FADE_GROW of a second longer for every second flown by then, so the
   trails grow longer and a round always ends.

   No drawing and no clock of its own: the page calls tick() at the
   level's speed. Seeded, so a seed plays the same match every time (the
   rival jets' choices included). Loads in a page (window.ContrailsSky)
   and in Node (module.exports) for the tests.
   ===================================================================== */
(function (root) {
  "use strict";

  // 0 up, 1 right, 2 down, 3 left
  var DX = [0, 1, 0, -1], DY = [-1, 0, 1, 0];
  var LEVELS = {
    easy: { name: "Easy", speed: 8 },
    normal: { name: "Normal", speed: 10 },
    hard: { name: "Hard", speed: 12 }
  };
  var WIN = 3;
  var FADE_BASE = 5, FADE_GROW = 0.3;
  var INF = 1e9;

  function rngOf(seed) {
    var a = (seed >>> 0) || 0x9e3779b9;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // The grid for a play area of w x h pixels: 64 across when it's wider
  // than tall, 36 across when it's taller, and as many rows as keep the
  // cells square (within limits, so a very long or flat screen still gets
  // a sky worth flying).
  function gridFor(w, h) {
    if (w >= h) return { cols: 64, rows: Math.max(30, Math.min(44, Math.round(64 * h / w))) };
    return { cols: 36, rows: Math.max(40, Math.min(64, Math.round(36 * h / w))) };
  }

  // Where the jets start: the first two facing each other across the
  // middle, the next two across the other way, each pair point for point
  // (so neither of a pair is nearer a wall, and two flying straight on
  // pass a row apart instead of meeting nose to nose).
  function slots(cols, rows) {
    var land = cols >= rows, s = [];
    function pair(x, y, d) {
      s.push({ x: x, y: y, dir: d });
      s.push({ x: cols - 1 - x, y: rows - 1 - y, dir: (d + 2) % 4 });
    }
    if (land) { pair(Math.floor(cols * 0.2), Math.floor(rows / 2), 1); pair(Math.floor(cols / 2), Math.floor(rows * 0.2), 2); }
    else { pair(Math.floor(cols / 2), rows - 1 - Math.floor(rows * 0.2), 0); pair(Math.floor(cols * 0.2), Math.floor(rows / 2), 1); }
    return s;
  }

  // ---- a match ------------------------------------------------------------------------------
  // o: { cols, rows, pilots: 1 | 2, rivals: 0 to 3, level, fade, seed,
  //      cpuOnly (every jet a rival, each on a side of its own: the menu's
  //      sky, and how the rivals are tested), ais: [level per jet] }
  function Match(o) {
    o = o || {};
    this.cols = o.cols || 64; this.rows = o.rows || 36;
    this.level = LEVELS[o.level] ? o.level : "normal";
    this.speed = LEVELS[this.level].speed;
    this.fade = !!o.fade;
    this.pilots = o.cpuOnly ? 0 : o.pilots === 2 ? 2 : 1;
    this.rng = rngOf(o.seed == null ? (Math.random() * 4294967296) >>> 0 : o.seed);
    var n = Math.max(2, Math.min(4, this.pilots + (o.rivals == null ? 1 : o.rivals))), jets = [];
    for (var i = 0; i < n; i++) {
      var j = { id: i, ctrl: null, side: null, ai: null, name: "" };
      if (o.cpuOnly) { j.side = "j" + i; j.ai = (o.ais && o.ais[i]) || this.level; j.name = "Jet " + (i + 1); }
      else if (i < this.pilots) { j.ctrl = "p" + (i + 1); j.side = this.pilots === 1 ? "you" : j.ctrl; j.name = this.pilots === 1 ? "You" : i ? "Gold" : "Red"; }
      else { j.side = this.pilots === 1 ? "rivals" : null; j.ai = this.level; j.name = "Rival " + (i - this.pilots + 1); }
      jets.push(j);
    }
    this.jets = jets;
    this.sides = [];
    for (i = 0; i < n; i++) if (jets[i].side && this.sides.indexOf(jets[i].side) < 0) this.sides.push(jets[i].side);
    this.score = {};
    this.sides.forEach(function (s) { this.score[s] = 0; }, this);
    this.roundNo = 0; this.over = false; this.winner = null;
    this.newRound();
  }
  Match.prototype.newRound = function () {
    this.roundNo++;
    this.round = new Round(this);
    return this.round;
  };
  // One tick of the round in the air; the round's result goes on the score.
  Match.prototype.tick = function () {
    var R = this.round;
    if (this.over || R.over) return;
    R.tick();
    if (R.over && R.winner !== "draw") {
      this.score[R.winner]++;
      if (this.score[R.winner] >= WIN) { this.over = true; this.winner = R.winner; }
    }
  };

  // ---- a round --------------------------------------------------------------------------------
  function Round(M) {
    var cols = M.cols, rows = M.rows, N = cols * rows;
    this.M = M; this.cols = cols; this.rows = rows; this.t = 0;
    this.owner = new Int8Array(N);      // 0 clear, else the jet's id + 1
    this.at = new Int32Array(N);        // the tick each contrail cell was laid
    this.over = false; this.winner = null; this.events = [];
    this.rng = M.rng;
    var S = slots(cols, rows);
    this.jets = M.jets.map(function (meta, i) {
      var c = S[i].y * cols + S[i].x;
      var j = { id: i, ctrl: meta.ctrl, side: meta.side, ai: meta.ai, name: meta.name,
        cell: c, prev: c, dir: S[i].dir, alive: true, queue: [], trail: [c], ticks: [0], tail: 0, crash: null, diedAt: -1 };
      this.owner[c] = i + 1;
      return j;
    }, this);
    // scratch for the rivals' searches
    this.seen = new Int32Array(N); this.stamp = 0;
    this.dA = new Int32Array(N); this.dB = new Int32Array(N);
    this.q = new Int32Array(N);
    this.threat = new Int32Array(N); this.tstamp = 0;
  }
  Round.prototype.step = function (c, d) {
    var x = c % this.cols + DX[d], y = (c / this.cols | 0) + DY[d];
    if (x < 0 || y < 0 || x >= this.cols || y >= this.rows) return -1;
    return y * this.cols + x;
  };
  Round.prototype.free = function (c) { return c >= 0 && this.owner[c] === 0; };
  // how long a piece of contrail laid on tick t lasts, in ticks (Infinity when they linger)
  Round.prototype.lifeAt = function (t) {
    if (!this.M.fade) return Infinity;
    return Math.round(this.M.speed * FADE_BASE + FADE_GROW * t);
  };
  // A pilot's turn, kept for the next tick (up to three ahead, so a quick
  // pair of presses still makes a U-turn). A turn back the way the jet (or
  // its last kept turn) is heading, or the same way again, is no turn.
  Round.prototype.press = function (who, d) {
    var j = this.jets[who];
    if (!j || !j.alive || !j.ctrl || this.over) return false;
    var last = j.queue.length ? j.queue[j.queue.length - 1] : j.dir;
    if (d === last || d === (last + 2) % 4 || j.queue.length >= 3) return false;
    j.queue.push(d);
    return true;
  };
  // The contrails past their time clear, oldest first.
  Round.prototype.expire = function () {
    if (!this.M.fade) return;
    for (var i = 0; i < this.jets.length; i++) {
      var j = this.jets[i];
      // (each piece clears in the order it was laid: a later one never lasts less far)
      while (j.tail < j.trail.length && this.t >= j.ticks[j.tail] + this.lifeAt(j.ticks[j.tail])) {
        var c = j.trail[j.tail];
        // (only if the cell is still this contrail: it may have cleared and been flown through since)
        if (this.owner[c] === i + 1 && this.at[c] === j.ticks[j.tail] && !(j.alive && c === j.cell)) this.owner[c] = 0;
        j.tail++;
      }
    }
  };
  Round.prototype.tick = function () {
    if (this.over) return;
    var t = ++this.t, J = this.jets, i, j;
    this.expire();
    // every rival decides from the sky as it stands, before anyone moves
    var want = [];
    for (i = 0; i < J.length; i++) if (J[i].alive && J[i].ai) want[i] = think(this, J[i]);
    for (i = 0; i < J.length; i++) {
      j = J[i];
      if (!j.alive) continue;
      if (j.ai) j.dir = want[i];
      else if (j.queue.length) { var d = j.queue.shift(); if (d !== (j.dir + 2) % 4) j.dir = d; }
    }
    // where each is going, and who else is going there
    var to = [], count = {};
    for (i = 0; i < J.length; i++) {
      if (!J[i].alive) continue;
      to[i] = this.step(J[i].cell, J[i].dir);
      if (to[i] >= 0) count[to[i]] = (count[to[i]] || 0) + 1;
    }
    var down = [];
    for (i = 0; i < J.length; i++) {
      j = J[i];
      if (!j.alive) continue;
      var n = to[i], cause = n < 0 ? "edge" : this.owner[n] ? (this.owner[n] === i + 1 ? "own" : "trail") : count[n] > 1 ? "jet" : null;
      if (cause) down.push({ j: j, n: n, cause: cause, by: n >= 0 && this.owner[n] ? this.owner[n] - 1 : -1 });
    }
    for (i = 0; i < down.length; i++) {
      var k = down[i];
      k.j.alive = false; k.j.diedAt = t; k.j.queue.length = 0;
      k.j.crash = { from: k.j.cell, dir: k.j.dir, to: k.n, cause: k.cause, by: k.by, t: t };
      this.events.push({ type: "down", jet: k.j.id, cause: k.cause, by: k.by, cell: k.j.cell, dir: k.j.dir, t: t });
    }
    for (i = 0; i < J.length; i++) {
      j = J[i];
      if (!j.alive) continue;
      j.prev = j.cell; j.cell = to[i];
      this.owner[j.cell] = i + 1; this.at[j.cell] = t;
      j.trail.push(j.cell); j.ticks.push(t);
    }
    // the round: over when one side or none has a jet in the air
    var sides = [];
    for (i = 0; i < J.length; i++) if (J[i].alive && J[i].side && sides.indexOf(J[i].side) < 0) sides.push(J[i].side);
    if (sides.length <= 1) {
      this.over = true;
      this.winner = sides.length ? sides[0] : "draw";
      this.events.push({ type: "over", winner: this.winner, t: t });
    }
  };
  Round.prototype.take = function () { var e = this.events; this.events = []; return e; };
  Round.prototype.alive = function () { return this.jets.filter(function (j) { return j.alive; }).length; };

  // ---- the rival jets -----------------------------------------------------------------------------
  // Each has the same eyes: the cells it could fly into (not back the way
  // it came, not into a contrail or off the sky), how much open sky each
  // leads to, and where another jet's nose could be next tick.
  //   Easy: looks a few cells ahead, likes to fly straight, now and then
  //     picks any open way, and sometimes doesn't turn from a wall in time.
  //   Normal: Slither's arena rival. Won't fly into a pocket too small to
  //     get out of, and shies away from cells another nose could reach.
  //   Hard: weighs the sky it would reach before anyone else (cell by
  //     cell, who gets there first), so it cuts others off; once walled off
  //     on its own, it fills its space tightly, hugging the walls.
  function options(R, j) {
    var out = [];
    for (var d = 0; d < 4; d++) {
      if (d === (j.dir + 2) % 4) continue;
      var n = R.step(j.cell, d);
      if (R.free(n)) out.push({ d: d, n: n });
    }
    return out;
  }
  // open cells reachable from c (c counted), up to cap
  function room(R, c, cap) {
    var st = ++R.stamp, q = R.q, head = 0, tail = 0, count = 0;
    R.seen[c] = st; q[tail++] = c;
    while (head < tail && count < cap) {
      var k = q[head++];
      count++;
      for (var d = 0; d < 4; d++) {
        var m = R.step(k, d);
        if (m < 0 || R.seen[m] === st || R.owner[m]) continue;
        R.seen[m] = st; q[tail++] = m;
      }
    }
    return count;
  }
  // distances over open sky from the given cells (each at 0) into dist
  function reach(R, from, dist) {
    var q = R.q, head = 0, tail = 0, i;
    dist.fill(INF);
    for (i = 0; i < from.length; i++) if (dist[from[i]] !== 0) { dist[from[i]] = 0; q[tail++] = from[i]; }
    while (head < tail) {
      var k = q[head++], dk = dist[k] + 1;
      for (var d = 0; d < 4; d++) {
        var m = R.step(k, d);
        if (m < 0 || R.owner[m] || dist[m] <= dk) continue;
        dist[m] = dk; q[tail++] = m;
      }
    }
  }
  // walls (contrails and the sky's edge) around c: a wall-hugger fills tighter
  function hug(R, c) {
    var h = 0;
    for (var d = 0; d < 4; d++) { var m = R.step(c, d); if (m < 0 || R.owner[m]) h++; }
    return h;
  }
  function think(R, j) {
    var rnd = R.rng, straight = R.step(j.cell, j.dir);
    // (Easy, now and then, is late turning away from a wall)
    if (j.ai === "easy" && !R.free(straight) && rnd() < 0.12) return j.dir;
    var opts = options(R, j);
    if (!opts.length) return j.dir;
    if (opts.length === 1) return opts[0].d;
    // where the other noses could be next tick
    var ts = ++R.tstamp, others = [];
    R.jets.forEach(function (k) {
      if (k === j || !k.alive) return;
      for (var d = 0; d < 4; d++) {
        if (d === (k.dir + 2) % 4) continue;
        var m = R.step(k.cell, d);
        if (R.free(m)) { R.threat[m] = ts; others.push(m); }
      }
    });
    var best = opts[0].d, bestScore = -Infinity;
    if (j.ai === "easy") {
      if (rnd() < 0.08) return opts[Math.floor(rnd() * opts.length)].d;
      opts.forEach(function (o) {
        var s = Math.min(room(R, o.n, 20), 20) * 3 + (o.d === j.dir ? 10 : 0) - (R.threat[o.n] === ts ? 30 : 0) + rnd() * 25;
        if (s > bestScore) { bestScore = s; best = o.d; }
      });
      return best;
    }
    if (j.ai === "normal") {
      var need = 40;
      opts.forEach(function (o) {
        var r = room(R, o.n, need + 1);
        var s = (r >= need ? 1000 : r * 10) + (o.d === j.dir ? 4 : 0) - (R.threat[o.n] === ts ? 300 : 0) + rnd() * 3;
        if (s > bestScore) { bestScore = s; best = o.d; }
      });
      return best;
    }
    // hard
    var N = R.cols * R.rows, dOpp = R.dB, dMe = R.dA;
    reach(R, others, dOpp);
    var theirRoom = 0;
    if (others.length) theirRoom = room(R, others[0], N);
    var rooms = opts.map(function (o) { return room(R, o.n, N); }), maxR = Math.max.apply(null, rooms);
    opts.forEach(function (o, i) {
      var r = rooms[i], s;
      if (dOpp[o.n] >= INF) {
        // walled off from everyone: the more sky the better, filled tight
        s = (r - theirRoom) * 2 + hug(R, o.n) * 0.6;
      } else {
        // who reaches each cell first
        reach(R, [o.n], dMe);
        var mine = 0, theirs = 0;
        for (var c = 0; c < N; c++) {
          var a = dMe[c], b = dOpp[c];
          if (a < b) mine++; else if (b < a) theirs++;
        }
        s = (mine - theirs) * 2 + hug(R, o.n) * 0.3;
      }
      if (r < maxR * 0.5) s -= (maxR - r) * 4;
      if (R.threat[o.n] === ts) s -= 500;
      if (o.d === j.dir) s += 0.5;
      s += rnd() * 0.5;
      if (s > bestScore) { bestScore = s; best = o.d; }
    });
    return best;
  }

  var Sky = { DX: DX, DY: DY, LEVELS: LEVELS, WIN: WIN, FADE_BASE: FADE_BASE, FADE_GROW: FADE_GROW,
    gridFor: gridFor, slots: slots, Match: Match, Round: Round, think: think, rngOf: rngOf };
  if (typeof module !== "undefined" && module.exports) module.exports = Sky;
  else root.ContrailsSky = Sky;
})(typeof window !== "undefined" ? window : this);
