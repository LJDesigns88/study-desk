/* Study Desk — reading files: PDF of any length, Word, text, whole folders.
   All of this is plain code in your browser. Nothing here spends credits
   except ocrFile, which is always behind a button. */
"use strict";

var TAKES = /\.(pdf|docx|txt|md|markdown|csv|vtt|srt)$/i;
var MEDIA = /\.(mp3|m4a|wav|aac|ogg|flac|mp4|mov|m4v|webm|mkv)$/i;
var IMAGES = /\.(png|jpe?g|webp|gif)$/i;
var MAXPAGES = 1200;
var PDFW = "pdf.worker.min.js";
var pdfReady = false;

function setupPdf() {
  if (pdfReady || !window.pdfjsLib) return;
  pdfReady = true;
  try { pdfjsLib.GlobalWorkerOptions.workerSrc = PDFW; } catch (e) {}
}
function withTimeout(p, ms, what) {
  return Promise.race([p, new Promise(function (_, rej) { setTimeout(function () { rej(new Error("timed out " + what)); }, ms); })]);
}
function progLine(msg, frac, id) {
  var box = $(id || "fileProg"); if (!box) return; box.textContent = "";
  box.appendChild(working(msg));
  if (frac != null) box.appendChild(swipe(frac));
}
function clearProg(id) { var b = $(id || "fileProg"); if (b) b.textContent = ""; }

/* ── chunking, with page numbers kept ─────────────────────────────────── */
function splitLong(t, size) {
  t = t.replace(/[ \t]{2,}/g, " ").replace(/\n{3,}/g, "\n\n").trim();
  var out = [], i = 0;
  while (i < t.length) {
    var end = Math.min(t.length, i + size);
    if (end < t.length) { var br = t.lastIndexOf("\n", end); if (br > i + size * 0.4) end = br; else { var sp = t.lastIndexOf(". ", end); if (sp > i + size * 0.4) end = sp + 1; } }
    out.push(t.slice(i, end).trim()); i = end;
  }
  return out.filter(function (x) { return x.length > 40; });
}
/* pages: array of page strings (PDF) or a single string. */
function chunkPages(pages) {
  var rows = [], idx = 0;
  if (typeof pages === "string") { splitLong(pages, 1800).forEach(function (t) { rows.push({ page: 0, idx: idx++, text: t }); }); return rows; }
  var buf = "", bufPage = 0;
  for (var p = 0; p < pages.length; p++) {
    var t = (pages[p] || "").trim(); if (!t) continue;
    if (buf && (buf.length + t.length > 1900)) { splitLong(buf, 1900).forEach(function (x) { rows.push({ page: bufPage, idx: idx++, text: x }); }); buf = ""; }
    if (!buf) bufPage = p + 1;
    buf += (buf ? "\n" : "") + t;
  }
  if (buf) splitLong(buf, 1900).forEach(function (x) { rows.push({ page: bufPage, idx: idx++, text: x }); });
  return rows;
}

