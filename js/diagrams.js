/* Study Desk — diagrams drawn from a small JSON spec, as SVG.
   Geometry: triangle, circle (chords, radii, tangents, secants), parallel lines
   and a transversal, polygons. Calculus: graphs with secant and tangent lines,
   Riemann rectangles, and the area between two curves.
   The AI only describes the figure; the geometry is computed here. */
"use strict";

var Diagram = (function () {
  var NS = "http://www.w3.org/2000/svg";
  function N(tag, at, txt) {
    var n = document.createElementNS(NS, tag);
    Object.keys(at || {}).forEach(function (k) { n.setAttribute(k, at[k]); });
    if (txt != null) n.textContent = String(txt);
    return n;
  }
  function svg(w, h, title) {
    var s = N("svg", { viewBox: "0 0 " + w + " " + h, width: w, height: h, "class": "diagram", role: "img" });
    s.appendChild(N("title", null, title || "Diagram"));
    return s;
  }
  var INK = "stroke:currentColor;fill:none;stroke-width:1.6;stroke-linejoin:round;stroke-linecap:round";
  var ACC = "stroke:var(--green);fill:none;stroke-width:1.8";
  function line(s, a, b, st) { s.appendChild(N("line", { x1: a[0].toFixed(1), y1: a[1].toFixed(1), x2: b[0].toFixed(1), y2: b[1].toFixed(1), style: st || INK })); }
  function label(s, p, t, dx, dy, anchor) { if (t == null || t === "") return; s.appendChild(N("text", { x: (p[0] + (dx || 0)).toFixed(1), y: (p[1] + (dy || 0)).toFixed(1), "text-anchor": anchor || "middle", "dominant-baseline": "middle" }, t)); }
  function dot(s, p) { s.appendChild(N("circle", { cx: p[0].toFixed(1), cy: p[1].toFixed(1), r: 2.6, style: "fill:currentColor" })); }
  function away(p, c, d) { var vx = p[0] - c[0], vy = p[1] - c[1], L = Math.hypot(vx, vy) || 1; return [p[0] + vx / L * d, p[1] + vy / L * d]; }
  function mid(a, b) { return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; }
  function num(v, d) { v = Number(v); return isFinite(v) ? v : d; }
  /* round a bound up to 1, 2, 2.5 or 5 times a power of ten */
  function nice(v) { if (!(v > 0)) return 1; var p = Math.pow(10, Math.floor(Math.log10(v))), f = v / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p; }
  function note(s, w, h) { s.appendChild(N("text", { x: w - 6, y: h - 6, "text-anchor": "end", style: "font-size:10px;fill:var(--faint)" }, "not drawn to scale")); }

  /* Fit points into a box with padding, flipping y so up is up. */
  function fit(pts, w, h, pad) {
    var xs = pts.map(function (p) { return p[0]; }), ys = pts.map(function (p) { return p[1]; });
    var x0 = Math.min.apply(null, xs), x1 = Math.max.apply(null, xs), y0 = Math.min.apply(null, ys), y1 = Math.max.apply(null, ys);
    var k = Math.min((w - 2 * pad) / ((x1 - x0) || 1), (h - 2 * pad) / ((y1 - y0) || 1));
    var ox = (w - (x1 - x0) * k) / 2, oy = (h - (y1 - y0) * k) / 2;
    return function (p) { return [ox + (p[0] - x0) * k, h - (oy + (p[1] - y0) * k)]; };
  }

  /* ── triangle: sides {a: BC, b: CA, c: AB} as numbers; labels and marks as text ── */
  function triangle(d) {
    var a = num(d.a, 0), b = num(d.b, 0), c = num(d.c, 0), pts;
    if (Array.isArray(d.points) && d.points.length === 3) pts = d.points.map(function (p) { return [num(p[0], 0), num(p[1], 0)]; });
    else {
      if (!(a > 0 && b > 0 && c > 0 && a + b > c && a + c > b && b + c > a)) { if (d.right) { a = 4; b = 3; c = 5; if (d.right === "A") { a = 5; b = 4; c = 3; } if (d.right === "B") { a = 3; b = 5; c = 4; } } else { a = 6; b = 5; c = 4.5; } }
      var cosB = (a * a + c * c - b * b) / (2 * a * c), sinB = Math.sqrt(Math.max(0, 1 - cosB * cosB));
      pts = [[c * cosB, c * sinB], [0, 0], [a, 0]]; /* A, B, C */
    }
    var W = 300, H = 210, f = fit(pts, W, H, 34), P = pts.map(f), cen = [(P[0][0] + P[1][0] + P[2][0]) / 3, (P[0][1] + P[1][1] + P[2][1]) / 3];
    var s = svg(W, H, "Triangle " + (d.labels || ["A", "B", "C"]).join(""));
    s.appendChild(N("polygon", { points: P.map(function (p) { return p[0].toFixed(1) + "," + p[1].toFixed(1); }).join(" "), style: INK }));
    var names = d.labels || ["A", "B", "C"];
    P.forEach(function (p, i) { label(s, away(p, cen, 14), names[i]); });
    /* side labels in order AB, BC, CA */
    var sl = d.side_labels || [];
    [[0, 1], [1, 2], [2, 0]].forEach(function (e, i) { if (sl[i]) label(s, away(mid(P[e[0]], P[e[1]]), cen, 14), sl[i]); });
    var al = d.angle_labels || {};
    P.forEach(function (p, i) { var t = al[names[i]]; if (t) { var q = [p[0] + (cen[0] - p[0]) * 0.28, p[1] + (cen[1] - p[1]) * 0.28]; label(s, q, t); } });
    var ri = names.indexOf(d.right);
    if (ri >= 0) {
      var v = P[ri], u1 = P[(ri + 1) % 3], u2 = P[(ri + 2) % 3], k = 11;
      var e1 = [(u1[0] - v[0]) / Math.hypot(u1[0] - v[0], u1[1] - v[1]) * k, (u1[1] - v[1]) / Math.hypot(u1[0] - v[0], u1[1] - v[1]) * k];
      var e2 = [(u2[0] - v[0]) / Math.hypot(u2[0] - v[0], u2[1] - v[1]) * k, (u2[1] - v[1]) / Math.hypot(u2[0] - v[0], u2[1] - v[1]) * k];
      s.appendChild(N("polyline", { points: [v[0] + e1[0], v[1] + e1[1], v[0] + e1[0] + e2[0], v[1] + e1[1] + e2[1], v[0] + e2[0], v[1] + e2[1]].map(function (x) { return x.toFixed(1); }).join(" "), style: INK }));
    }
    if (d.altitude_from) { var ai = names.indexOf(d.altitude_from); if (ai >= 0) { var A0 = P[ai], B0 = P[(ai + 1) % 3], C0 = P[(ai + 2) % 3], dx = C0[0] - B0[0], dy = C0[1] - B0[1], tt = ((A0[0] - B0[0]) * dx + (A0[1] - B0[1]) * dy) / (dx * dx + dy * dy), foot = [B0[0] + tt * dx, B0[1] + tt * dy]; line(s, A0, foot, ACC + ";stroke-dasharray:4 3"); } }
    note(s, W, H);
    return s;
  }

  /* ── circle: points at angles, segments between them, tangents, secants ── */
  function circle(d) {
    var W = 300, H = 260, cx = 150, cy = 130, R = 92, s = svg(W, H, "Circle");
    s.appendChild(N("circle", { cx: cx, cy: cy, r: R, style: INK }));
    var P = {}; var cname = d.center || "O";
    P[cname] = [cx, cy]; dot(s, P[cname]); label(s, [cx, cy], cname, 0, 14);
    (d.points || []).forEach(function (p) {
      var t = num(p.deg, 0) * Math.PI / 180, r = p.outside ? R * num(p.outside, 1.6) : R;
      P[p.label] = [cx + r * Math.cos(t), cy - r * Math.sin(t)]; dot(s, P[p.label]); label(s, away(P[p.label], [cx, cy], 13), p.label);
    });
    var sl = d.segment_labels || {};
    (d.segments || []).forEach(function (g) {
      var A = P[g[0]], B = P[g[1]]; if (!A || !B) return; line(s, A, B);
      var t = sl[g[0] + g[1]] || sl[g[1] + g[0]]; if (t) label(s, mid(A, B), t, 0, -9);
    });
    (d.secants || []).forEach(function (g) {
      var A = P[g[0]], B = P[g[1]]; if (!A || !B) return; var vx = B[0] - A[0], vy = B[1] - A[1], L = Math.hypot(vx, vy) || 1;
      line(s, [A[0] - vx / L * 30, A[1] - vy / L * 30], [B[0] + vx / L * 30, B[1] + vy / L * 30]);
    });
    /* tangent lines from an outside point, computed exactly: tangent_from {point, names} */
    if (d.tangent_from && P[d.tangent_from.point]) {
      var Q = P[d.tangent_from.point], dq = Math.hypot(Q[0] - cx, Q[1] - cy);
      if (dq > R) {
        var base = Math.atan2(Q[1] - cy, Q[0] - cx), off = Math.acos(R / dq), nm2 = d.tangent_from.names || ["A", "B"];
        [base - off, base + off].forEach(function (ang, i) {
          if (i === 1 && nm2.length < 2) return;
          var T = [cx + R * Math.cos(ang), cy + R * Math.sin(ang)]; P[nm2[i]] = T; dot(s, T); label(s, away(T, [cx, cy], 13), nm2[i]);
          line(s, Q, T, ACC); var t2 = sl[d.tangent_from.point + nm2[i]] || sl[nm2[i] + d.tangent_from.point]; if (t2) label(s, mid(Q, T), t2, 0, -9);
        });
      }
    }
    (d.segments_after || []).forEach(function (g) { var A = P[g[0]], B = P[g[1]]; if (A && B) line(s, A, B); });
    (d.tangents || (d.tangent_at ? [d.tangent_at] : [])).forEach(function (nm) {
      var T = P[nm]; if (!T) return; var vx = T[0] - cx, vy = T[1] - cy, L = Math.hypot(vx, vy) || 1, ux = -vy / L, uy = vx / L;
      line(s, [T[0] - ux * 110, T[1] - uy * 110], [T[0] + ux * 110, T[1] + uy * 110], ACC);
    });
    if (d.arc_labels) Object.keys(d.arc_labels).forEach(function (k) {
      var A = P[k[0]], B = P[k[1]]; if (!A || !B) return; var m = mid(A, B); label(s, away(m, [cx, cy], Math.max(18, R - Math.hypot(m[0] - cx, m[1] - cy) + 16)), d.arc_labels[k]);
    });
    note(s, W, H);
    return s;
  }

  /* ── two lines cut by a transversal; angles 1-4 at the top crossing, 5-8 at the bottom ── */
  function transversal(d) {
    var W = 320, H = 220, s = svg(W, H, "Parallel lines cut by a transversal");
    var y1 = 70, y2 = 150, th = num(d.angle, 62) * Math.PI / 180, cx = 160;
    var dx = (y2 - y1) / Math.tan(th), X1 = [cx + dx / 2, y1], X2 = [cx - dx / 2, y2];
    line(s, [20, y1], [300, y1]); line(s, [20, y2], [300, y2]);
    if (d.parallel !== false) [[285, y1], [285, y2]].forEach(function (p) { s.appendChild(N("polyline", { points: (p[0] - 6) + "," + (p[1] - 5) + " " + p[0] + "," + p[1] + " " + (p[0] - 6) + "," + (p[1] + 5), style: INK })); });
    var ux = Math.cos(th), uy = -Math.sin(th);
    line(s, [X2[0] - ux * 60, X2[1] - uy * 60], [X1[0] + ux * 60, X1[1] + uy * 60], ACC);
    var labs = d.labels || {}, hi = (d.highlight || []).map(String);
    function four(X, base) {
      /* 1: above-left, 2: above-right, 3: below-left, 4: below-right of the crossing */
      var off = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
      off.forEach(function (o, i) {
        var n = base + i, key = String(n), t = labs[key] != null ? labs[key] : (d.numbers === false ? "" : key);
        var p = [X[0] + o[0] * 22 + (o[1] < 0 ? 6 : -6), X[1] + o[1] * 13];
        if (hi.indexOf(key) >= 0) s.appendChild(N("circle", { cx: p[0].toFixed(1), cy: p[1].toFixed(1), r: 10, style: "fill:var(--green-wash);stroke:none" }));
        label(s, p, t);
      });
    }
    four(X1, 1); four(X2, 5);
    if (d.line_names) { label(s, [12, y1], d.line_names[0] || "", 0, 0, "start"); label(s, [12, y2], d.line_names[1] || "", 0, 0, "start"); }
    return s;
  }

  /* ── polygon: regular n-gon with vertex and side labels ── */
  function polygon(d) {
    var n = Math.max(3, Math.min(12, Math.round(num(d.n, 5)))), W = 280, H = 240, cx = 140, cy = 122, R = 90, s = svg(W, H, n + "-sided polygon");
    var P = []; for (var i = 0; i < n; i++) { var t = Math.PI / 2 + i * 2 * Math.PI / n; P.push([cx + R * Math.cos(t), cy - R * Math.sin(t)]); }
    s.appendChild(N("polygon", { points: P.map(function (p) { return p[0].toFixed(1) + "," + p[1].toFixed(1); }).join(" "), style: INK }));
    var vl = d.labels || [], sl = d.side_labels || [];
    P.forEach(function (p, i) { label(s, away(p, [cx, cy], 13), vl[i] || ""); if (sl[i]) label(s, away(mid(p, P[(i + 1) % n]), [cx, cy], 13), sl[i]); });
    if (d.diagonals_from != null) { var k = vl.indexOf(d.diagonals_from); if (k < 0) k = 0; for (var j = 2; j < n - 1; j++) line(s, P[k], P[(k + j) % n], ACC + ";stroke-dasharray:4 3"); }
    note(s, W, H);
    return s;
  }

  /* ── graph of y = f(x), with calculus overlays ── */
  function graph(d) {
    var fns = (d.fns || (d.fn ? [d.fn] : ["x^2"])).slice(0, 3).map(function (e) { try { return MathX.fn(e); } catch (err) { return function () { return NaN; }; } });
    var xmin = num(d.xmin, -1), xmax = num(d.xmax, 4); if (xmax <= xmin) xmax = xmin + 5;
    var ymin = num(d.ymin, NaN), ymax = num(d.ymax, NaN);
    if (!isFinite(ymin) || !isFinite(ymax) || ymax <= ymin) {
      var ys = []; fns.forEach(function (f) { for (var i = 0; i <= 80; i++) { var y = f(xmin + (xmax - xmin) * i / 80); if (isFinite(y)) ys.push(y); } });
      ymin = Math.min(0, Math.min.apply(null, ys.length ? ys : [0])); ymax = Math.max(1, Math.max.apply(null, ys.length ? ys : [1]));
      ymax = nice(ymax * 1.08); ymin = ymin < 0 ? -nice(-ymin * 1.08) : 0;
    }
    var W = 340, H = 240, L = 34, Rr = 14, T = 14, B = 26;
    var X = function (x) { return L + (x - xmin) / (xmax - xmin) * (W - L - Rr); }, Y = function (y) { return T + (ymax - y) / (ymax - ymin) * (H - T - B); };
    var s = svg(W, H, "Graph of " + (d.fns || [d.fn]).join(" and "));
    var clip = "c" + Math.random().toString(36).slice(2, 8), cp = N("clipPath", { id: clip }); cp.appendChild(N("rect", { x: L, y: T, width: W - L - Rr, height: H - T - B })); s.appendChild(cp);
    var g = N("g", { "clip-path": "url(#" + clip + ")" }); s.appendChild(g);
    /* axes */
    if (ymin <= 0 && ymax >= 0) line(s, [L, Y(0)], [W - Rr, Y(0)], "stroke:var(--faint);stroke-width:1"); else line(s, [L, H - B], [W - Rr, H - B], "stroke:var(--faint);stroke-width:1");
    if (xmin <= 0 && xmax >= 0) line(s, [X(0), T], [X(0), H - B], "stroke:var(--faint);stroke-width:1"); else line(s, [L, T], [L, H - B], "stroke:var(--faint);stroke-width:1");
    label(s, [L, H - 10], MathX.fmt(xmin), 0, 0); label(s, [W - Rr, H - 10], MathX.fmt(xmax), 0, 0);
    label(s, [L - 4, T + 4], MathX.fmt(ymax), 0, 0, "end"); label(s, [L - 4, H - B], MathX.fmt(ymin), 0, 0, "end");
    function path(f) { var dd = "", pen = false; for (var i = 0; i <= 240; i++) { var x = xmin + (xmax - xmin) * i / 240, y = f(x); if (!isFinite(y) || y > ymax + (ymax - ymin) * 3 || y < ymin - (ymax - ymin) * 3) { pen = false; continue; } dd += (pen ? "L" : "M") + X(x).toFixed(1) + " " + Y(y).toFixed(1); pen = true; } return dd; }
    /* area between two curves */
    if (d.between) {
      var f1 = fns[num(d.between.f, 0)] || fns[0], g1 = fns[num(d.between.g, 1)] || function () { return 0; }, a = num(d.between.a, xmin), b = num(d.between.b, xmax), top = "", bot = [];
      for (var i = 0; i <= 120; i++) { var x = a + (b - a) * i / 120; top += (i ? "L" : "M") + X(x).toFixed(1) + " " + Y(f1(x)).toFixed(1); bot.unshift("L" + X(x).toFixed(1) + " " + Y(g1(x)).toFixed(1)); }
      g.appendChild(N("path", { d: top + bot.join("") + "Z", style: "fill:var(--green);opacity:.14;stroke:none" }));
    }
    /* Riemann rectangles */
    if (d.riemann) {
      var rf = fns[num(d.riemann.fn, 0)] || fns[0], ra = num(d.riemann.a, xmin), rb = num(d.riemann.b, xmax), rn = Math.max(1, Math.min(24, Math.round(num(d.riemann.n, 4)))), h = (rb - ra) / rn, m = d.riemann.method || "left";
      for (var k = 0; k < rn; k++) {
        var x0 = ra + k * h, x1 = x0 + h;
        if (m === "trap" || m === "trapezoid") { g.appendChild(N("polygon", { points: [X(x0), Y(0), X(x0), Y(rf(x0)), X(x1), Y(rf(x1)), X(x1), Y(0)].map(function (v) { return v.toFixed(1); }).join(" "), style: "fill:var(--green);opacity:.14;stroke:var(--green);stroke-width:1" })); continue; }
        var hx = m === "right" ? x1 : m === "mid" || m === "midpoint" ? (x0 + x1) / 2 : x0, hy = rf(hx);
        g.appendChild(N("rect", { x: X(x0).toFixed(1), y: Math.min(Y(hy), Y(0)).toFixed(1), width: (X(x1) - X(x0)).toFixed(1), height: Math.abs(Y(hy) - Y(0)).toFixed(1), style: "fill:var(--green);opacity:.14;stroke:var(--green);stroke-width:1" }));
      }
    }
    fns.forEach(function (f, i) { g.appendChild(N("path", { d: path(f), style: i ? "stroke:var(--graphite);fill:none;stroke-width:1.6;stroke-dasharray:5 3" : INK })); });
    /* secant between two x values, tangent at one */
    if (d.secant) { var sf = fns[num(d.secant.fn, 0)] || fns[0], sa = num(d.secant.a, xmin), sb = num(d.secant.b, xmax), A1 = [sa, sf(sa)], B1 = [sb, sf(sb)], sl = (B1[1] - A1[1]) / ((sb - sa) || 1); line(g, [X(xmin), Y(A1[1] + sl * (xmin - sa))], [X(xmax), Y(A1[1] + sl * (xmax - sa))], ACC); dot(s, [X(sa), Y(A1[1])]); dot(s, [X(sb), Y(B1[1])]); }
    if (d.tangent) { var tf = fns[num(d.tangent.fn, 0)] || fns[0], ta = num(d.tangent.at, 0), ty = tf(ta), m2 = MathX.deriv(tf, ta); line(g, [X(xmin), Y(ty + m2 * (xmin - ta))], [X(xmax), Y(ty + m2 * (xmax - ta))], ACC + ";stroke-dasharray:6 3"); dot(s, [X(ta), Y(ty)]); }
    (d.points || []).forEach(function (p) { var q = [X(num(p[0], 0)), Y(num(p[1], 0))]; dot(s, q); label(s, q, p[2] || "", 8, -10, "start"); });
    (d.fn_labels || []).forEach(function (t, i) { label(s, [W - Rr - 4, T + 10 + i * 15], t, 0, 0, "end"); });
    return s;
  }

  function draw(d) {
    if (!d || typeof d !== "object" || !d.type) return null;
    try {
      var f = { triangle: triangle, circle: circle, transversal: transversal, polygon: polygon, graph: graph }[d.type];
      return f ? f(d) : null;
    } catch (e) { return null; }
  }
  return { draw: draw };
})();
