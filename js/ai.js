/* Study Desk — Claude, called straight from the browser.
   Your key is stored on your account (or in this browser) and is sent only
   to Anthropic. Everything that is not generation runs without a key. */
"use strict";

var AI = { key: "", model: "claude-opus-5-5" };
var MODELS = [
  ["claude-opus-5-5", "Opus 5.5 — best questions and lessons"],
  ["claude-sonnet-5-5", "Sonnet 5.5 — faster, about half the cost"],
  ["claude-haiku-5-5", "Haiku 5.5 — cheapest, fine for sets and screenshots"]
];
function proxyOn() { var c = window.STUDY_CONFIG || {}; return !!(c.aiProxyUrl && Store.user); }
function hasKey() { return !!(AI.key && AI.key.length > 10) || proxyOn(); }

function parseJsonLoose(t) {
  if (!t) throw new Error("empty reply");
  try { return JSON.parse(t); } catch (e) {}
  var f = t.match(/```(?:json)?\s*([\s\S]+?)```/);
  if (f) { try { return JSON.parse(f[1].trim()); } catch (e) {} }
  var pairs = [["{", "}"], ["[", "]"]];
  for (var k = 0; k < pairs.length; k++) {
    var a = t.indexOf(pairs[k][0]), b = t.lastIndexOf(pairs[k][1]);
    if (a !== -1 && b > a) { try { return JSON.parse(t.slice(a, b + 1)); } catch (e) {} }
  }
  throw new Error("could not read JSON from the reply");
}

async function callClaude(content, opts) {
  opts = opts || {};
  if (!hasKey()) throw new Error("nokey");
  var body = { model: opts.model || AI.model, max_tokens: opts.max || 8000, messages: [{ role: "user", content: content }] };
  if (opts.effort) body.output_config = { effort: opts.effort };
  if (opts.system) body.system = opts.system;
  var useProxy = !(AI.key && AI.key.length > 10) && proxyOn();
  /* Opus 5.5 and Sonnet 5.5 can hand a declined request to a fallback model server-side. */
  var fb = !useProxy && /^claude-(opus|sonnet)-5-5$/.test(body.model);
  if (fb) body.fallbacks = "default";
  async function send(withFb) {
    var b = Object.assign({}, body); if (!withFb) delete b.fallbacks;
    var headers;
    if (useProxy) {
      var sess = await Store.sb.auth.getSession(), tok = sess && sess.data && sess.data.session ? sess.data.session.access_token : "";
      headers = { "content-type": "application/json", "Authorization": "Bearer " + tok, "apikey": (window.STUDY_CONFIG || {}).supabaseAnonKey || "" };
      b.task = opts.task || "general";
      return fetch(fnUrl("claude"), { method: "POST", signal: opts.signal, headers: headers, body: JSON.stringify(b) });
    }
    headers = { "content-type": "application/json", "x-api-key": AI.key, "anthropic-version": "2023-06-01", "anthropic-dangerous-direct-browser-access": "true" };
    if (withFb) headers["anthropic-beta"] = "server-side-fallback-2026-07-01";
    return fetch("https://api.anthropic.com/v1/messages", { method: "POST", signal: opts.signal, headers: headers, body: JSON.stringify(b) });
  }
  var res;
  try {
    res = await send(fb);
    /* If this account or model does not take the fallback option, ask once more without it. */
    if (fb && res.status === 400) { var peek = await res.clone().text(); if (/fallback|anthropic-beta|beta/i.test(peek)) res = await send(false); }
  } catch (e) { if (e && e.name === "AbortError") throw e; var ne = new Error("network"); ne.network = true; throw ne; }
  if (!res.ok) {
    var t = await res.text(), msg = "";
    try { msg = JSON.parse(t).error.message; } catch (e) { msg = t.slice(0, 160); }
    var err = new Error(msg); err.status = res.status; throw err;
  }
  var j = await res.json();
  if (j.stop_reason === "refusal") { var re = new Error("refusal"); re.refusal = true; throw re; }
  var text = (j.content || []).filter(function (b) { return b.type === "text"; }).map(function (b) { return b.text; }).join("");
  if (j.stop_reason === "max_tokens") text += "\n";
  AI.lastUsage = j.usage || null;
  if (useProxy && typeof PLAN === "object") PLAN.used = (PLAN.used || 0) + 1;
  return text;
}
async function askJSON(prompt, opts) { return parseJsonLoose(await callClaude(prompt, opts)); }

function blobToB64(blob) {
  return new Promise(function (res, rej) { var r = new FileReader(); r.onload = function () { res(String(r.result).split(",")[1]); }; r.onerror = rej; r.readAsDataURL(blob); });
}
/* Images go in as JPEG at a sane size; screenshots are often huge PNGs. */
function toJpeg(file, maxW) {
  return new Promise(function (res) {
    var url = URL.createObjectURL(file), img = new Image();
    img.onload = function () {
      var w = img.width, h = img.height, s = Math.min(1, (maxW || 1600) / w);
      var cv = document.createElement("canvas"); cv.width = Math.round(w * s); cv.height = Math.round(h * s);
      var cx = cv.getContext("2d"); cx.fillStyle = "#fff"; cx.fillRect(0, 0, cv.width, cv.height); cx.drawImage(img, 0, 0, cv.width, cv.height);
      URL.revokeObjectURL(url);
      cv.toBlob(function (b) { res(b || file); }, "image/jpeg", 0.86);
    };
    img.onerror = function () { URL.revokeObjectURL(url); res(file); };
    img.src = url;
  });
}
async function askWithImages(prompt, blobs, opts) {
  var content = [];
  for (var i = 0; i < blobs.length; i++) {
    var b = blobs[i], mt = b.type || "image/jpeg";
    if (!/^image\/(jpeg|png|webp|gif)$/.test(mt)) { b = await toJpeg(b); mt = "image/jpeg"; }
    content.push({ type: "image", source: { type: "base64", media_type: mt, data: await blobToB64(b) } });
  }
  content.push({ type: "text", text: prompt });
  return callClaude(content, opts);
}

