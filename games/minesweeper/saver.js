// The desktop's screensaver, left running behind the windows (styles.css
// .saver): two figures of thin lines, a five-sided one in the windows' white
// and a four-sided one in the title bars' blue, each drifting slowly over the
// whole teal desktop on a long loop and changing shape as it goes (every
// corner wheels round the figure's middle, reaching in and out at its own
// pace), with four faint echoes of where it was a moment before trailing
// behind it. Its own figures and motion, in the spirit of the line
// screensavers of the day.
//
// It is all CSS animation, so the browser moves it off the page's own thread
// and a pause or FX turned off holds it where it is (styles.css): each
// figure is a "mover" carrying its middle round the desktop (in window
// units, so the window can change size under it), holding its edges, each a
// line from one corner to the next, turned and stretched to reach. Their
// keyframes are worked out here, a second apart round a three-minute loop
// that brings everything back where it began. An echo is the same figure
// run 1.4 s behind, fainter. A figure's corners reach out 100 to 200 px from
// its middle, scaled to the window (--k): at most a quarter of its shorter
// side, and 220 px.
(function () {
  "use strict";
  var layer = document.getElementById("saver");
  if (!layer) return;
  var LOOP = 180, STEP = 1, ECHOES = 4, GAP = 1.4, START = 40, R = 200, TAU = Math.PI * 2, W = TAU / LOOP;
  // each figure: corners, colour, the head's strength; its middle's loop
  // (rounds across and down in a loop, phase); its turns in a loop; each
  // corner's wheel to and fro and its reach in and out (rounds, phase)
  var FIGS = [
    { n: 5, rgb: "255,255,255", a: 0.36, mx: [1, 0.4], my: [2, 2.1], spin: 3,
      wob: [[9, 0.2], [7, 1.9], [11, 3.3], [8, 4.4], [6, 5.6]], reach: [[6, 0.7], [10, 2.6], [5, 1.2], [9, 4.1], [7, 3.0]] },
    { n: 4, rgb: "16,132,208", a: 0.5, mx: [1, 3.4], my: [1, 0.9], spin: -3,
      wob: [[8, 1.1], [10, 2.7], [6, 0.4], [9, 5.0]], reach: [[6, 2.2], [8, 0.3], [10, 3.7], [7, 1.6]] }
  ];
  function pct(t) { return +(100 * t / LOOP).toFixed(3) + "%"; }
  // a corner of figure f at time t, from its middle, in figure pixels
  function corner(f, k, t) {
    var th = (k / f.n) * TAU + t * W * f.spin + 0.35 * Math.sin(t * W * f.wob[k][0] + f.wob[k][1]);
    var r = R * (0.75 + 0.25 * Math.sin(t * W * f.reach[k][0] + f.reach[k][1]));
    return [Math.cos(th) * r, Math.sin(th) * r];
  }
  var css = "";
  FIGS.forEach(function (f, fi) {
    // the middle's loop, in window units, a keyframe every 3 s
    var mid = [];
    for (var t = 0; t <= LOOP; t += 3) {
      mid.push(pct(t) + "{translate:" + (50 + 38 * Math.sin(t * W * f.mx[0] + f.mx[1])).toFixed(2) + "vw " + (50 + 36 * Math.sin(t * W * f.my[0] + f.my[1])).toFixed(2) + "vh}");
    }
    css += "@keyframes ms-saver-" + fi + "{" + mid.join("") + "}\n";
    // each edge: from corner k to the next, the way it points kept from
    // turning back a whole round between keyframes
    for (var k = 0; k < f.n; k++) {
      var fr = [], was = null;
      for (var s = 0; s <= LOOP; s += STEP) {
        var A = corner(f, k, s), B = corner(f, (k + 1) % f.n, s);
        var a = Math.atan2(B[1] - A[1], B[0] - A[0]) * 180 / Math.PI;
        if (was !== null) { while (a - was > 180) a -= 360; while (a - was < -180) a += 360; }
        was = a;
        fr.push(pct(s) + "{transform:translate(" + A[0].toFixed(1) + "px," + A[1].toFixed(1) + "px) rotate(" + a.toFixed(2) + "deg) scaleX(" + (Math.hypot(B[0] - A[0], B[1] - A[1]) / 100).toFixed(4) + ")}");
      }
      css += "@keyframes ms-saver-" + fi + "-" + k + "{" + fr.join("") + "}\n";
    }
  });
  var sheet = document.createElement("style");
  sheet.id = "saver-frames";
  sheet.textContent = css;
  document.head.appendChild(sheet);

  // the figures, echoes first (the head drawn last, on top)
  var frag = document.createDocumentFragment();
  FIGS.forEach(function (f, fi) {
    for (var e = ECHOES; e >= 0; e--) {
      var d = (-START + e * GAP).toFixed(1) + "s", mover = document.createElement("b");
      mover.style.setProperty("--n", "ms-saver-" + fi);
      mover.style.setProperty("--d", d);
      mover.style.setProperty("--c", "rgba(" + f.rgb + "," + (f.a * (1 - e / (ECHOES + 1)) * (e ? 0.7 : 1)).toFixed(3) + ")");
      for (var k = 0; k < f.n; k++) {
        var edge = document.createElement("i");
        edge.style.setProperty("--n", "ms-saver-" + fi + "-" + k);
        mover.appendChild(edge);
      }
      frag.appendChild(mover);
    }
  });
  layer.appendChild(frag);

  function fit() {
    var w = document.documentElement.clientWidth, h = window.innerHeight;
    layer.style.setProperty("--k", (Math.min(220, Math.min(w, h) * 0.24) / R).toFixed(3));
  }
  fit();
  window.addEventListener("resize", fit);
})();
