/* Study Desk — the concept dependency tree.
   Each unit is broken into concepts with prerequisites, core principles,
   must-know terms and common misconceptions. Every concept carries its own
   mastery record (score 0-100, spaced-repetition due date, misconceptions seen).
   Before a concept is taught, a two-question diagnostic probe finds the gaps. */
"use strict";

var DAY_MS = 86400000;

function treeFor(unitId) { return (S.concepts || {})[unitId] || null; }
function conceptsFor(cid) {
  var out = [];
  unitsFor(cid).forEach(function (u) { var t = treeFor(u.id); if (t) t.nodes.forEach(function (n) { out.push(n); }); });
  return out;
}
function conceptById(id) {
  var hit = null;
  Object.keys(S.concepts || {}).forEach(function (k) { (S.concepts[k].nodes || []).forEach(function (n) { if (n.id === id) hit = n; }); });
  return hit;
}
function blankMastery() { return { score: null, n: 0, last: "", due: 0, ease: 2.5, interval: 0, reps: 0, miscon: [], hist: [], probe: null }; }
function M(n) { if (!n.m) n.m = blankMastery(); return n.m; }

/* Unseen, Fragile, Developing, Mastered. Mastered must be proven twice and not overdue. */
function mtag(n) {
  var m = M(n);
  if (!m.n && !m.probe) return { cls: "unseen", word: "Unseen" };
  var s = m.score || 0;
  if (s < 45) return { cls: "fragile", word: "Fragile" };
  if (s >= 80 && m.n >= 2 && (!m.due || m.due > Date.now())) return { cls: "mastered", word: "Mastered" };
  return { cls: "developing", word: "Developing" };
}
function mtagEl(n) { var t = mtag(n); return el("span", "mtag " + t.cls, t.word); }

/* SM-2 on a 0-5 quality, plus a running 0-100 score. */
function updateMastery(n, q, target, misconception) {
  var m = M(n);
  if (q >= 3) { m.interval = m.reps === 0 ? 1 : m.reps === 1 ? 3 : Math.round(m.interval * m.ease); m.reps++; }
  else { m.reps = 0; m.interval = 1; }
  m.ease = Math.max(1.3, m.ease + 0.1 - (5 - q) * (0.08 + (5 - q) * 0.02));
  m.due = Date.now() + m.interval * DAY_MS;
  m.score = m.score == null ? Math.round(target) : Math.round(0.55 * m.score + 0.45 * target);
  m.n++; m.last = today();
  if (misconception) { m.miscon = (m.miscon || []).filter(function (x) { return x !== misconception; }).concat([misconception]).slice(-8); }
}
function dueConcepts(cid) {
  var now = Date.now();
  return conceptsFor(cid).filter(function (n) { var m = M(n); return m.n > 0 && m.due && m.due <= now; });
}
/* What to work on next: due first, then probed but weak, then the next unseen concept whose prerequisites are started. */
function nextConcept(cid, skipId) {
  var all = conceptsFor(cid).filter(function (n) { return n.id !== skipId; });
  if (!all.length) return null;
  var due = all.filter(function (n) { var m = M(n); return m.n > 0 && m.due <= Date.now(); }).sort(function (a, b) { return (M(a).score || 0) - (M(b).score || 0); });
  if (due.length) return due[0];
  var weak = all.filter(function (n) { var t = mtag(n).cls; return t === "fragile" || t === "developing"; }).sort(function (a, b) { return (M(a).score || 0) - (M(b).score || 0); });
  if (weak.length) return weak[0];
  var ready = all.filter(function (n) { return mtag(n).cls === "unseen" && prereqsOf(n).every(function (p) { return mtag(p).cls !== "unseen"; }); });
  return ready[0] || all[0];
}
function prereqsOf(n) { return (n.prereq || []).map(conceptById).filter(Boolean); }

