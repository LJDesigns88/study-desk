/* Study Desk — nightly packets, practice tests, the mistakes notebook, and paper.
   Everything here works on screen and prints as a clean worksheet with the
   answer key on its own page. */
"use strict";

/* ── paper: one renderer for screen, print and download ──────────────── */
var PAPER_CSS = [
  ".paper{background:#fff;color:#1b1c1e;border:1px solid #c9cac4;max-width:8.5in;padding:.6in .7in .7in;font-family:'Newsreader',Georgia,'Times New Roman',serif;font-size:11.5pt;line-height:1.5;margin:0 0 24px}",
  ".paper .phead{border-bottom:2px solid #1b1c1e;padding-bottom:10px;margin-bottom:18px;display:grid;grid-template-columns:1fr auto;gap:4px 18px;align-items:end}",
  ".paper .ptitle{font-family:'Schibsted Grotesk',Helvetica,sans-serif;font-weight:900;font-size:19pt;letter-spacing:-.02em;line-height:1.15}",
  ".paper .psub{font-family:'Schibsted Grotesk',Helvetica,sans-serif;font-size:10pt;color:#55585c;grid-column:1}",
  ".paper .pname{font-family:'Schibsted Grotesk',Helvetica,sans-serif;font-size:10pt;color:#55585c;grid-column:2;grid-row:1/3;white-space:nowrap}",
  ".paper h3{font-family:'Schibsted Grotesk',Helvetica,sans-serif;font-size:12pt;font-weight:900;margin:22px 0 8px;padding-bottom:4px;border-bottom:1px solid #c9cac4}",
  ".paper p{margin:0 0 .7em}.paper ul{margin:0 0 .7em;padding-left:1.2em}.paper li{margin:0 0 .25em}",
  ".paper .pq{display:grid;grid-template-columns:2em 1fr;gap:0 4px;margin:0 0 14px;break-inside:avoid;page-break-inside:avoid}",
  ".paper .pn{font-family:'Schibsted Grotesk',Helvetica,sans-serif;font-weight:900}",
  ".paper .pstim{border-left:2px solid #c9cac4;padding-left:10px;margin:0 0 6px;white-space:pre-wrap;font-size:10.5pt}",
  ".paper .popts{list-style:none;padding:0;margin:4px 0 0}.paper .popts li{margin:2px 0;padding-left:1.6em;text-indent:-1.6em}",
  ".paper .lines{margin-top:4px}.paper .ln{border-bottom:1px solid #b9bab4;height:26px}",
  ".paper .tag{font-family:'Schibsted Grotesk',Helvetica,sans-serif;font-size:8.5pt;color:#77797d;margin-left:6px}",
  ".paper .two{display:grid;grid-template-columns:1fr 1fr;gap:0 26px}",
  ".paper .bank{border:1px solid #c9cac4;padding:8px 12px;margin:0 0 12px;font-size:10.5pt;columns:2;column-gap:26px}",
  ".paper .bank div{break-inside:avoid}",
  ".paper .mrowp{display:grid;grid-template-columns:2em 3em 1fr;gap:4px;margin:0 0 7px;break-inside:avoid}",
  ".paper .blank{border-bottom:1px solid #1b1c1e;height:1.2em}",
  ".paper .cards{display:grid;grid-template-columns:1fr 1fr;border-top:1px dashed #9a9c98}",
  ".paper .cards div{border-bottom:1px dashed #9a9c98;padding:10px 12px;min-height:.9in;break-inside:avoid;white-space:pre-wrap}",
  ".paper .cards div:nth-child(odd){border-right:1px dashed #9a9c98;font-weight:600}",
  ".paper .fold{font-family:'Schibsted Grotesk',Helvetica,sans-serif;font-size:8.5pt;color:#77797d;margin:0 0 6px}",
  ".paper .key{display:none;break-before:page;page-break-before:always}.paper.showkey .key,.paper .key.show{display:block}",
  ".paper .key .pq{margin-bottom:8px}.paper .ans{font-weight:700}.paper .why{color:#55585c;font-size:10pt}",
  ".paper .box{border:1px solid #c9cac4;padding:10px 14px;margin:0 0 12px}",
  ".paper .score{font-family:'Schibsted Grotesk',Helvetica,sans-serif;font-size:10pt;color:#55585c;margin-top:18px;border-top:1px solid #c9cac4;padding-top:8px}",
  ".paper .guidetext{white-space:pre-wrap;font-family:'Lato',Helvetica,sans-serif;font-size:11pt;line-height:1.6}",
  "@media screen and (max-width:620px){.paper{padding:20px 16px}.paper .phead{grid-template-columns:1fr}.paper .pname{grid-column:1;grid-row:auto;white-space:normal}.paper .two{grid-template-columns:1fr}.paper .bank{columns:1}}",
  "@media print{.paper{border:0;padding:0;max-width:none;margin:0;box-shadow:none}}"
].join("\n");
(function () { var s = document.createElement("style"); s.textContent = PAPER_CSS; document.head.appendChild(s); })();

function paper(title, sub) {
  var p = el("div", "paper"), h = el("div", "phead");
  h.appendChild(el("div", "ptitle", title)); if (sub) h.appendChild(el("div", "psub", sub));
  h.appendChild(el("div", "pname", "Name ________________   Date ________"));
  p.appendChild(h); return p;
}
function psec(p, title) { var s = el("section", "psec"); if (title) s.appendChild(el("h3", null, title)); p.appendChild(s); return s; }
function plines(n) { var d = el("div", "lines"); for (var i = 0; i < n; i++) d.appendChild(el("div", "ln")); return d; }
function pq(sec, n, q, opts) {
  var row = el("div", "pq"); row.appendChild(el("div", "pn", n + "."));
  var body = el("div");
  if (q.stimulus && String(q.stimulus).trim()) body.appendChild(el("div", "pstim", q.stimulus));
  var st = el("div", null, q.stem || q.prompt); if (q.tag) st.appendChild(el("span", "tag", q.tag)); body.appendChild(st);
  if (q.options) { var ul = el("ul", "popts"); q.options.forEach(function (o, i) { ul.appendChild(el("li", null, String.fromCharCode(65 + i) + ".  " + o.text)); }); body.appendChild(ul); }
  else body.appendChild(plines((opts && opts.lines) || 3));
  row.appendChild(body); sec.appendChild(row); return row;
}
function pkey(sec, n, answer, why) {
  var row = el("div", "pq"); row.appendChild(el("div", "pn", n + "."));
  var b = el("div"); b.appendChild(el("div", "ans", answer)); if (why) b.appendChild(el("div", "why", why)); row.appendChild(b); sec.appendChild(row);
}
function letterOf(q) { for (var i = 0; i < q.options.length; i++) if (q.options[i].correct) return String.fromCharCode(65 + i) + ". " + q.options[i].text; return ""; }
function matchingPaper(sec, items, startN, keyRows) {
  var bank = shuffle(items.map(function (x) { return x.answer; }).filter(function (a, i, arr) { return arr.indexOf(a) === i; }));
  var bx = el("div", "bank"); bank.forEach(function (b, j) { bx.appendChild(el("div", null, String.fromCharCode(65 + j) + ".  " + b)); }); sec.appendChild(bx);
  items.forEach(function (it, i) {
    var r = el("div", "mrowp"); r.appendChild(el("div", "pn", (startN + i) + ".")); r.appendChild(el("div", "blank")); r.appendChild(el("div", null, it.prompt)); sec.appendChild(r);
    if (keyRows) keyRows.push([startN + i, String.fromCharCode(65 + bank.indexOf(it.answer)) + ". " + it.answer]);
  });
}
function paperActions(p, filename, opts) {
  var r = el("div", "row noprint"); r.style.marginTop = "0"; r.style.marginBottom = "14px";
  r.appendChild(btn("Print", "sm primary", function () { printPaper(p); }));
  r.appendChild(btn("Download", "sm", function () { downloadPaper(p, filename); }));
  if (p.querySelector(".key")) { var k = btn("Show answer key", "sm quiet", function () { p.classList.toggle("showkey"); k.textContent = p.classList.contains("showkey") ? "Hide answer key" : "Show answer key"; }); r.appendChild(k); }
  if (opts && opts.extra) opts.extra.forEach(function (b) { r.appendChild(b); });
  return r;
}
function printPaper(p) {
  var root = $("printRoot"); root.textContent = "";
  var c = p.cloneNode(true); c.querySelectorAll(".key").forEach(function (k) { k.classList.add("show"); }); root.appendChild(c);
  try { window.print(); } catch (e) { toast("Your browser blocked printing. Use Download, then print the file.", true); }
}
function downloadPaper(p, filename) {
  var c = p.cloneNode(true); c.querySelectorAll(".key").forEach(function (k) { k.classList.add("show"); });
  var html = "<!doctype html><html><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>" + filename.replace(/[<>&]/g, "") + "</title>" +
    "<link rel=\"stylesheet\" href=\"https://fonts.googleapis.com/css2?family=Schibsted+Grotesk:wght@400;700;900&family=Newsreader:opsz,wght@6..72,400;6..72,600&family=Lato:wght@400;700&display=swap\">" +
    "<style>body{margin:0;padding:24px;background:#eee}@media print{body{padding:0;background:#fff}}" + PAPER_CSS + "</style></head><body>" + c.outerHTML + "</body></html>";
  var blob = new Blob([html], { type: "text/html" }), a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = filename.replace(/[^\w\- ]+/g, "").trim().replace(/\s+/g, "-") + ".html"; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(function () { URL.revokeObjectURL(a.href); }, 3000);
}
function modeTabs(m, tabs, cur, onPick) {
  var nav = el("div", "tabs");
  tabs.forEach(function (t) { var b = el("button", "tab" + (cur === t[1] ? " on" : ""), t[0]); b.type = "button"; b.onclick = function () { onPick(t[1]); }; nav.appendChild(b); });
  m.appendChild(nav);
}

