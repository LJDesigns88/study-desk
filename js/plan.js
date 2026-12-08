/* Study Desk — spaced repetition, the nightly plan, assignments, progress. */
"use strict";

/* ── SM-2 ─────────────────────────────────────────────────────────────
   grade: 1 again, 2 hard, 3 good, 4 easy. Intervals in days. */
function gradeItem(itemId, g) {
  var p = Object.assign({ learned: 0, due: 0, reps: 0, ease: 2.5, interval: 0, lapses: 0 }, S.prog[itemId] || {});
  var q = g <= 1 ? 1 : g === 2 ? 3 : g === 3 ? 4 : 5;
  if (q < 3) { p.reps = 0; p.interval = 0; p.lapses = (p.lapses || 0) + 1; p.learned = 0; p.due = Date.now() + 10 * 60000; }
  else {
    if (p.reps === 0) p.interval = 1; else if (p.reps === 1) p.interval = g === 4 ? 4 : 3;
    else p.interval = Math.max(1, Math.round(p.interval * p.ease * (g === 2 ? 0.8 : g === 4 ? 1.3 : 1)));
    p.reps++; p.ease = Math.max(1.3, p.ease + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02)));
    p.learned = 1; p.due = Date.now() + p.interval * DAY;
  }
  p.last = Date.now();
  S.prog[itemId] = p;
  return p;
}
function recordAnswer(ok, level) {
  S.stats.answered++; if (ok) S.stats.right++;
  var d = S.stats.days[today()] || 0; S.stats.days[today()] = d + 1;
  if (level) { S.stats.byLevel = S.stats.byLevel || {}; var b = S.stats.byLevel[level] || [0, 0]; b[0]++; if (ok) b[1]++; S.stats.byLevel[level] = b; }
}
function streak() {
  var n = 0, d = 0;
  if (!S.stats.days[today()]) d = 1;
  while (S.stats.days[isoPlus(-d)]) { n++; d++; }
  return n;
}
function masteryOf(cid) {
  var items = itemsFor(cid); if (!items.length) return null;
  var sum = 0; items.forEach(function (x) { var p = P(x.item.id); if (p.learned) sum += Math.min(1, 0.4 + 0.15 * Math.min(4, p.reps)); });
  return sum / items.length;
}

/* ── assignments ─────────────────────────────────────────────────────── */
function matchCourse(name) {
  var n = norm(name); if (!n) return null;
  var best = null, bestScore = 0;
  S.courses.forEach(function (c) {
    var cn = norm(c.name), score = 0;
    if (cn === n) score = 10; else if (n.indexOf(cn) >= 0 || cn.indexOf(n) >= 0) score = 6;
    else { var a = cn.split(" "), b = n.split(" "); a.forEach(function (w) { if (w.length > 2 && b.indexOf(w) >= 0) score += 2; }); }
    if (score > bestScore) { bestScore = score; best = c; }
  });
  return bestScore >= 2 ? best : null;
}
function mergeAssignments(list) {
  var added = 0, updated = 0;
  (list || []).forEach(function (a) {
    if (!a || !a.title) return;
    var c = matchCourse(a.class || "");
    var due = /^\d{4}-\d{2}-\d{2}$/.test(a.due || "") ? a.due : "";
    var key = norm(a.title).slice(0, 60) + "|" + (c ? c.id : norm(a.class || ""));
    var ex = S.assignments.filter(function (x) { return x.key === key; })[0];
    if (ex) { if (due && ex.due !== due) { ex.due = due; updated++; } if (a.done && !ex.done) { ex.done = true; updated++; } return; }
    S.assignments.push({ id: uid(), key: key, courseId: c ? c.id : "", className: c ? "" : String(a.class || "").slice(0, 60), title: String(a.title).slice(0, 140), due: due, type: String(a.type || "other").toLowerCase(), done: !!a.done, added: today(), source: "blackbaud" });
    added++;
  });
  S.assignments.sort(function (a, b) { return (a.due || "9999") < (b.due || "9999") ? -1 : 1; });
  return { added: added, updated: updated };
}
function openAssignments(cid, within) {
  var cut = isoPlus(within == null ? 14 : within);
  return S.assignments.filter(function (a) { return !a.done && (!cid || a.courseId === cid) && (!a.due || a.due <= cut); });
}
function nextTest(cid) {
  var c = course(cid), cands = [];
  if (c.exam && daysTo(c.exam) >= 0) cands.push({ date: c.exam, title: "Test" });
  S.assignments.forEach(function (a) { if (a.courseId === cid && !a.done && /test|quiz|exam/.test(a.type + " " + norm(a.title)) && a.due && daysTo(a.due) >= 0) cands.push({ date: a.due, title: a.title }); });
  cands.sort(function (a, b) { return a.date < b.date ? -1 : 1; });
  return cands[0] || null;
}