/* ── PDF ─────────────────────────────────────────────────────────────── */
function looksLikeText(s) {
  if (!s || s.length < 80) return false;
  var letters = (s.match(/[A-Za-z]/g) || []).length, spaces = (s.match(/\s/g) || []).length;
  if ((letters + spaces) / s.length < 0.62) return false;
  return ((s.toLowerCase().match(/\b(the|and|of|to|a|in|is|that|for|cell|you|are|this|with)\b/g) || []).length) >= 4;
}
function unescapePdf(s) {
  var o = "";
  for (var i = 0; i < s.length; i++) {
    var ch = s[i]; if (ch !== "\\") { o += ch; continue; }
    var n = s[++i]; if (n === undefined) break;
    if (n === "n" || n === "r") o += "\n"; else if (n === "t") o += "\t"; else if (n === "b" || n === "f") o += " ";
    else if (n >= "0" && n <= "7") { var oct = n; while (oct.length < 3 && s[i + 1] >= "0" && s[i + 1] <= "7") oct += s[++i]; o += String.fromCharCode(parseInt(oct, 8)); }
    else o += n;
  }
  return o;
}
function extractOps(c) {
  var out = "", re = /\((?:\\.|[^\\()])*\)|<[0-9A-Fa-f\s]+>|\bTJ\b|\bTj\b|\bTD\b|\bTd\b|\bT\*\b|'|"/g, m;
  while ((m = re.exec(c)) !== null) {
    var t = m[0];
    if (t[0] === "(") out += unescapePdf(t.slice(1, -1));
    else if (t[0] === "<") { var hex = t.slice(1, -1).replace(/\s+/g, ""), s = ""; for (var i = 0; i + 1 < hex.length; i += 2) { var code = parseInt(hex.substr(i, 2), 16); if (code >= 32 || code === 10) s += String.fromCharCode(code); } out += s; }
    else if (t === "TD" || t === "Td" || t === "T*" || t === "'" || t === '"') out += "\n";
  }
  return out;
}
/* Backup reader with no library: inflate the content streams and pull the text operators. */
async function rawPdfText(buf) {
  if (typeof DecompressionStream === "undefined") return "";
  var bytes = new Uint8Array(buf), latin = new TextDecoder("latin1"), whole = latin.decode(bytes);
  var parts = [], i = 0, guard = 0;
  while (guard++ < 6000) {
    var s = whole.indexOf("stream", i); if (s === -1) break;
    var ds = whole.lastIndexOf("<<", s), dict = ds === -1 ? "" : whole.slice(ds, s);
    var p = s + 6; if (whole[p] === "\r") p++; if (whole[p] === "\n") p++;
    var e = whole.indexOf("endstream", p); if (e === -1) break;
    var end = e; while (end > p && (bytes[end - 1] === 10 || bytes[end - 1] === 13)) end--;
    var raw = bytes.subarray(p, end); i = e + 9;
    if (/\/Image|DCTDecode|JPXDecode|CCITTFaxDecode/.test(dict)) continue;
    var data = null;
    for (var k = 0; k < 2; k++) { try { var dec = new DecompressionStream(k ? "deflate-raw" : "deflate"); var ab = await new Response(new Blob([raw]).stream().pipeThrough(dec)).arrayBuffer(); data = new Uint8Array(ab); break; } catch (err) {} }
    if (!data) continue;
    var txt = latin.decode(data);
    if (/(Tj|TJ)/.test(txt)) parts.push(extractOps(txt));
  }
  return parts.join("\n").replace(/[ \t]{2,}/g, " ").replace(/\n{3,}/g, "\n\n").trim();
}
async function pdfText(buf, onProg) {
  if (!window.pdfjsLib) throw new Error("the PDF reader did not load; reload the page");
  setupPdf();
  var task = pdfjsLib.getDocument({ data: buf, disableAutoFetch: true, disableStream: true, disableFontFace: true, isEvalSupported: false, useWorkerFetch: false, stopAtErrors: false, standardFontDataUrl: "standard_fonts/" });
  var doc = await withTimeout(task.promise, 45000, "opening the PDF").catch(function (e) { try { task.destroy(); } catch (_) {} throw e; });
  var n = Math.min(doc.numPages, MAXPAGES), pages = [];
  for (var i = 1; i <= n; i++) {
    try {
      var pg = await withTimeout(doc.getPage(i), 20000, "page " + i);
      var tc = await withTimeout(pg.getTextContent(), 20000, "page " + i);
      var line = "", last = null;
      tc.items.forEach(function (x) { if (!x.str) return; if (last && x.transform && last.transform && Math.abs(x.transform[5] - last.transform[5]) > 2) line += "\n"; else if (line && !/\s$/.test(line)) line += " "; line += x.str; last = x; });
      pages.push(line);
    } catch (e) { pages.push(""); }
    if (onProg && (i % 3 === 0 || i === n)) onProg(i, doc.numPages);
    if (i % 2 === 0) await new Promise(function (r) { setTimeout(r, 0); });
  }
  try { doc.destroy(); } catch (e) {}
  return { pages: pages, count: doc.numPages, read: n };
}