/* ── mistakes notebook ───────────────────────────────────────────────── */
function logMistake(m) {
  if (!m || !m.stem) return;
  var key = norm(m.stem).slice(0, 90);
  var ex = S.mistakes.filter(function (x) { return x.courseId === m.courseId && x.key === key; })[0];
  if (ex) { ex.misses = (ex.misses || 1) + 1; ex.fixed = false; ex.streak = 0; ex.date = today(); return; }
  m.id = uid(); m.key = key; m.date = today(); m.misses = 1; m.streak = 0; m.fixed = false;
  S.mistakes.push(m); if (S.mistakes.length > 400) S.mistakes = S.mistakes.slice(-400);
}
function mistakeFromQ(q, picked, source) {
  var cr = q.options.filter(function (x) { return x.correct; })[0] || {};
  logMistake({ courseId: S.active, source: source, stem: String(q.stem), stimulus: q.stimulus || "", options: q.options.map(function (o) { return { text: String(o.text), correct: !!o.correct, why: o.why || "" }; }), picked: picked, right: cr.text || "", why: cr.why || q.explain || "", teaches: q.teaches || "" });
}
function openMistakes(cid) { return S.mistakes.filter(function (x) { return x.courseId === cid && !x.fixed; }); }

function viewMistakes(m) {
  var c = course(), open = openMistakes(c.id), fixed = S.mistakes.filter(function (x) { return x.courseId === c.id && x.fixed; });
  head(m, c.name + ": mistakes", "Every question you have missed, from Quiz me, checks, packets and practice tests. Get one right twice in a row and it is fixed.");
  if (!open.length && !fixed.length) { empty(m, "Nothing here yet. Questions you miss land here on their own."); return; }
  var tab = S.mistakeTab || "retry";
  modeTabs(m, [["Retry" + (open.length ? ", " + fmtMins(open.length * QMIN.mistake * 1.6) : ""), "retry"], ["List", "list"], ["Print version", "print"]], tab, function (t) { S.mistakeTab = t; render(); });
  if (tab === "retry") {
    if (!open.length) { empty(m, "All fixed. " + plural(fixed.length, "mistake") + " cleared so far."); return; }
    var slot = el("div"); m.appendChild(slot);
    var queue = shuffle(open.slice()), done = 0;
    var nextOne = function () {
      slot.textContent = "";
      if (!queue.length) { slot.appendChild(el("p", "verdict", "Round finished.")); slot.appendChild(el("p", "muted", plural(openMistakes(c.id).length, "mistake") + " still open.")); slot.appendChild(btn("Again", "primary", function () { render(); })); paintSide(); return; }
      var mk = queue.shift();
      slot.appendChild(el("p", "small muted", "From " + mk.source + ", " + fmtD(mk.date) + (mk.misses > 1 ? ", missed " + mk.misses + " times" : "") + (mk.streak ? ". One more right fixes it." : "")));
      if (mk.options && mk.options.length >= 2) {
        var q = { stem: mk.stem, stimulus: mk.stimulus, options: shuffle(mk.options.map(function (o) { return Object.assign({}, o); })), teaches: mk.teaches };
        showQ(q, slot, function (ok) { if (ok) { mk.streak = (mk.streak || 0) + 1; if (mk.streak >= 2) { mk.fixed = true; toast("Fixed."); } else queue.push(mk); } else { mk.streak = 0; mk.misses++; queue.push(mk); } recordAnswer(ok); save(); }, nextOne, "Next", true);
      } else {
        var card = el("div", "teach"); card.appendChild(el("div", "tprompt", mk.stem)); slot.appendChild(card);
        var ans = el("div", "tans hidden", mk.right); card.appendChild(ans); if (mk.why) { var w = el("div", "tnote hidden", mk.why); card.appendChild(w); }
        var r = el("div", "row"); r.style.marginTop = "12px";
        var show = btn("Show answer", "primary", function () { card.querySelectorAll(".hidden").forEach(function (x) { x.classList.remove("hidden"); }); show.remove(); r.appendChild(btn("I had it", "primary", function () { mk.streak = (mk.streak || 0) + 1; if (mk.streak >= 2) mk.fixed = true; else queue.push(mk); save(); nextOne(); })); r.appendChild(btn("I missed it", "", function () { mk.streak = 0; mk.misses++; queue.push(mk); save(); nextOne(); })); });
        r.appendChild(show); slot.appendChild(r);
      }
    };
    nextOne();
  } else if (tab === "list") {
    var b = block(m, plural(open.length, "open mistake"));
    open.slice().reverse().forEach(function (mk) {
      var row = el("div", "lrow"); var mid = el("div"); mid.appendChild(el("div", "lrow-title", mk.stem));
      mid.appendChild(el("div", "lrow-note", (mk.picked ? "You said: " + mk.picked + ". " : "") + "Answer: " + mk.right + (mk.why ? ". " + mk.why : "")));
      mid.appendChild(el("div", "small muted", mk.source + ", " + fmtD(mk.date) + (mk.misses > 1 ? ", missed " + mk.misses + " times" : ""))); row.appendChild(mid);
      row.appendChild(btn("Fixed", "sm quiet", function () { mk.fixed = true; save(); render(); })); b.appendChild(row);
    });
    if (fixed.length) b.appendChild(el("p", "small muted", plural(fixed.length, "mistake") + " already fixed."));
  } else {
    var p = paper(c.name + ": mistakes to fix", plural(open.length, "question") + " you have missed. Answer them cold, then check the key.");
    var s = psec(p, "Questions"), k = psec(p, "Answer key"); k.classList.add("key");
    open.forEach(function (mk, i) { pq(s, i + 1, { stem: mk.stem, stimulus: mk.stimulus, options: mk.options && mk.options.length >= 2 ? shuffle(mk.options.slice()) : null }, { lines: 3 }); pkey(k, i + 1, mk.right, mk.why); });
    m.appendChild(paperActions(p, c.name + " mistakes")); m.appendChild(p);
  }
}