/* ── the nightly plan ────────────────────────────────────────────────── */
function plan(cid) {
  var k = cid + "|" + today();
  if (!S.plans[k]) S.plans[k] = { date: today(), courseId: cid, items: [] };
  return S.plans[k];
}
function autoPlan(cid) {
  var pl = plan(cid), c = course(cid);
  if (pl.items.length || pl.built) return pl;
  var due = dueIn(cid).length, fresh = unlearned(cid).length;
  var test = nextTest(cid), d = test ? daysTo(test.date) : null;
  var perDay = d && d > 0 ? Math.ceil(fresh / Math.max(1, d)) : Math.min(12, fresh);
  var it = [];
  openAssignments(cid, 1).forEach(function (a) {
    it.push({ id: uid(), kind: "assignment", ref: a.id, label: (a.type === "test" || a.type === "quiz" ? "Prepare for: " : "Finish: ") + a.title, note: "Due " + whenWord(a.due) + " on Blackbaud", mins: a.type === "test" || a.type === "quiz" ? 15 : 20, done: false });
  });
  var noteToday = S.log.some(function (l) { return l.courseId === cid && l.date === today(); });
  if (hasKey() && (noteToday || (d !== null && d >= 0 && d <= 7) || openAssignments(cid, 2).length)) {
    var pk = S.packets && S.packets[cid + "|" + today()];
    var pm = pk ? packetMins(pk) : null;
    it.push({ id: uid(), kind: "packet", label: pk ? "Finish tonight's packet" : "Tonight's packet", note: pm ? "Recap " + fmtMins(pm.read) + ", practice " + fmtMins(pm.practice) + (pm.recall ? ", recall " + fmtMins(pm.recall) : "") + (pm.matching ? ", matching " + fmtMins(pm.matching) : "") : (noteToday ? "Recap 5 min, eight questions 15 min, review 5 min" : "Recap and practice on what is coming up"), mins: pm ? Math.round(pm.total) : 25, done: !!(pk && pk.done) });
  }
  var openMk = (S.mistakes || []).filter(function (x) { return x.courseId === cid && !x.fixed; }).length;
  if (openMk >= 3) it.push({ id: uid(), kind: "mistakes", label: "Fix " + plural(Math.min(openMk, 8), "old mistake"), note: "Questions you missed before. Right twice and they are gone.", mins: Math.min(10, 2 + openMk), done: false });
  var units = S.units[cid] || [], unread = units.filter(function (u) { return !S.lessons[u.id]; });
  if (unread.length && hasKey()) it.push({ id: uid(), kind: "lesson", ref: unread[0].id, label: "Read the lesson on " + unread[0].title, note: "Twelve minutes of teaching, then four check questions", mins: 12, done: false });
  if (due) it.push({ id: uid(), kind: "review", label: "Review " + plural(due, "card") + " that " + (due === 1 ? "is" : "are") + " due", note: "These are the ones you are about to forget", mins: Math.max(4, Math.round(due * 0.4)), done: false });
  if (fresh) it.push({ id: uid(), kind: "learn", label: "Learn " + plural(Math.min(perDay, fresh), "new item"), note: d && d > 0 ? "Spread so you finish all " + fresh + " before " + (test.title === "Test" ? "the test" : test.title) : "Shown, then asked, then asked again later", mins: Math.max(5, Math.round(Math.min(perDay, fresh) * 1.2)), done: false });
  if (setsFor(cid).length) it.push({ id: uid(), kind: "match", label: "One matching round", note: "Eight at a time, in test format", mins: 6, done: false });
  if (d !== null && d <= 3 && d >= 0) it.push({ id: uid(), kind: "quiz", label: "Three harder questions", note: (test.title === "Test" ? "Test" : test.title) + " is " + whenWord(test.date) + ". Connect two ideas per question.", mins: 10, done: false });
  else if (setsFor(cid).length || chunksFor(cid).length) it.push({ id: uid(), kind: "quiz", label: "Two harder questions", note: "Multiple choice that makes you connect two things", mins: 7, done: false });
  pl.items = it; pl.built = true;
  return pl;
}
function planMinutes(cid) { return plan(cid).items.filter(function (i) { return !i.done; }).reduce(function (a, i) { return a + (i.mins || 0); }, 0); }
function openCount(cid) { return plan(cid).items.filter(function (i) { return !i.done; }).length; }
/* One ranked list across every class, cut to the time you have tonight. */
var PRI = { mastery: 66, assignment: 100, cram: 98, catchup: 95, final: 92, ptest: 88, mistakesprep: 86, harder: 84, relearn: 82, learnprep: 80, packet: 70, review: 64, mistakes: 52, learn: 44, lesson: 34, match: 18, quiz: 14, custom: 60 };
function tonightList() {
  var items = [], budget = S.nightBudget || 60;
  var sched = []; try { sched = schedule(1)[0].blocks; } catch (e) {}
  S.courses.forEach(function (c) {
    var cid = c.id, pl = autoPlan(cid), prep = sched.filter(function (b) { return b.courseId === cid && ["exam", "due", "flash"].indexOf(b.kind) < 0; });
    var tomorrow = (typeof testsAhead === "function" ? testsAhead(cid, 1) : []).length > 0;
    if (tomorrow) {
      items.push({ key: "cram|" + cid, courseId: cid, kind: "cram", label: "Test tomorrow: the best 90 minutes, in order", note: "Mistakes, one practice test, the review sheet, then sleep", mins: 60, done: !!S.schedDone[today() + "|" + cid + "|cram"], setDone: function (v) { if (v) S.schedDone[today() + "|" + cid + "|cram"] = 1; else delete S.schedDone[today() + "|" + cid + "|cram"]; }, start: function () { go("cram", cid); } });
    }
    prep.forEach(function (b) {
      if (tomorrow) return;
      var k = b.kind === "mistakes" ? "mistakesprep" : b.kind === "learn" ? "learnprep" : b.kind;
      items.push({ key: b.key, courseId: cid, kind: k, label: b.label, note: "For " + b.test + ", " + whenWord(b.ref), mins: b.mins, done: b.done, setDone: function (v) { if (v) S.schedDone[b.key] = 1; else delete S.schedDone[b.key]; }, start: function () { startBlock(b); } });
    });
    pl.items.forEach(function (t) {
      if (tomorrow && t.kind !== "assignment") return;
      if (prep.length && (t.kind === "quiz" || t.kind === "match")) return;
      if (prep.some(function (b) { return b.kind === "learn"; }) && t.kind === "learn") return;
      if (prep.some(function (b) { return b.kind === "mistakes" || b.kind === "final"; }) && t.kind === "mistakes") return;
      var pri = PRI[t.kind] || 20;
      if (t.kind === "assignment") { var a = S.assignments.filter(function (x) { return x.id === t.ref; })[0]; if (a && a.due && daysTo(a.due) > 1) pri = 75; }
      items.push({ key: t.id, courseId: cid, kind: t.kind, label: t.label, note: t.note, mins: t.mins || 5, done: !!t.done, setDone: function (v) { t.done = v; }, start: planStart(t, cid) });
    });
    /* concepts whose spaced-repetition date has come up get re-proven with hard questions */
    var dueC = typeof dueConcepts === "function" && !tomorrow ? dueConcepts(cid) : [];
    if (dueC.length) {
      var mk = today() + "|" + cid + "|mastery";
      items.push({ key: mk, courseId: cid, kind: "mastery", label: "Hard questions: " + plural(dueC.length, "concept") + " due for proof", note: dueC.slice(0, 3).map(function (n) { return n.title; }).join(", "), mins: Math.min(dueC.length, 3) * 6, done: !!S.schedDone[mk], setDone: function (v) { if (v) S.schedDone[mk] = 1; else delete S.schedDone[mk]; }, start: function () { S.active = cid; S.recallNode = dueC[0].id; go("recall", cid); } });
    }
  });
  items.forEach(function (x) { x.pri = PRI[x.kind] != null ? PRI[x.kind] : 20; if (x.kind === "assignment" && /due/i.test(x.note || "") && !/tomorrow|today|overdue/.test(x.note || "")) x.pri = 75; });
  items.sort(function (a, b) { return b.pri - a.pri; });
  var now = [], later = [], used = 0;
  items.forEach(function (x) {
    var cost = x.done ? 0 : x.mins;
    if (x.pri >= 98 || x.done || used + cost <= budget || (x.pri >= 90 && used < budget)) { now.push(x); used += cost; }
    else later.push(x);
  });
  return { now: now, later: later };
}
function planStart(t, cid) {
  if (t.kind === "review") return function () { S.active = cid; startFlash(null, true); };
  if (t.kind === "learn") return function () { S.active = cid; startLearn(null, false, 20); };
  if (t.kind === "match") return function () { go("match", cid); };
  if (t.kind === "quiz") return function () { go("quiz", cid); };
  if (t.kind === "lesson") return function () { S.active = cid; S.openUnit = t.ref; go("teach"); };
  if (t.kind === "assignment") return function () { go("assignments"); };
  if (t.kind === "packet") return function () { S.packetDate = null; go("packet", cid); };
  if (t.kind === "mistakes") return function () { S.mistakeTab = "retry"; go("mistakes", cid); };
  return null;
}
function tonightSummary() {
  if (!S.courses.length) return "Add a class to get started.";
  var tl = tonightList(), n = tl.now.filter(function (x) { return !x.done; }).length, mins = tl.now.reduce(function (a, x) { return a + (x.done ? 0 : x.mins); }, 0);
  return n ? plural(n, "assignment") : "All done tonight.";
}
