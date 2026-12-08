/* Study Desk — home screens: sign in, dashboard, week, assignments, grades, upload, settings. */
"use strict";

function render() {
  var m = $("main"); m.textContent = "";
  var v = S.view;
  if (!Store.user && Store.sb && !S.guest && v !== "auth") { if (!S.courses.length) v = "auth"; }
  document.body.classList.toggle("public", v === "auth" && serverMode());
  document.body.classList.toggle("deep", isDeep(v));
  if (v === "auth") return viewAuth(m);
  if (serverMode() && Store.sb && !Store.user) return viewAuth(m);
  if (serverMode() && Store.user && !planLive() && v !== "settings") return viewPaywall(m);
  if (!S.courses.length && ["dashboard", "scan", "review", "cram", "packet", "test", "mistakes", "learn", "flash", "match", "quiz", "teach", "ask", "guide", "log", "sets", "material", "progress", "week", "assignments", "grades", "concepts", "recall", "worksheet"].indexOf(v) >= 0) return viewWelcome(m);
  var map = { dashboard: viewDashboard, week: viewSchedule, schedule: viewSchedule, scan: viewScan, review: viewReview, cram: viewCram, assignments: viewAssignments, grades: viewGrades, upload: viewUploadAll, settings: viewSettings, welcome: viewWelcome,
    teach: viewTeach, packet: viewPacket, test: viewTest, mistakes: viewMistakes, learn: viewLearn, flash: viewFlash, match: viewMatch, quiz: viewQuiz, ask: viewAsk, guide: viewGuide, log: viewLog, sets: viewSets, material: viewMaterial, progress: viewProgress,
    concepts: viewConcepts, recall: viewRecall, worksheet: viewWorksheet };
  (map[v] || viewDashboard)(m);
}

/* Focus mode: Hard questions, worksheets and a concept you are working on
   drop the menus and keep one reading column. "Leave focus" turns it off. */
function isDeep(v) {
  if (S.deepOff) return false;
  return v === "recall" || v === "worksheet" && !!S.openWs || v === "concepts" && !!S.openConcept;
}
function focusBtn() { if (!S.deepOff) return el("span"); return btn(S.deepOff ? "Focus mode" : "Leave focus", "sm quiet", function () { S.deepOff = !S.deepOff; save(); render(); }); }

/* ── sidebar ─────────────────────────────────────────────────────────── */
function paintSide() {
  var nav = $("classNav"); nav.textContent = "";
  var classViews = ["concepts", "recall", "worksheet", "teach", "review", "cram", "packet", "test", "mistakes", "learn", "flash", "match", "quiz", "ask", "guide", "log", "sets", "material", "progress"];
  S.courses.forEach(function (c) {
    var li = document.createElement("li");
    var b = el("button", "sitem" + (c.id === S.active && classViews.indexOf(S.view) >= 0 ? " on" : "")); b.type = "button";
    b.appendChild(el("span", null, c.name));
    var nt = typeof testsAhead === "function" ? testsAhead(c.id, 7)[0] : null, dd = nt ? daysTo(nt.date) : null;
    b.appendChild(el("span", nt ? "cnt" + (dd <= 1 ? " hot" : "") : "pct", nt ? (dd === 0 ? "today" : dd === 1 ? "tmrw" : dd + "d") : (c.overall ? Math.round(c.overall) + "" : "")));
    if (nt) b.title = (nt.title === "Test" ? "Test" : nt.title) + " " + whenWord(nt.date);
    b.onclick = function () { S.active = c.id; sideNav("teach"); };
    li.appendChild(b); nav.appendChild(li);
  });
  var sec = $("classSection"); if (sec) sec.style.display = S.courses.length && classViews.indexOf(S.view) >= 0 ? "" : "none";
  $("classSectionName").textContent = course().name;
  var total = 0; try { total = tonightList().now.filter(function (x) { return !x.done; }).length; } catch (e) {}
  $("tonightCount").textContent = total ? String(total) : "";
  var mc = S.courses.length ? openMistakes(S.active).length : 0; $("mistakeCount").textContent = mc ? String(mc) : "";
  var ac = openAssignments(null, 7).length; $("assignCount").textContent = ac ? String(ac) : "";
  Array.prototype.forEach.call(document.querySelectorAll("[data-go]"), function (b) { b.classList.toggle("on", b.dataset.go === S.view); });
  $("sideDate").textContent = new Date().toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
  $("authBtn").style.display = S.view === "auth" ? "none" : "";
  var who = $("whoami");
  if (Store.user) { who.textContent = Store.user.email || "Signed in"; $("authBtn").textContent = "Sign out"; }
  else if (Store.sb) { who.textContent = "Not signed in"; $("authBtn").textContent = "Sign in"; }
  else { who.textContent = "This browser only"; $("authBtn").textContent = "About accounts"; }
  paintSync();
  var st = streak(); $("streak").textContent = st ? st + " day" + (st === 1 ? "" : "s") + " in a row" : "";
}

/* The sidebar always lands on the top of a screen, not wherever you last were inside it. */
function sideNav(v) {
  if (v === "teach") S.openUnit = null;
  if (v === "test" && T.mode !== "take") T.test = null;
  if (v === "packet") S.packetDate = null;
  if (v === "concepts") S.openConcept = null;
  if (v === "worksheet") S.openWs = null;
  if (v === "recall") S.recallNode = null;
  go(v);
}

