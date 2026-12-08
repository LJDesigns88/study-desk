/* Study Desk — guided worksheets, Geometry through AP Calculus.
   Header banner and big idea, a boxed core concept, worked examples in two
   columns (problem and figure on the left, numbered strategy on the right)
   with Hide steps, then a four-tier ladder: fluency, setup, spot the error,
   AP-style free response. Math renders with KaTeX (shipped with the site),
   figures are drawn by diagrams.js, and every numeric key is recomputed by
   mathx.js before it is shown. */
"use strict";

/* ── KaTeX, loaded only when a worksheet opens ───────────────────────── */
var KATEX = null;
function loadKatex() {
  if (window.renderMathInElement) return Promise.resolve(true);
  if (KATEX) return KATEX;
  function add(tag, at) { return new Promise(function (res) { var n = document.createElement(tag); Object.keys(at).forEach(function (k) { n[k] = at[k]; }); n.onload = function () { res(true); }; n.onerror = function () { res(false); }; document.head.appendChild(n); }); }
  KATEX = add("link", { rel: "stylesheet", href: "katex/katex.min.css" })
    .then(function () { return add("script", { src: "katex/katex.min.js" }); })
    .then(function (ok) { return ok ? add("script", { src: "katex/auto-render.min.js" }) : false; })
    .then(function (ok) { return ok && !!window.renderMathInElement; });
  return KATEX;
}
function typeset(node) {
  loadKatex().then(function (ok) {
    if (!ok || !node.isConnected) return;
    try { window.renderMathInElement(node, { delimiters: [{ left: "$$", right: "$$", display: true }, { left: "\\[", right: "\\]", display: true }, { left: "$", right: "$", display: false }, { left: "\\(", right: "\\)", display: false }], throwOnError: false, ignoredTags: ["script", "noscript", "style", "textarea", "input", "option"] }); } catch (e) {}
  });
}

function levelOf(c) {
  var n = String(c.name || ""), hon = /honou?rs|\bhon\b|\bH\b/i.test(n) ? "Honors " : "";
  if (/ap\s*calc\w*\s*bc|calc\w*\s*bc/i.test(n)) return "AP Calculus BC";
  if (/ap\s*calc|calculus/i.test(n)) return "AP Calculus AB";
  if (/pre-?\s*calc/i.test(n)) return hon + "Precalculus";
  if (/alg\w*\s*(2|ii)\b/i.test(n)) return hon + "Algebra 2";
  if (/geom/i.test(n)) return hon + "Geometry";
  if (/alg/i.test(n)) return hon + "Algebra 1";
  if (/ap\s*phys/i.test(n)) return "AP Physics 1";
  if (/phys/i.test(n)) return hon + "Physics";
  if (/chem/i.test(n)) return hon + "Chemistry";
  if (/bio/i.test(n)) return hon + "Biology";
  if (/stat/i.test(n)) return "Statistics";
  return n;
}
function wsFor(cid) { return (S.worksheets || {})[cid] || []; }

/* Recompute every key. A key that disagrees with its own check is replaced by
   the computed value and marked, so a wrong AI key never reaches the student. */
function verifyWorksheet(ws) {
  var stats = { checked: 0, fixed: 0, unchecked: 0 };
  function item(x) {
    if (!x) return;
    x.id = x.id || uid();
    if (!x.check) { stats.unchecked++; return; }
    var v = MathX.verify(x.check);
    x.v = { ok: v.ok, computed: v.computed, note: v.note };
    if (v.ok === true) stats.checked++;
    else if (v.ok === false && x.check.op !== "solve") { stats.fixed++; x.v.fixed = true; }
    else stats.unchecked++;
  }
  (ws.examples || []).forEach(item);
  ["fluency", "setup", "error", "frq"].forEach(function (k) { (ws[k] || []).forEach(item); });
  ws.stats = stats;
  return ws;
}
function targetOf(x) {
  if (!x || !x.check) return null;
  if (x.v && isFinite(x.v.computed) && typeof x.v.computed === "number") return x.v.computed;
  if (x.check.op === "solve") return (x.check.roots || []).map(Number);
  return isFinite(Number(x.check.value)) ? Number(x.check.value) : null;
}

