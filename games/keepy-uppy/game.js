/* =====================================================================
   Keepy Uppy: a juggling act under the big top. Steer a trampoline round
   the ring and bounce every prop the cannons fire in; more join the act as
   it goes, each landing in a moment of its own (juggle.js plans when and
   where). 2D is the center ring, left and right; 3D is the whole square,
   seen from the stands. Drop three and the show is over.
   ===================================================================== */
(function () {
  "use strict";

  var J = window.KeepyJuggle;
  var $ = function (id) { return document.getElementById(id); };
  function fx() { return !(window.RM_ON && window.RM_ON()); }
  var store = window.GameShell ? GameShell.store : {
    get: function (k, f) { try { var v = localStorage.getItem(k); return v == null ? f : v; } catch (e) { return f; } },
    set: function (k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } }
  };
  function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }

  // each prop's colour, by its place in the line of props (juggle.js KINDS)
  var PAL = ["#e8433b", "#3fb6e8", "#2fc08a", "#a46cf5", "#ffd23a", "#ff7a2f", "#ef5fa7"];
  var MODES = { "2d": { name: "2D" }, "3d": { name: "3D" } };
  var TOP = 8.6;            // the top of the view (the highest throw is about 8.2)
  var F = J.FLOOR;
  var RING_T = 1.2;         // a landing's ring closes in over its last RING_T seconds
  var DISPLAY = "\"Ultra\", \"Rockwell Extra Bold\", Georgia, serif";

  // ---- canvas and the two views ------------------------------------------------------------
  var cv = $("stage"), g = cv.getContext("2d");
  var dpr = 1, VW = 0, VH = 0, PADT = 64;
  var v2 = { S: 1, Sy: 1, cx: 0, by: 0 };   // 2D: pixels a unit (across, and up), the middle, the screen y of the mat
  var cam = null;                        // 3D: the camera
  function layout() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    VW = window.innerWidth; VH = window.innerHeight;
    cv.width = Math.round(VW * dpr); cv.height = Math.round(VH * dpr);
    PADT = VW <= 640 ? 100 : 64;
    var availW = VW - 16, availH = VH - PADT - 12;
    // 2D: the ring from cannon to cannon, the rigging down to the curb
    var M2 = J.MODES["2d"], halfW = M2.half + 1.7, yLo = F - 0.95;
    // (on a tall narrow screen the heights stretch, up to 1.8 times the width's
    // scale, so the ring isn't a strip across the middle)
    var fitH = availH / (TOP - yLo), S = Math.min(availW / (2 * halfW), fitH), Sy = Math.min(fitH, S * 1.8);
    v2 = { S: S, Sy: Sy, cx: VW / 2, by: PADT + TOP * Sy + Math.max(0, availH - (TOP - yLo) * Sy) / 2 };
    // 3D: a camera in the stands, framed so the square, the cannons and the
    // highest throw all fit
    var M3 = J.MODES["3d"], h = M3.half;
    var C = { x: 0, y: 9.4, z: -12.4 }, T = { x: 0, y: 2.2, z: 0.9 };
    var f = norm({ x: T.x - C.x, y: T.y - C.y, z: T.z - C.z });
    var r = norm(cross({ x: 0, y: 1, z: 0 }, f)), u = cross(f, r);
    cam = { C: C, f: f, r: r, u: u, focal: 1, ox: 0, oy: 0 };
    var lo = { x: Infinity, y: Infinity }, hi = { x: -Infinity, y: -Infinity };
    [-(h + 1.4), h + 1.4].forEach(function (x) {
      [-(h + 1.0), h + 1.5].forEach(function (z) {
        [F, TOP].forEach(function (y) {
          var q = camSpace(x, y, z), px = q.x / q.z, py = -q.y / q.z;
          lo.x = Math.min(lo.x, px); hi.x = Math.max(hi.x, px); lo.y = Math.min(lo.y, py); hi.y = Math.max(hi.y, py);
        });
      });
    });
    cam.focal = Math.min(availW / (hi.x - lo.x), availH / (hi.y - lo.y));
    cam.ox = VW / 2 - cam.focal * (lo.x + hi.x) / 2;
    cam.oy = PADT + availH / 2 - cam.focal * (lo.y + hi.y) / 2;
  }
  function norm(v) { var l = Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z) || 1; return { x: v.x / l, y: v.y / l, z: v.z / l }; }
  function cross(a, b) { return { x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x }; }
  function camSpace(x, y, z) {
    var dx = x - cam.C.x, dy = y - cam.C.y, dz = z - cam.C.z;
    return { x: dx * cam.r.x + dy * cam.r.y + dz * cam.r.z, y: dx * cam.u.x + dy * cam.u.y + dz * cam.u.z, z: dx * cam.f.x + dy * cam.f.y + dz * cam.f.z };
  }
  // a point of the ring on the screen: x, y, its scale (pixels a unit there) and depth
  function P3(x, y, z) {
    var q = camSpace(x, y, z), k = cam.focal / q.z;
    return { x: cam.ox + q.x * k, y: cam.oy - q.y * k, k: k, d: q.z };
  }
  // where on the plane at height y a screen point is (for a finger on the ring)
  function unproject(sx, sy, y) {
    var a = (sx - cam.ox) / cam.focal, b = -(sy - cam.oy) / cam.focal;
    var d = { x: cam.r.x * a + cam.u.x * b + cam.f.x, y: cam.r.y * a + cam.u.y * b + cam.f.y, z: cam.r.z * a + cam.u.z * b + cam.f.z };
    if (d.y > -1e-6) return null;
    var s = (y - cam.C.y) / d.y;
    return { x: cam.C.x + d.x * s, z: cam.C.z + d.z * s };
  }
  function X2(x) { return v2.cx + x * v2.S; }
  function Y2(y) { return v2.by - y * v2.Sy; }
  // (in 2D, below the mat a prop drops to the middle of the floor's band)
  var MIDF = F - 0.27;
  function Y2p(y) { return y >= 0 ? Y2(y) : Y2(0) + (Y2(MIDF) - Y2(0)) * Math.min(1, y / (F + J.R * 0.6)); }

  // ---- sound ---------------------------------------------------------------------------------
  var actx = null, noiseBuf = null, silent = false;
  function audio() {
    if (silent) return null;
    if (!actx) { var AC = window.AudioContext || window.webkitAudioContext; if (AC) actx = new AC(); }
    if (actx && actx.state === "suspended") actx.resume();
    return actx;
  }
  function tone(f, dur, type, vol, delay, f2) {
    var ac = audio(); if (!ac) return;
    var t0 = ac.currentTime + (delay || 0), o = ac.createOscillator(), gn = ac.createGain();
    o.type = type || "sine"; o.frequency.setValueAtTime(f, t0);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t0 + dur);
    gn.gain.setValueAtTime(0.0001, t0); gn.gain.exponentialRampToValueAtTime(vol || 0.08, t0 + 0.01); gn.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(gn); gn.connect(ac.destination); o.start(t0); o.stop(t0 + dur + 0.05);
  }
  function noise(dur, freq, vol) {
    var ac = audio(); if (!ac) return;
    if (!noiseBuf) { noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); var d = noiseBuf.getChannelData(0); for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    var src = ac.createBufferSource(), bp = ac.createBiquadFilter(), gn = ac.createGain(), t0 = ac.currentTime;
    src.buffer = noiseBuf; bp.type = "bandpass"; bp.frequency.value = freq; bp.Q.value = 0.8;
    gn.gain.setValueAtTime(vol, t0); gn.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(bp); bp.connect(gn); gn.connect(ac.destination); src.start(t0); src.stop(t0 + dur + 0.05);
  }
  function sfxBoing(hue) { var f = 190 + hue * 22; tone(f, 0.24, "sine", 0.13, 0, f * 2.3); tone(f * 2, 0.12, "triangle", 0.03, 0, f * 3.2); }
  function sfxCannon() { noise(0.32, 260, 0.35); tone(110, 0.22, "square", 0.04, 0, 45); }
  function sfxThud() { tone(85, 0.28, "triangle", 0.18, 0, 45); noise(0.12, 180, 0.12); }
  function sfxHonk() { tone(420, 0.13, "square", 0.05, 0, 360); tone(420, 0.16, "square", 0.05, 0.17, 340); }
  function sfxMore() { [523, 659, 784, 1047].forEach(function (f, i) { tone(f, 0.18, "triangle", 0.06, i * 0.08); }); }
  // the sad trombone
  function sfxOver() {
    var ac = audio(); if (!ac) return;
    [[392, 0], [370, 0.42], [349, 0.84]].forEach(function (n) { tone(n[0], 0.38, "sawtooth", 0.045, n[1], n[0] * 0.97); });
    var t0 = ac.currentTime + 1.26, o = ac.createOscillator(), lfo = ac.createOscillator(), lg = ac.createGain(), gn = ac.createGain();
    o.type = "sawtooth"; o.frequency.value = 330; lfo.frequency.value = 6; lg.gain.value = 7;
    lfo.connect(lg); lg.connect(o.frequency);
    gn.gain.setValueAtTime(0.0001, t0); gn.gain.exponentialRampToValueAtTime(0.05, t0 + 0.03); gn.gain.setValueAtTime(0.05, t0 + 0.8); gn.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.2);
    o.connect(gn); gn.connect(ac.destination); o.start(t0); lfo.start(t0); o.stop(t0 + 1.25); lfo.stop(t0 + 1.25);
  }

  // ---- the show ------------------------------------------------------------------------------
  var mode = store.get("keepyuppy_mode", "2d"); if (!MODES[mode]) mode = "2d";
  // the landing spotlights (beams, pools, closing rings, the lines down to
  // the floor in 3D): a switch on the menu, kept; off, a show keeps a best of its own
  var spots = store.get("keepyuppy_spots", "1") !== "0";
  var bests = {};
  Object.keys(MODES).forEach(function (m) {
    ["", "_nospot"].forEach(function (sfx) { bests[m + sfx] = window.GameShell ? GameShell.best("keepyuppy_best_" + m + sfx, { higher: true }) : null; });
  });
  function bestNow() { return bests[mode + (spots ? "" : "_nospot")]; }

  var state = "menu";        // menu | play | over
  var act = null, demo = null, runBest = 0, overAt = 0, seedNext = null;
  var held = { left: false, right: false, up: false, down: false };
  var ptr = null;            // a finger (or the mouse, held) on the ring: { id, w: the point it holds }
  var spins = {};            // each prop's turn in the air (it turns only with Visual FX on)
  var fxT = 0;               // the scenery's own clock (Visual FX on only)
  // ---- the crowd: never quite still, livelier with every bounce. Each one sways
  // and bobs a little in a time of their own; a bounce lifts the cheer (more
  // with more props up), one more prop joining lifts it all the way, a drop
  // hushes it, and it settles back over a second or two. Visual FX off, it
  // holds where it is (its clock and its cheer stand still)
  var cheer = 0;
  function cheerUp(n) { if (fx()) cheer = Math.min(1, cheer + 0.2 + 0.05 * (n || 1)); }
  // how far audience member id is up off their seat, in heads (0 to about 1)
  function liftOf(id) {
    var ph = id * 2.399, rate = 5.5 + (id * 7 % 5) * 0.5, keen = 0.4 + 0.6 * ((id * 13) % 7) / 6;
    var sway = 0.5 + 0.5 * Math.sin(fxT * (1.3 + (id % 3) * 0.25) + ph);
    var hop = Math.max(0, Math.sin(fxT * rate + ph));
    return 0.3 * sway + (0.25 + 0.75 * cheer) * hop * keen;
  }
  var floaters = [], puffs = [], confetti = [], banner = null;
  var OVER_WAIT = 700;

  function clearInput() { held.left = held.right = held.up = held.down = false; ptr = null; }
  function startRun(m, seed) {
    if (m && MODES[m]) mode = m;
    store.set("keepyuppy_mode", mode);
    audio();
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    state = "play";
    act = new J.Act(mode, seed != null ? seed : seedNext);
    runBest = bestNow() ? bestNow().get() : 0;
    clearInput(); spins = {}; cheer = 0; floaters = []; puffs = []; confetti = []; banner = null;
    $("menu").hidden = true; $("over").hidden = true; $("hud").hidden = false;
    hud();
  }
  function hud() {
    if (!act) return;
    var n = act.alive();
    $("hud-score").textContent = act.score;
    $("hud-props").textContent = n + (n === 1 ? " prop" : " props");
    var noses = $("hud-lives").children;
    for (var i = 0; i < noses.length; i++) noses[i].classList.toggle("lost", i >= act.lives);
    $("hud-lives").setAttribute("aria-label", act.lives + (act.lives === 1 ? " life" : " lives") + " left");
  }
  // what happened in the act this frame: sound, the mat's give, the words
  function handle(evs) {
    for (var i = 0; i < evs.length; i++) {
      var e = evs[i], p = byId(e.id);
      if (e.type === "bounce") {
        sfxBoing(p ? p.hue : 0);
        cheerUp(e.pts);
        floaters.push({ x: e.x, z: e.z, t: e.t, text: "+" + e.pts, c: p ? PAL[p.hue] : "#fff" });
        // (a new best is kept the moment it's passed)
        if (bestNow() && act.score > runBest) bestNow().submit(act.score);
      } else if (e.type === "cannon") {
        sfxCannon();
        puffs.push({ x: e.x, y: e.y, z: e.z, t: e.t });
        if (e.id === 1) banner = { text: "Here comes the first one!", t: e.t };
      } else if (e.type === "more") {
        sfxMore();
        if (fx()) cheer = 1;
        banner = { text: "One more joins the act!", t: e.t };
        if (fx()) for (var k = 0; k < 48; k++) confetti.push({ x: Math.random() * VW, y: PADT - 10 - Math.random() * 60, vx: (Math.random() - 0.5) * 60, vy: 60 + Math.random() * 90, c: PAL[k % PAL.length], a: Math.random() * 6, t: e.t });
      } else if (e.type === "miss") {
        sfxHonk();
        cheer *= 0.3;
        banner = { text: e.lives > 0 ? "Dropped! " + e.lives + (e.lives === 1 ? " nose" : " noses") + " left" : "Dropped the last one", t: e.t, bad: true };
      } else if (e.type === "thud") sfxThud();
    }
    if (evs.length) hud();
  }
  function byId(id) { if (!act) return null; for (var i = 0; i < act.props.length; i++) if (act.props[i].id === id) return act.props[i]; return null; }

  function gameOver() {
    state = "over";
    overAt = performance.now();
    clearInput();
    var bb = bestNow(), sc = act.score;
    var isBest = bb && sc > 0 ? (bb.submit(sc) || sc > runBest) : false;
    $("over-title").textContent = "The show is over";
    $("over-msg").textContent = sc;
    var line = document.createElement("span"), best = document.createElement("span");
    line.textContent = act.caught + (act.caught === 1 ? " bounce" : " bounces") + " · " + act.most + (act.most === 1 ? " prop" : " props") + " in the air at once" + (spots ? "" : " · no spotlights");
    best.className = "best" + (isBest ? " record" : "");
    best.textContent = isBest ? "a new " + MODES[mode].name + " record" + (spots ? "" : " without spotlights") : bb && bb.get() ? "best: " + bb.get() : "no record yet";
    $("over-stats").replaceChildren(line, best);
    $("hud").hidden = true;
    $("over").hidden = false;
    sfxOver();
  }

  // the trampoline's wanted velocity: the keys, else toward a finger
  function wantVel(dt) {
    if (!act) return { x: 0, z: 0 };
    var M = act.M, tr = act.tramp;
    var kx = (held.right ? 1 : 0) - (held.left ? 1 : 0), kz = M.dims === 2 ? (held.up ? 1 : 0) - (held.down ? 1 : 0) : 0;
    if (kx || kz) { var l = Math.sqrt(kx * kx + kz * kz); return { x: kx / l * M.speed, z: kz / l * M.speed }; }
    if (ptr && ptr.w) {
      var dx = ptr.w.x - tr.x, dz = M.dims === 2 ? ptr.w.z - tr.z : 0, d = Math.sqrt(dx * dx + dz * dz);
      if (d < 1e-6) return { x: 0, z: 0 };
      var v = Math.min(M.speed, d / Math.max(dt, 1e-3));
      return { x: dx / d * v, z: dz / d * v };
    }
    return { x: 0, z: 0 };
  }
  // the menu's act behind the card: a juggler who never drops one, three props up
  function newDemo() {
    var d = new J.Act(mode, 7);
    d.target = 3; d.since = -1e9; d.spawnAt = 0.2;
    spins = {};
    for (var i = 0; i < 300; i++) { d.update(1 / 30, botVel(d, 1 / 30)); d.take(); }
    return d;
  }
  function botVel(a, dt) {
    var L = a.landings();
    if (!L.length) return { x: 0, z: 0 };
    var dx = L[0].x - a.tramp.x, dz = L[0].z - a.tramp.z, d = Math.sqrt(dx * dx + dz * dz);
    if (d < 1e-6) return { x: 0, z: 0 };
    var v = Math.min(a.M.speed, d / Math.max(dt, 1e-3));
    return { x: dx / d * v, z: dz / d * v };
  }

  // the props turn in the air (Visual FX on; off, they hold where they are)
  function turnProps(a, dt) {
    if (!fx()) return;
    for (var i = 0; i < a.props.length; i++) {
      var p = a.props[i];
      if (p.state !== "air" && p.state !== "missed") continue;
      var rate = (p.id % 2 ? 1 : -1) * (5 + (p.id % 3) * 1.6);
      if (p.kind === "ball" || p.kind === "hat" || p.kind === "plate") rate *= 0.35;
      spins[p.id] = (spins[p.id] || p.id * 0.7) + rate * dt;
    }
  }
  function stepAct(dt, vel) {
    act.update(dt, vel);
    handle(act.take());
    turnProps(act, dt);
    if (act.over && state === "play") gameOver();
  }
  function update(dt) {
    if (fx()) { fxT += dt; cheer = Math.max(0, cheer - dt * 0.6); }
    if (state === "play" && act) stepAct(dt, wantVel(dt));
    else if (state === "menu" && demo && fx()) {
      demo.update(dt, botVel(demo, dt));
      demo.take().forEach(function (e) { if (e.type === "bounce") cheerUp(e.pts); });
      turnProps(demo, dt);
      if (demo.over) demo = newDemo();
    }
  }

  // ---- drawing: the tent ---------------------------------------------------------------------
  var marks = 0, mats = 0, floorIds = [], matIds = [], touch = [];
  function draw() {
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    marks = 0; mats = 0; floorIds = []; matIds = []; touch = [];
    var a = state === "menu" ? demo : act;
    var m = a ? a.mode : mode;
    drawTent();
    if (m === "2d") draw2D(a); else draw3D(a);
    if (a && state === "play") drawWords(a);
  }
  function drawTent() {
    var grd = g.createLinearGradient(0, 0, 0, VH);
    grd.addColorStop(0, "#110920"); grd.addColorStop(0.55, "#22112e"); grd.addColorStop(1, "#2a1326");
    g.fillStyle = grd; g.fillRect(0, 0, VW, VH);
    // the canvas, in crimson and ivory stripes fanning down from the king pole
    var ax = VW / 2, ay = -VH * 0.35, n = 22, span = VW * 2.2;
    for (var i = 0; i < n; i++) {
      g.fillStyle = i % 2 ? "rgba(150, 28, 48, 0.30)" : "rgba(226, 207, 174, 0.10)";
      var x0 = ax - span / 2 + (span * i) / n, x1 = ax - span / 2 + (span * (i + 1)) / n;
      g.beginPath(); g.moveTo(ax, ay); g.lineTo(x0, VH); g.lineTo(x1, VH); g.closePath(); g.fill();
    }
    // the dark of the rigging above
    var top = g.createLinearGradient(0, 0, 0, VH * 0.45);
    top.addColorStop(0, "rgba(10, 5, 18, 0.85)"); top.addColorStop(1, "rgba(10, 5, 18, 0)");
    g.fillStyle = top; g.fillRect(0, 0, VW, VH * 0.45);
    // a string of bunting across the top
    var by = PADT + 6, sag = Math.min(60, VH * 0.06);
    g.strokeStyle = "rgba(239, 192, 74, 0.35)"; g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(0, by); g.quadraticCurveTo(VW / 2, by + sag * 2, VW, by); g.stroke();
    var flags = Math.max(8, Math.round(VW / 46));
    for (var k = 0; k <= flags; k++) {
      var s = k / flags, fxp = s * VW, fy = (1 - s) * (1 - s) * by + 2 * (1 - s) * s * (by + sag * 2) + s * s * by;
      g.fillStyle = ["rgba(232, 67, 59, 0.55)", "rgba(239, 192, 74, 0.55)", "rgba(63, 182, 232, 0.5)"][k % 3];
      g.beginPath(); g.moveTo(fxp - 8, fy); g.lineTo(fxp + 8, fy); g.lineTo(fxp, fy + 15); g.closePath(); g.fill();
    }
    // two spotlights from the rigging, sweeping slowly (Visual FX on; off, they hold still)
    for (var j = 0; j < 2; j++) {
      var sx = j ? VW * 0.92 : VW * 0.08, ang = (j ? -1 : 1) * (0.42 + 0.16 * Math.sin(fxT * 0.35 + j * 2.1));
      var len = VH * 1.3, w = 0.11;
      g.fillStyle = "rgba(255, 214, 140, 0.05)";
      g.beginPath(); g.moveTo(sx, -10);
      g.lineTo(sx + Math.sin(ang - w) * len, -10 + Math.cos(ang - w) * len);
      g.lineTo(sx + Math.sin(ang + w) * len, -10 + Math.cos(ang + w) * len);
      g.closePath(); g.fill();
    }
  }

  // ---- drawing: the props, in either view ------------------------------------------------------
  // a prop of its kind, its middle at (x, y), r pixels across the middle, turned ang
  function drawProp(p, x, y, r, ang, alpha) {
    var c = PAL[p.hue];
    g.save(); g.globalAlpha = alpha == null ? 1 : alpha; g.translate(x, y);
    g.lineJoin = "round";
    if (p.kind === "ball") {
      g.rotate(ang);
      g.fillStyle = c; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill();
      g.fillStyle = "#fff5e6";
      g.beginPath(); g.ellipse(0, 0, r, r * 0.34, 0, 0, 7); g.fill();
      g.fillStyle = c; g.beginPath(); g.ellipse(0, 0, r, r * 0.14, 0, 0, 7); g.fill();
      g.fillStyle = "rgba(255, 255, 255, 0.45)"; g.beginPath(); g.arc(-r * 0.35, -r * 0.42, r * 0.2, 0, 7); g.fill();
      g.strokeStyle = "rgba(20, 8, 20, 0.55)"; g.lineWidth = Math.max(1, r * 0.08); g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke();
    } else if (p.kind === "club") {
      g.rotate(ang);
      // the bulb, the neck and the knob, about two of r long
      g.fillStyle = "#fff5e6"; g.strokeStyle = "rgba(20, 8, 20, 0.6)"; g.lineWidth = Math.max(1, r * 0.08);
      g.beginPath(); g.moveTo(0, -r * 1.25);
      g.bezierCurveTo(r * 0.75, -r * 1.15, r * 0.62, r * 0.1, r * 0.16, r * 0.55);
      g.lineTo(r * 0.14, r * 1.05); g.lineTo(-r * 0.14, r * 1.05); g.lineTo(-r * 0.16, r * 0.55);
      g.bezierCurveTo(-r * 0.62, r * 0.1, -r * 0.75, -r * 1.15, 0, -r * 1.25);
      g.fill(); g.stroke();
      g.fillStyle = c;
      g.fillRect(-r * 0.5, -r * 0.55, r, r * 0.26);
      g.beginPath(); g.arc(0, r * 1.12, r * 0.2, 0, 7); g.fill(); g.stroke();
    } else if (p.kind === "ring") {
      var sq = 0.35 + 0.65 * Math.abs(Math.cos(ang));
      g.strokeStyle = "rgba(20, 8, 20, 0.6)"; g.lineWidth = r * 0.46;
      g.beginPath(); g.ellipse(0, 0, r * 0.82, r * 0.82 * sq, 0.3, 0, 7); g.stroke();
      g.strokeStyle = c; g.lineWidth = r * 0.32;
      g.beginPath(); g.ellipse(0, 0, r * 0.82, r * 0.82 * sq, 0.3, 0, 7); g.stroke();
    } else if (p.kind === "plate") {
      g.rotate(Math.sin(ang) * 0.35);
      g.fillStyle = c; g.beginPath(); g.ellipse(0, 0, r * 1.15, r * 0.46, 0, 0, 7); g.fill();
      g.fillStyle = "#fff5e6"; g.beginPath(); g.ellipse(0, -r * 0.03, r * 0.8, r * 0.28, 0, 0, 7); g.fill();
      g.strokeStyle = "rgba(20, 8, 20, 0.55)"; g.lineWidth = Math.max(1, r * 0.08);
      g.beginPath(); g.ellipse(0, 0, r * 1.15, r * 0.46, 0, 0, 7); g.stroke();
    } else if (p.kind === "chicken") {
      g.rotate(ang);
      g.strokeStyle = "rgba(20, 8, 20, 0.6)"; g.lineWidth = Math.max(1, r * 0.08);
      // a rubber chicken: a long yellow body, a head with a red comb, an orange beak
      g.fillStyle = c;
      g.beginPath(); g.ellipse(0, r * 0.15, r * 0.48, r * 0.95, 0, 0, 7); g.fill(); g.stroke();
      g.beginPath(); g.arc(0, -r * 0.92, r * 0.36, 0, 7); g.fill(); g.stroke();
      g.fillStyle = "#e8433b";
      g.beginPath(); g.arc(-r * 0.12, -r * 1.3, r * 0.13, 0, 7); g.arc(r * 0.08, -r * 1.33, r * 0.13, 0, 7); g.fill();
      g.fillStyle = "#ff8a2a";
      g.beginPath(); g.moveTo(r * 0.3, -r * 0.98); g.lineTo(r * 0.62, -r * 0.88); g.lineTo(r * 0.3, -r * 0.8); g.closePath(); g.fill();
      g.fillStyle = "#221018"; g.beginPath(); g.arc(r * 0.1, -r * 0.98, r * 0.06, 0, 7); g.fill();
    } else {
      // a top hat with a coloured band
      g.rotate(Math.sin(ang) * 0.4);
      g.fillStyle = "#1c1424"; g.strokeStyle = "rgba(239, 192, 74, 0.6)"; g.lineWidth = Math.max(1, r * 0.07);
      g.beginPath(); g.ellipse(0, r * 0.62, r * 1.05, r * 0.26, 0, 0, 7); g.fill(); g.stroke();
      g.fillRect(-r * 0.62, -r * 0.8, r * 1.24, r * 1.42); g.strokeRect(-r * 0.62, -r * 0.8, r * 1.24, r * 1.42);
      g.fillStyle = c; g.fillRect(-r * 0.62, r * 0.18, r * 1.24, r * 0.3);
      g.beginPath(); g.ellipse(0, -r * 0.8, r * 0.62, r * 0.16, 0, 0, 7); g.fillStyle = "#2c2236"; g.fill(); g.stroke();
    }
    g.restore();
  }
  function angleOf(p) {
    if (p.state === "down") return p.kind === "club" || p.kind === "chicken" ? Math.PI / 2 : 0;
    return spins[p.id] != null ? spins[p.id] : p.id * 0.7;
  }
  function fade(p, a) { return p.state === "down" ? clamp01(1 - (a.t - p.downAt) / 1.6) : 1; }
  // ---- a bounce's contact with the mat (drawing only: the act bounces a prop the
  // moment its middle comes down to y = 0). A prop is drawn resting on its bottom.
  // For BW seconds either side of a bounce that bottom is pulled down into the
  // mat, most at the bounce itself and most near the mat's middle (none past its
  // edge), and the mat gives under it; a prop that will miss has none, as the
  // trampoline isn't under it.
  var BW = 0.1;
  // a prop's bottom as drawn (world y), and how far into the mat it presses
  function bottomOf(p, a) {
    var w = a.where(p);
    if (p.state !== "air") return { y: w.y, press: 0 };
    var tl = p.f.T - a.t, s = a.t - p.f.t0, dt = null;
    if (tl >= 0 && tl < BW) dt = tl;
    else if (p.bounces > 0 && p.f.y0 === 0 && s >= 0 && s < BW) dt = s;
    if (dt == null) return { y: w.y, press: 0 };
    var two = a.M.dims === 2, dx = w.x - a.tramp.x, dz = two ? w.z - a.tramp.z : 0;
    var u = Math.sqrt(dx * dx + dz * dz) / (two ? 0.76 : 0.82), v = dt / BW;
    var k = u >= 1 ? 0 : (1 - u * u) * (1 - v * v) * (1 - v * v) * (two ? 0.2 : 0.14);
    return { y: w.y - k, press: k };
  }

  // ---- drawing: 2D, the center ring from the side ----------------------------------------------
  function draw2D(a) {
    var S = v2.S, M = J.MODES["2d"], i;
    // the crowd behind the ring
    var yb = Y2(F), yt = Y2(F + 1.5);
    g.fillStyle = "#2a1530"; g.fillRect(0, yt, VW, yb - yt);
    for (var row = 2; row >= 0; row--) {
      g.fillStyle = ["#160b1c", "#1b0e22", "#211128"][row];
      var hy = Y2(F + 0.3 + row * 0.42), off = row % 2 ? 0.25 : 0;
      g.strokeStyle = g.fillStyle; g.lineWidth = Math.max(2, 0.08 * S); g.lineCap = "round";
      for (var hx = -Math.ceil(VW / S); hx * S < VW; hx += 0.5) {
        var sx = X2(hx + off);
        if (sx < -20 || sx > VW + 20) continue;
        // (each on their seat, up off it a little: see liftOf; a keen few, arms up in a cheer)
        var id = row * 1000 + Math.round(hx * 2) + 500, up = liftOf(id) * 0.09 * S;
        g.beginPath(); g.arc(sx, hy - up, 0.2 * S, 0, 7); g.fill();
        g.fillRect(sx - 0.22 * S, hy + 0.12 * S - up, 0.44 * S, 0.3 * S + up);
        if (cheer > 0.3 && id % 4 === 0 && up > 0.05 * S) {
          g.beginPath();
          g.moveTo(sx - 0.17 * S, hy + 0.18 * S - up); g.lineTo(sx - 0.3 * S, hy - 0.22 * S - up);
          g.moveTo(sx + 0.17 * S, hy + 0.18 * S - up); g.lineTo(sx + 0.3 * S, hy - 0.22 * S - up);
          g.stroke();
        }
      }
      g.lineCap = "butt";
    }
    // the sawdust floor, a pool of warm light on it, and the curb in front
    var yf = Y2(F - 0.55);
    g.fillStyle = "#8a5d33"; g.fillRect(0, yb, VW, yf - yb);
    var pool = g.createRadialGradient(v2.cx, Y2(MIDF), 0, v2.cx, Y2(MIDF), 7 * S);
    pool.addColorStop(0, "rgba(255, 205, 130, 0.35)"); pool.addColorStop(1, "rgba(255, 205, 130, 0)");
    g.fillStyle = pool; g.fillRect(0, yb, VW, yf - yb);
    var cb = Y2(F - 0.95), bw = 0.8 * S, start = v2.cx - Math.ceil(v2.cx / bw + 1) * bw;
    for (i = 0; start + i * bw < VW; i++) { g.fillStyle = i % 2 ? "#f1dfbd" : "#b31f2f"; g.fillRect(start + i * bw, yf, bw + 1, cb - yf); }
    g.fillStyle = "rgba(0, 0, 0, 0.25)"; g.fillRect(0, yf, VW, 3);
    g.fillStyle = "#130917"; g.fillRect(0, cb, VW, VH - cb);
    // the cannons, one each side
    J.cannons(M).forEach(function (c) { drawCannon2D(c); });
    if (!a) { drawTramp2D(0, 0); return; }
    // each prop's spotlight: a beam from the rigging and a pool where it comes
    // down, with a ring that closes in as it falls (the next one brightest)
    var L = a.landings(), soon = L.length ? L[0].id : null;
    for (i = 0; spots && i < a.props.length; i++) {
      var p = a.props[i];
      if (p.state !== "air") continue;
      marks++;
      var tl = p.f.T - a.t, u = clamp01(1 - tl / 2), x = X2(p.f.lx), col = PAL[p.hue];
      g.globalAlpha = 0.05 + 0.1 * u; g.fillStyle = col;
      g.beginPath(); g.moveTo(x - 0.12 * S, Y2(TOP + 0.6)); g.lineTo(x + 0.12 * S, Y2(TOP + 0.6)); g.lineTo(x + 0.6 * S, Y2(MIDF)); g.lineTo(x - 0.6 * S, Y2(MIDF)); g.closePath(); g.fill();
      g.globalAlpha = 0.4 + 0.5 * u;
      g.beginPath(); g.ellipse(x, Y2(MIDF), 0.55 * S, 0.16 * S, 0, 0, 7); g.fill();
      // (the closing ring only over its last moments, so a full act stays readable)
      if (tl < RING_T) {
        var rr = 0.55 + 1.0 * clamp01(tl / RING_T);
        g.globalAlpha = 0.95; g.strokeStyle = col; g.lineWidth = p.id === soon ? 3.5 : 2;
        g.beginPath(); g.ellipse(x, Y2(MIDF), rr * S, rr * 0.29 * S, 0, 0, 7); g.stroke();
      }
      g.globalAlpha = 1;
    }
    // the props' shadows, on the floor all the way (under the trampoline too:
    // seen from the side, the floor between its legs shows)
    for (i = 0; i < a.props.length; i++) {
      var q = a.props[i], w = a.where(q);
      if (q.state === "down") continue;
      var hgt = clamp01(w.y / TOP);
      g.fillStyle = "rgba(20, 8, 16, " + (0.32 * (1 - hgt)).toFixed(3) + ")";
      g.beginPath(); g.ellipse(X2(w.x), Y2(MIDF), J.R * S * (0.7 + 0.6 * (1 - hgt)), J.R * S * 0.25, 0, 0, 7); g.fill();
      floorIds.push(q.id);
    }
    // where each prop's bottom is drawn, and the mat giving under the one pressing it
    var rest = Y2(0) - MATUP * S, give = null, bots = [];
    for (i = 0; i < a.props.length; i++) {
      var pb = a.props[i], bo = bottomOf(pb, a), bx = X2(a.where(pb).x), by = bottom2(bo.y);
      bots.push(by);
      if (bo.press > 0 && by > rest && (!give || by - rest > give.dip)) give = { x: bx, dip: by - rest, id: pb.id };
    }
    drawTramp2D(a.tramp.x, give);
    for (i = 0; i < a.props.length; i++) {
      var pr = a.props[i], wp = a.where(pr), r2 = J.R * S * 1.15;
      drawProp(pr, X2(wp.x), bots[i] - r2, r2, angleOf(pr), fade(pr, a));
      if (pr.state === "air" && Math.abs(wp.x - a.tramp.x) <= 0.82) touch.push({ id: pr.id, bottom: bots[i], top: give && give.id === pr.id ? rest + give.dip : rest });
    }
  }
  // the mat's top stands MATUP·S over y = 0 (drawTramp2D's mat line, half its width up)
  var MATUP = 0.07;
  // a prop's bottom on the screen (2D), from its bottom's world y: on the mat's
  // top at y = 0, and down into the floor below it (on the floor once down)
  function bottom2(y) { return Y2p(y) - MATUP * v2.S * (1 - clamp01(y / (F + J.R * 0.6))); }
  function drawCannon2D(c) {
    var S = v2.S, sg = c.x < 0 ? -1 : 1;
    var px = X2(c.x + sg * 0.5), py = Y2(F + 0.45), mx = X2(c.x), my = Y2(c.y);
    barrel(px, py, mx, my, 0.44 * S);
    wheel(px, Y2(F + 0.2), 0.36 * S);
  }
  // a cannon's barrel from its pivot to its muzzle, w pixels thick: red, banded in gold
  function barrel(px, py, mx, my, w) {
    var dx = mx - px, dy = my - py, l = Math.sqrt(dx * dx + dy * dy) || 1, nx = -dy / l, ny = dx / l;
    g.fillStyle = "#b31f2f"; g.strokeStyle = "#4a0d18"; g.lineWidth = Math.max(1, w * 0.08);
    g.beginPath();
    g.moveTo(px + nx * w * 0.55, py + ny * w * 0.55); g.lineTo(mx + nx * w * 0.42, my + ny * w * 0.42);
    g.lineTo(mx - nx * w * 0.42, my - ny * w * 0.42); g.lineTo(px - nx * w * 0.55, py - ny * w * 0.55);
    g.closePath(); g.fill(); g.stroke();
    g.strokeStyle = "#efc04a"; g.lineWidth = Math.max(1.5, w * 0.16);
    [0.25, 0.92].forEach(function (s) {
      var bx = px + dx * s, by = py + dy * s, hw = w * (0.55 - 0.13 * s);
      g.beginPath(); g.moveTo(bx + nx * hw, by + ny * hw); g.lineTo(bx - nx * hw, by - ny * hw); g.stroke();
    });
    g.fillStyle = "#2a0810"; g.beginPath(); g.ellipse(mx, my, w * 0.32, w * 0.2, Math.atan2(dy, dx) + Math.PI / 2, 0, 7); g.fill();
  }
  function wheel(x, y, r) {
    g.fillStyle = "#5a3a1e"; g.strokeStyle = "#efc04a"; g.lineWidth = Math.max(1, r * 0.16);
    g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.stroke();
    g.beginPath();
    for (var k = 0; k < 4; k++) { var an = (k * Math.PI) / 4; g.moveTo(x + Math.cos(an) * r, y + Math.sin(an) * r); g.lineTo(x - Math.cos(an) * r, y - Math.sin(an) * r); }
    g.lineWidth = Math.max(1, r * 0.1); g.stroke();
  }
  // the trampoline from the side: legs, a padded frame in blue and gold, the mat
  // (give: { x, dip } in px, the mat pressed down at x by the prop on it)
  function drawTramp2D(x0, give) {
    var S = v2.S, x = X2(x0), y = Y2(0), w = 0.95 * S;
    g.strokeStyle = "#a7aec2"; g.lineWidth = Math.max(2, 0.09 * S); g.lineCap = "round";
    g.beginPath(); g.moveTo(x - 0.78 * w, y + 0.1 * S); g.lineTo(x - 0.95 * w, Y2(MIDF));
    g.moveTo(x + 0.78 * w, y + 0.1 * S); g.lineTo(x + 0.95 * w, Y2(MIDF)); g.stroke();
    g.fillStyle = "#2f6fd0"; g.strokeStyle = "#16306b"; g.lineWidth = Math.max(1, 0.03 * S);
    g.beginPath(); g.rect(x - w, y - 0.04 * S, 2 * w, 0.16 * S); g.fill(); g.stroke();
    g.fillStyle = "#efc04a";
    for (var k = -3; k <= 3; k++) g.fillRect(x + k * w * 0.28 - 0.04 * S, y - 0.04 * S, 0.08 * S, 0.16 * S);
    g.strokeStyle = "#1b1530"; g.lineWidth = Math.max(2, 0.1 * S);
    var l = x - 0.86 * w, r = x + 0.86 * w, my = y - 0.02 * S;
    g.beginPath(); g.moveTo(l, my);
    if (give && give.dip > 0) {
      // (lowest right under the prop, the mat running taut from each end down to it)
      var cx = Math.max(l + 2, Math.min(r - 2, give.x)), cy = my + give.dip;
      g.quadraticCurveTo(cx - (cx - l) * 0.45, cy, cx, cy); g.quadraticCurveTo(cx + (r - cx) * 0.45, cy, r, my);
    } else g.lineTo(r, my);
    g.stroke();
    g.lineCap = "butt";
  }

  // ---- drawing: 3D, the whole square from the stands ---------------------------------------------
  function circle3(cx, y, cz, r, n) {
    var pts = [];
    for (var i = 0; i < n; i++) { var an = (i / n) * Math.PI * 2; pts.push(P3(cx + Math.cos(an) * r, y, cz + Math.sin(an) * r)); }
    return pts;
  }
  // clip what follows to everywhere but inside pts (a floor outline seen from the stands)
  function outside(pts) {
    g.beginPath(); g.rect(0, 0, VW, VH);
    g.moveTo(pts[0].x, pts[0].y); for (var i = 1; i < pts.length; i++) g.lineTo(pts[i].x, pts[i].y); g.closePath();
    g.clip("evenodd");
  }
  function poly(pts) { g.beginPath(); g.moveTo(pts[0].x, pts[0].y); for (var i = 1; i < pts.length; i++) g.lineTo(pts[i].x, pts[i].y); g.closePath(); }
  function draw3D(a) {
    var M = J.MODES["3d"], h = M.half, i, k;
    // the stands, round the far side of the ring
    var A0 = 0.12, A1 = Math.PI - 0.12;
    for (k = 3; k >= 0; k--) {
      var rk = 8.6 + 0.75 * k, yk = F + 0.35 + 0.5 * k, band = [];
      for (i = 0; i <= 28; i++) { var an = A0 + (i / 28) * (A1 - A0); band.push(P3(Math.cos(an) * rk, yk + 0.5, Math.sin(an) * rk)); }
      for (i = 28; i >= 0; i--) { var an2 = A0 + (i / 28) * (A1 - A0); band.push(P3(Math.cos(an2) * rk, F, Math.sin(an2) * rk)); }
      g.fillStyle = ["#2a1530", "#25122b", "#211027", "#1c0d22"][k]; poly(band); g.fill();
      g.fillStyle = "#130a19";
      var heads = Math.round((A1 - A0) * rk / 0.5);
      for (i = 0; i <= heads; i++) {
        var a3 = A0 + (i / heads) * (A1 - A0), hp = P3(Math.cos(a3) * rk, yk + 0.68 + liftOf(k * 100 + i) * 0.12, Math.sin(a3) * rk);
        g.beginPath(); g.arc(hp.x, hp.y, 0.16 * hp.k, 0, 7); g.fill();
      }
    }
    // the sawdust ring and a pool of warm light on it
    g.fillStyle = "#83572f"; poly(circle3(0, F, 0, 7.6, 64)); g.fill();
    g.fillStyle = "rgba(255, 205, 130, 0.13)"; poly(circle3(0, F, 0, 5.4, 48)); g.fill();
    // the square: a crimson stage with a gold edge and a faint grid
    var e = h + 0.95;
    var sq = [P3(-e, F + 0.01, -e), P3(e, F + 0.01, -e), P3(e, F + 0.01, e), P3(-e, F + 0.01, e)];
    g.fillStyle = "#56142a"; poly(sq); g.fill();
    g.strokeStyle = "rgba(239, 192, 74, 0.2)"; g.lineWidth = 1;
    g.beginPath();
    for (k = 1; k < 8; k++) {
      var v = -e + (2 * e * k) / 8, p1 = P3(v, F + 0.01, -e), p2 = P3(v, F + 0.01, e), p3 = P3(-e, F + 0.01, v), p4 = P3(e, F + 0.01, v);
      g.moveTo(p1.x, p1.y); g.lineTo(p2.x, p2.y); g.moveTo(p3.x, p3.y); g.lineTo(p4.x, p4.y);
    }
    g.stroke();
    g.strokeStyle = "#efc04a"; g.lineWidth = 2.5; poly(sq); g.stroke();
    // the curb round the ring, red and ivory blocks
    for (i = 0; i < 40; i++) {
      var b0 = (i / 40) * Math.PI * 2, b1 = ((i + 1) / 40) * Math.PI * 2;
      var top = [P3(Math.cos(b0) * 7.6, F + 0.3, Math.sin(b0) * 7.6), P3(Math.cos(b1) * 7.6, F + 0.3, Math.sin(b1) * 7.6), P3(Math.cos(b1) * 8.0, F + 0.3, Math.sin(b1) * 8.0), P3(Math.cos(b0) * 8.0, F + 0.3, Math.sin(b0) * 8.0)];
      g.fillStyle = i % 2 ? "#f1dfbd" : "#b31f2f"; poly(top); g.fill();
      if (Math.sin((b0 + b1) / 2) < 0) {
        var face = [top[3], top[2], P3(Math.cos(b1) * 8.0, F, Math.sin(b1) * 8.0), P3(Math.cos(b0) * 8.0, F, Math.sin(b0) * 8.0)];
        g.fillStyle = i % 2 ? "#cdb995" : "#8e1726"; poly(face); g.fill();
      }
    }
    // the cannons at the back corners
    J.cannons(M).forEach(function (c) {
      var sg = c.x < 0 ? -1 : 1, pv = P3(c.x + sg * 0.45, F + 0.45, c.z + 0.45), mz = P3(c.x, c.y, c.z);
      barrel(pv.x, pv.y, mz.x, mz.y, 0.44 * pv.k);
      var wh = P3(c.x + sg * 0.45, F + 0.2, c.z + 0.45);
      wheel(wh.x, wh.y, 0.36 * wh.k);
    });
    var tr = a ? a.tramp : { x: 0, z: 0 };
    // the trampoline's shadow on the floor
    g.fillStyle = "rgba(10, 4, 12, 0.4)"; poly(circle3(tr.x, F + 0.02, tr.z, 0.98, 32)); g.fill();
    var items = [], foot = circle3(tr.x, F + 0.03, tr.z, 0.95, 40), trD = P3(tr.x, 0, tr.z).d, dip = 0;
    if (a) {
      var L = a.landings(), soon = L.length ? L[0].id : null;
      for (i = 0; spots && i < a.props.length; i++) {
        var p = a.props[i];
        if (p.state !== "air") continue;
        marks++;
        var tl = p.f.T - a.t, u = clamp01(1 - tl / 2), col = PAL[p.hue];
        var pool = circle3(p.f.lx, F + 0.03, p.f.lz, 0.5, 28), tp = P3(p.f.lx, TOP + 3, p.f.lz);
        var lm = pool.reduce(function (m, q) { return q.x < m.x ? q : m; }), rm = pool.reduce(function (m, q) { return q.x > m.x ? q : m; });
        g.globalAlpha = 0.04 + 0.08 * u; g.fillStyle = col;
        g.beginPath(); g.moveTo(tp.x - 0.15 * tp.k, tp.y); g.lineTo(tp.x + 0.15 * tp.k, tp.y); g.lineTo(rm.x, rm.y); g.lineTo(lm.x, lm.y); g.closePath(); g.fill();
        // (the pool and ring on the floor stop at the trampoline's footprint: its mat shows them, drawTramp3D)
        g.save(); outside(foot);
        g.globalAlpha = 0.4 + 0.5 * u; poly(pool); g.fill();
        if (tl < RING_T) {
          g.globalAlpha = 0.95; g.strokeStyle = col; g.lineWidth = p.id === soon ? 3.5 : 2;
          poly(circle3(p.f.lx, F + 0.03, p.f.lz, 0.5 + 1.0 * clamp01(tl / RING_T), 36)); g.stroke();
        }
        g.restore();
        g.globalAlpha = 1;
      }
      // the props' shadows on the floor, but none under the trampoline: its mat
      // takes them (drawTramp3D), so each prop casts one shadow, split at the rim
      g.save(); outside(foot);
      for (i = 0; i < a.props.length; i++) {
        var q1 = a.props[i];
        if (q1.state === "down") continue;
        var w1 = a.where(q1), hgt = clamp01(w1.y / TOP), rs = J.R * (0.7 + 0.5 * (1 - hgt)), fx = w1.x - tr.x, fz = w1.z - tr.z;
        if (Math.sqrt(fx * fx + fz * fz) + rs <= 0.95) continue;   // (wholly under the trampoline)
        g.fillStyle = "rgba(10, 4, 12, " + (0.38 * (1 - hgt) + 0.08).toFixed(3) + ")";
        poly(circle3(w1.x, F + 0.03, w1.z, rs, 18)); g.fill();
        floorIds.push(q1.id);
      }
      g.restore();
      // a faint line down to each (so its spot over the ring shows); one over
      // the trampoline has its line down to the mat instead (drawTramp3D)
      for (i = 0; i < a.props.length; i++) {
        var q2 = a.props[i];
        if (q2.state === "down") continue;
        var w = a.where(q2), over = w.y >= 0 && overMat(w, tr);
        if (spots && !over && w.y > 0.2) {
          var top3 = P3(w.x, w.y, w.z), bot = P3(w.x, F + 0.03, w.z);
          g.strokeStyle = "rgba(255, 240, 210, 0.16)"; g.lineWidth = 1; g.setLineDash([3, 4]);
          g.beginPath(); g.moveTo(top3.x, top3.y); g.lineTo(bot.x, bot.y); g.stroke(); g.setLineDash([]);
        }
      }
      // each prop on its bottom; one over the trampoline, at or above its mat,
      // is drawn after it (seen from above, it's in front of the mat)
      for (i = 0; i < a.props.length; i++) {
        var q4 = a.props[i], w4 = a.where(q4), bo = bottomOf(q4, a), b3 = bottom3(bo.y), d4 = P3(w4.x, b3 + J.R * 1.15, w4.z).d;
        var ox = w4.x - tr.x, oz = w4.z - tr.z;
        if (bo.press > 0) dip = Math.max(dip, -b3);
        if (q4.state !== "down" && b3 >= -0.05 - (bo.press > 0 ? 1 : 0) && ox * ox + oz * oz <= (0.95 + J.R) * (0.95 + J.R)) d4 = Math.min(d4, trD - 0.001 - i * 1e-6);
        items.push({ d: d4, p: q4, w: w4, b: b3, over: d4 < trD });
      }
    }
    items.push({ d: trD, tramp: true });
    items.sort(function (m, n) { return n.d - m.d; });
    var seen = false;
    for (i = 0; i < items.length; i++) {
      var it = items[i];
      if (it.tramp) { drawTramp3D(tr.x, tr.z, dip, a); seen = true; }
      else {
        var s = P3(it.w.x, it.b + J.R * 1.15, it.w.z);
        drawProp(it.p, s.x, s.y, J.R * 1.15 * s.k, angleOf(it.p), fade(it.p, a));
        if (it.over && !seen) touch.push({ id: it.p.id, early: true });
      }
    }
  }
  // a prop's bottom (3D, world y) from the act's y: on the mat at y = 0, and
  // below it down to the floor, where a fallen prop rests
  function bottom3(y) { return y < 0 ? y * F / (F + J.R * 0.6) : y; }
  // is a point (x, z) over the trampoline at tr (its whole middle inside the rim)?
  function overMat(w, tr) { var dx = w.x - tr.x, dz = w.z - tr.z; return dx * dx + dz * dz < (0.95 - J.R * 0.5) * (0.95 - J.R * 0.5); }
  // the trampoline seen from the stands: legs, a blue rim striped in gold, the
  // mat; on it, the shadows of the props over it, and with the spotlights on,
  // the pools and rings of the landings it covers and the lines down to it
  function drawTramp3D(x, z, dip, a) {
    var k, c = P3(x, 0, z);
    g.strokeStyle = "#a7aec2"; g.lineWidth = Math.max(2, 0.08 * c.k); g.lineCap = "round";
    g.beginPath();
    for (k = 0; k < 4; k++) {
      var an = Math.PI / 4 + (k * Math.PI) / 2, t0 = P3(x + Math.cos(an) * 0.84, -0.04, z + Math.sin(an) * 0.84), b0 = P3(x + Math.cos(an) * 0.92, F, z + Math.sin(an) * 0.92);
      g.moveTo(t0.x, t0.y); g.lineTo(b0.x, b0.y);
    }
    g.stroke(); g.lineCap = "butt";
    var rim = circle3(x, 0, z, 0.95, 40), inner = circle3(x, 0, z, 0.76, 40);
    g.fillStyle = "#2f6fd0"; poly(rim); g.fill();
    g.fillStyle = "#efc04a";
    for (k = 0; k < 40; k += 4) { g.beginPath(); g.moveTo(rim[k].x, rim[k].y); g.lineTo(rim[k + 1].x, rim[k + 1].y); g.lineTo(inner[k + 1].x, inner[k + 1].y); g.lineTo(inner[k].x, inner[k].y); g.closePath(); g.fill(); }
    g.strokeStyle = "#16306b"; g.lineWidth = 1.5; poly(rim); g.stroke();
    // (a mid-tone mat, so a shadow on it shows)
    g.fillStyle = "rgba(96, 88, 142, 0.9)"; poly(circle3(x, -dip, z, 0.76, 40)); g.fill();
    if (!a) return;
    var i, p, w, my = -dip + 0.01;
    g.save(); poly(rim); g.clip();
    if (spots) {
      for (i = 0; i < a.props.length; i++) {
        p = a.props[i];
        if (p.state !== "air") continue;
        var dx = p.f.lx - x, dz = p.f.lz - z;
        if (dx * dx + dz * dz > 1.6 * 1.6) continue;
        var tl = p.f.T - a.t, u = clamp01(1 - tl / 2);
        g.fillStyle = PAL[p.hue]; g.globalAlpha = 0.45 + 0.45 * u; poly(circle3(p.f.lx, my, p.f.lz, 0.5, 28)); g.fill();
        if (tl < RING_T) { g.globalAlpha = 0.95; g.strokeStyle = PAL[p.hue]; g.lineWidth = 2.5; poly(circle3(p.f.lx, my, p.f.lz, 0.5 + 1.0 * clamp01(tl / RING_T), 36)); g.stroke(); }
        g.globalAlpha = 1;
      }
    }
    for (i = 0; i < a.props.length; i++) {
      p = a.props[i];
      if (p.state !== "air" && p.state !== "missed") continue;
      w = a.where(p);
      var ex = w.x - x, ez = w.z - z;
      if (w.y < 0 || ex * ex + ez * ez > (0.95 + J.R) * (0.95 + J.R)) continue;
      var h = clamp01(w.y / TOP);
      g.fillStyle = "rgba(10, 4, 12, " + (0.5 * (1 - h) + 0.2).toFixed(3) + ")";
      poly(circle3(w.x, my, w.z, J.R * (0.7 + 0.5 * (1 - h)), 18)); g.fill();
      mats++; matIds.push(p.id);
    }
    g.restore();
    // (the line down to the mat, for one wholly over it)
    for (i = 0; spots && i < a.props.length; i++) {
      p = a.props[i];
      if (p.state !== "air" && p.state !== "missed") continue;
      w = a.where(p);
      if (w.y <= 0.2 || !overMat(w, { x: x, z: z })) continue;
      var t3 = P3(w.x, w.y, w.z), b3 = P3(w.x, my, w.z);
      g.strokeStyle = "rgba(255, 240, 210, 0.22)"; g.lineWidth = 1; g.setLineDash([3, 4]);
      g.beginPath(); g.moveTo(t3.x, t3.y); g.lineTo(b3.x, b3.y); g.stroke(); g.setLineDash([]);
    }
  }

  // ---- drawing: the words over the ring ---------------------------------------------------------
  function at3(x, y, z, mode_) { if (mode_ === "2d") return { x: X2(x), y: Y2p(y) }; var p = P3(x, y, z); return { x: p.x, y: p.y }; }
  function drawWords(a) {
    var i, motion = fx();
    g.textAlign = "center"; g.textBaseline = "middle";
    // what each bounce scored, rising from the mat (still, with Visual FX off)
    for (i = floaters.length - 1; i >= 0; i--) {
      var f = floaters[i], age = a.t - f.t;
      if (age > 0.8) { floaters.splice(i, 1); continue; }
      if (age < 0) continue;
      var s = at3(f.x, 0.55 + (motion ? age * 1.2 : 0), f.z, a.mode);
      g.globalAlpha = clamp01(1.4 - age * 1.6);
      g.font = "400 " + Math.round(Math.max(15, Math.min(24, v2.S * 0.28 + 6))) + "px " + DISPLAY;
      g.lineWidth = 4; g.strokeStyle = "#1b0f20"; g.strokeText(f.text, s.x, s.y);
      g.fillStyle = f.c; g.fillText(f.text, s.x, s.y);
    }
    g.globalAlpha = 1;
    // the cannons' smoke (Visual FX on)
    for (i = puffs.length - 1; i >= 0; i--) {
      var pf = puffs[i], pa = a.t - pf.t;
      if (pa > 0.7 || !motion) { if (pa > 0.7) puffs.splice(i, 1); continue; }
      var ps = at3(pf.x, pf.y, pf.z, a.mode), pr = (a.mode === "2d" ? v2.S : P3(pf.x, pf.y, pf.z).k) * (0.3 + pa * 1.1);
      g.fillStyle = "rgba(235, 225, 215, " + (0.5 * (1 - pa / 0.7)).toFixed(3) + ")";
      for (var k = 0; k < 3; k++) { g.beginPath(); g.arc(ps.x + (k - 1) * pr * 0.6, ps.y - pr * 0.3 * k, pr * (0.7 + 0.15 * k), 0, 7); g.fill(); }
    }
    // confetti when one more joins (Visual FX on)
    for (i = confetti.length - 1; i >= 0; i--) {
      var c = confetti[i], ca = a.t - c.t;
      if (ca > 2.6) { confetti.splice(i, 1); continue; }
      if (!motion) continue;
      var cx = c.x + c.vx * ca, cy = c.y + c.vy * ca + 40 * ca * ca;
      g.save(); g.translate(cx, cy); g.rotate(c.a + ca * 5); g.fillStyle = c.c; g.globalAlpha = clamp01(2.6 - ca); g.fillRect(-4, -2.5, 8, 5); g.restore();
    }
    // the ringmaster's word: a prop joining, a drop
    if (banner) {
      var ba = a.t - banner.t;
      if (ba > 1.8) banner = null;
      else if (ba >= 0) {
        var size = VW <= 640 ? 18 : 26, y = PADT + (VW <= 640 ? 30 : 44);
        g.globalAlpha = clamp01((1.8 - ba) / 0.4);
        g.font = "400 " + size + "px " + DISPLAY;
        g.lineWidth = 5; g.strokeStyle = "#1b0f20"; g.strokeText(banner.text, VW / 2, y);
        g.fillStyle = banner.bad ? "#ff8a7a" : "#efc04a"; g.fillText(banner.text, VW / 2, y);
        g.globalAlpha = 1;
      }
    }
  }

  // ---- the loop, pause and way out ----------------------------------------------------------------
  var P = window.GameShell ? GameShell.pausable({
    canPause: function () { return state === "play"; },
    restart: function () { startRun(mode); },
    menu: toMenu,
    onChange: function (paused) { if (paused) clearInput(); }
  }) : { isPaused: function () { return false; } };
  // Leaving asks first once a prop has been bounced
  if (window.GameShell && GameShell.guardLeave) GameShell.guardLeave({
    active: function () { return state === "play" && !!act && act.bounces > 0; },
    pausable: P
  });
  var last = 0;
  function loop(now) {
    requestAnimationFrame(loop);
    var dt = Math.max(0, Math.min(0.05, (now - last) / 1000)); last = now;
    if (!P.isPaused()) update(dt);
    draw();
  }

  // ---- input ----------------------------------------------------------------------------------------
  function dirOf(k) {
    if (k === "ArrowLeft" || k === "a" || k === "A") return "left";
    if (k === "ArrowRight" || k === "d" || k === "D") return "right";
    if (k === "ArrowUp" || k === "w" || k === "W") return "up";
    if (k === "ArrowDown" || k === "s" || k === "S") return "down";
    return null;
  }
  document.addEventListener("keydown", function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey || state !== "play" || P.isPaused()) return;
    if (window.GameShell && GameShell.asking && GameShell.asking()) return;
    var d = dirOf(e.key);
    if (!d) return;
    e.preventDefault();
    if (e.repeat) return;
    held[d] = true; ptr = null;
    audio();
  });
  document.addEventListener("keyup", function (e) { var d = dirOf(e.key); if (d) held[d] = false; });
  window.addEventListener("blur", clearInput);
  // a finger (or the mouse, held down) on the ring: the trampoline goes there, at its own speed
  function worldOf(sx, sy) {
    var M = J.MODES[act ? act.mode : mode];
    var w = M.dims === 1 ? { x: (sx - v2.cx) / v2.S, z: 0 } : unproject(sx, sy, 0);
    if (!w) return null;
    return { x: Math.max(-M.half, Math.min(M.half, w.x)), z: Math.max(-M.half, Math.min(M.half, w.z)) };
  }
  cv.addEventListener("pointerdown", function (e) {
    if (state !== "play" || P.isPaused()) return;
    e.preventDefault(); audio();
    ptr = { id: e.pointerId, w: worldOf(e.clientX, e.clientY) };
    try { cv.setPointerCapture(e.pointerId); } catch (err) { /* (an old browser) */ }
  });
  cv.addEventListener("pointermove", function (e) { if (ptr && e.pointerId === ptr.id) ptr.w = worldOf(e.clientX, e.clientY); });
  function lift(e) { if (ptr && e.pointerId === ptr.id) ptr = null; }
  cv.addEventListener("pointerup", lift); cv.addEventListener("pointercancel", lift);

  // ---- menu and end card -----------------------------------------------------------------------------
  function paintMenu() {
    document.querySelectorAll("#pick-mode button").forEach(function (bt) { bt.classList.toggle("on", bt.dataset.v === mode); });
    $("spots-state").textContent = spots ? "on" : "off";
    $("opt-spots").setAttribute("aria-pressed", spots ? "true" : "false");
    $("opt-spots").classList.toggle("on", spots);
    // the bests with the spotlights as they are now set
    var parts = [], sfx = spots ? "" : "_nospot";
    Object.keys(MODES).forEach(function (m) { var b = bests[m + sfx]; if (b && b.get()) parts.push(MODES[m].name + " " + b.get()); });
    $("bests").textContent = parts.length ? "best shows" + (spots ? "" : " without spotlights") + ": " + parts.join(" · ") :
      spots ? "no shows yet" : "no shows without spotlights yet";
  }
  function toMenu() {
    state = "menu"; act = null; clearInput();
    floaters = []; puffs = []; confetti = []; banner = null;
    demo = newDemo();
    $("over").hidden = true; $("hud").hidden = true; $("menu").hidden = false;
    paintMenu();
  }
  document.querySelectorAll("#pick-mode button").forEach(function (bt) {
    bt.addEventListener("click", function () { if (mode !== bt.dataset.v) { mode = bt.dataset.v; store.set("keepyuppy_mode", mode); demo = newDemo(); } paintMenu(); });
    bt.addEventListener("mousedown", function (e) { e.preventDefault(); });
  });
  function toggleSpots() { spots = !spots; store.set("keepyuppy_spots", spots ? "1" : "0"); paintMenu(); }
  $("opt-spots").addEventListener("click", toggleSpots);
  $("opt-spots").addEventListener("mousedown", function (e) { e.preventDefault(); });   // (no focus, as the modes)
  $("play").addEventListener("click", function () { startRun(mode); });
  $("again").addEventListener("click", function () { startRun(mode); });
  $("to-menu").addEventListener("click", toMenu);
  if (window.GameShell && GameShell.menuKeys) {
    GameShell.menuKeys({ active: function () { return state === "menu"; }, groups: ["#pick-mode button", { sel: "#opt-spots", keys: ["l"] }], start: "#play", space: true });
    GameShell.menuKeys({ active: function () { return state === "over" && performance.now() - overAt > OVER_WAIT; },
      groups: [{ sel: "#to-menu", keys: ["backspace"] }], start: "#again", space: true });
  }

  layout();
  window.addEventListener("resize", layout);
  toMenu();
  requestAnimationFrame(function (tt) { last = tt; requestAnimationFrame(loop); });

  // ---- test hooks: the Playwright harness drives shows through these --------------------------------
  // run on, the trampoline still, until the first landing to come is planned
  function untilPlanned() { for (var i = 0; i < 900 && state === "play" && !act.landings().length; i++) stepAct(1 / 60, { x: 0, z: 0 }); return act.landings()[0] || null; }
  window.KeepyUppy = {
    state: function () { return state; },
    mode: function () { return mode; },
    score: function () { return act ? act.score : 0; },
    lives: function () { return act ? act.lives : 0; },
    alive: function () { return act ? act.alive() : 0; },
    target: function () { return act ? act.target : 0; },
    spots: function () { return spots; },
    // the last frame drawn: landing spotlights, and shadows on the trampoline
    drawn: function () { return { marks: marks, mats: mats }; },
    // the last frame drawn: which props cast a shadow on the floor, and which on the trampoline
    shadows: function () { return { floor: floorIds.slice(), mat: matIds.slice() }; },
    // the last frame drawn: in 2D each prop in the air over the mat, its bottom and the
    // mat's top under it (page px); in 3D, any prop over the trampoline drawn before it
    touch: function () { return touch.slice(); },
    // the crowd: its cheer (0 to 1), and how far member id is up off their seat
    crowd: function (id) { return { cheer: cheer, lift: liftOf(id == null ? 504 : id) }; },
    frame: function () { draw(); },
    bounces: function () { return act ? act.bounces : 0; },
    most: function () { return act ? act.most : 0; },
    now: function () { return act ? act.t : 0; },
    next: function () { var L = act ? act.landings() : []; return L[0] || null; },
    landings: function () { return act ? act.landings() : []; },
    tramp: function () { return act && { x: act.tramp.x, z: act.tramp.z }; },
    place: function (x, z) { act.tramp.x = x; act.tramp.z = z || 0; },
    // on by dt seconds: the trampoline at vel ({ x, z }), or as the keys and a finger have it
    step: function (dt, vel) { if (state === "play") stepAct(dt, vel || wantVel(dt)); },
    // bounce the next prop to come down: the trampoline put under it, then on until it lands
    catchNext: function () {
      if (state !== "play") return false;
      var n = untilPlanned(); if (!n) return false;
      act.tramp.x = n.x; act.tramp.z = n.z;
      var b = act.bounces;
      for (var i = 0; i < 900 && state === "play" && act.bounces === b; i++) stepAct(1 / 60, { x: 0, z: 0 });
      return act.bounces > b;
    },
    // let the next prop fall: the trampoline put across the ring from it, then on until it's down
    dropNext: function () {
      if (state !== "play") return false;
      var n = untilPlanned(); if (!n) return false;
      var M = act.M, l = act.lives;
      act.tramp.x = n.x > 0 ? -M.half : M.half; act.tramp.z = M.dims === 2 ? (n.z > 0 ? -M.half : M.half) : 0;
      for (var i = 0; i < 900 && state === "play" && act.lives === l; i++) stepAct(1 / 60, { x: 0, z: 0 });
      return act.lives < l;
    },
    hold: function (dir, on) { held[dir] = !!on; },
    start: startRun,
    toMenu: toMenu,
    seed: function (s) { seedNext = s; },
    // no sound (for the long runs the tests drive in one go)
    silent: function (on) { silent = !!on; },
    juggle: J,
    // where a point of the mat is on the screen (page px)
    screenOf: function (x, z) { var M = J.MODES[act ? act.mode : mode]; if (M.dims === 1) return { x: X2(x), y: Y2(0) }; var p = P3(x, 0, z || 0); return { x: p.x, y: p.y }; },
    finger: function () { return ptr && ptr.w; },
    demo: function () { return demo ? { alive: demo.alive(), t: demo.t } : null; },
    spin: function (id) { return spins[id]; },
    view: function () { return { W: VW, H: VH, S: v2.S, by: v2.by, focal: cam.focal, padT: PADT }; }
  };
})();