async function buildTree(c, u) {
  var m = $("main"); var w = working("Breaking " + u.title + " into concepts, in the order they build on each other. About a minute.");
  m.insertBefore(w, m.children[1] || null);
  try {
    if (!hasKey()) throw new Error("nokey");
    var logs = S.log.filter(function (l) { return l.courseId === c.id; }).slice(-3).map(function (l) { return l.text; }).join(" ");
    var res = await askJSON(conceptPrompt(c, u, unitContext(c, u, 16000), logs), { max: 12000, task: "lesson" });
    var raw = ((res && res.concepts) || []).filter(function (x) { return x && x.title; }).slice(0, 14);
    if (raw.length < 2) throw new Error("the concept tree came back empty; try again");
    var ids = {};
    raw.forEach(function (x, i) { ids[String(x.key || "c" + (i + 1))] = u.id + "_" + (i + 1) + "_" + uid().slice(0, 4); });
    var nodes = raw.map(function (x, i) {
      var key = String(x.key || "c" + (i + 1));
      return {
        id: ids[key], key: key, unitId: u.id, courseId: c.id, title: String(x.title).slice(0, 90), domain: String(x.domain || "").slice(0, 40),
        prereq: (x.prerequisites || []).map(String).filter(function (k) { return ids[k] && k !== key; }).map(function (k) { return ids[k]; }),
        principles: (x.core_principles || []).map(String).slice(0, 6),
        must: (x.must_know || []).map(String).slice(0, 30),
        miscon: (x.common_misconceptions || []).filter(function (y) { return y && y.belief; }).map(function (y) { return { belief: String(y.belief), fix: String(y.fix || "") }; }).slice(0, 5),
        probe: (x.probe || []).filter(function (y) { return y && y.q; }).slice(0, 2).map(function (y) { return { q: String(y.q), look_for: (y.look_for || []).map(String) }; }),
        beyond: !!x.beyond_slides, m: blankMastery()
      };
    });
    /* keep earlier mastery if a concept with the same title already existed */
    var old = treeFor(u.id);
    if (old) nodes.forEach(function (n) { var o = old.nodes.filter(function (x) { return norm(x.title) === norm(n.title); })[0]; if (o && o.m) n.m = o.m; });
    S.concepts[u.id] = { made: today(), nodes: nodes };
    save(); render(); toast(plural(nodes.length, "concept") + " mapped for " + u.title + ".");
  } catch (e) { w.remove(); toast(aiError(e), true); }
}

/* ── the concept map screen ─────────────────────────────────────────── */
function viewConcepts(m) {
  var c = course();
  if (S.openConcept) { var n = conceptById(S.openConcept); if (n && n.courseId === c.id) return viewConcept(m, c, n); S.openConcept = null; }
  head(m, c.name + ": concept map", "Every unit broken into the ideas you have to master, in the order they build. Each one shows where you stand. A concept only counts as mastered after you have proven it twice, with hard questions, and kept it.",
    [btn("Hard questions", "sm primary", function () { S.recallNode = null; go("recall"); })]);
  if (!filesFor(c.id).length) { needMaterial(m, c); return; }
  var units = unitsFor(c.id);
  if (!units.length) { empty(m, "Map " + c.name + " into units first. Then each unit gets its concept tree.", btn("Map this class", "primary", function () { go("teach"); })); return; }
  var all = conceptsFor(c.id);
  if (all.length) {
    var counts = { unseen: 0, fragile: 0, developing: 0, mastered: 0 };
    all.forEach(function (n) { counts[mtag(n).cls]++; });
    var sb = block(m, "Where you stand");
    var r = el("div", "row");
    [["mastered", "Mastered"], ["developing", "Developing"], ["fragile", "Fragile"], ["unseen", "Unseen"]].forEach(function (k) { var s = el("span", "small"); s.appendChild(el("span", "mtag " + k[0], k[1])); s.appendChild(document.createTextNode(" " + counts[k[0]])); r.appendChild(s); });
    sb.appendChild(r);
    var due = dueConcepts(c.id).length;
    sb.appendChild(el("p", "small muted", due ? plural(due, "concept") + " due for proof again today." : "Nothing due today. New concepts are next."));
  }
  units.forEach(function (u) {
    var t = treeFor(u.id);
    var right = el("div", "row");
    right.appendChild(btn(t ? "Rebuild" : "Build the concept tree", "sm" + (t ? " quiet" : " primary"), function () { buildTree(c, u); }));
    var b = block(m, u.title, right);
    if (!t) { b.appendChild(el("p", "sub", "Breaks this unit into concepts, with what each one depends on, how it works, the terms you must be fluent in, and the mistakes people make. One AI call.")); return; }
    var list = el("div", "ctree");
    t.nodes.forEach(function (n, i) {
      var row = el("div", "cnode");
      row.appendChild(el("span", "idx", String(i + 1).padStart(2, "0")));
      var mid = el("div");
      mid.appendChild(el("div", "ct", n.title));
      var pre = prereqsOf(n);
      if (pre.length) { var p = el("div", "cpre"); p.appendChild(el("b", null, "Builds on ")); p.appendChild(document.createTextNode(pre.map(function (x) { return x.title; }).join(", "))); mid.appendChild(p); }
      else mid.appendChild(el("div", "cpre", "Foundation" + (n.domain ? " · " + n.domain : "")));
      var mt = el("div", "meter"); var fill = document.createElement("i"); fill.style.transform = "scaleX(" + ((M(n).score || 0) / 100).toFixed(3) + ")"; mt.appendChild(fill); mid.appendChild(mt);
      row.appendChild(mid);
      var rr = el("div", "row"); rr.appendChild(mtagEl(n));
      rr.appendChild(btn("Open", "sm", function () { S.openConcept = n.id; save(); render(); }));
      row.appendChild(rr); list.appendChild(row);
    });
    b.appendChild(list);
  });
}