/* ── folders ─────────────────────────────────────────────────────────── */
function readEntry(entry) {
  return new Promise(function (resolve) {
    if (!entry) { resolve([]); return; }
    if (entry.isFile) { entry.file(function (f) { resolve([f]); }, function () { resolve([]); }); return; }
    if (!entry.isDirectory) { resolve([]); return; }
    var rd = entry.createReader(), seen = [];
    (function next() {
      rd.readEntries(function (batch) {
        if (!batch.length) { Promise.all(seen.map(readEntry)).then(function (rs) { resolve(rs.reduce(function (a, b) { return a.concat(b); }, [])); }); return; }
        seen = seen.concat(batch); next();
      }, function () { resolve([]); });
    })();
  });
}
function filesFromDrop(dt) {
  var items = dt.items, entries = [];
  if (items && items.length && items[0].webkitGetAsEntry) { for (var i = 0; i < items.length; i++) { var e = items[i].webkitGetAsEntry(); if (e) entries.push(e); } }
  if (!entries.length) return Promise.resolve(Array.prototype.slice.call(dt.files || []));
  return Promise.all(entries.map(readEntry)).then(function (rs) { return rs.reduce(function (a, b) { return a.concat(b); }, []).filter(function (f) { return !/^\./.test(f.name); }); });
}
function wireDrop(drop, onFiles, onEnter) {
  ["dragenter", "dragover"].forEach(function (e) { drop.addEventListener(e, function (ev) { ev.preventDefault(); drop.classList.add("over"); }); });
  ["dragleave", "drop"].forEach(function (e) { drop.addEventListener(e, function (ev) { ev.preventDefault(); drop.classList.remove("over"); }); });
  drop.addEventListener("drop", async function (ev) { ev.preventDefault(); if (onEnter) onEnter(); var fs = await filesFromDrop(ev.dataTransfer); onFiles(fs); });
}

/* ── storing ─────────────────────────────────────────────────────────── */
async function storeText(name, pagesOrText, pageCount, cid, progId) {
  cid = cid || S.active;
  var fid = uid(), rows = chunkPages(pagesOrText);
  if (!rows.length) throw new Error("nothing readable in it");
  var chars = rows.reduce(function (a, r) { return a + r.text.length; }, 0);
  var full = rows.map(function (r) { return { id: fid + "_" + r.idx, courseId: cid, fileId: fid, name: name, page: r.page, idx: r.idx, text: r.text }; });
  if (S.files.some(function (f) { return f.courseId === cid && f.name === name && Math.abs(f.chars - chars) < 50; })) throw new Error("already added");
  try { await Store.addChunks(full); }
  catch (e) { throw new Error(Store.mode === "cloud" ? "could not save to your account: " + (e.message || e) : "browser storage refused it: " + (e.message || e)); }
  full.forEach(function (r) { CHUNKS.push(r); });
  S.files.push({ id: fid, courseId: cid, name: name, pages: pageCount || 0, chars: chars, added: today() });
  save();
  return fid;
}
async function removeFile(f) {
  S.files = S.files.filter(function (y) { return y.id !== f.id; });
  CHUNKS = CHUNKS.filter(function (x) { return x.fileId !== f.id; });
  if (S.units[f.courseId]) S.units[f.courseId] = S.units[f.courseId].filter(function (u) { return u.fileId !== f.id; });
  save();
  try { await Store.removeFile(f.id); } catch (e) { toast("Removed here, but could not remove it from your account: " + (e.message || e), true); }
}

