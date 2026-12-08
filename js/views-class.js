/* Study Desk — class screens: teach, learn, flashcards, matching, quiz, ask, guide, sets, material, progress. */
"use strict";

function needMaterial(m, c) {
  empty(m, "Nothing uploaded for " + c.name + " yet. Drop its folder in and this screen fills up.", btn("Upload " + c.name + " files", "primary", function () { go("material"); }));
}
function needKey(m, what) {
  if (serverMode() && !ownKey()) return plusPitch(m, what);
  var e = empty(m, what + " uses Claude, which needs your Anthropic API key.", btn("Add a key in Settings", "primary", function () { go("settings"); }));
  return e;
}

/* ── TEACH: units, lessons, slides, animation ────────────────────────── */
function unitsFor(cid) { return S.units[cid] || []; }
function unitById(id) { var out = null; Object.keys(S.units).forEach(function (k) { S.units[k].forEach(function (u) { if (u.id === id) out = u; }); }); return out; }
function unitContext(c, u, maxChars) {
  var pool;
  if (u.fileId && u.pages && u.pages[1] >= u.pages[0]) pool = CHUNKS.filter(function (x) { return x.fileId === u.fileId && x.page >= u.pages[0] && x.page <= u.pages[1]; });
  if (!pool || pool.length < 3) pool = relevant(c.id, u.title + " " + (u.keywords || []).join(" ") + " " + (u.summary || ""), maxChars || 14000);
  else pool = sampleChunks(pool, Math.ceil((maxChars || 14000) / 1800));
  return ctxText(pool);
}
function viewTeach(m) {
  var c = course();
  if (S.openUnit) { var u = unitById(S.openUnit); if (u && u.courseId === c.id) return viewLesson(m, c, u); S.openUnit = null; }
  var t = nextTest(c.id);
  head(m, c.name, t ? t.title + " " + whenWord(t.date) + ", " + fmtD(t.date) + "." : (c.teacher ? c.teacher : "No test date set."),
    [btn("Edit class", "sm quiet", function () { S.active = c.id; editGrades(); })]);
  if (!filesFor(c.id).length) { needMaterial(m, c); return; }
  var units = unitsFor(c.id);
  var right = el("div", "row");
  right.appendChild(btn(units.length ? "Map more" : "Map this class", "sm" + (units.length ? "" : " primary"), function () { mapFlow(c); }));
  var b = block(m, "Units", right);
  if (!units.length) {
    b.appendChild(el("p", "sub", "Mapping reads your material and works out the real units and how they connect. Then each one gets its own lesson, slides, animation and check questions. It takes about twenty seconds and uses your key once."));
    if (!hasKey()) b.appendChild(notice(needAIText("Mapping")));
  }
  units.forEach(function (u, i) {
    var row = el("div", "urow");
    var mid = el("div");
    var tt = el("div", "lrow-title", u.title); mid.appendChild(tt);
    mid.appendChild(el("div", "lrow-note", u.summary + (u.pages && u.pages[1] ? " Pages " + u.pages[0] + " to " + u.pages[1] + "." : "")));
    var ls = S.lessons[u.id];
    var meta = [];
    if (ls) meta.push("lesson ready"); if (ls && ls.anim) meta.push("animated"); if (u.checkScore != null) meta.push("checks " + u.checkScore);
    var tr = treeFor(u.id); if (tr) { var mc = tr.nodes.filter(function (x) { return mtag(x).cls === "mastered"; }).length; meta.push(mc + " of " + tr.nodes.length + " concepts mastered"); }
    if (meta.length) mid.appendChild(el("div", "small muted", meta.join(" · ")));
    row.appendChild(mid);
    var rr = el("div", "row");
    rr.appendChild(btn(ls ? "Open" : "Teach me", "sm" + (ls ? "" : " primary"), function () { S.openUnit = u.id; save(); render(); }));
    rr.appendChild(btn("Concepts", "sm", function () { go("concepts"); }));
    rr.appendChild(armed(btn("Remove", "sm quiet"), "Remove", "Really?", function () { S.units[c.id] = unitsFor(c.id).filter(function (x) { return x.id !== u.id; }); delete S.lessons[u.id]; save(); render(); }));
    row.appendChild(rr); b.appendChild(row);
  });
  var links = (S.unitLinks || {})[c.id] || [];
  if (links.length) { var lb = block(m, "How they connect"); links.slice(0, 12).forEach(function (l) { lb.appendChild(el("p", "linkline", l.a + " and " + l.b + ": " + l.how)); }); }
  var q = block(m, "Quick ways in");
  [["Flashcards", "flash", plural(dueIn(c.id).length, "card") + " due"], ["Learn", "learn", plural(unlearned(c.id).length, "item") + " not learned yet"], ["Quiz me", "quiz", "harder, connected questions"], ["Ask", "ask", "a question answered from your files"], ["Study guide", "guide", "plain text, printable"]].forEach(function (x) {
    var row = el("div", "lrow"); var mid = el("div"); mid.appendChild(el("div", "lrow-title", x[0])); mid.appendChild(el("div", "lrow-note", x[2])); row.appendChild(mid); row.appendChild(btn("Open", "sm", function () { go(x[1]); })); q.appendChild(row);
  });
}
function mapFlow(c) {
  var big = filesFor(c.id).filter(function (f) { return f.pages >= 40; });
  var fields = [{ k: "what", l: "What to map", type: "select", opts: [["all", "Everything in " + c.name]].concat(big.map(function (f) { return [f.id, "The book: " + f.name + " (" + f.pages + " pages)"]; })), v: big.length ? big[0].id : "all" }, { k: "note", l: "Mapping reads evenly through the material and works out units and page ranges. Then each unit can be taught.", type: "note" }];
  modal("Map", fields, function (v) { mapUnits(c, v.what === "all" ? null : v.what); }, "Map it");
}
async function mapUnits(c, fileId) {
  var m = $("main"); var w = working("Reading through the material and working out the units."); m.insertBefore(w, m.children[1]);
  try {
    if (!hasKey()) throw new Error("nokey");
    var pool = fileId ? CHUNKS.filter(function (x) { return x.fileId === fileId; }) : chunksFor(c.id);
    if (!pool.length) throw new Error("no material to map");
    var picked = sampleChunks(pool, 36).map(function (x) { return "[" + x.name + (x.page ? ", p." + x.page : "") + "]\n" + x.text.slice(0, 900); }).join("\n\n");
    var res = await askJSON(mapPrompt(c, picked, !!fileId), { max: 6000 });
    var units = ((res && res.units) || []).filter(function (u) { return u && u.title; }).map(function (u) {
      return { id: uid(), courseId: c.id, fileId: fileId || "", title: String(u.title).slice(0, 90), summary: String(u.summary || "").slice(0, 400), keywords: (u.keywords || []).slice(0, 20).map(String), pages: fileId ? [Number(u.from_page) || 0, Number(u.to_page) || 0] : null };
    });
    if (!units.length) throw new Error("could not find units in that");
    var have = unitsFor(c.id).map(function (u) { return norm(u.title); });
    var fresh = units.filter(function (u) { return have.indexOf(norm(u.title)) < 0; });
    S.units[c.id] = unitsFor(c.id).concat(fresh);
    S.unitLinks = S.unitLinks || {}; S.unitLinks[c.id] = ((S.unitLinks[c.id] || []).concat(((res && res.links) || []).map(function (l) { return { a: String(l.a || ""), b: String(l.b || ""), how: String(l.how || "") }; }))).slice(0, 40);
    S.courses.forEach(function (x) { if (x.id === c.id) { plan(c.id).items = []; plan(c.id).built = false; } });
    save(); render(); toast("Mapped " + plural(fresh.length, "unit") + ".");
  } catch (e) { w.remove(); toast(aiError(e), true); }
}

