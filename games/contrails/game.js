/* =====================================================================
   Contrails: a duel of vapour trails high above the clouds. Every jet
   leaves a contrail; fly into one, or off the edge of the sky, and you're
   down. The rules and the rival jets live in sky.js; this is the sky, the
   keys and fingers, the rounds and the cards.
   ===================================================================== */
(function () {
  "use strict";

  var S = window.ContrailsSky;
  var $ = function (id) { return document.getElementById(id); };
  function fx() { return !(window.RM_ON && window.RM_ON()); }
  var store = window.GameShell ? GameShell.store : {
    get: function (k, f) { try { var v = localStorage.getItem(k); return v == null ? f : v; } catch (e) { return f; } },
    set: function (k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } }
  };
  function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  var DISPLAY = "\"Michroma\", \"Albert Sans\", sans-serif";

  // each jet's livery (and its contrail's edge)
  var C = { red: "#ff5d52", gold: "#ffc93c", mint: "#45e0b0", violet: "#b38bff", cyan: "#59d1ff" };
  function liveries(M) {
    if (M.pilots === 2) return [C.red, C.gold, C.mint, C.violet];
    if (M.pilots === 1) return [C.red, C.mint, C.violet, C.cyan];
    return [C.cyan, C.red, C.mint, C.gold];
  }
  var COUNT = 2.4;     // the countdown before a round: 3, 2, 1
  var DONE = 1.9;      // a round's result shown before the next
  var OVER_WAIT = 700; // the end card's keys wait this long (ms), so a held key can't skip it

  // ---- the setup (kept) ---------------------------------------------------------------------
  var setup = { pilots: 1, rivals1: 1, rivals2: 0, level: "normal", trails: "linger" };
  try {
    var saved = JSON.parse(store.get("contrails_setup", "null"));
    if (saved && typeof saved === "object") {
      if (saved.pilots === 1 || saved.pilots === 2) setup.pilots = saved.pilots;
      if (saved.rivals1 >= 1 && saved.rivals1 <= 3) setup.rivals1 = saved.rivals1 | 0;
      if (saved.rivals2 >= 0 && saved.rivals2 <= 2) setup.rivals2 = saved.rivals2 | 0;
      if (S.LEVELS[saved.level]) setup.level = saved.level;
      if (saved.trails === "fade" || saved.trails === "linger") setup.trails = saved.trails;
    }
  } catch (e) { /* (a broken save: the defaults) */ }
  function keep() { store.set("contrails_setup", JSON.stringify(setup)); }
  function rivalsNow() { return setup.pilots === 1 ? setup.rivals1 : setup.rivals2; }
  // a match won or lost against each level of rival, flying alone
  var records = {};
  Object.keys(S.LEVELS).forEach(function (l) { records[l] = window.GameShell ? GameShell.record("contrails_record_" + l) : null; });

  // ---- canvas and the sky's box ------------------------------------------------------------------
  var cv = $("sky"), g = cv.getContext("2d");
  var dpr = 1, VW = 0, VH = 0, PADT = 64, availW = 0, availH = 0;
  var box = { x: 0, y: 0, w: 0, h: 0, cell: 10, cols: 64, rows: 36 };
  function layout() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    VW = window.innerWidth; VH = window.innerHeight;
    cv.width = Math.round(VW * dpr); cv.height = Math.round(VH * dpr);
    PADT = VW <= 640 ? 100 : 64;
    availW = VW - 24; availH = VH - PADT - 12;
    var a = state === "menu" ? demo : match;
    if (state === "menu" && demo) {
      // (a sky the other way round from the window now: a new one for the menu)
      var gr = S.gridFor(availW, availH);
      if ((gr.cols >= gr.rows) !== (demo.cols >= demo.rows)) demo = newDemo();
      a = demo;
    }
    if (a) placeBox(a.cols, a.rows);
    clouds = null;
  }
  // The sky's box: as big as fits under the score strip, in the middle of the room there.
  function placeBox(cols, rows) {
    var cell = Math.min(availW / cols, availH / rows);
    var w = cols * cell, h = rows * cell;
    box = { x: (VW - w) / 2, y: PADT + (availH - h) / 2, w: w, h: h, cell: cell, cols: cols, rows: rows };
  }
  function cx(c) { return box.x + (c % box.cols + 0.5) * box.cell; }
  function cy(c) { return box.y + (Math.floor(c / box.cols) + 0.5) * box.cell; }

  // ---- sound ---------------------------------------------------------------------------------------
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
  function noise(dur, freq, vol, delay) {
    var ac = audio(); if (!ac) return;
    if (!noiseBuf) { noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); var d = noiseBuf.getChannelData(0); for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    var src = ac.createBufferSource(), bp = ac.createBiquadFilter(), gn = ac.createGain(), t0 = ac.currentTime + (delay || 0);
    src.buffer = noiseBuf; bp.type = "bandpass"; bp.frequency.value = freq; bp.Q.value = 0.7;
    gn.gain.setValueAtTime(vol, t0); gn.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(bp); bp.connect(gn); gn.connect(ac.destination); src.start(t0); src.stop(t0 + dur + 0.05);
  }
  function sfxBeep() { tone(660, 0.12, "square", 0.04); }
  function sfxGo() { tone(990, 0.28, "square", 0.045); noise(0.6, 900, 0.08); }
  function sfxDown() { noise(0.7, 520, 0.32); tone(140, 0.5, "sawtooth", 0.05, 0, 38); }
  function sfxRoundWon() { [587, 740, 880].forEach(function (f, i) { tone(f, 0.18, "triangle", 0.06, i * 0.09); }); }
  function sfxRoundLost() { tone(392, 0.22, "triangle", 0.06); tone(311, 0.34, "triangle", 0.06, 0.2); }
  function sfxMatchWon() { [523, 659, 784, 1047, 1319].forEach(function (f, i) { tone(f, 0.24, "triangle", 0.06, i * 0.1); }); }
  function sfxMatchLost() { [392, 349, 311, 262].forEach(function (f, i) { tone(f, 0.3, "triangle", 0.055, i * 0.16); }); }

  // ---- the match ---------------------------------------------------------------------------------------
  var state = "menu";        // menu | play | over
  var match = null, colors = [], phase = "count", phaseT = 0, acc = 0, beeps = 0;
  var demo = null, demoColors = [], demoAcc = 0, demoWait = 0;
  var seedNext = null, overAt = 0;
  var fxT = 0;               // the scenery's clock (Visual FX on only)
  var animT = 0;             // the crashes' clock (runs while the game does)
  var crashes = [], banner = null, angles = [];

  function newDemo() {
    var gr = S.gridFor(availW || 800, availH || 500);
    var M = new S.Match({ cpuOnly: true, rivals: 4, ais: ["hard", "normal", "hard", "normal"], cols: gr.cols, rows: gr.rows, level: "normal" });
    demoColors = liveries(M); demoAcc = 0; demoWait = 0;
    // a little flown already, so even a still sky (Visual FX off) has contrails in it
    for (var i = 0; i < 26 && !M.round.over; i++) M.tick();
    M.round.take();
    if (state === "menu") placeBox(M.cols, M.rows);
    return M;
  }

  function startMatch() {
    audio();
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    var gr = S.gridFor(availW, availH);
    match = new S.Match({ cols: gr.cols, rows: gr.rows, pilots: setup.pilots, rivals: rivalsNow(), level: setup.level,
      fade: setup.trails === "fade", seed: seedNext == null ? undefined : seedNext });
    colors = liveries(match);
    state = "play";
    placeBox(match.cols, match.rows);
    $("menu").hidden = true; $("over").hidden = true; $("hud").hidden = false;
    startRound();
  }
  function startRound() {
    phase = "count"; phaseT = 0; acc = 0; beeps = 0; crashes = []; banner = null;
    angles = match.round.jets.map(function (j) { return j.dir * Math.PI / 2; });
    hud();
    sfxBeep();
  }
  function sideName(s) { return s === "you" ? "You" : s === "rivals" ? "Rivals" : s === "p1" ? "Red" : s === "p2" ? "Gold" : s; }
  function hud() {
    if (!match) return;
    var A = match.sides[0], B = match.sides[1];
    var a = $("hud-a"), b = $("hud-b");
    a.querySelector(".nm").textContent = sideName(A); a.querySelector("b").textContent = match.score[A];
    b.querySelector(".nm").textContent = sideName(B); b.querySelector("b").textContent = match.score[B];
    a.querySelector("i").style.background = colors[0]; a.querySelector("i").style.color = colors[0];
    b.querySelector("i").style.background = colors[1]; b.querySelector("i").style.color = colors[1];
    $("hud-round").textContent = "Round " + match.roundNo + " \u00b7 first to " + S.WIN;
  }
  // a tick of the round, and what came of it
  function tickOnce() {
    match.tick();
    var R = match.round;
    handle(R.take(), R, colors);
    if (R.over) {
      phase = "done"; phaseT = 0; acc = 0;
      var w = R.winner, mine = match.pilots === 1 ? w === "you" : w !== "draw";
      banner = { text: w === "draw" ? "Even: fly it again" : "Round to " + (w === "you" ? "you" : w === "rivals" ? "the rivals" : sideName(w)),
        c: w === "draw" ? "#eaf4ff" : w === "p2" ? C.gold : w === "rivals" ? C.mint : C.red, t: animT };
      if (!match.over) { if (mine) sfxRoundWon(); else sfxRoundLost(); }
      else if (match.pilots === 2 || match.winner === "you") sfxMatchWon(); else sfxMatchLost();
      hud();
    }
  }
  // a jet going down: where it hit (the edge of its cell it flew out of), for the smoke
  function handle(evs, R, cols) {
    for (var i = 0; i < evs.length; i++) {
      var e = evs[i];
      if (e.type !== "down") continue;
      var x = cx(e.cell) + S.DX[e.dir] * 0.45 * box.cell, y = cy(e.cell) + S.DY[e.dir] * 0.45 * box.cell;
      crashes.push({ jet: e.jet, c: e.cell, dir: e.dir, ox: S.DX[e.dir] * 0.45, oy: S.DY[e.dir] * 0.45, x: x, y: y, t: animT, color: cols[e.jet] });
      if (state === "play") sfxDown();
    }
  }
  function endMatch() {
    state = "over"; overAt = performance.now();
    var A = match.sides[0], B = match.sides[1], solo = match.pilots === 1, won = match.winner === "you";
    $("over-title").textContent = solo ? (won ? "Match won" : "Match lost") : sideName(match.winner) + " takes the match";
    $("over-score").textContent = match.score[A] + " : " + match.score[B];
    var st = $("over-stats");
    st.textContent = "";
    var p = document.createElement("span");
    p.textContent = match.roundNo + " rounds flown";
    st.appendChild(p);
    if (solo && records[match.level]) {
      records[match.level].add(won ? "w" : "l");
      var pill = document.createElement("span");
      pill.className = "best" + (won ? " record" : "");
      pill.textContent = "vs " + S.LEVELS[match.level].name + ": " + records[match.level].text();
      st.appendChild(pill);
    }
    $("hud").hidden = true; $("over").hidden = false;
  }

  // ---- the loop ------------------------------------------------------------------------------------------
  function update(dt) {
    if (fx()) fxT += dt;
    animT += dt;
    if (state === "play" && match) {
      phaseT += dt;
      if (phase === "count") {
        var b = Math.floor(phaseT / (COUNT / 3));
        if (b > beeps && b < 3) { beeps = b; sfxBeep(); }
        if (phaseT >= COUNT) { phase = "fly"; phaseT = 0; acc = 0; banner = { text: "Go", c: "#eaf4ff", t: animT, short: true }; sfxGo(); }
      } else if (phase === "fly") {
        acc += dt;
        var tl = 1 / match.speed;
        while (acc >= tl && phase === "fly") { acc -= tl; tickOnce(); }
      } else if (phase === "done" && phaseT >= DONE) {
        if (match.over) endMatch();
        else { match.newRound(); startRound(); }
      }
    } else if (state === "menu" && demo && fx()) {
      if (demo.round.over) {
        demoWait += dt;
        if (demoWait > 1.4) {
          if (demo.over) demo = newDemo();
          else { demo.newRound(); demoWait = 0; demoAcc = 0; }
          crashes = [];
          angles = demo.round.jets.map(function (j) { return j.dir * Math.PI / 2; });
        }
      } else {
        demoAcc += dt;
        var dl = 1 / demo.speed;
        while (demoAcc >= dl && !demo.round.over) { demoAcc -= dl; demo.tick(); handle(demo.round.take(), demo.round, demoColors); }
      }
    }
    // the jets swing round to a new heading (at once with Visual FX off)
    var a = state === "menu" ? demo : match;
    if (a) a.round.jets.forEach(function (j, i) {
      var want = j.dir * Math.PI / 2;
      if (angles[i] == null || !fx()) { angles[i] = want; return; }
      var d = ((want - angles[i] + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      angles[i] += d * Math.min(1, dt * 22);
    });
  }

  // ---- drawing: the sky ------------------------------------------------------------------------------------
  var clouds = null;
  // the cloud deck far below: soft heaps of white on the deep blue, drawn once
  // into a strip wider than the window that drifts past (still, Visual FX off)
  function cloudDeck() {
    var w = Math.round((VW + 600) * dpr), h = Math.round(VH * dpr);
    var c = document.createElement("canvas"); c.width = w; c.height = h;
    var q = c.getContext("2d"), rnd = S.rngOf(77), n = Math.round((VW + 600) * VH / 26000);
    for (var i = 0; i < n; i++) {
      var x = rnd() * w, y = rnd() * h, r = (30 + rnd() * 70) * dpr, k = 3 + Math.floor(rnd() * 4);
      for (var j = 0; j < k; j++) {
        var px = x + (rnd() - 0.5) * r * 2.2, py = y + (rnd() - 0.5) * r * 0.7, pr = r * (0.5 + rnd() * 0.6);
        for (var wrap = -1; wrap <= 1; wrap++) {
          var gx = px + wrap * w;
          if (gx < -pr || gx > w + pr) continue;
          var gr = q.createRadialGradient(gx, py, 0, gx, py, pr);
          gr.addColorStop(0, "rgba(225, 238, 255, 0.11)"); gr.addColorStop(0.6, "rgba(210, 228, 255, 0.05)"); gr.addColorStop(1, "rgba(200, 220, 255, 0)");
          q.fillStyle = gr; q.beginPath(); q.arc(gx, py, pr, 0, 7); q.fill();
        }
      }
    }
    return { c: c, w: w / dpr };
  }
  function drawSky() {
    var grd = g.createRadialGradient(VW / 2, VH * 0.45, 0, VW / 2, VH * 0.45, Math.max(VW, VH) * 0.8);
    grd.addColorStop(0, "#123c8c"); grd.addColorStop(0.6, "#0b2b6b"); grd.addColorStop(1, "#061638");
    g.fillStyle = grd; g.fillRect(0, 0, VW, VH);
    if (!clouds) clouds = cloudDeck();
    var off = -((fxT * 9) % clouds.w);
    g.drawImage(clouds.c, off, 0, clouds.w, VH);
    g.drawImage(clouds.c, off + clouds.w, 0, clouds.w, VH);
    // outside the sky's box a shade darker, so the box reads
    g.fillStyle = "rgba(3, 10, 30, 0.42)";
    g.fillRect(0, 0, VW, box.y); g.fillRect(0, box.y + box.h, VW, VH - box.y - box.h);
    g.fillRect(0, box.y, box.x, box.h); g.fillRect(box.x + box.w, box.y, VW - box.x - box.w, box.h);
    // the chart's lines, every eight cells, and the edge of the sky
    g.strokeStyle = "rgba(190, 220, 255, 0.07)"; g.lineWidth = 1;
    g.beginPath();
    for (var i = 8; i < box.cols; i += 8) { var x = Math.round(box.x + i * box.cell) + 0.5; g.moveTo(x, box.y); g.lineTo(x, box.y + box.h); }
    for (i = 8; i < box.rows; i += 8) { var y = Math.round(box.y + i * box.cell) + 0.5; g.moveTo(box.x, y); g.lineTo(box.x + box.w, y); }
    g.stroke();
    g.strokeStyle = "rgba(200, 228, 255, 0.55)"; g.lineWidth = 1.5;
    g.setLineDash([8, 6]); g.strokeRect(box.x, box.y, box.w, box.h); g.setLineDash([]);
    // corner ticks in signal orange
    var t = Math.max(10, box.cell * 1.4);
    g.strokeStyle = "#ff8a3d"; g.lineWidth = 2.5; g.lineCap = "round";
    [[box.x, box.y, 1, 1], [box.x + box.w, box.y, -1, 1], [box.x, box.y + box.h, 1, -1], [box.x + box.w, box.y + box.h, -1, -1]].forEach(function (k) {
      g.beginPath(); g.moveTo(k[0] + k[2] * t, k[1]); g.lineTo(k[0], k[1]); g.lineTo(k[0], k[1] + k[3] * t); g.stroke();
    });
  }

  // ---- drawing: contrails ------------------------------------------------------------------------------------
  // Each jet's contrail through its cells, the newest point where the jet is
  // now; drawn in pieces so the older parts can be wider and softer (a real
  // contrail spreads as it ages: with Visual FX on), and in Fade the parts
  // about to clear thin away (that's the rules, so it shows either way).
  var drawn = { trails: 0, jets: [] };
  function trailPoints(R, j, f) {
    var pts = [], i, n = j.trail.length;
    for (i = j.tail; i < n; i++) pts.push({ x: cx(j.trail[i]), y: cy(j.trail[i]), t: j.ticks[i] });
    if (!pts.length) return pts;
    if (j.alive && n >= 2 && j.tail <= n - 2) {
      var last = pts[pts.length - 1], prev = pts[pts.length - 2];
      last.x = prev.x + (last.x - prev.x) * f; last.y = prev.y + (last.y - prev.y) * f;
    }
    if (!j.alive && j.crash) pts.push({ x: cx(j.crash.from) + S.DX[j.crash.dir] * 0.4 * box.cell, y: cy(j.crash.from) + S.DY[j.crash.dir] * 0.4 * box.cell, t: j.crash.t });
    return pts;
  }
  // (the colours are solid, mixed with the sky's blue, so where two pieces
  // overlap at a join there's no brighter bead)
  var SKY = [14, 50, 124], WHITE = [248, 252, 255];
  function rgbOf(hex) { var n = parseInt(hex.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
  function mix(a, b, k) { return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]; }
  function css(c) { return "rgb(" + Math.round(c[0]) + "," + Math.round(c[1]) + "," + Math.round(c[2]) + ")"; }
  function drawTrails(M, cols, f) {
    var R = M.round, fade = M.fade, spread = fx(), cell = box.cell, CH = 8;
    var all = R.jets.map(function (j) { return trailPoints(R, j, f); });
    var livs = cols.map(rgbOf);
    drawn.trails = 0;
    g.lineCap = "round"; g.lineJoin = "round";
    for (var pass = 0; pass < 3; pass++) {
      for (var k = 0; k < all.length; k++) {
        var pts = all[k];
        if (pts.length < 2) continue;
        for (var s = 0; s < pts.length - 1; s += CH) {
          var e = Math.min(pts.length - 1, s + CH), mid = pts[(s + e) >> 1];
          var age = (R.t - mid.t) / M.speed, old = Math.min(1, age / 5), grow = spread ? 1 + 0.22 * old : 1;
          var a = 1;
          if (fade) a = clamp01((mid.t + R.lifeAt(mid.t) - R.t) / (M.speed * 1.5));
          if (a <= 0) continue;
          g.beginPath(); g.moveTo(pts[s].x, pts[s].y);
          for (var i = s + 1; i <= e; i++) g.lineTo(pts[i].x, pts[i].y);
          if (pass === 0) {
            // its shadow on the clouds far below
            g.save(); g.translate(cell * 0.35, cell * 0.55);
            g.strokeStyle = "rgba(2, 8, 26, " + (0.22 * a).toFixed(3) + ")"; g.lineWidth = cell * 0.78 * grow; g.stroke();
            g.restore();
            continue;
          }
          var glow = mix(SKY, mix(SKY, livs[k], 0.62 - 0.1 * old), a);
          if (pass === 1) { g.strokeStyle = css(glow); g.lineWidth = cell * 0.8 * grow; }
          else {
            g.strokeStyle = css(mix(glow, WHITE, (0.96 - (spread ? 0.12 * Math.min(1, age / 6) : 0)) * a));
            g.lineWidth = cell * 0.4 * (spread ? 1 + 0.12 * old : 1);
            drawn.trails++;
          }
          g.stroke();
        }
      }
    }
  }

  // ---- drawing: the jets ----------------------------------------------------------------------------------------
  // A jet from above, nose up, s pixels from nose to tail: swept wings and
  // tail in its livery, a white body, a dark canopy, the wingtip lights.
  function jetShape(s, body, livery, shadow) {
    g.lineJoin = "round";
    g.fillStyle = shadow || livery;
    g.beginPath();
    g.moveTo(0, -0.1 * s); g.lineTo(0.5 * s, 0.2 * s); g.lineTo(0.5 * s, 0.29 * s); g.lineTo(0.07 * s, 0.17 * s);
    g.lineTo(-0.07 * s, 0.17 * s); g.lineTo(-0.5 * s, 0.29 * s); g.lineTo(-0.5 * s, 0.2 * s); g.closePath(); g.fill();
    g.beginPath();
    g.moveTo(0, 0.3 * s); g.lineTo(0.2 * s, 0.45 * s); g.lineTo(0.2 * s, 0.5 * s); g.lineTo(0, 0.45 * s);
    g.lineTo(-0.2 * s, 0.5 * s); g.lineTo(-0.2 * s, 0.45 * s); g.closePath(); g.fill();
    g.fillStyle = shadow || body;
    g.beginPath(); g.ellipse(0, 0, 0.08 * s, 0.5 * s, 0, 0, Math.PI * 2); g.fill();
    if (shadow) return;
    g.strokeStyle = "rgba(6, 22, 56, 0.55)"; g.lineWidth = Math.max(1, s * 0.03); g.stroke();
    g.fillStyle = "#0b2350";
    g.beginPath(); g.ellipse(0, -0.3 * s, 0.045 * s, 0.1 * s, 0, 0, Math.PI * 2); g.fill();
  }
  function drawJet(x, y, ang, s, livery, alpha, lights) {
    g.save(); g.globalAlpha = alpha == null ? 1 : alpha;
    // the shadow, down on the clouds
    g.save(); g.translate(x + box.cell * 0.45, y + box.cell * 0.7); g.rotate(ang); jetShape(s, null, null, "rgba(2, 8, 26, 0.32)"); g.restore();
    g.translate(x, y); g.rotate(ang);
    jetShape(s, "#f4f8ff", livery);
    if (lights) {
      var r = Math.max(1.2, s * 0.035);
      g.fillStyle = "#ff3b3b"; g.beginPath(); g.arc(-0.5 * s, 0.245 * s, r, 0, 7); g.fill();
      g.fillStyle = "#38f27a"; g.beginPath(); g.arc(0.5 * s, 0.245 * s, r, 0, 7); g.fill();
      // the strobe, a white wink now and then (Visual FX on)
      if (fx() && (fxT * 1.1 + x * 0.001) % 1 < 0.07) {
        g.fillStyle = "rgba(255, 255, 255, 0.95)"; g.beginPath(); g.arc(0, 0.47 * s, r * 1.4, 0, 7); g.fill();
      }
    }
    g.restore();
  }
  function drawJets(M, cols, f) {
    var R = M.round, s = box.cell * 1.7, motion = fx();
    drawn.jets = [];
    R.jets.forEach(function (j, i) {
      if (!j.alive) return;
      var x = cx(j.prev) + (cx(j.cell) - cx(j.prev)) * f, y = cy(j.prev) + (cy(j.cell) - cy(j.prev)) * f;
      drawJet(x, y, angles[i] == null ? j.dir * Math.PI / 2 : angles[i], s, cols[i], 1, true);
      drawn.jets.push({ id: i, x: x, y: y });
    });
    // the ones going down: a flash, the jet tumbling away to the clouds, its smoke
    crashes.forEach(function (k) {
      var age = animT - k.t, x = cx(k.c) + k.ox * box.cell, y = cy(k.c) + k.oy * box.cell;
      if (!motion) {
        drawJet(x, y, k.dir * Math.PI / 2 + 0.7, s * 0.8, k.color, 0.55, false);
        smoke(x, y, box.cell * 0.9, 0.5);
        return;
      }
      if (age < 1.3) {
        var fall = clamp01(age / 1.3);
        drawJet(x + fall * box.cell * 0.8, y + fall * box.cell * 1.2, k.dir * Math.PI / 2 + fall * 4.5, s * (1 - 0.55 * fall), k.color, 1 - fall * 0.8, false);
      }
      if (age < 0.3) {
        var fr = box.cell * (0.6 + age * 6);
        var fl = g.createRadialGradient(x, y, 0, x, y, fr);
        fl.addColorStop(0, "rgba(255, 246, 210, " + (0.95 * (1 - age / 0.3)).toFixed(3) + ")");
        fl.addColorStop(0.5, "rgba(255, 150, 60, " + (0.7 * (1 - age / 0.3)).toFixed(3) + ")");
        fl.addColorStop(1, "rgba(255, 90, 40, 0)");
        g.fillStyle = fl; g.beginPath(); g.arc(x, y, fr, 0, 7); g.fill();
      }
      smoke(x, y, box.cell * (0.6 + Math.min(1.6, age * 1.4)), Math.max(0.18, 0.6 - age * 0.25));
    });
  }
  function smoke(x, y, r, a) {
    for (var i = 0; i < 4; i++) {
      var ang = i * 1.7, px = x + Math.cos(ang) * r * 0.45, py = y + Math.sin(ang) * r * 0.35;
      g.fillStyle = "rgba(205, 214, 228, " + (a * 0.6).toFixed(3) + ")";
      g.beginPath(); g.arc(px, py, r * (0.55 + 0.1 * i), 0, 7); g.fill();
    }
  }

  // ---- drawing: the words over the sky ---------------------------------------------------------------------------
  function bigText(text, x, y, size, color, alpha) {
    g.save(); g.globalAlpha = alpha;
    g.font = "400 " + Math.round(size) + "px " + DISPLAY; g.textAlign = "center"; g.textBaseline = "middle";
    g.lineWidth = Math.max(3, size * 0.14); g.strokeStyle = "rgba(4, 12, 32, 0.85)"; g.lineJoin = "round";
    g.strokeText(text, x, y); g.fillStyle = color; g.fillText(text, x, y);
    g.restore();
  }
  function drawWords() {
    var mx = box.x + box.w / 2, my = box.y + box.h / 2, big = Math.min(96, Math.max(40, box.h * 0.18));
    if (phase === "count") {
      var n = 3 - Math.floor(phaseT / (COUNT / 3));
      bigText("Round " + match.roundNo, mx, my - big * 0.95, big * 0.32, "#a9c3e4", 1);
      bigText(String(Math.max(1, n)), mx, my, big, "#eaf4ff", 1);
      // two pilots on a touch screen: whose half of the sky is whose
      if (match.pilots === 2 && window.GameShell && GameShell.touchOnly && GameShell.touchOnly()) {
        var land = match.cols >= match.rows;
        g.save(); g.strokeStyle = "rgba(234, 244, 255, 0.35)"; g.lineWidth = 2; g.setLineDash([10, 8]);
        g.beginPath();
        if (land) { g.moveTo(VW / 2, box.y); g.lineTo(VW / 2, box.y + box.h); } else { g.moveTo(box.x, VH / 2); g.lineTo(box.x + box.w, VH / 2); }
        g.stroke(); g.restore();
        var sz = big * 0.3;
        if (land) { bigText("Red", box.x + box.w * 0.25, my + big * 0.9, sz, C.red, 0.9); bigText("Gold", box.x + box.w * 0.75, my + big * 0.9, sz, C.gold, 0.9); }
        else { bigText("Red", mx, box.y + box.h * 0.78, sz, C.red, 0.9); bigText("Gold", mx, box.y + box.h * 0.22, sz, C.gold, 0.9); }
      }
    }
    if (banner) {
      var age = animT - banner.t, life = banner.short ? 0.7 : DONE;
      if (age > life) banner = null;
      else bigText(banner.text, mx, my, banner.short ? big : big * 0.5, banner.c, clamp01((life - age) / 0.3));
    }
  }

  function draw() {
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawSky();
    var M = state === "menu" ? demo : match, cols = state === "menu" ? demoColors : colors;
    if (!M) return;
    var f = 1;
    if (state === "play" && phase === "fly") f = clamp01(acc * M.speed);
    else if (state === "menu" && !M.round.over && fx()) f = clamp01(demoAcc * M.speed);
    drawTrails(M, cols, f);
    drawJets(M, cols, f);
    if (state === "play") drawWords();
  }

  // ---- pause, leaving, the loop ------------------------------------------------------------------------------------
  var P = window.GameShell ? GameShell.pausable({
    canPause: function () { return state === "play"; },
    restart: function () { startMatch(); },
    menu: function () { toMenu(); }
  }) : { isPaused: function () { return false; } };
  // Leaving asks first once a match is under way
  if (window.GameShell && GameShell.guardLeave) GameShell.guardLeave({
    active: function () { return state === "play" && !!match && (match.roundNo > 1 || match.round.t > 0); },
    pausable: P
  });
  var last = 0;
  function loop(now) {
    requestAnimationFrame(loop);
    var dt = Math.max(0, Math.min(0.05, (now - last) / 1000)); last = now;
    if (!P.isPaused()) update(dt);
    draw();
  }

  // ---- keys and fingers ------------------------------------------------------------------------------------------------
  // Alone, the arrows and W A S D both fly your jet; two pilots, Red has
  // W A S D and Gold the arrows.
  var ARROWS = { ArrowUp: 0, ArrowRight: 1, ArrowDown: 2, ArrowLeft: 3 };
  var WASD = { w: 0, d: 1, s: 2, a: 3 };
  function keyFor(e) {
    if (ARROWS[e.key] != null) return { d: ARROWS[e.key], who: match && match.pilots === 2 ? 1 : 0 };
    var k = (e.key || "").toLowerCase();
    if (WASD[k] != null) return { d: WASD[k], who: 0 };
    return null;
  }
  document.addEventListener("keydown", function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey || state !== "play" || P.isPaused()) return;
    if (window.GameShell && GameShell.asking && GameShell.asking()) return;
    var k = keyFor(e);
    if (!k) return;
    e.preventDefault();
    if (e.repeat) return;
    audio();
    if (phase !== "done") match.round.press(k.who, k.d);
  });
  // a swipe: each stroke of a finger (or the mouse, held) that goes far
  // enough is a turn; alone it's your jet, two pilots each have their own half
  var swipes = {};
  function whoAt(x, y) {
    if (!match || match.pilots !== 2) return 0;
    return match.cols >= match.rows ? (x < VW / 2 ? 0 : 1) : (y > VH / 2 ? 0 : 1);
  }
  cv.addEventListener("pointerdown", function (e) {
    if (state !== "play" || P.isPaused()) return;
    e.preventDefault(); audio();
    swipes[e.pointerId] = { x: e.clientX, y: e.clientY, who: whoAt(e.clientX, e.clientY) };
    try { cv.setPointerCapture(e.pointerId); } catch (err) { /* (an old browser) */ }
  });
  cv.addEventListener("pointermove", function (e) {
    var sw = swipes[e.pointerId];
    if (!sw || state !== "play" || P.isPaused() || phase === "done") return;
    var dx = e.clientX - sw.x, dy = e.clientY - sw.y, far = Math.max(16, box.cell * 1.1);
    if (Math.max(Math.abs(dx), Math.abs(dy)) < far) return;
    var d = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : (dy > 0 ? 2 : 0);
    match.round.press(sw.who, d);
    sw.x = e.clientX; sw.y = e.clientY;
  });
  function lift(e) { delete swipes[e.pointerId]; }
  cv.addEventListener("pointerup", lift); cv.addEventListener("pointercancel", lift);

  // ---- the menu and the end card ------------------------------------------------------------------------------------------
  function paintMenu() {
    var on = { "pick-pilots": String(setup.pilots), "pick-rivals": String(rivalsNow()), "pick-level": setup.level, "pick-trails": setup.trails };
    Object.keys(on).forEach(function (id) {
      document.querySelectorAll("#" + id + " button").forEach(function (bt) {
        var yes = bt.dataset.v === on[id];
        bt.classList.toggle("on", yes); bt.setAttribute("aria-checked", yes ? "true" : "false");
      });
    });
    // alone: one to three rivals; two pilots: none to two, as traffic
    document.querySelectorAll("#pick-rivals button").forEach(function (bt) {
      var v = +bt.dataset.v;
      bt.hidden = setup.pilots === 1 ? v === 0 : v === 3;
    });
    var n = rivalsNow(), pace = setup.pilots === 2 && n === 0;
    $("level-lbl").textContent = pace ? "Pace" : "CPU";
    $("pick-level").setAttribute("aria-label", pace ? "Pace" : "CPU");
    var jets = n === 1 ? "one rival jet" : n + " rival jets";
    $("note").textContent = (setup.pilots === 1 ? "You against " + jets + "." :
      "Red against Gold" + (n ? ", with " + jets + " as traffic." : ".")) +
      (setup.trails === "fade" ? " Contrails clear after a while, lasting longer as a round goes on." : "");
    if (setup.pilots === 1) {
      var rec = records[setup.level], r = rec && rec.get();
      $("rec").textContent = r && (r.w || r.l) ? "Against " + S.LEVELS[setup.level].name + ": " + rec.text() : "No matches flown against " + S.LEVELS[setup.level].name + " yet";
    } else $("rec").textContent = "Two pilots: no record kept, only who won";
  }
  function toMenu() {
    state = "menu"; match = null; crashes = []; banner = null; swipes = {};
    demo = newDemo();
    angles = demo.round.jets.map(function (j) { return j.dir * Math.PI / 2; });
    $("over").hidden = true; $("hud").hidden = true; $("menu").hidden = false;
    paintMenu();
  }
  function pick(id, field, num) {
    document.querySelectorAll("#" + id + " button").forEach(function (bt) {
      bt.addEventListener("click", function () {
        var v = num ? +bt.dataset.v : bt.dataset.v;
        if (field === "rivals") { if (setup.pilots === 1) setup.rivals1 = v; else setup.rivals2 = v; }
        else setup[field] = v;
        keep(); paintMenu();
      });
      bt.addEventListener("mousedown", function (e) { e.preventDefault(); });   // (no focus: Enter stays Take off)
    });
  }
  pick("pick-pilots", "pilots", true);
  pick("pick-rivals", "rivals", true);
  pick("pick-level", "level", false);
  pick("pick-trails", "trails", false);
  $("play").addEventListener("click", startMatch);
  $("again").addEventListener("click", startMatch);
  $("to-menu").addEventListener("click", toMenu);
  if (window.GameShell && GameShell.menuKeys) {
    GameShell.menuKeys({
      active: function () { return state === "menu"; },
      groups: [{ sel: "#pick-pilots button", keys: ["c", "t"] }, { sel: "#pick-rivals button", keys: ["0", "1", "2", "3"] },
        { sel: "#pick-level button", keys: ["e", "n", "h"] }, { sel: "#pick-trails button", keys: ["l", "f"] }],
      start: "#play", space: true
    });
    GameShell.menuKeys({ active: function () { return state === "over" && performance.now() - overAt > OVER_WAIT; },
      groups: [{ sel: "#to-menu", keys: ["backspace"] }], start: "#again", space: true });
  }

  layout();
  window.addEventListener("resize", layout);
  toMenu();
  requestAnimationFrame(function (tt) { last = tt; requestAnimationFrame(loop); });

  // ---- test hooks: the Playwright harness flies matches through these ---------------------------------------------------------
  window.Contrails = {
    state: function () { return state; },
    phase: function () { return phase; },
    setup: function () { return JSON.parse(JSON.stringify(setup)); },
    sky: S,
    match: function () { return match; },
    demo: function () { return demo; },
    seed: function (s) { seedNext = s; },
    silent: function (on) { silent = !!on; },
    // set the menu's choices and take off: { pilots, rivals, level, trails }
    start: function (o) {
      o = o || {};
      if (o.pilots) setup.pilots = o.pilots;
      if (o.rivals != null) { if (setup.pilots === 1) setup.rivals1 = o.rivals; else setup.rivals2 = o.rivals; }
      if (o.level) setup.level = o.level;
      if (o.trails) setup.trails = o.trails;
      startMatch();
    },
    // past the countdown, straight into the air
    go: function () { if (state === "play" && phase === "count") { phaseT = COUNT; update(0); } },
    // n ticks of the round now (in the air only)
    tick: function (n) { for (var i = 0; i < (n || 1) && state === "play" && phase === "fly"; i++) tickOnce(); },
    press: function (who, d) { return match ? match.round.press(who, d) : false; },
    jets: function () {
      var R = (state === "menu" ? demo : match).round;
      return R.jets.map(function (j) { return { id: j.id, cell: j.cell, x: j.cell % R.cols, y: Math.floor(j.cell / R.cols), dir: j.dir, alive: j.alive, queue: j.queue.slice(), side: j.side, ai: j.ai }; });
    },
    score: function () { return match ? JSON.parse(JSON.stringify(match.score)) : null; },
    round: function () { return match ? { no: match.roundNo, t: match.round.t, over: match.round.over, winner: match.round.winner } : null; },
    // the round flown to its end with the pilots holding their course
    finishRound: function () { for (var i = 0; i < 5000 && state === "play" && phase === "fly"; i++) tickOnce(); return match && match.round.winner; },
    // the next round's countdown now (from a round's result)
    next: function () { if (state === "play" && phase === "done") { phaseT = DONE; update(0); } },
    box: function () { return { x: box.x, y: box.y, w: box.w, h: box.h, cell: box.cell, cols: box.cols, rows: box.rows, padT: PADT, W: VW, H: VH }; },
    drawn: function () { return { trails: drawn.trails, jets: drawn.jets.slice() }; },
    // where a cell's middle is on the page
    screenOf: function (c) { return { x: cx(c), y: cy(c) }; },
    frame: function () { draw(); },
    toMenu: toMenu
  };
})();
