/* Study Desk — a small, safe math engine.
   Parses and evaluates expressions (no eval), checks numeric answers, and
   re-computes AI answer keys so a wrong key is caught before you see it.
   Used by worksheets (answer checking, key verification) and diagrams (graphs). */
"use strict";

var MathX = (function () {
  var FN = {
    sin: Math.sin, cos: Math.cos, tan: Math.tan, asin: Math.asin, acos: Math.acos, atan: Math.atan,
    sec: function (x) { return 1 / Math.cos(x); }, csc: function (x) { return 1 / Math.sin(x); }, cot: function (x) { return 1 / Math.tan(x); },
    sind: function (x) { return Math.sin(x * Math.PI / 180); }, cosd: function (x) { return Math.cos(x * Math.PI / 180); }, tand: function (x) { return Math.tan(x * Math.PI / 180); },
    asind: function (x) { return Math.asin(x) * 180 / Math.PI; }, acosd: function (x) { return Math.acos(x) * 180 / Math.PI; }, atand: function (x) { return Math.atan(x) * 180 / Math.PI; },
    deg: function (x) { return x * 180 / Math.PI; }, rad: function (x) { return x * Math.PI / 180; },
    sqrt: Math.sqrt, cbrt: Math.cbrt, abs: Math.abs, exp: Math.exp, ln: Math.log, log: Math.log10, log2: Math.log2,
    floor: Math.floor, ceil: Math.ceil, round: Math.round, sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh,
    min: Math.min, max: Math.max, atan2: Math.atan2,
    fact: function (n) { n = Math.round(n); if (n < 0 || n > 170) return NaN; var r = 1; for (var i = 2; i <= n; i++) r *= i; return r; },
    nCr: function (n, r) { return FN.fact(n) / (FN.fact(r) * FN.fact(n - r)); },
    nPr: function (n, r) { return FN.fact(n) / FN.fact(n - r); }
  };
  var CONST = { pi: Math.PI, e: Math.E, tau: 2 * Math.PI };

  /* Unicode and common typing habits into plain syntax. */
  function clean(s) {
    s = String(s == null ? "" : s);
    s = s.replace(/\\left|\\right/g, "").replace(/\\cdot|\\times/g, "*").replace(/\\div/g, "/").replace(/\\pi/g, "pi")
      .replace(/\\sqrt\{([^{}]*)\}/g, "sqrt($1)").replace(/\\frac\{([^{}]*)\}\{([^{}]*)\}/g, "(($1)/($2))")
      .replace(/\\(sin|cos|tan|ln|log|arcsin|arccos|arctan)/g, "$1").replace(/arc(sin|cos|tan)/g, "a$1")
      .replace(/[{}]/g, function (c) { return c === "{" ? "(" : ")"; }).replace(/\$/g, "");
    s = s.replace(/π/g, "pi").replace(/√\s*\(/g, "sqrt(").replace(/√\s*([0-9.]+)/g, "sqrt($1)").replace(/[×·]/g, "*").replace(/÷/g, "/")
      .replace(/[−–]/g, "-").replace(/²/g, "^2").replace(/³/g, "^3").replace(/°/g, "").replace(/\*\*/g, "^");
    return s.trim();
  }

  function tokenize(s) {
    var t = [], i = 0, m;
    while (i < s.length) {
      var ch = s[i];
      if (/\s/.test(ch)) { i++; continue; }
      if ((m = /^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i.exec(s.slice(i)))) { t.push({ k: "n", v: parseFloat(m[0]) }); i += m[0].length; continue; }
      if ((m = /^[a-zA-Z_][a-zA-Z_0-9]*/.exec(s.slice(i)))) { t.push({ k: "id", v: m[0] }); i += m[0].length; continue; }
      if ("+-*/^(),!".indexOf(ch) >= 0) { t.push({ k: ch }); i++; continue; }
      throw new Error("Unexpected '" + ch + "'");
    }
    /* implicit multiplication: 2x, 2(x), (a)(b), x(…) for non-functions, 5sqrt(3), 2pi */
    var out = [];
    for (var j = 0; j < t.length; j++) {
      var a = out[out.length - 1], b = t[j];
      var aEnds = a && (a.k === "n" || a.k === ")" || a.k === "!" || (a.k === "id" && !FN[a.v]));
      var bStarts = b.k === "n" || b.k === "(" || b.k === "id";
      if (aEnds && bStarts && !(a.k === "n" && b.k === "n")) out.push({ k: "*" });
      out.push(b);
    }
    return out;
  }

  /* Recursive descent: expr := term ((+|-) term)*, term := unary ((*|/) unary)*,
     unary := -unary | power, power := postfix (^ unary)?, postfix := atom !* */
  function parse(src) {
    var t = tokenize(clean(src)), p = 0;
    function peek(k) { return t[p] && t[p].k === k; }
    function eat(k) { if (!peek(k)) throw new Error("Expected " + k); return t[p++]; }
    function expr() { var n = term(); while (peek("+") || peek("-")) { var op = t[p++].k; n = { op: op, a: n, b: term() }; } return n; }
    function term() { var n = unary(); while (peek("*") || peek("/")) { var op = t[p++].k; n = { op: op, a: n, b: unary() }; } return n; }
    function unary() { if (peek("-")) { p++; return { op: "neg", a: unary() }; } if (peek("+")) { p++; return unary(); } return power(); }
    function power() { var b = postfix(); if (peek("^")) { p++; return { op: "^", a: b, b: unary() }; } return b; }
    function postfix() { var n = atom(); while (peek("!")) { p++; n = { op: "fn", f: "fact", args: [n] }; } return n; }
    function atom() {
      if (peek("n")) return { op: "num", v: t[p++].v };
      if (peek("(")) { p++; var e = expr(); eat(")"); return e; }
      if (peek("id")) {
        var id = t[p++].v;
        if (FN[id]) {
          if (peek("(")) { p++; var args = [expr()]; while (peek(",")) { p++; args.push(expr()); } eat(")"); return { op: "fn", f: id, args: args }; }
          return { op: "fn", f: id, args: [power()] }; /* sin x, sqrt 2 */
        }
        return { op: "var", v: id };
      }
      throw new Error("Incomplete expression");
    }
    var tree = expr();
    if (p < t.length) throw new Error("Could not read the end of that");
    return tree;
  }

  function ev(n, env) {
    switch (n.op) {
      case "num": return n.v;
      case "var": if (env && n.v in env) return env[n.v]; if (n.v in CONST) return CONST[n.v]; throw new Error("Unknown name " + n.v);
      case "neg": return -ev(n.a, env);
      case "+": return ev(n.a, env) + ev(n.b, env);
      case "-": return ev(n.a, env) - ev(n.b, env);
      case "*": return ev(n.a, env) * ev(n.b, env);
      case "/": return ev(n.a, env) / ev(n.b, env);
      case "^": return Math.pow(ev(n.a, env), ev(n.b, env));
      case "fn": return FN[n.f].apply(null, n.args.map(function (a) { return ev(a, env); }));
    }
    throw new Error("bad node");
  }

  function evaluate(src, env) { return ev(parse(src), env || {}); }
  /* A compiled f(x) for graphs and calculus checks. Returns NaN instead of throwing. */
  function fn(src, v) {
    var tree = parse(src); v = v || "x";
    return function (x) { var e = {}; e[v] = x; try { return ev(tree, e); } catch (err) { return NaN; } };
  }

  /* Calculus done numerically, for verifying keys, never for teaching. */
  function deriv(f, a) { var h = 1e-5 * Math.max(1, Math.abs(a)); return (f(a + h) - f(a - h)) / (2 * h); }
  function integral(f, a, b) { var n = 2000, h = (b - a) / n, s = f(a) + f(b); for (var i = 1; i < n; i++) s += f(a + i * h) * (i % 2 ? 4 : 2); return s * h / 3; }
  function riemann(f, a, b, n, method) {
    var h = (b - a) / n, s = 0;
    for (var i = 0; i < n; i++) {
      var x0 = a + i * h, x1 = x0 + h;
      if (method === "right") s += f(x1); else if (method === "mid" || method === "midpoint") s += f((x0 + x1) / 2);
      else if (method === "trap" || method === "trapezoid") s += (f(x0) + f(x1)) / 2; else s += f(x0);
    }
    return s * h;
  }
  function limit(f, a) {
    if (!isFinite(a)) { var big = a > 0 ? 1e7 : -1e7; return f(big); }
    var l = f(a - 1e-7), r = f(a + 1e-7);
    return Math.abs(l - r) < 1e-4 * Math.max(1, Math.abs(l)) ? (l + r) / 2 : NaN;
  }

  /* Read a student's answer. Accepts "13", "x = 13", "5sqrt(3)", "3/4", "37°", "12 cm". */
  function readAnswer(s) {
    s = clean(s);
    if (s.indexOf("=") >= 0) s = s.split("=").pop();
    try { var v = evaluate(s); if (isFinite(v)) return v; } catch (e) {}
    var m = /-?\s*[0-9.]+(\s*[*/^]\s*[0-9.]+)*(\s*sqrt\([^)]*\))?/.exec(s);
    if (m) { try { var w = evaluate(m[0]); if (isFinite(w)) return w; } catch (e2) {} }
    return NaN;
  }
  function close(a, b, tol) { tol = tol == null ? 0.01 : tol; return isFinite(a) && isFinite(b) && Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)); }

  /* Re-compute a key. check = {op, expr|fn, value, at, a, b, n, method, roots, tol}.
     Returns {ok, computed, stated, note}. ok:null means it could not be checked. */
  function verify(check) {
    if (!check || typeof check !== "object") return { ok: null, note: "no check" };
    var stated = Number(check.value), tol = Number(check.tol) > 0 ? Number(check.tol) : 0.01, c;
    try {
      var op = check.op || (check.expr ? "value" : "");
      if (op === "value") c = evaluate(check.expr);
      else if (op === "deriv") c = deriv(fn(check.fn), Number(check.at));
      else if (op === "integral") c = integral(fn(check.fn), Number(evaluate(String(check.a))), Number(evaluate(String(check.b))));
      else if (op === "riemann") c = riemann(fn(check.fn), Number(check.a), Number(check.b), Number(check.n) || 4, check.method);
      else if (op === "limit") c = limit(fn(check.fn), check.at === "inf" ? Infinity : check.at === "-inf" ? -Infinity : Number(check.at));
      else if (op === "solve") {
        var f = fn(check.fn), roots = (check.roots || []).map(Number);
        if (!roots.length) return { ok: null, note: "no roots given" };
        var bad = roots.filter(function (r) { return !(Math.abs(f(r)) < 1e-6 * Math.max(1, Math.abs(r))); });
        return { ok: !bad.length, computed: roots, stated: roots, note: bad.length ? "does not satisfy the equation: " + bad.join(", ") : "each root checks" };
      } else return { ok: null, note: "unknown check" };
    } catch (e) { return { ok: null, note: "could not compute: " + e.message }; }
    if (!isFinite(c)) return { ok: null, computed: c, note: "not a finite number" };
    if (!isFinite(stated)) return { ok: true, computed: c, stated: c, note: "computed" };
    return { ok: close(c, stated, tol), computed: c, stated: stated, note: close(c, stated, tol) ? "checks" : "key said " + fmt(stated) + ", it is " + fmt(c) };
  }
  function fmt(v) {
    if (!isFinite(v)) return String(v);
    if (Math.abs(v - Math.round(v)) < 1e-9) return String(Math.round(v));
    return String(Math.round(v * 1000) / 1000);
  }

  return { parse: parse, evaluate: evaluate, fn: fn, deriv: deriv, integral: integral, riemann: riemann, limit: limit, readAnswer: readAnswer, close: close, verify: verify, fmt: fmt, clean: clean };
})();