function viewLesson(m, c, u) {
  var ls = S.lessons[u.id];
  var acts = [btn("Back to " + c.name, "sm quiet", function () { S.openUnit = null; save(); render(); })];
  if (ls) acts.push(btn("Print handout", "sm", function () { var p = lessonPaper(c, u, ls); var mm = $("main"); mm.textContent = ""; head(mm, u.title, "Lesson handout", [btn("Back to the lesson", "sm quiet", function () { render(); })]); mm.appendChild(paperActions(p, u.title + " handout")); mm.appendChild(p); }));
  if (ls) acts.push(armed(btn("Rewrite", "sm quiet"), "Rewrite", "Use key again?", function () { delete S.lessons[u.id]; save(); makeLesson(c, u); }));
  head(m, u.title, u.summary, acts);
  if (!ls) {
    if (!hasKey()) { needKey(m, "Writing a lesson"); return; }
    var b = block(m);
    b.appendChild(el("p", null, "The lesson is written from your own material for this unit: the big idea, each part explained with a worked example, the traps, the terms, a review deck, and four check questions. About thirty seconds."));
    b.appendChild(btn("Write the lesson", "primary", function () { makeLesson(c, u); }));
    return;
  }
  var nav = el("div", "tabs"); var panes = {};
  var tabs = [["Lesson", "lesson"], ["Slides", "slides"], ["Animation", "anim"], ["Check yourself", "checks"], ["Explain it back", "explain"], ["Terms", "terms"]];
  var cur = S.lessonTab || "lesson";
  var lmins = { lesson: readMins(ls.big_idea + " " + (ls.sections || []).map(function (s) { return s.heading + " " + s.body + " " + (s.example || ""); }).join(" ") + " " + (ls.traps || []).map(function (t) { return t.wrong + " " + t.fix; }).join(" ")) + 1, slides: (ls.slides || []).length * 0.4, anim: 4, checks: (ls.checks || []).length * QMIN.mc, explain: 6, terms: (ls.terms || []).length * 0.2 };
  tabs.forEach(function (t) { var tb = el("button", "tab" + (cur === t[1] ? " on" : ""), t[0] + (lmins[t[1]] ? " · " + fmtMins(lmins[t[1]]) : "")); tb.type = "button"; tb.onclick = function () { S.lessonTab = t[1]; render(); }; nav.appendChild(tb); });
  m.appendChild(nav);
  if (cur === "lesson") {
    var body = el("article", "lesson");
    body.appendChild(el("p", "bigidea", ls.big_idea));
    (ls.sections || []).forEach(function (s) {
      body.appendChild(h2t(s.heading, readMins(s.body + " " + (s.example || "")) + (s.example ? 0.5 : 0)));
      String(s.body || "").split(/\n{2,}/).forEach(function (p) { if (p.trim()) body.appendChild(el("p", null, p.trim())); });
      if (s.example) { var ex = el("div", "example"); ex.appendChild(el("span", "exlabel", "Worked example")); ex.appendChild(el("p", null, s.example)); body.appendChild(ex); }
    });
    if ((ls.traps || []).length) { body.appendChild(el("h2", null, "Where people lose points")); (ls.traps).forEach(function (t) { var p = el("p", "trap"); p.appendChild(el("span", "mark pink", t.wrong)); p.appendChild(document.createTextNode(" " + t.fix)); body.appendChild(p); }); }
    if ((ls.connections || []).length) { body.appendChild(el("h2", null, "How this connects")); ls.connections.forEach(function (x) { body.appendChild(el("p", null, x)); }); }
    m.appendChild(body);
    var r = el("div", "row"); r.style.marginTop = "18px";
    r.appendChild(btn("Check yourself", "primary", function () { S.lessonTab = "checks"; render(); }));
    r.appendChild(btn("Slides", "", function () { S.lessonTab = "slides"; render(); }));
    m.appendChild(r);
  } else if (cur === "slides") {
    slideDeck(m, ls.slides || []);
  } else if (cur === "anim") {
    animPane(m, c, u, ls);
  } else if (cur === "checks") {
    checksPane(m, c, u, ls);
  } else if (cur === "explain") {
    explainPane(m, c, u, ls);
  } else if (cur === "terms") {
    var tb = block(m, "Terms in this unit", btn("Add as a set", "sm primary", function () {
      var items = (ls.terms || []).map(function (t, j) { return { id: uid() + "_" + j, prompt: String(t.term), answer: String(t.def).slice(0, 400), note: "", verse: false }; });
      if (items.length < 3) { toast("Not enough terms to make a set.", true); return; }
      S.sets.push({ id: uid(), courseId: c.id, name: u.title.slice(0, 60), kind: "What does this term mean?", items: items, fromUnit: u.id }); save(); paintSide(); toast("Set added. It is in Learn and Flashcards now.");
    }));
    (ls.terms || []).forEach(function (t) { var row = el("div", "lrow"); var mid = el("div"); mid.appendChild(el("div", "lrow-title", t.term)); mid.appendChild(el("div", "lrow-note", t.def)); row.appendChild(mid); tb.appendChild(row); });
    if (S.sets.some(function (s) { return s.fromUnit === u.id; })) tb.appendChild(el("p", "small muted", "These are already a set in this class."));
  }
}
async function makeLesson(c, u) {
  var m = $("main"); m.textContent = ""; head(m, u.title, "Writing the lesson from your material.");
  var w = working("Reading the material for this unit and writing."); m.appendChild(w);
  try {
    var logs = S.log.filter(function (l) { return l.courseId === c.id; }).slice(-3).map(function (l) { return l.text; }).join(" ");
    var res = await askJSON(lessonPrompt(c, u, unitContext(c, u, 16000), logs), { max: 14000, task: "lesson" });
    if (!res || !res.sections || !res.sections.length) throw new Error("the lesson came back empty; try again");
    res.checks = (res.checks || []).map(sane).filter(Boolean);
    res.made = today();
    S.lessons[u.id] = res; S.lessonTab = "lesson"; save(); render();
  } catch (e) { m.textContent = ""; head(m, u.title, u.summary, [btn("Back", "sm quiet", function () { S.openUnit = null; render(); })]); m.appendChild(notice(aiError(e))); m.appendChild(btn("Try again", "primary", function () { makeLesson(c, u); })); }
}
function slideDeck(m, slides) {
  if (!slides.length) { empty(m, "No slides in this lesson."); return; }
  var i = 0, box = el("div", "deck");
  var card = el("div", "slide"), foot = el("div", "row deckfoot");
  var counter = el("span", "small muted tnum");
  var prev = btn("Back", "sm", function () { if (i > 0) { i--; paint(); } }), next = btn("Next", "sm primary", function () { if (i < slides.length - 1) { i++; paint(); } });
  function paint() {
    card.textContent = ""; var s = slides[i];
    card.appendChild(el("div", "slidenum", (i + 1) + " / " + slides.length));
    card.appendChild(el("h2", null, s.title));
    var ul = el("ul"); (s.points || []).forEach(function (p) { ul.appendChild(el("li", null, p)); }); card.appendChild(ul);
    counter.textContent = ""; prev.disabled = i === 0; next.disabled = i === slides.length - 1;
  }
  foot.appendChild(prev); foot.appendChild(next); foot.appendChild(counter); foot.appendChild(el("span", "spacer")); foot.appendChild(el("span", "small muted", "arrow keys work"));
  box.appendChild(card); box.appendChild(foot); m.appendChild(box); paint();
  var key = function (e) { if (!document.body.contains(box)) { document.removeEventListener("keydown", key); return; } if (e.key === "ArrowRight") next.click(); if (e.key === "ArrowLeft") prev.click(); };
  document.addEventListener("keydown", key);
}
function animPane(m, c, u, ls) {
  var b = block(m);
  if (ls.anim) {
    var fr = document.createElement("iframe"); fr.className = "anim"; fr.setAttribute("sandbox", "allow-scripts"); fr.setAttribute("title", "Animation: " + u.title); fr.srcdoc = ls.anim; b.appendChild(fr);
    var r = el("div", "row"); r.style.marginTop = "10px";
    r.appendChild(armed(btn("Make a different one", "sm quiet"), "Make a different one", "Use key again?", function () { ls.anim = ""; save(); animBuild(c, u, ls); }));
    b.appendChild(r);
  } else {
    b.appendChild(el("p", null, "An animation of this unit is built on request: a few steps you click through, with a caption for each, and usually something to drag or change. It uses your key once and takes about a minute."));
    if (!hasKey()) b.appendChild(notice(needAIText("Animation")));
    else b.appendChild(btn("Animate it", "primary", function () { animBuild(c, u, ls); }));
  }
}
async function animBuild(c, u, ls) {
  var m = $("main"); var w = working("Building the animation. About a minute."); m.appendChild(w);
  try {
    var html = await callClaude(animationPrompt(c, u, ls), { max: 16000 });
    html = html.replace(/^```html\s*/i, "").replace(/```\s*$/, "").trim();
    var i = html.search(/<!doctype html>|<html/i); if (i > 0) html = html.slice(i);
    if (!/<html/i.test(html) || html.length < 400) throw new Error("the animation came back incomplete; try again");
    ls.anim = html; save(); render();
  } catch (e) { w.remove(); toast(aiError(e), true); }
}
function checksPane(m, c, u, ls) {
  var checks = ls.checks || [];
  if (!checks.length) { empty(m, "No check questions came with this lesson."); return; }
  var b = block(m, "Check yourself", el("span", "small muted", "four questions, levels 3 to 5"));
  var i = 0, right = 0, slot = el("div"); b.appendChild(slot);
  function next() {
    slot.textContent = "";
    if (i >= checks.length) {
      u.checkScore = right + "/" + checks.length; save();
      slot.appendChild(el("p", "verdict", right + " of " + checks.length + "."));
      slot.appendChild(el("p", "muted", right === checks.length ? "Clean. Quiz me will push harder than this." : right >= checks.length - 1 ? "Nearly. Reread the trap you missed, then move on." : "Reread the lesson sections for the ones you missed before moving on."));
      var r = el("div", "row"); r.appendChild(btn("Again", "", function () { i = 0; right = 0; shuffle(checks); next(); })); r.appendChild(btn("Quiz me on this unit", "primary", function () { S.quizUnit = u.id; go("quiz"); })); slot.appendChild(r); return;
    }
    var q = checks[i]; q.options = shuffle(q.options.slice());
    slot.appendChild(el("p", "small muted", "Question " + (i + 1) + " of " + checks.length + (q.level ? ", level " + q.level : "")));
    showQ(q, slot, function (ok) { if (ok) right++; recordAnswer(ok, q.level || 4); save(); }, function () { i++; next(); });
  }
  next();
}

