/* Study Desk — hard questions with a Socratic grader.
   DOK 3-4 only, in four archetypes: A mechanism, B error analysis,
   C synthesis, D construction. Each answer is scored on accuracy,
   completeness and edge cases. A weak answer gets one targeted counter-question,
   and the student must revise before the full explanation unlocks (or after
   three honest tries). Results feed the concept's mastery record. */
"use strict";

var R = { nodeId: null, q: null, tries: [], state: "idle" }; /* idle | asking | answering | grading | done */
var PASS = function (g) { return g.accuracy >= 3 && g.completeness >= 3 && g.edge >= 2; };
var MAX_TRIES = 3;

function viewRecall(m) {
  var c = course();
  var n = S.recallNode ? conceptById(S.recallNode) : null;
  if (n && n.courseId !== c.id) n = null;
  if (!n) {
    if (R.nodeId) { var keep = conceptById(R.nodeId); if (keep && keep.courseId === c.id) n = keep; }
    if (!n) n = nextConcept(c.id);
  }
  if (!n) {
    head(m, c.name + ": hard questions", "Questions that make you explain, repair, connect and construct. They come from your concept map.");
    empty(m, "Build a concept tree for a unit first. Each concept then gets hard questions aimed at how well you know it.", btn("Open the concept map", "primary", function () { go("concepts"); }));
    return;
  }
  if (R.nodeId !== n.id) { R = { nodeId: n.id, q: null, tries: [], state: "idle" }; }
  S.recallNode = n.id;
  head(m, n.title, "Hard questions · " + c.name, [
    btn("Concept map", "sm quiet", function () { S.recallNode = null; S.openConcept = n.id; go("concepts"); }),
    btn("Another concept", "sm quiet", function () { var nx = nextConcept(c.id, n.id); if (nx) { S.recallNode = nx.id; R = { nodeId: nx.id, q: null, tries: [], state: "idle" }; save(); render(); } }),
    focusBtn()
  ]);
  var r0 = el("div", "row"); r0.appendChild(mtagEl(n)); var mm = M(n);
  if (mm.score != null) r0.appendChild(el("span", "small muted tnum", "Score " + mm.score + " of 100"));
  m.appendChild(r0);
  if (!hasKey()) { needKey(m, "Hard questions"); return; }
  var slot = el("div", "dok"); slot.id = "dokSlot"; slot.style.marginTop = "24px"; m.appendChild(slot);
  if (!R.q) return askDok(c, n, slot);
  paintDok(c, n, slot);
}

function nextArch(n) {
  var h = M(n).hist || [], order = ["A", "B", "C", "D"];
  /* lean on error analysis when misconceptions are on record */
  if ((M(n).miscon || []).length && h.length % 3 === 2) return "B";
  return order[h.length % 4];
}
function neighboursOf(n) {
  var t = treeFor(n.unitId); if (!t) return "";
  var pre = prereqsOf(n).map(function (p) { return p.title; });
  var after = t.nodes.filter(function (x) { return (x.prereq || []).indexOf(n.id) >= 0; }).map(function (x) { return x.title; });
  return pre.concat(after).slice(0, 6).join(", ");
}

async function askDok(c, n, slot) {
  R.state = "asking"; slot.textContent = ""; slot.appendChild(working("Writing a hard question on " + n.title + "."));
  var arch = nextArch(n), u = unitById(n.unitId);
  var ctx = u ? unitContext(c, u, 8000) : ctxText(relevant(c.id, n.title + " " + (n.principles || []).join(" "), 8000));
  var asked = (M(n).hist || []).map(function (h) { return h.stem.slice(0, 100); });
  if (ctl) { try { ctl.abort(); } catch (e) {} } ctl = new AbortController();
  try {
    var q = await askJSON(dokPrompt(c, n, arch, ctx, memoryLine(c.id), asked, neighboursOf(n)), { max: 4000, signal: ctl.signal });
    if (!q || !q.stem || !q.model_answer) throw new Error("that question came back unusable; try again");
    q.archetype = ARCH[q.archetype] ? q.archetype : arch;
    q.rubric = q.rubric || {}; ["accuracy", "completeness", "edge"].forEach(function (k) { q.rubric[k] = String(q.rubric[k] || ""); });
    R.q = q; R.tries = []; R.state = "answering"; R.draft = "";
    if ($("dokSlot") === slot) paintDok(c, n, slot);
  } catch (e) {
    if (e && e.name === "AbortError") return;
    R.state = "idle"; slot.textContent = ""; slot.appendChild(notice(aiError(e))); slot.appendChild(btn("Try again", "", function () { askDok(c, n, slot); }));
  }
}

