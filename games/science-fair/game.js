/* =====================================================================
   Science Fair: Simon, hung on a corkboard.

   Standard rules: the planets play a tune that grows one note per round;
   repeat it by clicking the cutouts or pressing their number keys. One
   wrong planet (or a five-second stall) ends the run; the score card's
   foot shows the seconds left for the next planet.

   Modes
     classic  the four rocky planets (pads 1-4)
     grand    all nine cutouts (pads 1-9)
     daily    Field Trip: everyone gets the same seeded tune, three
              launches per day, share your best round
     quiz     Pop Quiz: all nine, but every round plays a brand-new tune,
              one note longer than the last (never the last tune with a
              note added on, which is the other modes' game)

   Timing runs on a pause-aware clock: rAF advances `clock` only while
   unpaused, and every scheduled beat/flight/timeout is a clock event, so
   pausing freezes the whole diorama mid-note.
   ===================================================================== */
(function () {
  "use strict";

  var A = window.SciArt;
  function $(id) { return document.getElementById(id); }
  function fx() { return !(window.RM_ON && window.RM_ON()); }

  var store = window.GameShell ? GameShell.store : {
    get: function (k, f) { try { var v = localStorage.getItem(k); return v == null ? f : v; } catch (e) { return f; } },
    getNum: function (k, f) { var v = parseFloat(this.get(k, "")); return isNaN(v) ? f : v; },
    set: function (k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } },
    remove: function (k) { try { localStorage.removeItem(k); } catch (e) {} }
  };
  var bestClassic = window.GameShell ? GameShell.best("scifair_best_classic", { higher: true }) : null;
  var bestGrand = window.GameShell ? GameShell.best("scifair_best_grand", { higher: true }) : null;
  var bestQuiz = window.GameShell ? GameShell.best("scifair_best_quiz", { higher: true }) : null;

  // ---- the daily field trip -------------------------------------------
  var DAY0 = Date.UTC(2026, 8, 27);            // Field Trip #1's date
  function today() {
    var d = new Date();
    var utc = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
    var n = Math.round((utc - DAY0) / 86400000) + 1;
    var mm = ("0" + (d.getMonth() + 1)).slice(-2), dd = ("0" + d.getDate()).slice(-2);
    return { n: n, ymd: d.getFullYear() + "-" + mm + "-" + dd };
  }
  function dailySeq(n) {
    var rng = A.mulberry(((n * 2654435761) >>> 0) ^ 0x5F1E3);
    var s = [];
    for (var i = 0; i < 64; i++) s.push(Math.floor(rng() * 9));
    return s;
  }
  function readDaily() {
    var t = today();
    try {
      var d = JSON.parse(store.get("scifair_daily", "null"));
      if (d && d.ymd === t.ymd) return d;
    } catch (e) {}
    return { ymd: t.ymd, n: t.n, used: 0, best: 0 };
  }
  function writeDaily(d) { store.set("scifair_daily", JSON.stringify(d)); }

  // ---- the pause-aware clock -------------------------------------------
  var clock = 0, evts = [], turbo = false;
  function later(ms, fn) { evts.push({ t: clock + (turbo ? Math.min(ms, 25) : ms), fn: fn }); }
  function clearEvts() { evts = []; }

  // ---- sound: a pentatonic solar system ---------------------------------
  var NOTES = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99];
  var actx = null;
  function audio() {
    if (!actx) { var AC = window.AudioContext || window.webkitAudioContext; if (AC) actx = new AC(); }
    if (actx && actx.state === "suspended") actx.resume();
    return actx;
  }
  function tone(i, durMs) {
    var ac = audio(); if (!ac) return;
    var t0 = ac.currentTime, dur = Math.max(0.09, durMs / 1000);
    var o = ac.createOscillator(), g = ac.createGain();
    o.type = "triangle"; o.frequency.value = NOTES[i];
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.22, t0 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(ac.destination);
    o.start(t0); o.stop(t0 + dur + 0.05);
  }
  function buzz() {
    var ac = audio(); if (!ac) return;
    var t0 = ac.currentTime;
    var o = ac.createOscillator(), g = ac.createGain();
    o.type = "square"; o.frequency.setValueAtTime(110, t0);
    o.frequency.exponentialRampToValueAtTime(62, t0 + 0.4);
    g.gain.setValueAtTime(0.12, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.45);
    o.connect(g); g.connect(ac.destination);
    o.start(t0); o.stop(t0 + 0.5);
  }
  function ding() { tone(5, 140); later(turbo ? 10 : 110, function () { tone(8, 220); });  }

  // ---- the diorama -------------------------------------------------------
  var pads = [];          // { el, btn, x, y, r } per planet, screen coords
  var roids = [];
  var boardW = 0, boardH = 0;

  function build() {
    var wrap = $("planets");
    A.PLANETS.forEach(function (p, i) {
      var box = A.planetSVG(i);
      var el = document.createElement("div");
      el.className = "hang sway" + (TWO_STRINGS[i] ? " two" : "");
      // (a gas giant's two threads: from its one knot, down and apart, styles.css)
      el.innerHTML = '<span class="knot"></span><span class="string">' +
        (TWO_STRINGS[i] ? '<svg aria-hidden="true"><line x1="50%" y1="0" x2="0" y2="100%"/><line x1="50%" y1="0" x2="100%" y2="100%"/></svg>' : "") + "</span>" +
        // the tag hangs from the cutout by two threads of its own (tie(), behind the paper)
        '<span class="tie" aria-hidden="true"></span><span class="tie" aria-hidden="true"></span>' +
        '<button type="button" class="pad" aria-label="' + p.name + ', key ' + (i + 1) + '">' + box.html + "</button>" +
        // (the tag's key hides on a touch-only device, where the cutout is tapped)
        '<span class="tag"><span class="tag-line"><span class="gs-keys"><kbd>' + (i + 1) + "</kbd></span>" + p.name + "</span>" +
        (i === 8 ? "<small>still a planet!!</small>" : "") + "</span>";
      wrap.appendChild(el);
      var btn = el.querySelector("button");
      btn.addEventListener("click", function () { press(i); });
      pads.push({ el: el, btn: btn, box: box, x: 0, y: 0, r: 0 });
    });
    var ro = $("asteroids");
    for (var k = 0; k < 4; k++) {
      var r = document.createElement("div");
      r.className = "roid";
      r.innerHTML = '<span class="string"></span>' + A.asteroidSVG(400 + k * 17);
      ro.appendChild(r);
      roids.push(r);
    }
    // a few pushpins in the cork
    var pinBox = document.createElement("div");
    pinBox.innerHTML =
      A.pinHTML("#d95555") + A.pinHTML("#e3bd57") + A.pinHTML("#5da24f") + A.pinHTML("#4a7fd0");
    var pins = pinBox.querySelectorAll(".pin");
    [[0.06, 0.9], [0.94, 0.86], [0.03, 0.5], [0.97, 0.42]].forEach(function (pp, i2) {
      pins[i2].style.left = (pp[0] * 100) + "%";
      pins[i2].style.top = (pp[1] * 100) + "%";
      $("board").appendChild(pins[i2]);
    });
    $("ship").innerHTML = A.rocketSVG();

    // the rest of the diorama: glitter stars, the paper sun (over them, so
    // none lies across its face), the title banner
    var board = $("board");
    for (var st = 0; st < 9; st++) {
      var star = document.createElement("div");
      star.className = "star"; star.innerHTML = A.starSVG(60 + st * 13);
      board.appendChild(star);
      stars.push(star);
    }
    var sun = document.createElement("div");
    sun.id = "sun"; sun.innerHTML = A.sunSVG(); sun.setAttribute("data-face", "rest");
    board.appendChild(sun);
    var banner = document.createElement("div");
    banner.id = "banner"; banner.className = "paper-card";
    banner.innerHTML = "★ OUR SOLAR SYSTEM ★ &nbsp;·&nbsp; for <b>Prof.&nbsp;Sam&nbsp;Lu</b>" +
      '<i class="curl l" aria-hidden="true"><b></b></i><i class="curl r" aria-hidden="true"><b></b></i>';   // (its foot flutters in the fan's breeze, styles.css)
    board.appendChild(banner);
  }
  var stars = [];

  // Hang everything to fit the current window, and the mode: the board shows
  // the planets the mode plays with. All nine, or in Classic the four rocky
  // ones, drawn larger and spread across it, with the other five slid away
  // past the right edge (styles.css glides everything there with Visual FX
  // on, so picking a mode pulls the view in or out).
  var STRINGS = [70, 145, 42, 118, 165, 58, 138, 95, 34];   // varied, like real yarn
  // The gas giants are too big for one thread: theirs are two, tied in one
  // knot and running down and apart to the cutout, so it turns about that
  // knot as it sways, as every other planet does about its own.
  var TWO_STRINGS = { 4: true, 5: true };
  // Each tag hangs from its cutout by two threads, a little in from the tag's
  // ends, up to where they meet the paper's round edge (and on behind it).
  // Measured in the cutout's own frame (offsets: the sway's turn leaves them
  // be), so the threads turn with it. The cutout's size is read as it is this
  // moment (mid-glide it is on its way to p.r), so the threads keep up.
  var tieT = 0, tieTill = 0;
  // (a cutout, its thread or its tag still on its way: a transition yet to
  // start or still running, styles.css)
  function gliding() {
    return pads.some(function (p) {
      return p.el.getAnimations && p.el.getAnimations({ subtree: true }).some(function (a) {
        return a.transitionProperty && a.playState !== "finished" && a.playState !== "idle";
      });
    });
  }
  function tie() {
    pads.forEach(function (p, i) {
      var tag = p.el.querySelector(".tag"), ties = p.el.querySelectorAll(".tie");
      var r = A.PLANETS[i].r * p.btn.offsetWidth / p.box.w;
      if (!tag || ties.length < 2 || !r) return;
      var cx = p.el.offsetWidth / 2, cy = p.btn.offsetTop + p.btn.offsetHeight / 2;
      var d = Math.max(4, Math.min(tag.offsetWidth / 2 - 8, r * 0.7));
      var top = cy + Math.sqrt(Math.max(0, r * r - d * d)) - 3, bottom = tag.offsetTop + 3;
      [-d, d].forEach(function (dx, k) {
        var t = ties[k].style;
        t.left = (cx + dx - 0.75) + "px"; t.top = top + "px"; t.height = Math.max(0, bottom - top) + "px";
      });
    });
  }
  function layout() {
    boardW = window.innerWidth; boardH = window.innerHeight;
    var twoRows = boardW < 820, close = active() === 4;
    // (the wire fades with the glide, so the cutouts sliding off along it
    // hang from it till they are gone: styles.css)
    $("wire").classList.toggle("gone", !twoRows || close);
    // (and in Classic the ruler and the wire run on past the board's right
    // edge, gliding out as the planets do, so the ones slid away keep to them)
    $("ruler").classList.toggle("long", close);
    $("wire").classList.toggle("long", close);
    var rulerR = $("ruler").getBoundingClientRect();
    var anchor1 = rulerR.bottom;
    var anchor2 = boardH * 0.44;
    if (twoRows) $("wire").style.top = anchor2 + "px";

    // (on a phone the outer four hang from the wire, and keep to it while
    // slid away, so a change of view slides them in and out along it)
    var lower = twoRows ? [5, 6, 7, 8] : [];
    var rows = close ? [[0, 1, 2, 3]] : twoRows ? [[0, 1, 2, 3, 4], lower] : [[0, 1, 2, 3, 4, 5, 6, 7, 8]];
    var away = close ? [4, 5, 6, 7, 8] : [];
    // side margins leave room for the masking-tape tags, which are wider
    // than the smallest cutouts
    var avail = boardW - (twoRows ? 64 : Math.max(76, boardW * 0.06));
    var gap = twoRows ? 6 : 10;
    // each cutout's own size beside the others': as drawn, or (two short rows,
    // on a phone) the smaller set, where the giants are not so far ahead
    function own(i) { return twoRows ? A.PLANETS[i].small / A.PLANETS[i].r : 1; }
    // one scale for every cutout: the tightest row decides. A cutout's
    // footprint is its whole svg box (Saturn's ring is wider than its disc),
    // so no button ever overlaps its neighbour's.
    function halfW(i) { return Math.max(A.PLANETS[i].r, pads[i].box.w / 2) * own(i); }
    var scale = 10;
    rows.forEach(function (row) {
      var sum = 0;
      row.forEach(function (i) { sum += 2 * halfW(i); });
      scale = Math.min(scale, (avail - gap * (row.length - 1)) / sum);
    });
    // (closed in, a cutout may be about twice the size, as far as the board's height allows)
    scale = Math.max(0.42, Math.min(scale, close ? Math.min(2.3, (boardH - anchor1) * 0.3 / 70) : 1.2));
    if (close) {
      // the four are spread over most of the board, not huddled in its middle
      var sum4 = 0;
      rows[0].forEach(function (i) { sum4 += 2 * halfW(i) * scale; });
      gap = Math.max(gap, Math.min(190, (avail * 0.82 - sum4) / 3));
    }
    var vroom = (twoRows && !close ? anchor2 - anchor1 : boardH - anchor1) - 150 * scale - 120;
    var sk = Math.max(0.35, Math.min(2.2, vroom / 220));

    var past = boardW + 50;                            // where the ones slid away begin
    rows.concat([away]).forEach(function (row) {
      var gone = row === away;
      var total = gap * (row.length - 1);
      row.forEach(function (i) { total += 2 * halfW(i) * scale; });
      var x = gone ? past : (boardW - total) / 2;
      row.forEach(function (i) {
        var p = pads[i], base = A.PLANETS[i], k = scale * own(i);
        var low = lower.indexOf(i) !== -1, anchor = low ? anchor2 : anchor1;
        var dr = base.r * k;                           // on-screen radius
        var hw = halfW(i) * scale;                     // half the footprint
        var sw = p.box.w * k;                          // svg box width on screen
        var sl = Math.max(26, STRINGS[i] * sk * (low ? 0.9 : 1));
        p.x = x + hw; p.y = anchor + sl + dr; p.r = dr;
        p.el.style.left = (p.x - sw / 2) + "px";
        p.el.style.top = anchor + "px";
        p.el.style.width = sw + "px";
        p.btn.style.width = sw + "px";
        // the svg box pads the paper by 8 units; tuck the button up so the
        // thread visually touches the cutout's edge
        p.btn.style.marginTop = (-(p.box.h / 2 - base.r) * k) + "px";
        var str = p.el.querySelector(".string");
        if (TWO_STRINGS[i]) {
          // two threads, from the knot to half a radius either side of the
          // middle: they meet the cutout's curve a little under its top, so
          // they run on that much further (behind the paper) and the planet
          // hangs where it did
          var dip = dr * 0.14;
          p.el.style.setProperty("--span", dr.toFixed(1) + "px");
          str.style.height = (sl + dip) + "px";
          str.style.marginBottom = (-dip) + "px";
        } else str.style.height = sl + "px";
        var rng = A.mulberry(900 + i);
        p.el.style.setProperty("--swaydur", (4.6 + rng() * 2.6).toFixed(2) + "s");
        p.el.style.setProperty("--swaydelay", (-rng() * 5).toFixed(2) + "s");
        p.sway = 2.4 - Math.min(1.4, sl / 160);         // degrees: the shorter the string, the wider
        p.el.style.setProperty("--swaydeg", p.sway.toFixed(2) + "deg");
        p.el.style.setProperty("--tagtilt", ((rng() * 6) - 3).toFixed(1) + "deg");
        x += hw * 2 + gap;
      });
    });
    tie();
    // (and again every frame while a gliding change of view settles: the tags
    // ride their cutouts, and their threads must stay tied to both. Till the
    // glide is over, however late it began: a busy moment can hold its start)
    tieTill = performance.now() + 950;
    if (!tieT) tieT = requestAnimationFrame(function step() {
      tie();
      tieT = performance.now() < tieTill || gliding() ? requestAnimationFrame(step) : 0;
    });

    // foil asteroids high up between the planets
    [[0.13, 20, 40], [0.36, 34, 30], [0.63, 26, 44], [0.88, 40, 34]].forEach(function (cfg, k) {
      var r = roids[k];
      r.style.left = (boardW * cfg[0]) + "px";
      r.style.top = anchor1 + "px";
      r.style.width = cfg[2] + "px";
      r.querySelector(".string").style.height = cfg[1] + "px";
      var rng = A.mulberry(700 + k);
      r.style.setProperty("--swaydur", (5.5 + rng() * 2).toFixed(2) + "s");
      r.style.setProperty("--swaydelay", (-rng() * 4).toFixed(2) + "s");
      r.style.setProperty("--swaydeg", "2.2deg");
    });

    // the paper sun peeks in from an edge, the biggest thing on the board
    // (bigger again when the view closes in); stars fill the lower cork
    var sun = $("sun");
    var sz = twoRows ? Math.min(190, boardW * 0.5) : Math.max(230, Math.min(430, boardH * 0.5));
    if (close) sz *= twoRows ? 1.12 : 1.2;
    sun.style.width = sz + "px"; sun.style.height = sz + "px";
    sun.style.left = (-sz * 0.3) + "px";           // far enough in that its whole face shows
    // (on a phone it stands just clear of the banner, and the pin that would
    // sit on its face goes above it; on a wide board its lowest rays may run
    // off the foot, its face never)
    sun.style.top = (twoRows ? boardH - sz - 62 : Math.min(boardH * 0.56, boardH - sz * 0.9)) + "px";
    // (the two pins on that side keep off it: one goes over its top, the
    // other to the foot of the cork beside it)
    var sunTop = parseFloat(sun.style.top), pins = $("board").querySelectorAll(".pin");
    if (pins[0]) {
      pins[0].style.top = twoRows ? Math.min(68, (sunTop - 34) / boardH * 100) + "%" : "93%";
      pins[0].style.left = twoRows ? "6%" : Math.round(sz * 0.72 + 26) + "px";
    }
    if (pins[2]) pins[2].style.top = Math.min(50, (sunTop - 44) / boardH * 100) + "%";
    var srng = A.mulberry(12);
    stars.forEach(function (star, si) {
      var sw2 = 20 + srng() * 22;
      var yBand = twoRows ? [0.82, 0.93] : [0.6, 0.88];
      star.style.width = sw2 + "px";
      star.style.left = (boardW * (0.05 + srng() * 0.88)) + "px";
      star.style.top = (boardH * (yBand[0] + srng() * (yBand[1] - yBand[0]))) + "px";
      star.style.setProperty("--tilt", ((srng() * 40) - 20).toFixed(0) + "deg");
    });

    shipHome();
  }

  // ---- the paper rocket ---------------------------------------------------
  // Its dock is Earth: it stands on the planet's shoulder, leaning out and a
  // size smaller, and grows to full size on its way to the planet picked
  // (where it hovers just under the cutout, as before).
  var EARTH = 2, LEAN = 32;
  var ship = { x: 0, y: 0, ang: 0, k: 1, at: "dock", flying: false,
               from: null, to: null, t0: 0, t1: 0 };
  function shipPlace(x, y, ang, k) {
    ship.x = x; ship.y = y; ship.ang = ang; ship.k = k == null ? 1 : k;
    var el = $("ship");
    el.style.transform = "translate(" + (x - 22) + "px," + (y - 48) + "px) rotate(" + ang + "deg) scale(" + ship.k + ")";
  }
  // Where the docked rocket stands, read from Earth as it hangs this moment
  // (it sways on its string, and the rocket rides it): its foot just inside
  // the cutout's edge, up and to the right of the string.
  function dockSpot() {
    var p = pads[EARTH], b = p.btn.getBoundingClientRect();
    var op = $("ship").offsetParent || document.body, o = op.getBoundingClientRect();
    var cx = b.left + b.width / 2 - o.left - op.clientLeft, cy = b.top + b.height / 2 - o.top - op.clientTop;
    var k = Math.max(0.45, Math.min(0.8, p.r / 44)), a = LEAN * Math.PI / 180;
    // (drawn 44px wide, the rocket's foot is 17.6px under its middle, and
    // shipPlace's y is 12.8px under that middle)
    var d = p.r - 3 + 17.6 * k;
    return { x: cx + Math.sin(a) * d, y: cy - Math.cos(a) * d + 12.8, ang: LEAN, k: k };
  }
  // docked and at rest, keep it on Earth (after a resize, and as Earth sways)
  function shipHome() {
    if (ship.at !== "dock" || ship.flying) return;
    var h = dockSpot();
    if (Math.abs(h.x - ship.x) > 0.2 || Math.abs(h.y - ship.y) > 0.2 || h.k !== ship.k) shipPlace(h.x, h.y, h.ang, h.k);
  }
  function shipTo(i) {
    var to = i === "dock" ? dockSpot() : { x: pads[i].x, y: pads[i].y + pads[i].r + 30, ang: 0, k: 1 };
    if (!fx()) { ship.at = i; ship.flying = false; $("ship").classList.remove("flying"); shipPlace(to.x, to.y, to.ang, to.k); return; }
    var dist = Math.hypot(to.x - ship.x, to.y - ship.y);
    // already there (but one that has only just set off for somewhere else is
    // still on the spot, and has to be turned round)
    if (dist < 4 && !ship.flying) return;
    ship.from = { x: ship.x, y: ship.y, k: ship.k };
    ship.to = to;
    ship.t0 = clock;
    var dur = Math.max(200, Math.min(650, dist * 0.7)) / (turbo ? 10 : 1);
    ship.t1 = clock + dur;
    ship.flying = true; ship.at = i;
    $("ship").classList.add("flying");
  }
  function shipStep() {
    if (!ship.flying) return;
    if (ship.at === "dock") ship.to = dockSpot();     // homing on Earth where it hangs now
    var k = (clock - ship.t0) / (ship.t1 - ship.t0);
    if (k >= 1) {
      ship.flying = false; $("ship").classList.remove("flying");
      shipPlace(ship.to.x, ship.to.y, ship.to.ang, ship.to.k);
      return;
    }
    var e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;   // easeInOutQuad
    var x = ship.from.x + (ship.to.x - ship.from.x) * e;
    var y = ship.from.y + (ship.to.y - ship.from.y) * e;
    var ang = Math.atan2(ship.to.y - ship.from.y, ship.to.x - ship.from.x) * 180 / Math.PI + 90;
    // tilt into the flight, settle near the end (upright, or leaning on Earth)
    shipPlace(x, y, ang * (1 - e) * 0.85 + ship.to.ang * e, ship.from.k + (ship.to.k - ship.from.k) * e);
  }

  // ---- game state ----------------------------------------------------------
  var state = "menu";        // menu | watch | input | between | dead | over
  var mode = store.get("scifair_mode", "classic");
  var MODES = ["classic", "grand", "daily", "quiz"];   // (in the order of their keys, 1 to 4)
  if (MODES.indexOf(mode) === -1) mode = "classic";
  var seq = [], at = 0, deadline = 0, dseq = null;
  var IN_TIMEOUT = 5000, limit = IN_TIMEOUT;
  // the time for the next planet: given as your turn comes, and again with
  // each planet got right
  function giveTime() { limit = turbo ? 1500 : IN_TIMEOUT; deadline = clock + limit; }
  // ...shown on the score card: a pen line along its foot that runs down to
  // nothing as the time runs out (on the game's clock, so a pause holds it),
  // ink blue, then the red pen and "hurry!" for the last two fifths. Only on
  // your turn; each planet got right fills it again.
  function showTime() {
    var bar = $("hud-time"), on = state === "input";
    var left = on ? Math.max(0, deadline - clock) / limit : 1;
    var hurry = on && left < 0.4;
    bar.classList.toggle("on", on);
    bar.style.transform = "scaleX(" + left.toFixed(4) + ")";
    if (hurry !== bar.classList.contains("hurry")) {
      bar.classList.toggle("hurry", hurry);
      if (on) say(hurry ? "hurry!" : "your turn!");
    }
  }
  var NICE = ["nice!", "yes!!", "wow!!", "A+ work!", "keep going!", "stellar!"];

  function active() { return mode === "classic" ? 4 : 9; }
  function iv(len) {
    if (turbo) return 42;
    return len <= 5 ? 620 : len <= 13 ? 470 : len <= 19 ? 390 : 330;
  }
  function say(t) { $("hud-say").textContent = t; }
  function hudRound() { $("hud-round").textContent = "Round " + Math.max(1, seq.length); }

  function light(i, ms) {
    var el = pads[i].el;
    el.classList.add("lit");
    later(ms, function () { el.classList.remove("lit"); });
    swing(i);
  }
  // With Visual FX on, the planet that sings swings on its string: pushed to
  // one side (the other side each time), back through and settling, on top of
  // its gentle sway (the two add up). Like the sway, it's wider on a short
  // string. With FX off the planet lights where it hangs.
  var swings = [];
  function swing(i) {
    var p = pads[i];
    if (!fx() || !p.el.animate) return;
    p.push = -(p.push || 1);
    var a = p.push * (p.sway || 1.6) * 3.5;
    function at(offset, k) { return { offset: offset, transform: "rotate(" + (a * k).toFixed(2) + "deg)", easing: "ease-in-out" }; }
    var an = p.el.animate([at(0, 0), at(0.14, 1), at(0.4, -0.6), at(0.62, 0.32), at(0.82, -0.14), at(1, 0)],
      { duration: 1100, composite: "add" });
    swings.push(an);
    an.onfinish = an.oncancel = function () { var k = swings.indexOf(an); if (k >= 0) swings.splice(k, 1); };
  }
  // (switched off mid-swing, the planet hangs still at once)
  window.addEventListener("reducemotionchange", function () {
    if (!fx()) swings.slice().forEach(function (an) { an.cancel(); });
    roomMoved();
  });
  // (the room has moved once Visual FX has been on: from then on its sway and
  // turning are set up, and FX off stops them where they are; styles.css)
  function roomMoved() { if (fx()) document.documentElement.classList.add("fx-moved"); }
  roomMoved();
  // clearEvts() drops any pending glow-off, so wipe the classes directly
  // (and the sun's face, whose way back to rest is one of those events)
  function clearFx() {
    pads.forEach(function (p) { p.el.classList.remove("lit", "wrong", "answer"); });
    face("rest");
  }

  // The sun's face: "rest", a "smile" for a planet got right, a "grin" for the
  // whole tune, a "gasp" for a wrong planet or a stall. Given ms, it goes back
  // to rest after that long on the game's clock, unless another face has come
  // since (later() can't be called off, so the faces are counted). The class
  // is for styles.css, which bobs or starts the sun with Visual FX on.
  var faceN = 0;
  function face(name, ms) {
    var sun = $("sun"), n = ++faceN;
    sun.setAttribute("data-face", name);
    sun.classList.remove("glad", "joy", "shock");
    if (name !== "rest") {
      void sun.offsetWidth;                            // the same face twice bobs twice
      sun.classList.add(name === "gasp" ? "shock" : name === "grin" ? "joy" : "glad");
    }
    if (ms) later(ms, function () { if (n === faceN) face("rest"); });
  }

  function applyDim() {
    var n = active();
    pads.forEach(function (p, i) {
      p.el.classList.toggle("dim", i >= n);
      p.btn.disabled = i >= n;
      p.btn.tabIndex = i >= n ? -1 : 0;
    });
    // ...and the board closes in on them, or draws back to all nine
    if (boardW) layout();
  }
  function applyRoids() {
    var d = mode === "daily" ? readDaily() : null;
    roids.forEach(function (r, k) {
      var spent = d && k < 3 && k < d.used;
      r.classList.toggle("spent", !!spent);
      var x = r.querySelector(".x");
      if (spent && !x) { x = document.createElement("span"); x.className = "x"; x.textContent = "✕"; r.appendChild(x); }
      if (!spent && x) x.remove();
    });
  }

  // The best round is saved the moment a round is cleared, and a Field Trip
  // launch is recorded the moment it ends (before the "uh oh" beat), so
  // leaving or closing the tab can't lose either. runBest is the best as the
  // run began (NaN: none yet), for "a new best!"
  var runBest = NaN;
  function bestFor() { return mode === "classic" ? bestClassic : mode === "grand" ? bestGrand : mode === "quiz" ? bestQuiz : null; }

  function startRun(m) {
    if (m) mode = m;
    store.set("scifair_mode", mode);
    audio();
    if (mode === "daily") {
      var d = readDaily();
      if (d.used >= 3) { showOver(true); return; }
      dseq = dailySeq(d.n);
    }
    var b = bestFor();
    runBest = b ? store.getNum(b.key, NaN) : NaN;
    clearEvts(); clearFx();
    seq = []; at = 0;
    applyDim(); applyRoids();
    $("menu").hidden = true; $("over").hidden = true; $("hud").hidden = false;
    hudRound(); say("watch…");
    state = "between";
    shipTo("dock");
    later(700, nextRound);
  }

  // Pop Quiz's tune for the next round: n notes, all drawn afresh. One that
  // happens to open with the whole of the last tune is drawn again, so a
  // round is never the last one with a note added on.
  function freshTune(n, last) {
    var s;
    do {
      s = [];
      for (var i = 0; i < n; i++) s.push(Math.floor(Math.random() * active()));
    } while (last.length && last.every(function (v, k) { return s[k] === v; }));
    return s;
  }

  function nextRound() {
    if (mode === "daily") seq.push(dseq[seq.length % dseq.length]);
    else if (mode === "quiz") seq = freshTune(seq.length + 1, seq);
    else seq.push(Math.floor(Math.random() * active()));
    at = 0;
    hudRound();
    face("rest");
    state = "watch"; say("watch…");
    // the rocket sits on its pad while the planets sing: it only flies
    // when the player is picking planets from memory
    shipTo("dock");
    var step = iv(seq.length);
    seq.forEach(function (idx, k) {
      later(420 + k * step, function () {
        light(idx, step * 0.55);
        tone(idx, step * 0.6);
      });
    });
    later(420 + seq.length * step + 120, function () {
      state = "input"; at = 0;
      giveTime();
      say("your turn!");
    });
  }

  function press(i) {
    if (state !== "input" || i >= active()) return;
    if (i === seq[at]) {
      var step = iv(seq.length);
      light(i, Math.min(300, step * 0.5));
      tone(i, 200);
      shipTo(i);
      at++;
      giveTime();
      if (at < seq.length) face("smile", 600);
      if (at === seq.length) {
        state = "between";
        face("grin");                                  // (until the next tune starts)
        if (bestFor()) bestFor().submit(seq.length);   // the round just cleared
        say(NICE[Math.floor(Math.random() * NICE.length)]);
        later(340, ding);
        later(950, nextRound);
      }
    } else {
      miss(i);
    }
  }

  function miss(wrongIdx) {
    state = "dead";
    var score = seq.length ? seq.length - 1 : 0;
    if (mode === "daily") {
      var d = readDaily();
      d.used = Math.min(3, d.used + 1);
      if (score > d.best) d.best = score;
      writeDaily(d);
    } else if (bestFor()) bestFor().submit(score);
    clearEvts(); clearFx();
    face("gasp");                                      // (until the report card comes up)
    buzz();
    say(wrongIdx == null ? "too slow!" : "uh oh…");
    if (wrongIdx != null) {
      pads[wrongIdx].el.classList.add("wrong");
      later(900, function () { pads[wrongIdx].el.classList.remove("wrong"); });
    }
    var right = pads[seq[at]];
    right.el.classList.add("answer");
    later(1100, function () { right.el.classList.remove("answer"); });
    later(1300, function () { showOver(false); });
  }

  // ---- the report card ------------------------------------------------------
  function grade(s) {
    return s >= 20 ? "A+" : s >= 15 ? "A" : s >= 11 ? "B+" : s >= 8 ? "B" : s >= 5 ? "C+" : s >= 3 ? "C" : "D";
  }
  var TITLES = ["Project review", "Judges' notes", "Grading time", "Field notes"];

  function showOver(dailyDoneEarly) {
    var score = seq.length ? seq.length - 1 : 0;
    var statLines = [], isBest = false, d = null;
    if (mode === "daily") {
      d = readDaily();
      if (!dailyDoneEarly) applyRoids();   // (the launch was recorded as it ended, in miss)
      score = dailyDoneEarly ? d.best : score;
    }
    var g = grade(mode === "daily" ? readDaily().best : score);
    // (round 0 is no best, even on a first run)
    if (bestFor()) { bestFor().submit(score); isBest = score > 0 && (isNaN(runBest) || score > runBest); }

    $("over-title").textContent = TITLES[Math.floor(Math.random() * TITLES.length)];
    $("over-msg").textContent = "Round " + score;
    var gEl = $("over-grade");
    gEl.textContent = g;
    gEl.classList.toggle("gold", g === "A+");

    if (mode === "daily") {
      d = readDaily();
      var left = 3 - d.used;
      statLines.push("Field Trip #" + d.n + " · best today: round " + d.best);
      statLines.push(left > 0 ? (left + (left === 1 ? " launch" : " launches") + " left") : "all launches used: back tomorrow!");
      $("again").hidden = left <= 0;
      $("again").innerHTML = 'Launch again <span class="gs-keys"><kbd>Space or Enter</kbd></span>';
      $("share").hidden = false;
    } else {
      var b = bestFor();
      statLines.push(isBest ? "a new best! ⭐" : "best: round " + (b ? b.get() : 0));
      $("again").hidden = false;
      $("again").innerHTML = 'Again <span class="gs-keys"><kbd>Space or Enter</kbd></span>';
      $("share").hidden = true;
    }
    $("over-stats").textContent = statLines.join("\n");
    $("hud").hidden = true;
    $("menu").hidden = true;
    $("over").hidden = false;
    state = "over";
    face("rest");
    shipTo("dock");
  }

  function shareDaily() {
    var d = readDaily();
    var text = "Science Fair · Field Trip #" + d.n + " (" + d.ymd + ")\n" +
      "Round " + d.best + " 🪐 in " + d.used + (d.used === 1 ? " launch" : " launches") + "\n" +
      location.origin + location.pathname;
    function copied() { $("share").textContent = "copied!"; setTimeout(function () { $("share").textContent = "Share result"; }, 1400); }
    // (the clipboard wasn't allowed: show the result to copy, in the game's own look)
    function fallback() { if (window.GameShell) GameShell.copyBox({ title: "Copy your result", text: text }); else try { window.prompt("Copy your result:", text); } catch (e) {} }
    if (navigator.share && /Mobi|Android|iPhone|iPad/.test(navigator.userAgent)) {
      navigator.share({ text: text }).catch(function (e2) { if (!e2 || e2.name !== "AbortError") fallback(); });
      return;
    }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(copied, fallback);
    else fallback();
  }

  // ---- menu ------------------------------------------------------------------
  function paintMenu() {
    var segs = document.querySelectorAll("#pick-mode button");
    segs.forEach(function (b) { b.classList.toggle("on", b.getAttribute("data-v") === mode); });
    var d = readDaily(), left = 3 - d.used, key = ' <span class="gs-keys"><kbd>3</kbd></span>';
    $("daily-small").innerHTML = (d.used === 0 ? "today's tune · 3 launches" :
      left > 0 ? "today: round " + d.best + " · " + left + " left" :
      "done: round " + d.best + " ✓") + key;
    var parts = [];
    if (bestClassic && bestClassic.get()) parts.push("Classic " + bestClassic.get());
    if (bestGrand && bestGrand.get()) parts.push("Grand Tour " + bestGrand.get());
    if (bestQuiz && bestQuiz.get()) parts.push("Pop Quiz " + bestQuiz.get());
    // (a line that wraps breaks only between the modes, never inside one's name)
    var nb = String.fromCharCode(160);                 // a no-break space
    $("bests").textContent = parts.length ? "best rounds: " + parts.map(function (s) { return s.split(" ").join(nb); }).join(nb + "· ") : "no grades on file yet";
  }
  function toMenu() {
    clearEvts(); clearFx();
    state = "menu";
    $("over").hidden = true; $("hud").hidden = true; $("menu").hidden = false;
    mode = store.get("scifair_mode", mode);
    applyDim(); applyRoids(); paintMenu();
    shipTo("dock");
  }

  document.querySelectorAll("#pick-mode button").forEach(function (b) {
    b.addEventListener("click", function () {
      mode = b.getAttribute("data-v");
      store.set("scifair_mode", mode);
      applyDim(); applyRoids(); paintMenu();
    });
    // a mouse click doesn't take focus (Tab still reaches it): left focused,
    // the Enter that should start the run would press the mode again
    b.addEventListener("mousedown", function (e) { e.preventDefault(); });
  });
  $("play").addEventListener("click", function () { startRun(mode); });
  $("again").addEventListener("click", function () { startRun(mode); });
  $("to-menu").addEventListener("click", toMenu);
  $("share").addEventListener("click", shareDaily);

  // ---- pause -------------------------------------------------------------------
  var P = window.GameShell ? GameShell.pausable({
    canPause: function () { return state === "watch" || state === "input" || state === "between"; },
    // on the card: this mode again from round 1, or back to the modes
    restart: function () { startRun(mode); },
    menu: toMenu,
    // (the papers' corners hold still in the fan's breeze too, styles.css)
    onChange: function (on) { document.body.classList.toggle("breeze-held", on); }
  }) : { isPaused: function () { return false; } };
  // A run is in progress (paused or not) once a round is cleared, until the
  // miss that ends it: leaving then asks first. A Field Trip launch left
  // mid-way isn't counted, but the run is still lost.
  if (window.GameShell) GameShell.guardLeave({
    active: function () {
      return (P.isPaused() || state === "watch" || state === "input" || state === "between") && (seq.length > 1 || at > 0);
    },
    pausable: P
  });

  // ---- keys ----------------------------------------------------------------------
  document.addEventListener("keydown", function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (P.isPaused()) return;
    var digit = /^(?:Digit|Numpad)([1-9])$/.exec(e.code);
    if (state === "input" && digit) { e.preventDefault(); if (!e.repeat) press(+digit[1] - 1); return; }
    if (e.repeat) return;
    // Enter or Space on a focused button is that button's click (a mode, Blast off,
    // Again…); starting a run here as well would run both
    if ((e.key === "Enter" || e.key === " ") && e.target && e.target.closest && e.target.closest("button")) return;
    if (state === "menu") {
      if (/^[1-4]$/.test(e.key)) {
        mode = MODES[+e.key - 1];
        store.set("scifair_mode", mode);
        applyDim(); applyRoids(); paintMenu();
      } else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); startRun(mode); }
      return;
    }
    // Backspace goes back to the modes (Esc is left to ../motion-toggle.js,
    // which takes it to the games page)
    if (state === "over") {
      if ((e.key === "Enter" || e.key === " ") && !$("again").hidden) { e.preventDefault(); startRun(mode); }
      else if (e.key === "Backspace") { e.preventDefault(); toMenu(); }
      else if (e.key.toLowerCase() === "s" && !$("share").hidden) $("share").click();   // the Field Trip's Share result
    }
  });

  // ---- the loop -------------------------------------------------------------------
  var last = 0;
  function loop(now) {
    requestAnimationFrame(loop);
    var dt = Math.min(50, now - last); last = now;
    document.body.classList.toggle("fxon", fx());
    shipHome();                         // (Earth sways on, paused or not)
    if (P.isPaused()) return;
    clock += dt;
    // run everything that has come due (a handler may schedule more)
    for (var i = 0; i < evts.length; i++) {
      if (evts[i].t <= clock) {
        var fn = evts[i].fn;
        evts.splice(i, 1); i--;
        fn();
      }
    }
    if (state === "input" && clock > deadline) miss(null);
    showTime();
    shipStep();
  }

  // ---- go --------------------------------------------------------------------------
  build();
  layout();
  window.addEventListener("resize", layout);
  // (the tags take their size from the hand-lettered font: tied again once it's in)
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(tie);
  applyDim(); applyRoids(); paintMenu();
  // (hung: from here on a change of view glides, with Visual FX on. Not the
  // first hanging, which would fly everything in from the corner.)
  requestAnimationFrame(function () { requestAnimationFrame(function () { document.body.classList.add("hung"); }); });
  requestAnimationFrame(function (t) { last = t; requestAnimationFrame(loop); });

  // test hooks: the Playwright harness drives runs through these
  window.ScienceFair = {
    state: function () { return state; },
    seq: function () { return seq.slice(); },
    mode: function () { return mode; },
    start: startRun,
    press: press,
    toMenu: toMenu,
    fast: function () { turbo = true; },
    daily: readDaily,
    clockNow: function () { return clock; },
    padRect: function (i) { return pads[i].btn.getBoundingClientRect(); }
  };
})();