/* ── LEARN ───────────────────────────────────────────────────────────── */
function viewLearn(m) {
  var c = course();
  head(m, c.name + ": learn", "Shows you the pair, asks for it, then asks again later. Right twice and it is learned.");
  var sets = setsFor(c.id);
  if (!sets.length) { empty(m, "No sets in this class yet. Sets come from mapping and teaching a unit, from Build under Sets, or by typing them.", btn("Go to Sets", "primary", function () { go("sets"); })); return; }
  var bar = el("div", "row"); bar.style.marginBottom = "14px";
  sets.forEach(function (s, i) { var done = s.items.filter(function (it) { return P(it.id).learned; }).length; bar.appendChild(btn(s.name + " (" + done + "/" + s.items.length + "), " + fmtMins(Math.max(1, s.items.length - done) * QMIN.learn), i === 0 && !L.total ? "primary" : "", function () { startLearn(s.id, false); })); });
  bar.appendChild(btn("Everything not learned", "", function () { startLearn(null, false, 25); }));
  m.appendChild(bar);
  m.appendChild(el("div")).id = "learnProg"; m.appendChild(el("div")).id = "learnSlot";
  paintLearnProg(); if (L.queue.length) stepLearn();
}
function bankFor(setId, exclude) { var s = S.sets.filter(function (x) { return x.id === setId; })[0]; if (!s) return []; var seen = {}, o = []; s.items.forEach(function (it) { if (it.answer !== exclude && !seen[it.answer]) { seen[it.answer] = 1; o.push(it.answer); } }); return o; }
function startLearn(setId, onlyDue, limit) {
  var pool = [];
  (setId ? itemsFor(S.active).filter(function (x) { return x.set.id === setId; }) : itemsFor(S.active)).forEach(function (x) { var p = P(x.item.id); if (onlyDue) { if (p.learned && p.due && p.due <= Date.now()) pool.push(x); } else if (!p.learned) pool.push(x); });
  if (!pool.length) pool = (setId ? itemsFor(S.active).filter(function (x) { return x.set.id === setId; }) : itemsFor(S.active));
  pool = shuffle(pool); if (limit) pool = pool.slice(0, limit);
  L.queue = pool.map(function (x) { return { ref: x, streak: 0, seen: onlyDue ? 1 : 0 }; }); L.total = L.queue.length; L.learned = 0;
  S.view = "learn"; safeRender();
}
function paintLearnProg() {
  var box = $("learnProg"); if (!box) return; box.textContent = "";
  if (!L.total) { box.appendChild(el("p", "muted small", "Pick a set above.")); return; }
  box.appendChild(el("p", "small muted", L.learned + " of " + L.total + " done, " + L.queue.length + " left")); box.appendChild(swipe(L.learned / L.total, L.learned / L.total >= .8 ? "green" : ""));
}
function requeue(n) { var it = L.queue.shift(); L.queue.splice(Math.min(L.queue.length, n), 0, it); }
function stepLearn() {
  paintLearnProg(); var slot = $("learnSlot"); if (!slot) return; slot.textContent = "";
  if (!L.queue.length) {
    slot.appendChild(el("p", "verdict", L.total ? "Round finished." : "Nothing here."));
    slot.appendChild(el("p", "muted", L.total ? "All of these came back right twice. They are in Flashcards now and will come due on their own." : "Pick a set above."));
    var r = el("div", "row"); r.appendChild(btn("Matching", "primary", function () { go("match"); })); r.appendChild(btn("Tonight", "", function () { go("dashboard"); })); slot.appendChild(r); L.total = 0; paintSide(); return;
  }
  var q = L.queue[0]; if (q.seen === 0) teach(q, slot); else quizItem(q, slot);
}
function teach(q, slot) {
  var it = q.ref.item, card = el("div", "teach");
  card.appendChild(el("div", "tcat", "Learn this. " + q.ref.set.name));
  card.appendChild(el("div", "tprompt" + (it.verse ? " verse" : ""), it.prompt)); card.appendChild(el("div", "tans", it.answer)); if (it.note) card.appendChild(el("div", "tnote", it.note));
  slot.appendChild(card);
  var r = el("div", "row"); r.style.marginTop = "14px"; var b = btn("Got it, ask me", "primary", function () { q.seen = 1; stepLearn(); }); r.appendChild(b); r.appendChild(el("span", "small muted", "It comes straight back, then again later.")); slot.appendChild(r); b.focus();
  onceKey(function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); b.click(); return true; } });
}
function quizItem(q, slot) {
  var it = q.ref.item, opts = shuffle([it.answer].concat(shuffle(bankFor(q.ref.set.id, it.answer)).slice(0, 3)));
  slot.appendChild(el("p", "small muted", q.ref.set.kind)); slot.appendChild(el("div", it.verse ? "q-stimulus" : "q-stem", it.prompt));
  var done = false;
  var btns = opts.map(function (o, i) {
    var b = el("button", "choice"); b.type = "button"; b.appendChild(el("span", "ltr", String.fromCharCode(65 + i))); b.appendChild(el("span", "ct", o));
    b.onclick = function () {
      if (done) return; done = true; var ok = (o === it.answer);
      btns.forEach(function (x, j) { x.disabled = true; if (opts[j] === it.answer) x.classList.add("right"); else if (j === i) x.classList.add("wrong"); });
      var w = el("div", "why"); w.appendChild(el("b", null, ok ? "Right. " : "Not yet. The answer is highlighted. ")); w.appendChild(document.createTextNode(it.note || "")); slot.appendChild(w);
      S.drillTotal++; if (ok) S.drillRight++; recordAnswer(ok);
      if (ok) { q.streak++; if (q.streak >= 2) { L.queue.shift(); L.learned++; gradeItem(it.id, 3); } else requeue(5); }
      else { q.streak = 0; q.seen = 0; requeue(3); gradeItem(it.id, 1); }
      save();
      var r = el("div", "row"); r.style.marginTop = "14px"; var nb = btn("Next", "primary", stepLearn); r.appendChild(nb); r.appendChild(el("span", "small muted", ok && q.streak >= 2 ? "Learned. Back in a day or so." : "Comes round again.")); slot.appendChild(r); nb.focus(); paintLearnProg();
      onceKey(function (e) { if (e.key === "Enter") { nb.click(); return true; } });
    };
    return b;
  });
  btns.forEach(function (b) { slot.appendChild(b); });
  onceKey(function (e) { var k = e.key.toUpperCase(); var i = "ABCD".indexOf(k); if (i >= 0 && btns[i]) { btns[i].click(); return true; } });
}
var keyHandler = null;
function onceKey(fn) {
  if (keyHandler) document.removeEventListener("keydown", keyHandler);
  keyHandler = function (e) { if (/input|textarea|select/i.test(e.target.tagName)) return; if (fn(e)) { document.removeEventListener("keydown", keyHandler); keyHandler = null; } };
  document.addEventListener("keydown", keyHandler);
}

