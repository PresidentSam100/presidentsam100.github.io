/* =====================================================================
   Pin the City: the page. The rules and the maths are in globe.js; the
   cities in places.js and the land in land.js (both built from Natural
   Earth by _dev/tools/pin-the-city-build-data.js).

   The globe is painted a pixel at a time: each pixel on the disc is turned
   back into a latitude and longitude and looked up in a map of the land,
   drawn once at load from land.js. So the far side and the edge of the
   globe need no clipping, and Antarctica and the islands cut at 180°
   fill as they should. The coasts, the borders, the grid, the pins and the
   arc are drawn over it as lines, sharp at any zoom.
   ===================================================================== */
(function () {
  "use strict";

  var G = window.PinGlobe, PLACES = window.PinPlaces, LAND = window.PinLand;
  var D2R = G.D2R, R2D = G.R2D;
  var $ = function (id) { return document.getElementById(id); };
  function fx() { return !(window.RM_ON && window.RM_ON()); }
  var store = window.GameShell ? GameShell.store : {
    get: function (k, f) { try { var v = localStorage.getItem(k); return v == null ? f : v; } catch (e) { return f; } },
    set: function (k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } }
  };
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function fmt(n) { return Math.round(n).toLocaleString("en-US"); }
  var LAT_MAX = 80 * D2R, ZOOM_MIN = 1, ZOOM_MAX = 6, OVER_WAIT = 700, STEP_WAIT = 350;

  // ---- the setup, kept between visits, and the best games ------------------------------------------
  var setup = { level: "easy", borders: true };
  try {
    var saved = JSON.parse(store.get("pinthecity_setup", "null"));
    if (saved) {
      if (G.LEVELS[saved.level]) setup.level = saved.level;
      if (typeof saved.borders === "boolean") setup.borders = saved.borders;
    }
  } catch (e) { /* (a broken save: the defaults) */ }
  function keep() { store.set("pinthecity_setup", JSON.stringify(setup)); }
  // a best for each level, with the borders drawn and without
  function bestKey(level, borders) { return "pinthecity_best_" + level + (borders ? "" : "_bare"); }
  function best() { return window.GameShell ? GameShell.best(bestKey(setup.level, setup.borders)) : null; }

  // ---- canvas, and where the globe sits ---------------------------------------------------------------
  var cv = $("globe"), g = cv.getContext("2d");
  var dpr = 1, VW = 0, VH = 0, TOP = 84, BOTTOM = 74;
  var geo = { gx: 0, gy: 0, R0: 100 };   // the globe's middle and its radius at zoom 1, in CSS pixels
  var stars = null, dirty = true;
  function layout() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    VW = window.innerWidth; VH = window.innerHeight;
    cv.width = Math.round(VW * dpr); cv.height = Math.round(VH * dpr);
    var phone = VW <= 640;
    // the city strip: up between the corner buttons where there's room for
    // it, else under them, with room for a second line
    askLow = stripRoom() < 420;
    $("ask").classList.toggle("low", askLow);
    TOP = askLow ? 142 : 84; BOTTOM = phone ? 70 : 74;
    var availW = VW - 24, availH = Math.max(120, VH - TOP - BOTTOM);
    geo.R0 = Math.max(60, Math.min(availW, availH) / 2 * 0.97);
    geo.gx = VW / 2; geo.gy = TOP + availH / 2;
    stars = null; rough.key = sharp.key = ""; dirty = true;
    fitAsk();
  }
  // the width the strip could have between the corner buttons (centred)
  var askLow = false, askCountry = "";
  function stripRoom() {
    var back = document.querySelector(".nav-back-games"), corner = document.querySelector(".gs-corner");
    var l = back && back.getClientRects().length ? back.getBoundingClientRect().right : 170;
    var r = corner && corner.getClientRects().length ? corner.getBoundingClientRect().left : VW - 390;
    return 2 * Math.min(VW / 2 - l, r - VW / 2) - 24;
  }
  // The city's name on the strip, on one line, its type made smaller as far
  // as it takes to fit (Santiago de los Caballeros, Dominican Republic); under
  // the corner buttons, where it's narrow, the country goes on a line of its
  // own sooner than the type gets small.
  function fitAsk() {
    var ask = $("ask"), city = ask && ask.querySelector(".city");
    if (!city || ask.hidden) return;
    var lim = askLow ? VW - 24 : Math.min(VW - 24, stripRoom());
    ask.style.maxWidth = lim + "px";
    // (the line is as wide as its words, centred: held to the room inside the strip's padding)
    var cs = getComputedStyle(ask), room = lim - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - parseFloat(cs.borderLeftWidth) - parseFloat(cs.borderRightWidth);
    function shrink(floor) {
      city.style.fontSize = "";
      var size = parseFloat(getComputedStyle(city).fontSize) || 22;
      for (var n = 0; n < 20 && city.getBoundingClientRect().width > room && size > floor; n++) { size -= 1; city.style.fontSize = size + "px"; }
      return city.getBoundingClientRect().width <= room;
    }
    city.classList.remove("two"); $("ask-country").textContent = ", " + askCountry;
    if (shrink(askLow ? 15 : 12) || !askLow) return;
    city.classList.add("two"); $("ask-country").textContent = askCountry;
    shrink(10);
  }

  // ---- the land: a map of it in latitude and longitude ------------------------------------------------
  // white where there's land, black for the sea and the big lakes, soft at
  // the coasts (the canvas's own smoothing), so a lookup between its pixels
  // gives a smooth shore at any zoom
  var MW = 4096, MH = 2048, mask = null;
  function trace(x, r) {
    var q = LAND.q, lon = r[0] / q, lat = r[1] / q;
    x.moveTo((lon + 180) / 360 * MW, (90 - lat) / 180 * MH);
    for (var i = 2; i < r.length; i += 2) {
      lon += r[i] / q; lat += r[i + 1] / q;
      x.lineTo((lon + 180) / 360 * MW, (90 - lat) / 180 * MH);
    }
    x.closePath();
  }
  function buildMask() {
    var small = Math.min(screen.width || 9999, screen.height || 9999) < 700;
    MW = small ? 2048 : 4096; MH = MW / 2;
    var c = document.createElement("canvas"); c.width = MW; c.height = MH;
    var x = c.getContext("2d");
    x.fillStyle = "#000"; x.fillRect(0, 0, MW, MH);
    x.fillStyle = "#fff"; x.beginPath();
    LAND.land.forEach(function (r) { trace(x, r); });
    x.fill("evenodd");
    x.fillStyle = "#000"; x.beginPath();
    LAND.lakes.forEach(function (r) { trace(x, r); });
    x.fill("evenodd");
    var d = x.getImageData(0, 0, MW, MH).data;
    mask = new Uint8Array(MW * MH);
    for (var i = 0, j = 0; i < mask.length; i++, j += 4) mask[i] = d[j];
  }

  // ---- the lines: coasts, borders and the grid, as points on the sphere ----------------------------------
  // each line keeps its points as unit vectors, and the cap they lie in, so
  // a line wholly round the back is passed over without a look at its points
  function cap(pts) {
    var cx = 0, cy = 0, cz = 0, n = pts.length / 3, i;
    for (i = 0; i < pts.length; i += 3) { cx += pts[i]; cy += pts[i + 1]; cz += pts[i + 2]; }
    var l = Math.hypot(cx, cy, cz) || 1; cx /= l; cy /= l; cz /= l;
    var lo = 1;
    for (i = 0; i < pts.length; i += 3) lo = Math.min(lo, cx * pts[i] + cy * pts[i + 1] + cz * pts[i + 2]);
    var rho = Math.acos(clamp(lo, -1, 1));
    return { p: pts, n: n, cx: cx, cy: cy, cz: cz, sinR: rho >= Math.PI / 2 ? 2 : Math.sin(rho), chord: 2 * Math.sin(Math.min(rho, Math.PI) / 2) };
  }
  function decode(r, closed) {
    var q = LAND.q, n = r.length / 2, pts = new Float32Array((n + (closed ? 1 : 0)) * 3), lon = 0, lat = 0;
    for (var i = 0; i < n; i++) {
      lon = i ? lon + r[2 * i] / q : r[0] / q; lat = i ? lat + r[2 * i + 1] / q : r[1] / q;
      var u = G.unit(lat, lon); pts[3 * i] = u[0]; pts[3 * i + 1] = u[1]; pts[3 * i + 2] = u[2];
    }
    if (closed) { pts[3 * n] = pts[0]; pts[3 * n + 1] = pts[1]; pts[3 * n + 2] = pts[2]; }
    return cap(pts);
  }
  function polyline(list) {
    var pts = new Float32Array(list.length * 3);
    list.forEach(function (ll, i) { var u = G.unit(ll[0], ll[1]); pts[3 * i] = u[0]; pts[3 * i + 1] = u[1]; pts[3 * i + 2] = u[2]; });
    return cap(pts);
  }
  var COAST = LAND.land.map(function (r) { return decode(r, true); }).concat(LAND.lakes.map(function (r) { return decode(r, true); }));
  var BORDERS = LAND.borders.map(function (r) { return decode(r, false); });
  var GRID = (function () {
    var out = [], lat, lon, line;
    for (lon = -180; lon < 180; lon += 30) {
      line = []; for (lat = -80; lat <= 80; lat += 2) line.push([lat, lon]); out.push(polyline(line));
    }
    [-60, -30, 0, 30, 60].forEach(function (la) {
      line = []; for (lon = -180; lon <= 180; lon += 3) line.push([la, lon]); out.push(polyline(line));
    });
    return out;
  })();

  // ---- the camera ---------------------------------------------------------------------------------------------
  var cam = { lon: 15 * D2R, lat: 22 * D2R, zoom: 1 };
  var anim = null, flingV = { lon: 0, lat: 0 };
  function Rz() { return geo.R0 * cam.zoom; }
  function vw() { return G.view(cam.lon, cam.lat); }
  function setCam(lon, lat, zoom) {
    cam.lon = ((lon + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
    cam.lat = clamp(lat, -LAT_MAX, LAT_MAX);
    if (zoom != null) cam.zoom = clamp(zoom, ZOOM_MIN, ZOOM_MAX);
    dirty = true;
  }
  // turn and zoom to a view, gliding there with Visual FX on
  function flyTo(to, dur) {
    flingV.lon = flingV.lat = 0;
    if (!fx() || !dur) { anim = null; setCam(to.lon, to.lat, to.zoom); return; }
    var dl = to.lon - cam.lon;
    dl = ((dl + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
    anim = { lon: cam.lon, lat: cam.lat, zoom: cam.zoom, dl: dl, tlat: clamp(to.lat, -LAT_MAX, LAT_MAX), tzoom: clamp(to.zoom, ZOOM_MIN, ZOOM_MAX), t: 0, dur: dur };
  }
  function ease(k) { return k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; }
  // the point (degrees) under a place on the screen, or null off the globe
  function geoAt(x, y) { var R = Rz(); return G.fromView(vw(), (x - geo.gx) / R, -(y - geo.gy) / R); }
  function screenOf(lat, lon) {
    var p = G.toView(vw(), lat, lon), R = Rz();
    return { x: geo.gx + p[0] * R, y: geo.gy - p[1] * R, visible: p[2] > 0 };
  }
  // zoom, keeping the point under (x, y) where it is on the screen
  function zoomAt(z, x, y) {
    var before = x == null ? null : geoAt(x, y);
    setCam(cam.lon, cam.lat, z);
    if (!before) return;
    for (var k = 0; k < 2; k++) {
      var after = geoAt(x, y);
      if (!after) return;
      setCam(cam.lon + G.wrapLon(before.lon - after.lon) * D2R, cam.lat + (before.lat - after.lat) * D2R);
    }
  }

  // ---- painting the globe, a pixel at a time ---------------------------------------------------------------------
  // The sun is up and to the left; the sea takes a glint of it, and the air
  // thickens towards the edge.
  var LX = -0.52, LY = 0.58, LZ = 0.63;
  var HX = LX, HY = LY, HZ = LZ + 1, HL = Math.hypot(HX, HY, HZ); HX /= HL; HY /= HL; HZ /= HL;
  var SEA = [9, 30, 54], SHORE = [66, 86, 72], AIR = [96, 200, 255];
  // Two paintings of the globe: a rough one, painted whole each frame while
  // the globe moves, and a sharp one, painted a band of rows a frame once it
  // stops (so no frame waits on it) and shown in place of the rough one when
  // it's done.
  function canvasTarget() { var c = document.createElement("canvas"); return { c: c, x: c.getContext("2d"), img: null, img32: null, key: "", box: null, done: true }; }
  var rough = canvasTarget(), sharp = canvasTarget(), lastRenderMs = 0, renders = 0;
  // Tables in place of the trigonometry, which is most of a pixel's cost:
  // ACOS[i] is the land map's row (0 at the north pole, 1 at the south) for
  // z = i / ACN * 2 - 1, and ATAN[i] is atan(i / ATN) in turns.
  var ACN = 65536, ACOS = new Float32Array(ACN + 2), ATN = 4096, ATAN = new Float32Array(ATN + 2), ti;
  for (ti = 0; ti < ACOS.length; ti++) ACOS[ti] = Math.acos(clamp(ti / ACN * 2 - 1, -1, 1)) / Math.PI;
  for (ti = 0; ti < ATAN.length; ti++) ATAN[ti] = Math.atan(ti / ATN) / (2 * Math.PI);
  // set a painting up for the camera as it is now
  function begin(t, q, key) {
    var R = Rz(), gx = geo.gx, gy = geo.gy;
    var x0 = Math.max(0, gx - R), x1 = Math.min(VW, gx + R), y0 = Math.max(0, gy - R), y1 = Math.min(VH, gy + R);
    t.key = key; t.q = q; t.row = 0; t.done = false;
    if (x1 <= x0 || y1 <= y0) { t.box = null; t.done = true; return; }
    var bw = Math.max(1, Math.ceil((x1 - x0) * q)), bh = Math.max(1, Math.ceil((y1 - y0) * q));
    if (t.c.width !== bw || t.c.height !== bh || !t.img) {
      t.c.width = bw; t.c.height = bh;
      t.img = t.x.createImageData(bw, bh); t.img32 = new Uint32Array(t.img.data.buffer);
    }
    t.bw = bw; t.bh = bh;
    t.box = { x: x0, y: y0, w: bw / q, h: bh / q };
    // (its own camera, as it may take a few frames)
    t.cam = { lon: cam.lon, lat: cam.lat, R: R, gx: gx, gy: gy };
  }
  // paint a painting's rows, until it's done or ms have gone by; true once done
  function paintRows(t, smooth, ms) {
    if (t.done) return true;
    var C = t.cam, R = C.R, gx = C.gx, gy = C.gy, q = t.q, bw = t.bw, bh = t.bh, img32 = t.img32, x0 = t.box.x, y0 = t.box.y;
    var sp = Math.sin(C.lat), cp = Math.cos(C.lat), W = MW, H = MH, m = mask, edge = R * q;
    var turn0 = C.lon / (2 * Math.PI) + 0.5;
    var sr = SEA[0], sg = SEA[1], sb = SEA[2], lr = SHORE[0] - sr, lg = SHORE[1] - sg, lb = SHORE[2] - sb;
    var ar = AIR[0], ag = AIR[1], ab = AIR[2], hACN = ACN * 0.5, painted = 0;
    var t0 = performance.now(), j0 = t.row, j;
    for (j = j0; j < bh; j++) {
      if (j > j0 && ((j - j0) & 7) === 0 && performance.now() - t0 > ms) break;
      var Y = -((y0 + (j + 0.5) / q) - gy) / R, row = j * bw;
      var half = 1 - Y * Y;
      if (half <= 0) { img32.fill(0, row, row + bw); continue; }
      half = Math.sqrt(half);
      // the run of this row that's on the disc
      var i0 = Math.max(0, Math.floor(((gx - half * R) - x0) * q)), i1 = Math.min(bw, Math.ceil(((gx + half * R) - x0) * q));
      if (i0 > 0) img32.fill(0, row, row + i0);
      if (i1 < bw) img32.fill(0, row + i1, row + bw);
      painted += Math.max(0, i1 - i0);
      var Ycp = Y * cp, Ysp = Y * sp, YY = Y * Y;
      for (var i = i0; i < i1; i++) {
        var X = ((x0 + (i + 0.5) / q) - gx) / R, r2 = X * X + YY;
        if (r2 >= 1) { img32[row + i] = 0; continue; }
        var Z = Math.sqrt(1 - r2);
        var z1 = Z * sp + Ycp, xx = Z * cp - Ysp;
        // the row: acos(z1) from its table
        var f = (z1 + 1) * hACN; if (f < 0) f = 0; else if (f > ACN) f = ACN;
        var fi = f | 0, vrow = ACOS[fi] + (ACOS[fi + 1] - ACOS[fi]) * (f - fi);
        // the column: atan2(X, xx) in turns, from its table
        var ax = xx < 0 ? -xx : xx, ay = X < 0 ? -X : X, at, tq;
        if (ax >= ay) { tq = ax > 0 ? ay / ax * ATN : 0; fi = tq | 0; at = ATAN[fi] + (ATAN[fi + 1] - ATAN[fi]) * (tq - fi); }
        else { tq = ax / ay * ATN; fi = tq | 0; at = 0.25 - (ATAN[fi] + (ATAN[fi + 1] - ATAN[fi]) * (tq - fi)); }
        if (xx < 0) at = 0.5 - at;
        if (X < 0) at = -at;
        var u = (turn0 + at) * W, vv = vrow * H, k;
        if (smooth) {
          // the land map, looked up between its pixels
          u -= 0.5; vv -= 0.5;
          var iu = Math.floor(u), iv = vv < 0 ? 0 : vv | 0, tu = u - iu, tv = vv - iv;
          if (tv < 0) tv = 0;
          iu %= W; if (iu < 0) iu += W;
          if (iv > H - 1) iv = H - 1;
          var iu2 = iu + 1 === W ? 0 : iu + 1, o1 = iv * W, o2 = iv + 1 < H ? o1 + W : o1;
          var a = m[o1 + iu], b = m[o1 + iu2], c = m[o2 + iu], d = m[o2 + iu2];
          k = ((a + (b - a) * tu) * (1 - tv) + (c + (d - c) * tu) * tv) * (1 / 255);
        } else {
          var nu = Math.floor(u) % W; if (nu < 0) nu += W;
          var nv = vv | 0; if (nv > H - 1) nv = H - 1;
          k = m[nv * W + nu] * (1 / 255);
        }
        // sunlight, a glint on the sea, and the air thickening at the edge
        var diff = X * LX + Y * LY + Z * LZ; if (diff < 0) diff = 0;
        var sh = 0.36 + 0.78 * diff;
        var rr = (sr + lr * k) * sh, gg = (sg + lg * k) * sh, bb = (sb + lb * k) * sh;
        var s = X * HX + Y * HY + Z * HZ;
        if (s > 0.86) { s = (s - 0.86) / 0.14; s = s * s * s * 70 * (1 - k); rr += s * 0.6; gg += s * 0.85; bb += s; }
        if (r2 > 0.3) { var rim = r2 * r2; rim = rim * rim * 0.5; rr += (ar - rr) * rim; gg += (ag - gg) * rim; bb += (ab - bb) * rim; }
        var al = 255;
        if (r2 > 0.97) { var e = (1 - Math.sqrt(r2)) * edge; if (e < 1) al = (e * 255) | 0; }
        img32[row + i] = (al << 24) | ((bb > 255 ? 255 : bb | 0) << 16) | ((gg > 255 ? 255 : gg | 0) << 8) | (rr > 255 ? 255 : rr | 0);
      }
    }
    if (j > j0) t.x.putImageData(t.img, 0, 0, 0, j0, bw, j - j0);
    t.row = j; t.done = j >= bh;
    lastRenderMs = performance.now() - t0; renders++;
    if (lastRenderMs > 1.5 && painted > 2e4) pxPerMs += (painted / lastRenderMs - pxPerMs) * 0.35;
    return t.done;
  }
  // The rough painting's resolution: held to a budget of time a frame, in
  // pixels at the rate this machine has been painting them (learned from
  // each paint): 14 ms turning slowly behind the menu, 10 ms on the move.
  // The sharp one goes to the screen's own pixels (or 1.5 a CSS pixel, and
  // two million pixels at most), however many frames that takes.
  var pxPerMs = 6000, BUDGET_MS = [0, 14, 10];
  function quality(motion) {
    var R = Rz(), m = motion || 0;
    var area = Math.max(1, (Math.min(VW, geo.gx + R) - Math.max(0, geo.gx - R)) * (Math.min(VH, geo.gy + R) - Math.max(0, geo.gy - R)) * 0.8);
    if (!m) return Math.max(0.5, Math.min(dpr, 1.5, Math.sqrt(2e6 / area)));
    return Math.max(0.25, Math.min(1, Math.sqrt(clamp(pxPerMs * BUDGET_MS[m], 6e4, 5e5) / area)));
  }

  // ---- space ------------------------------------------------------------------------------------------------------------
  function paintStars() {
    stars = document.createElement("canvas");
    stars.width = cv.width; stars.height = cv.height;
    var x = stars.getContext("2d");
    x.setTransform(dpr, 0, 0, dpr, 0, 0);
    var bg = x.createRadialGradient(VW * 0.5, VH * 0.45, 0, VW * 0.5, VH * 0.45, Math.max(VW, VH) * 0.8);
    bg.addColorStop(0, "#0b1022"); bg.addColorStop(0.55, "#05060f"); bg.addColorStop(1, "#020206");
    x.fillStyle = bg; x.fillRect(0, 0, VW, VH);
    var rnd = G.rng(20261224), n = Math.round(VW * VH / 2600);
    for (var i = 0; i < n; i++) {
      var sx = rnd() * VW, sy = rnd() * VH, r = 0.35 + Math.pow(rnd(), 3) * 1.25, a = 0.25 + rnd() * 0.65, hue = rnd();
      x.fillStyle = hue < 0.12 ? "rgba(255,214,170," + a + ")" : hue < 0.3 ? "rgba(176,206,255," + a + ")" : "rgba(255,255,255," + a + ")";
      x.beginPath(); x.arc(sx, sy, r, 0, Math.PI * 2); x.fill();
    }
  }

  // ---- lines on the globe ---------------------------------------------------------------------------------------------------
  // The lines' path, cut at the globe's edge (a line wholly round the back,
  // or wholly off the screen, is passed over; `step` 2 takes every other
  // point, for the frames while the globe moves).
  function linePath(list, v, R, step) {
    step = step || 1;
    var gx = geo.gx, gy = geo.gy, cl = v.cl, sl = v.sl, cp = v.cp, sp = v.sp, hw = VW / 2, hh = VH / 2;
    var g = new Path2D();
    for (var L = 0; L < list.length; L++) {
      var ln = list[L];
      var cz1 = ln.cx * cl + ln.cy * sl;
      if (cz1 * cp + ln.cz * sp < -ln.sinR) continue;
      var reach = ln.chord * R, ccx = gx + (-ln.cx * sl + ln.cy * cl) * R, ccy = gy - (-cz1 * sp + ln.cz * cp) * R;
      if (Math.abs(ccx - hw) > hw + reach || Math.abs(ccy - hh) > hh + reach) continue;
      var p = ln.p, n = p.length / 3, pX = 0, pY = 0, pZ = -1, open = false;
      for (var i = 0; i < n; i = i + step < n || i === n - 1 ? i + step : n - 1) {
        var x = p[3 * i], y = p[3 * i + 1], z = p[3 * i + 2];
        var x1 = x * cl + y * sl, X = -x * sl + y * cl, Y = -x1 * sp + z * cp, Z = x1 * cp + z * sp, t, ex, ey, el;
        if (Z > 0) {
          if (open) g.lineTo(gx + X * R, gy - Y * R);
          else {
            if (i > 0) {   // (coming round the edge: start on it)
              t = pZ / (pZ - Z); ex = pX + (X - pX) * t; ey = pY + (Y - pY) * t; el = Math.hypot(ex, ey) || 1;
              g.moveTo(gx + ex / el * R, gy - ey / el * R); g.lineTo(gx + X * R, gy - Y * R);
            } else g.moveTo(gx + X * R, gy - Y * R);
            open = true;
          }
        } else if (open) {
          t = pZ / (pZ - Z); ex = pX + (X - pX) * t; ey = pY + (Y - pY) * t; el = Math.hypot(ex, ey) || 1;
          g.lineTo(gx + ex / el * R, gy - ey / el * R);
          open = false;
        }
        pX = X; pY = Y; pZ = Z;
      }
    }
    return g;
  }
  // Inked as hairlines, one device pixel wide, their weight made up in
  // alpha, and a second one just off the first where a line is meant to be
  // bold (zoomed in, or a screen at twice the scale): the browser draws a
  // line that thin on a fast path, and one any wider cost a third of the
  // frame rate at a 1.5 scale.
  function inkLines(path, w, rgb, a) {
    // (the ink of a line `w` wide at alpha `a`: one hairline at a times its
    // width; or a pair, about 1.7 device pixels across, each at the alpha
    // that lays that ink over their width where they overlap)
    var dev = w * dpr, two = dev > 1.6, ink = two ? Math.min(1, a * dev / 1.7) : Math.min(1, a * dev);
    g.lineWidth = 0.999 / dpr;
    g.strokeStyle = "rgba(" + rgb + "," + (two ? 1 - Math.sqrt(1 - ink) : ink).toFixed(3) + ")";
    g.stroke(path);
    if (two) { var o = 0.7 / dpr; g.translate(o, o); g.stroke(path); g.translate(-o, -o); }
  }

  // ---- the game ------------------------------------------------------------------------------------------------------------------
  var state = "menu";      // menu | play | over
  var phase = "aim";       // aim | reveal
  var game = null, pin = null, seedNext = null, overAt = 0, stepAt = 0, lastResult = null;
  var arcT = 0, pulseT = 0, revealT = 0;

  // ---- sound ---------------------------------------------------------------------------------------------------------------------------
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
    src.buffer = noiseBuf; bp.type = "bandpass"; bp.frequency.value = freq; bp.Q.value = 0.8;
    gn.gain.setValueAtTime(0.0001, t0); gn.gain.exponentialRampToValueAtTime(vol, t0 + dur * 0.4); gn.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(bp); bp.connect(gn); gn.connect(ac.destination); src.start(t0); src.stop(t0 + dur + 0.05);
  }
  function sfxPin() { tone(1180, 0.06, "triangle", 0.05); tone(700, 0.09, "sine", 0.04, 0.03); }
  function sfxLock() { noise(0.7, 1400, 0.05); tone(330, 0.6, "sine", 0.05, 0, 660); }
  function sfxScore(p) {
    if (p >= 900) [784, 988, 1175, 1568].forEach(function (f, i) { tone(f, 0.22, "triangle", 0.055, 0.55 + i * 0.08); });
    else if (p >= 500) [659, 880].forEach(function (f, i) { tone(f, 0.24, "triangle", 0.055, 0.55 + i * 0.1); });
    else if (p >= 150) tone(523, 0.3, "triangle", 0.05, 0.55);
    else { tone(330, 0.26, "triangle", 0.05, 0.55); tone(262, 0.34, "triangle", 0.05, 0.75); }
  }
  function sfxDone() { [523, 659, 784, 1047, 1319].forEach(function (f, i) { tone(f, 0.26, "triangle", 0.055, i * 0.1); }); }

  // ---- the strip at the top, and the dock ---------------------------------------------------------------------------------------------
  function hud() {
    cv.classList.toggle("aim", state === "play" && phase === "aim");
    if (!game) return;
    var c = game.city();
    $("ask-count").textContent = "City " + (game.no + 1) + " of " + game.cities.length;
    $("ask-score").textContent = fmt(game.total) + (game.total === 1 ? " point" : " points");
    if ($("ask-name").textContent !== c.name || askCountry !== c.country) {
      $("ask-name").textContent = c.name; askCountry = c.country;
      fitAsk();
    }
    var rev = phase === "reveal" && lastResult;
    $("result").hidden = !rev;
    $("confirm").hidden = phase !== "aim";
    $("next").hidden = phase !== "reveal";
    $("next").textContent = game.no + 1 >= game.cities.length ? "See the results" : "Next city";
    if (rev) {
      var k = lastResult.km;
      $("res-km").textContent = (k <= G.BULLSEYE ? "Bullseye: " : "") + fmt(k) + " km off";
      $("res-mi").textContent = fmt(k / G.KM_PER_MI) + " mi";
      $("res-pts").textContent = "+" + fmt(lastResult.points);
    }
  }

  function startGame() {
    var seed = seedNext != null ? seedNext : (Math.random() * 4294967296) >>> 0;
    seedNext = null;
    game = new G.Game(PLACES, setup.level, seed);
    state = "play"; phase = "aim"; pin = null; lastResult = null; arcT = 0;
    $("menu").hidden = true; $("over").hidden = true;
    $("ask").hidden = false; $("dock").hidden = false; $("zoom").hidden = false;
    flyTo({ lon: cam.lon, lat: clamp(cam.lat, -30 * D2R, 45 * D2R), zoom: 1 }, 0.6);
    stepAt = performance.now();
    $("ask-name").textContent = "";   // (so the strip is fitted to the first city)
    hud(); dirty = true;
  }
  // the guess: the pin, or the crosshair's spot if there's no pin
  function confirmGuess() {
    if (state !== "play" || phase !== "aim" || P.isPaused()) return null;
    audio();
    var at = pin || { lat: cam.lat * R2D, lon: cam.lon * R2D };
    pin = at;
    lastResult = game.guess(at.lat, at.lon);
    phase = "reveal"; arcT = fx() ? 0 : 1; revealT = 0; stepAt = performance.now();
    var c = game.city(), th = G.angle(at, c), mid = G.along(at, c, 0.5);
    var z = clamp(0.55 / Math.max(1e-3, Math.sin(th / 2)), 1, 4);
    flyTo({ lon: mid.lon * D2R, lat: mid.lat * D2R, zoom: z }, 1.1);
    sfxLock(); sfxScore(lastResult.points);
    hud(); dirty = true;
    return lastResult;
  }
  function nextCity() {
    if (state !== "play" || phase !== "reveal" || P.isPaused()) return;
    if (!game.next()) { endGame(); return; }
    phase = "aim"; pin = null; lastResult = null; arcT = 0; stepAt = performance.now();
    flyTo({ lon: cam.lon, lat: clamp(cam.lat, -30 * D2R, 45 * D2R), zoom: 1 }, 0.7);
    hud(); dirty = true;
  }
  function endGame() {
    state = "over"; overAt = performance.now();
    $("ask").hidden = true; $("dock").hidden = true; $("zoom").hidden = true;
    var b = best(), prev = b ? b.get() : 0, rec = b ? b.submit(game.total) : false;
    $("over-total").textContent = fmt(game.total);
    var t = game.total;
    $("over-title").textContent = t >= 8500 ? "A navigator's eye" : t >= 6500 ? "Well travelled" : t >= 4000 ? "Ten cities pinned" : "Ten cities, some found";
    var where = G.LEVELS[setup.level].name + (setup.borders ? "" : ", no borders");
    var miss = game.guesses.reduce(function (s, x) { return s + x.km; }, 0) / game.guesses.length;
    var st = $("over-stats"); st.innerHTML = "";
    var pill = document.createElement("span");
    pill.className = "best" + (rec ? " record" : "");
    pill.textContent = rec ? (prev ? "New best on " + where + "!" : "First game on " + where + ": your best") : "Best on " + where + ": " + fmt(prev);
    var avg = document.createElement("span");
    avg.textContent = "Off by " + fmt(miss) + " km (" + fmt(miss / G.KM_PER_MI) + " mi) on average";
    st.appendChild(pill); st.appendChild(avg);
    var log = $("over-log"); log.innerHTML = "";
    game.cities.forEach(function (c, i) {
      var li = document.createElement("li"), nm = document.createElement("span"), p = document.createElement("span");
      nm.className = "nm"; nm.textContent = c.name; nm.title = c.name + ", " + c.country + ": " + fmt(game.guesses[i].km) + " km off";
      p.className = "p"; p.textContent = fmt(game.guesses[i].points);
      li.appendChild(nm); li.appendChild(p); log.appendChild(li);
    });
    $("over").hidden = false;
    flyTo({ lon: cam.lon, lat: clamp(cam.lat, -30 * D2R, 45 * D2R), zoom: 1 }, 1.2);
    sfxDone(); hud(); dirty = true;
  }

  // ---- each frame -------------------------------------------------------------------------------------------------------------------------
  var held = {}, drag = null, pinch = null, wasMoving = false;
  var SPIN = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
  function keysHeld() { for (var k in held) if (held[k]) return true; return false; }
  function update(dt) {
    var moving = 0;
    if (anim) {
      anim.t += dt;
      var k = ease(Math.min(1, anim.t / anim.dur));
      setCam(anim.lon + anim.dl * k, anim.lat + (anim.tlat - anim.lat) * k, Math.exp(Math.log(anim.zoom) + (Math.log(anim.tzoom) - Math.log(anim.zoom)) * k));
      if (anim.t >= anim.dur) anim = null;
      moving = 2;
    }
    if (state === "play" && keysHeld()) {
      var rate = 70 * D2R / cam.zoom * dt, dx = 0, dy = 0;
      Object.keys(held).forEach(function (key) { if (held[key] && SPIN[key]) { dx += SPIN[key][0]; dy += SPIN[key][1]; } });
      if (dx || dy) { anim = null; setCam(cam.lon + dx * rate, cam.lat + dy * rate); moving = 2; }
    }
    if (!drag && (flingV.lon || flingV.lat)) {
      setCam(cam.lon + flingV.lon * dt, cam.lat + flingV.lat * dt);
      var f = Math.exp(-3.2 * dt); flingV.lon *= f; flingV.lat *= f;
      if ((Math.abs(flingV.lon) + Math.abs(flingV.lat)) * Rz() < 12) flingV.lon = flingV.lat = 0;   // (under 12 px a second on the screen: stopped)
      moving = 2;
    }
    if ((drag && drag.moved) || pinch) moving = 2;
    if (fx()) {
      pulseT += dt;
      // the menu's globe turns slowly behind the card
      if (state !== "play" && !anim) { setCam(cam.lon + 4 * D2R * dt, cam.lat + (18 * D2R - cam.lat) * Math.min(1, dt * 0.5)); moving = Math.max(moving, 1); }
      if (state === "play" && phase === "reveal") { revealT += dt; if (revealT > 0.3) arcT = Math.min(1, arcT + dt / 0.9); dirty = true; }
    } else if (phase === "reveal" && arcT < 1) { arcT = 1; dirty = true; }
    if (moving) dirty = true;
    if (wasMoving && !moving) dirty = true;   // (the sharp paint once it stops)
    wasMoving = moving;
    return moving;
  }

  // ---- drawing ------------------------------------------------------------------------------------------------------------------------------
  function drawPin(x, y) {
    g.save();
    g.fillStyle = "rgba(0,0,0,0.35)";
    g.beginPath(); g.ellipse(x + 1.5, y + 1, 5, 2.2, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = "#f2f4f6"; g.lineWidth = 2; g.lineCap = "round";
    g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - 20); g.stroke();
    var hg = g.createRadialGradient(x - 2.5, y - 24, 1, x, y - 22, 8);
    hg.addColorStop(0, "#ffb3c6"); hg.addColorStop(0.45, "#ff5c86"); hg.addColorStop(1, "#b81d4a");
    g.fillStyle = hg; g.beginPath(); g.arc(x, y - 22, 7.5, 0, Math.PI * 2); g.fill();
    g.strokeStyle = "rgba(20,4,10,0.6)"; g.lineWidth = 1; g.stroke();
    g.restore();
  }
  function drawCrosshair(x, y) {
    g.save();
    g.strokeStyle = "rgba(255,255,255,0.75)"; g.lineWidth = 1.5;
    g.beginPath(); g.arc(x, y, 9, 0, Math.PI * 2);
    g.moveTo(x - 16, y); g.lineTo(x - 5, y); g.moveTo(x + 5, y); g.lineTo(x + 16, y);
    g.moveTo(x, y - 16); g.lineTo(x, y - 5); g.moveTo(x, y + 5); g.lineTo(x, y + 16);
    g.stroke();
    g.fillStyle = "rgba(255,255,255,0.9)"; g.beginPath(); g.arc(x, y, 1.6, 0, Math.PI * 2); g.fill();
    g.restore();
  }
  function drawCity(x, y, name) {
    var pulse = fx() ? 0.5 + 0.5 * Math.sin(pulseT * 3.2) : 0.6;
    g.save();
    var r = 16 + 6 * pulse, gl = g.createRadialGradient(x, y, 0, x, y, r);
    gl.addColorStop(0, "rgba(255,226,150,0.95)"); gl.addColorStop(0.35, "rgba(255,204,102,0.45)"); gl.addColorStop(1, "rgba(255,190,80,0)");
    g.fillStyle = gl; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#fff6dc"; g.beginPath(); g.arc(x, y, 4.2, 0, Math.PI * 2); g.fill();
    g.font = "800 15px Manrope, 'Segoe UI', sans-serif"; g.textBaseline = "middle";
    var w = g.measureText(name).width, right = x + 14 + w < VW - 12, tx = right ? x + 14 : x - 14 - w;
    g.lineWidth = 4; g.strokeStyle = "rgba(2,4,10,0.85)"; g.lineJoin = "round";
    g.strokeText(name, tx, y); g.fillStyle = "#ffe3a3"; g.fillText(name, tx, y);
    g.restore();
  }
  // the arc from the pin to the city, lifted off the ground by how far apart they are
  function drawArc(a, b, upto) {
    if (upto <= 0) return;
    var v = vw(), R = Rz(), th = G.angle(a, b), lift = Math.min(0.32, th * 0.26), N = Math.max(8, Math.ceil(64 * upto));
    var pts = [];
    for (var i = 0; i <= N; i++) {
      var t = upto * i / N, p = G.along(a, b, t), q = G.toView(v, p.lat, p.lon), h = 1 + lift * Math.sin(Math.PI * t);
      var X = q[0] * h, Y = q[1] * h, seen = q[2] > 0 || X * X + Y * Y > 1;
      pts.push({ x: geo.gx + X * R, y: geo.gy - Y * R, seen: seen });
    }
    g.save(); g.lineCap = "round"; g.lineJoin = "round";
    [[7, "rgba(255,204,102,0.18)"], [2.4, "rgba(255,226,160,0.95)"]].forEach(function (s) {
      g.lineWidth = s[0]; g.strokeStyle = s[1]; g.beginPath();
      var on = false;
      pts.forEach(function (p) { if (p.seen) { if (on) g.lineTo(p.x, p.y); else g.moveTo(p.x, p.y); on = true; } else on = false; });
      g.stroke();
    });
    g.restore();
  }
  var drawn = { globe: 0, lines: 0 };
  function draw(moving) {
    moving = moving || 0;
    if (!stars) paintStars();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(stars, 0, 0);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    var R = Rz(), gx = geo.gx, gy = geo.gy;
    // the air: a thin glow round the edge
    var air = g.createRadialGradient(gx, gy, R * 0.96, gx, gy, R * 1.12);
    air.addColorStop(0, "rgba(111,216,255,0.5)"); air.addColorStop(0.3, "rgba(80,170,255,0.18)"); air.addColorStop(1, "rgba(60,120,255,0)");
    g.fillStyle = air; g.beginPath(); g.arc(gx, gy, R * 1.12, 0, Math.PI * 2); g.fill();
    // the globe
    var key = [cam.lon, cam.lat, cam.zoom, VW, VH].join(","), show = null;
    if (mask) {
      if (!moving && sharp.key !== key) begin(sharp, quality(0), key);
      if (!moving && !sharp.done) paintRows(sharp, true, 12);
      if (!moving && sharp.done) show = sharp;
      else {
        // moving, or the sharp painting not done yet: the rough one, for this camera
        if (moving) sharp.key = "";
        else dirty = true;   // (the sharp one's next band, next frame)
        if (rough.key.indexOf(key + "|") !== 0) {
          var qr = quality(moving || 2);
          begin(rough, qr, key + "|" + qr); paintRows(rough, moving < 2, 1e9);
        }
        show = rough;
      }
    }
    if (show && show.box) {
      g.imageSmoothingEnabled = true;
      g.drawImage(show.c, show.box.x, show.box.y, show.box.w, show.box.h);
      drawn.globe++;
    }
    // the lines
    var v = vw(), lw = Math.min(1.8, 0.9 + 0.12 * (cam.zoom - 1)), step = moving === 2 ? 2 : 1;
    inkLines(linePath(GRID, v, R), 1, "150,200,255", 0.08);
    if (setup.borders) inkLines(linePath(BORDERS, v, R, step), lw * 0.8, "214,232,255", 0.32);
    inkLines(linePath(COAST, v, R, step), lw, "150,240,214", 0.6);
    drawn.lines++;
    // the pins
    if (state === "play" && game) {
      var c = game.city();
      if (phase === "aim") {
        if (pin) { var s = screenOf(pin.lat, pin.lon); if (s.visible) drawPin(s.x, s.y); }
        else drawCrosshair(gx, gy);
      } else if (pin && c) {
        drawArc(pin, c, arcT);
        var sc = screenOf(c.lat, c.lon), sp = screenOf(pin.lat, pin.lon);
        if (sp.visible) drawPin(sp.x, sp.y);
        if (sc.visible) drawCity(sc.x, sc.y, c.name);
      }
    }
  }

  // ---- pause, leaving, the loop -----------------------------------------------------------------------------------------------------------
  var P = window.GameShell ? GameShell.pausable({
    canPause: function () { return state === "play"; },
    restart: function () { startGame(); },
    menu: function () { toMenu(); }
  }) : { isPaused: function () { return false; } };
  if (window.GameShell && GameShell.guardLeave) GameShell.guardLeave({
    active: function () { return state === "play" && !!game && (game.no > 0 || game.answered() || !!pin); },
    pausable: P
  });
  var last = 0;
  function loop(now) {
    requestAnimationFrame(loop);
    var dt = Math.max(0, Math.min(0.05, (now - last) / 1000)); last = now;
    var moving = 0;
    if (!P.isPaused()) moving = update(dt);
    if (dirty) { dirty = false; draw(moving); }
  }

  // ---- keys -------------------------------------------------------------------------------------------------------------------------------------
  // The arrows turn the globe while held; + and − zoom a step a press.
  // Space and Enter press Pin it / Next (menuKeys, below).
  document.addEventListener("keydown", function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey || state !== "play" || P.isPaused()) return;
    if (window.GameShell && GameShell.asking && GameShell.asking()) return;
    if (SPIN[e.key]) {
      e.preventDefault();
      if (!e.repeat) { held[e.key] = true; flingV.lon = flingV.lat = 0; anim = null; audio(); }
      return;
    }
    var zin = e.key === "+" || e.key === "=", zout = e.key === "-" || e.key === "_";
    if (zin || zout) {
      e.preventDefault();
      if (!e.repeat) stepZoom(zin ? 1 : -1);
    }
  });
  document.addEventListener("keyup", function (e) { if (SPIN[e.key]) held[e.key] = false; });
  window.addEventListener("blur", function () { held = {}; });
  function stepZoom(dir) {
    var to = clamp(cam.zoom * (dir > 0 ? 1.6 : 1 / 1.6), ZOOM_MIN, ZOOM_MAX);
    flyTo({ lon: cam.lon, lat: cam.lat, zoom: to }, 0.22);
  }

  // ---- the mouse and fingers ------------------------------------------------------------------------------------------------------------------
  // A drag turns the globe (and, let go of moving, it spins on a little with
  // Visual FX on); a click or a tap that doesn't move puts the pin there;
  // two fingers pinch to zoom; the wheel zooms where it points.
  var ptrs = {};
  function nPtrs() { return Object.keys(ptrs).length; }
  cv.addEventListener("pointerdown", function (e) {
    if (state !== "play" || P.isPaused()) return;
    e.preventDefault(); audio();
    ptrs[e.pointerId] = { x: e.clientX, y: e.clientY };
    try { cv.setPointerCapture(e.pointerId); } catch (err) { /* (an old browser) */ }
    anim = null; flingV.lon = flingV.lat = 0;
    if (nPtrs() === 2) {
      var ids = Object.keys(ptrs), a = ptrs[ids[0]], b = ptrs[ids[1]];
      pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, zoom: cam.zoom };
      drag = null;
    } else if (nPtrs() === 1) {
      drag = { x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, moved: false, touch: e.pointerType === "touch", hist: [] };
    }
  });
  cv.addEventListener("pointermove", function (e) {
    var p = ptrs[e.pointerId];
    if (!p || state !== "play" || P.isPaused()) return;
    p.x = e.clientX; p.y = e.clientY;
    if (pinch && nPtrs() >= 2) {
      var ids = Object.keys(ptrs), a = ptrs[ids[0]], b = ptrs[ids[1]];
      zoomAt(pinch.zoom * (Math.hypot(a.x - b.x, a.y - b.y) || 1) / pinch.d, (a.x + b.x) / 2, (a.y + b.y) / 2);
      return;
    }
    if (!drag) return;
    var far = drag.touch ? 10 : 6;
    if (!drag.moved && Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < far) return;
    if (!drag.moved) { drag.moved = true; cv.classList.add("drag"); }
    var R = Rz(), dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    setCam(cam.lon - dx / R, cam.lat + dy / R);
    drag.x = e.clientX; drag.y = e.clientY;
    var now = performance.now();
    drag.hist.push({ t: now, lon: cam.lon, lat: cam.lat });
    while (drag.hist.length > 2 && now - drag.hist[0].t > 90) drag.hist.shift();
  });
  function lift(e) {
    if (!ptrs[e.pointerId]) return;
    delete ptrs[e.pointerId];
    if (pinch) { if (nPtrs() < 2) pinch = null; drag = null; return; }
    if (!drag) return;
    var d = drag; drag = null; cv.classList.remove("drag");
    if (e.type === "pointercancel") return;
    if (!d.moved) {
      if (phase === "aim" && state === "play" && !P.isPaused()) {
        var at = geoAt(e.clientX, e.clientY);
        if (at) { pin = at; sfxPin(); dirty = true; }
      }
      return;
    }
    // a fling: spin on, slowing (Visual FX on only)
    var h = d.hist;
    if (fx() && h.length >= 2) {
      var a = h[0], b = h[h.length - 1], dt = (b.t - a.t) / 1000;
      if (dt > 0.01 && performance.now() - b.t < 60) {
        flingV.lon = G.wrapLon((b.lon - a.lon) * R2D) * D2R / dt;
        flingV.lat = (b.lat - a.lat) / dt;
      }
    }
  }
  cv.addEventListener("pointerup", lift); cv.addEventListener("pointercancel", lift);
  cv.addEventListener("wheel", function (e) {
    if (state !== "play" || P.isPaused()) return;
    e.preventDefault();
    anim = null; flingV.lon = flingV.lat = 0;
    var dy = e.deltaMode === 1 ? e.deltaY * 30 : e.deltaMode === 2 ? e.deltaY * 600 : e.deltaY;
    zoomAt(cam.zoom * Math.exp(-dy * 0.0016), e.clientX, e.clientY);
  }, { passive: false });

  // ---- the menu and the end card ------------------------------------------------------------------------------------------------------------------
  function paintMenu() {
    document.querySelectorAll("#pick-level button").forEach(function (bt) {
      var yes = bt.dataset.v === setup.level;
      bt.classList.toggle("on", yes); bt.setAttribute("aria-checked", yes ? "true" : "false");
    });
    $("note").textContent = G.LEVELS[setup.level].about;
    var ob = $("opt-borders");
    ob.classList.toggle("on", setup.borders); ob.setAttribute("aria-pressed", setup.borders ? "true" : "false");
    $("borders-state").textContent = setup.borders ? "on" : "off";
    var b = best(), v = b ? b.get() : 0, where = G.LEVELS[setup.level].name + (setup.borders ? "" : ", no borders");
    $("rec").textContent = v ? "Best on " + where + ": " + fmt(v) + " of 10,000" : "No games on " + where + " yet";
    dirty = true;
  }
  function toMenu() {
    state = "menu"; game = null; pin = null; lastResult = null; anim = null; held = {}; ptrs = {}; drag = null; pinch = null;
    flingV.lon = flingV.lat = 0;
    setCam(cam.lon, cam.lat, 1);
    $("over").hidden = true; $("ask").hidden = true; $("dock").hidden = true; $("zoom").hidden = true; $("menu").hidden = false;
    paintMenu(); hud();
  }
  document.querySelectorAll("#pick-level button").forEach(function (bt) {
    bt.addEventListener("click", function () { setup.level = bt.dataset.v; keep(); paintMenu(); });
    bt.addEventListener("mousedown", function (e) { e.preventDefault(); });   // (no focus: Enter stays Start)
  });
  $("opt-borders").addEventListener("click", function () { setup.borders = !setup.borders; keep(); paintMenu(); });
  $("opt-borders").addEventListener("mousedown", function (e) { e.preventDefault(); });
  $("play").addEventListener("click", startGame);
  $("again").addEventListener("click", startGame);
  $("to-menu").addEventListener("click", toMenu);
  $("confirm").addEventListener("click", confirmGuess);
  $("next").addEventListener("click", nextCity);
  $("zoom-in").addEventListener("click", function () { stepZoom(1); });
  $("zoom-out").addEventListener("click", function () { stepZoom(-1); });
  ["confirm", "next", "zoom-in", "zoom-out"].forEach(function (id) {
    $(id).addEventListener("mousedown", function (e) { e.preventDefault(); });   // (no focus: Space and Enter stay the game's)
  });
  // the zoom buttons wear their keys (the keys themselves are handled above)
  $("zoom-in").setAttribute("data-gs-key", "+"); $("zoom-in").setAttribute("aria-keyshortcuts", "+");
  $("zoom-out").setAttribute("data-gs-key", "−"); $("zoom-out").setAttribute("aria-keyshortcuts", "-");
  if (window.GameShell && GameShell.menuKeys) {
    GameShell.menuKeys({
      active: function () { return state === "menu"; },
      groups: [{ sel: "#pick-level button", keys: ["e", "n", "h"] }, { sel: "#opt-borders", keys: ["b"] }],
      start: "#play", space: true
    });
    // (each a moment after the last step, so a key pressed twice can't pin
    // the next city's crosshair unaimed, or skip past an answer unseen)
    GameShell.menuKeys({ active: function () { return state === "play" && phase === "aim" && !P.isPaused() && performance.now() - stepAt > STEP_WAIT; }, groups: [], start: "#confirm", space: true });
    GameShell.menuKeys({ active: function () { return state === "play" && phase === "reveal" && !P.isPaused() && performance.now() - stepAt > STEP_WAIT; }, groups: [], start: "#next", space: true });
    GameShell.menuKeys({ active: function () { return state === "over" && performance.now() - overAt > OVER_WAIT; },
      groups: [{ sel: "#to-menu", keys: ["backspace"] }], start: "#again", space: true });
  }

  layout();
  window.addEventListener("resize", layout);
  // (the corner buttons may come in after this script: the strip's place measured again)
  document.addEventListener("DOMContentLoaded", layout);
  window.addEventListener("load", layout);
  buildMask();
  toMenu();
  // (the city's name is drawn on the canvas: once the face is in, draw again)
  // (and the strip refitted once its face is in; the names' accents, Chișinău's
  // ș and ă among them, are in the faces' extended sets, asked for by name)
  if (document.fonts && document.fonts.load) {
    document.fonts.load("800 15px Manrope", "Chișinău São Tomé Ōsaka").then(function () { dirty = true; }, function () {});
    document.fonts.load("700 22px Unbounded", "Chișinău São Tomé").then(fitAsk, function () {});
  }
  requestAnimationFrame(function (tt) { last = tt; requestAnimationFrame(loop); });

  // ---- for the tests -------------------------------------------------------------------------------------------------------------------------------------------
  window.PinCity = {
    state: function () { return state; },
    phase: function () { return phase; },
    setup: function () { return JSON.parse(JSON.stringify(setup)); },
    seed: function (s) { seedNext = s; },
    silent: function (on) { silent = !!on; },
    start: function (o) {
      o = o || {};
      if (o.level) setup.level = o.level;
      if (typeof o.borders === "boolean") setup.borders = o.borders;
      if (o.seed != null) seedNext = o.seed;
      startGame(); anim = null;
    },
    city: function () { var c = game && game.city(); return c ? { name: c.name, country: c.country, lat: c.lat, lon: c.lon } : null; },
    cities: function () { return game ? game.cities.map(function (c) { return c.name + ", " + c.country; }) : null; },
    round: function () { return game ? { no: game.no, of: game.cities.length, total: game.total, answered: game.answered(), over: game.over } : null; },
    pin: function () { return pin ? { lat: pin.lat, lon: pin.lon } : null; },
    pinAt: function (lat, lon) { if (state === "play" && phase === "aim") { pin = { lat: lat, lon: lon }; dirty = true; } return !!pin; },
    confirm: function () { return confirmGuess(); },
    next: function () { nextCity(); },
    result: function () { return lastResult ? JSON.parse(JSON.stringify(lastResult)) : null; },
    guesses: function () { return game ? JSON.parse(JSON.stringify(game.guesses)) : null; },
    total: function () { return game ? game.total : 0; },
    // the camera: where the globe is turned (degrees), how close, and where it sits on the screen
    view: function () { return { lon: cam.lon * R2D, lat: cam.lat * R2D, zoom: cam.zoom, gx: geo.gx, gy: geo.gy, R0: geo.R0, R: Rz(), top: TOP, bottom: BOTTOM, W: VW, H: VH, moving: !!anim || keysHeld() || !!flingV.lon || !!flingV.lat }; },
    look: function (lat, lon, zoom) { anim = null; flingV.lon = flingV.lat = 0; setCam(lon * D2R, lat * D2R, zoom == null ? cam.zoom : zoom); },
    settle: function () { if (anim) { anim.t = anim.dur; update(0); } flingV.lon = flingV.lat = 0; arcT = phase === "reveal" ? 1 : arcT; dirty = true; },
    geoAt: function (x, y) { return geoAt(x, y); },
    screenOf: function (lat, lon) { return screenOf(lat, lon); },
    render: function (q, rgh) { begin(sharp, q || quality(0), "test"); paintRows(sharp, !rgh, 1e9); sharp.key = ""; dirty = true; return lastRenderMs; },
    perf: function () { return { ms: lastRenderMs, renders: renders, mask: MW + "x" + MH, pxPerMs: pxPerMs, q: [quality(0), quality(1), quality(2)], sharp: sharp.done && sharp.key !== "" }; },
    drawn: function () { return { globe: drawn.globe, lines: drawn.lines }; },
    frame: function () { draw(0); },
    arc: function () { return arcT; },
    // the strip asking for any name, fitted as a city's would be
    ask: function (name, country) { $("ask-name").textContent = name; askCountry = country; fitAsk(); },
    toMenu: function () { toMenu(); }
  };
})();
