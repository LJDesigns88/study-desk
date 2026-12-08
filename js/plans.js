/* Study Desk — plans.
   One plan: everything, free for 7 days with a card, then $7.99 a month. The AI runs on the owner's
   server, so students never see or need an API key.
   With serverAI off in config.js the app behaves as before: bring your own key. */
"use strict";

var PRICE_TEXT = "$7.99 a month", TRIAL_DAYS = 7;
var PLAN = { loaded: false, plan: "free", status: "free", trial_end: null, can_trial: true, used: 0, limit: 0, premium_used: 0, premium_limit: 0 };

function serverMode() { var c = window.STUDY_CONFIG || {}; return !!((c.serverAI || c.aiProxyUrl) && c.supabaseUrl); }
function fnUrl(name) { var c = window.STUDY_CONFIG || {}; if (name === "claude" && c.aiProxyUrl) return c.aiProxyUrl; return String(c.supabaseUrl).replace(/\/+$/, "") + "/functions/v1/" + name; }
function planLive() { return PLAN.status === "active" || PLAN.status === "trialing"; }
function ownKey() { return !!(AI.key && AI.key.length > 10); }
/* replaces the versions in ai.js: the server AI counts only on a live plan */
proxyOn = function () { return serverMode() && !!Store.user && planLive(); };
/* Selling: only an active trial or subscription unlocks the AI. Own keys are for running it privately. */
hasKey = function () { return serverMode() ? proxyOn() : ownKey(); };

async function fnCall(name, body) {
  var sess = await Store.sb.auth.getSession(), tok = sess && sess.data && sess.data.session ? sess.data.session.access_token : "";
  var r = await fetch(fnUrl(name), { method: "POST", headers: { "content-type": "application/json", "Authorization": "Bearer " + tok, "apikey": (window.STUDY_CONFIG || {}).supabaseAnonKey || "" }, body: JSON.stringify(body) });
  var j = {}; try { j = await r.json(); } catch (e) {}
  if (!r.ok) { var err = new Error((j.error && j.error.message) || ("The server answered " + r.status)); err.status = r.status; throw err; }
  return j;
}
async function refreshPlan() {
  if (!serverMode() || !Store.user) { PLAN.loaded = false; PLAN.status = "free"; return PLAN; }
  try { var p = await fnCall("claude", { usage: true }); Object.keys(p).forEach(function (k) { PLAN[k] = p[k]; }); PLAN.loaded = true; } catch (e) { PLAN.loadError = e.message; }
  return PLAN;
}
function trialDaysLeft() { if (PLAN.status !== "trialing" || !PLAN.trial_end) return null; return Math.max(0, Math.ceil((new Date(PLAN.trial_end) - Date.now()) / DAY)); }
function plusWord() { return PLAN.can_trial ? "Start your " + TRIAL_DAYS + "-day free trial" : "Subscribe, " + PRICE_TEXT; }

/* Feature lists, said once, used everywhere. */
var ALL_LIST = ["Lessons, slides and animations written from your own material", "Tonight's packet every night, built from what happened in class", "Tonight's list and a two-week schedule that plans every test backwards", "Practice tests in your teacher's format, with harder versions of any question", "Flashcards that come back right before you forget, matching and Learn pairs", "Scanning your classwork and Blackbaud screenshots", "Homework help, study guides, review sheets, Ask, and the mistakes notebook"];
var PLUS_LIST = ["Lessons, slides and animations written from your own material", "Tonight's packet every night, built from what happened in class", "Practice tests in your teacher's format, with harder versions of any question", "Scanning your classwork and Blackbaud screenshots", "Homework help, study guides, review sheets and Ask"];
var FREE_LIST = ["Reading your PDFs and Word files, any length", "Flashcards that come back right before you forget", "Matching, Learn pairs, and terms found in your files", "Tonight's list, the two-week schedule and calendar reminders", "Practice tests from your sets, grades, and the mistakes notebook"];