/* ── FLASHCARDS (SM-2) ───────────────────────────────────────────────── */
var F = { queue: [], done: 0, total: 0 };
function viewFlash(m) {
  var c = course();
  head(m, c.name + ": flashcards", "Space flips the card. Then say how it went: 1 again, 2 hard, 3 good, 4 easy. The gap before you see it again grows when you know it.");
  var all = itemsFor(c.id);
  if (!all.length) { empty(m, "No cards in this class yet. Cards come from sets.", btn("Go to Sets", "primary", function () { go("sets"); })); return; }
  var due = dueIn(c.id).length, fresh = unlearned(c.id).length;
  var bar = el("div", "row"); bar.style.marginBottom = "14px";
  bar.appendChild(btn("Due now (" + due + ")" + (due ? ", " + fmtMins(due * QMIN.flash) : ""), due ? "primary" : "", function () { startFlash(null, true); }));
  bar.appendChild(btn("New cards (" + fresh + ")" + (fresh ? ", " + fmtMins(Math.min(20, fresh) * QMIN.learn) : ""), "", function () { startFlash(null, false, 20); }));
  setsFor(c.id).forEach(function (s) { bar.appendChild(btn(s.name, "sm quiet", function () { startFlash(s.id, false, 40); })); });
  m.appendChild(bar);
  m.appendChild(el("div")).id = "flashProg"; m.appendChild(el("div")).id = "flashSlot";
  if (F.queue.length) stepFlash(); else $("flashSlot").appendChild(el("p", "muted small", due ? plural(due, "card") + " due. Start with those." : fresh ? "Nothing due. Learn some new ones, or come back tomorrow." : "Nothing due right now. Come back tomorrow."));
}
function startFlash(setId, onlyDue, limit) {
  var now = Date.now(), pool = [];
  (setId ? itemsFor(S.active).filter(function (x) { return x.set.id === setId; }) : itemsFor(S.active)).forEach(function (x) { var p = P(x.item.id); if (onlyDue) { if (p.learned && p.due && p.due <= now) pool.push(x); } else if (setId || !p.learned) pool.push(x); });
  if (!pool.length && onlyDue) { toast("Nothing due right now."); return; }
  pool = shuffle(pool); if (limit) pool = pool.slice(0, limit);
  F.queue = pool; F.done = 0; F.total = pool.length; S.view = "flash"; safeRender();
}
function stepFlash() {
  var prog = $("flashProg"), slot = $("flashSlot"); if (!slot) return; prog.textContent = ""; slot.textContent = "";
  prog.appendChild(el("p", "small muted", F.done + " of " + F.total)); prog.appendChild(swipe(F.total ? F.done / F.total : 0));
  if (!F.queue.length) {
    slot.appendChild(el("p", "verdict", "Done.")); slot.appendChild(el("p", "muted", "The ones you marked again will come back in ten minutes; the rest on the day you are about to forget them."));
    var r = el("div", "row"); r.appendChild(btn("Tonight", "primary", function () { go("dashboard"); })); r.appendChild(btn("Quiz me", "", function () { go("quiz"); })); slot.appendChild(r); F.total = 0; paintSide(); return;
  }
  var x = F.queue[0], it = x.item, p = P(it.id), flipped = false;
  var card = el("div", "fcard"); card.setAttribute("tabindex", "0"); card.setAttribute("role", "button");
  var front = el("div", "fside"); front.appendChild(el("div", "tcat", x.set.name)); front.appendChild(el("div", "tprompt" + (it.verse ? " verse" : ""), it.prompt)); front.appendChild(el("div", "small muted flip", "space to flip"));
  var back = el("div", "fside hidden"); back.appendChild(el("div", "tcat", x.set.kind)); back.appendChild(el("div", "tans", it.answer)); if (it.note) back.appendChild(el("div", "tnote", it.note));
  card.appendChild(front); card.appendChild(back);
  var grades = el("div", "grades hidden");
  function preview(g) { var t = Object.assign({}, p); var q = g <= 1 ? 1 : g === 2 ? 3 : g === 3 ? 4 : 5; if (q < 3) return "10 min"; var iv; if (t.reps === 0) iv = 1; else if (t.reps === 1) iv = g === 4 ? 4 : 3; else iv = Math.max(1, Math.round(t.interval * t.ease * (g === 2 ? 0.8 : g === 4 ? 1.3 : 1))); return iv === 1 ? "1 day" : iv + " days"; }
  [[1, "Again"], [2, "Hard"], [3, "Good"], [4, "Easy"]].forEach(function (g) {
    var b = el("button", "gbtn g" + g[0]); b.type = "button"; b.appendChild(el("span", "gl", g[1])); b.appendChild(el("span", "gi", preview(g[0])));
    b.onclick = function () { gradeItem(it.id, g[0]); recordAnswer(g[0] >= 3); S.drillTotal++; if (g[0] >= 3) S.drillRight++; F.queue.shift(); if (g[0] === 1) F.queue.push(x); else F.done++; save(); stepFlash(); };
    grades.appendChild(b);
  });
  function flip() { if (flipped) return; flipped = true; front.classList.add("hidden"); back.classList.remove("hidden"); grades.classList.remove("hidden"); }
  card.onclick = flip; card.onkeydown = function (e) { if (e.key === " " || e.key === "Enter") { e.preventDefault(); flip(); } };
  slot.appendChild(card); slot.appendChild(grades); card.focus();
  onceKey(function (e) { if (e.key === " ") { e.preventDefault(); flip(); return false; } var n = parseInt(e.key, 10); if (flipped && n >= 1 && n <= 4) { grades.children[n - 1].click(); return true; } return false; });
}