function aiError(e) {
  if (!e) return "Something went wrong.";
  if (e.message === "nokey") return typeof needAIText === "function" ? needAIText("This") : "Add your Anthropic API key under Settings to use this.";
  if (e.status === 402) return needAIText("This");
  if (e.name === "AbortError") return "";
  if (e.refusal) return "Claude declined that one. Try again, or change the wording.";
  if (e.network) return "Could not reach Anthropic. Check your connection.";
  if (e.status === 401) return "That API key was rejected. Check it under Settings.";
  if (e.status === 403) return "That key is not allowed to do this. Check its permissions at console.anthropic.com.";
  if (e.status === 404 && /model/i.test(e.message || "")) return "That model is not available on your key. Pick another under Settings.";
  if (e.status === 429 && /daily/i.test(e.message || "")) return "That's today's AI allowance used up. It resets tomorrow, and everything else keeps working.";
  if (e.status === 429) return "Anthropic is rate limiting you. Wait a minute and try again.";
  if (e.status === 400 && /credit|balance/i.test(e.message || "")) return "Your Anthropic account is out of credit. Top up at console.anthropic.com.";
  if (e.status === 400 && /too (long|large)|prompt is too/i.test(e.message || "")) return "Too much material at once. Try a smaller unit.";
  if (e.status >= 500) return "Anthropic had a problem on their end. Try again in a moment.";
  if (/could not read JSON/.test(e.message || "")) return "That came back in a shape the app could not read. Try again.";
  return String(e.message || e).slice(0, 200);
}

/* ── retrieval: the pieces of your material that matter for a question ── */
function scoreChunks(cid, query, opts) {
  opts = opts || {};
  var words = norm(query).split(" ").filter(function (w) { return w.length > 3; });
  var seen = {}; words = words.filter(function (w) { if (seen[w]) return false; seen[w] = 1; return true; });
  var mine = chunksFor(cid);
  if (opts.fileId) mine = mine.filter(function (c) { return c.fileId === opts.fileId; });
  if (opts.pages) mine = mine.filter(function (c) { return c.page >= opts.pages[0] && c.page <= opts.pages[1]; });
  if (!mine.length) return [];
  var sc = mine.map(function (c) {
    var lc = c.text.toLowerCase(), n = 0;
    words.forEach(function (w) { var i = lc.indexOf(w); if (i >= 0) { n += 1; if (lc.indexOf(w, i + w.length) >= 0) n += 0.5; } });
    return { c: c, n: n };
  });
  sc.sort(function (a, b) { return b.n - a.n || a.c.idx - b.c.idx; });
  return sc;
}
function relevant(cid, query, maxChars, opts) {
  var sc = scoreChunks(cid, query, opts), out = [], total = 0;
  for (var i = 0; i < sc.length && total < (maxChars || 9000); i++) { out.push(sc[i].c); total += sc[i].c.text.length; }
  return out;
}
function ctxText(chunks) { return chunks.map(function (c) { return "[" + c.name + (c.page ? ", p." + c.page : "") + "]\n" + c.text; }).join("\n\n"); }
/* Even spread through a body of text, so page 300 counts as much as page 3. */
function sampleChunks(list, n) {
  if (list.length <= n) return list.slice();
  var step = list.length / n, out = [];
  for (var i = 0; i < n; i++) out.push(list[Math.floor(i * step)]);
  return out;
}

/* ── prompts ─────────────────────────────────────────────────────────── */
var STUDENT = "The student is in 9th grade, scores near 100 on classwork and 80 to 89 on tests, and is aiming for 95. The gap is recall under test conditions, not effort, so everything you write should build retrieval, not recognition.";

function setPrompt(courseName, text) {
  return [
    "Below is material from a high-school class: " + courseName + ".",
    "Pull out the pairs worth memorising for a test. A pair is a prompt and the one answer that goes with it.",
    "Good: a term and its definition, a quotation and its speaker, an event and its date, a person and who they are, a formula and what it is for, a process step and what it does, a structure and its function.",
    "Bad: anything vague, anything with more than one defensible answer, anything you had to invent.",
    "Use ONLY what the material says. If it is a worksheet with blanks, use the questions to see what is being tested, and supply answers only where the material gives them.",
    "Between 12 and 40 pairs, grouped into one to four sets by kind. Prompts and answers under 200 characters. The note is one line that helps it stick.",
    "", "=== MATERIAL ===", text, "",
    'Reply with only JSON: {"sets":[{"name":"short name","kind":"the question these ask","items":[{"prompt":"...","answer":"...","note":"..."}]}]}'
  ].join("\n");
}