/* ── sign in ─────────────────────────────────────────────────────────── */
function landing(m, toSignup) {
  var hero = el("section", "hero");
  var mg = el("div", "margin");
  [["For students", "Middle and high school, any class"], ["Reads your school work", "Your PDFs, photos of notes and worksheets, and Blackbaud screenshots"], ["Every night", "A short list, in order, cut to the time you have"]].forEach(function (x) { var d = el("div"); d.appendChild(el("b", null, x[0])); d.appendChild(document.createTextNode(x[1])); mg.appendChild(d); });
  hero.appendChild(mg);
  var col = el("div");
  col.appendChild(el("h1", null, "Tests, planned backwards from the date."));
  col.appendChild(el("p", "lede", "Study Desk reads what you did in class, plans each test over the week before it, and hands you a short list every night. When it's the night before anyway, it gives you the best 90 minutes, in order."));
  var r = el("div", "row"); r.appendChild(btn("Start your free trial", "primary", toSignup));
  r.appendChild(el("span", "small muted", TRIAL_DAYS + " days free, then " + PRICE_TEXT + ". Cancel any time."));
  col.appendChild(r); hero.appendChild(col); m.appendChild(hero);
  var pr = block(m, "One plan"); pr.classList.add("pricing");
  var row = el("div", "price"); var a2 = el("div"); a2.appendChild(el("div", "pname2", "Study Desk")); a2.appendChild(el("div", "pamt", PRICE_TEXT.replace(" a month", ""))); a2.appendChild(el("div", "small muted", "a month, after " + TRIAL_DAYS + " days free. Card required for the trial. Cancel any time.")); row.appendChild(a2);
  var ul = el("ul", "points"); ALL_LIST.forEach(function (x) { ul.appendChild(el("li", null, x)); }); row.appendChild(ul); pr.appendChild(row);
  var lf = el("p", "small muted legal"); var t = document.createElement("a"); t.href = "terms.html"; t.textContent = "Terms"; var pv = document.createElement("a"); pv.href = "privacy.html"; pv.textContent = "Privacy";
  lf.appendChild(t); lf.appendChild(document.createTextNode("  ·  ")); lf.appendChild(pv); m.appendChild(lf);
}
function viewAuth(m) {
  var wrap = el("div", "auth"); wrap.id = "signin";
  wrap.appendChild(el("h1", null, "Study Desk"));
  wrap.appendChild(el("p", "lede", "Put your class material in. Learn it properly. Get a specific list of work every night."));
  if (!Store.sb) {
    if (Store.libMissing()) wrap.appendChild(notice("The sign-in library did not load. Check your connection and reload the page."));
    else wrap.appendChild(el("p", "sub", "Accounts are not turned on for this copy of the site, so everything is kept in this browser. See README.txt in the site folder to turn them on."));
    wrap.appendChild(btn("Continue in this browser", "primary", function () { S.guest = true; go(S.courses.length ? "dashboard" : "welcome"); }));
    m.appendChild(wrap); return;
  }
  var mode = "in";
  var form = el("form", "authform"); form.onsubmit = function (e) { e.preventDefault(); submit(); };
  var email = document.createElement("input"); email.type = "email"; email.placeholder = "Email"; email.autocomplete = "username"; email.required = true;
  var pw = document.createElement("input"); pw.type = "password"; pw.placeholder = "Password"; pw.autocomplete = "current-password"; pw.required = true; pw.minLength = 8;
  var status = el("p", "small muted"); status.setAttribute("aria-live", "polite");
  var submitBtn = btn("Sign in", "primary", submit); submitBtn.type = "submit";
  var sw = btn("Create an account instead", "quiet", function () { mode = mode === "in" ? "up" : "in"; paint(); });
  var agree = el("label", "chk small"); var agc = document.createElement("input"); agc.type = "checkbox"; agc.id = "agree"; agree.appendChild(agc);
  var at = el("span"); at.appendChild(document.createTextNode(" I'm 13 or older and agree to the ")); var tl = document.createElement("a"); tl.href = "terms.html"; tl.target = "_blank"; tl.textContent = "Terms"; at.appendChild(tl); at.appendChild(document.createTextNode(" and ")); var pl = document.createElement("a"); pl.href = "privacy.html"; pl.target = "_blank"; pl.textContent = "Privacy Policy"; at.appendChild(pl); at.appendChild(document.createTextNode(".")); agree.appendChild(at);
  var forgot = btn("Forgot password", "quiet", async function () { if (!email.value) { status.textContent = "Type your email first."; return; } try { await Store.resetPassword(email.value.trim()); status.textContent = "Check your email for a reset link."; } catch (e) { status.textContent = e.message || "Could not send that."; } });
  function paint() { agree.style.display = mode === "up" ? "" : "none"; submitBtn.textContent = mode === "in" ? "Sign in" : "Create account"; sw.textContent = mode === "in" ? "Create an account instead" : "I already have an account"; pw.autocomplete = mode === "in" ? "current-password" : "new-password"; forgot.style.display = mode === "in" ? "" : "none"; }
  async function submit() {
    if (mode === "up") {
      var pv = pw.value, em = email.value.trim().toLowerCase();
      if (!agc.checked) { status.textContent = "Tick the box to agree first."; return; }
      if (pv.length < 8) { status.textContent = "Use at least 8 characters."; return; }
      if (em && pv.toLowerCase().indexOf(em.split("@")[0]) >= 0) { status.textContent = "Do not put your email name in your password."; return; }
      if (/^(password|12345678|qwerty|letmein)/i.test(pv)) { status.textContent = "That password is too easy to guess."; return; }
    }
    status.textContent = mode === "in" ? "Signing in." : "Creating your account."; submitBtn.disabled = true;
    try {
      if (mode === "up") {
        var r = await Store.signUp(email.value.trim(), pw.value);
        if (r && r.session) { Store.user = r.user; Store.mode = "cloud"; await afterSignIn(); }
        else { status.textContent = "Account created. Check your email to confirm it, then sign in."; mode = "in"; paint(); }
      } else { await Store.signIn(email.value.trim(), pw.value); await afterSignIn(); }
    } catch (e) { status.textContent = friendlyAuth(e); }
    submitBtn.disabled = false;
  }
  form.appendChild(email); form.appendChild(pw); form.appendChild(agree);
  var showPw = el("label", "chk small"); var spc = document.createElement("input"); spc.type = "checkbox"; spc.onchange = function () { pw.type = spc.checked ? "text" : "password"; }; showPw.appendChild(spc); showPw.appendChild(document.createTextNode(" Show password")); form.appendChild(showPw);
  var r = el("div", "row"); r.appendChild(submitBtn); r.appendChild(sw); form.appendChild(r);
  form.appendChild(forgot); form.appendChild(status);
  wrap.appendChild(form);
  wrap.appendChild(el("p", "small muted", "Your account keeps your classes, material and progress on any computer you sign in on."));
  if (!serverMode()) { var g = btn("Try it without an account", "quiet", function () { S.guest = true; go(S.courses.length ? "dashboard" : "welcome"); }); wrap.appendChild(g); }
  if (serverMode()) {
    landing(m, function () { mode = "up"; paint(); wrap.scrollIntoView({ behavior: "smooth", block: "start" }); email.focus({ preventScroll: true }); });
    var sh = el("div", "head"); sh.appendChild(el("h1", null, "Sign in or create your account")); m.appendChild(sh);
    wrap.querySelector("h1").remove(); wrap.querySelector(".lede").remove();
  }
  m.appendChild(wrap); paint(); if (!serverMode()) email.focus();
}
function friendlyAuth(e) {
  var msg = String((e && e.message) || e || "");
  if (/invalid login|invalid credentials/i.test(msg)) return "Wrong email or password.";
  if (/already registered|already exists/i.test(msg)) return "There is already an account with that email. Sign in instead.";
  if (/email not confirmed/i.test(msg)) return "Confirm your email first, using the link that was sent to you.";
  if (/password/i.test(msg) && /short|least|weak/i.test(msg)) return "Use a longer password, at least eight characters.";
  if (/rate|too many/i.test(msg)) return "Too many tries. Wait a minute.";
  if (/fetch|network/i.test(msg)) return "Could not reach the account server. Check your connection.";
  return msg || "That did not work.";
}
async function afterSignIn() {
  var localSnap = null;
  try { var raw = localStorage.getItem(KEY_STATE); if (raw) localSnap = JSON.parse(raw); } catch (e) {}
  var localChunks = [];
  try { localChunks = await IDB.all(); } catch (e) {}
  var cloud = await Store.loadState();
  if (!cloud && localSnap && localSnap.courses && localSnap.courses.length) {
    /* First sign-in on a browser that already has work in it: carry it over. */
    applyState(localSnap);
    if (localChunks.length) { try { await Store.addChunks(localChunks); CHUNKS = localChunks; } catch (e) { toast("Your classes moved to your account, but the material could not: " + (e.message || e), true); } }
    await Store.saveStateNow();
    try { localStorage.removeItem(KEY_STATE); await IDB.clear(); } catch (e) {}
    toast("Moved what was in this browser into your account.");
  } else { applyState(cloud || blankState()); CHUNKS = await Store.loadChunks(); }
  if (AI.key) {} else Store.loadKey();
  S.guest = false;
  await refreshPlan();
  go(S.courses.length ? "dashboard" : "welcome");
}