async function makeWorksheet(c, topic, level) {
  var m = $("main"); m.textContent = ""; head(m, "Worksheet", "Writing " + topic + " and checking the answer key.");
  m.appendChild(working("Writing the worksheet, then recomputing every numeric answer. About a minute."));
  try {
    if (!hasKey()) throw new Error("nokey");
    var ctx = chunksFor(c.id).length ? ctxText(relevant(c.id, topic, 7000)) : "";
    var ws = await askJSON(worksheetPrompt(c, level, topic, ctx, memoryLine(c.id)), { max: 14000, task: "lesson" });
    if (!ws || !(ws.examples || []).length || !(ws.fluency || []).length) throw new Error("the worksheet came back incomplete; try again");
    verifyWorksheet(ws);
    var rec = { id: uid(), date: today(), topic: String(ws.topic || topic).slice(0, 120), level: level, ws: ws, answers: {} };
    S.worksheets[c.id] = wsFor(c.id).concat([rec]).slice(-10);
    S.openWs = rec.id; save(); render();
  } catch (e) { m.textContent = ""; head(m, "Worksheet", topic); m.appendChild(notice(aiError(e))); m.appendChild(btn("Try again", "primary", function () { makeWorksheet(c, topic, level); })); m.appendChild(btn("Back", "quiet", function () { S.openWs = null; render(); })); }
}

function viewWorksheet(m) {
  var c = course();
  if (S.openWs) { var rec = wsFor(c.id).filter(function (r) { return r.id === S.openWs; })[0]; if (rec) return paintWorksheet(m, c, rec); S.openWs = null; }
  head(m, c.name + ": worksheet", "A guided practice page on one topic: the big idea, the core concept, worked examples you can hide and try first, then a ladder from fluency to an AP-style free response. Every numeric answer key is recomputed before you see it.");
  if (!hasKey()) { needKey(m, "Worksheets"); return; }
  var b = block(m, "Make one");
  var units = unitsFor(c.id);
  var f1 = el("div", "field"); f1.appendChild(el("label", "fl", "Topic"));
  var sel = document.createElement("select"); sel.id = "wsTopic";
  units.forEach(function (u) { var o = document.createElement("option"); o.value = u.title; o.textContent = u.title; sel.appendChild(o); });
  var o2 = document.createElement("option"); o2.value = "__type"; o2.textContent = units.length ? "Something else, I will type it" : "Type a topic"; sel.appendChild(o2);
  f1.appendChild(sel);
  var ti = document.createElement("input"); ti.type = "text"; ti.id = "wsTyped"; ti.placeholder = "For example: Pythagorean theorem and its converse"; ti.style.marginTop = "8px";
  ti.style.display = units.length ? "none" : ""; sel.onchange = function () { ti.style.display = sel.value === "__type" ? "" : "none"; };
  f1.appendChild(ti); b.appendChild(f1);
  var f2 = el("div", "field"); f2.appendChild(el("label", "fl", "Course level"));
  var li = document.createElement("input"); li.type = "text"; li.id = "wsLevel"; li.value = levelOf(c); f2.appendChild(li); b.appendChild(f2);
  b.appendChild(btn("Make the worksheet", "primary", function () {
    var topic = sel.value === "__type" || !units.length ? ti.value.trim() : sel.value;
    if (topic.length < 3) { toast("Pick or type a topic first.", true); return; }
    makeWorksheet(c, topic, li.value.trim() || levelOf(c));
  }));
  var past = wsFor(c.id).slice().reverse();
  if (past.length) {
    var pb = block(m, "Earlier worksheets");
    past.forEach(function (r) {
      var row = el("div", "lrow"), mid = el("div");
      mid.appendChild(el("div", "lrow-title", r.topic));
      var done = Object.keys(r.answers || {}).filter(function (k) { return r.answers[k] && r.answers[k].ok; }).length;
      mid.appendChild(el("div", "lrow-note", fmtD(r.date) + " · " + r.level + " · " + plural(done, "problem") + " right"));
      row.appendChild(mid); row.appendChild(btn("Open", "sm", function () { S.openWs = r.id; save(); render(); })); pb.appendChild(row);
    });
  }
}

function tx(tag, cls, text) { var n = el(tag, cls); n.textContent = String(text == null ? "" : text); return n; }
function figure(d) { var s = Diagram.draw(d); return s || null; }

