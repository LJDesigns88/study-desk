/* Study Desk — core: state, helpers, storage, accounts, UI primitives.
   Plain script, shared globals. Load order: config, core, ai, ingest, plan, views, boot. */
"use strict";

var DAY = 86400000;
var APP_VERSION = 6;

/* ── state ───────────────────────────────────────────────────────────── */
function blankState() {
  return {
    v: APP_VERSION, courses: [], active: "", view: "dashboard",
    sets: [], files: [], prog: {}, ladder: {}, log: [], plans: {},
    assignments: [], sync: { lastShot: "", history: [] },
    units: {}, unitLinks: {}, lessons: {}, guides: {}, chat: {},
    packets: {}, tests: [], mistakes: [], scans: [], reviews: {}, reviewSince: {},
    schedDone: {}, studyTime: "19:00", nightBudget: 60,
    recent: [], stats: { answered: 0, right: 0, days: {} },
    drillRight: 0, drillTotal: 0,
    concepts: {}, worksheets: {}, deepOff: false
  };
}
var S = blankState();
var CHUNKS = [];            /* {id,courseId,fileId,name,page,idx,text} */
var L = { queue: [], total: 0, learned: 0 };
var ctl = null;

/* ── small helpers ───────────────────────────────────────────────────── */
var $ = function (i) { return document.getElementById(i); };
function el(t, c, x) { var n = document.createElement(t); if (c) n.className = c; if (x != null) n.textContent = x; return n; }
function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
function uid() { return Math.random().toString(36).slice(2, 10); }
function today() { var d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
function isoPlus(n) { var d = new Date(Date.now() + n * DAY); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
function daysTo(iso) { if (!iso) return null; var d = new Date(iso + "T12:00:00"); if (isNaN(d)) return null; var t = new Date(today() + "T12:00:00"); return Math.round((d - t) / DAY); }
function fmtD(iso) { if (!iso) return ""; var d = new Date(iso + "T12:00:00"); return isNaN(d) ? iso : d.toLocaleDateString(undefined, { month: "short", day: "numeric" }); }
function fmtLong(iso) { var d = iso ? new Date(iso + "T12:00:00") : new Date(); return d.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" }); }
function whenWord(iso) { var n = daysTo(iso); if (n === null) return ""; if (n < 0) return Math.abs(n) + "d overdue"; if (n === 0) return "today"; if (n === 1) return "tomorrow"; if (n < 7) return new Date(iso + "T12:00:00").toLocaleDateString(undefined, { weekday: "long" }); return fmtD(iso); }
function plural(n, w) { return n + " " + w + (n === 1 ? "" : "s"); }
function norm(s) { return String(s || "").toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim(); }

function course(id) {
  id = id || S.active;
  for (var i = 0; i < S.courses.length; i++) if (S.courses[i].id === id) return S.courses[i];
  return S.courses[0] || { id: "", name: "No class yet", grades: [], exam: "", overall: 0 };
}
function setsFor(c) { return S.sets.filter(function (s) { return s.courseId === c; }); }
function itemsFor(c) { var o = []; setsFor(c).forEach(function (s) { s.items.forEach(function (it) { o.push({ set: s, item: it }); }); }); return o; }
function P(id) { return S.prog[id] || { learned: 0, due: 0, reps: 0, ease: 2.5, interval: 0, lapses: 0 }; }
function dueIn(c) { var n = Date.now(); return itemsFor(c).filter(function (x) { var p = P(x.item.id); return p.learned && p.due && p.due <= n; }); }
function unlearned(c) { return itemsFor(c).filter(function (x) { return !P(x.item.id).learned; }); }
function chunksFor(c) { return CHUNKS.filter(function (x) { return x.courseId === c; }); }
function filesFor(c) { return S.files.filter(function (f) { return f.courseId === c; }); }
function assignFor(c) { return S.assignments.filter(function (a) { return a.courseId === c; }); }

/* ── IndexedDB for material (no 5 MB ceiling) ────────────────────────── */
var IDB = {
  db: null,
  open: function () {
    if (IDB.db) return Promise.resolve(IDB.db);
    return new Promise(function (res, rej) {
      if (!window.indexedDB) { rej(new Error("no indexeddb")); return; }
      var r = indexedDB.open("studydesk", 1);
      r.onupgradeneeded = function () {
        var d = r.result;
        if (!d.objectStoreNames.contains("chunks")) {
          var st = d.createObjectStore("chunks", { keyPath: "id" });
          st.createIndex("fileId", "fileId", { unique: false });
        }
      };
      r.onsuccess = function () { IDB.db = r.result; res(IDB.db); };
      r.onerror = function () { rej(r.error); };
    });
  },
  all: function () {
    return IDB.open().then(function (d) {
      return new Promise(function (res, rej) {
        var q = d.transaction("chunks").objectStore("chunks").getAll();
        q.onsuccess = function () { res(q.result || []); }; q.onerror = function () { rej(q.error); };
      });
    });
  },
  put: function (rows) {
    return IDB.open().then(function (d) {
      return new Promise(function (res, rej) {
        var tx = d.transaction("chunks", "readwrite"), st = tx.objectStore("chunks");
        rows.forEach(function (r) { st.put(r); });
        tx.oncomplete = function () { res(); }; tx.onerror = function () { rej(tx.error); };
      });
    });
  },
  removeFile: function (fileId) {
    return IDB.open().then(function (d) {
      return new Promise(function (res, rej) {
        var tx = d.transaction("chunks", "readwrite"), st = tx.objectStore("chunks");
        var q = st.index("fileId").openKeyCursor(IDBKeyRange.only(fileId));
        q.onsuccess = function () { var c = q.result; if (c) { st.delete(c.primaryKey); c.continue(); } };
        tx.oncomplete = function () { res(); }; tx.onerror = function () { rej(tx.error); };
      });
    });
  },
  clear: function () {
    return IDB.open().then(function (d) {
      return new Promise(function (res) { var tx = d.transaction("chunks", "readwrite"); tx.objectStore("chunks").clear(); tx.oncomplete = function () { res(); }; tx.onerror = function () { res(); }; });
    }).catch(function () {});
  }
};

/* ── Store: one interface, two backends ──────────────────────────────── */
var KEY_STATE = "studydesk.state.v5", KEY_API = "studydesk.key.v1", KEY_LEGACY_STATE = "studydesk.state.v1", KEY_LEGACY_CHUNKS = "studydesk.material.v1";
var Store = {
  mode: "local", sb: null, user: null, ready: false, lastSync: 0, pending: false, offline: false,
  libMissing: function () { var c = window.STUDY_CONFIG || {}; return !!(c.supabaseUrl && c.supabaseAnonKey) && !(window.supabase && window.supabase.createClient); },
  configured: function () { var c = window.STUDY_CONFIG || {}; return !!(c.supabaseUrl && c.supabaseAnonKey && window.supabase && window.supabase.createClient); },
  init: async function () {
    if (Store.configured()) {
      try {
        Store.sb = window.supabase.createClient(window.STUDY_CONFIG.supabaseUrl, window.STUDY_CONFIG.supabaseAnonKey, { auth: { persistSession: true, autoRefreshToken: true } });
        var r = await Store.sb.auth.getSession();
        Store.user = r && r.data && r.data.session ? r.data.session.user : null;
        Store.mode = Store.user ? "cloud" : "local";
        Store.sb.auth.onAuthStateChange(function (ev, session) {
          var u = session ? session.user : null;
          var was = Store.user ? Store.user.id : null;
          if ((u ? u.id : null) !== was) { Store.user = u; Store.mode = u ? "cloud" : "local"; }
        });
      } catch (e) { Store.sb = null; Store.mode = "local"; }
    }
    Store.ready = true;
  },
  /* ── auth ── */
  signUp: async function (email, pw) {
    var r = await Store.sb.auth.signUp({ email: email, password: pw });
    if (r.error) throw r.error;
    return r.data;
  },
  signIn: async function (email, pw) {
    var r = await Store.sb.auth.signInWithPassword({ email: email, password: pw });
    if (r.error) throw r.error;
    Store.user = r.data.user; Store.mode = "cloud";
    return r.data;
  },
  signOut: async function () { try { await Store.sb.auth.signOut(); } catch (e) {} Store.user = null; Store.mode = "local"; },
  resetPassword: async function (email) { var r = await Store.sb.auth.resetPasswordForEmail(email); if (r.error) throw r.error; },
  /* ── state ── */
  loadState: async function () {
    if (Store.mode === "cloud") {
      var r = await Store.sb.from("profiles").select("state,api_key,model").eq("id", Store.user.id).maybeSingle();
      if (r.error) throw r.error;
      if (r.data) {
        if (r.data.api_key) AI.key = r.data.api_key;
        if (r.data.model) AI.model = r.data.model;
        return r.data.state || null;
      }
      return null;
    }
    try { var raw = localStorage.getItem(KEY_STATE); return raw ? JSON.parse(raw) : null; } catch (e) { return null; }
  },
  saveStateNow: async function () {
    var snap = snapshot();
    if (Store.mode === "cloud") {
      try { localStorage.setItem(KEY_STATE + ".cache." + Store.user.id, JSON.stringify(snap)); } catch (e) {}
      var r = await Store.sb.from("profiles").upsert({ id: Store.user.id, state: snap, updated_at: new Date().toISOString() });
      if (r.error) throw r.error;
      Store.lastSync = Date.now();
    } else {
      localStorage.setItem(KEY_STATE, JSON.stringify(snap));
    }
  },
  saveKey: async function () {
    try { localStorage.setItem(KEY_API, JSON.stringify({ key: AI.key, model: AI.model })); } catch (e) {}
    if (Store.mode === "cloud") {
      var r = await Store.sb.from("profiles").upsert({ id: Store.user.id, api_key: AI.key, model: AI.model, updated_at: new Date().toISOString() });
      if (r.error) throw r.error;
    }
  },
  loadKey: function () {
    try { var k = localStorage.getItem(KEY_API); if (k) { var o = JSON.parse(k); if (o.key && !AI.key) AI.key = o.key; if (o.model) AI.model = o.model; } } catch (e) {}
  },
  /* ── material ── */
  loadChunks: async function () {
    if (Store.mode === "cloud") {
      var out = [], from = 0, page = 1000;
      while (true) {
        var r = await Store.sb.from("material").select("id,course_id,file_id,name,page,idx,text").eq("user_id", Store.user.id).order("file_id").order("idx").range(from, from + page - 1);
        if (r.error) throw r.error;
        var rows = r.data || [];
        rows.forEach(function (x) { out.push({ id: x.id, courseId: x.course_id, fileId: x.file_id, name: x.name, page: x.page || 0, idx: x.idx || 0, text: x.text }); });
        if (rows.length < page) break;
        from += page;
      }
      return out;
    }
    try { return await IDB.all(); } catch (e) {
      try { var raw = localStorage.getItem(KEY_LEGACY_CHUNKS); return raw ? JSON.parse(raw) : []; } catch (e2) { return []; }
    }
  },
  addChunks: async function (rows) {
    if (Store.mode === "cloud") {
      for (var i = 0; i < rows.length; i += 200) {
        var batch = rows.slice(i, i + 200).map(function (x) { return { id: x.id, user_id: Store.user.id, course_id: x.courseId, file_id: x.fileId, name: x.name, page: x.page || 0, idx: x.idx || 0, text: x.text }; });
        var r = await Store.sb.from("material").insert(batch);
        if (r.error) throw r.error;
      }
      return;
    }
    await IDB.put(rows);
  },
  removeFile: async function (fileId) {
    if (Store.mode === "cloud") { var r = await Store.sb.from("material").delete().eq("user_id", Store.user.id).eq("file_id", fileId); if (r.error) throw r.error; return; }
    await IDB.removeFile(fileId);
  },
  wipe: async function () {
    if (Store.mode === "cloud") {
      await Store.sb.from("material").delete().eq("user_id", Store.user.id);
      await Store.sb.from("profiles").upsert({ id: Store.user.id, state: blankState(), updated_at: new Date().toISOString() });
    } else {
      try { localStorage.removeItem(KEY_STATE); localStorage.removeItem(KEY_LEGACY_STATE); localStorage.removeItem(KEY_LEGACY_CHUNKS); } catch (e) {}
      await IDB.clear();
    }
  }
};

function snapshot() {
  return {
    v: APP_VERSION, courses: S.courses, active: S.active, view: S.view, sets: S.sets, files: S.files, prog: S.prog,
    ladder: S.ladder, log: S.log.slice(-400), plans: prunePlans(S.plans), assignments: S.assignments, sync: S.sync,
    units: S.units, unitLinks: S.unitLinks, lessons: S.lessons, guides: S.guides, chat: S.chat,
    packets: S.packets, tests: S.tests, mistakes: S.mistakes, scans: S.scans.slice(-120), reviews: S.reviews, reviewSince: S.reviewSince,
    schedDone: pruneDone(S.schedDone), studyTime: S.studyTime, nightBudget: S.nightBudget, recent: S.recent, stats: S.stats,
    drillRight: S.drillRight, drillTotal: S.drillTotal,
    concepts: S.concepts, worksheets: pruneWs(S.worksheets), deepOff: S.deepOff
  };
}
function pruneWs(w) { var out = {}; Object.keys(w || {}).forEach(function (k) { out[k] = (w[k] || []).slice(-10); }); return out; }
function pruneDone(d) { var out = {}, cut = isoPlus(-7); Object.keys(d || {}).forEach(function (k) { if (k.slice(0, 10) >= cut) out[k] = 1; }); return out; }
function prunePlans(p) { var out = {}, cut = isoPlus(-45); Object.keys(p).forEach(function (k) { if ((p[k].date || "") >= cut) out[k] = p[k]; }); return out; }
function applyState(d) {
  if (!d) return;
  var b = blankState();
  Object.keys(b).forEach(function (k) { if (d[k] !== undefined && d[k] !== null) S[k] = d[k]; else S[k] = b[k]; });
  if (!S.stats || !S.stats.days) S.stats = b.stats;
  if (!S.sync) S.sync = b.sync;
  S.assignments = Array.isArray(S.assignments) ? S.assignments : [];
  if (!S.courses.some(function (c) { return c.id === S.active; })) S.active = S.courses.length ? S.courses[0].id : "";
}

/* Debounced save with a visible sync state. */
var saveT = null;
function save() {
  clearTimeout(saveT);
  Store.pending = true; paintSync();
  saveT = setTimeout(function () {
    Store.saveStateNow().then(function () { Store.pending = false; Store.offline = false; paintSync(); })
      .catch(function (e) { Store.pending = false; Store.offline = true; paintSync(); toast(Store.mode === "cloud" ? "Could not sync to your account. Changes are kept here and will retry." : "Could not save. Your browser storage may be full.", true); });
  }, Store.mode === "cloud" ? 1500 : 500);
}
function paintSync() {
  var s = $("syncState"); if (!s) return;
  if (Store.mode === "cloud") s.textContent = Store.pending ? "Saving" : Store.offline ? "Not synced" : "Synced";
  else s.textContent = Store.pending ? "Saving" : "Saved here";
}

/* ── UI primitives ───────────────────────────────────────────────────── */
/* Time estimates. Reading at a studying pace, about 120 words a minute; question times from how long each kind really takes. */
var QMIN = { mc: 1.5, short: 3, apply: 4, connect: 4, challenge: 5, recall: 0.5, flash: 0.35, learn: 0.7, matching: 0.5, mistake: 1.2, testmc: 1.25, testshort: 4 };
function readMins(text) { var w = String(text || "").split(/\s+/).filter(Boolean).length; return w / 120; }
function fmtMins(m) { m = Math.max(1, Math.round(m)); return m >= 60 ? Math.floor(m / 60) + " hr" + (m % 60 ? " " + (m % 60) + " min" : "") : m + " min"; }
function tchip(mins, prefix) { return el("span", "tchip", (prefix || "") + fmtMins(mins)); }
function h2t(text, mins) { var h = el("h2", null, text); if (mins) { h.appendChild(document.createTextNode(" ")); h.appendChild(tchip(mins)); } return h; }
function rightPair(a, b) { var s = el("span", "row"); s.style.gap = "10px"; if (a) s.appendChild(a); if (b) s.appendChild(b); return s; }
function btn(label, cls, fn) { var b = el("button", "btn " + (cls || ""), label); b.type = "button"; b.onclick = fn; return b; }
function head(m, title, sub, actions) {
  var h = el("div", "head"); var r = el("div", "row"); r.appendChild(el("h1", null, title));
  if (actions && actions.length) { r.appendChild(el("span", "spacer")); actions.forEach(function (a) { r.appendChild(a); }); }
  h.appendChild(r); if (sub) h.appendChild(el("p", "sub", sub)); m.appendChild(h); return h;
}
function block(m, title, right) {
  var b = el("section", "block"); if (title) { var hh = el("div", "block-head"); var rr = el("div", "row"); rr.appendChild(el("h2", null, title)); if (right) { rr.appendChild(el("span", "spacer")); rr.appendChild(right); } hh.appendChild(rr); b.appendChild(hh); }
  m.appendChild(b); return b;
}
function swipe(frac, tone) { var sw = el("div", "swipe " + (tone || "")); var f = document.createElement("i"); f.style.transform = "scaleX(" + Math.max(0, Math.min(1, frac || 0)).toFixed(3) + ")"; sw.appendChild(f); return sw; }
function working(msg) { var w = el("div", "working"); w.appendChild(el("span", "spinner")); w.appendChild(el("span", null, msg)); return w; }
function empty(m, text, action) { var e = el("div", "empty"); e.appendChild(el("p", null, text)); if (action) e.appendChild(action); m.appendChild(e); return e; }
function notice(text) { return el("p", "notice", text); }
function aside(text) { return el("div", "aside", text); }

var toastT = null;
function toast(msg, bad) {
  var t = $("toast"); if (!t) return;
  t.textContent = msg; t.className = "toast on" + (bad ? " bad" : "");
  clearTimeout(toastT); toastT = setTimeout(function () { t.className = "toast"; }, bad ? 6000 : 2600);
}

/* Two-click confirm, since dialogs are unreliable in embedded browsers. */
function armed(b, label, confirmLabel, fn) {
  var on = false, t = null;
  b.onclick = function () {
    if (!on) { on = true; b.textContent = confirmLabel; t = setTimeout(function () { on = false; b.textContent = label; }, 4000); return; }
    clearTimeout(t); on = false; b.textContent = label; fn();
  };
  return b;
}

function modal(title, fields, onOk, okLabel) {
  var back = el("div", "modal"), card = el("div", "card");
  card.appendChild(el("h2", null, title));
  var ins = {};
  fields.forEach(function (f) {
    var w = el("div", "field");
    if (f.type === "note") { w.appendChild(el("p", "sub", f.l)); card.appendChild(w); return; }
    var lb = el("label", "fl", f.l); lb.setAttribute("for", "m_" + f.k); w.appendChild(lb);
    var i;
    if (f.type === "area") { i = document.createElement("textarea"); i.rows = f.rows || 6; }
    else if (f.type === "select") { i = document.createElement("select"); (f.opts || []).forEach(function (o) { var op = el("option", null, o[1]); op.value = o[0]; if (o[0] === f.v) op.selected = true; i.appendChild(op); }); }
    else { i = document.createElement("input"); i.type = f.type || "text"; }
    i.id = "m_" + f.k; if (f.type !== "select") i.value = f.v == null ? "" : f.v; if (f.ph) i.placeholder = f.ph;
    ins[f.k] = i; w.appendChild(i); card.appendChild(w);
  });
  var r = el("div", "row"); r.style.marginTop = "14px"; r.appendChild(el("span", "spacer"));
  r.appendChild(btn("Cancel", "quiet", close));
  r.appendChild(btn(okLabel || "Save", "primary", function () { var v = {}; Object.keys(ins).forEach(function (k) { v[k] = ins[k].value; }); close(); onOk(v); }));
  card.appendChild(r); back.appendChild(card);
  function close() { back.remove(); document.removeEventListener("keydown", esc); }
  function esc(e) { if (e.key === "Escape") close(); }
  back.onclick = function (e) { if (e.target === back) close(); };
  document.addEventListener("keydown", esc);
  $("modalRoot").appendChild(back);
  var first = fields.filter(function (f) { return f.type !== "note"; })[0]; if (first && ins[first.k]) ins[first.k].focus();
}

/* Source drawer: read a passage in context without leaving the screen. */
function openDrawer(title, meta, text) {
  var d = $("drawer"); d.classList.add("on");
  $("drawerTitle").textContent = title || "Source";
  $("drawerMeta").textContent = meta || "";
  var body = $("drawerBody"); body.textContent = ""; body.appendChild(el("div", "passage", text || ""));
  $("drawerClose").focus();
}
function closeDrawer() { $("drawer").classList.remove("on"); }
function showChunk(c) { if (!c) return; openDrawer(c.name, c.page ? "page " + c.page : "", c.text); }
function chunkById(id) { for (var i = 0; i < CHUNKS.length; i++) if (CHUNKS[i].id === id) return CHUNKS[i]; return null; }

/* ── never die silently ──────────────────────────────────────────────── */
function showCrash(where, err) {
  var m = $("main"); if (!m) return; m.textContent = "";
  head(m, "Something broke", "It happened in " + where + ". The rest of the app still works, and your material is safe.");
  m.appendChild(notice(String((err && err.message) || err)));
  try { var st = String(err && err.stack || "").split("\n").slice(0, 3).join("\n"); if (st) m.appendChild(el("p", "small muted mono", st)); } catch (e) {}
  var r = el("div", "row"); r.style.marginTop = "14px";
  r.appendChild(btn("Go to tonight", "primary", function () { S.view = "dashboard"; safeRender(); }));
  r.appendChild(btn("Settings", "", function () { S.view = "settings"; safeRender(); }));
  m.appendChild(r);
}
function safeRender() {
  try { paintSide(); } catch (e) {}
  try { render(); } catch (err) { showCrash("the " + S.view + " screen", err); }
  try { window.scrollTo(0, 0); } catch (e) {}
}
window.addEventListener("error", function (ev) { try { var m = $("main"); if (m && !m.children.length) showCrash("loading", ev.error || new Error(ev.message)); } catch (e) {} });
window.addEventListener("unhandledrejection", function (ev) { try { var r = ev.reason; if (r && r.message && !/AbortError|cancelled/.test(r.message)) toast(String(r.message).slice(0, 140), true); } catch (e) {} });

function go(v, cid) { if (cid) S.active = cid; S.view = v; closeDrawer(); safeRender(); save(); }