/* ── MATCHING ────────────────────────────────────────────────────────── */
function viewMatch(m) {
  var c = course();
  head(m, c.name + ": matching", "Eight prompts, one shared answer bank, the way the test does it. Each round takes about 5 minutes.");
  var sets = setsFor(c.id);
  if (!sets.length) { empty(m, "No sets yet.", btn("Go to Sets", "primary", function () { go("sets"); })); return; }
  var bar = el("div", "row"); bar.style.marginBottom = "12px";
  sets.forEach(function (s, i) { bar.appendChild(btn(s.name, i === 0 ? "primary" : "", function () { doMatch(s); })); });
  if (sets.length > 1) bar.appendChild(btn("Mixed", "", function () { doMatch({ name: "Mixed", kind: "Mixed from every set", items: itemsFor(c.id).map(function (x) { return x.item; }) }); }));
  m.appendChild(bar);
  if (S.drillTotal) m.appendChild(el("p", "small muted", S.drillRight + " right out of " + S.drillTotal + " answered in total"));
  m.appendChild(el("div")).id = "matchSlot";
  if (S.autoMatch) { var s0 = sets[0]; S.autoMatch = false; doMatch(s0); }
}
function doMatch(s) {
  var seen = {}, rows = [];
  shuffle(s.items.slice()).forEach(function (it) { if (!seen[it.answer]) { seen[it.answer] = 1; rows.push(it); } });
  rows = rows.slice(0, 8); var slot = $("matchSlot"); slot.textContent = "";
  if (rows.length < 3) { slot.appendChild(el("p", "muted", "Not enough different answers in this set to match.")); return; }
  var bank = shuffle(rows.map(function (r) { return r.answer; }));
  slot.appendChild(el("p", "small muted", s.kind));
  var cells = [];
  rows.forEach(function (r, i) {
    var row = el("div", "mrow"); row.appendChild(el("div", "mnum", String(i + 1))); row.appendChild(el("div", "mprompt" + (r.verse ? " verse" : ""), r.prompt));
    var sel = document.createElement("select"); sel.setAttribute("aria-label", "Answer for " + (i + 1)); var bl = el("option", null, "choose"); bl.value = ""; sel.appendChild(bl);
    bank.forEach(function (b, j) { var o = el("option", null, String.fromCharCode(65 + j) + ".  " + b); o.value = b; sel.appendChild(o); });
    row.appendChild(sel); cells.push({ sel: sel, row: row, data: r }); slot.appendChild(row);
  });
  var bar = el("div", "row"); bar.style.marginTop = "14px";
  var check = btn("Check these", "primary", function () {
    check.disabled = true; var right = 0;
    cells.forEach(function (x) { x.sel.disabled = true; var ok = x.sel.value === x.data.answer; if (ok) { right++; x.row.classList.add("ok"); } else { x.row.classList.add("bad"); var f = el("div", "mfix"); f.appendChild(el("b", null, "Answer: ")); f.appendChild(document.createTextNode(x.data.answer + (x.data.note ? ". " + x.data.note : ""))); x.row.appendChild(f); } recordAnswer(ok); if (!ok) gradeItem(x.data.id, 1); });
    S.drillTotal += cells.length; S.drillRight += right; save();
    var res = el("p"); res.style.marginTop = "12px"; res.appendChild(el("span", "mark " + (right === cells.length ? "green" : right >= cells.length * .7 ? "" : "pink"), right + " of " + cells.length + " right")); slot.insertBefore(res, bar); paintSide();
  });
  bar.appendChild(check); bar.appendChild(btn("New round", "", function () { doMatch(s); })); slot.appendChild(bar);
}