function paintWorksheet(m, c, rec) {
  var ws = rec.ws; rec.answers = rec.answers || {};
  head(m, rec.topic, rec.level + " · " + fmtD(rec.date), [
    btn("All worksheets", "sm quiet", function () { S.openWs = null; save(); render(); }),
    btn("Print", "sm", function () { printPaper(page); }),
    focusBtn()
  ]);
  var page = el("div", "ws");
  var st = ws.stats || {};
  if (st.fixed) m.appendChild(el("p", "small muted", "Answer key: " + st.checked + " verified, " + st.fixed + " corrected by recomputing. Corrected answers are marked."));
  else if (st.checked) m.appendChild(el("p", "small muted", "Answer key: " + st.checked + " numeric answers verified by recomputing."));

  /* banner */
  var ban = el("div", "ws-banner"), bl = el("div");
  bl.appendChild(tx("div", "unit", ws.unit || rec.level)); bl.appendChild(tx("h2", null, ws.topic || rec.topic)); ban.appendChild(bl);
  var meta = el("div", "meta"); meta.appendChild(tx("div", null, rec.level)); meta.appendChild(tx("div", null, "Date " + fmtD(rec.date))); meta.appendChild(tx("div", null, "Name ____________")); ban.appendChild(meta);
  page.appendChild(ban);
  var big = el("div", "ws-big"); big.appendChild(el("b", null, "Big idea")); big.appendChild(document.createTextNode(String(ws.big_idea || "")));
  if (ws.mastery_target) { big.appendChild(el("br")); big.appendChild(el("b", null, "Target")); big.appendChild(document.createTextNode(String(ws.mastery_target))); }
  page.appendChild(big);

  /* core concept */
  if (ws.core_concept) {
    var cc = el("div", "ws-core");
    cc.appendChild(tx("span", "lbl", "Core concept" + (ws.core_concept.title ? " · " + ws.core_concept.title : "")));
    cc.appendChild(tx("p", null, ws.core_concept.body));
    (ws.core_concept.formulas || []).forEach(function (f) { cc.appendChild(tx("div", "formula", "$$" + String(f).replace(/^\$+|\$+$/g, "") + "$$")); });
    page.appendChild(cc);
  }

  /* worked examples */
  section(page, "Guided examples", "Read the strategy on the right, or hide it and try first.");
  (ws.examples || []).forEach(function (x, i) {
    var ex = el("div", "ws-ex" + (i > 0 ? " hidden-steps" : ""));
    var l = el("div", "l"); l.appendChild(tx("span", "exn", "Example " + (i + 1))); l.appendChild(tx("p", null, x.problem));
    var fg = figure(x.diagram); if (fg) l.appendChild(fg);
    var r = el("div", "r");
    var ol = el("ol", "steps");
    (x.steps || []).forEach(function (s) { var li = el("li"), d = el("div"); d.appendChild(tx("span", null, s.do || s.action || "")); if (s.why) d.appendChild(tx("span", "why", s.why)); li.appendChild(d); ol.appendChild(li); });
    r.appendChild(ol);
    r.appendChild(tx("div", "ans", "Answer: " + shownAnswer(x)));
    if (x.v) r.appendChild(keyNote(x));
    var tr = el("div", "tryit");
    var tb = btn(i > 0 ? "Show steps" : "Hide steps, try it first", "sm quiet", function () { ex.classList.toggle("hidden-steps"); tb.textContent = ex.classList.contains("hidden-steps") ? "Show steps" : "Hide steps, try it first"; });
    tr.appendChild(tb); r.appendChild(tr);
    ex.appendChild(l); ex.appendChild(r); page.appendChild(ex);
  });

  /* the practice ladder */
  var tiers = [["fluency", "Tier 1", "Fluency"], ["setup", "Tier 2", "Algebraic setup"], ["error", "Tier 3", "Spot the error"], ["frq", "Tier 4", "AP-style free response"]];
  section(page, "Independent practice", "Climb in order. Check numeric answers as you go.");
  var count = 0;
  tiers.forEach(function (t) {
    var items = ws[t[0]] || []; if (!items.length) return;
    var tier = el("div", "ws-tier" + (t[0] === "error" ? " err" : ""));
    var th = el("div", "tierhead"); th.appendChild(tx("span", "tn", t[1])); th.appendChild(tx("span", "tt", t[2])); tier.appendChild(th);
    var grid = el("div", "ws-items" + (t[0] === "fluency" ? "" : " one"));
    items.forEach(function (x) { count++; grid.appendChild(itemNode(rec, x, count, t[0])); });
    tier.appendChild(grid); page.appendChild(tier);
  });
  m.appendChild(page);
  typeset(page);
}