function startCheckout() {
  if (!serverMode()) { go("settings"); return; }
  if (!Store.user) { toast("Create a free account first. It takes a minute."); go("auth"); return; }
  var back = el("div", "modal"), card = el("div", "card");
  card.appendChild(el("h2", null, PLAN.can_trial ? "Start your " + TRIAL_DAYS + "-day free trial" : "Subscribe to Study Desk"));
  card.appendChild(el("p", null, PLAN.can_trial ? "Everything in Study Desk, free for " + TRIAL_DAYS + " days. Then " + PRICE_TEXT + ". Cancel any time before the trial ends in Settings and you pay nothing." : "Everything in Study Desk for " + PRICE_TEXT + ". Cancel any time in Settings."));
  card.appendChild(el("p", "small muted", "A parent or guardian enters the card on the next page. Payments are handled by Stripe; Study Desk never sees the card number."));
  var lab = el("label", "chk"); var cb = document.createElement("input"); cb.type = "checkbox"; cb.id = "consent";
  lab.appendChild(cb); lab.appendChild(document.createTextNode(" I am the parent or guardian paying, or I have their permission, and I agree to the Terms."));
  card.appendChild(lab);
  var status = el("p", "small muted"); status.setAttribute("aria-live", "polite");
  var r = el("div", "row"); r.style.marginTop = "16px"; r.appendChild(el("span", "spacer"));
  r.appendChild(btn("Not now", "quiet", close));
  var go1 = btn("Continue to checkout", "primary", async function () {
    if (!cb.checked) { status.textContent = "Tick the box first."; return; }
    go1.disabled = true; status.textContent = "Opening checkout.";
    try { var j = await fnCall("billing", { action: "checkout", consent: true }); window.location.href = j.url; }
    catch (e) { go1.disabled = false; status.textContent = e.message; }
  });
  r.appendChild(go1); card.appendChild(r); card.appendChild(status);
  back.appendChild(card);
  function close() { back.remove(); document.removeEventListener("keydown", esc); }
  function esc(e) { if (e.key === "Escape") close(); }
  back.onclick = function (e) { if (e.target === back) close(); };
  document.addEventListener("keydown", esc);
  $("modalRoot").appendChild(back); cb.focus();
}
async function openPortal(b) {
  if (b) b.disabled = true;
  try { var j = await fnCall("billing", { action: "portal" }); window.location.href = j.url; }
  catch (e) { if (b) b.disabled = false; toast(e.message, true); }
}

/* Shown wherever an AI feature is opened without a live subscription or a key. */
function needAIText(what) {
  if (serverMode()) return what + " needs an active subscription. " + (Store.user ? plusWord() + " under Settings." : "Sign in to start your free trial.");
  return what + " needs your Anthropic API key. Add it under Settings.";
}
function plusPitch(m, what) {
  var e = el("div", "empty");
  e.appendChild(el("p", null, what + " needs an active subscription."));
  var ul = el("ul", "points"); ALL_LIST.forEach(function (x) { ul.appendChild(el("li", null, x)); }); e.appendChild(ul);
  var r = el("div", "row"); r.style.marginTop = "12px";
  if (Store.user) r.appendChild(btn(plusWord(), "primary", startCheckout));
  else r.appendChild(btn("Create a free account", "primary", function () { go("auth"); }));
  r.appendChild(el("span", "small muted", PLAN.can_trial ? "Free for " + TRIAL_DAYS + " days, then " + PRICE_TEXT + ". Cancel any time." : PRICE_TEXT + ". Cancel any time."));
  e.appendChild(r); m.appendChild(e); return e;
}

/* The plan, in Settings. */
function planBlock(parent) {
  var box = el("div", "planbox");
  function paint() {
    box.textContent = "";
    var live = planLive(), days = trialDaysLeft();
    box.appendChild(el("div", "tl", live ? (PLAN.status === "trialing" ? "Free trial" : "Subscribed, " + PRICE_TEXT) : "No active subscription"));
    if (!PLAN.loaded && PLAN.loadError) box.appendChild(el("p", "small muted", "Could not check your plan right now."));
    else if (live) {
      box.appendChild(el("p", "small muted", (days != null ? plural(days, "day") + " left in your trial. After that, " + PRICE_TEXT + ". " : PRICE_TEXT + ". ") + "Today: " + PLAN.used + " of " + PLAN.limit + " AI requests" + (PLAN.premium_limit ? ", " + PLAN.premium_used + " of " + PLAN.premium_limit + " lessons and tests." : ".")));
      var pb = btn("Manage subscription", "sm", function () { openPortal(pb); }); box.appendChild(pb);
      box.appendChild(el("p", "small muted", "Cancel, change the card, or see receipts. Canceling keeps Study Desk on until the end of what is paid for."));
    } else {
      box.appendChild(btn(plusWord(), "primary", startCheckout));
      if (PLAN.status === "past_due" || PLAN.status === "canceled") { var mb = btn("Billing details", "sm quiet", function () { openPortal(mb); }); box.appendChild(mb); }
    }
  }
  paint(); parent.appendChild(box);
  refreshPlan().then(paint);
}

/* A slim line on Tonight about the plan. */
function planNote(m) {
  if (!serverMode() || !Store.user) return;
  var days = trialDaysLeft();
  if (PLAN.status === "trialing" && days != null) {
    var n = el("div", "aside"); n.appendChild(document.createTextNode("Free trial: " + plural(days, "day") + " left. ")); var a = btn("Manage", "sm quiet", function () { go("settings"); }); n.appendChild(a); m.appendChild(n); return;
  }
}