/* ── QUIZ ────────────────────────────────────────────────────────────── */
function ladder() { var l = S.ladder[S.active]; if (!l) { l = { level: 3, up: 0, down: 0 }; S.ladder[S.active] = l; } if (!LEVELS[l.level]) l.level = Math.max(MIN, Math.min(MAX, l.level || MIN)); return l; }
function viewQuiz(m) {
  var c = course();
  head(m, c.name + ": quiz me", "About 2 minutes a question. Multiple choice from your own material. Every wrong option is a real mistake, and you are told what each one tested. Two right in a row moves you up a level; two wrong moves you down.");
  if (!setsFor(c.id).length && !chunksFor(c.id).length) { needMaterial(m, c); return; }
  if (!hasKey()) { needKey(m, "Writing questions"); return; }
  var l = ladder();
  var bar = el("div", "row"); bar.style.marginBottom = "8px";
  for (var n = MIN; n <= MAX; n++) (function (n) { bar.appendChild(btn(LEVELS[n][0], "sm" + (n === l.level ? " primary" : ""), function () { l.level = n; l.up = 0; l.down = 0; save(); render(); })); })(n);
  m.appendChild(bar);
  m.appendChild(el("p", "small muted", "Level " + l.level + ": " + LEVELS[l.level][1] + "." + (l.up ? " One more right moves you up." : l.down ? " One more wrong moves you down." : "")));
  if (S.quizUnit) { var u = unitById(S.quizUnit); if (u) { var r0 = el("div", "row"); r0.appendChild(el("span", "small", "Focused on " + u.title)); r0.appendChild(btn("Whole class", "sm quiet", function () { S.quizUnit = null; render(); })); m.appendChild(r0); } }
  var r = el("div", "row"); r.style.marginTop = "12px"; r.style.marginBottom = "12px"; r.appendChild(btn("Give me a question", "primary", askQ)); m.appendChild(r);
  m.appendChild(el("div")).id = "qSlot";
}
function askQ() {
  var slot = $("qSlot"); if (!slot) return; slot.textContent = "";
  slot.appendChild(working("Writing a question from your material."));
  var l = ladder(), c = course(), sample = [];
  var u = S.quizUnit ? unitById(S.quizUnit) : null;
  setsFor(c.id).forEach(function (s) { shuffle(s.items.slice()).slice(0, 12).forEach(function (it) { sample.push(it.prompt + "  =>  " + it.answer); }); });
  var logs = S.log.filter(function (x) { return x.courseId === c.id; }).slice(-3).map(function (x) { return x.text; }).join(" ");
  var ctx = (u ? unitContext(c, u, 9000) : ctxText(relevant(c.id, logs + " " + shuffle(sample.slice()).slice(0, 6).join(" "), 9000))) + "\n\n" + memoryLine(c.id);
  if (ctl) { try { ctl.abort(); } catch (e) {} } ctl = new AbortController();
  askJSON(questionPrompt(c, l.level, u ? sample.filter(function (s) { return true; }) : sample, logs, ctx, S.recent), { max: 4000, signal: ctl.signal }).then(function (q) {
    q = sane(q); slot.textContent = "";
    if (!q) { slot.appendChild(notice("That came back unusable. Try again.")); slot.appendChild(btn("Try again", "", askQ)); return; }
    S.recent = (S.recent || []).concat([String(q.stem).slice(0, 120)]).slice(-20); save();
    showQ(q, slot, function (ok) {
      if (ok) { l.down = 0; l.up++; if (l.up >= 2) { l.up = 0; if (l.level < MAX) { l.level++; toast("Up to level " + l.level + ": " + LEVELS[l.level][0] + "."); } } }
      else { l.up = 0; l.down++; if (l.down >= 2) { l.down = 0; if (l.level > MIN) { l.level--; toast("Down to level " + l.level + " for now."); } } }
      recordAnswer(ok, l.level); save(); paintSide();
    }, askQ, "Next question");
  }).catch(function (e) { if (e && e.name === "AbortError") return; slot.textContent = ""; slot.appendChild(notice(aiError(e))); slot.appendChild(btn("Try again", "", askQ)); });
}
function sane(q) {
  if (!q || !q.stem || !Array.isArray(q.options)) return null;
  var ban = /^\s*(all|none|both|neither)\s+of\s+(the\s+)?(above|these)/i;
  var o = q.options.filter(function (x) { return x && x.text && String(x.text).trim() && !ban.test(x.text); });
  if (o.filter(function (x) { return x.correct; }).length !== 1 || o.length < 3) return null;
  var lens = o.map(function (x) { return String(x.text).length; }), cr = o.filter(function (x) { return x.correct; })[0];
  if (o.length === 4 && String(cr.text).length === Math.max.apply(null, lens) && String(cr.text).length > 1.6 * (lens.reduce(function (a, b) { return a + b; }, 0) - String(cr.text).length) / 3) return null;
  q.options = shuffle(o.slice(0, 4)); return q;
}
function showQ(q, slot, onAnswer, onNext, nextLabel, noLog, source) {
  if (q.stimulus && String(q.stimulus).trim()) slot.appendChild(el("div", "q-stimulus", String(q.stimulus)));
  slot.appendChild(el("div", "q-stem", String(q.stem)));
  var done = false;
  var btns = q.options.map(function (o, i) {
    var b = el("button", "choice"); b.type = "button"; b.appendChild(el("span", "ltr", String.fromCharCode(65 + i))); b.appendChild(el("span", "ct", String(o.text)));
    b.onclick = function () {
      if (done) return; done = true; var ok = !!o.correct;
      btns.forEach(function (x, j) { x.disabled = true; if (q.options[j].correct) x.classList.add("right"); else if (j === i) x.classList.add("wrong"); });
      var box = el("div", "marking"); var v = el("span", "verdict"); v.appendChild(el("span", "mark " + (ok ? "green" : "pink"), ok ? "Right" : "Not right")); box.appendChild(v);
      if (!ok && o.why) { var p1 = el("p"); p1.style.marginTop = "10px"; p1.appendChild(el("b", null, "What that option tested. ")); p1.appendChild(document.createTextNode(String(o.why))); box.appendChild(p1); }
      var cr = null; q.options.forEach(function (x) { if (x.correct) cr = x; });
      if (cr && cr.why) { var p2 = el("p"); p2.appendChild(el("b", null, ok ? "Why. " : "Why the right one is right. ")); p2.appendChild(document.createTextNode(String(cr.why))); box.appendChild(p2); }
      if (q.teaches) box.appendChild(aside(String(q.teaches)));
      if (!ok && !noLog) mistakeFromQ(q, String(o.text), source || (S.view === "quiz" ? "Quiz me" : "Check yourself"));
      if (onAnswer) onAnswer(ok);
      var hb = harderButton(q, box);
      if (!onNext) { if (hb) { var hr = el("div", "row"); hr.style.marginTop = "10px"; hr.appendChild(hb); box.appendChild(hr); } slot.appendChild(box); return; }
      var r = el("div", "row"); r.style.marginTop = "14px"; var nb = btn(nextLabel || "Next", "primary", onNext); r.appendChild(nb); if (hb) r.appendChild(hb); box.appendChild(r); slot.appendChild(box); nb.focus();
      onceKey(function (e) { if (e.key === "Enter") { nb.click(); return true; } });
    };
    return b;
  });
  btns.forEach(function (b) { slot.appendChild(b); });
  if (onNext) onceKey(function (e) { var i = "ABCD".indexOf(e.key.toUpperCase()); if (i >= 0 && btns[i]) { btns[i].click(); return true; } });
}