/* No recall level: every question makes you use, connect or judge an idea. */
var LEVELS = { 3: ["Apply", "Use an idea on a real case, never a definition read back"], 4: ["Connect", "Two things at once"], 5: ["Analyse", "Close reading, all options plausible"], 6: ["Judge", "Competing readings"] };
var MIN = 3, MAX = 6;
function questionPrompt(c, level, sample, logs, ctx, recent) {
  return [
    "You write ONE multiple-choice question for a high-school student revising " + c.name + ".", STUDENT,
    "LEVEL " + level + " (" + LEVELS[level][0] + "): " + LEVELS[level][1] + ".",
    "", "OPTION RULES, all binding:",
    "- Exactly four options, same category and grain, within 25% of the same length.",
    "- Every wrong option encodes ONE specific mistake a real student makes, named in its 'why'.",
    "- At least two wrong options must tempt someone who studied but half-understood.",
    "- Never 'all of the above', 'none of the above', 'both A and B'.",
    "- The correct option must not be the longest or most hedged.",
    "- Not answerable by general knowledge or by eliminating nonsense.",
    level >= 4 ? "It must require two ideas at once; knowing one and not the other should fail it." : "",
    level >= 5 ? "Include a short stimulus (data, a passage, a scenario) that has to be read closely." : "",
    "Never a recall question: if a student could answer it by remembering one definition or fact, rewrite it so they must reason with that fact.",
    "Use only the material below. Do not invent facts.",
    "", "RECENTLY IN CLASS: " + (logs || "(not recorded)"),
    "ALREADY ASKED, do not resemble in scenario, structure or reasoning direction: " + (recent || []).slice(-8).join(" | "),
    "", "=== WHAT THEY ARE LEARNING ===", sample.slice(0, 50).join("\n"),
    ctx ? "\n=== FROM THEIR MATERIAL ===\n" + ctx : "",
    "", 'Reply with only JSON: {"stimulus":"short passage or empty","stem":"the question","options":[{"text":"...","correct":true,"why":"..."},{"text":"...","correct":false,"why":"the mistake this encodes"},{"text":"...","correct":false,"why":"..."},{"text":"...","correct":false,"why":"..."}],"teaches":"the one thing to remember"}'
  ].join("\n");
}

function mapPrompt(c, text, isBook) {
  return [
    "Below are evenly spaced excerpts from " + (isBook ? "a textbook" : "the material") + " for a high-school class: " + c.name + ". Page numbers are given where known.",
    isBook ? "Work out the chapters or units this book covers and where each one starts and ends. Use the headings and page numbers you can see; estimate boundaries where you must and say so in the summary."
           : "Work out the real topics this material covers, grouped the way a teacher would teach them. Four to twelve topics.",
    "For each unit give: a title a student would recognise, a two-sentence summary of what it is about, eight to fifteen keywords that appear in that unit (exact words from the text, lowercase), and the page range if known.",
    "Also list how the units connect: pairs that build on each other, contrast, or get confused. These matter more than the list.",
    "", "=== EXCERPTS ===", text, "",
    'Reply with only JSON: {"units":[{"title":"...","summary":"...","keywords":["..."],"from_page":0,"to_page":0}],"links":[{"a":"unit title","b":"unit title","how":"one line"}]}'
  ].join("\n");
}

function lessonPrompt(c, unit, ctx, logs) {
  return [
    "You are writing a lesson for a 9th-grade student on \"" + unit.title + "\" in " + c.name + ". " + STUDENT,
    "Teach it the way the best teacher they have ever had would: start from what they already know, build the idea, show it working, name the traps, then make them use it.",
    "Ground everything in the material below. Where the material gives a specific example, number, name or quotation, use that one. Do not invent facts that are not in the material or basic to the subject.",
    "Write in plain, direct sentences. Short paragraphs. No bullet lists inside the prose. No headings inside the body text, the app adds them.",
    "", "SECTIONS TO WRITE:",
    "big_idea: two or three sentences that say what this unit is really about and why it matters for the test.",
    "sections: four to seven, each with a heading, a body of 120 to 220 words, and one worked example (a concrete case walked through, 60 to 120 words).",
    "traps: three to five mistakes students make on tests about this, each stated as the wrong belief and then the fix.",
    "connections: two to four lines on how this unit links to other things in the course.",
    "terms: eight to twenty term and definition pairs worth memorising, from the material.",
    "checks: four multiple-choice questions, levels 3 to 5, four options each, every wrong option a real mistake with a why. Never 'all of the above'.",
    "slides: eight to twelve slides for a quick review, each a title and two to four short points. Last slide is 'What you must be able to do'.",
    "", "RECENTLY IN CLASS: " + (logs || "(not recorded)"),
    "", "=== MATERIAL ===", ctx, "",
    'Reply with only JSON: {"big_idea":"...","sections":[{"heading":"...","body":"...","example":"..."}],"traps":[{"wrong":"...","fix":"..."}],"connections":["..."],"terms":[{"term":"...","def":"..."}],"checks":[{"stem":"...","options":[{"text":"...","correct":true,"why":"..."},{"text":"...","correct":false,"why":"..."},{"text":"...","correct":false,"why":"..."},{"text":"...","correct":false,"why":"..."}],"level":4}],"slides":[{"title":"...","points":["..."]}]}'
  ].join("\n");
}

function animationPrompt(c, unit, lesson) {
  var gist = lesson ? lesson.big_idea + "\n" + (lesson.sections || []).map(function (s) { return s.heading + ": " + s.body.slice(0, 300); }).join("\n") : unit.summary;
  return [
    "Build a small interactive animation that teaches \"" + unit.title + "\" (" + c.name + ") to a 9th grader.",
    "It must be ONE self-contained HTML document: inline CSS, inline JavaScript, inline SVG or canvas. No external files, fonts, images or libraries. No fetch. No alert or prompt.",
    "Look: it must look like a careful teacher drew it on paper, not like a generated web page. White background, ink #171A18, one or two highlighter colours only (#FFE07A yellow, #9FD2F0 blue, #A8DE8C green, #FF9FB0 pink) and #1E5B45 for buttons. System sans-serif font, labels at least 14px. Flat shapes with thin 1.5px ink outlines. No gradients, no drop shadows, no glow, no emoji, no icons, no rounded cards, no title banner, no confetti or celebration effects. Fits in 720 by 420 pixels and scales with the window.",
    "Motion: animate only the thing that changes between steps, so the eye goes to it. Use transform and opacity only, never width, height, top or left. Ease every move with cubic-bezier(0.23, 1, 0.32, 1); things moving across the picture use cubic-bezier(0.77, 0, 0.175, 1). Durations 300 to 700ms, since this explains something. Nothing bounces, nothing loops forever, nothing starts from scale(0) (start from 0.9 and transparent). Never use transition: all. Respect prefers-reduced-motion by cross-fading instead of moving.",
    "Structure it as 4 to 7 steps. Show one step at a time with Back and Next buttons and a one-sentence caption per step that says what is happening and why. Each step must visibly change the picture: things move, appear, split, fill, flow. Step 1 is the starting state. The last step is the outcome.",
    "Where it helps, make something the student can drag, click or slide to see the effect, and say so in the caption.",
    "Keep the JavaScript simple and robust: no errors if the window is small, no timers that run forever.",
    "The content must match this lesson:", gist,
    "", "Reply with only the HTML document, starting with <!doctype html>. No explanation, no code fence."
  ].join("\n");
}