/* The door: shown to a signed-in account with no trial or subscription. */
function viewPaywall(m) {
  document.body.classList.add("public");
  var h = el("div", "head");
  h.appendChild(el("h1", null, PLAN.can_trial ? "Start your " + TRIAL_DAYS + "-day free trial" : (PLAN.status === "past_due" ? "Your last payment didn't go through" : "Your subscription has ended")));
  h.appendChild(el("p", "sub", PLAN.can_trial ? "Everything in Study Desk, free for " + TRIAL_DAYS + " days, then " + PRICE_TEXT + ". Cancel any time before the trial ends and you pay nothing." : (PLAN.status === "past_due" ? "Update the card to keep using Study Desk. Your classes and progress are safe." : "Subscribe again for " + PRICE_TEXT + ". Your classes and progress are still here.")));
  m.appendChild(h);
  var b = block(m, "What you get");
  var ul = el("ul", "points"); ALL_LIST.forEach(function (x) { ul.appendChild(el("li", null, x)); }); b.appendChild(ul);
  var r = el("div", "row"); r.style.marginTop = "16px";
  if (!PLAN.loaded && PLAN.loadError) { b.appendChild(notice("Couldn't check your subscription just now. Check your connection and reload the page.")); }
  else if (PLAN.status === "past_due") { var pb = btn("Update the card", "primary", function () { openPortal(pb); }); r.appendChild(pb); }
  else r.appendChild(btn(plusWord(), "primary", startCheckout));
  r.appendChild(btn("Sign out", "quiet", async function () { await Store.signOut(); PLAN.status = "free"; PLAN.loaded = false; S = blankState(); CHUNKS = []; S.view = "auth"; safeRender(); }));
  b.appendChild(r);
  b.appendChild(el("p", "small muted", "Signed in as " + ((Store.user && Store.user.email) || "") + ". A parent or guardian enters the card. Payments are handled by Stripe."));
}

/* Coming back from Stripe. The webhook can lag a few seconds behind the redirect. */
async function handleCheckoutReturn() {
  var q = new URLSearchParams(location.search), st = q.get("checkout");
  if (!st) return;
  try { history.replaceState(null, "", location.pathname + location.hash); } catch (e) {}
  if (st === "cancel") { toast("Checkout canceled. Nothing was charged."); return; }
  toast("Setting up your account.");
  for (var i = 0; i < 10; i++) { await refreshPlan(); if (planLive()) break; await new Promise(function (r) { setTimeout(r, 2000); }); }
  if (planLive()) { toast(PLAN.status === "trialing" ? "Your free trial has started." : "You're subscribed."); safeRender(); }
  else toast("Almost there. It switches on within a minute; reload the page if it hasn't.", true);
}

/* Free: find term and definition pairs in your files with plain code, no AI. */
function findPairsFree(cid) {
  var seen = {}, pairs = [];
  var re = /^\s*(?:[-•*]\s*|\d{1,3}[.)]\s*)?([A-Z][A-Za-z0-9'’()\- ]{1,48}?)\s*(?::|\s[–—-]\s|\s=\s)\s*(.{6,220})$/;
  chunksFor(cid).forEach(function (c) {
    c.text.split(/\n/).forEach(function (ln) {
      var m = ln.match(re); if (!m) return;
      var term = m[1].trim(), def = m[2].trim().replace(/\s+/g, " ");
      if (term.split(" ").length > 6 || /^(Name|Date|Period|Class|Teacher|Page|Directions|Answer|Question|Note|Notes|Score|Total)$/i.test(term)) return;
      if (/^\d+$/.test(def) || def.length < 6 || /_{3,}/.test(def)) return;
      var k = norm(term); if (seen[k]) return; seen[k] = 1;
      pairs.push({ prompt: term, answer: def.replace(/[.;,]$/, "") });
    });
  });
  return pairs;
}
function buildFreeSets(cid) {
  var pairs = findPairsFree(cid);
  if (pairs.length < 4) { toast(pairs.length ? "Only found " + plural(pairs.length, "term") + ". Type a set instead, or use Build from material." : "No term and definition lines found in your files. Type a set instead.", true); return 0; }
  var made = 0;
  for (var i = 0; i < pairs.length && made < 6; i += 30) {
    var items = pairs.slice(i, i + 30).map(function (p, j) { return { id: uid() + "_" + j, prompt: p.prompt, answer: p.answer, note: "", verse: false }; });
    if (items.length < 4) break;
    S.sets.push({ id: uid(), courseId: cid, name: "Terms from your files" + (i ? " " + (i / 30 + 1) : ""), kind: "What does this mean?", items: items, free: true }); made++;
  }
  plan(cid).items = []; plan(cid).built = false; save(); paintSide();
  toast("Found " + plural(pairs.length, "term") + " and made " + plural(made, "set") + ".");
  return made;
}