async function addFile(file, cid, progId) {
  cid = cid || S.active;
  var name = file.name, lo = name.toLowerCase(), pages = null, count = 0;
  try {
    if (/\.pdf$/.test(lo)) {
      progLine("Opening " + name, 0, progId);
      var buf0 = await file.arrayBuffer();
      try {
        var r = await pdfText(buf0, function (i, n) { progLine("Reading " + name + ", page " + i + " of " + n, i / n, progId); });
        pages = r.pages; count = r.count;
      } catch (perr) {
        progLine("Reading " + name + " a different way", null, progId);
        var alt = await rawPdfText(buf0);
        if (looksLikeText(alt)) { pages = alt; count = 0; } else throw perr;
      }
    } else if (/\.docx$/.test(lo)) {
      progLine("Reading " + name, null, progId);
      if (!window.mammoth) throw new Error("the Word reader did not load; reload the page");
      var res = await window.mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() }); pages = res.value;
    } else { progLine("Reading " + name, null, progId); pages = await file.text(); }
  } catch (err) {
    clearProg(progId);
    var where = ""; try { where = String(err && err.stack || "").split("\n")[1] || ""; } catch (_) {}
    return { ok: false, name: name, reason: String((err && err.message) || err).slice(0, 140) + (where ? "  [" + where.trim().slice(0, 60) + "]" : "") };
  }
  var total = typeof pages === "string" ? pages.trim().length : pages.join("").trim().length;
  if (total < 80) { clearProg(progId); return { ok: false, name: name, reason: "no text layer (" + (count || 0) + " pages, image-only)", noText: true, file: file }; }
  try { await storeText(name, pages, count, cid, progId); }
  catch (e2) { clearProg(progId); return { ok: false, name: name, reason: e2.message || String(e2), dup: /already added/.test(e2.message || "") }; }
  clearProg(progId);
  return { ok: true, name: name, chars: total, pages: count };
}

/* Picture-only PDF: render pages and have Claude read them. Spends credits. */
async function ocrFile(file, cid, progId) {
  if (!file) { progLine("That file is not in memory any more. Drop it in again.", null, progId); return false; }
  if (!hasKey()) { progLine(needAIText("Reading picture-only pages"), null, progId); return false; }
  setupPdf();
  var doc;
  try { var buf = await file.arrayBuffer(); doc = await withTimeout(pdfjsLib.getDocument({ data: buf, disableAutoFetch: true, disableStream: true, disableFontFace: true, isEvalSupported: false, useWorkerFetch: false, standardFontDataUrl: "standard_fonts/" }).promise, 45000, "opening the PDF"); }
  catch (e) { progLine("Could not open " + file.name + ": " + ((e && e.message) || e), null, progId); return false; }
  var n = Math.min(doc.numPages, 60), per = 4, pagesOut = [];
  for (var start = 1; start <= n; start += per) {
    var blobs = [], labels = [];
    for (var i = start; i < start + per && i <= n; i++) {
      progLine("Looking at " + file.name + ", page " + i + " of " + n, i / n, progId);
      try {
        var pg = await doc.getPage(i), vp = pg.getViewport({ scale: 1.6 });
        var cv = document.createElement("canvas"); cv.width = Math.min(1600, Math.round(vp.width)); cv.height = Math.round(vp.height * (cv.width / vp.width));
        var sc = pg.getViewport({ scale: 1.6 * (cv.width / vp.width) });
        await pg.render({ canvasContext: cv.getContext("2d"), viewport: sc }).promise;
        var blob = await new Promise(function (r) { cv.toBlob(r, "image/jpeg", 0.82); });
        if (blob) { blobs.push(blob); labels.push(i); }
        cv.width = cv.height = 0;
      } catch (e) {}
      await new Promise(function (r) { setTimeout(r, 0); });
    }
    if (!blobs.length) continue;
    try {
      var text = await askWithImages(ocrPrompt(labels), blobs, { max: 6000, effort: "low" });
      var pieces = text.split(/\n(?=(?:page|p\.)\s*\d+\b)/i);
      labels.forEach(function (pn, k) { pagesOut[pn - 1] = pieces.length === labels.length ? pieces[k] : (k === 0 ? text : ""); });
    } catch (e) { progLine(aiError(e), null, progId); try { doc.destroy(); } catch (_) {} return false; }
  }
  try { doc.destroy(); } catch (e) {}
  for (var q = 0; q < n; q++) if (pagesOut[q] === undefined) pagesOut[q] = "";
  if (pagesOut.join("").trim().length < 60) { progLine("Still could not get text out of " + file.name + ".", null, progId); return false; }
  try { await storeText(file.name, pagesOut, n, cid, progId); } catch (e) { progLine(e.message || String(e), null, progId); return false; }
  progLine("Read " + file.name + " from " + n + " page pictures.", null, progId);
  return true;
}