function paintDok(c, n, slot) {
  slot.textContent = "";
  var q = R.q, done = R.state === "done";
  slot.appendChild(el("div", "arch", "Archetype " + q.archetype + " · " + ARCH[q.archetype][0]));
  if (q.stimulus && String(q.stimulus).trim()) slot.appendChild(el("div", "q-stimulus", String(q.stimulus)));
  slot.appendChild(el("div", "q-stem", String(q.stem)));

  R.tries.forEach(function (t, i) {
    var g = t.g, box = el("div");
    box.appendChild(el("div", "attempts", "Attempt " + (i + 1)));
    var you = el("p", "small"); you.style.whiteSpace = "pre-wrap"; you.style.color = "var(--ink-2)"; you.textContent = t.answer; box.appendChild(you);
    box.appendChild(axes(g));
    if (g.praise) box.appendChild(el("p", "small", g.praise));
    if (!PASS(g) && g.pushback && (i < R.tries.length - 1 || !done)) { var pb = el("div", "pushback"); pb.appendChild(el("span", "pl", i === R.tries.length - 1 ? "Before you see the answer" : "Pushback")); pb.appendChild(document.createTextNode(String(g.pushback))); box.appendChild(pb); }
    slot.appendChild(box);
  });

  if (!done) {
    var left = MAX_TRIES - R.tries.length;
    var ta = document.createElement("textarea"); ta.id = "dokAnswer"; ta.rows = 7;
    ta.placeholder = R.tries.length ? "Revise your answer. Deal with the pushback directly." : "Answer in full sentences. Explain the steps, not just the conclusion.";
    ta.value = R.draft || (R.tries.length ? R.tries[R.tries.length - 1].answer : "");
    ta.oninput = function () { R.draft = ta.value; };
    slot.appendChild(ta);
    var r = el("div", "row"); r.style.marginTop = "10px";
    var sb = btn(R.tries.length ? "Submit my revision" : "Submit", "primary", function () { submitDok(c, n, slot, ta.value.trim(), sb); });
    r.appendChild(sb);
    r.appendChild(el("span", "attempts", "Attempt " + (R.tries.length + 1) + " of " + MAX_TRIES + (left === 1 ? ". The explanation unlocks after this one." : ". The explanation unlocks when you pass.")));
    slot.appendChild(r);
    if (R.state === "grading") { sb.disabled = true; slot.appendChild(working("Grading against the rubric.")); }
    return;
  }
  revealDok(c, n, slot);
}

function axes(g) {
  var a = el("div", "axes");
  [["Accuracy", g.accuracy, 3], ["Logical completeness", g.completeness, 3], ["Edge cases", g.edge, 2]].forEach(function (x) {
    var d = el("div"); d.appendChild(el("div", "an", x[0] + (x[1] >= x[2] ? "" : " · below the bar")));
    var v = el("div", "av", String(x[1])); v.appendChild(el("small", null, " / 4")); d.appendChild(v); a.appendChild(d);
  });
  return a;
}