/* ── tonight's packet ────────────────────────────────────────────────── */
function packetKey(cid, d) { return cid + "|" + (d || today()); }
function packetFor(cid, d) { return S.packets[packetKey(cid, d)] || null; }
function lastNote(cid) { var l = S.log.filter(function (x) { return x.courseId === cid; }); return l.length ? l[l.length - 1] : null; }
function weakItems(cid, n) {
  return itemsFor(cid).filter(function (x) { var p = P(x.item.id); return (p.lapses || 0) >= 1 || (p.learned && p.due && p.due <= Date.now()); })
    .sort(function (a, b) { return (P(b.item.id).lapses || 0) - (P(a.item.id).lapses || 0); }).slice(0, n || 8);
}
async function makePacket(c, onDone) {
  var note = lastNote(c.id), isToday = note && note.date === today();
  var asg = openAssignments(c.id, 4).map(function (a) { return a.title + " (" + a.type + ", due " + whenWord(a.due) + ")"; }).join("; ");
  var t = nextTest(c.id), testInfo = t ? "NEXT TEST: " + t.title + " " + whenWord(t.date) + (c.format ? ". Format: " + c.format : "") : "";
  var weak = weakItems(c.id, 8).map(function (x) { return x.item.prompt + " = " + x.item.answer; }).concat(openMistakes(c.id).slice(-4).map(function (mk) { return mk.stem + " (answer: " + mk.right + ")"; })).join("; ");
  var q = (note ? note.text : "") + " " + asg + " " + unitsFor(c.id).slice(-2).map(function (u) { return u.title + " " + (u.keywords || []).join(" "); }).join(" ");
  var ctx = ctxText(relevant(c.id, q, 11000));
  var res = await askJSON(packetPrompt(c, isToday ? note.text : (note ? "Most recent note (" + fmtD(note.date) + "): " + note.text : ""), asg, ctx + "\n\n" + memoryLine(c.id), weak, testInfo), { max: 9000 });
  if (!res || !Array.isArray(res.practice) || !res.practice.length) throw new Error("the packet came back empty; try again");
  res.practice = res.practice.map(function (x) { if (x.type === "mc" || x.options) { var s = sane(x); if (s) s.type = "mc"; return s; } return x.prompt ? x : null; }).filter(Boolean);
  var due = dueIn(c.id).slice(0, 6).map(function (x) { return { id: x.item.id, prompt: x.item.prompt, answer: x.item.answer, verse: x.item.verse }; });
  var setItems = []; setsFor(c.id).forEach(function (s) { s.items.forEach(function (it) { setItems.push({ id: it.id, prompt: it.prompt, answer: it.answer }); }); });
  var seen = {}, match = shuffle(setItems).filter(function (x) { if (seen[x.answer]) return false; seen[x.answer] = 1; return true; }).slice(0, 8);
  var pk = { id: uid(), courseId: c.id, date: today(), made: Date.now(), basedOn: isToday ? "today" : note ? "recent" : "material", note: note ? note.text : "", title: String(res.title || c.name + " practice"), recap: res.recap || [], key_points: res.key_points || [], vocab: res.vocab || [], practice: res.practice, challenge: res.challenge || null, recall: due, matching: match.length >= 4 ? match : [], results: {}, done: false };
  S.packets[packetKey(c.id)] = pk; prunePackets(); save();
  if (onDone) onDone(pk);
  return pk;
}
function prunePackets() { var cut = isoPlus(-30); Object.keys(S.packets).forEach(function (k) { if ((S.packets[k].date || "") < cut) delete S.packets[k]; }); }
function qMins(q) { var t = q.type === "mc" || q.options ? "mc" : q.type || "short"; return (QMIN[t] || 3) + readMins((q.stimulus || "") + " " + (q.stem || q.prompt || "")); }
function packetMins(pk) {
  var read = readMins(pk.recap.join(" ")) + readMins(pk.key_points.join(" ")) * 2 + pk.vocab.length * 0.25;
  var practice = pk.practice.reduce(function (a, q) { return a + qMins(q); }, 0) + (pk.challenge && pk.challenge.prompt ? QMIN.challenge : 0);
  var recall = pk.recall.length * QMIN.recall, matching = pk.matching.length ? pk.matching.length * QMIN.matching + 1 : 0;
  return { read: Math.max(1, read), practice: practice, recall: recall, matching: matching, total: Math.max(1, read) + practice + recall + matching };
}
function packetScore(pk) { var n = 0, r = 0; Object.keys(pk.results).forEach(function (k) { n++; if (pk.results[k]) r++; }); return { n: n, r: r, total: pk.practice.length + (pk.challenge ? 1 : 0) }; }