/* ── welcome ─────────────────────────────────────────────────────────── */
function viewWelcome(m) {
  head(m, "Start with a class", "Then drop that class's handouts, study guides, notes and textbook in. The rest builds from there.");
  var b = block(m);
  var r = el("div", "row"); r.appendChild(btn("Add my first class", "primary", addClassFlow)); b.appendChild(r);
  var steps = block(m, "How a night goes");
  [["Tonight", "shows four or five specific things, 25 to 40 minutes. Tick them off."],
   ["Teach me", "writes a lesson from your own material, with slides, an animation and check questions."],
   ["Learn and Flashcards", "show you a pair, ask for it, and bring it back on the day you were about to forget it."],
   ["Quiz me", "asks harder questions that make you connect two ideas, and ramps up as you get them right."],
   ["Blackbaud check-in", "takes a screenshot of your assignment center once a day and keeps the plan in step with school."]
  ].forEach(function (s) { var row = el("div", "lrow"); var mid = el("div"); mid.appendChild(el("div", "lrow-title", s[0])); mid.appendChild(el("div", "lrow-note", s[1])); row.appendChild(mid); steps.appendChild(row); });
  if (serverMode()) return;
  var k = block(m, "What needs a key");
  k.appendChild(el("p", "sub", "Reading files, learning, flashcards, matching, the nightly plan, assignments and grades all run with no key. Lessons, animations, quiz questions, study guides, Ask, building sets, and reading screenshots use Claude, which needs your own Anthropic API key under Settings."));
}
function addClassFlow() {
  modal("Add a class", [{ k: "name", l: "Class name", v: "", ph: "H Biology" }, { k: "teacher", l: "Teacher (optional)", v: "" }, { k: "exam", l: "Next test date (optional)", v: "", type: "date" }, { k: "format", l: "What the tests look like (optional)", v: "", ph: "40 matching, 10 multiple choice, 45 min" }], function (v) {
    if (!v.name.trim()) return;
    S.courses.push({ id: uid(), name: v.name.trim(), teacher: v.teacher || "", exam: v.exam || "", format: (v.format || "").trim(), grades: [], overall: 0 });
    S.active = S.courses[S.courses.length - 1].id; go("material");
    toast("Added " + v.name.trim() + ". Drop its files in.");
  }, "Add class");
}

