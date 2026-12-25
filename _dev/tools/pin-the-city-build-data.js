#!/usr/bin/env node
/* =====================================================================
   Pin the City: builds games/pin-the-city/places.js (the cities) and
   games/pin-the-city/land.js (the land and the big lakes) from Natural
   Earth (public domain, naturalearthdata.com) and Passport's atlas.

     node tools/pin-the-city-build-data.js --from DIR [--check]

   DIR holds four files from the natural-earth-vector repository
   (https://github.com/nvkelso/natural-earth-vector, folder geojson/):
     ne_50m_populated_places_simple.geojson
     ne_50m_land.geojson
     ne_50m_lakes.geojson
     ne_50m_admin_0_boundary_lines_land.geojson
   --check builds and compares with the files in games/ without writing.

   The cities: every country in Passport's atlas (games/passport/data.js)
   by its capital as Passport names it (games/passport/capitals.js, the
   first name), placed where Natural Earth has that capital, with
   Passport's tier (1 famous, 2 known, 3 deep cuts); then the biggest
   cities that aren't capitals, by Natural Earth's population, at most
   PER_COUNTRY a country: the first BIG_2 of them tier 2, the rest (up to
   BIG_ALL) tier 3.

   A capital Natural Earth's 50m places leave out is placed from PLACED;
   a big city goes by the name in RENAME where Natural Earth spells it in a
   way few players would know (or that two places share).

   The land: Natural Earth's land, simplified (Douglas-Peucker, SIMPLIFY
   degrees) and its specks dropped, and the lakes of LAKE_MIN square
   degrees or more, and the borders between countries on land (lines, not
   rings); each in steps of 1 / Q of a degree, the first point whole and the
   rest as steps from the one before.
   ===================================================================== */
"use strict";
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const ROOT = path.resolve(__dirname, "..", "..");
const OUT = path.join(ROOT, "games", "pin-the-city");
const PER_COUNTRY = 5, BIG_2 = 40, BIG_ALL = 120;
const SIMPLIFY = 0.035, SPECK = 0.03, LAKE_MIN = 1.2, Q = 50;
// capitals missing from Natural Earth's 50m places: [latitude, longitude]
const PLACED = { nr: [-0.547, 166.921] };   // Yaren, Nauru
const RENAME = {
  "St. Petersburg": "Saint Petersburg", Banghazi: "Benghazi", Makkah: "Mecca",
  "Ōsaka": "Osaka", "İzmir": "Izmir",
  "Santa Cruz": "Santa Cruz de la Sierra",   // (Bolivia's)
  Santiago: "Santiago de los Caballeros",    // (the Dominican Republic's: Chile's is a capital)
};
const tidy = (s) => String(s).replace(/\s+/g, " ").trim();

const args = process.argv.slice(2);
const from = args[args.indexOf("--from") + 1];
const check = args.includes("--check");
if (!from || args.indexOf("--from") < 0) { console.error("usage: node tools/pin-the-city-build-data.js --from DIR [--check]"); process.exit(2); }
const read = (f) => JSON.parse(fs.readFileSync(path.join(from, f), "utf8"));