function viewPacket(m) {
  var c = course(), d = S.packetDate || today(), pk = packetFor(c.id, d);
  var hist = Object.keys(S.packets).map(function (k) { return S.packets[k]; }).filter(function (x) { return x.courseId === c.id; }).sort(function (a, b) { return a.date < b.date ? 1 : -1; });
  var acts = [];
  if (pk) acts.push(armed(btn("Rebuild", "sm quiet"), "Rebuild", "Use key again?", function () { delete S.packets[packetKey(c.id, d)]; S.packetDate = null; save(); buildPacketUI(c); }));
  head(m, c.name + ": tonight's packet", pk ? (pk.title + ". " + (pk.basedOn === "today" ? "Built from today's class note." : pk.basedOn === "recent" ? "Built from your last class note, " + fmtD(lastNote(c.id).date) + "." : "Built from your material.")) : "Twenty to thirty minutes on what happened in class today: a recap, the key points, eight practice questions, a challenge, and review of what is due. Do it here or print it.", acts);
  if (!pk) {
    if (!chunksFor(c.id).length && !S.log.some(function (l) { return l.courseId === c.id; })) { needMaterial(m, c); return; }
    if (!hasKey()) { needKey(m, "Building a packet"); return; }
    var note = lastNote(c.id);
    var b = block(m);
    if (note && note.date === today()) b.appendChild(aside("Today's class note: " + note.text));
    else b.appendChild(el("p", "sub", note ? "No class note for today. The packet will use your last one from " + fmtD(note.date) + " and whatever is due soon. A one-line note makes it much more specific." : "No class notes yet. The packet will use your material and anything due soon."));
    var r = el("div", "row"); r.style.marginTop = "12px";
    r.appendChild(btn("Build tonight's packet", "primary", function () { buildPacketUI(c); }));
    r.appendChild(btn(note && note.date === today() ? "Edit today's note" : "Write today's note first", "", function () { go("log"); }));
    b.appendChild(r);
    if (hist.length) packetHistory(m, c, hist);
    return;
  }
  var tab = S.packetTab || "do";
  modeTabs(m, [["Do it here", "do"], ["Print version", "print"]], tab, function (t) { S.packetTab = t; render(); });
  if (tab === "print") { var p = packetPaper(c, pk); m.appendChild(paperActions(p, c.name + " packet " + pk.date)); m.appendChild(p); }
  else packetInteractive(m, c, pk);
  if (hist.length > 1 || d !== today()) packetHistory(m, c, hist);
}
async function buildPacketUI(c) {
  var m = $("main"); m.textContent = ""; head(m, c.name + ": tonight's packet", "Building it from your class note and material. About thirty seconds.");
  m.appendChild(working("Reading today's material and writing the packet."));
  try { await makePacket(c); S.packetDate = null; S.packetTab = "do"; if (S.view === "packet") render(); paintSide(); toast("Packet ready."); }
  catch (e) { m.textContent = ""; head(m, c.name + ": tonight's packet"); m.appendChild(notice(aiError(e))); m.appendChild(btn("Try again", "primary", function () { buildPacketUI(c); })); }
}
function packetHistory(m, c, hist) {
  var b = block(m, "Earlier packets");
  hist.slice(0, 14).forEach(function (pk) {
    var sc = packetScore(pk), row = el("div", "lrow"), mid = el("div");
    mid.appendChild(el("div", "lrow-title", fmtD(pk.date) + ": " + pk.title));
    mid.appendChild(el("div", "lrow-note", sc.n ? sc.r + " of " + sc.n + " right" + (pk.done ? ", finished" : "") : "not started"));
    row.appendChild(mid); row.appendChild(btn("Open", "sm", function () { S.packetDate = pk.date; S.packetTab = "do"; render(); })); b.appendChild(row);
  });
  if (S.packetDate) b.appendChild(btn("Back to tonight", "sm quiet", function () { S.packetDate = null; render(); }));
}
function packetInteractive(m, c, pk) {
  var lesson = el("article", "lesson");
  var PM = packetMins(pk);
  var sumBar = el("div", "timeline-sum"); sumBar.appendChild(el("span", "small muted", "Whole packet: ")); sumBar.appendChild(tchip(PM.total)); [["Recap", PM.read], ["Practice", PM.practice], ["Recall", PM.recall], ["Matching", PM.matching]].forEach(function (x) { if (x[1]) sumBar.appendChild(el("span", "small muted", x[0] + " " + fmtMins(x[1]))); }); m.appendChild(sumBar);
  if (pk.recap.length) { lesson.appendChild(h2t("What happened in class", readMins(pk.recap.join(" ")))); pk.recap.forEach(function (p) { lesson.appendChild(el("p", null, p)); }); }
  if (pk.key_points.length) { lesson.appendChild(h2t("Know these tonight", readMins(pk.key_points.join(" ")) * 2)); var ul = el("ul", "keypoints"); pk.key_points.forEach(function (k) { ul.appendChild(el("li", null, k)); }); lesson.appendChild(ul); }
  m.appendChild(lesson);
  if (pk.vocab.length) { var vb = block(m, "Vocabulary", tchip(pk.vocab.length * 0.25)); pk.vocab.forEach(function (v) { var r = el("div", "lrow"); var mid = el("div"); mid.appendChild(el("div", "lrow-title", v.term)); mid.appendChild(el("div", "lrow-note", v.def)); r.appendChild(mid); vb.appendChild(r); }); }
  var sc = packetScore(pk);
  var scoreEl = el("span", "small muted", sc.n ? sc.r + " of " + sc.n + " right" + (sc.n < sc.total ? ", " + (sc.total - sc.n) + " to go" : "") : plural(sc.total, "question"));
  var pb = block(m, "Practice", rightPair(scoreEl, tchip(PM.practice)));
  function upd() { var s = packetScore(pk); scoreEl.textContent = s.r + " of " + s.n + " right" + (s.n < s.total ? ", " + (s.total - s.n) + " to go" : ""); if (s.n >= s.total && !pk.done) { pk.done = true; tickPlan(c.id, "packet"); toast("Packet done: " + s.r + " of " + s.total + "."); } save(); }
  pk.practice.forEach(function (q, i) { pb.appendChild(packetQ(c, pk, q, i, upd)); });
  if (pk.challenge && pk.challenge.prompt) pb.appendChild(packetQ(c, pk, { type: "challenge", prompt: pk.challenge.prompt, answer: pk.challenge.answer }, "ch", upd));
  var more = btn((pk.extra ? "Eight more, even harder" : "Eight harder questions") + ", about 20 min", "", function () { morePractice(c, pk, more); }); var mr = el("div", "row"); mr.style.marginTop = "4px"; mr.style.marginBottom = "26px"; mr.appendChild(more); mr.appendChild(el("span", "small muted", "Extra work on tonight's topic, levels 4 to 6.")); if (hasKey()) m.appendChild(mr);
  if (pk.recall.length) {
    var rb = block(m, "Recall", rightPair(el("span", "small muted", "cards that are due"), tchip(PM.recall)));
    pk.recall.forEach(function (it) {
      var row = el("div", "recall"); row.appendChild(el("div", "rp" + (it.verse ? " verse" : ""), it.prompt));
      var ans = el("div", "ra hidden", it.answer); row.appendChild(ans);
      var r = el("div", "row"); var sh = btn("Show", "sm", function () { ans.classList.remove("hidden"); sh.remove(); r.appendChild(btn("Had it", "sm primary", function () { gradeItem(it.id, 3); recordAnswer(true); r.textContent = ""; r.appendChild(el("span", "small muted", "Back in a few days.")); save(); })); r.appendChild(btn("Missed", "sm", function () { gradeItem(it.id, 1); recordAnswer(false); r.textContent = ""; r.appendChild(el("span", "small muted", "Comes back tomorrow.")); save(); })); });
      r.appendChild(sh); row.appendChild(r); rb.appendChild(row);
    });
  }
  if (pk.matching.length) { var mb = block(m, "Matching", tchip(PM.matching)); mb.appendChild(el("p", "sub", "Eight from your sets, in test format.")); mb.appendChild(btn("Do the matching round", "", function () { S.autoMatch = true; go("match"); })); }
}
function packetQ(c, pk, q, i, upd) {
  var box = el("div", "pkq"), n = i === "ch" ? "Challenge" : String(i + 1), done = pk.results[i] !== undefined;
  var tag = q.type === "mc" ? "" : q.type === "apply" ? "Apply it" : q.type === "connect" ? "Connect" : q.type === "challenge" ? "" : "Short answer";
  var h = el("div", "pkh"); h.appendChild(el("span", "pkn", n)); if (tag) h.appendChild(el("span", "small muted", tag)); h.appendChild(tchip(q.type === "challenge" ? QMIN.challenge : qMins(q))); box.appendChild(h);
  if (q.type === "mc") {
    var qq = { stem: q.stem, stimulus: q.stimulus, options: q.options, teaches: q.explain };
    if (done) { box.appendChild(el("div", "q-stem", q.stem)); box.appendChild(el("p", "small", (pk.results[i] ? "Right. " : "Missed. ") + "Answer: " + letterOf(q))); return box; }
    var slot = el("div"); box.appendChild(slot);
    showQ(qq, slot, function (ok) { pk.results[i] = ok; recordAnswer(ok, q.level || 4); upd(); }, null, null, false, "Tonight's packet");
    return box;
  }
  box.appendChild(el("div", "q-stem", q.prompt));
  if (done) { box.appendChild(el("div", "model", q.answer)); box.appendChild(el("p", "small muted", pk.results[i] ? "You had it." : "Missed. It is in Mistakes now.")); return box; }
  var ta = document.createElement("textarea"); ta.rows = 3; ta.placeholder = "Write your answer, then check it."; ta.id = "pk_" + pk.id + "_" + i; box.appendChild(ta);
  var r = el("div", "row"); r.style.marginTop = "8px";
  var check = btn("Check", "sm primary", function () {
    var mdl = el("div", "model"); mdl.appendChild(el("b", null, "Model answer. ")); mdl.appendChild(document.createTextNode(q.answer || "")); box.insertBefore(mdl, r);
    if (q.points && q.points.length) { var ul = el("ul", "points"); q.points.forEach(function (p) { ul.appendChild(el("li", null, p)); }); box.insertBefore(el("p", "small muted", "A full answer includes:"), r); box.insertBefore(ul, r); }
    if (q.explain) box.insertBefore(el("p", "small muted", q.explain), r);
    r.textContent = "";
    r.appendChild(btn("I had it", "sm primary", function () { pk.results[i] = true; recordAnswer(true); r.textContent = ""; r.appendChild(el("span", "mark green", "Had it")); upd(); }));
    r.appendChild(btn("Partly", "sm", function () { pk.results[i] = false; recordAnswer(false); logMistake({ courseId: c.id, source: "Tonight's packet", stem: q.prompt, right: q.answer, why: (q.points || []).join("; ") }); r.textContent = ""; r.appendChild(el("span", "mark", "Partly. Saved to Mistakes.")); upd(); }));
    r.appendChild(btn("Missed it", "sm", function () { pk.results[i] = false; recordAnswer(false); logMistake({ courseId: c.id, source: "Tonight's packet", stem: q.prompt, right: q.answer, why: (q.points || []).join("; ") }); r.textContent = ""; r.appendChild(el("span", "mark pink", "Saved to Mistakes.")); upd(); }));
  });
  r.appendChild(check); box.appendChild(r);
  return box;
}
function packetPaper(c, pk) {
  var p = paper(pk.title, c.name + ", " + fmtLong(pk.date));
  var keyRows = [];
  if (pk.recap.length) { var s1 = psec(p, "What happened in class"); pk.recap.forEach(function (t) { s1.appendChild(el("p", null, t)); }); }
  if (pk.key_points.length) { var s2 = psec(p, "Know these tonight"); var ul = el("ul"); pk.key_points.forEach(function (k) { ul.appendChild(el("li", null, k)); }); s2.appendChild(ul); }
  if (pk.vocab.length) { var s3 = psec(p, "Vocabulary"); var tw = el("div", "two"); pk.vocab.forEach(function (v) { var d = el("p"); d.appendChild(el("b", null, v.term + ". ")); d.appendChild(document.createTextNode(v.def)); tw.appendChild(d); }); s3.appendChild(tw); }
  var s4 = psec(p, "Practice"), n = 1;
  pk.practice.forEach(function (q) {
    if (q.type === "mc") { pq(s4, n, { stem: q.stem, stimulus: q.stimulus, options: q.options }); keyRows.push([n, letterOf(q), q.explain || ((q.options.filter(function (o) { return o.correct; })[0] || {}).why)]); }
    else { pq(s4, n, { prompt: q.prompt, tag: q.type === "apply" ? "apply it" : q.type === "connect" ? "connect" : "" }, { lines: q.type === "short" ? 3 : 4 }); keyRows.push([n, q.answer, (q.points || []).length ? "Full credit: " + q.points.join("; ") : q.explain]); }
    n++;
  });
  if (pk.challenge && pk.challenge.prompt) { var s5 = psec(p, "Challenge"); pq(s5, n, { prompt: pk.challenge.prompt }, { lines: 5 }); keyRows.push([n, pk.challenge.answer]); n++; }
  if (pk.recall.length) { var s6 = psec(p, "Recall: cover the answer, say it, then check"); pk.recall.forEach(function (it) { pq(s6, n, { prompt: it.prompt }, { lines: 1 }); keyRows.push([n, it.answer]); n++; }); }
  if (pk.matching.length) { var s7 = psec(p, "Matching"); matchingPaper(s7, pk.matching, n, keyRows); n += pk.matching.length; }
  var k = psec(p, "Answer key"); k.classList.add("key"); keyRows.forEach(function (r) { pkey(k, r[0], r[1], r[2]); });
  p.appendChild(el("div", "score", "Score ______ / " + (n - 1) + "     Time ______ min     What to ask about tomorrow: ______________________________"));
  return p;
}
function tickPlan(cid, kind) { plan(cid).items.forEach(function (i) { if (i.kind === kind) i.done = true; }); }