/* ── one concept: probe first, then teach, then prove ─────────────────── */
function viewConcept(m, c, n) {
  var u = unitById(n.unitId), mm = M(n);
  head(m, n.title, (u ? u.title : c.name) + (n.domain ? " · " + n.domain : "") + (n.beyond ? " · goes past your slides" : ""),
    [btn("Back to the map", "sm quiet", function () { S.openConcept = null; save(); render(); }), focusBtn()]);
  var r0 = el("div", "row"); r0.style.marginBottom = "24px"; r0.appendChild(mtagEl(n));
  if (mm.score != null) r0.appendChild(el("span", "small muted tnum", "Score " + mm.score + " of 100" + (mm.due ? " · next proof " + fmtD(new Date(mm.due).toISOString().slice(0, 10)) : "")));
  m.appendChild(r0);
  var weakPre = prereqsOf(n).filter(function (p) { var t = mtag(p).cls; return t === "unseen" || t === "fragile"; });
  if (weakPre.length) {
    var w = el("div", "miscon"); w.appendChild(el("b", null, "Built on shaky ground. ")); w.appendChild(document.createTextNode("This depends on " + weakPre.map(function (p) { return p.title + " (" + mtag(p).word + ")"; }).join(", ") + ". You can carry on, but the hard questions will lean on it."));
    var wr = el("div", "row"); wr.style.marginTop = "8px"; weakPre.slice(0, 2).forEach(function (p) { wr.appendChild(btn("Open " + p.title, "sm", function () { S.openConcept = p.id; save(); render(); })); }); w.appendChild(wr);
    m.appendChild(w);
  }
  if (!mm.probe && !mm.n) return probePane(m, c, n);

  if (mm.probe) {
    var pb = block(m, "Your probe");
    pb.appendChild(el("p", null, (mm.probe.note || "") + " Probe score " + mm.probe.score + "."));
    if ((mm.probe.gaps || []).length) { pb.appendChild(el("p", "small muted", "Teach these first")); var ul = el("ul", "points"); mm.probe.gaps.forEach(function (g) { ul.appendChild(el("li", null, g)); }); pb.appendChild(ul); }
  }
  var tb = block(m, "How it works");
  var ol = el("ol", "principles"); (n.principles || []).forEach(function (p) { ol.appendChild(el("li", null, p)); }); tb.appendChild(ol);

  if ((n.must || []).length) {
    var kb = block(m, "Be fluent in", btn("Make flashcards", "sm", function () { conceptCards(c, n); }));
    (n.must).forEach(function (t) {
      var ix = t.indexOf(":"), row = el("div", "lrow"), mid = el("div");
      mid.appendChild(el("div", "lrow-title", ix > 0 ? t.slice(0, ix).trim() : t));
      if (ix > 0) mid.appendChild(el("div", "lrow-note", t.slice(ix + 1).trim()));
      row.appendChild(mid); kb.appendChild(row);
    });
  }
  var mis = (n.miscon || []).slice();
  (mm.miscon || []).forEach(function (x) { if (!mis.some(function (y) { return norm(y.belief) === norm(x); })) mis.push({ belief: x, fix: "", yours: true }); });
  if (mis.length) {
    var mb = block(m, "Where people go wrong");
    mis.forEach(function (x) { var d = el("div", "miscon"); d.appendChild(el("b", null, (x.yours ? "You said: " : "Wrong: "))); d.appendChild(document.createTextNode(x.belief + (x.fix ? " " : ""))); if (x.fix) { d.appendChild(el("br")); d.appendChild(el("b", null, "Actually: ")); d.appendChild(document.createTextNode(x.fix)); } mb.appendChild(d); });
  }
  var hb = block(m, "Prove it");
  hb.appendChild(el("p", "sub", "Hard questions only: why it happens, spot the error, connect it to another idea, or build it backwards. You have to revise a weak answer before the explanation unlocks."));
  var hr = el("div", "row"); hr.style.marginTop = "12px";
  hr.appendChild(btn("Hard question on this", "primary", function () { S.recallNode = n.id; go("recall"); }));
  hb.appendChild(hr);
  if ((mm.hist || []).length) {
    var hh = el("div"); hh.style.marginTop = "16px";
    mm.hist.slice(-6).reverse().forEach(function (h) { var row = el("div", "lrow"); var mid = el("div"); mid.appendChild(el("div", "lrow-title", (ARCH[h.arch] ? ARCH[h.arch][0] : "Question") + ": " + h.stem.slice(0, 110) + (h.stem.length > 110 ? "…" : ""))); mid.appendChild(el("div", "lrow-note", fmtD(h.date) + " · " + (h.pass ? "passed" : "not yet") + " · accuracy " + h.s[0] + ", completeness " + h.s[1] + ", edge " + h.s[2] + " · " + plural(h.tries, "attempt"))); row.appendChild(mid); hh.appendChild(row); });
    hb.appendChild(hh);
  }
}
function probePane(m, c, n) {
  var b = block(m, "Before you learn it");
  b.appendChild(el("p", "sub", "Two questions to find out what you already understand, so the teaching starts in the right place. Write what you think, even if unsure. A blank answer is fine and honest."));
  var tas = [];
  (n.probe || []).forEach(function (p, i) {
    var q = el("div"); q.style.marginTop = "18px";
    q.appendChild(el("div", "q-stem", (i + 1) + ". " + p.q));
    var ta = document.createElement("textarea"); ta.rows = 4; ta.placeholder = "Your answer in a few sentences."; q.appendChild(ta); tas.push(ta);
    b.appendChild(q);
  });
  var r = el("div", "row"); r.style.marginTop = "12px"; var out = el("div");
  r.appendChild(btn("Check my answers", "primary", async function () {
    var qa = (n.probe || []).map(function (p, i) { return { q: p.q, look_for: p.look_for, a: tas[i].value.trim() }; });
    if (!qa.some(function (x) { return x.a.length > 3; })) { setProbe(n, { score: 0, gaps: [], misconceptions: [], note: "Starting from the beginning." }); return; }
    if (!hasKey()) { toast(needAIText("Checking the probe"), true); return; }
    out.textContent = ""; out.appendChild(working("Reading your answers."));
    try { var res = await askJSON(probeGradePrompt(c, n, qa), { max: 1500, task: "light" }); res.answers = qa.map(function (x) { return x.a; }); setProbe(n, res); }
    catch (e) { out.textContent = ""; out.appendChild(notice(aiError(e))); }
  }));
  r.appendChild(btn("I have not seen this yet", "quiet", function () { setProbe(n, { score: 0, gaps: [], misconceptions: [], note: "New to you. Read how it works, then prove it." }); }));
  b.appendChild(r); b.appendChild(out);
}
function setProbe(n, res) {
  var mm = M(n);
  var s = Math.max(0, Math.min(100, Math.round(Number(res.score) || 0)));
  mm.probe = { score: s, gaps: (res.gaps || []).map(String).slice(0, 5), misconceptions: (res.misconceptions || []).map(String).slice(0, 5), note: String(res.note || ""), answers: res.answers || [], date: today() };
  mm.score = Math.round(s * 0.6); /* a probe is evidence, not proof */
  (mm.probe.misconceptions || []).forEach(function (x) { if (x && mm.miscon.indexOf(x) < 0) mm.miscon.push(x); });
  save(); render();
}
function conceptCards(c, n) {
  var items = (n.must || []).map(function (t, j) { var ix = t.indexOf(":"); return ix > 0 ? { id: uid() + "_" + j, prompt: t.slice(0, ix).trim(), answer: t.slice(ix + 1).trim().slice(0, 400), note: "", verse: false } : null; }).filter(Boolean);
  if (items.length < 2) { toast("Not enough terms to make cards.", true); return; }
  if (S.sets.some(function (s) { return s.fromConcept === n.id; })) { toast("These are already flashcards in this class."); return; }
  S.sets.push({ id: uid(), courseId: c.id, name: n.title.slice(0, 60), kind: "What does this mean?", items: items, fromConcept: n.id });
  save(); paintSide(); toast(plural(items.length, "card") + " added to Flashcards and Learn.");
}