function guidePrompt(c, ctx, units, sets) {
  return [
    "Write a study guide for a 9th-grade student for " + c.name + ". " + STUDENT,
    "Plain text only. No markdown symbols, no asterisks, no hashes, no tables. Use short headings on their own line, then paragraphs and simple lists with a dash. It will be printed in a plain sans-serif font.",
    "Cover every unit below in order. For each: what it is about in plain words, the facts and terms that get tested, the one thing people confuse, and a three-question self-check at the end with the answers after it.",
    "End with a one-page 'night before the test' list: the twenty things to be able to say from memory.",
    "Ground everything in the material. Where it gives specific numbers, names or quotes, use those.",
    "Units: " + (units.length ? units.map(function (u) { return u.title; }).join("; ") : "(work them out from the material)"),
    sets.length ? "Sets already being learned: " + sets.join("; ") : "",
    "", "=== MATERIAL ===", ctx, "",
    "Reply with only the study guide text."
  ].join("\n");
}

function askPrompt(c, question, chunks, history) {
  return [
    "You are a tutor for a 9th-grade student in " + c.name + ". Answer from the student's own material below, and say which source each part comes from in square brackets like [Chapter 7.pdf, p.212].",
    "If the material does not cover it, say so plainly and then give a short general answer marked as general knowledge.",
    "Be direct and short. Explain the why, not just the what. If the question suggests a misunderstanding, name it kindly and fix it. End with one question back to the student that checks they got it.",
    history && history.length ? "\nEARLIER IN THIS CONVERSATION:\n" + history.slice(-6).map(function (h) { return (h.who === "you" ? "Student: " : "Tutor: ") + h.text; }).join("\n") : "",
    "", "=== MATERIAL ===", ctxText(chunks) || "(no material uploaded for this class yet)", "",
    "QUESTION: " + question
  ].join("\n");
}

function assignmentsPrompt(courses, todayIso) {
  return [
    "These are screenshots of a student's school portal (Blackbaud) showing their assignments. Today is " + todayIso + ".",
    "List every assignment, quiz, test, project or reading you can see. For each give: class as written on screen, a short title, the due date as YYYY-MM-DD (work it out from today's date if only a weekday is shown), the type (homework, quiz, test, project, reading, other), and whether it shows as completed or graded.",
    "The student's classes are: " + courses.map(function (c) { return c.name; }).join("; ") + ". Match each item to one of those names where you can; otherwise keep the name as shown.",
    "Do not invent anything that is not visible. If a date is unreadable, leave it empty.",
    "", 'Reply with only JSON: {"assignments":[{"class":"...","title":"...","due":"YYYY-MM-DD","type":"homework","done":false}]}'
  ].join("\n");
}

function tailorPrompt(c, logs, sets, due, fresh, assignments) {
  return [
    "A high-school student is revising for " + c.name + ". Build tonight's homework-sized study list.", STUDENT,
    "Keep it to four or five tasks, 25 to 40 minutes in total. Each task must be specific enough to start without thinking, and should name the exact thing to do, not 'review notes'.",
    "", "WHAT THEY DID IN CLASS RECENTLY:", logs || "(not recorded)",
    "", "SETS THEY ALREADY HAVE: " + (sets || "none yet"),
    "Due to review tonight: " + due + ". Not yet learned: " + fresh + ".",
    assignments ? "ASSIGNMENTS DUE SOON: " + assignments : "",
    "", 'Reply with only JSON: {"tasks":[{"label":"short imperative task","note":"one line on why","mins":8}]}'
  ].join("\n");
}

function ocrPrompt(labels) {
  return "These are pages " + labels.join(", ") + " of a high-school handout. Transcribe everything on them, in order: headings, numbered questions, table contents, labels on diagrams, captions. Where a diagram carries the meaning, describe it in one line inside square brackets. Do not summarise, do not add commentary, do not answer the questions.";
}