/* ── practice tests ──────────────────────────────────────────────────── */
var T = { test: null, start: 0, timer: null, answers: null };
function viewTest(m) {
  var c = course();
  if (T.test && T.test.courseId === c.id && T.mode === "take") return takeTest(m, c, T.test);
  if (T.test && T.test.courseId === c.id && T.mode === "review") return reviewTest(m, c, T.test);
  if (T.test && T.test.courseId === c.id && T.mode === "print") { head(m, T.test.title, null, [btn("Back", "sm quiet", function () { T.test = null; render(); })]); var pp = testPaper(c, T.test); m.appendChild(paperActions(pp, T.test.title)); m.appendChild(pp); return; }
  head(m, c.name + ": practice test", "A full practice test in the same format as the real one, timed, scored, and broken down by unit. Take it here or print it.");
  if (!chunksFor(c.id).length && !setsFor(c.id).length) { needMaterial(m, c); return; }
  var b = block(m, "Build a test");
  var units = unitsFor(c.id), checks = [];
  if (units.length) {
    b.appendChild(el("label", "fl", "Units on the test"));
    var ul = el("div", "checks");
    units.forEach(function (u) { var lab = el("label", "chk"); var cb = document.createElement("input"); cb.type = "checkbox"; cb.checked = true; cb.value = u.id; lab.appendChild(cb); lab.appendChild(document.createTextNode(" " + u.title)); ul.appendChild(lab); checks.push(cb); });
    b.appendChild(ul);
  } else b.appendChild(el("p", "sub", "No units mapped yet, so the test covers all of this class's material. Map units under Teach me to pick them."));
  var fmt = parseFormat(c.format);
  var grid = el("div", "fgrid");
  function num(id, label, v, max) { var w = el("div", "field"); var l = el("label", "fl", label); l.setAttribute("for", id); var i = document.createElement("input"); i.type = "number"; i.min = "0"; i.max = String(max); i.value = String(v); i.id = id; w.appendChild(l); w.appendChild(i); grid.appendChild(w); return i; }
  var setCount = itemsFor(c.id).length;
  var inMatch = num("t_match", "Matching" + (setCount ? " (from your sets, free)" : " (needs sets)"), setCount ? Math.min(fmt.matching != null ? fmt.matching : 10, setCount) : 0, Math.max(0, setCount));
  var inMC = num("t_mc", "Multiple choice", fmt.mc != null ? fmt.mc : 15, 40);
  var inShort = num("t_short", "Short answer", fmt.short != null ? fmt.short : 2, 8);
  var inMin = num("t_min", "Minutes", fmt.minutes || 45, 120);
  var est = el("p", "small"); est.style.marginTop = "6px";
  function upd() { var e = (+inMatch.value || 0) * QMIN.matching + (+inMC.value || 0) * QMIN.testmc + (+inShort.value || 0) * QMIN.testshort; est.textContent = ""; est.appendChild(el("span", "muted", "This takes about ")); est.appendChild(tchip(e)); est.appendChild(el("span", "muted", ": matching " + fmtMins((+inMatch.value || 0) * QMIN.matching) + ", multiple choice " + fmtMins((+inMC.value || 0) * QMIN.testmc) + ", short answer " + fmtMins((+inShort.value || 0) * QMIN.testshort) + ".")); }
  [inMatch, inMC, inShort].forEach(function (i) { i.oninput = upd; }); setTimeout(upd, 0);
  b.appendChild(grid);
  b.appendChild(est);
  b.appendChild(el("p", "small muted", c.format ? "Defaults come from this class's test format: " + c.format + "." : "Set the real test's format under Edit class and these fill in by themselves."));
  var r = el("div", "row"); r.style.marginTop = "10px";
  var go1 = btn("Build the test", "primary", async function () {
    var pick = units.length ? units.filter(function (u, i) { return checks[i].checked; }) : [];
    if (units.length && !pick.length) { toast("Pick at least one unit.", true); return; }
    var nM = Math.max(0, Math.min(+inMatch.value || 0, setCount)), nC = Math.max(0, Math.min(+inMC.value || 0, 40)), nS = Math.max(0, Math.min(+inShort.value || 0, 8));
    if (!nM && !nC && !nS) { toast("Ask for at least one question.", true); return; }
    if ((nC || nS) && !hasKey()) { toast(needAIText("Multiple choice and short answer") + " Matching alone is free.", true); }
    go1.disabled = true; var prog = $("testProg"); prog.textContent = ""; prog.appendChild(working("Writing the test."));
    try { var t = await buildTest(c, pick, nM, hasKey() ? nC : 0, hasKey() ? nS : 0, +inMin.value || 45, function (msg) { prog.textContent = ""; prog.appendChild(working(msg)); }); T.test = t; T.mode = "take"; T.start = Date.now(); T.answers = { m: {}, c: {}, s: {} }; render(); }
    catch (e) { prog.textContent = ""; prog.appendChild(notice(aiError(e))); go1.disabled = false; }
  });
  r.appendChild(go1); b.appendChild(r); var pr = el("div"); pr.id = "testProg"; b.appendChild(pr);
  var mine = S.tests.filter(function (t) { return t.courseId === c.id; }).slice().reverse();
  if (mine.length) {
    var hb = block(m, "Earlier tests");
    mine.forEach(function (t) {
      var row = el("div", "lrow"), mid = el("div");
      mid.appendChild(el("div", "lrow-title", t.title));
      mid.appendChild(el("div", "lrow-note", fmtD(t.date) + ". " + (t.taken ? t.taken.pct + "%" + (t.taken.shortPending ? " so far" : "") + " in " + Math.round(t.taken.elapsed / 60000) + " min" : "not taken yet")));
      row.appendChild(mid); var rr = el("div", "row");
      if (t.taken) rr.appendChild(btn("Review", "sm", function () { T.test = t; T.mode = "review"; render(); }));
      rr.appendChild(btn(t.taken ? "Retake" : "Take", "sm", function () { T.test = t; T.mode = "take"; T.start = Date.now(); T.answers = { m: {}, c: {}, s: {} }; t.mc.forEach(function (q) { q.options = shuffle(q.options); }); render(); }));
      rr.appendChild(btn("Print", "sm quiet", function () { T.test = t; T.mode = "print"; render(); }));
      rr.appendChild(armed(btn("Delete", "sm quiet"), "Delete", "Really?", function () { S.tests = S.tests.filter(function (x) { return x.id !== t.id; }); save(); render(); }));
      row.appendChild(rr); hb.appendChild(row);
    });
  }
}
function parseFormat(s) {
  var o = {}; s = String(s || "").toLowerCase();
  var m1 = s.match(/(\d+)\s*match/); if (m1) o.matching = +m1[1];
  var m2 = s.match(/(\d+)\s*(multiple|mc|m\.c)/); if (m2) o.mc = +m2[1];
  var m3 = s.match(/(\d+)\s*(short|written|free)/); if (m3) o.short = +m3[1];
  var m4 = s.match(/(\d+)\s*(min|minute)/); if (m4) o.minutes = +m4[1];
  if (s && (o.matching != null || o.mc != null) && o.short == null) o.short = 0;
  if (s && o.matching == null && (o.mc != null || o.short != null)) o.matching = 0;
  return o;
}
async function buildTest(c, units, nMatch, nMC, nShort, minutes, onProg) {
  var t = { id: uid(), courseId: c.id, date: today(), title: c.name + " practice test, " + fmtD(today()), minutes: minutes, units: units.map(function (u) { return u.title; }), matching: [], mc: [], short: [], taken: null };
  if (nMatch) {
    var all = []; setsFor(c.id).forEach(function (s) { s.items.forEach(function (it) { all.push({ id: it.id, prompt: it.prompt, answer: it.answer, note: it.note || "", verse: it.verse, set: s.name }); }); });
    var seen = {}; t.matching = shuffle(all).filter(function (x) { if (seen[x.answer]) return false; seen[x.answer] = 1; return true; }).slice(0, nMatch);
  }
  if (nMC || nShort) {
    var ctx = units.length ? units.map(function (u) { return "### " + u.title + "\n" + unitContext(c, u, Math.floor(16000 / units.length)); }).join("\n\n") : ctxText(sampleChunks(chunksFor(c.id), 12));
    var batches = Math.max(1, Math.ceil(nMC / 12)), recent = [];
    for (var b = 0; b < batches; b++) {
      var want = Math.min(12, nMC - b * 12), wantS = b === batches - 1 ? nShort : 0;
      if (want <= 0 && !wantS) break;
      if (onProg) onProg("Writing questions, part " + (b + 1) + " of " + batches + ".");
      var res = await askJSON(testPrompt(c, Math.max(0, want), wantS, ctx, units.map(function (u) { return u.title; }), c.format, recent.concat(t.mc.map(function (q) { return q.stem.slice(0, 80); })), memoryLine(c.id)), { max: 12000, task: "test" });
      ((res && res.mc) || []).forEach(function (q) { var s = sane(q); if (s) { s.unit = String(q.unit || ""); s.level = q.level || 4; s.explain = q.explain || ""; t.mc.push(s); } });
      ((res && res.short) || []).forEach(function (q) { if (q && q.prompt) t.short.push({ unit: String(q.unit || ""), prompt: String(q.prompt), answer: String(q.answer || ""), points: (q.points || []).map(String) }); });
    }
    if (nMC && !t.mc.length && !t.matching.length) throw new Error("no usable questions came back; try again");
  }
  S.tests.push(t); if (S.tests.length > 30) S.tests = S.tests.slice(-30); save();
  return t;
}
function takeTest(m, c, t) {
  var bar = el("div", "timerbar"); var left = el("span", "tleft tnum"); bar.appendChild(el("span", "tname", t.title)); bar.appendChild(el("span", "spacer")); bar.appendChild(left);
  var submit = btn("Hand it in", "sm primary", function () { finish(); }); bar.appendChild(submit);
  bar.appendChild(armed(btn("Quit", "sm quiet"), "Quit", "Quit without scoring?", function () { clearInterval(T.timer); T.test = null; render(); }));
  m.appendChild(bar);
  function tick() { if (!document.body.contains(left)) { clearInterval(T.timer); return; } var rem = t.minutes * 60000 - (Date.now() - T.start); var neg = rem < 0; rem = Math.abs(rem); var mm = Math.floor(rem / 60000), ss = Math.floor(rem % 60000 / 1000); left.textContent = (neg ? "Over by " : "") + mm + ":" + String(ss).padStart(2, "0") + (neg ? "" : " left"); bar.classList.toggle("over", neg); }
  clearInterval(T.timer); T.timer = setInterval(tick, 1000); tick();
  var n = 1;
  if (t.matching.length) {
    var mb = block(m, "Matching", rightPair(el("span", "small muted", plural(t.matching.length, "point")), tchip(t.matching.length * QMIN.matching)));
    for (var g = 0; g < t.matching.length; g += 10) {
      var grp = t.matching.slice(g, g + 10), bank = shuffle(grp.map(function (x) { return x.answer; }));
      var bx = el("div", "bankbox"); bank.forEach(function (bb, j) { bx.appendChild(el("div", null, String.fromCharCode(65 + j) + ". " + bb)); }); mb.appendChild(bx);
      grp.forEach(function (it) {
        var row = el("div", "mrow"); row.appendChild(el("div", "mnum", String(n))); row.appendChild(el("div", "mprompt" + (it.verse ? " verse" : ""), it.prompt));
        var sel = document.createElement("select"); sel.setAttribute("aria-label", "Answer for " + n); var bl = el("option", null, "choose"); bl.value = ""; sel.appendChild(bl);
        bank.forEach(function (a, j) { var o = el("option", null, String.fromCharCode(65 + j) + ".  " + a); o.value = a; sel.appendChild(o); });
        if (T.answers.m[it.id]) sel.value = T.answers.m[it.id];
        sel.onchange = function () { T.answers.m[it.id] = sel.value; };
        row.appendChild(sel); mb.appendChild(row); n++;
      });
    }
  }
  if (t.mc.length) {
    var cb = block(m, "Multiple choice", rightPair(el("span", "small muted", plural(t.mc.length, "point")), tchip(t.mc.length * QMIN.testmc)));
    t.mc.forEach(function (q, qi) {
      var box = el("div", "tq"); box.appendChild(el("div", "pkh")).appendChild(el("span", "pkn", String(n)));
      if (q.stimulus && String(q.stimulus).trim()) box.appendChild(el("div", "q-stimulus", q.stimulus));
      box.appendChild(el("div", "q-stem", q.stem));
      var bs = q.options.map(function (o, i) { var b = el("button", "choice pick"); b.type = "button"; b.appendChild(el("span", "ltr", String.fromCharCode(65 + i))); b.appendChild(el("span", "ct", o.text)); if (T.answers.c[qi] === i) b.classList.add("sel"); b.onclick = function () { T.answers.c[qi] = i; bs.forEach(function (x, j) { x.classList.toggle("sel", j === i); }); }; return b; });
      bs.forEach(function (b) { box.appendChild(b); }); cb.appendChild(box); n++;
    });
  }
  if (t.short.length) {
    var sb = block(m, "Short answer", rightPair(el("span", "small muted", t.short.length * 2 + " points"), tchip(t.short.length * QMIN.testshort)));
    t.short.forEach(function (q, si) { var box = el("div", "tq"); box.appendChild(el("div", "pkh")).appendChild(el("span", "pkn", String(n))); box.appendChild(el("div", "q-stem", q.prompt)); var ta = document.createElement("textarea"); ta.rows = 5; ta.id = "ts_" + t.id + "_" + si; ta.value = T.answers.s[si] || ""; ta.oninput = function () { T.answers.s[si] = ta.value; }; box.appendChild(ta); sb.appendChild(box); n++; });
  }
  var end = el("div", "row"); end.style.marginTop = "18px"; end.appendChild(btn("Hand it in", "primary", function () { finish(); })); m.appendChild(end);
  function finish() {
    var unanswered = t.matching.filter(function (it) { return !T.answers.m[it.id]; }).length + t.mc.filter(function (q, i) { return T.answers.c[i] === undefined; }).length;
    if (unanswered && !finish.armed) { finish.armed = true; toast(plural(unanswered, "question") + " left blank. Press Hand it in again to finish anyway.", true); setTimeout(function () { finish.armed = false; }, 5000); return; }
    clearInterval(T.timer);
    var res = { elapsed: Date.now() - T.start, m: {}, c: {}, s: {}, sAns: Object.assign({}, T.answers.s), byUnit: {} };
    t.matching.forEach(function (it) { var ok = T.answers.m[it.id] === it.answer; res.m[it.id] = { ok: ok, pick: T.answers.m[it.id] || "" }; recordAnswer(ok); if (!ok) { gradeItem(it.id, 1); logMistake({ courseId: c.id, source: "Practice test", stem: it.prompt, picked: T.answers.m[it.id] || "(blank)", right: it.answer, why: it.note }); } });
    t.mc.forEach(function (q, i) { var pick = T.answers.c[i], ok = pick !== undefined && q.options[pick].correct; res.c[i] = { ok: ok, pick: pick }; recordAnswer(ok, q.level); var u = q.unit || "General"; res.byUnit[u] = res.byUnit[u] || [0, 0]; res.byUnit[u][0]++; if (ok) res.byUnit[u][1]++; if (!ok) mistakeFromQ(q, pick !== undefined ? q.options[pick].text : "(blank)", "Practice test"); });
    res.shortPending = t.short.length > 0;
    scoreTest(t, res); t.taken = res; save(); T.mode = "review"; render(); window.scrollTo(0, 0);
  }
}
function scoreTest(t, res) {
  var got = 0, total = t.matching.length + t.mc.length + t.short.length * 2;
  Object.keys(res.m).forEach(function (k) { if (res.m[k].ok) got++; }); Object.keys(res.c).forEach(function (k) { if (res.c[k].ok) got++; });
  var pending = false; t.short.forEach(function (q, i) { var v = res.s[i]; if (v === undefined) pending = true; else got += v; });
  res.got = got; res.total = total; res.pct = total ? Math.round(got / total * 100) : 0; res.shortPending = pending;
}
function reviewTest(m, c, t) {
  var res = t.taken;
  head(m, t.title, "Taken " + fmtD(t.date) + " in " + Math.round(res.elapsed / 60000) + " of " + t.minutes + " minutes.", [btn("Back to tests", "sm quiet", function () { T.test = null; render(); }), btn("Print", "sm", function () { T.mode = "print"; render(); })]);
  var top = block(m); var g = el("div", "stats");
  [["Score", res.pct + "%", res.got + " of " + res.total + " points" + (res.shortPending ? ", short answers still to mark" : "")], ["Matching", t.matching.length ? Object.keys(res.m).filter(function (k) { return res.m[k].ok; }).length + " / " + t.matching.length : "–", "from your sets"], ["Multiple choice", t.mc.length ? Object.keys(res.c).filter(function (k) { return res.c[k].ok; }).length + " / " + t.mc.length : "–", "written from your material"]].forEach(function (s) { var st = el("div", "stat"); st.appendChild(el("div", "stat-label", s[0])); st.appendChild(el("div", "stat-value", s[1])); st.appendChild(el("div", "stat-note", s[2])); g.appendChild(st); });
  top.appendChild(g);
  var units = Object.keys(res.byUnit);
  if (units.length > 1) { var ub = block(m, "By unit"); units.forEach(function (u) { var b = res.byUnit[u]; var r = el("div", "grow"); r.appendChild(el("span", null, u)); r.appendChild(swipe(b[1] / b[0], b[1] / b[0] >= .9 ? "green" : b[1] / b[0] >= .75 ? "" : "pink")); r.appendChild(el("span", "gv", b[1] + "/" + b[0])); ub.appendChild(r); }); var worst = units.sort(function (a, b) { return res.byUnit[a][1] / res.byUnit[a][0] - res.byUnit[b][1] / res.byUnit[b][0]; })[0]; ub.appendChild(aside("Weakest unit: " + worst + ". The questions you missed are in Mistakes now, and tomorrow's packet will lean on them.")); }
  if (t.short.length) {
    var sb = block(m, "Mark your short answers", el("span", "small muted", "2 points each"));
    t.short.forEach(function (q, i) {
      var box = el("div", "tq"); box.appendChild(el("div", "q-stem", q.prompt));
      box.appendChild(el("div", "yours", res.sAns[i] || "(left blank)"));
      var mdl = el("div", "model"); mdl.appendChild(el("b", null, "Model answer. ")); mdl.appendChild(document.createTextNode(q.answer)); box.appendChild(mdl);
      if (q.points.length) { var ul = el("ul", "points"); q.points.forEach(function (p) { ul.appendChild(el("li", null, p)); }); box.appendChild(ul); }
      var r = el("div", "row");
      [0, 1, 2].forEach(function (v) { r.appendChild(btn(v + (v === 1 ? " point" : " points"), "sm" + (res.s[i] === v ? " primary" : ""), function () { res.s[i] = v; if (v < 2) logMistake({ courseId: c.id, source: "Practice test", stem: q.prompt, right: q.answer, why: q.points.join("; ") }); scoreTest(t, res); save(); render(); })); });
      box.appendChild(r); sb.appendChild(box);
    });
  }
  var missed = t.mc.map(function (q, i) { return { q: q, r: res.c[i] }; }).filter(function (x) { return !x.r.ok; });
  var mm = t.matching.filter(function (it) { return !res.m[it.id].ok; });
  if (missed.length || mm.length) {
    var wb = block(m, "What you missed");
    mm.forEach(function (it) { var row = el("div", "lrow"); var mid = el("div"); mid.appendChild(el("div", "lrow-title", it.prompt)); mid.appendChild(el("div", "lrow-note", "You put: " + (res.m[it.id].pick || "nothing") + ". Answer: " + it.answer)); row.appendChild(mid); wb.appendChild(row); });
    missed.forEach(function (x) { var cr = x.q.options.filter(function (o) { return o.correct; })[0]; var row = el("div", "lrow"); var mid = el("div"); mid.appendChild(el("div", "lrow-title", x.q.stem)); mid.appendChild(el("div", "lrow-note", "You put: " + (x.r.pick !== undefined ? x.q.options[x.r.pick].text : "nothing") + ". Answer: " + cr.text + ". " + (cr.why || ""))); if (x.r.pick !== undefined && x.q.options[x.r.pick].why) mid.appendChild(el("div", "small muted", "What your pick tested: " + x.q.options[x.r.pick].why)); row.appendChild(mid); wb.appendChild(row); });
    wb.appendChild(btn("Retry these in Mistakes", "primary", function () { T.test = null; S.mistakeTab = "retry"; go("mistakes"); }));
  } else if (!res.shortPending) m.appendChild(aside("Clean sheet. Build a harder one, or one on the next unit."));
}
function testPaper(c, t) {
  var p = paper(t.title, c.name + (t.units.length ? ". Covers: " + t.units.join(", ") : "") + ". " + t.minutes + " minutes.");
  var keyRows = [], n = 1;
  if (t.matching.length) { var s1 = psec(p, "Matching. Write the letter of the answer on the line."); for (var g = 0; g < t.matching.length; g += 10) { matchingPaper(s1, t.matching.slice(g, g + 10), n, keyRows); n += Math.min(10, t.matching.length - g); } }
  if (t.mc.length) { var s2 = psec(p, "Multiple choice. Circle the best answer."); t.mc.forEach(function (q) { pq(s2, n, { stem: q.stem, stimulus: q.stimulus, options: q.options }); keyRows.push([n, letterOf(q), (q.options.filter(function (o) { return o.correct; })[0] || {}).why]); n++; }); }
  if (t.short.length) { var s3 = psec(p, "Short answer. Two points each."); t.short.forEach(function (q) { pq(s3, n, { prompt: q.prompt }, { lines: 6 }); keyRows.push([n, q.answer, q.points.length ? "Full credit: " + q.points.join("; ") : ""]); n++; }); }
  var k = psec(p, "Answer key"); k.classList.add("key"); keyRows.forEach(function (r) { pkey(k, r[0], r[1], r[2]); });
  p.appendChild(el("div", "score", "Score ______ / " + (t.matching.length + t.mc.length + t.short.length * 2) + "     Time ______ min"));
  return p;
}