/* Whole-folder intake with an honest per-file report. */
async function takeFiles(files, cid, progId, onEach) {
  var usable = files.filter(function (f) { return TAKES.test(f.name); });
  var media = files.filter(function (f) { return MEDIA.test(f.name); });
  var skipped = files.length - usable.length - media.length;
  var report = { ok: 0, failed: [], noText: [], dups: 0, media: media.length, skipped: skipped, total: usable.length };
  for (var i = 0; i < usable.length; i++) {
    progLine("File " + (i + 1) + " of " + usable.length + ": " + usable[i].name, i / usable.length, progId);
    var res;
    try { res = await withTimeout(addFile(usable[i], cid, progId), 240000, "took more than four minutes"); }
    catch (e) { res = { ok: false, name: usable[i].name, reason: String((e && e.message) || e).slice(0, 120) }; }
    if (res.ok) report.ok++; else if (res.noText) report.noText.push(res); else if (res.dup) report.dups++; else report.failed.push(res);
    if (onEach) onEach(report);
  }
  return report;
}
function paintReport(pb, report, cid, onDone) {
  pb.textContent = "";
  if (!report.total && !report.media) { pb.appendChild(notice("Nothing readable in that. PDFs, Word documents and text files work.")); return; }
  var line = "Done. " + report.ok + " of " + plural(report.total, "file") + " read";
  if (report.dups) line += ", " + report.dups + " already here";
  if (report.skipped) line += ", " + report.skipped + " skipped as unreadable types";
  pb.appendChild(el("p", "small muted", line + "."));
  if (report.media) pb.appendChild(aside(plural(report.media, "recording") + " skipped. A web page cannot turn audio into text. On an iPhone, open the Voice Memos recording and tap the transcript icon; on a Mac, drop the file into Notes and choose Transcribe. Then paste the text in the box below."));
  if (report.failed.length) { pb.appendChild(el("p", "small muted", "These failed, with the reason:")); report.failed.forEach(function (f) { pb.appendChild(el("p", "small muted", "• " + f.name + " — " + f.reason)); }); }
  if (report.noText.length) {
    pb.appendChild(aside(plural(report.noText.length, "file") + (report.noText.length === 1 ? " is" : " are") + " pictures with no text inside, which is what slides exports and scanned handouts usually are. Claude can read them by looking at the pages. That uses your credits, so it is on a button."));
    report.noText.forEach(function (f) {
      var r = el("div", "row"); r.style.marginTop = "6px"; r.style.marginBottom = "6px"; r.appendChild(el("span", "small", f.name));
      r.appendChild(btn("Read by looking", "sm", function () { ocrFile(f.file, cid, pb.id).then(function () { if (onDone) onDone(); }); }));
      pb.appendChild(r);
    });
    if (report.noText.length > 1) {
      var all = el("div", "row"); all.style.marginTop = "8px";
      all.appendChild(btn("Read all " + report.noText.length + " by looking", "sm primary", async function () { for (var k = 0; k < report.noText.length; k++) await ocrFile(report.noText[k].file, cid, pb.id); if (onDone) onDone(); }));
      pb.appendChild(all);
    }
  }
}
