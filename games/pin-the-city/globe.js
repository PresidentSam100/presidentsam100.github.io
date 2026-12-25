/* =====================================================================
   Pin the City: the rules and the globe's maths, kept apart from the page
   so the tests can run them in Node. Nothing here touches the DOM.

   The globe is drawn orthographically, as Earth looks from far out in
   space. A view is the point at the middle of the disc (lon0, lat0, in
   radians); a point on Earth turns into view space as
     X  to the right, Y  up the screen, Z  towards the viewer,
   on a globe of radius 1, and it can be seen when Z > 0.
   ===================================================================== */
(function (root) {
  "use strict";
  var D2R = Math.PI / 180, R2D = 180 / Math.PI;
  var EARTH_KM = 6371.0088, KM_PER_MI = 1.609344;
  var ROUNDS = 10;

  // ---- the view --------------------------------------------------------------------------------
  function view(lon0, lat0) {
    return { lon0: lon0, lat0: lat0, sl: Math.sin(lon0), cl: Math.cos(lon0), sp: Math.sin(lat0), cp: Math.cos(lat0) };
  }
  // a point (degrees) in view space: [X, Y, Z]
  function toView(v, lat, lon) {
    var la = lat * D2R, lo = lon * D2R, c = Math.cos(la);
    var x = c * Math.cos(lo), y = c * Math.sin(lo), z = Math.sin(la);
    var x1 = x * v.cl + y * v.sl, y1 = -x * v.sl + y * v.cl;
    return [y1, -x1 * v.sp + z * v.cp, x1 * v.cp + z * v.sp];
  }
  // the point (degrees) under view-space X, Y on the front of the globe, or
  // null off its edge
  function fromView(v, X, Y) {
    var r2 = X * X + Y * Y;
    if (r2 > 1) return null;
    var Z = Math.sqrt(1 - r2);
    var z1 = Z * v.sp + Y * v.cp, x1 = Z * v.cp - Y * v.sp;
    return { lat: Math.asin(Math.max(-1, Math.min(1, z1))) * R2D, lon: wrapLon((v.lon0 + Math.atan2(X, x1)) * R2D) };
  }
  function wrapLon(d) { d = ((d + 180) % 360 + 360) % 360 - 180; return d === -180 ? 180 : d; }

  // ---- distances and points --------------------------------------------------------------------------
  // the great-circle distance between two points (degrees), in km
  function km(lat1, lon1, lat2, lon2) {
    var a = lat1 * D2R, b = lat2 * D2R, dl = (lon2 - lon1) * D2R;
    var h = Math.sin((b - a) / 2), w = Math.sin(dl / 2);
    var s = h * h + Math.cos(a) * Math.cos(b) * w * w;
    return 2 * EARTH_KM * Math.asin(Math.min(1, Math.sqrt(s)));
  }
  // up to 1000 points a city: all of them within 25 km, then fewer the
  // further off (about 650 at 500 km, 400 at 1,000, 170 at 2,000)
  var BULLSEYE = 25, FALLOFF = 1100;
  function points(d) {
    if (!(d >= 0)) return 0;
    return d <= BULLSEYE ? 1000 : Math.round(1000 * Math.exp(-(d - BULLSEYE) / FALLOFF));
  }
  // the point (degrees) a fraction t of the way along the great circle from a to b
  function along(a, b, t) {
    var p = unit(a.lat, a.lon), q = unit(b.lat, b.lon);
    var dot = Math.max(-1, Math.min(1, p[0] * q[0] + p[1] * q[1] + p[2] * q[2])), om = Math.acos(dot);
    if (om < 1e-9) return { lat: a.lat, lon: a.lon };
    var s = Math.sin(om), ka = Math.sin((1 - t) * om) / s, kb = Math.sin(t * om) / s;
    var x = ka * p[0] + kb * q[0], y = ka * p[1] + kb * q[1], z = ka * p[2] + kb * q[2];
    return { lat: Math.atan2(z, Math.sqrt(x * x + y * y)) * R2D, lon: Math.atan2(y, x) * R2D };
  }
  function unit(lat, lon) {
    var la = lat * D2R, lo = lon * D2R, c = Math.cos(la);
    return [c * Math.cos(lo), c * Math.sin(lo), Math.sin(la)];
  }
  // the angle (radians) between two points, seen from Earth's middle
  function angle(a, b) { return km(a.lat, a.lon, b.lat, b.lon) / EARTH_KM; }

  // ---- the cities a game asks for ---------------------------------------------------------------------
  // A place: [name, country, lat, lon, tier, capital]. A game's ten cities
  // climb from famous capitals to big cities, the level saying how far:
  // C1 C2 C3 are capitals of tier 1 (famous), 2 (known) and 3 (deep cuts);
  // B2 B3 the big cities that aren't capitals, well known and less so.
  var LEVELS = {
    easy: { name: "Easy", slots: ["C1", "C1", "C1", "C1", "C1", "C1", "C1", "B2", "B2", "B2"],
      about: "Famous capitals, then a few of the world's best-known big cities." },
    normal: { name: "Normal", slots: ["C1", "C1", "C1", "C2", "C2", "C2", "C2", "B2", "B2", "B2"],
      about: "Famous capitals, then less famous ones, then big cities." },
    hard: { name: "Hard", slots: ["C1", "C2", "C2", "C3", "C3", "C3", "C3", "B2", "B3", "B3"],
      about: "Capitals all the way to the deep cuts, then big cities few could place." }
  };
  function bucketOf(p) { return (p[5] ? "C" : "B") + p[4]; }
  // a small seeded random source (mulberry32), so a seed replays a game
  function rng(seed) {
    var a = (seed >>> 0) || 1;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function pick(places, level, seed) {
    var L = LEVELS[level] || LEVELS.easy, rnd = rng(seed), used = {}, out = [];
    var byBucket = {};
    places.forEach(function (p, i) { var b = bucketOf(p); (byBucket[b] = byBucket[b] || []).push(i); });
    L.slots.forEach(function (b) {
      var list = (byBucket[b] || []).filter(function (i) { return !used[i]; });
      if (!list.length) list = places.map(function (p, i) { return i; }).filter(function (i) { return !used[i]; });
      var i = list[Math.floor(rnd() * list.length)];
      used[i] = 1;
      var p = places[i];
      out.push({ name: p[0], country: p[1], lat: p[2], lon: p[3], tier: p[4], capital: !!p[5] });
    });
    return out;
  }

  // ---- a game: ten cities, a guess at each ----------------------------------------------------------------------
  function Game(places, level, seed) {
    this.level = LEVELS[level] ? level : "easy";
    this.cities = pick(places, this.level, seed);
    this.no = 0;                   // the city being asked for (0 to 9)
    this.guesses = [];             // { lat, lon, km, points } for each city answered
    this.total = 0;
    this.over = false;
  }
  Game.prototype.city = function () { return this.cities[this.no] || null; };
  Game.prototype.answered = function () { return this.guesses.length > this.no; };
  // the guess at the city being asked for: what it scored
  Game.prototype.guess = function (lat, lon) {
    if (this.over || this.answered()) return null;
    var c = this.city(), d = km(lat, lon, c.lat, c.lon), pts = points(d);
    var g = { lat: lat, lon: lon, km: d, points: pts };
    this.guesses.push(g);
    this.total += pts;
    return g;
  };
  // on to the next city, or the end; true while there are cities left
  Game.prototype.next = function () {
    if (!this.answered()) return !this.over;
    if (this.no + 1 >= this.cities.length) { this.over = true; return false; }
    this.no++;
    return true;
  };

  var api = {
    D2R: D2R, R2D: R2D, EARTH_KM: EARTH_KM, KM_PER_MI: KM_PER_MI, ROUNDS: ROUNDS, LEVELS: LEVELS,
    BULLSEYE: BULLSEYE, FALLOFF: FALLOFF,
    view: view, toView: toView, fromView: fromView, wrapLon: wrapLon,
    km: km, points: points, along: along, unit: unit, angle: angle,
    bucketOf: bucketOf, rng: rng, pick: pick, Game: Game
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.PinGlobe = api;
})(typeof window !== "undefined" ? window : this);