function mcRules() {
  return REALISM + " MC rules: exactly four options, same category and grain, within 25% of the same length; every wrong option encodes one specific mistake a real student makes, named in its why; never all of the above, none of the above or both A and B; the correct option is not the longest or most hedged.";
}
function packetPrompt(c, note, asg, ctx, weak, testInfo) {
  return [
    "Build tonight's practice packet for a 9th-grade student in " + c.name + ". " + STUDENT,
    "It takes 20 to 30 minutes, on paper or on screen. Center it on what happened in class today, then pull in one or two older things so they stay fresh.",
    "", "TODAY IN CLASS: " + (note || "(no note; use the most recent material and anything due soon)"),
    "DUE SOON: " + (asg || "nothing listed"), testInfo || "",
    "THINGS THEY KEEP MISSING: " + (weak || "nothing recorded yet"),
    "", "Write:",
    "title: short, names tonight's topic.",
    "recap: three to five short paragraphs that reteach today's content in plain words, as if they had missed class. Use the specific examples, numbers, names and quotations from the material.",
    "key_points: five to eight one-line facts worth knowing cold by tomorrow.",
    "vocab: four to ten terms from today with short definitions.",
    "practice: exactly eight questions in this order: type mc at level 3; mc at level 3; mc at level 4; mc at level 5; short (answer in one to three sentences); apply (a situation that is not in the material, solved with today's idea); connect (needs today's content and something earlier in the course); mc on one of the things they keep missing, or on older material if none.",
    mcRules(),
    "For short, apply and connect give a model answer and the two or three points a full-credit answer must include.",
    "challenge: one harder question that separates a 95 from an 85, with a model answer.",
    "Use only the material below and the subject's basics. Do not invent facts.",
    "", "=== MATERIAL ===", ctx || "(none uploaded)", "",
    'Reply with only JSON: {"title":"...","recap":["..."],"key_points":["..."],"vocab":[{"term":"...","def":"..."}],"practice":[{"type":"mc","level":3,"stimulus":"","stem":"...","options":[{"text":"...","correct":true,"why":"..."},{"text":"...","correct":false,"why":"..."},{"text":"...","correct":false,"why":"..."},{"text":"...","correct":false,"why":"..."}],"explain":"..."},{"type":"short","prompt":"...","answer":"...","points":["..."]}],"challenge":{"prompt":"...","answer":"..."}}'
  ].join("\n");
}
function testPrompt(c, nMC, nShort, ctx, unitTitles, format, recent, memory) {
  return [
    "Write part of a practice test for a 9th-grade student in " + c.name + ". " + STUDENT,
    format ? "The real test's format is: " + format + ". Match its style and difficulty." : "",
    unitTitles.length ? "Units covered: " + unitTitles.join("; ") + "." : "",
    nMC ? "Write " + nMC + " multiple-choice questions spread evenly across the units. Levels mixed: about a quarter at level 3 (apply an idea to a case), half at level 4 (needs two ideas at once), a quarter at level 5 (close reading of a short stimulus, data or passage you include). Tag each with its unit title exactly as given." : "Write no multiple-choice questions.",
    nShort ? "Then write " + nShort + " short-answer questions needing a two to four sentence answer, each with a model answer and the two or three points a full-credit answer must include." : "Write no short-answer questions.",
    mcRules(),
    recent && recent.length ? "Do not repeat or resemble these: " + recent.slice(-24).join(" | ") : "",
    "Use only the material below. Do not invent facts.", memory || "",
    "", "=== MATERIAL ===", ctx, "",
    'Reply with only JSON: {"mc":[{"unit":"...","level":4,"stimulus":"","stem":"...","options":[{"text":"...","correct":true,"why":"..."},{"text":"...","correct":false,"why":"..."},{"text":"...","correct":false,"why":"..."},{"text":"...","correct":false,"why":"..."}],"explain":"..."}],"short":[{"unit":"...","prompt":"...","answer":"...","points":["..."]}]}'
  ].join("\n");
}
function homeworkPrompt(c, question, chunks, history, stage, attempt) {
  var job = stage === "check" ? "They have written an attempt. Say what is right in it first. Then point to the first thing that is wrong or missing, without fixing it for them. If it is fully right, say so and say why."
    : stage === "solution" ? "They asked for the full solution. Walk through it step by step and say why each step follows. Then give the answer. Then give one similar question for them to try on their own."
    : "Give the next hint only: one small step, as a question or a nudge. Do not give the final answer or do the step for them. If this is the first hint, start with one sentence on what the question is really asking.";
  return [
    "You are helping a 9th-grade student with homework in " + c.name + ". The goal is that they can do the next one alone, so get them there themselves.",
    job,
    "Keep it short and plain. Where their class material helps, cite it like [file name, p.N].",
    history && history.length ? "\nSO FAR:\n" + history.slice(-8).map(function (h) { return (h.who === "you" ? "Student: " : "Tutor: ") + h.text; }).join("\n") : "",
    "", "=== THEIR MATERIAL ===", ctxText(chunks) || "(none)", "",
    "HOMEWORK QUESTION: " + question,
    attempt ? "THEIR ATTEMPT: " + attempt : ""
  ].join("\n");
}