/* ── ASK ─────────────────────────────────────────────────────────────── */
function viewAsk(m) {
  var c = course();
  head(m, c.name + ": ask", "Answered from your own files, with the page it came from. Click a source to read the passage.");
  if (!chunksFor(c.id).length) { needMaterial(m, c); return; }
  if (!hasKey()) { needKey(m, "Ask"); return; }
  var mode = S.askMode || "ask";
  modeTabs(m, [["Ask about the material", "ask"], ["Homework help", "hw"]], mode, function (t) { S.askMode = t; render(); });
  if (mode === "hw") return homeworkHelp(m, c);
  S.chat = S.chat || {}; var hist = S.chat[c.id] = S.chat[c.id] || [];
  var thread = el("div", "thread"); m.appendChild(thread);
  function paintThread() { thread.textContent = ""; hist.slice(-12).forEach(function (h) { var row = el("div", "msg " + h.who); if (h.who === "you") row.appendChild(el("p", null, h.text)); else row.appendChild(answerNode(h.text, c.id)); thread.appendChild(row); }); }
  paintThread();
  var ta = document.createElement("textarea"); ta.rows = 3; ta.placeholder = "Why does the cell get less efficient as it grows?"; m.appendChild(ta);
  var r = el("div", "row"); r.style.marginTop = "8px";
  var send = btn("Ask", "primary", async function () {
    var q = ta.value.trim(); if (!q) return; ta.value = ""; send.disabled = true;
    hist.push({ who: "you", text: q }); paintThread();
    var w = working("Reading your files."); thread.appendChild(w);
    try { var ans = await callClaude(askPrompt(c, q, relevant(c.id, q, 10000), hist), { max: 3000 }); hist.push({ who: "tutor", text: ans }); if (hist.length > 30) hist.splice(0, hist.length - 30); save(); paintThread(); }
    catch (e) { w.remove(); thread.appendChild(notice(aiError(e))); }
    send.disabled = false; ta.focus();
  });
  r.appendChild(send); if (hist.length) r.appendChild(btn("Clear", "quiet", function () { S.chat[c.id] = []; save(); render(); }));
  m.appendChild(r);
  ta.onkeydown = function (e) { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send.click(); } };
  ta.focus();
}
function answerNode(text, cid) {
  var box = el("div", "answer");
  String(text).split(/\n{2,}/).forEach(function (para) {
    var p = el("p"), re = /\[([^\]]{2,80}?)(?:,\s*p\.?\s*(\d+))?\]/g, last = 0, mm;
    while ((mm = re.exec(para)) !== null) {
      p.appendChild(document.createTextNode(para.slice(last, mm.index)));
      var name = mm[1], page = mm[2] ? parseInt(mm[2], 10) : 0;
      var hit = CHUNKS.filter(function (x) { return x.courseId === cid && norm(x.name).indexOf(norm(name).slice(0, 20)) >= 0 && (!page || x.page === page); })[0];
      var cite = el("button", "cite", mm[0]); cite.type = "button";
      if (hit) cite.onclick = function () { showChunk(hit); }; else cite.disabled = true;
      p.appendChild(cite); last = mm.index + mm[0].length;
    }
    p.appendChild(document.createTextNode(para.slice(last))); box.appendChild(p);
  });
  return box;
}

