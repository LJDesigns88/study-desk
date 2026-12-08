/* Study Desk — the schedule, scanning the day's work, history and test review,
   harder versions, explain-it-back, the ten-minute start, and the night-before plan. */
"use strict";

/* ── memory: what the app knows about you, fed into every question it writes ── */
function memoryLine(cid) {
  var weak = weakItems(cid, 6).map(function (x) { return x.item.prompt + " = " + x.item.answer; });
  var mk = openMistakes(cid).slice(-6).map(function (m) { return m.stem.slice(0, 100) + " (answer: " + String(m.right).slice(0, 60) + ")"; });
  var l = S.ladder[cid], bl = S.stats.byLevel || {}, lv = [];
  Object.keys(bl).forEach(function (k) { if (bl[k][0] >= 5) lv.push("level " + k + ": " + Math.round(bl[k][1] / bl[k][0] * 100) + "%"); });
  var tests = S.tests.filter(function (t) { return t.courseId === cid && t.taken; }).slice(-2).map(function (t) { var w = Object.keys(t.taken.byUnit || {}).sort(function (a, b) { var A = t.taken.byUnit[a], B = t.taken.byUnit[b]; return A[1] / A[0] - B[1] / B[0]; })[0]; return t.taken.pct + "% on " + fmtD(t.date) + (w ? ", weakest " + w : ""); });
  var out = [];
  if (weak.length) out.push("Cards they keep forgetting: " + weak.join("; "));
  if (mk.length) out.push("Questions they recently got wrong: " + mk.join(" | "));
  if (lv.length) out.push("Accuracy by difficulty: " + lv.join(", "));
  if (tests.length) out.push("Recent practice tests: " + tests.join("; "));
  if (l) out.push("Current working level: " + l.level);
  var cm = []; if (typeof conceptsFor === "function") conceptsFor(cid).forEach(function (n) { ((n.m && n.m.miscon) || []).slice(-2).forEach(function (x) { cm.push(n.title + ": " + x); }); });
  if (cm.length) out.push("Misconceptions they have shown: " + cm.slice(-8).join(" | "));
  return out.length ? "WHAT WE KNOW ABOUT THIS STUDENT (aim at this):\n" + out.join("\n") : "";
}
function memoryBlock(m, cid) {
  var b = block(m, "What Study Desk remembers about you");
  var weak = weakItems(cid, 6), mk = openMistakes(cid);
  var units = {}; S.tests.filter(function (t) { return t.courseId === cid && t.taken; }).forEach(function (t) { Object.keys(t.taken.byUnit || {}).forEach(function (u) { var x = t.taken.byUnit[u]; units[u] = units[u] || [0, 0]; units[u][0] += x[0]; units[u][1] += x[1]; }); });
  var rows = [];
  if (weak.length) rows.push(["Cards that keep slipping", weak.map(function (x) { return x.item.prompt; }).join(", ")]);
  if (mk.length) rows.push(["Open mistakes", plural(mk.length, "question") + ", oldest from " + fmtD(mk[0].date)]);
  var uk = Object.keys(units).sort(function (a, b) { return units[a][1] / units[a][0] - units[b][1] / units[b][0]; });
  if (uk.length) rows.push(["Weakest on practice tests", uk.slice(0, 2).map(function (u) { return u + " (" + Math.round(units[u][1] / units[u][0] * 100) + "%)"; }).join(", ")]);
  var l = S.ladder[cid]; if (l) rows.push(["Quiz level", l.level + ", " + LEVELS[l.level][0]]);
  var notes = S.log.filter(function (x) { return x.courseId === cid; }).length; rows.push(["Class days recorded", String(notes)]);
  rows.forEach(function (r) { var row = el("div", "lrow"); var mid = el("div"); mid.appendChild(el("div", "lrow-title", r[0])); mid.appendChild(el("div", "lrow-note", r[1])); row.appendChild(mid); b.appendChild(row); });
  b.appendChild(el("p", "small muted", "Packets, quiz questions and practice tests are written to hit these."));
}

/* ── upcoming tests ──────────────────────────────────────────────────── */
function testsAhead(cid, days) {
  var c = course(cid), out = [], seen = {};
  function add(date, title, kind) { var d = daysTo(date); if (d === null || d < 0 || d > days) return; var k = date + kind; if (seen[k]) return; seen[k] = 1; out.push({ courseId: cid, date: date, title: title, kind: kind }); }
  if (c.exam) add(c.exam, "Test", "test");
  S.assignments.forEach(function (a) { if (a.courseId !== cid || a.done || !a.due) return; var txt = a.type + " " + norm(a.title); if (/\btest\b|exam|midterm|final/.test(txt)) add(a.due, a.title, "test"); else if (/quiz/.test(txt)) add(a.due, a.title, "quiz"); });
  return out.sort(function (a, b) { return a.date < b.date ? -1 : 1; });
}