async function submitDok(c, n, slot, answer, sb) {
  if (answer.length < 25) { toast("Write a full answer first, a few sentences at least.", true); return; }
  var prev = R.tries[R.tries.length - 1];
  if (prev && norm(prev.answer) === norm(answer)) { toast("Change your answer first. Respond to the pushback.", true); return; }
  R.state = "grading"; R.draft = answer; paintDok(c, n, slot);
  try {
    var g = await askJSON(gradePrompt(c, n, R.q, answer, R.tries.map(function (t) { return { answer: t.answer, pushback: t.g.pushback }; })), { max: 1500 });
    if (!g || g.accuracy == null) throw new Error("the grade came back unusable; try again");
    ["accuracy", "completeness", "edge"].forEach(function (k) { g[k] = Math.max(0, Math.min(4, Math.round(Number(g[k]) || 0))); });
    g.pushback = String(g.pushback || ""); g.misconception = String(g.misconception || ""); g.praise = String(g.praise || "");
    R.tries.push({ answer: answer, g: g }); R.draft = "";
    if (PASS(g) || R.tries.length >= MAX_TRIES) { finishDok(c, n); render(); return; }
    R.state = "answering";
  } catch (e) { R.state = "answering"; toast(aiError(e), true); }
  if ($("dokSlot") === slot) paintDok(c, n, slot);
}

function finishDok(c, n) {
  R.state = "done";
  var last = R.tries[R.tries.length - 1].g, pass = PASS(last), k = R.tries.length;
  var total = last.accuracy + last.completeness + last.edge;
  var q = pass ? (k === 1 ? (total >= 11 ? 5 : 4) : 3) : (total >= 6 ? 2 : 1);
  var target = pass ? [100, 82, 68][k - 1] * (0.7 + 0.3 * total / 12) : total / 12 * 45;
  var mis = ""; R.tries.forEach(function (t) { if (t.g.misconception) mis = t.g.misconception; });
  updateMastery(n, q, target, mis);
  var mm = M(n);
  mm.hist = (mm.hist || []).concat([{ date: today(), arch: R.q.archetype, stem: String(R.q.stem).slice(0, 240), pass: pass, tries: k, s: [last.accuracy, last.completeness, last.edge] }]).slice(-12);
  recordAnswer(pass, "DOK");
  save(); paintSide();
}

function revealDok(c, n, slot) {
  var last = R.tries[R.tries.length - 1], pass = PASS(last.g), q = R.q;
  var v = el("div", "verdict"); v.style.marginTop = "16px";
  v.appendChild(el("span", "mark " + (pass ? "green" : "pink"), pass ? (R.tries.length === 1 ? "Passed first time" : "Passed after revising") : "Not yet. Study this, then try a fresh one"));
  slot.appendChild(v);
  var rv = el("div", "reveal");
  rv.appendChild(el("span", "exlabel", "Full-credit answer"));
  String(q.model_answer).split(/\n{2,}/).forEach(function (p) { rv.appendChild(el("p", null, p)); });
  if ((q.key_points || []).length) { rv.appendChild(el("span", "exlabel", "What the grader looked for")); var ul = el("ul", "points"); q.key_points.forEach(function (x) { ul.appendChild(el("li", null, x)); }); rv.appendChild(ul); }
  if (q.rubric && q.rubric.edge) { rv.appendChild(el("span", "exlabel", "The edge case")); rv.appendChild(el("p", null, q.rubric.edge)); }
  slot.appendChild(rv);
  var mis = R.tries.map(function (t) { return t.g.misconception; }).filter(Boolean);
  if (mis.length) { var d = el("div", "miscon"); d.style.marginTop = "12px"; d.appendChild(el("b", null, "Logged misconception. ")); d.appendChild(document.createTextNode(mis[mis.length - 1] + ". The next questions will test it.")); slot.appendChild(d); }
  var r = el("div", "row"); r.style.marginTop = "16px";
  var nb = btn("Next hard question", "primary", function () { R.q = null; R.tries = []; R.state = "idle"; render(); });
  r.appendChild(nb);
  r.appendChild(btn("Next concept", "", function () { var nx = nextConcept(c.id, n.id); if (nx) { S.recallNode = nx.id; R = { nodeId: nx.id, q: null, tries: [], state: "idle" }; save(); render(); } }));
  slot.appendChild(r);
}