/* ── more printables ─────────────────────────────────────────────────── */
function setPaper(c, s, kind) {
  if (kind === "cards") {
    var p = paper(s.name + ": flashcards", c.name + ". Cut along the dashed lines, or fold down the middle and test yourself.");
    var sec = psec(p); sec.appendChild(el("div", "fold", "Prompt on the left, answer on the right."));
    var g = el("div", "cards"); s.items.forEach(function (it) { g.appendChild(el("div", null, it.prompt)); g.appendChild(el("div", null, it.answer + (it.note ? "\n" + it.note : ""))); }); sec.appendChild(g);
    return p;
  }
  var p2 = paper(s.name + ": matching", c.name + ". " + s.kind), keyRows = [], n = 1;
  var seen = {}, items = shuffle(s.items.slice()).filter(function (x) { if (seen[x.answer]) return false; seen[x.answer] = 1; return true; });
  var sec2 = psec(p2, "Write the letter of the answer on the line.");
  for (var g2 = 0; g2 < items.length; g2 += 10) { matchingPaper(sec2, items.slice(g2, g2 + 10), n, keyRows); n += Math.min(10, items.length - g2); }
  var k = psec(p2, "Answer key"); k.classList.add("key"); keyRows.forEach(function (r) { pkey(k, r[0], r[1]); });
  return p2;
}
function showSetPaper(c, s, kind) {
  var m = $("main"); m.textContent = ""; head(m, s.name, kind === "cards" ? "Flashcard sheet" : "Matching worksheet", [btn("Back to sets", "sm quiet", function () { render(); })]);
  var p = setPaper(c, s, kind);
  var other = btn(kind === "cards" ? "Matching worksheet instead" : "Flashcard sheet instead", "sm quiet", function () { showSetPaper(c, s, kind === "cards" ? "match" : "cards"); });
  var fresh = kind === "cards" ? null : btn("Shuffle a new one", "sm quiet", function () { showSetPaper(c, s, kind); });
  m.appendChild(paperActions(p, s.name + " " + (kind === "cards" ? "flashcards" : "matching"), { extra: [other].concat(fresh ? [fresh] : []) })); m.appendChild(p);
}
function lessonPaper(c, u, ls) {
  var p = paper(u.title, c.name + ". Lesson handout.");
  var s0 = psec(p); var bx = el("div", "box"); bx.appendChild(el("p", null, ls.big_idea)); s0.appendChild(bx);
  (ls.sections || []).forEach(function (sec) { var s = psec(p, sec.heading); String(sec.body || "").split(/\n{2,}/).forEach(function (t) { if (t.trim()) s.appendChild(el("p", null, t.trim())); }); if (sec.example) { var ex = el("div", "box"); ex.appendChild(el("b", null, "Worked example. ")); ex.appendChild(document.createTextNode(sec.example)); s.appendChild(ex); } });
  if ((ls.traps || []).length) { var st = psec(p, "Where people lose points"); ls.traps.forEach(function (t) { var d = el("p"); d.appendChild(el("b", null, t.wrong + " ")); d.appendChild(document.createTextNode(t.fix)); st.appendChild(d); }); }
  if ((ls.terms || []).length) { var sv = psec(p, "Terms"); var tw = el("div", "two"); ls.terms.forEach(function (t) { var d = el("p"); d.appendChild(el("b", null, t.term + ". ")); d.appendChild(document.createTextNode(t.def)); tw.appendChild(d); }); sv.appendChild(tw); }
  var keyRows = [];
  if ((ls.checks || []).length) { var sc = psec(p, "Check yourself"); ls.checks.forEach(function (q, i) { pq(sc, i + 1, q); keyRows.push([i + 1, letterOf(q), (q.options.filter(function (o) { return o.correct; })[0] || {}).why]); }); }
  if (keyRows.length) { var k = psec(p, "Answer key"); k.classList.add("key"); keyRows.forEach(function (r) { pkey(k, r[0], r[1], r[2]); }); }
  return p;
}
function nightPaper() {
  var p = paper("Tonight", fmtLong());
  var any = false;
  S.courses.forEach(function (c) {
    var pl = autoPlan(c.id); var open = pl.items.filter(function (i) { return !i.done; }); if (!open.length) return; any = true;
    var s = psec(p, c.name + (planMinutes(c.id) ? ", about " + planMinutes(c.id) + " min" : ""));
    open.forEach(function (t) { var r = el("div", "mrowp"); r.appendChild(el("div", null, "☐")); r.appendChild(el("div", "tag", t.mins ? t.mins + " min" : "")); var d = el("div"); d.appendChild(el("b", null, t.label)); if (t.note) d.appendChild(el("div", "why", t.note)); r.appendChild(d); s.appendChild(r); });
  });
  var due = S.assignments.filter(function (a) { return !a.done && a.due && daysTo(a.due) >= 0 && daysTo(a.due) <= 7; });
  if (due.length) { var s2 = psec(p, "Due this week"); due.forEach(function (a) { var r = el("div", "mrowp"); r.appendChild(el("div", null, "☐")); r.appendChild(el("div", "tag", fmtD(a.due))); r.appendChild(el("div", null, (a.courseId ? course(a.courseId).name + ": " : "") + a.title)); s2.appendChild(r); }); }
  if (!any && !due.length) psec(p).appendChild(el("p", null, "Nothing left for tonight."));
  return p;
}
function printTonight() {
  var root = el("div"); root.appendChild(nightPaper());
  var n = 0; S.courses.forEach(function (c) { var pk = packetFor(c.id); if (pk) { root.appendChild(packetPaper(c, pk)); n++; } });
  var r = $("printRoot"); r.textContent = "";
  Array.prototype.forEach.call(root.children, function (p, i) { var cl = p.cloneNode(true); cl.querySelectorAll(".key").forEach(function (k) { k.classList.add("show"); }); if (i) cl.style.breakBefore = "page"; r.appendChild(cl); });
  try { window.print(); } catch (e) { toast("Your browser blocked printing.", true); }
  return n;
}

