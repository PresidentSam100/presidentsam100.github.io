/* =====================================================================
   Keepy Uppy's juggling: when and where every prop comes down.
   Pure (no page): game.js draws it, the tests check it.

   What keeps the act fair as it fills up:
   - landings are spread out in time: each throw comes down as far from
     every other prop's landing as its window allows, so two props never
     land together and the gaps even out as more join;
   - each landing is in reach, at the trampoline's speed, of the landing
     before it and the one after it, with time to spare for turning.
   The trampoline's mat is y = 0; a prop bounces when it comes back down
   to it, at the time its throw was planned for.
   ===================================================================== */
(function (root) {
  "use strict";

  var G = 9;   // gravity, in the ring's units (about a metre) a second squared

  // dims: 1 (2D, left and right) or 2 (3D, the whole square)
  // half: the square runs from -half to +half (both ways in 3D)
  // catchR: how far from the trampoline's middle a landing still bounces
  // speed: the trampoline's top speed
  // lo0 + lo1 n, hi0 + hi1 n (at most hiMax): the shortest and the longest
  //   time between bounces with n props up (more props, higher throws, so
  //   the landings stay as far apart as they can)
  // max: the most props in the act at once
  var MODES = {
    "2d": { dims: 1, half: 5.6, catchR: 1.05, speed: 8.5, lo0: 0.9, lo1: 0.12, hi0: 1.8, hi1: 0.15, hiMax: 2.7, max: 7 },
    "3d": { dims: 2, half: 4.4, catchR: 1.0, speed: 6.8, lo0: 1.0, lo1: 0.12, hi0: 1.9, hi1: 0.14, hiMax: 2.7, max: 6 }
  };
  function span(M, n) {
    var hi = Math.min(M.hiMax, M.hi0 + M.hi1 * n);
    return { lo: Math.min(hi - 0.5, M.lo0 + M.lo1 * n), hi: hi };
  }
  // the share of top speed a landing may ask for: the rest is for seeing
  // where it comes down, turning round, and the other props
  var REACH = 0.45;
  // the moment after a bounce a player needs before moving off it, and how
  // far a landing may be with no time at all (inside the mat's own reach).
  // (LAG * speed * REACH stays under FREE * catchR in both modes, so the
  // point between two landings, in proportion to the time, is always in
  // reach of both: plan()'s fallback)
  var LAG = 0.1, FREE = 0.4;
  // a landing is never planned closer than this to the edge of the square
  var EDGE = 0.5;

  function reach(M, gap) { return Math.max(0, gap - LAG) * M.speed * REACH + M.catchR * FREE; }
  function dist(a, b) { var dx = a.x - b.x, dz = (a.z || 0) - (b.z || 0); return Math.sqrt(dx * dx + dz * dz); }
  function inside(M, p) { var e = M.half - EDGE + 1e-9; return Math.abs(p.x) <= e && (M.dims === 1 || Math.abs(p.z || 0) <= e); }

  // A prop thrown at `now` (off the trampoline, or in from a cannon): when
  // should it come down, and where?
  //   sched: the other props' landings still to come, [{ t, x, z }]
  //   anchor: { t: now, x, z }, where the trampoline is (or bounced it) now
  //   lo, hi: its window, in seconds after now
  //   rnd: () => [0, 1)
  function plan(M, sched, now, anchor, lo, hi, rnd) {
    // the time: as far from every other landing as the window allows (any
    // time within 85% of the best, so the heights still vary)
    var cands = [], best = -1, T, i;
    var n = Math.max(1, Math.round((hi - lo) / 0.02));
    for (var k = 0; k <= n; k++) {
      T = now + lo + (hi - lo) * (k / n);
      var sep = Infinity;
      for (i = 0; i < sched.length; i++) sep = Math.min(sep, Math.abs(sched[i].t - T));
      cands.push({ t: T, sep: sep });
      if (sep > best) best = sep;
    }
    var pool = best === Infinity
      // nothing else in the air: a good high throw, more often than not
      ? cands.filter(function (c) { return c.t >= now + lo + (hi - lo) * 0.35; })
      : cands.filter(function (c) { return c.sep >= best * 0.85; });
    var pick = pool[Math.min(pool.length - 1, Math.floor(rnd() * pool.length))].t;

    // the place: in reach of the landing before it and the one after it
    var prev = anchor, next = null;
    for (i = 0; i < sched.length; i++) {
      var s = sched[i];
      if (s.t <= pick && s.t > prev.t) prev = s;
      if (s.t > pick && (!next || s.t < next.t)) next = s;
    }
    var r1 = reach(M, pick - prev.t), r2 = next ? reach(M, next.t - pick) : Infinity;
    var e = M.half - EDGE;
    for (k = 0; k < 80; k++) {
      var p = { x: (rnd() * 2 - 1) * e, z: M.dims === 2 ? (rnd() * 2 - 1) * e : 0 };
      if (dist(p, prev) <= r1 && (!next || dist(p, next) <= r2)) return { t: pick, x: p.x, z: p.z };
    }
    // (none drawn at random: the point between the two, in proportion to the
    // time, is in reach of both whenever they're in reach of each other)
    if (next) {
      var f = (pick - prev.t) / Math.max(1e-6, next.t - prev.t);
      return { t: pick, x: prev.x + (next.x - prev.x) * f, z: M.dims === 2 ? (prev.z || 0) + ((next.z || 0) - (prev.z || 0)) * f : 0 };
    }
    return { t: pick, x: Math.max(-e, Math.min(e, prev.x)), z: M.dims === 2 ? Math.max(-e, Math.min(e, prev.z || 0)) : 0 };
  }

  // The flight from `from` (x, y, z) at `now` that comes down on the mat at
  // (to.x, to.z) at to.t.
  function launch(from, now, to) {
    var tau = to.t - now, y0 = from.y || 0;
    return {
      t0: now, x0: from.x, y0: y0, z0: from.z || 0,
      vx: (to.x - from.x) / tau, vz: ((to.z || 0) - (from.z || 0)) / tau,
      vy: (G * tau * tau / 2 - y0) / tau,
      T: to.t, lx: to.x, lz: to.z || 0
    };
  }
  // where a flight is at time t (it carries on below the mat if missed)
  function at(f, t) {
    var s = t - f.t0;
    return { x: f.x0 + f.vx * s, y: f.y0 + f.vy * s - G * s * s / 2, z: f.z0 + f.vz * s };
  }
  // the top of a flight
  function apex(f) {
    var s = Math.max(0, Math.min(f.T - f.t0, f.vy / G));
    return f.y0 + f.vy * s - G * s * s / 2;
  }


  // ---- the act: the props, the trampoline, the lives -----------------------------------
  function mulberry(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  var KINDS = ["ball", "club", "ring", "plate", "chicken", "hat", "club"];
  var LIVES = 3;
  var GRACE = 2.2;          // after a drop, the seconds before a new prop takes its place
  var FIRST = 1.2;          // the seconds from the start to the first prop
  var FLOOR = -0.62;        // the ring's floor, under the mat (the mat is y = 0)
  var R = 0.3;              // a prop's size
  var REST = 1.6;           // how long a dropped prop lies on the floor
  // the bounces before one more prop joins, with n in the act
  function joinAfter(n) { return 8 + 4 * n; }
  // where the cannons stand: two, one each side (2D) or at the back corners (3D)
  function cannons(M) {
    var h = M.half + 0.9;
    return M.dims === 1 ? [{ x: -h, y: 1.0, z: 0 }, { x: h, y: 1.0, z: 0 }] : [{ x: -h, y: 1.0, z: h }, { x: h, y: 1.0, z: h }];
  }

  function Act(modeKey, seed) {
    var M = MODES[modeKey];
    this.M = M; this.mode = modeKey; this.rnd = mulberry(seed == null ? (Math.random() * 4294967296) >>> 0 : seed);
    this.t = 0;
    this.tramp = { x: 0, z: 0, vx: 0, vz: 0 };
    this.props = [];
    this.lives = LIVES; this.score = 0; this.bounces = 0; this.caught = 0;
    this.target = 1; this.since = 0; this.most = 0;
    this.spawnAt = FIRST; this.nextId = 1; this.shots = 0;
    this.endAt = null; this.over = false;
    this.events = [];
  }
  Act.prototype.alive = function () { var n = 0; for (var i = 0; i < this.props.length; i++) if (this.props[i].state === "air") n++; return n; };
  // the landings still to come, soonest first (all but one prop, when given)
  Act.prototype.landings = function (except) {
    var out = [];
    for (var i = 0; i < this.props.length; i++) {
      var p = this.props[i];
      if (p.state === "air" && p !== except) out.push({ t: p.f.T, x: p.f.lx, z: p.f.lz, id: p.id });
    }
    return out.sort(function (a, b) { return a.t - b.t; });
  };
  Act.prototype.spawn = function (anchor) {
    var M = this.M, first = this.nextId === 1, sp = span(M, this.target);
    var lo = first ? Math.max(sp.lo, 1.6) : sp.lo, hi = Math.max(lo + 0.3, sp.hi);
    var to = plan(M, this.landings(), anchor.t, anchor, lo, hi, this.rnd);
    // (the cannon on the far side from where it comes down, so it flies across)
    var cs = cannons(M), c = to.x < 0 ? cs[1] : cs[0];
    if (Math.abs(to.x) < 0.8) c = cs[this.shots % 2];
    this.shots++;
    var id = this.nextId++;
    var p = { id: id, kind: KINDS[(id - 1) % KINDS.length], hue: (id - 1) % 7, f: launch(c, anchor.t, to), state: "air", born: anchor.t, from: c, bounces: 0 };
    this.props.push(p);
    this.most = Math.max(this.most, this.alive());
    this.events.push({ type: "cannon", t: anchor.t, id: id, x: c.x, y: c.y, z: c.z });
  };
  Act.prototype.bounce = function (p, T) {
    var M = this.M, n = this.alive();
    this.bounces++; this.since++; this.caught++; p.bounces++;
    this.score += n;
    this.events.push({ type: "bounce", t: T, id: p.id, x: p.f.lx, z: p.f.lz, pts: n });
    if (this.since >= joinAfter(this.target) && this.target < M.max) {
      this.target++; this.since = 0;
      this.events.push({ type: "more", t: T, target: this.target });
    }
    var anchor = { t: T, x: p.f.lx, z: p.f.lz };
    var sp = span(M, Math.max(n, this.target));
    var to = plan(M, this.landings(p), T, anchor, sp.lo, sp.hi, this.rnd);
    p.f = launch({ x: anchor.x, y: 0, z: anchor.z }, T, to);
    // one more joins from the cannon, right as this one bounces, when one is due
    if (this.alive() < this.target && T >= this.spawnAt && this.endAt == null) this.spawn(anchor);
  };
  Act.prototype.miss = function (p, T) {
    p.state = "missed"; p.missedAt = T;
    if (this.endAt != null) return;
    this.lives--;
    this.events.push({ type: "miss", t: T, id: p.id, x: p.f.lx, z: p.f.lz, lives: this.lives });
    this.spawnAt = T + GRACE;
    if (this.lives <= 0) this.endAt = T + 1.4;
  };
  // vel: the trampoline's wanted velocity { x, z } (held to its top speed)
  Act.prototype.update = function (dt, vel) {
    if (this.over) return;
    var M = this.M, tr = this.tramp, t0 = this.t, t1 = t0 + dt, i, p;
    var vx = (vel && vel.x) || 0, vz = M.dims === 2 ? (vel && vel.z) || 0 : 0;
    var sp = Math.sqrt(vx * vx + vz * vz);
    if (sp > M.speed) { vx *= M.speed / sp; vz *= M.speed / sp; }
    var x0 = tr.x, z0 = tr.z;
    var x1 = Math.max(-M.half, Math.min(M.half, x0 + vx * dt)), z1 = Math.max(-M.half, Math.min(M.half, z0 + vz * dt));
    tr.vx = dt > 0 ? (x1 - x0) / dt : 0; tr.vz = dt > 0 ? (z1 - z0) / dt : 0;
    // every landing in this step, in order, each against where the trampoline
    // is at its own moment (so a slow frame catches what a fast one would)
    for (;;) {
      var due = null;
      for (i = 0; i < this.props.length; i++) {
        p = this.props[i];
        if (p.state === "air" && p.f.T <= t1 && (!due || p.f.T < due.f.T)) due = p;
      }
      if (!due) break;
      var k = dt > 0 ? Math.max(0, Math.min(1, (due.f.T - t0) / dt)) : 1;
      var at_ = { x: x0 + (x1 - x0) * k, z: z0 + (z1 - z0) * k };
      if (this.endAt == null && dist(at_, { x: due.f.lx, z: due.f.lz }) <= M.catchR) this.bounce(due, due.f.T);
      else this.miss(due, due.f.T);
    }
    tr.x = x1; tr.z = z1; this.t = t1;
    // the dropped ones fall on to the floor and lie there a while
    for (i = this.props.length - 1; i >= 0; i--) {
      p = this.props[i];
      if (p.state === "missed" && at(p.f, t1).y <= FLOOR + R * 0.6) {
        p.state = "down"; p.downAt = t1; p.rest = at(p.f, t1); p.rest.y = FLOOR + R * 0.6;
        this.events.push({ type: "thud", t: t1, id: p.id });
      } else if (p.state === "down" && t1 - p.downAt > REST) this.props.splice(i, 1);
    }
    // the first prop, and a new one after the last was dropped
    if (this.endAt == null && this.alive() === 0 && t1 >= this.spawnAt) this.spawn({ t: t1, x: tr.x, z: tr.z });
    if (this.endAt != null && t1 >= this.endAt) { this.over = true; this.events.push({ type: "over", t: t1 }); }
  };
  // where a prop is now
  Act.prototype.where = function (p) { return p.state === "down" ? p.rest : at(p.f, this.t); };
  Act.prototype.take = function () { var e = this.events; this.events = []; return e; };

  root.KeepyJuggle = { G: G, MODES: MODES, span: span, REACH: REACH, LAG: LAG, FREE: FREE, EDGE: EDGE, reach: reach, dist: dist, inside: inside, plan: plan, launch: launch, at: at, apex: apex,
    Act: Act, mulberry: mulberry, joinAfter: joinAfter, cannons: cannons, KINDS: KINDS, LIVES: LIVES, FLOOR: FLOOR, R: R, GRACE: GRACE };
})(typeof window !== "undefined" ? window : this);