/* ── dashboard: tonight ──────────────────────────────────────────────── */
function viewDashboard(m) {
  var tl = tonightList(), budget = S.nightBudget || 60;
  var mins = tl.now.reduce(function (a, x) { return a + (x.done ? 0 : x.mins); }, 0), left = tl.now.filter(function (x) { return !x.done; }).length;
  var h = el("div", "head dash");
  h.appendChild(el("p", "date", fmtLong()));
  h.appendChild(el("h1", null, !S.courses.length ? "Add a class to get started." : left ? plural(left, "assignment") : tl.now.length ? "All done tonight." : "Nothing due tonight."));
  var hb = el("div", "row"); hb.style.marginTop = "12px";
  hb.appendChild(btn("Just do 10 minutes", "primary", quickTen));
  hb.appendChild(btn("Schedule", "", function () { go("week"); }));
  hb.appendChild(btn("Print tonight", "quiet", function () { var n = printTonight(); if (!n && hasKey()) toast("Printed the list. Build packets to print them too."); }));
  var bsel = document.createElement("select"); bsel.id = "nightBudget"; bsel.className = "budget"; bsel.setAttribute("aria-label", "Time I have tonight");
  [[30, "I have 30 min"], [45, "I have 45 min"], [60, "I have an hour"], [90, "I have 90 min"], [120, "I have 2 hours"]].forEach(function (o) { var op = el("option", null, o[1]); op.value = String(o[0]); if (o[0] === budget) op.selected = true; bsel.appendChild(op); });
  bsel.onchange = function () { S.nightBudget = +bsel.value; save(); render(); paintSide(); };
  hb.appendChild(el("span", "spacer")); hb.appendChild(bsel);
  h.appendChild(hb); m.appendChild(h);
  planNote(m);
  cramBanner(m);
  if (tl.now.length) {
    var tot = el("span", "tchip strong", mins ? fmtMins(mins) + " total" : "done"); tot.id = "tonightTotal";
    var nb = block(m, "Do these, in this order", tot); nb.classList.add("wide");
    tl.now.forEach(function (x, i) { nb.appendChild(tonightRow(x, i + 1)); });
  }
  if (tl.later.length) {
    var det = document.createElement("details"); det.className = "later block";
    var sm = document.createElement("summary"); sm.textContent = "If you have more time: " + plural(tl.later.length, "more assignment") + ", " + fmtMins(tl.later.reduce(function (a, x) { return a + x.mins; }, 0)); det.appendChild(sm);
    tl.later.forEach(function (x) { det.appendChild(tonightRow(x)); });
    m.appendChild(det);
  }
  blackbaudCard(m);
  var cb = block(m, "Your classes");
  S.courses.forEach(function (c) {
    var t = nextTest(c.id), row = el("div", "lrow"), mid = el("div");
    mid.appendChild(el("div", "lrow-title", c.name));
    var bits = []; if (t) bits.push((t.title === "Test" ? "Test" : t.title) + " " + whenWord(t.date)); var d = dueIn(c.id).length; if (d) bits.push(plural(d, "card") + " due"); var mk = openMistakes(c.id).length; if (mk) bits.push(plural(mk, "open mistake")); if (c.overall) bits.push(c.overall.toFixed(1) + "%");
    mid.appendChild(el("div", "lrow-note", bits.join(". ") || "Nothing due.")); row.appendChild(mid);
    var r = el("div", "row");
    var noted = S.log.some(function (l) { return l.courseId === c.id && l.date === today(); });
    r.appendChild(btn(noted ? "Today's note" : "What happened today?", "sm quiet", function () { go("log", c.id); }));
    if (hasKey() && noted) r.appendChild(btn("Make it match today's lesson", "sm quiet", function () { tailorPlan(c.id); }));
    if (hasKey()) r.appendChild(btn(packetFor(c.id) ? "Packet" : "Build packet", "sm", function () { S.packetDate = null; go("packet", c.id); }));
    r.appendChild(btn("Open", "sm", function () { S.active = c.id; sideNav("teach"); }));
    row.appendChild(r); cb.appendChild(row);
  });
}
var KINDWORD = { assignment: "Homework", packet: "Tonight's packet", review: "Flashcards", learn: "New cards", mistakes: "Mistakes", lesson: "Lesson", match: "Matching", quiz: "Questions", custom: "From today's class", cram: "Test tomorrow", catchup: "Test prep", relearn: "Test prep", ptest: "Test prep", mistakesprep: "Test prep", harder: "Test prep", learnprep: "Test prep", final: "Night before", mastery: "Hard questions" };
function tonightRow(x, n) {
  var row = el("div", "task ledger" + (x.done ? " done" : ""));
  var wn = el("div", "when"); wn.appendChild(el("b", null, course(x.courseId).name)); wn.appendChild(document.createTextNode(KINDWORD[x.kind] || "")); row.appendChild(wn);
  var cbx = document.createElement("input"); cbx.type = "checkbox"; cbx.checked = !!x.done; cbx.setAttribute("aria-label", x.label);
  cbx.onchange = function () { x.setDone(cbx.checked); x.done = cbx.checked; row.className = "task ledger" + (x.done ? " done" : ""); save(); paintSide(); var h1 = document.querySelector(".head.dash h1"); if (h1) { var tl = tonightList(), mm = tl.now.reduce(function (a, y) { return a + (y.done ? 0 : y.mins); }, 0), lf = tl.now.filter(function (y) { return !y.done; }).length; h1.textContent = lf ? plural(lf, "assignment") : "All done tonight."; var tt = document.getElementById("tonightTotal"); if (tt) tt.textContent = mm ? fmtMins(mm) + " total" : "done"; } };
  row.appendChild(cbx);
  var mid = el("div"); mid.appendChild(el("div", "tl", x.label));
  if (x.note) mid.appendChild(el("div", "tn", x.note)); row.appendChild(mid);
  var right = el("div", "row"); if (x.start) right.appendChild(btn("Start", "sm" + (n === 1 && !x.done ? " primary" : ""), x.start));
  if (x.mins) right.appendChild(tchip(x.mins)); row.appendChild(right);
  return row;
}
function tailorPlan(cid) {
  var c = course(cid);
  var logs = S.log.filter(function (l) { return l.courseId === cid; }).slice(-3).map(function (l) { return l.date + ": " + l.text; }).join("\n");
  var sets = setsFor(cid).map(function (s) { return s.name + " (" + s.items.length + ")"; }).join(", ");
  var asg = openAssignments(cid, 3).map(function (a) { return a.title + " due " + whenWord(a.due); }).join("; ");
  var m = $("main"); var w = working("Building tonight's work from today's lesson."); m.insertBefore(w, m.children[1] || null);
  askJSON(tailorPrompt(c, logs, sets, dueIn(cid).length, unlearned(cid).length, asg), { max: 3000 }).then(function (res) {
    var pl = plan(cid), keep = pl.items.filter(function (i) { return ["review", "learn", "assignment", "packet", "mistakes", "test"].indexOf(i.kind) >= 0; });
    var add = ((res && res.tasks) || []).slice(0, 5).map(function (t) { return { id: uid(), kind: "custom", label: String(t.label || "").slice(0, 140), note: String(t.note || "").slice(0, 160), mins: Number(t.mins) || 8, done: false }; });
    if (add.length) pl.items = keep.concat(add);
    save(); render(); toast("Tonight is rebuilt around today's class.");
  }).catch(function (e) { render(); toast(aiError(e), true); });
}