var REALISM = "Write questions the way a strong high-school teacher writes them for a real test: realistic scenarios, short data tables, quotations, experiments and diagrams described in words, not trivia or definitions read back. If the material includes the teacher's own quizzes, tests or worksheets, match their wording, format and difficulty.";
function scanPrompt(c, n, todayIso) {
  return [
    "These " + n + " photos are a 9th-grade student's work from " + c.name + " class today (" + todayIso + "): notes, worksheets, handouts or the board.",
    "1. pages: transcribe each photo in order, one string per photo. Keep headings, numbered questions, answers the student wrote, tables, and labels on diagrams. Describe a diagram in one line in square brackets where it carries meaning. Do not summarise inside pages.",
    "2. summary: two to four plain sentences saying what the class actually covered today, specific enough to build a lesson from. Name the topic, the key ideas and any examples used.",
    "3. topics: three to eight short topic names.",
    "4. homework: anything written as homework, due work, or an upcoming quiz or test, with a due date as YYYY-MM-DD if one is visible (work it out from today's date if only a weekday is shown) and type homework, quiz, test, project or reading. Do not invent any.",
    "5. marked_wrong: any question visibly marked wrong by a teacher (an X, a red mark, points taken off). Give the question, what the student wrote, the correct answer if it is shown or clearly determinable from the material, and one line on why.",
    "", 'Reply with only JSON: {"pages":["..."],"summary":"...","topics":["..."],"homework":[{"title":"...","due":"YYYY-MM-DD","type":"homework"}],"marked_wrong":[{"question":"...","your_answer":"...","correct_answer":"...","why":"..."}]}'
  ].join("\n");
}
function reviewPrompt(c, since, notes, packets, mistakes, ctx, memory) {
  return [
    "Write a one-sitting review for a 9th-grade student in " + c.name + " covering everything since " + since + ". " + STUDENT,
    "It is what they read before a test. Be complete about what is likely to be tested and leave out filler.",
    "topics: every topic covered in this stretch, each with three to six bullet points of the facts, terms, processes, quotes or formulas that get tested.",
    "must_know: the fifteen to twenty-five things to be able to say from memory.",
    "traps: three to six mistakes this student has actually made or is likely to make, as the wrong belief and then the fix.",
    "practice: twelve mixed questions in test style: eight multiple choice (levels 3 to 5) and four short answer with an answer. " + mcRules(),
    "", "CLASS NOTES:", notes || "(none)", "", "PACKETS:", packets || "(none)", "", "MISTAKES:", mistakes || "(none)", "", memory || "",
    "", "=== MATERIAL ===", ctx || "(none)", "",
    'Reply with only JSON: {"topics":[{"title":"...","points":["..."]}],"must_know":["..."],"traps":[{"wrong":"...","fix":"..."}],"practice":[{"stem":"...","stimulus":"","options":[{"text":"...","correct":true,"why":"..."}]},{"prompt":"...","answer":"..."}]}'
  ].join("\n");
}
function harderPrompt(c, q, level, memory) {
  var cr = (q.options || []).filter(function (o) { return o.correct; })[0] || {};
  return [
    "A 9th-grade student in " + c.name + " just answered this question. Write a harder version that tests the same idea at level " + level + " (" + (LEVELS[level] || ["Judge"])[0] + ").",
    "ORIGINAL: " + (q.stimulus ? q.stimulus + "\n" : "") + q.stem, "ITS ANSWER: " + (cr.text || ""),
    level >= 5 ? "Use a new stimulus (a passage, data, or scenario not in the original) that has to be read closely, and make every wrong option tempting to someone who only memorised the original." : "Change the situation so the memorised answer to the original no longer works; they must reason it out.",
    level >= 6 ? "Make it a judgement: competing explanations or readings, where the best answer must be defended against a strong second-best." : "",
    "It must not be answerable by recognising the original's wording.", mcRules(), memory || "",
    'Reply with only JSON: {"stimulus":"","stem":"...","options":[{"text":"...","correct":true,"why":"..."},{"text":"...","correct":false,"why":"..."},{"text":"...","correct":false,"why":"..."},{"text":"...","correct":false,"why":"..."}],"teaches":"..."}'
  ].join("\n");
}
function explainPrompt(c, u, ls, text) {
  return [
    "A 9th-grade student in " + c.name + " was asked to explain \"" + u.title + "\" in their own words. Grade the explanation against the lesson below like a fair teacher.",
    "score: 0 to 10 for accuracy and completeness. got: what they explained correctly. missing: important ideas they left out. wrong: anything incorrect or muddled, stated plainly with the fix. followup: one question that targets the biggest gap.",
    "Be specific and encouraging, never vague.",
    "", "LESSON: " + ls.big_idea + "\n" + (ls.sections || []).map(function (s) { return s.heading + ": " + s.body; }).join("\n"),
    "", "THEIR EXPLANATION: " + text, "",
    'Reply with only JSON: {"score":7,"got":["..."],"missing":["..."],"wrong":["..."],"followup":"..."}'
  ].join("\n");
}
function extraPrompt(c, pk, ctx, memory) {
  return [
    "Write eight more practice questions for a 9th-grade student in " + c.name + " on tonight's topic: " + pk.title + ". " + STUDENT,
    "These are the extra, harder set: five mc at levels 4, 4, 5, 5, 6; one apply; one connect; one short. Do not repeat or resemble: " + pk.practice.map(function (q) { return (q.stem || q.prompt || "").slice(0, 80); }).join(" | "),
    mcRules(), "For apply, connect and short give a model answer and the points a full-credit answer needs.", memory || "",
    "", "=== MATERIAL ===", ctx, "",
    'Reply with only JSON: {"practice":[{"type":"mc","level":5,"stimulus":"","stem":"...","options":[{"text":"...","correct":true,"why":"..."}],"explain":"..."},{"type":"apply","prompt":"...","answer":"...","points":["..."]}]}'
  ].join("\n");
}


/* ═══ v16: the mastery engine ═══════════════════════════════════════════ */

var DEPTH = "Teach to Honors and AP depth. The material is the spine, but the student must understand how things actually work, not just what the slides say: include the standard mechanisms, definitions, exceptions and reasons an expert teacher of this course expects, even when the slides only name them. Anything beyond the material is fine if it is standard, correct course content; mark it beyond_slides.";