/* ── homework help: hints first ──────────────────────────────────────── */
function homeworkHelp(m, c) {
  if (!hasKey()) { needKey(m, "Homework help"); return; }
  S.hw = S.hw || {}; var hw = S.hw[c.id] = S.hw[c.id] || { question: "", history: [], photo: null };
  var thread = el("div", "thread"); m.appendChild(thread);
  function paint() {
    thread.textContent = "";
    if (hw.question) { var q = el("div", "msg you"); q.appendChild(el("p", null, hw.question)); if (hw.photoName) q.appendChild(el("p", "small muted", "With a photo: " + hw.photoName)); thread.appendChild(q); }
    hw.history.forEach(function (h) { var row = el("div", "msg " + h.who); if (h.who === "you") row.appendChild(el("p", null, h.text)); else { if (h.label) row.appendChild(el("p", "small muted", h.label)); row.appendChild(answerNode(h.text, c.id)); } thread.appendChild(row); });
  }
  paint();
  if (!hw.question) {
    m.appendChild(el("p", "sub", "Paste the question, or add a photo of it. You get one hint at a time, so you still learn to do it. The full solution is there if you are stuck for good."));
    var ta = document.createElement("textarea"); ta.rows = 4; ta.id = "hwq"; ta.placeholder = "Type or paste the homework question."; m.appendChild(ta);
    var photo = null, pin = document.createElement("input"); pin.type = "file"; pin.accept = "image/*"; pin.style.display = "none";
    var pl = el("span", "small muted");
    pin.onchange = function () { photo = this.files[0] || null; pl.textContent = photo ? photo.name : ""; };
    var r = el("div", "row"); r.style.marginTop = "8px";
    r.appendChild(btn("Get the first hint", "primary", function () { var t = ta.value.trim(); if (!t && !photo) { toast("Type the question or add a photo.", true); return; } hw.question = t || "(see photo)"; hw.photoName = photo ? photo.name : ""; hw._photo = photo; hw.history = []; step("hint"); }));
    r.appendChild(btn("Add a photo", "", function () { pin.click(); })); r.appendChild(pl); r.appendChild(pin);
    m.appendChild(r); ta.focus(); return;
  }
  var att = document.createElement("textarea"); att.rows = 3; att.id = "hwa"; att.placeholder = "Your working or your answer, if you want it checked."; m.appendChild(att);
  var r2 = el("div", "row"); r2.style.marginTop = "8px";
  var bh = btn("Next hint", "primary", function () { step("hint"); });
  var bc = btn("Check my answer", "", function () { if (!att.value.trim()) { toast("Write your answer in the box first.", true); att.focus(); return; } step("check", att.value.trim()); });
  var bs = armed(btn("Show full solution", "quiet"), "Show full solution", "Sure? Try one more hint first", function () { step("solution"); });
  r2.appendChild(bh); r2.appendChild(bc); r2.appendChild(bs); r2.appendChild(el("span", "spacer"));
  r2.appendChild(btn("New question", "quiet", function () { S.hw[c.id] = { question: "", history: [] }; save(); render(); }));
  m.appendChild(r2);
  async function step(stage, attempt) {
    var w = working(stage === "check" ? "Reading your answer." : stage === "solution" ? "Writing out the solution." : "Thinking of a hint."); thread.appendChild(w);
    if (attempt) hw.history.push({ who: "you", text: attempt });
    try {
      var chunks = relevant(c.id, hw.question + " " + (attempt || ""), 7000);
      var prompt = homeworkPrompt(c, hw.question, chunks, hw.history, stage, attempt);
      var out = hw._photo ? await askWithImages(prompt, [hw._photo], { max: 2500 }) : await callClaude(prompt, { max: 2500 });
      var n = hw.history.filter(function (h) { return h.label && /^Hint/.test(h.label); }).length;
      hw.history.push({ who: "tutor", label: stage === "hint" ? "Hint " + (n + 1) : stage === "check" ? "Checking your answer" : "Full solution", text: out });
      if (hw.history.length > 24) hw.history = hw.history.slice(-24);
      save(); render();
    } catch (e) { w.remove(); thread.appendChild(notice(aiError(e))); }
  }
}
window.addEventListener("afterprint", function () { var r = $("printRoot"); if (r) r.textContent = ""; });