/* ── Blackbaud check-in ──────────────────────────────────────────────── */
function blackbaudCard(m) {
  var last = S.sync.lastShot, isToday = last === today();
  var b = el("section", "block checkin" + (isToday ? " done" : ""));
  var hh = el("div", "block-head"); var rr = el("div", "row"); rr.appendChild(el("h2", null, "Today's check-in")); rr.appendChild(el("span", "spacer"));
  rr.appendChild(el("span", "small muted", last ? "last " + (isToday ? "today" : fmtD(last)) : "never")); hh.appendChild(rr); b.appendChild(hh);
  var scannedToday = S.scans.filter(function (s) { return s.date === today(); }).map(function (s) { return course(s.courseId).name; });
  var two = el("div", "checkin2");
  var colA = el("div"); colA.appendChild(el("div", "tl", "1. Photos of today's classwork"));
  colA.appendChild(el("p", "small muted", scannedToday.length ? "Scanned today: " + scannedToday.join(", ") + "." : "Notes, worksheets, the board. It writes today's class note and builds tonight's packet from them."));
  colA.appendChild(btn(scannedToday.length ? "Scan another class" : "Scan today's work", "sm" + (scannedToday.length ? "" : " primary"), function () { go("scan"); }));
  var colB = el("div"); colB.appendChild(el("div", "tl", "2. Blackbaud screenshot"));
  colB.appendChild(el("p", "small muted", isToday ? "Done for today. Drop another if something changed." : "Screenshot your assignment center and drop it below. New and moved work lands in your plan."));
  two.appendChild(colA); two.appendChild(colB); b.appendChild(two);
  var drop = el("div", "drop slim"); drop.appendChild(el("b", null, "Drop screenshots here")); drop.appendChild(el("span", "small", "PNG or JPG, one or several. Reading them uses your key."));
  var inp = document.createElement("input"); inp.type = "file"; inp.accept = "image/*"; inp.multiple = true; inp.style.display = "none";
  var prog = el("div"); prog.id = "bbProg";
  drop.onclick = function () { inp.click(); };
  inp.onchange = function () { var fs = Array.prototype.slice.call(this.files); this.value = ""; readShots(fs, prog); };
  wireDrop(drop, function (fs) { readShots(fs.filter(function (f) { return /^image\//.test(f.type) || IMAGES.test(f.name); }), prog); });
  b.appendChild(drop); b.appendChild(inp); b.appendChild(prog);
  var open = openAssignments(null, 7);
  if (open.length) {
    var r = el("div", "row"); r.style.marginTop = "10px";
    r.appendChild(el("span", "small muted", plural(open.length, "assignment") + " due this week."));
    r.appendChild(btn("See them", "sm quiet", function () { go("assignments"); })); b.appendChild(r);
  }
  m.appendChild(b);
}
async function readShots(files, prog) {
  if (!files.length) { prog.textContent = ""; prog.appendChild(notice("That was not an image. Drop a screenshot, PNG or JPG.")); return; }
  if (!hasKey()) { prog.textContent = ""; prog.appendChild(notice(needAIText("Reading a screenshot"))); return; }
  prog.textContent = ""; prog.appendChild(working("Reading " + plural(files.length, "screenshot") + "."));
  try {
    var blobs = []; for (var i = 0; i < Math.min(files.length, 6); i++) blobs.push(await toJpeg(files[i], 1800));
    var res = parseJsonLoose(await askWithImages(assignmentsPrompt(S.courses, today()), blobs, { max: 4000, effort: "low" }));
    var r = mergeAssignments(res && res.assignments);
    S.sync.lastShot = today(); S.sync.history = (S.sync.history || []).concat([{ date: today(), added: r.added }]).slice(-30);
    S.courses.forEach(function (c) { if (r.added) { plan(c.id).items = []; plan(c.id).built = false; } });
    save(); render();
    toast(r.added ? "Added " + plural(r.added, "assignment") + (r.updated ? ", updated " + r.updated : "") + "." : (r.updated ? "Updated " + plural(r.updated, "assignment") + "." : "Nothing new on there."));
  } catch (e) { prog.textContent = ""; prog.appendChild(notice(aiError(e))); }
}

/* ── assignments ─────────────────────────────────────────────────────── */
function viewAssignments(m) {
  head(m, "Assignments", "From your Blackbaud screenshots, plus anything you add by hand. Tick them off here and tonight's plan follows.",
    [btn("Add one", "sm", function () {
      modal("Add an assignment", [{ k: "course", l: "Class", type: "select", opts: S.courses.map(function (c) { return [c.id, c.name]; }), v: S.active }, { k: "title", l: "What", ph: "Chapter 7 reading questions" }, { k: "due", l: "Due", type: "date" }, { k: "type", l: "Type", type: "select", opts: [["homework", "Homework"], ["quiz", "Quiz"], ["test", "Test"], ["project", "Project"], ["reading", "Reading"]], v: "homework" }], function (v) {
        if (!v.title.trim()) return;
        S.assignments.push({ id: uid(), key: norm(v.title).slice(0, 60) + "|" + v.course, courseId: v.course, className: "", title: v.title.trim(), due: v.due || "", type: v.type, done: false, added: today(), source: "me" });
        S.assignments.sort(function (a, b) { return (a.due || "9999") < (b.due || "9999") ? -1 : 1; });
        plan(v.course).items = []; plan(v.course).built = false; save(); render();
      }, "Add");
    })]);
  var groups = [["Overdue", function (a) { return a.due && daysTo(a.due) < 0; }], ["Today", function (a) { return a.due && daysTo(a.due) === 0; }], ["Tomorrow", function (a) { return a.due && daysTo(a.due) === 1; }], ["This week", function (a) { var d = daysTo(a.due); return a.due && d > 1 && d <= 7; }], ["Later", function (a) { return !a.due || daysTo(a.due) > 7; }]];
  var open = S.assignments.filter(function (a) { return !a.done; }), any = false;
  groups.forEach(function (g) {
    var rows = open.filter(g[1]); if (!rows.length) return; any = true;
    var b = block(m, g[0]);
    rows.forEach(function (a) { b.appendChild(assignRow(a)); });
  });
  if (!any) empty(m, S.sync.lastShot ? "Nothing open. Drop a fresh screenshot on the Tonight screen whenever Blackbaud changes." : "Nothing here yet. Drop a screenshot of your Blackbaud assignment center on the Tonight screen, or add one by hand.");
  var done = S.assignments.filter(function (a) { return a.done; }).slice(-15).reverse();
  if (done.length) { var db = block(m, "Done"); done.forEach(function (a) { db.appendChild(assignRow(a)); }); }
}
function assignRow(a) {
  var c = a.courseId ? course(a.courseId) : null;
  var row = el("div", "task" + (a.done ? " done" : ""));
  var cb = document.createElement("input"); cb.type = "checkbox"; cb.checked = !!a.done; cb.setAttribute("aria-label", a.title);
  cb.onchange = function () { a.done = cb.checked; row.className = "task" + (a.done ? " done" : ""); if (a.courseId) { plan(a.courseId).items = []; plan(a.courseId).built = false; } save(); paintSide(); };
  row.appendChild(cb);
  var mid = el("div"); mid.appendChild(el("div", "tl", a.title));
  mid.appendChild(el("div", "tn", (c ? c.name : a.className || "Unsorted") + (a.type && a.type !== "other" ? " · " + a.type : "") + (a.due ? " · due " + whenWord(a.due) + ", " + fmtD(a.due) : " · no date")));
  row.appendChild(mid);
  var right = el("div", "row");
  right.appendChild(btn("Edit", "sm quiet", function () {
    modal("Edit assignment", [{ k: "course", l: "Class", type: "select", opts: [["", "Unsorted"]].concat(S.courses.map(function (c) { return [c.id, c.name]; })), v: a.courseId }, { k: "title", l: "What", v: a.title }, { k: "due", l: "Due", type: "date", v: a.due }, { k: "type", l: "Type", type: "select", opts: [["homework", "Homework"], ["quiz", "Quiz"], ["test", "Test"], ["project", "Project"], ["reading", "Reading"], ["other", "Other"]], v: a.type }], function (v) {
      a.courseId = v.course; a.title = v.title.trim() || a.title; a.due = v.due; a.type = v.type; save(); render();
    });
  }));
  right.appendChild(armed(btn("Remove", "sm quiet"), "Remove", "Really?", function () { S.assignments = S.assignments.filter(function (x) { return x.id !== a.id; }); save(); render(); }));
  row.appendChild(right);
  return row;
}

/* ── week ────────────────────────────────────────────────────────────── */
function viewWeek(m) {
  head(m, "This week", "What is due, what is coming, and roughly what each evening holds.");
  for (var k = 0; k < 7; k++) {
    var iso = isoPlus(k);
    var b = block(m, k === 0 ? "Today" : k === 1 ? "Tomorrow" : new Date(iso + "T12:00:00").toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" }));
    var any = false;
    S.assignments.filter(function (a) { return !a.done && a.due === iso; }).forEach(function (a) {
      any = true; var r = el("div", "lrow"); var mid = el("div"); mid.appendChild(el("div", "lrow-title", a.title));
      mid.appendChild(el("div", "lrow-note", (a.courseId ? course(a.courseId).name : a.className) + (a.type !== "other" ? ", " + a.type : ""))); r.appendChild(mid);
      r.appendChild(el("span", "small mark " + (/test|quiz/.test(a.type) ? "pink" : ""), /test|quiz/.test(a.type) ? a.type : "due")); b.appendChild(r);
    });
    S.courses.forEach(function (c) {
      var t = nextTest(c.id), d = t ? daysTo(t.date) : null, line = [];
      if (d === k && !(t.title !== "Test")) line.push("Test in " + c.name);
      var fresh = unlearned(c.id).length, per = d && d > 0 ? Math.ceil(fresh / d) : Math.min(12, fresh);
      if (fresh && (d === null || k <= d)) line.push("learn " + Math.min(per, fresh) + " new");
      if (itemsFor(c.id).length) line.push("review what is due");
      if (!line.length) return; any = true;
      var r = el("div", "lrow"); var mid = el("div"); mid.appendChild(el("div", "lrow-title", c.name)); mid.appendChild(el("div", "lrow-note", line.join(", "))); r.appendChild(mid); b.appendChild(r);
    });
    if (!any) b.appendChild(el("p", "muted small", "Nothing scheduled."));
  }
}

/* ── grades ──────────────────────────────────────────────────────────── */
function viewGrades(m) {
  head(m, "Grades", "The target is 95 in every class. This shows how far each one is, and which category is holding it down.", [btn("Edit a class", "sm", editGrades)]);
  var goal = 95, short = S.courses.filter(function (c) { return c.overall && c.overall < goal; });
  var banner = block(m);
  if (!S.courses.some(function (c) { return c.overall; })) banner.appendChild(el("p", "sub", "Put your current percentages in with Edit a class, by category if you have them. Then this screen tells you where the points are."));
  else if (!short.length) banner.appendChild(el("p", null, "Every class is at or above 95. Keep the nightly reviews going so it holds."));
  else {
    var worstGap = short.slice().sort(function (a, b) { return a.overall - b.overall; })[0];
    banner.appendChild(el("p", null, short.length + " class" + (short.length === 1 ? " is" : "es are") + " under 95. The furthest is " + worstGap.name + ", " + (goal - worstGap.overall).toFixed(1) + " points short."));
  }
  var worst = null;
  S.courses.forEach(function (c) {
    var right = el("span", "small muted"); if (c.overall) right.textContent = c.overall.toFixed(1) + "%" + (95 - c.overall > 0 ? ", " + (95 - c.overall).toFixed(1) + " from 95" : ", at target");
    var b = block(m, c.name, right);
    var test = null, work = null;
    (c.grades || []).forEach(function (g) {
      var nm = g[0], v = g[1]; var row = el("div", "grow"); row.appendChild(el("span", null, nm));
      row.appendChild(swipe(v / 100, v >= 93 ? "green" : v >= 88 ? "" : "pink")); row.appendChild(el("span", "gv", v.toFixed(1) + "%")); b.appendChild(row);
      if (/test|quiz|reading|exam/i.test(nm) && (test === null || v < test)) test = v;
      if (/class|home|course|lab|participation/i.test(nm) && (work === null || v > work)) work = v;
    });
    if (!(c.grades || []).length) b.appendChild(el("p", "muted small", "No categories entered."));
    if (test !== null && work !== null && work - test >= 5) {
      var gap = (work - test).toFixed(1);
      b.appendChild(el("div", "gapnote", "You are " + gap + " points better with the material in front of you than from memory. That gap is the grade."));
      if (!worst || work - test > worst.gap) worst = { c: c, gap: work - test };
    }
  });
  if (worst) { var w = block(m, "Where to put the time"); w.appendChild(el("p", null, "Biggest gap right now is " + worst.c.name + ", " + worst.gap.toFixed(1) + " points between classwork and tests. Fifteen minutes a night of recall in that class moves more than an hour of rereading.")); w.appendChild(btn("Open " + worst.c.name, "primary", function () { go("flash", worst.c.id); })); }
}
function editGrades() {
  var c = course(); if (!c.id) return;
  modal("Edit " + c.name, [{ k: "name", l: "Class name", v: c.name }, { k: "teacher", l: "Teacher", v: c.teacher || "" }, { k: "exam", l: "Next test date", v: c.exam || "", type: "date" }, { k: "format", l: "What the tests look like", v: c.format || "", ph: "40 matching, 10 multiple choice, 45 min" }, { k: "overall", l: "Overall percent", v: c.overall || "", type: "number" }, { k: "cats", l: "Categories, one per line, as: Tests 81.4", v: (c.grades || []).map(function (g) { return g[0] + " " + g[1]; }).join("\n"), type: "area" }], function (v) {
    if (v.name.trim()) c.name = v.name.trim(); c.teacher = v.teacher; c.exam = v.exam || ""; c.format = (v.format || "").trim();
    c.overall = v.overall ? (parseFloat(v.overall) || 0) : 0;
    var g = []; String(v.cats || "").split("\n").forEach(function (ln) { var mm = ln.match(/^(.+?)[\s:]+([\d.]+)\s*%?$/); if (mm) g.push([mm[1].trim(), parseFloat(mm[2])]); });
    c.grades = g; save(); safeRender();
  });
}

/* ── class log ───────────────────────────────────────────────────────── */
function viewLog(m) {
  var c = course();
  head(m, c.name + ": class notes", "One or two lines on what you actually covered today. Tonight's work is built from it, and Quiz me reads it.");
  var ta = document.createElement("textarea"); ta.rows = 4; ta.placeholder = "Went over meiosis stages and did the crossing-over lab. Quiz Thursday on phases.";
  var existing = S.log.filter(function (l) { return l.courseId === c.id && l.date === today(); })[0];
  if (existing) ta.value = existing.text;
  m.appendChild(ta);
  var r = el("div", "row"); r.style.marginTop = "10px"; r.style.marginBottom = "24px";
  r.appendChild(btn(existing ? "Update today's note" : "Save today's note", "primary", function () {
    var t = ta.value.trim(); if (!t) return;
    if (existing) existing.text = t; else S.log.push({ id: uid(), courseId: c.id, date: today(), text: t });
    plan(c.id).items = []; plan(c.id).built = false; save(); toast("Saved."); go("dashboard");
  }));
  m.appendChild(r);
  var b = block(m, "Earlier");
  var mine = S.log.filter(function (l) { return l.courseId === c.id; }).slice().reverse();
  if (!mine.length) b.appendChild(el("p", "muted small", "Nothing logged for this class yet."));
  mine.slice(0, 30).forEach(function (l) { var row = el("div", "logrow"); row.appendChild(el("div", "logd", fmtD(l.date))); row.appendChild(el("div", "logt", l.text)); b.appendChild(row); });
}

/* ── upload everything ───────────────────────────────────────────────── */
function viewUploadAll(m) {
  head(m, "Upload", "One box per class. Drop a whole folder in and every file inside is read, subfolders included. A textbook of any length is fine.");
  m.appendChild(aside("Keep this tab open while a folder is being read. Each file is saved as it finishes, so if you leave, everything up to that point is kept."));
  if (!S.courses.length) { empty(m, "Add a class first.", btn("Add a class", "primary", addClassFlow)); return; }
  S.courses.forEach(function (c) { uploadBlock(m, c); });
}
function uploadBlock(m, c) {
  var mine = filesFor(c.id);
  var b = block(m, c.name, el("span", "small muted", mine.length ? plural(mine.length, "file") : "nothing yet"));
  var drop = el("div", "drop"); drop.appendChild(el("b", null, "Drop the " + c.name + " folder here")); drop.appendChild(el("span", "small", "A whole folder, or single files. PDF, Word, text. Any length."));
  var inp = document.createElement("input"); inp.type = "file"; inp.multiple = true; inp.style.display = "none"; inp.accept = ".pdf,.docx,.txt,.md,.markdown,.csv,.vtt,.srt";
  var finp = document.createElement("input"); finp.type = "file"; finp.multiple = true; finp.style.display = "none";
  try { finp.webkitdirectory = true; finp.setAttribute("webkitdirectory", ""); } catch (e) {}
  var prog = el("div"); prog.id = "prog_" + c.id; var list = el("div"); list.style.marginTop = "8px";
  function repaint() { list.textContent = ""; filesFor(c.id).forEach(function (f) { list.appendChild(fileRow(f, repaint)); }); b.querySelector(".block-head .muted").textContent = filesFor(c.id).length ? plural(filesFor(c.id).length, "file") : "nothing yet"; }
  async function take(files) { var rep = await takeFiles(files, c.id, prog.id, repaint); paintReport(prog, rep, c.id, repaint); repaint(); paintSide(); }
  inp.onchange = function () { var fs = Array.prototype.slice.call(this.files); this.value = ""; take(fs); };
  finp.onchange = function () { var fs = Array.prototype.slice.call(this.files); this.value = ""; take(fs); };
  drop.onclick = function () { inp.click(); };
  wireDrop(drop, take, function () { progLine("Opening the folder.", null, prog.id); });
  b.appendChild(drop); b.appendChild(inp); b.appendChild(finp); b.appendChild(prog); b.appendChild(list);
  var r2 = el("div", "row"); r2.style.marginTop = "10px";
  r2.appendChild(btn("Choose a folder", "sm", function () { finp.click(); })); r2.appendChild(btn("Choose files", "sm", function () { inp.click(); }));
  r2.appendChild(el("span", "spacer"));
  r2.appendChild(btn("Open " + c.name, "sm primary", function () { go("teach", c.id); }));
  b.appendChild(r2);
  var pta = document.createElement("textarea"); pta.rows = 3; pta.placeholder = "Or paste text for " + c.name + ": a transcript, a study guide, notes."; pta.style.marginTop = "10px";
  var r3 = el("div", "row"); r3.style.marginTop = "8px";
  r3.appendChild(btn("Add this text", "sm", function () {
    var t = pta.value.trim(); if (!t) return;
    storeText("Pasted " + fmtD(today()) + (filesFor(c.id).some(function (f) { return /^Pasted/.test(f.name); }) ? " " + uid().slice(0, 3) : ""), t, 0, c.id, prog.id).then(function () { pta.value = ""; repaint(); paintSide(); toast("Added."); }).catch(function (e) { prog.textContent = ""; prog.appendChild(notice(e.message || String(e))); });
  }));
  b.appendChild(pta); b.appendChild(r3);
  repaint();
}
function fileRow(f, after) {
  var r = el("div", "frow"); var mid = el("div"); mid.appendChild(el("div", "fname", f.name));
  mid.appendChild(el("div", "fmeta", (f.pages ? f.pages + " pages, " : "") + Math.round(f.chars / 1000) + "k characters" + (f.added ? ", added " + fmtD(f.added) : ""))); r.appendChild(mid);
  var right = el("div", "row");
  right.appendChild(btn("Read", "sm quiet", function () { var c = CHUNKS.filter(function (x) { return x.fileId === f.id; }); openDrawer(f.name, (f.pages ? f.pages + " pages, " : "") + plural(c.length, "piece"), c.slice(0, 12).map(function (x) { return (x.page ? "p." + x.page + "\n" : "") + x.text; }).join("\n\n— — —\n\n") + (c.length > 12 ? "\n\n(first 12 pieces shown)" : "")); }));
  right.appendChild(armed(btn("Remove", "sm quiet"), "Remove", "Really?", function () { removeFile(f).then(function () { if (after) after(); paintSide(); }); }));
  r.appendChild(right); return r;
}

/* ── settings ────────────────────────────────────────────────────────── */
function viewSettings(m) {
  head(m, "Settings");
  var acct = block(m, "Account");
  if (Store.user) {
    acct.appendChild(el("p", "sub", "Signed in as " + (Store.user.email || "") + ". Your classes, material and progress are on your account and show up on any computer you sign in on."));
    var ar = el("div", "row");
    ar.appendChild(btn("Sign out", "", async function () { await Store.signOut(); PLAN.status = "free"; PLAN.loaded = false; S = blankState(); CHUNKS = []; S.view = "auth"; safeRender(); }));
    ar.appendChild(btn("Change password", "", function () {
      modal("Change password", [{ k: "pw", l: "New password, at least 8 characters", type: "password" }, { k: "pw2", l: "Type it again", type: "password" }], async function (v) {
        if (v.pw.length < 8) { toast("Use at least 8 characters.", true); return; } if (v.pw !== v.pw2) { toast("Those did not match.", true); return; }
        try { var r = await Store.sb.auth.updateUser({ password: v.pw }); if (r.error) throw r.error; toast("Password changed."); } catch (e) { toast(friendlyAuth(e), true); }
      }, "Change it");
    }));
    ar.appendChild(armed(btn("Sign out on every device", "quiet"), "Sign out on every device", "Sign out everywhere?", async function () { try { await Store.sb.auth.signOut({ scope: "global" }); } catch (e) {} Store.user = null; Store.mode = "local"; S = blankState(); CHUNKS = []; S.view = "auth"; safeRender(); }));
    acct.appendChild(ar);
    acct.appendChild(el("p", "small muted", "Only you can read your classes and material. Each account's data is locked to that account on the server."));
    if (serverMode()) planBlock(acct);
  } else if (Store.sb) {
    acct.appendChild(el("p", "sub", "You are using this browser without an account. Sign in to keep everything on any computer, and what is here now moves across with you."));
    acct.appendChild(btn("Sign in or create an account", "primary", function () { go("auth"); }));
  } else if (Store.libMissing()) {
    acct.appendChild(notice("Accounts are set up for this site, but the sign-in library did not load. Check your connection and reload the page."));
  } else {
    acct.appendChild(el("p", "sub", "Accounts are not turned on for this copy. Everything lives in this browser. To turn accounts on, follow README.txt in the site folder; it takes about five minutes and is free."));
  }

  var k = serverMode() ? el("div") : block(m, "Anthropic API key");
  k.appendChild(el("p", "sub", "Needed for lessons, quiz questions, study guides, Ask, building sets from material, and reading screenshots. Get one at console.anthropic.com under API Keys. About ten dollars of credit lasts a long time for one student." + (Store.user ? " The key is kept on your account so you do not retype it." : " The key is kept in this browser only.")));
  var inp = document.createElement("input"); inp.type = "password"; inp.id = "apikey"; inp.autocomplete = "off"; inp.placeholder = hasKey() ? "A key is saved. Paste a new one to replace it." : "sk-ant-..."; inp.style.marginTop = "8px"; k.appendChild(inp);
  var lab = el("label", "fl", "Model"); lab.style.marginTop = "12px"; lab.setAttribute("for", "modelSel"); k.appendChild(lab);
  var sel = document.createElement("select"); sel.id = "modelSel"; MODELS.forEach(function (o) { var op = el("option", null, o[1]); op.value = o[0]; if (AI.model === o[0]) op.selected = true; sel.appendChild(op); }); k.appendChild(sel);
  var status = el("span", "small muted"); status.setAttribute("aria-live", "polite");
  var r = el("div", "row"); r.style.marginTop = "14px";
  r.appendChild(btn("Save", "primary", async function () { if (inp.value.trim()) AI.key = inp.value.trim(); AI.model = sel.value; inp.value = ""; try { await Store.saveKey(); status.textContent = "Saved."; inp.placeholder = "A key is saved. Paste a new one to replace it."; } catch (e) { status.textContent = "Saved here, but not to your account: " + (e.message || e); } }));
  r.appendChild(btn("Test it", "", async function () { if (inp.value.trim()) { AI.key = inp.value.trim(); inp.value = ""; try { await Store.saveKey(); } catch (e) {} } AI.model = sel.value; status.textContent = "Testing."; try { await callClaude("Reply with the single word: ok", { max: 16, effort: "low" }); status.textContent = "Working."; } catch (e) { status.textContent = aiError(e); } }));
  r.appendChild(status); k.appendChild(r);
  if (hasKey()) { var rm = armed(btn("Remove key", "sm quiet"), "Remove key", "Really?", async function () { AI.key = ""; try { await Store.saveKey(); } catch (e) {} render(); }); rm.style.marginTop = "8px"; k.appendChild(rm); }

  var nb = block(m, "School nights");
  var nl = el("label", "fl", "Time I usually have for studying"); nl.setAttribute("for", "budgetSet"); nb.appendChild(nl);
  var ns = document.createElement("select"); ns.id = "budgetSet"; [[30, "30 minutes"], [45, "45 minutes"], [60, "An hour"], [90, "90 minutes"], [120, "2 hours"]].forEach(function (o) { var op = el("option", null, o[1]); op.value = String(o[0]); if (o[0] === (S.nightBudget || 60)) op.selected = true; ns.appendChild(op); });
  ns.onchange = function () { S.nightBudget = +ns.value; save(); toast("Tonight's list now fits " + ns.options[ns.selectedIndex].text.toLowerCase() + "."); }; nb.appendChild(ns);
  nb.appendChild(el("p", "small muted", "Tonight's list is cut to fit this, most important first. Anything that does not fit waits under If you have more time."));
  var cl = block(m, "Classes");
  S.courses.forEach(function (c) {
    var row = el("div", "lrow"); var mid = el("div"); mid.appendChild(el("div", "lrow-title", c.name)); mid.appendChild(el("div", "lrow-note", plural(filesFor(c.id).length, "file") + ", " + plural(setsFor(c.id).length, "set") + ", " + plural(itemsFor(c.id).length, "item") + (c.exam ? ", test " + fmtD(c.exam) : ""))); row.appendChild(mid);
    var rr = el("div", "row"); rr.appendChild(btn("Edit", "sm quiet", function () { S.active = c.id; editGrades(); }));
    rr.appendChild(armed(btn("Delete", "sm quiet"), "Delete", "Delete class and its files?", async function () {
      var fs = filesFor(c.id); for (var i = 0; i < fs.length; i++) await removeFile(fs[i]);
      S.sets = S.sets.filter(function (s) { return s.courseId !== c.id; }); S.assignments = S.assignments.filter(function (a) { return a.courseId !== c.id; });
      delete S.units[c.id]; delete S.guides[c.id]; S.courses = S.courses.filter(function (x) { return x.id !== c.id; });
      if (S.active === c.id) S.active = S.courses.length ? S.courses[0].id : ""; save(); safeRender();
    })); row.appendChild(rr); cl.appendChild(row);
  });
  cl.appendChild(btn("Add a class", "sm", addClassFlow));

  var d = block(m, "Your data");
  var chars = CHUNKS.reduce(function (a, c) { return a + c.text.length; }, 0);
  d.appendChild(el("p", "sub", "Material stored: about " + Math.round(chars / 1000) + "k characters across " + plural(S.files.length, "file") + ". " + plural(S.sets.length, "set") + ", " + plural(Object.keys(S.lessons).length, "lesson") + "."));
  var rr2 = el("div", "row");
  rr2.appendChild(btn("Download a backup", "sm", function () {
    var blob = new Blob([JSON.stringify({ state: snapshot(), chunks: CHUNKS }, null, 1)], { type: "application/json" });
    var a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "study-desk-backup-" + today() + ".json"; a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
  }));
  var rinp = document.createElement("input"); rinp.type = "file"; rinp.accept = ".json"; rinp.style.display = "none";
  rinp.onchange = async function () {
    var f = this.files[0]; this.value = ""; if (!f) return;
    try { var j = JSON.parse(await f.text()); if (!j.state) throw new Error("not a Study Desk backup"); applyState(j.state); if (Array.isArray(j.chunks)) { await Store.wipe(); await Store.addChunks(j.chunks); CHUNKS = j.chunks; } await Store.saveStateNow(); toast("Restored."); safeRender(); }
    catch (e) { toast("Could not restore: " + (e.message || e), true); }
  };
  rr2.appendChild(btn("Restore a backup", "sm", function () { rinp.click(); })); rr2.appendChild(rinp);
  d.appendChild(rr2);
  var wipe = armed(btn("Erase everything", "danger"), "Erase everything", "Really? This cannot be undone", async function () { await Store.wipe(); var keepKey = AI.key; S = blankState(); CHUNKS = []; AI.key = keepKey; S.view = "welcome"; safeRender(); toast("Erased."); });
  wipe.style.marginTop = "12px"; d.appendChild(wipe);

  m.appendChild(el("p", "small muted", "Study Desk version 16, December 3. If an older screen ever appears, the site has an old upload."));
  var kb = block(m, "Keyboard");
  [["Flashcards", "space flips, 1 to 4 grades it"], ["Learn and Quiz", "A B C D choose, enter continues"], ["Slides", "arrow keys"], ["Anywhere", "escape closes the side panel"]].forEach(function (x) { var row = el("div", "grow kb"); row.appendChild(el("span", null, x[0])); row.appendChild(el("span", "muted", x[1])); kb.appendChild(row); });
}