function section(page, title, note) {
  var s = el("div", "ws-sec"); s.appendChild(tx("h3", null, title)); if (note) s.appendChild(tx("span", "small muted", note)); page.appendChild(s);
}
function shownAnswer(x) { return x.v && x.v.fixed ? MathX.fmt(x.v.computed) + " (corrected)" : String(x.answer || ""); }
function keyNote(x) {
  if (!x.v) return el("span");
  if (x.v.fixed) return tx("div", "ws-key fixed", "Key corrected by recomputing: " + MathX.fmt(x.v.computed) + " (" + x.v.note + ")");
  if (x.v.ok) return tx("div", "ws-key", "Key verified: " + (Array.isArray(x.v.computed) ? x.v.computed.join(", ") : MathX.fmt(x.v.computed)));
  return el("span");
}

function itemNode(rec, x, n, kind) {
  var it = el("div", "ws-item"); it.appendChild(tx("span", "n", String(n).padStart(2, "0") + "."));
  var body = el("div"); it.appendChild(body);
  body.appendChild(tx("div", null, x.prompt));
  var fg = figure(x.diagram); if (fg) body.appendChild(fg);
  if (kind === "error" && x.flawed_work) body.appendChild(tx("div", "flaw", x.flawed_work));
  if (kind === "frq" && (x.parts || []).length) { var ol = el("div"); x.parts.forEach(function (p) { ol.appendChild(tx("p", null, p)); }); body.appendChild(ol); }
  var saved = (rec.answers || {})[x.id];
  var key = el("div", "ws-ans"); key.style.display = "none";
  key.appendChild(tx("div", null, "Answer: " + shownAnswer(x))); key.appendChild(keyNote(x));
  var row = el("div", "ansrow"), res = tx("span", "res", "");
  var target = targetOf(x);
  if (target != null && kind !== "frq") {
    var inp = document.createElement("input"); inp.type = "text"; inp.placeholder = "Your answer"; inp.setAttribute("aria-label", "Answer to problem " + n);
    if (saved) inp.value = saved.text || "";
    row.appendChild(inp);
    var cb = btn("Check", "sm", function () {
      var v = MathX.readAnswer(inp.value), ok;
      if (!isFinite(v)) { res.className = "res no"; res.textContent = "Could not read that as a number."; return; }
      var tol = x.check && Number(x.check.tol) > 0 ? Number(x.check.tol) : 0.01;
      ok = Array.isArray(target) ? target.some(function (t) { return MathX.close(v, t, tol); }) : MathX.close(v, target, tol);
      res.className = "res " + (ok ? "ok" : "no"); res.textContent = ok ? "Right." : "Not yet. Recheck your setup.";
      rec.answers[x.id] = { text: inp.value, ok: ok }; save();
      if (ok) key.style.display = "";
    });
    row.appendChild(cb);
    inp.onkeydown = function (e) { if (e.key === "Enter") cb.click(); };
    if (saved) { res.className = "res " + (saved.ok ? "ok" : "no"); res.textContent = saved.ok ? "Right." : "Not yet."; if (saved.ok) key.style.display = ""; }
  } else {
    var ta = document.createElement("textarea"); ta.placeholder = kind === "error" ? "What went wrong, why, and the corrected work." : kind === "frq" ? "Work every part. Show the reasoning a grader needs." : "Your work."; ta.rows = kind === "frq" ? 6 : 3;
    if (saved) ta.value = saved.text || "";
    ta.oninput = function () { rec.answers[x.id] = { text: ta.value, ok: false }; save(); };
    body.appendChild(ta);
  }
  var sk = btn(kind === "frq" ? "Scoring guide" : "Show answer", "sm quiet", function () {
    var typed = (row.querySelector("input") || body.querySelector("textarea") || {}).value || "";
    if (typed.trim().length < 2) { toast("Try it first. Write something, then check.", true); return; }
    key.style.display = key.style.display === "none" ? "" : "none";
  });
  row.appendChild(sk); row.appendChild(res);
  body.appendChild(row); body.appendChild(key);
  return it;
}