function conceptPrompt(c, unit, ctx, logs) {
  return [
    "You are building the concept dependency tree for one unit of a high-school course, " + c.name + ": \"" + unit.title + "\". " + STUDENT,
    DEPTH,
    "Break the unit into 6 to 12 concepts, the smallest ideas that can be mastered and tested on their own. Order them so every prerequisite comes before the concept that needs it.",
    "For each concept give:",
    "- key: c1, c2, ... in teaching order. prerequisites: keys of earlier concepts it depends on (empty for foundations).",
    "- title, and domain (the strand it belongs to, e.g. Taxonomy, Cell structure, Kinematics).",
    "- core_principles: 3 to 5 statements of how it works and why, each one complete sentence a student could be tested on. Mechanism, not vocabulary.",
    "- must_know: every term, name, rank, definition or formula a student must be fluent in, as \"term: exact meaning\". Be complete; if the unit lists categories (for example kingdoms, domains, ranks), list every one with its defining features.",
    "- common_misconceptions: 2 to 4, each the wrong belief a real student holds and the fix.",
    "- probe: exactly 2 diagnostic questions answered in a few sentences, testing understanding not recall (why, what would happen if, which and why). For each, look_for lists the 2 to 4 points a strong answer contains.",
    "- beyond_slides: true if the concept needed content the material does not state.",
    "", "RECENTLY IN CLASS: " + (logs || "(not recorded)"),
    "", "=== MATERIAL FOR THIS UNIT ===", ctx, "",
    'Reply with only JSON: {"concepts":[{"key":"c1","title":"...","domain":"...","prerequisites":[],"core_principles":["..."],"must_know":["term: meaning"],"common_misconceptions":[{"belief":"...","fix":"..."}],"probe":[{"q":"...","look_for":["..."]},{"q":"...","look_for":["..."]}],"beyond_slides":false}]}'
  ].join("\n");
}

var ARCH = {
  A: ["Mechanism", "Causal mechanism and why. Ask why or how something happens so the answer must be a causal chain of at least two linked steps. Not \"what is\"."],
  B: ["Error analysis", "Show a short, realistic piece of flawed student work or reasoning that contains one specific misconception. The student must find the flaw, say why it is wrong, and repair it."],
  C: ["Synthesis", "Cross-concept synthesis. The question can only be answered by combining this concept with one of its prerequisites or a neighbouring concept. Name neither in the question."],
  D: ["Construction", "Reverse-engineering and construction. Give an outcome, result or set of observations and make the student build what produced it, design an experiment, or construct an example or counterexample."]
};
function dokPrompt(c, node, arch, ctx, memory, asked, neighbours) {
  return [
    "You write ONE free-response question for a high-school student in " + c.name + ", on the concept \"" + node.title + "\". " + STUDENT,
    "Depth of Knowledge 3 or 4. FORBIDDEN: any question answerable by recalling a definition, a list, a name or a single fact. If a student who memorised the flashcards but does not understand could answer it, it is wrong.",
    "ARCHETYPE " + arch + ", " + ARCH[arch][0] + ": " + ARCH[arch][1],
    "Make it hard: the hardest version a top Honors or AP teacher would put on a test, answerable in 3 to 8 sentences. Use a concrete, realistic scenario or data where it helps.",
    "Core principles of this concept: " + (node.core_principles || []).join(" | "),
    "Known misconceptions to target: " + (node.common_misconceptions || []).map(function (m) { return m.belief; }).join(" | "),
    neighbours ? "Related concepts in the unit: " + neighbours : "",
    node.mastery && node.mastery.miscon && node.mastery.miscon.length ? "This student has shown these misconceptions before, aim at them: " + node.mastery.miscon.slice(-4).join(" | ") : "",
    memory || "",
    "ALREADY ASKED on this concept, do not repeat the scenario or reasoning: " + (asked || []).slice(-6).join(" | "),
    "", "=== MATERIAL ===", ctx, "",
    "The rubric is what the grader checks: accuracy (what must be correct), completeness (the full chain of reasoning, every step that must appear), edge (the exception, limit or boundary case a master would mention).",
    'Reply with only JSON: {"archetype":"' + arch + '","stimulus":"data, scenario or flawed work, or empty","stem":"the question","rubric":{"accuracy":"...","completeness":"...","edge":"..."},"model_answer":"a full-credit answer, 4 to 8 sentences","key_points":["..."],"misconception_targeted":"..."}'
  ].join("\n");
}

/* The grader never gives the answer away before the student has revised. */
function gradePrompt(c, node, q, answer, history) {
  return [
    "You are a strict, fair Socratic examiner grading one free-response answer from a 9th-grade Honors student in " + c.name + ". Concept: \"" + node.title + "\".",
    "Score three axes from 0 to 4. 4 = what a top AP grader gives full credit; 3 = correct with a small gap; 2 = partly right or vague; 1 = mostly wrong; 0 = blank or off topic.",
    "- accuracy: is every claim correct? One false claim caps this at 2.",
    "- completeness: is the full causal or logical chain there, every step, nothing hand-waved? Naming the right term without explaining the mechanism caps this at 2.",
    "- edge: does it handle the exception, limit or boundary case in the rubric? If the question has no real edge case, score whether they stated the conditions under which their answer holds.",
    "Do not be generous. Do not reward length, confidence or the right vocabulary used loosely.",
    "If any axis is below the bar (accuracy under 3, completeness under 3, or edge under 2), write pushback: ONE targeted counter-question or hint aimed at the weakest axis, for example a counterexample that breaks their claim, or \"what would happen if...\". Never state the answer, the missing step or the key term in the pushback. Each pushback must be different from the earlier ones.",
    "If they hold a misconception, name it in misconception, in a few words, otherwise empty.",
    "praise: one specific thing they did well, or empty. No filler.",
    "", "QUESTION: " + (q.stimulus ? q.stimulus + "\n" : "") + q.stem,
    "RUBRIC: accuracy: " + q.rubric.accuracy + " | completeness: " + q.rubric.completeness + " | edge: " + q.rubric.edge,
    "KEY POINTS: " + (q.key_points || []).join(" | "),
    "MODEL ANSWER (for you only): " + q.model_answer,
    history && history.length ? "EARLIER ATTEMPTS AND YOUR PUSHBACK:\n" + history.map(function (h, i) { return "Attempt " + (i + 1) + ": " + h.answer + "\nPushback: " + (h.pushback || ""); }).join("\n") : "",
    "", "STUDENT ANSWER NOW:\n" + answer, "",
    'Reply with only JSON: {"accuracy":0,"completeness":0,"edge":0,"pushback":"...","misconception":"","praise":""}'
  ].join("\n");
}