/* ── the schedule ────────────────────────────────────────────────────── */
var PREP = {
  test: [[7, "relearn", "Relearn the units on the test", 20], [6, "learn", "Learn the new cards for it", 15], [5, "ptest", "Practice test 1: find the gaps", 35], [4, "mistakes", "Fix what practice test 1 caught", 20], [3, "harder", "Hardest questions on your weakest unit", 20], [2, "ptest", "Practice test 2, timed, real format", 35], [1, "final", "Light review: mistakes and flashcards, then sleep", 25]],
  quiz: [[3, "learn", "Learn the quiz material", 15], [2, "harder", "Harder questions on it", 15], [1, "final", "Quick practice and flashcards, then sleep", 15]]
};
function schedule(days) {
  days = days || 14;
  var out = []; for (var d = 0; d < days; d++) out.push({ date: isoPlus(d), blocks: [] });
  function push(day, b) { if (day >= 0 && day < days) { b.key = out[day].date + "|" + b.courseId + "|" + b.kind + "|" + (b.ref || ""); b.done = !!S.schedDone[b.key]; out[day].blocks.push(b); } }
  S.courses.forEach(function (c) {
    testsAhead(c.id, days + 8).forEach(function (t) {
      var T = daysTo(t.date), missed = [], label = t.title === "Test" ? c.name + " test" : t.title;
      PREP[t.kind].forEach(function (s) { var day = T - s[0]; if (day >= 0) push(day, { courseId: c.id, kind: s[1], label: s[2], mins: s[3], ref: t.date, test: label }); else missed.push(s); });
      if (missed.length && T >= 1) push(0, { courseId: c.id, kind: "catchup", label: "Catch up for " + label + ": the shortest path from here", mins: Math.min(45, 15 + missed.length * 5), ref: t.date, test: label });
      if (T >= 0 && T < days) push(T, { courseId: c.id, kind: "exam", label: label, mins: 0, ref: t.date, test: label });
    });
    S.assignments.forEach(function (a) { if (a.courseId === c.id && !a.done && a.due && !/test|quiz|exam/.test(a.type)) { var dd = daysTo(a.due); if (dd >= 0) push(dd, { courseId: c.id, kind: "due", label: "Due: " + a.title, mins: 0, ref: a.id }); } });
    for (var k = 0; k < days; k++) {
      var start = k === 0 ? 0 : new Date(out[k].date + "T00:00:00").getTime(), end = new Date(out[k].date + "T23:59:59").getTime();
      var n = itemsFor(c.id).filter(function (x) { var p = P(x.item.id); return p.learned && p.due && p.due <= end && p.due >= start; }).length;
      if (n) push(k, { courseId: c.id, kind: "flash", label: "Flashcards: " + plural(n, "card") + " come due", mins: Math.max(3, Math.round(n * 0.4)), ref: "" });
    }
  });
  out.forEach(function (day) { day.mins = day.blocks.reduce(function (a, b) { return a + (b.done ? 0 : b.mins); }, 0); });
  return out;
}
function startBlock(b) {
  S.active = b.courseId;
  if (b.kind === "relearn") { S.openUnit = null; go("teach"); }
  else if (b.kind === "learn") startLearn(null, false, 20);
  else if (b.kind === "ptest") { T.test = null; go("test"); }
  else if (b.kind === "mistakes") { S.mistakeTab = "retry"; go("mistakes"); }
  else if (b.kind === "harder") { var l = ladder(); if (l.level < MAX) { l.level = Math.max(l.level, 5); } go("quiz"); }
  else if (b.kind === "final") { if (dueIn(b.courseId).length) startFlash(null, true, 25); else { S.mistakeTab = "retry"; go("mistakes"); } }
  else if (b.kind === "catchup") go("cram");
  else if (b.kind === "flash") startFlash(null, true, 40);
  else if (b.kind === "due") go("assignments");
}
function blockRow(b, onTick) {
  var c = course(b.courseId), row = el("div", "task" + (b.done ? " done" : "") + (b.kind === "exam" ? " exam" : ""));
  if (b.kind === "exam") row.appendChild(el("span", "examdot", "")); else {
    var cb = document.createElement("input"); cb.type = "checkbox"; cb.checked = b.done; cb.setAttribute("aria-label", b.label);
    cb.onchange = function () { b.done = cb.checked; if (b.done) S.schedDone[b.key] = 1; else delete S.schedDone[b.key]; row.className = "task" + (b.done ? " done" : ""); save(); if (onTick) onTick(); };
    row.appendChild(cb);
  }
  var mid = el("div"); mid.appendChild(el("div", "tl", b.kind === "exam" ? b.label : b.label));
  mid.appendChild(el("div", "tn", c.name + (b.test && b.kind !== "exam" ? ", for " + b.test + " " + whenWord(b.ref) : ""))); row.appendChild(mid);
  var right = el("div", "row");
  if (b.kind !== "exam" && b.kind !== "due") right.appendChild(btn("Start", "sm", function () { startBlock(b); }));
  if (b.kind === "exam") right.appendChild(el("span", "mark pink small", "test day"));
  if (b.mins) right.appendChild(tchip(b.mins)); row.appendChild(right);
  return row;
}
function viewSchedule(m) {
  var sch = schedule(14);
  var heavy = sch.slice(1).reduce(function (a, d) { return d.mins > (a ? a.mins : 0) ? d : a; }, null);
  head(m, "Schedule", "The next two weeks. Every test is planned backwards from its date, so the night before is light review instead of everything at once.",
    [btn("Add to my calendar", "sm", exportIcs), btn("Print", "sm quiet", function () { printPaper(schedulePaper(sch)); })]);
  var tm = el("div", "row"); tm.style.marginTop = "-8px"; tm.style.marginBottom = "18px";
  var lab = el("label", "small muted", "Study time each day"); lab.setAttribute("for", "studyTime"); tm.appendChild(lab);
  var ti = document.createElement("input"); ti.type = "time"; ti.id = "studyTime"; ti.value = S.studyTime || "19:00"; ti.style.width = "auto"; ti.onchange = function () { S.studyTime = ti.value || "19:00"; save(); toast("Calendar reminders will use " + ti.value + "."); }; tm.appendChild(ti);
  m.appendChild(tm);
  if (heavy && heavy.mins >= 60) m.appendChild(aside("Busiest day ahead: " + whenWord(heavy.date) + ", about " + heavy.mins + " minutes. Doing even 15 minutes of it today makes that night easy."));
  var any = false;
  sch.forEach(function (day, i) {
    if (!day.blocks.length && i > 1) return; any = true;
    var title = i === 0 ? "Today" : i === 1 ? "Tomorrow" : new Date(day.date + "T12:00:00").toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" });
    var tot = day.mins ? tchip(day.mins) : el("span", "small muted", day.blocks.length ? "done" : "free");
    var b = block(m, title, tot);
    if (!day.blocks.length) b.appendChild(el("p", "muted small", "Nothing scheduled."));
    day.blocks.sort(function (a, b2) { var o = { exam: 0, due: 1, catchup: 2 }; return (o[a.kind] != null ? o[a.kind] : 5) - (o[b2.kind] != null ? o[b2.kind] : 5); });
    day.blocks.forEach(function (bk) { b.appendChild(blockRow(bk, function () { var mm = day.blocks.reduce(function (a, x) { return a + (x.done ? 0 : x.mins); }, 0); tot.textContent = mm ? fmtMins(mm) : "done"; paintSide(); })); });
  });
  if (!any) empty(m, "Nothing on the schedule yet. Add test dates under Edit class, or drop a Blackbaud screenshot on Tonight, and the plan builds itself.");
}
function schedulePaper(sch) {
  var p = paper("Study schedule", "Two weeks from " + fmtLong());
  sch.forEach(function (day, i) {
    if (!day.blocks.length) return;
    var s = psec(p, (i === 0 ? "Today, " : "") + new Date(day.date + "T12:00:00").toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" }) + (day.mins ? ", about " + day.mins + " min" : ""));
    day.blocks.forEach(function (b) { var r = el("div", "mrowp"); r.appendChild(el("div", null, b.kind === "exam" ? "★" : "☐")); r.appendChild(el("div", "tag", b.mins ? b.mins + " min" : "")); var d = el("div"); d.appendChild(el("b", null, b.label)); d.appendChild(el("div", "why", course(b.courseId).name)); r.appendChild(d); s.appendChild(r); });
  });
  return p;
}
function icsEsc(s) { return String(s).replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n"); }
function icsFold(line) { var out = [], s = line; while (s.length > 74) { out.push(s.slice(0, 74)); s = " " + s.slice(74); } out.push(s); return out.join("\r\n"); }
function buildIcs(sch) {
  var now = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+/, ""), t = (S.studyTime || "19:00").replace(":", "");
  var L = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Study Desk//EN", "CALSCALE:GREGORIAN", "X-WR-CALNAME:Study Desk"];
  sch.forEach(function (day) {
    var work = day.blocks.filter(function (b) { return b.kind !== "exam" && b.kind !== "due" && !b.done; });
    if (work.length) {
      var mins = work.reduce(function (a, b) { return a + b.mins; }, 0), classes = [];
      work.forEach(function (b) { var n = course(b.courseId).name; if (classes.indexOf(n) < 0) classes.push(n); });
      L.push("BEGIN:VEVENT", "UID:study-" + day.date + "@studydesk", "DTSTAMP:" + now, "DTSTART:" + day.date.replace(/-/g, "") + "T" + t + "00", "DURATION:PT" + Math.max(10, mins) + "M",
        icsFold("SUMMARY:" + icsEsc("Study " + mins + " min: " + classes.join(", "))), icsFold("DESCRIPTION:" + icsEsc(work.map(function (b) { return "- " + course(b.courseId).name + ": " + b.label + " (" + b.mins + " min)"; }).join("\n"))),
        "BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:Study time", "TRIGGER:-PT10M", "END:VALARM", "END:VEVENT");
    }
    day.blocks.filter(function (b) { return b.kind === "exam"; }).forEach(function (b) {
      var nd = new Date(day.date + "T12:00:00"); nd.setDate(nd.getDate() + 1); var nx = nd.getFullYear() + String(nd.getMonth() + 1).padStart(2, "0") + String(nd.getDate()).padStart(2, "0");
      L.push("BEGIN:VEVENT", "UID:test-" + day.date + "-" + b.courseId + "@studydesk", "DTSTAMP:" + now, "DTSTART;VALUE=DATE:" + day.date.replace(/-/g, ""), "DTEND;VALUE=DATE:" + nx,
        icsFold("SUMMARY:" + icsEsc("TEST: " + course(b.courseId).name + ", " + b.label)),
        "BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:Test in two days", "TRIGGER:-PT30H", "END:VALARM",
        "BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:Test tomorrow", "TRIGGER:-PT6H", "END:VALARM", "END:VEVENT");
    });
  });
  L.push("END:VCALENDAR");
  return L.join("\r\n") + "\r\n";
}
function exportIcs() {
  var blob = new Blob([buildIcs(schedule(14))], { type: "text/calendar" }), a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = "study-desk-schedule.ics"; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(function () { URL.revokeObjectURL(a.href); }, 3000);
  toast("Open the downloaded file to add it to your calendar. Download it again whenever the plan changes.");
}

/* ── the night before, done as well as it can be ─────────────────────── */
function cramSteps(cid) {
  var steps = [], mk = openMistakes(cid).length, due = dueIn(cid).length, t = testsAhead(cid, 2)[0];
  var weakU = null; S.tests.filter(function (x) { return x.courseId === cid && x.taken; }).slice(-1).forEach(function (x) { weakU = Object.keys(x.taken.byUnit || {}).sort(function (a, b) { var A = x.taken.byUnit[a], B = x.taken.byUnit[b]; return A[1] / A[0] - B[1] / B[0]; })[0]; });
  if (mk) steps.push(["mistakes", "Fix your open mistakes", plural(mk, "question") + " you already got wrong once. Highest value per minute.", Math.min(15, 3 + mk)]);
  steps.push(["ptest", "One timed practice test", "In the real format. It shows you what you do not know yet, which is the only thing worth studying tonight.", 30]);
  steps.push(["review", "Read the review sheet for everything since the last test", "One page, built from your notes, packets and mistakes.", 15]);
  if (weakU) steps.push(["harder", "Hardest questions on " + weakU, "Your weakest unit on the last practice test.", 15]);
  if (due) steps.push(["flash", "Flashcards that are due", plural(due, "card") + ".", Math.max(5, Math.round(due * 0.4))]);
  steps.push(["sleep", "Stop and sleep", "Sleep is when today's studying gets stored. A tired brain on test day costs more points than the last hour of cramming gains.", 0]);
  return { steps: steps, test: t };
}
function viewCram(m) {
  var c = course(), r = cramSteps(c.id), t = r.test;
  head(m, c.name + ": the best 90 minutes", t ? (t.title === "Test" ? "The test" : t.title) + " is " + whenWord(t.date) + ". This is the order that gets the most points per minute from where you are now." : "No test in the next two days. This is still the fastest way to tighten up a class.");
  var b = block(m), total = 0;
  r.steps.forEach(function (s, i) {
    total += s[3];
    var row = el("div", "cram"); row.appendChild(el("div", "cn", String(i + 1)));
    var mid = el("div"); mid.appendChild(el("div", "tl", s[1])); mid.appendChild(el("div", "tn", s[2])); row.appendChild(mid);
    var right = el("div", "row");
    if (s[0] !== "sleep") right.appendChild(btn("Start", "sm" + (i === 0 ? " primary" : ""), function () {
      if (s[0] === "mistakes") { S.mistakeTab = "retry"; go("mistakes"); } else if (s[0] === "ptest") { T.test = null; go("test"); } else if (s[0] === "review") { S.reviewAuto = true; go("review"); } else if (s[0] === "harder") { var l = ladder(); l.level = Math.max(l.level, 5); go("quiz"); } else startFlash(null, true, 40);
    }));
    if (s[3]) right.appendChild(tchip(s[3])); row.appendChild(right); b.appendChild(row);
  });
  b.appendChild(el("p", "small muted", "About " + total + " minutes in all."));
  if (t) m.appendChild(aside("Next time, the Schedule spreads this over the week before, about 20 to 35 minutes a night, so this night is just the last step."));
}
function cramBanner(m) {
  var soon = [];
  S.courses.forEach(function (c) { testsAhead(c.id, 1).forEach(function (t) { soon.push({ c: c, t: t }); }); });
  if (!soon.length) return;
  var b = el("section", "block cramcard");
  soon.forEach(function (x) {
    var row = el("div", "row"); var mid = el("div"); mid.style.flex = "1";
    mid.appendChild(el("div", "tl", (x.t.title === "Test" ? x.c.name + " test" : x.c.name + ": " + x.t.title) + " " + whenWord(x.t.date)));
    mid.appendChild(el("div", "tn", "Here is the best order for tonight, about 90 minutes, ending with sleep."));
    row.appendChild(mid); row.appendChild(btn("Show me the plan", "sm primary", function () { go("cram", x.c.id); })); b.appendChild(row);
  });
  m.appendChild(b);
}

/* ── just ten minutes ────────────────────────────────────────────────── */
var focusT = null;
function quickTen() {
  var best = null;
  S.courses.forEach(function (c) { var t = testsAhead(c.id, 14)[0], score = (t ? 100 - daysTo(t.date) * 5 : 0) + dueIn(c.id).length + openMistakes(c.id).length * 2; if (!best || score > best.s) best = { c: c, s: score }; });
  if (!best) return;
  var cid = best.c.id; S.active = cid;
  focusTimer(10);
  if (dueIn(cid).length) startFlash(null, true, 15);
  else if (openMistakes(cid).length) { S.mistakeTab = "retry"; go("mistakes"); }
  else if (unlearned(cid).length) startLearn(null, false, 8);
  else if (hasKey()) go("quiz");
  else go("match");
  toast("Ten minutes on " + best.c.name + ". Stop when the timer ends, or keep going.");
}
function focusTimer(mins) {
  var f = $("focus"); clearInterval(focusT); var end = Date.now() + mins * 60000;
  f.className = "focus on"; f.onclick = function () { clearInterval(focusT); f.className = "focus"; };
  function tick() { var r = end - Date.now(); if (r <= 0) { clearInterval(focusT); f.textContent = "Ten minutes done. Nice. Tap to close."; f.classList.add("done"); return; } f.textContent = Math.floor(r / 60000) + ":" + String(Math.floor(r % 60000 / 1000)).padStart(2, "0") + " left. Tap to stop."; }
  tick(); focusT = setInterval(tick, 1000);
}

/* ── scan today's work ───────────────────────────────────────────────── */
var SCAN = { files: [] };
function viewScan(m) {
  head(m, "Scan today's work", "Photos of today's notes, worksheets, handouts or the board. It reads them, writes today's class note, catches homework, saves anything your teacher marked wrong, and builds tonight's packet from it.");
  if (!S.courses.length) { empty(m, "Add a class first.", btn("Add a class", "primary", addClassFlow)); return; }
  if (!hasKey()) { needKey(m, "Reading photos"); m.appendChild(aside("Free way on a Mac or iPhone: open the photo, press and hold or drag across the text to select it (Live Text), copy it, then paste it under Upload in that class's box. It is saved like any other file.")); return; }
  var b = block(m);
  var lab = el("label", "fl", "Which class"); lab.setAttribute("for", "scanClass"); b.appendChild(lab);
  var sel = document.createElement("select"); sel.id = "scanClass"; S.courses.forEach(function (c) { var o = el("option", null, c.name); o.value = c.id; if (c.id === S.active) o.selected = true; sel.appendChild(o); }); b.appendChild(sel);
  var drop = el("div", "drop"); drop.style.marginTop = "12px"; drop.appendChild(el("b", null, "Drop photos here")); drop.appendChild(el("span", "small", "Up to 8 at a time. Phone photos are fine; keep the page flat and in focus."));
  var inp = document.createElement("input"); inp.type = "file"; inp.accept = "image/*"; inp.multiple = true; inp.style.display = "none";
  var cam = document.createElement("input"); cam.type = "file"; cam.accept = "image/*"; cam.setAttribute("capture", "environment"); cam.style.display = "none";
  var list = el("div", "thumbs");
  function addFiles(fs) { fs.filter(function (f) { return /^image\//.test(f.type) || IMAGES.test(f.name); }).forEach(function (f) { if (SCAN.files.length < 8) SCAN.files.push(f); }); paintThumbs(); }
  function paintThumbs() {
    list.textContent = "";
    SCAN.files.forEach(function (f, i) { var t = el("div", "thumb"); var img = document.createElement("img"); img.alt = f.name; img.src = URL.createObjectURL(f); img.onload = function () { URL.revokeObjectURL(img.src); }; t.appendChild(img); var x = el("button", "thumbx", "×"); x.type = "button"; x.setAttribute("aria-label", "Remove " + f.name); x.onclick = function () { SCAN.files.splice(i, 1); paintThumbs(); }; t.appendChild(x); list.appendChild(t); });
    go1.disabled = !SCAN.files.length; go1.textContent = SCAN.files.length ? "Read " + plural(SCAN.files.length, "photo") : "Read the photos";
  }
  drop.onclick = function () { inp.click(); };
  inp.onchange = function () { addFiles(Array.prototype.slice.call(this.files)); this.value = ""; };
  cam.onchange = function () { addFiles(Array.prototype.slice.call(this.files)); this.value = ""; };
  wireDrop(drop, addFiles);
  b.appendChild(drop); b.appendChild(inp); b.appendChild(cam); b.appendChild(list);
  var r = el("div", "row"); r.style.marginTop = "12px";
  var go1 = btn("Read the photos", "primary", function () { runScan(sel.value, out); });
  r.appendChild(go1); r.appendChild(btn("Take photos", "", function () { cam.click(); })); b.appendChild(r);
  var out = el("div"); out.id = "scanOut"; b.appendChild(out);
  paintThumbs();
  var past = S.scans.slice().reverse().slice(0, 12);
  if (past.length) { var pb = block(m, "Earlier scans"); past.forEach(function (s) { var row = el("div", "lrow"); var mid = el("div"); mid.appendChild(el("div", "lrow-title", course(s.courseId).name + ", " + fmtD(s.date))); mid.appendChild(el("div", "lrow-note", s.summary)); row.appendChild(mid); row.appendChild(btn("Read", "sm quiet", function () { var c2 = CHUNKS.filter(function (x) { return x.fileId === s.fileId; }); openDrawer(course(s.courseId).name + ", " + fmtD(s.date), plural(s.pages, "photo"), c2.map(function (x) { return x.text; }).join("\n\n— — —\n\n") || s.summary); })); pb.appendChild(row); }); }
}
async function runScan(cid, out) {
  if (!SCAN.files.length) return;
  var c = course(cid); out.textContent = ""; out.appendChild(working("Reading " + plural(SCAN.files.length, "photo") + ". About twenty seconds."));
  try {
    var blobs = []; for (var i = 0; i < SCAN.files.length; i++) blobs.push(await toJpeg(SCAN.files[i], 1800));
    var res = parseJsonLoose(await askWithImages(scanPrompt(c, blobs.length, today()), blobs, { max: 12000 }));
    var pages = (res.pages || []).map(String); if (!pages.join("").trim()) throw new Error("could not read any text in those photos; try brighter, flatter shots");
    var fid = await storeText("Classwork " + fmtD(today()) + " (photos)" + (S.scans.some(function (s) { return s.courseId === cid && s.date === today(); }) ? " " + (S.scans.filter(function (s) { return s.courseId === cid && s.date === today(); }).length + 1) : ""), pages, pages.length, cid);
    var summary = String(res.summary || "").trim();
    var ex = S.log.filter(function (l) { return l.courseId === cid && l.date === today(); })[0];
    if (summary) { if (ex) { if (ex.text.indexOf(summary) < 0) ex.text += "\n" + summary; } else S.log.push({ id: uid(), courseId: cid, date: today(), text: summary, fromScan: true }); }
    var hw = (res.homework || []).map(function (h) { return { class: c.name, title: h.title, due: h.due, type: h.type || "homework", done: false }; });
    var mr = mergeAssignments(hw);
    var wrong = (res.marked_wrong || []).filter(function (w) { return w && w.question; });
    wrong.forEach(function (w) { logMistake({ courseId: cid, source: "Marked wrong at school", stem: String(w.question), picked: String(w.your_answer || ""), right: String(w.correct_answer || "(check with your teacher)"), why: String(w.why || "") }); });
    S.scans.push({ id: uid(), courseId: cid, date: today(), fileId: fid, pages: pages.length, summary: summary, topics: res.topics || [] });
    plan(cid).items = []; plan(cid).built = false; SCAN.files = []; save();
    out.textContent = "";
    var card = el("div", "scanres");
    card.appendChild(el("div", "tl", "Today in " + c.name));
    card.appendChild(el("p", null, summary || "Read the photos."));
    var facts = [];
    if (mr.added) facts.push(plural(mr.added, "homework item") + " added to Assignments");
    if (wrong.length) facts.push(plural(wrong.length, "question") + " your teacher marked wrong, saved to Mistakes");
    facts.push(plural(pages.length, "page") + " saved to " + c.name + " material");
    card.appendChild(el("p", "small muted", facts.join(". ") + "."));
    var rr = el("div", "row"); rr.appendChild(btn("Build tonight's packet from this", "primary", function () { S.active = cid; S.packetDate = null; delete S.packets[packetKey(cid)]; buildPacketUI(c); }));
    rr.appendChild(btn("See what it read", "", function () { var c2 = CHUNKS.filter(function (x) { return x.fileId === fid; }); openDrawer("Classwork " + fmtD(today()), c.name, c2.map(function (x) { return x.text; }).join("\n\n— — —\n\n")); }));
    card.appendChild(rr); out.appendChild(card); paintSide();
    var list = document.querySelector(".thumbs"); if (list) list.textContent = "";
  } catch (e) { out.textContent = ""; out.appendChild(notice(aiError(e))); }
}

/* ── history and review for a test ───────────────────────────────────── */
function viewReview(m) {
  var c = course(), ahead = testsAhead(c.id, 30);
  var lastTest = S.assignments.filter(function (a) { return a.courseId === c.id && a.due && daysTo(a.due) < 0 && /test|exam/.test(a.type + " " + norm(a.title)); }).map(function (a) { return a.due; }).sort().pop();
  var since = S.reviewSince && S.reviewSince[c.id] || lastTest || isoPlus(-21);
  head(m, c.name + ": history and review", "Everything you have done in this class, day by day. Pick where the next test starts and turn all of it into one review sheet.");
  var bar = el("div", "row"); bar.style.marginBottom = "16px";
  var lab = el("label", "small muted", "Covering everything since"); lab.setAttribute("for", "revSince"); bar.appendChild(lab);
  var si = document.createElement("input"); si.type = "date"; si.id = "revSince"; si.value = since; si.style.width = "auto"; si.onchange = function () { S.reviewSince = S.reviewSince || {}; S.reviewSince[c.id] = si.value; save(); render(); }; bar.appendChild(si);
  if (ahead[0]) bar.appendChild(el("span", "small muted", "Next: " + (ahead[0].title === "Test" ? "test" : ahead[0].title) + " " + whenWord(ahead[0].date)));
  m.appendChild(bar);
  var days = {};
  function add(d, kind, title, note, act) { if (!d || d < since) return; (days[d] = days[d] || []).push({ kind: kind, title: title, note: note, act: act }); }
  S.log.filter(function (l) { return l.courseId === c.id && !l.fromScan; }).forEach(function (l) { add(l.date, "note", "Class note", l.text); });
  S.scans.filter(function (s) { return s.courseId === c.id; }).forEach(function (s) { add(s.date, "scan", "Scanned classwork, " + plural(s.pages, "page"), s.summary, function () { var c2 = CHUNKS.filter(function (x) { return x.fileId === s.fileId; }); openDrawer("Classwork " + fmtD(s.date), c.name, c2.map(function (x) { return x.text; }).join("\n\n— — —\n\n") || s.summary); }); });
  Object.keys(S.packets).forEach(function (k) { var pk = S.packets[k]; if (pk.courseId !== c.id) return; var sc = packetScore(pk); add(pk.date, "packet", "Packet: " + pk.title, sc.n ? sc.r + " of " + sc.n + " right" : "not started", function () { S.packetDate = pk.date; go("packet"); }); });
  S.tests.filter(function (t) { return t.courseId === c.id; }).forEach(function (t) { add(t.date, "test", "Practice test", t.taken ? t.taken.pct + "%" : "not taken", function () { T.test = t; T.mode = t.taken ? "review" : "take"; if (!t.taken) { T.start = Date.now(); T.answers = { m: {}, c: {}, s: {} }; } go("test"); }); });
  unitsFor(c.id).forEach(function (u) { var ls = S.lessons[u.id]; if (ls && ls.made) add(ls.made, "lesson", "Lesson: " + u.title, u.checkScore ? "checks " + u.checkScore : "", function () { S.openUnit = u.id; go("teach"); }); });
  S.files.filter(function (f) { return f.courseId === c.id && f.added && !/\(photos\)/.test(f.name); }).forEach(function (f) { add(f.added, "file", "Added " + f.name, f.pages ? f.pages + " pages" : ""); });
  var mk = S.mistakes.filter(function (x) { return x.courseId === c.id && x.date >= since; });
  var keys = Object.keys(days).sort().reverse();
  var acts = block(m, "Study for the test");
  var ar = el("div", "row");
  var rs = btn("Make a review sheet from all of this", "primary", function () { makeReviewSheet(c, since, rs); });
  ar.appendChild(rs);
  ar.appendChild(btn("Practice test on it", "", function () { T.test = null; go("test"); }));
  if (mk.filter(function (x) { return !x.fixed; }).length) ar.appendChild(btn("Drill the " + plural(mk.filter(function (x) { return !x.fixed; }).length, "mistake") + " from this stretch", "", function () { S.mistakeTab = "retry"; go("mistakes"); }));
  acts.appendChild(ar);
  var g = S.reviews && S.reviews[c.id];
  if (g && g.since === since) { var p = reviewPaper(c, g); var rmin = readMins(JSON.stringify(g.topics || []) + " " + (g.must_know || []).join(" ") + " " + JSON.stringify(g.traps || [])) * 1.5, pmin = (g.practice || []).reduce(function (a, q) { return a + qMins(q); }, 0); var rl = el("div", "row small muted"); rl.appendChild(el("span", null, "Review sheet from " + fmtD(g.made) + ". Reading")); rl.appendChild(tchip(rmin)); rl.appendChild(el("span", null, "Practice")); rl.appendChild(tchip(pmin)); acts.appendChild(rl); acts.appendChild(paperActions(p, c.name + " review since " + since)); acts.appendChild(p); }
  if (S.reviewAuto && !g && hasKey()) { S.reviewAuto = false; setTimeout(function () { makeReviewSheet(c, since, rs); }, 0); }
  var tl = block(m, "Day by day", el("span", "small muted", plural(keys.length, "day")));
  if (!keys.length) tl.appendChild(el("p", "muted small", "Nothing recorded since " + fmtD(since) + ". Class notes, scans, packets and tests all show up here."));
  keys.forEach(function (d) {
    var dh = el("div", "tlday", new Date(d + "T12:00:00").toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })); tl.appendChild(dh);
    days[d].forEach(function (x) { var row = el("div", "tlrow " + x.kind); var mid = el("div"); mid.appendChild(el("div", "lrow-title", x.title)); if (x.note) mid.appendChild(el("div", "lrow-note", x.note)); row.appendChild(mid); if (x.act) row.appendChild(btn("Open", "sm quiet", x.act)); tl.appendChild(row); });
  });
}
async function makeReviewSheet(c, since, b) {
  if (!hasKey()) { toast(needAIText("The review sheet"), true); return; }
  if (b) { b.disabled = true; b.textContent = "Writing the review sheet."; }
  try {
    var notes = S.log.filter(function (l) { return l.courseId === c.id && l.date >= since; }).map(function (l) { return l.date + ": " + l.text; }).join("\n");
    var pks = Object.keys(S.packets).map(function (k) { return S.packets[k]; }).filter(function (p) { return p.courseId === c.id && p.date >= since; }).map(function (p) { return p.title + ": " + p.key_points.join("; "); }).join("\n");
    var mk = S.mistakes.filter(function (x) { return x.courseId === c.id && x.date >= since; }).map(function (x) { return x.stem + " = " + x.right; }).join("\n");
    var ctx = ctxText(relevant(c.id, notes + " " + pks, 14000));
    var res = await askJSON(reviewPrompt(c, since, notes, pks, mk, ctx, memoryLine(c.id)), { max: 12000 });
    res.practice = (res.practice || []).map(function (q) { if (q.options) { var s = sane(q); return s; } return q.prompt ? q : null; }).filter(Boolean);
    S.reviews = S.reviews || {}; S.reviews[c.id] = Object.assign(res, { since: since, made: today() }); save(); render();
  } catch (e) { if (b) { b.disabled = false; b.textContent = "Make a review sheet from all of this"; } toast(aiError(e), true); }
}
function reviewPaper(c, g) {
  var p = paper(c.name + ": review", "Everything since " + fmtD(g.since) + ".");
  if ((g.topics || []).length) { var s1 = psec(p, "What is on it"); g.topics.forEach(function (t) { var d = el("div", "box"); d.appendChild(el("b", null, t.title)); (t.points || []).length && (function () { var ul = el("ul"); t.points.forEach(function (x) { ul.appendChild(el("li", null, x)); }); d.appendChild(ul); })(); s1.appendChild(d); }); }
  if ((g.must_know || []).length) { var s2 = psec(p, "Must know cold"); var ul = el("ul"); g.must_know.forEach(function (x) { ul.appendChild(el("li", null, x)); }); s2.appendChild(ul); }
  if ((g.traps || []).length) { var s3 = psec(p, "Your traps"); g.traps.forEach(function (t) { var d = el("p"); d.appendChild(el("b", null, t.wrong + " ")); d.appendChild(document.createTextNode(t.fix)); s3.appendChild(d); }); }
  var keyRows = [];
  if ((g.practice || []).length) { var s4 = psec(p, "Mixed practice"); g.practice.forEach(function (q, i) { if (q.options) { pq(s4, i + 1, q); keyRows.push([i + 1, letterOf(q), (q.options.filter(function (o) { return o.correct; })[0] || {}).why]); } else { pq(s4, i + 1, { prompt: q.prompt }, { lines: 3 }); keyRows.push([i + 1, q.answer]); } }); }
  if (keyRows.length) { var k = psec(p, "Answer key"); k.classList.add("key"); keyRows.forEach(function (r) { pkey(k, r[0], r[1], r[2]); }); }
  return p;
}

/* ── harder versions and explain-it-back ─────────────────────────────── */
function harderButton(q, box) {
  if (!hasKey() || q.noHarder) return;
  var lv = Math.min(6, (q.level || 3) + 1); if ((q.level || 3) >= 6) return;
  var b = btn(lv >= 6 ? "Hardest version" : "Harder version", "sm", async function () {
    b.disabled = true; var w = working("Writing a harder one on the same idea."); box.appendChild(w);
    try {
      var c = course(), hq = sane(await askJSON(harderPrompt(c, q, lv, memoryLine(c.id)), { max: 3000 }));
      w.remove(); if (!hq) { toast("That came back unusable. Try again.", true); b.disabled = false; return; }
      hq.level = lv; b.remove();
      var wrap = el("div", "harder"); wrap.appendChild(el("p", "small muted", "Level " + lv + (LEVELS[lv] ? ", " + LEVELS[lv][0] : "") + ". Same idea, harder."));
      box.appendChild(wrap); showQ(hq, wrap, function (ok) { recordAnswer(ok, lv); save(); }, null, null, false, "Harder version");
    } catch (e) { w.remove(); b.disabled = false; toast(aiError(e), true); }
  });
  return b;
}
function explainPane(m, c, u, ls) {
  var b = block(m, "Explain it back");
  b.appendChild(el("p", "sub", "Explain " + u.title + " in your own words, as if you were teaching a friend who missed it. Explaining it is one of the fastest ways to find what you only think you know."));
  var ta = document.createElement("textarea"); ta.rows = 8; ta.id = "explain_" + u.id; ta.value = (ls.explain && ls.explain.text) || ""; ta.placeholder = "Start with the big idea, then the details, then an example."; b.appendChild(ta);
  var r = el("div", "row"); r.style.marginTop = "8px"; var out = el("div");
  r.appendChild(btn("Check my explanation", "primary", async function () {
    var t = ta.value.trim(); if (t.length < 40) { toast("Write a few sentences first.", true); return; }
    out.textContent = ""; out.appendChild(working("Reading your explanation."));
    try { var res = await askJSON(explainPrompt(c, u, ls, t), { max: 3000 }); ls.explain = { text: t, res: res, date: today() }; save(); paintRes(res); }
    catch (e) { out.textContent = ""; out.appendChild(notice(aiError(e))); }
  }));
  b.appendChild(r); b.appendChild(out);
  function paintRes(res) {
    out.textContent = "";
    var box = el("div", "marking"); var v = el("span", "verdict"); v.appendChild(el("span", "mark " + (res.score >= 8 ? "green" : res.score >= 5 ? "" : "pink"), (res.score || 0) + " out of 10")); box.appendChild(v);
    [["You got", res.got], ["Missing", res.missing], ["Not quite right", res.wrong]].forEach(function (s) { if (!s[1] || !s[1].length) return; box.appendChild(el("p", "small muted", s[0])); var ul = el("ul", "points"); s[1].forEach(function (x) { ul.appendChild(el("li", null, x)); }); box.appendChild(ul); });
    if (res.followup) box.appendChild(aside("Now answer this: " + res.followup));
    out.appendChild(box);
  }
  if (ls.explain && ls.explain.res) paintRes(ls.explain.res);
}

/* ── extra practice on a packet ──────────────────────────────────────── */
async function morePractice(c, pk, b) {
  b.disabled = true; b.textContent = "Writing eight harder ones.";
  try {
    var ctx = ctxText(relevant(c.id, pk.note + " " + pk.key_points.join(" "), 9000));
    var res = await askJSON(extraPrompt(c, pk, ctx, memoryLine(c.id)), { max: 8000 });
    var add = (res.practice || []).map(function (x) { if (x.type === "mc" || x.options) { var s = sane(x); if (s) s.type = "mc"; return s; } return x.prompt ? x : null; }).filter(Boolean);
    if (!add.length) throw new Error("nothing usable came back; try again");
    pk.practice = pk.practice.concat(add); pk.extra = (pk.extra || 0) + 1; pk.done = false; save(); render(); toast(plural(add.length, "more question") + " added.");
  } catch (e) { b.disabled = false; b.textContent = "Eight harder questions"; toast(aiError(e), true); }
}