// ---- Passport's atlas and capitals, run as the page runs them
const win = {};
const sandbox = { window: win };
vm.createContext(sandbox);
for (const f of ["data.js", "judge.js", "capitals.js"]) vm.runInContext(fs.readFileSync(path.join(ROOT, "games", "passport", f), "utf8"), sandbox);
const ATLAS = win.FlagData;
// the capitals' names: capitals.js keeps them in a closure, so read them off its table
const capSrc = fs.readFileSync(path.join(ROOT, "games", "passport", "capitals.js"), "utf8");
const CAP = {};
for (const m of capSrc.matchAll(/\b([a-z]{2}): \[((?:"[^"]*"(?:, )?)+)\]/g)) CAP[m[1]] = JSON.parse("[" + m[2] + "]");

const fold = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

// ---- the cities
const places = read("ne_50m_populated_places_simple.geojson").features.map((f) => f.properties);
// (Natural Earth leaves a few countries' codes out: Kosovo's, for one)
const NE_CODE = { Kosovo: "xk" };
const codeOf = (p) => { const c = String(p.iso_a2 || "").toLowerCase(); return /^[a-z]{2}$/.test(c) ? c : NE_CODE[p.adm0name] || NE_CODE[p.sov0name] || null; };
const atlasBy = {};
ATLAS.forEach((r) => { atlasBy[r[0]] = r; });
const out = [], missing = [], used = new Set(), loose = [];
for (const r of ATLAS) {
  const iso = r[0], names = CAP[iso];
  if (!names) { missing.push(iso + " (no capital in Passport)"); continue; }
  const want = names.map(fold);
  const mine = places.filter((p) => codeOf(p) === iso);
  let hit = mine.find((p) => want.includes(fold(p.name)) || want.includes(fold(p.nameascii)) || want.includes(fold(p.namealt)) || want.includes(fold(p.ls_name)));
  if (!hit) { hit = mine.find((p) => p.adm0cap === 1); if (hit) loose.push(names[0] + " = " + hit.name); }
  if (!hit) { hit = places.find((p) => want[0] === fold(p.name) || want[0] === fold(p.nameascii)); if (hit) loose.push(names[0] + " = " + hit.name + " (" + hit.adm0name + ")"); }
  if (!hit && PLACED[iso]) { out.push([names[0], r[1], PLACED[iso][0], PLACED[iso][1], r[4], 1]); continue; }
  if (!hit) { missing.push(iso + " " + names[0]); continue; }
  used.add(hit.ne_id);
  out.push([names[0], r[1], +hit.latitude.toFixed(3), +hit.longitude.toFixed(3), r[4], 1]);
}
const perCountry = {};
const big = places
  .filter((p) => !used.has(p.ne_id) && p.adm0cap !== 1 && atlasBy[codeOf(p)] && p.pop_max > 0)
  .sort((a, b) => b.pop_max - a.pop_max)
  .filter((p) => { const c = codeOf(p); perCountry[c] = (perCountry[c] || 0) + 1; return perCountry[c] <= PER_COUNTRY; })
  .slice(0, BIG_ALL);
big.forEach((p, i) => out.push([RENAME[tidy(p.name)] || tidy(p.name), atlasBy[codeOf(p)][1], +p.latitude.toFixed(3), +p.longitude.toFixed(3), i < BIG_2 ? 2 : 3, 0]));

// ---- the land and the lakes
function area(ring) { let a = 0; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) a += (ring[j][0] + ring[i][0]) * (ring[j][1] - ring[i][1]); return Math.abs(a / 2); }
function simplify(pts, tol) {
  if (pts.length < 4) return pts;
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    let far = -1, fd = tol;
    const [ax, ay] = pts[a], [bx, by] = pts[b], dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy) || 1e-12;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs((pts[i][0] - ax) * dy - (pts[i][1] - ay) * dx) / L;
      if (d > fd) { fd = d; far = i; }
    }
    if (far >= 0) { keep[far] = 1; stack.push([a, far], [far, b]); }
  }
  return pts.filter((p, i) => keep[i]);
}
function encode(s) {
  const enc = [];
  let px = 0, py = 0;
  s.forEach((pt, i) => {
    const x = Math.round(pt[0] * Q), y = Math.round(pt[1] * Q);
    if (i && x === px && y === py) return;
    enc.push(i ? x - px : x, i ? y - py : y);
    px = x; py = y;
  });
  return enc;
}
function rings(fc, minArea) {
  const res = [];
  for (const f of fc.features) {
    const g = f.geometry, polys = g.type === "Polygon" ? [g.coordinates] : g.type === "MultiPolygon" ? g.coordinates : [];
    for (const poly of polys) for (const ring of poly) {
      if (area(ring) < minArea) continue;
      // (split in two at its middle, so a closed ring keeps its far side)
      const half = Math.floor(ring.length / 2);
      const s = simplify(ring.slice(0, half + 1), SIMPLIFY).concat(simplify(ring.slice(half), SIMPLIFY).slice(1));
      const e = s.length >= 4 ? encode(s) : [];
      if (e.length >= 8) res.push(e);
    }
  }
  return res;
}
function lines(fc) {
  const res = [];
  for (const f of fc.features) {
    const g = f.geometry, parts = g.type === "LineString" ? [g.coordinates] : g.type === "MultiLineString" ? g.coordinates : [];
    // (a border shorter than a step of the grid comes out a single point: left out)
    for (const line of parts) { const e = encode(simplify(line, SIMPLIFY)); if (e.length >= 4) res.push(e); }
  }
  return res;
}
const land = rings(read("ne_50m_land.geojson"), SPECK);
const lakes = rings(read("ne_50m_lakes.geojson"), LAKE_MIN);
const borders = lines(read("ne_50m_admin_0_boundary_lines_land.geojson"));

// ---- write
const HEAD = "/* Built by _dev/tools/pin-the-city-build-data.js from Natural Earth (public domain) and Passport's atlas: rebuild, don't edit. */\n";
const placesJs = HEAD +
  "/* [name, country, latitude, longitude, tier (1 famous, 2 known, 3 deep cuts), capital (1) or not (0)] */\n" +
  "(function (root) {\n  var P = [\n" + out.map((r) => "    " + JSON.stringify(r)).join(",\n") + "\n  ];\n" +
  "  if (typeof module !== \"undefined\" && module.exports) module.exports = P; else root.PinPlaces = P;\n})(typeof window !== \"undefined\" ? window : this);\n";
const landJs = HEAD +
  "/* Rings (land, lakes) and lines (borders) in steps of 1/" + Q + " of a degree: [lon, lat] for the first point, then each point as the step from the one before. */\n" +
  "(function (root) {\n  var L = { q: " + Q + ",\n    land: " + JSON.stringify(land) + ",\n    lakes: " + JSON.stringify(lakes) + ",\n    borders: " + JSON.stringify(borders) + "\n  };\n" +
  "  if (typeof module !== \"undefined\" && module.exports) module.exports = L; else root.PinLand = L;\n})(typeof window !== \"undefined\" ? window : this);\n";

const caps = out.filter((r) => r[5]).length;
console.log("capitals " + caps + " of " + ATLAS.length + ", big cities " + big.length + ", land rings " + land.length + " (" + land.reduce((n, r) => n + r.length / 2, 0) + " points), lakes " + lakes.length + ", borders " + borders.length + " (" + borders.reduce((n, r) => n + r.length / 2, 0) + " points)");
if (loose.length) console.log("placed by Natural Earth's capital mark, not by name: " + loose.join(", "));
if (missing.length) console.log("not placed: " + missing.join(", "));
const files = [["places.js", placesJs], ["land.js", landJs]];
if (check) {
  let same = true;
  for (const [f, s] of files) { const cur = fs.existsSync(path.join(OUT, f)) ? fs.readFileSync(path.join(OUT, f), "utf8") : ""; if (cur !== s) { same = false; console.log(f + ": differs"); } }
  console.log(same ? "up to date" : "out of date");
  process.exit(same && !missing.length ? 0 : 1);
}
fs.mkdirSync(OUT, { recursive: true });
for (const [f, s] of files) { fs.writeFileSync(path.join(OUT, f), s); console.log("wrote games/pin-the-city/" + f + " (" + Math.round(s.length / 1024) + " KB)"); }