/* ── STUDY GUIDE ─────────────────────────────────────────────────────── */
function viewGuide(m) {
  var c = course(), g = S.guides[c.id];
  var acts = [];
  if (g) {
    acts.push(btn("Download", "sm", function () { var blob = new Blob([g.text], { type: "text/plain" }); var a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = c.name.replace(/[^\w]+/g, "-") + "-study-guide.txt"; a.click(); }));
    acts.push(btn("Print", "sm", function () { var pp = paper(c.name + " study guide", "Written " + fmtD(g.made)); var d = el("div", "guidetext", g.text); pp.appendChild(d); printPaper(pp); }));
    acts.push(armed(btn("Rewrite", "sm quiet"), "Rewrite", "Use key again?", function () { delete S.guides[c.id]; save(); makeGuide(c); }));
  }
  head(m, c.name + ": study guide", g ? "Plain text, written from your material on " + fmtD(g.made) + "." : "Plain text, built from everything you have uploaded, unit by unit, with a self-check for each and a night-before list at the end.", acts);
  if (!chunksFor(c.id).length) { needMaterial(m, c); return; }
  if (!g) { if (!hasKey()) { needKey(m, "Writing a study guide"); return; } m.appendChild(btn("Write the study guide", "primary", function () { makeGuide(c); })); return; }
  var pre = el("div", "guide", g.text); m.appendChild(pre);
}
async function makeGuide(c) {
  var m = $("main"); var w = working("Reading everything for " + c.name + " and writing. About a minute."); m.appendChild(w);
  try {
    var ctx = ctxText(sampleChunks(chunksFor(c.id), 26)).slice(0, 48000);
    var text = await callClaude(guidePrompt(c, ctx, unitsFor(c.id), setsFor(c.id).map(function (s) { return s.name; })), { max: 16000 });
    S.guides[c.id] = { text: text.replace(/^#+\s*/gm, "").replace(/\*\*/g, ""), made: today() }; save(); render();
  } catch (e) { w.remove(); toast(aiError(e), true); }
}

/* ── SETS ────────────────────────────────────────────────────────────── */
function viewSets(m) {
  var c = course();
  head(m, c.name + ": sets", "A set is a list of pairs to learn. Build them from your material, take them from a lesson's terms, or type your own.",
    [btn("Build from material", "sm primary", function () { buildAll(c.id, "setSlot"); }), btn("Find terms, free", "sm", function () { if (buildFreeSets(c.id)) paintSets(); }), btn("Type a set", "sm", function () { typeSet(c); })]);
  m.appendChild(el("div")).id = "setSlot"; paintSets();
}
function paintSets() {
  var box = $("setSlot"); if (!box) return; box.textContent = "";
  var sets = setsFor(S.active);
  if (!sets.length) { box.appendChild(el("p", "muted", chunksFor(S.active).length ? "No sets yet. Build from material pulls out the pairs worth memorising." : "No sets yet. Upload material first, or type a set.")); return; }
  sets.forEach(function (s) {
    var done = s.items.filter(function (it) { return P(it.id).learned; }).length;
    var row = el("div", "setrow");
    var g = el("div"); g.appendChild(el("div", "setnote", done + " of " + s.items.length + " learned")); g.appendChild(swipe(done / s.items.length, done / s.items.length >= .8 ? "green" : "")); row.appendChild(g);
    var mid = el("div"); mid.appendChild(el("div", "setname", s.name)); mid.appendChild(el("div", "setnote", s.kind + ". " + plural(s.items.length, "item") + ".")); row.appendChild(mid);
    var a = el("div", "row");
    a.appendChild(btn("Learn", "sm", function () { startLearn(s.id, false); })); a.appendChild(btn("Cards", "sm", function () { startFlash(s.id, false, 40); })); a.appendChild(btn("Match", "sm", function () { S.autoMatch = true; go("match"); }));
    a.appendChild(btn("Print", "sm quiet", function () { showSetPaper(course(), s, "match"); }));
    a.appendChild(btn("See", "sm quiet", function () { openDrawer(s.name, s.kind, s.items.map(function (it) { return it.prompt + "\n→ " + it.answer + (it.note ? "\n   " + it.note : ""); }).join("\n\n")); }));
    a.appendChild(armed(btn("Delete", "sm quiet"), "Delete", "Really?", function () { S.sets = S.sets.filter(function (x) { return x.id !== s.id; }); save(); paintSets(); paintSide(); }));
    row.appendChild(a); box.appendChild(row);
  });
}
function typeSet(c) {
  modal("Type a set", [{ k: "name", l: "Name", ph: "Act 2 quotes" }, { k: "kind", l: "What the prompts ask", ph: "Who said this?" }, { k: "lines", l: "One pair per line, prompt and answer separated by a dash or a tab", type: "area", rows: 10, ph: "Mitochondria - makes ATP\nRibosome - builds proteins" }], function (v) {
    var items = []; String(v.lines || "").split("\n").forEach(function (ln, j) { var mm = ln.match(/^(.+?)\s*(?:\t| [-–—] |:\s)\s*(.+)$/); if (mm) items.push({ id: uid() + "_" + j, prompt: mm[1].trim(), answer: mm[2].trim(), note: "", verse: false }); });
    if (items.length < 3) { toast("Need at least three pairs, one per line, like: term - meaning", true); return; }
    S.sets.push({ id: uid(), courseId: c.id, name: (v.name || "My set").slice(0, 60), kind: (v.kind || "What goes with this?").slice(0, 80), items: items }); save(); paintSets(); paintSide(); toast("Set added.");
  }, "Add set");
}
async function buildAll(cid, progId) {
  var mine = chunksFor(cid), pb = $(progId);
  if (!mine.length) { if (pb) { pb.textContent = ""; pb.appendChild(notice("Add material to this class first.")); } return; }
  if (!hasKey()) { if (pb) { pb.textContent = ""; pb.appendChild(notice(needAIText("Building sets from your material"))); } return; }
  var slices = Math.max(1, Math.min(5, Math.ceil(mine.length / 50))), made = 0;
  for (var s = 0; s < slices; s++) {
    progLine("Reading your material and pulling out what is worth learning, part " + (s + 1) + " of " + slices + ".", s / slices, progId);
    var from = Math.floor(mine.length * s / slices), to = Math.floor(mine.length * (s + 1) / slices);
    var text = sampleChunks(mine.slice(from, to), 16).map(function (x) { return "[" + x.name + "]\n" + x.text; }).join("\n\n").slice(0, 40000);
    try {
      var res = await askJSON(setPrompt(course(cid).name, text), { max: 8000 });
      ((res && res.sets) || []).forEach(function (st) {
        var items = ((st.items) || []).filter(function (x) { return x && x.prompt && x.answer; }).map(function (x, j) { return { id: uid() + "_" + j, prompt: String(x.prompt).slice(0, 400), answer: String(x.answer).slice(0, 400), note: String(x.note || "").slice(0, 400), verse: false }; });
        if (items.length < 3) return;
        var name = String(st.name || "Set").slice(0, 60);
        if (S.sets.some(function (x) { return x.courseId === cid && norm(x.name) === norm(name); })) name += " " + (s + 2);
        S.sets.push({ id: uid(), courseId: cid, name: name, kind: String(st.kind || "What goes with this?").slice(0, 80), items: items }); made++;
      });
      save();
    } catch (e) { if (pb) { pb.textContent = ""; pb.appendChild(notice(aiError(e))); } if (e && (e.status === 429 || e.status === 401 || e.message === "nokey")) return; }
  }
  if (pb) { pb.textContent = ""; pb.appendChild(el("p", "small muted", made ? "Made " + plural(made, "set") + "." : "Nothing usable came back. If the files are blank worksheets there are no answers in them to learn.")); }
  plan(cid).items = []; plan(cid).built = false; paintSide(); if (progId === "setSlot") { render(); }
}

/* ── MATERIAL (per class) ────────────────────────────────────────────── */
function viewMaterial(m) {
  var c = course();
  head(m, c.name + ": material", "PDFs of any length, Word documents, plain text, whole folders. A long PDF is read page by page in your browser and stored in pieces with page numbers.");
  uploadBlock(m, c);
  var r = el("div", "row"); r.appendChild(btn("Map the units and teach me", "primary", function () { go("teach"); })); r.appendChild(btn("Build sets", "", function () { go("sets"); })); m.appendChild(r);
}

/* ── PROGRESS ────────────────────────────────────────────────────────── */
function viewProgress(m) {
  var c = course();
  head(m, c.name + ": progress", "What is learned, what is slipping, and how you do by difficulty.");
  var items = itemsFor(c.id), learned = items.filter(function (x) { return P(x.item.id).learned; }).length;
  var top = block(m);
  var g = el("div", "stats");
  [["Learned", learned + " of " + items.length, items.length ? Math.round(learned / items.length * 100) + "% of cards" : "no cards yet"],
   ["Accuracy", S.stats.answered ? Math.round(S.stats.right / S.stats.answered * 100) + "%" : "–", plural(S.stats.answered, "answer") + " all time"],
   ["Streak", streak() + " day" + (streak() === 1 ? "" : "s"), S.stats.days[today()] ? plural(S.stats.days[today()], "answer") + " today" : "nothing yet today"]
  ].forEach(function (s) { var st = el("div", "stat"); st.appendChild(el("div", "stat-label", s[0])); st.appendChild(el("div", "stat-value", s[1])); st.appendChild(el("div", "stat-note", s[2])); g.appendChild(st); });
  top.appendChild(g);
  var days = block(m, "Last two weeks");
  var row = el("div", "days");
  for (var k = 13; k >= 0; k--) { var iso = isoPlus(-k), n = S.stats.days[iso] || 0; var d = el("div", "day" + (n ? " on" : "")); d.title = fmtD(iso) + ": " + plural(n, "answer"); d.style.setProperty("--h", Math.min(1, n / 30)); d.appendChild(el("span", null, new Date(iso + "T12:00:00").toLocaleDateString(undefined, { weekday: "narrow" }))); row.appendChild(d); }
  days.appendChild(row);
  var bl = S.stats.byLevel || {};
  if (Object.keys(bl).length) {
    var lv = block(m, "By difficulty");
    Object.keys(bl).sort().forEach(function (k) { var b = bl[k]; var r = el("div", "grow"); r.appendChild(el("span", null, "Level " + k + (LEVELS[k] ? ", " + LEVELS[k][0] : ""))); r.appendChild(swipe(b[1] / b[0], b[1] / b[0] >= .8 ? "green" : b[1] / b[0] >= .6 ? "" : "pink")); r.appendChild(el("span", "gv", Math.round(b[1] / b[0] * 100) + "%")); lv.appendChild(r); });
    lv.appendChild(el("p", "small muted", "The drop between level 3 and level 4 is the gap between knowing the material and being able to use it. That is where test points live."));
  }
  var sets = setsFor(c.id);
  if (sets.length) {
    var sb = block(m, "By set");
    sets.forEach(function (s) { var done = s.items.filter(function (it) { return P(it.id).learned; }).length; var r = el("div", "grow"); r.appendChild(el("span", null, s.name)); r.appendChild(swipe(done / s.items.length, done / s.items.length >= .8 ? "green" : "")); r.appendChild(el("span", "gv", done + "/" + s.items.length)); sb.appendChild(r); });
  }
  memoryBlock(m, c.id);
  var slipping = items.filter(function (x) { return (P(x.item.id).lapses || 0) >= 2; }).sort(function (a, b) { return P(b.item.id).lapses - P(a.item.id).lapses; }).slice(0, 10);
  if (slipping.length) {
    var sl = block(m, "Keeps slipping");
    slipping.forEach(function (x) { var r = el("div", "lrow"); var mid = el("div"); mid.appendChild(el("div", "lrow-title", x.item.prompt)); mid.appendChild(el("div", "lrow-note", x.item.answer + " · missed " + plural(P(x.item.id).lapses, "time"))); r.appendChild(mid); sl.appendChild(r); });
    sl.appendChild(btn("Drill these", "primary", function () { F.queue = slipping.slice(); F.done = 0; F.total = slipping.length; go("flash"); }));
  }
  if (!items.length && !S.stats.answered) empty(m, "Nothing to show yet. Learn a set or answer a few questions and this fills in.");
}