function probeGradePrompt(c, node, qa) {
  return [
    "Grade a two-question diagnostic probe for a 9th-grade Honors student in " + c.name + " on \"" + node.title + "\", before the concept is taught.",
    "Strict: score what the answers show they understand, not what they gesture at. Blank or \"I don't know\" is 0.",
    qa.map(function (x, i) { return "Q" + (i + 1) + ": " + x.q + "\nA strong answer has: " + (x.look_for || []).join("; ") + "\nStudent: " + (x.a || "(blank)"); }).join("\n\n"),
    "", "score: 0 to 100 for how much of this concept they already understand. gaps: what to teach first, in a few words each. misconceptions: wrong beliefs shown, a few words each.",
    'Reply with only JSON: {"score":0,"gaps":["..."],"misconceptions":["..."],"note":"one sentence to the student"}'
  ].join("\n");
}

function worksheetPrompt(c, level, topic, ctx, memory) {
  return [
    "Write a guided worksheet in the style of a top commercial Algebra and Geometry series (clean header, a boxed core concept, worked examples with strategy notes, then a ladder of practice) for " + c.name + " (" + level + "), topic: \"" + topic + "\". " + STUDENT,
    "Use LaTeX for all math, inline as $...$ and display as $$...$$. Escape backslashes for JSON.",
    "SECTIONS:",
    "- unit, topic, mastery_target (\"I can ...\"), big_idea (one sentence on why this matters).",
    "- core_concept: title, body (2 to 5 sentences), formulas (LaTeX strings, no dollar signs).",
    "- examples: 2 or 3 worked examples of rising difficulty. Each: problem, steps (3 to 7, each with do = the move in math, why = the strategy in words), answer.",
    "- fluency: 6 problems, direct but not trivial. setup: 4 problems where the work is translating words or a diagram into an equation. error: 2 items, each a short piece of student work with one realistic error (flawed_work), and the answer says what the error is and the correct result. frq: 1 AP-style multi-part free response (parts (a), (b), (c), each harder), with a scoring guide as the answer.",
    "DIAGRAMS: when a problem needs a figure, add diagram as one of these JSON specs (the app draws it, you only describe it):",
    '  {"type":"triangle","a":BC,"b":CA,"c":AB,"labels":["A","B","C"],"side_labels":["AB text","BC text","CA text"],"right":"C","angle_labels":{"A":"37°"}}',
    '  {"type":"circle","center":"O","points":[{"label":"A","deg":90},{"label":"P","deg":20,"outside":1.7}],"segments":[["O","A"]],"secants":[["P","B"]],"tangents":["A"],"segment_labels":{"OA":"5"}}',
    '    For tangent segments from an outside point P use "tangent_from":{"point":"P","names":["A","B"]} (the app finds the exact tangent points), and "segments_after":[["O","A"]] for segments that use those points.',
    '  {"type":"transversal","angle":65,"labels":{"1":"(3x+5)°","5":"110°"},"highlight":[1,5]}',
    '  {"type":"polygon","n":6,"labels":["A","B","C","D","E","F"],"side_labels":["8"]}',
    '  {"type":"graph","fns":["x^2","x"],"xmin":-1,"xmax":3,"secant":{"fn":0,"a":1,"b":2},"tangent":{"fn":0,"at":1},"riemann":{"fn":0,"a":0,"b":2,"n":4,"method":"left"},"between":{"f":1,"g":0,"a":0,"b":1},"points":[[1,1,"P"]]}',
    "  Graph functions use plain syntax: x^2, sqrt(x), sin(x), e^x, ln(x), abs(x).",
    "ANSWER KEY VERIFICATION, required: every problem with a numeric answer gets check, a way for the app to recompute the answer from the givens, independent of your working:",
    '  {"op":"value","expr":"sqrt(5^2+12^2)","value":13}   arithmetic only, numbers not variables. Use sind/cosd/tand/asind/acosd/atand for degrees, pi, sqrt, ln, log, nCr.',
    '  {"op":"solve","fn":"x^2-5x+6","roots":[2,3]}   fn is (left side) minus (right side) in x; every root must make it zero.',
    '  {"op":"deriv","fn":"x^3","at":2,"value":12}   {"op":"integral","fn":"x^2","a":"0","b":"3","value":9}',
    '  {"op":"riemann","fn":"x^2","a":0,"b":2,"n":4,"method":"left|right|mid|trap","value":1.75}   {"op":"limit","fn":"sin(x)/x","at":0,"value":1}',
    "  value is the exact decimal of your answer. Leave check null only when the answer is not a number (a proof, an explanation, an expression).",
    "Every problem must be solvable with the information given, have one correct answer, and be checked twice by you before you write the key.",
    memory ? "\n" + memory : "",
    ctx ? "\n=== FROM THEIR MATERIAL (match the teacher's notation and level) ===\n" + ctx : "",
    "",
    'Reply with only JSON: {"unit":"...","topic":"...","mastery_target":"I can ...","big_idea":"...","core_concept":{"title":"...","body":"...","formulas":["..."]},"examples":[{"problem":"...","diagram":null,"steps":[{"do":"...","why":"..."}],"answer":"...","check":null}],"fluency":[{"prompt":"...","diagram":null,"answer":"...","check":null}],"setup":[...],"error":[{"prompt":"...","flawed_work":"...","answer":"...","check":null}],"frq":[{"prompt":"...","parts":["(a) ...","(b) ...","(c) ..."],"diagram":null,"answer":"..."}]}'
  ].join("\n");
}
