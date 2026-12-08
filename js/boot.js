/* Study Desk — boot. */
"use strict";
(async function () {
  Store.loadKey();
  await Store.init();
  try {
    if (Store.mode === "cloud") {
      var cloud = null;
      try { cloud = await Store.loadState(); CHUNKS = await Store.loadChunks(); }
      catch (e) {
        /* Offline, or the account server is down: run from the last copy this browser kept. */
        var cached = null; try { cached = JSON.parse(localStorage.getItem(KEY_STATE + ".cache." + Store.user.id) || "null"); } catch (_) {}
        if (cached) { cloud = cached; Store.offline = true; toast("Could not reach your account. Showing the last copy from this browser.", true); }
        else throw e;
      }
      applyState(cloud || blankState());
    } else {
      var st = await Store.loadState();
      if (!st) {
        /* Older copy of the site kept everything in localStorage: carry it over once. */
        try {
          var old = JSON.parse(localStorage.getItem(KEY_LEGACY_STATE) || "null");
          if (old && old.courses) {
            applyState(old);
            var oc = JSON.parse(localStorage.getItem(KEY_LEGACY_CHUNKS) || "[]");
            var rows = oc.map(function (x, i) { return { id: (x.fileId || "f") + "_" + i, courseId: x.courseId, fileId: x.fileId, name: x.name, page: 0, idx: i, text: x.text }; });
            if (rows.length) { await IDB.put(rows); }
            await Store.saveStateNow();
            try { localStorage.removeItem(KEY_LEGACY_STATE); localStorage.removeItem(KEY_LEGACY_CHUNKS); } catch (_) {}
          }
        } catch (e) {}
      } else applyState(st);
      CHUNKS = await Store.loadChunks();
    }
  } catch (e) { showCrash("loading your data", e); }
  Store.loadKey();

  await refreshPlan();
  if (!S.courses.length) S.view = Store.sb && !Store.user ? "auth" : "welcome";
  else if (S.view === "auth" || !S.view) S.view = "dashboard";
  S.openUnit = S.openUnit || null;

  Array.prototype.forEach.call(document.querySelectorAll("[data-go]"), function (b) { b.onclick = function () { sideNav(b.dataset.go); }; });
  $("addClass").onclick = addClassFlow;
  $("authBtn").onclick = async function () {
    if (Store.user) { await Store.signOut(); PLAN.status = "free"; PLAN.loaded = false; S = blankState(); CHUNKS = []; S.view = "auth"; safeRender(); }
    else if (Store.sb) go("auth");
    else go("settings");
  };
  $("drawerClose").onclick = closeDrawer;
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") closeDrawer(); });
  function railSet(off) { document.body.classList.toggle("rail-off", off); try { localStorage.setItem("studydesk.rail", off ? "off" : "on"); } catch (e) {} }
  try { railSet(localStorage.getItem("studydesk.rail") === "off"); } catch (e) {}
  $("railBtn").onclick = function () { railSet(true); };
  $("railOpen").onclick = function () { railSet(false); };
  $("deepExit").onclick = function () { S.deepOff = true; save(); render(); };
  if (Store.sb) Store.sb.auth.onAuthStateChange(function (ev) { if (ev === "SIGNED_OUT" && S.view !== "auth") { S = blankState(); CHUNKS = []; S.view = "auth"; safeRender(); } });
  window.addEventListener("beforeunload", function () { if (Store.pending) { clearTimeout(saveT); try { Store.saveStateNow(); } catch (e) {} } });
  safeRender();
  handleCheckoutReturn();
})();
