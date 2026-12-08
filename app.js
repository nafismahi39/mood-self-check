/* Mood Self-Check v2 — front end (no framework, no build step) */
"use strict";
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]));
const LS = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
  del(k) { try { localStorage.removeItem(k); } catch {} },
};
const rid = () => [...crypto.getRandomValues(new Uint8Array(6))].map(b => b.toString(16).padStart(2, "0")).join("");
const fmtDate = ts => new Date(ts).toLocaleDateString(undefined, {day: "numeric", month: "short", year: "numeric"});
/* ---------------------------------------------------------------- anonymous storage (Google Sheet via Apps Script) */
const STORE_URL = (window.MSC_CONFIG || {}).storageUrl || "";
const nowUTC = () => new Date().toISOString().slice(0, 16).replace("T", " ");
function store(rec) {
  if (!STORE_URL || !S.consent.store) return;
  // "no-cors" + text/plain: the browser sends the data without asking the sheet for permission first; nothing comes back
  fetch(STORE_URL, {method: "POST", mode: "no-cors", headers: {"Content-Type": "text/plain;charset=utf-8"},
                    body: JSON.stringify({app_version: "3.0", submitted_utc: nowUTC(), ...rec})}).catch(() => {});
}
const flatAnswers = a => Object.fromEntries(Object.entries(a).map(([k, v]) => [k, Array.isArray(v) ? v.join("; ") : v]));
async function storeThesis(r) {
  try {
    await Engine.loadExtra();
    const c = Engine.compare(r.answers);
    Object.assign(r, c); saveLast();
    const t5 = Object.fromEntries(Object.entries(c.top5).map(([k, v]) => ["score_" + k.toLowerCase().replace(/[^a-z0-9]+/g, "_"), +(v.score / 100).toFixed(4)]));
    store({type: "thesis", record_id: r.record_id, pair_id: S.pairId, ...flatAnswers(r.answers), main_score: +(r.score / 100).toFixed(4),
           main_result: r.support ? "support" : "okay", ...t5, score_temporal_rf: +(c.temporal.score / 100).toFixed(4)});
  } catch (e) { console.warn(e); }
}

let C = null;                                   // config from the server
const S = {                                     // session state (answers are never kept after the tab closes)
  consent: {info: false, store: true}, step: 0, answers: {}, phqItems: Array(9).fill(null), phqDiff: null,
  ml: null, phq: null, pairId: rid(), lastType: null,
};
const last = LS.get("msc_last", null);          // last result, kept on this device only
if (last) { S.ml = last.ml || null; S.phq = last.phq || null; S.lastType = last.lastType || null; }
const saveLast = () => LS.set("msc_last", {ml: S.ml, phq: S.phq, lastType: S.lastType});

/* ---------------------------------------------------------------- visuals */
function mix(a, b, t) { const p = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)); const A = p(a), B = p(b);
  return "#" + A.map((x, i) => Math.round(x + (B[i] - x) * t).toString(16).padStart(2, "0")).join(""); }

function moni(areas = {}, score = 20, size = 170) {
  const v = k => areas[k] ?? 0;
  const t = Math.max(0, Math.min(1, (score - 15) / 70));
  const body = mix("#62c9a5", "#f2a65a", t), dark = mix("#2f8f6e", "#b8662a", t);
  const sleepy = v("sleep") > 2, mood = v("mood"), lonely = v("social") > 1.5, phone = v("media") > 2, energy = v("function");
  const eyes = sleepy
    ? `<path d="M70 92 q10 7 20 0" stroke="#1d2939" stroke-width="4" fill="none" stroke-linecap="round"/><path d="M110 92 q10 7 20 0" stroke="#1d2939" stroke-width="4" fill="none" stroke-linecap="round"/>
       <text x="150" y="58" font-size="20" font-weight="800" fill="${dark}">z</text><text x="164" y="42" font-size="14" font-weight="800" fill="${dark}" opacity=".7">z</text>`
    : `<circle cx="80" cy="90" r="8" fill="#1d2939"/><circle cx="120" cy="90" r="8" fill="#1d2939"/><circle cx="83" cy="87" r="2.6" fill="#fff"/><circle cx="123" cy="87" r="2.6" fill="#fff"/>`;
  const mouth = mood > 5 ? `<path d="M84 126 q16 -12 32 0" stroke="#1d2939" stroke-width="4.5" fill="none" stroke-linecap="round"/>`
    : mood > 1 ? `<path d="M86 122 h28" stroke="#1d2939" stroke-width="4.5" stroke-linecap="round"/>`
    : `<path d="M82 116 q18 16 36 0" stroke="#1d2939" stroke-width="4.5" fill="none" stroke-linecap="round"/>`;
  const friends = lonely
    ? `<circle cx="190" cy="168" r="11" fill="#d0d5dd" opacity=".55"/>`
    : `<circle cx="14" cy="160" r="13" fill="#a5b4fc"/><circle cx="10" cy="156" r="2" fill="#1d2939"/><circle cx="18" cy="156" r="2" fill="#1d2939"/>
       <circle cx="190" cy="162" r="12" fill="#fda4af"/><circle cx="186" cy="158" r="2" fill="#1d2939"/><circle cx="194" cy="158" r="2" fill="#1d2939"/>`;
  const ph = phone ? `<g transform="rotate(-14 150 150)"><rect x="140" y="128" width="26" height="42" rx="6" fill="#1d2939"/><rect x="144" y="133" width="18" height="30" rx="3" fill="#7dd3fc"/>
       <circle cx="153" cy="128" r="20" fill="#7dd3fc" opacity=".18"/></g>` : "";
  const lv = energy > 3 ? 1 : energy > 1 ? 2 : 3;
  const bat = `<g transform="translate(18 18)"><rect x="0" y="0" width="34" height="18" rx="4" fill="#fff" stroke="#98a2b3" stroke-width="2"/><rect x="34" y="5" width="3" height="8" rx="1" fill="#98a2b3"/>
       ${[0, 1, 2].map(i => `<rect x="${3 + i * 10}" y="3" width="8" height="12" rx="2" fill="${i < lv ? (lv === 1 ? "#f97066" : lv === 2 ? "#fdb022" : "#32d583") : "#eaecf0"}"/>`).join("")}</g>`;
  return `<svg viewBox="0 0 200 200" width="${size}" height="${size}" role="img" aria-label="Itnan, a character that reflects your answers">
    <ellipse cx="100" cy="186" rx="58" ry="8" fill="#000" opacity=".07"/>
    <path d="M100 22c46 0 74 34 74 78s-24 82-74 82-74-38-74-82 28-78 74-78z" fill="${body}"/>
    <path d="M100 22c8-14 22-18 30-14-6 10-18 16-30 14z" fill="#22a06b"/><path d="M100 22c-6-12-18-16-26-12 5 9 15 14 26 12z" fill="#34c38f"/>
    <ellipse cx="66" cy="112" rx="10" ry="6" fill="#ff8a8a" opacity=".35"/><ellipse cx="134" cy="112" rx="10" ry="6" fill="#ff8a8a" opacity=".35"/>
    ${eyes}${mouth}${friends}${ph}${bat}</svg>`;
}

function gauge(score, thr, max = 100, color) {
  const a = Math.PI * (1 - Math.min(score, max) / max), r = 80, cx = 100, cy = 100;
  const x = cx + r * Math.cos(a), y = cy - r * Math.sin(a);
  const ta = Math.PI * (1 - thr / max), tx1 = cx + 68 * Math.cos(ta), ty1 = cy - 68 * Math.sin(ta), tx2 = cx + 94 * Math.cos(ta), ty2 = cy - 94 * Math.sin(ta);
  return `<svg viewBox="0 0 200 118" class="chart" style="max-width:260px" aria-hidden="true">
    <path d="M20 100 A80 80 0 0 1 180 100" fill="none" stroke="#eee8dd" stroke-width="16" stroke-linecap="round"/>
    <path d="M20 100 A80 80 0 0 1 ${x.toFixed(1)} ${y.toFixed(1)}" fill="none" stroke="${color}" stroke-width="16" stroke-linecap="round"/>
    <line x1="${tx1}" y1="${ty1}" x2="${tx2}" y2="${ty2}" stroke="#17202e" stroke-width="3" stroke-linecap="round"/>
    <text x="${tx2 + (thr / max < .5 ? -4 : 4)}" y="${ty2 - 4}" font-size="10" text-anchor="${thr / max < .5 ? "end" : "start"}" fill="#667085">${thr}</text></svg>`;
}

function heatColor(v) {
  if (v <= -3) return ["#cdeedc", "#14532d"]; if (v <= -1) return ["#e5f6ec", "#166534"]; if (v < 1) return ["#f1eee8", "#475467"];
  if (v < 3) return ["#ffecd6", "#9a3412"]; if (v < 6) return ["#ffd6ad", "#9a3412"]; return ["#ffbd85", "#7c2d12"];
}
const ptsTxt = v => Math.abs(v) < 1 ? "Little effect" : v > 0 ? `Raised your score by ${v.toFixed(0)} pts` : `Lowered your score by ${Math.abs(v).toFixed(0)} pts`;

function heatmap(areas) {
  return `<div class="heat">${Object.entries(C.areas).map(([k, a]) => { const v = areas[k] ?? 0, [bg, fg] = heatColor(v);
    return `<div class="tile" style="background:${bg};color:${fg}" title="${esc(a.desc)}"><div class="t-ico">${a.icon}</div>
      <div><div class="t-name">${a.name}</div><div class="t-val">${ptsTxt(v)}</div></div></div>`; }).join("")}</div>
    <div class="legend" style="margin-top:10px"><span><i style="background:#cdeedc"></i>Lowered your score</span><span><i style="background:#f1eee8"></i>Little effect</span><span><i style="background:#ffbd85"></i>Raised your score</span></div>`;
}

const answerText = (code, ans) => { const v = ans[code]; return Array.isArray(v) ? v.join(", ") : v; };

function reasonsList(shap, ans, dir, n = 4) {
  const items = Object.entries(shap).filter(([, v]) => dir > 0 ? v > 0.3 : v < -0.3).sort((a, b) => dir * (b[1] - a[1])).slice(0, n);
  if (!items.length) return `<p class="muted small">None of your answers pushed strongly this way.</p>`;
  const mx = Math.max(...Object.values(shap).map(Math.abs), 1);
  return items.map(([q, v]) => `<div class="reason"><div class="nm">${esc(C.short[q])}</div><div class="pts ${v > 0 ? "up" : "down"}">${v > 0 ? "+" : "−"}${Math.abs(v).toFixed(1)}</div>
    <div class="pbar"><span style="left:0;width:${Math.max(6, Math.abs(v) / mx * 100)}%;background:${v > 0 ? "var(--up)" : "var(--down)"}"></span></div>
    <div class="ans">You answered: ${esc(answerText(q, ans))}</div></div>`).join("");
}

function helpCards(compact) {
  return `<div class="help-grid">${C.helplines.map(h => `<div class="help-item"><div class="tag">${esc(h.tag)}</div><h3>${esc(h.name)}</h3>
    ${h.phones.map(([s, t]) => `<a class="call" href="tel:${t}">📞 ${s}</a>`).join("")}
    ${compact ? "" : `<p>${esc(h.text)}${h.link ? ` <a href="${h.link[1]}" target="_blank" rel="noopener">${esc(h.link[0])}</a>` : ""}</p>`}
    <p class="small"><a href="${h.source}" target="_blank" rel="noopener">Official source</a></p></div>`).join("")}</div>
    <p class="muted small" style="margin-top:10px">Checked on official sources on ${C.checked_on}.</p>`;
}
const urgentBox = () => `<div class="alert danger"><b>In danger or thinking about ending your life?</b> Please don't wait. Call <a href="tel:999"><b>999</b></a>
  or Kaan Pete Roi on <a href="tel:+8809612119911"><b>09612-119911</b></a> (every day, 3 PM to 3 AM, free and confidential).</div>`;

/* ---------------------------------------------------------------- router */
const VIEWS = ["home", "check", "phq", "result", "why", "plan", "journey", "help", "about"];
function route() {
  let v = (location.hash || "#home").slice(1);
  if (!VIEWS.includes(v)) v = "home";
  if ((v === "result" || v === "plan") && !S.ml && !S.phq) v = "home";
  if (v === "why" && !S.ml) v = S.phq ? "result" : "home";
  if ((v === "check" || v === "phq") && !S.consent.info) { v = "home"; }
  $$(".view").forEach(s => s.classList.toggle("on", s.id === "v-" + v));
  $$(".nav a").forEach(a => a.classList.toggle("on", a.dataset.v === v || (v === "phq" && a.dataset.v === "check")));
  RENDER[v]?.();
  window.scrollTo({top: 0});
  $("#main").focus({preventScroll: true});
}
function refreshNav() {
  $$(".nav a[data-need]").forEach(a => a.classList.toggle("dis", a.dataset.need === "ml" ? !S.ml : !(S.ml || S.phq)));
}
const go = v => { if (location.hash === "#" + v) route(); else location.hash = v; };

/* ---------------------------------------------------------------- views */
const RENDER = {};

RENDER.home = () => {
  const m = C.models["Tuned Random Forest"];
  $("#v-home").innerHTML = `
  <div class="hero">
    <div>
      <div class="eyebrow">Research screening · 3 minutes · anonymous</div>
      <h1 id="h-home">How are you really doing?</h1>
      <p class="lead">A short check-in on your social-media use, sleep, mood and recent changes. A machine-learning model trained on 1,300 university students
      gives you a result, explains <i>why</i>, and builds a 7-day plan for you.</p>
      <div class="row" style="margin-top:18px"><a class="btn primary" href="#start" id="cta">Start a check-in</a><a class="btn ghost" href="#about">How it works</a></div>
    </div>
    <div class="hero-art">${moni({}, 18, 230)}</div>
  </div>
  <div id="start" class="card">
    <h2>Choose your check-in</h2>
    <p class="muted">Both are anonymous. You can do the other one afterwards.</p>
    <div class="grid g2" style="margin-top:14px">
      <div class="card path" role="button" tabindex="0" data-path="check"><span class="badge">Recommended</span>
        <div class="eyebrow">Our study's questionnaire</div><h3>Social media and behaviour check · 16 questions</h3>
        <ul><li>Questions from the thesis survey</li><li>Machine-learning result with explanations (SHAP)</li><li>Life-area map, Itnan avatar, "What if?" tool and 5-model comparison</li></ul>
        <span class="btn primary sm" style="align-self:flex-start">Start · about 3 min</span></div>
      <div class="card path" role="button" tabindex="0" data-path="phq"><span class="badge alt">Clinical standard</span>
        <div class="eyebrow">PHQ-9</div><h3>Patient Health Questionnaire · 9 questions</h3>
        <ul><li>The questionnaire doctors use worldwide for depression screening</li><li>Standard 0–27 score with severity level</li><li>Scored by the official rules, not by our models</li></ul>
        <span class="btn soft sm" style="align-self:flex-start">Start · about 2 min</span></div>
    </div>
    <div class="consent">
      <label class="check"><input type="checkbox" id="c-info" ${S.consent.info ? "checked" : ""}><span><b>I understand this is a screening tool, not a diagnosis</b>, and I am 18 or older.</span></label>
      <label class="check"><input type="checkbox" id="c-store" ${S.consent.store ? "checked" : ""}><span>Save my anonymous answers to help the research (optional). No name, email, phone or IP address is ever stored.</span></label>
      <p class="err" id="c-err" role="alert"></p>
    </div>
    ${urgentBox()}
  </div>
  <div class="grid g4" style="margin-top:16px">
    <div class="card stat"><b>1,300</b><span>students in the study</span></div>
    <div class="card stat"><b>18</b><span>models compared</span></div>
    <div class="card stat"><b>${(m.Accuracy * 100).toFixed(1)}%</b><span>accuracy on unseen students</span></div>
    <div class="card stat"><b>On-device</b><span>scoring, instant result</span></div>
  </div>
  <div class="card steps3" style="margin-top:16px"><h2>How it works</h2>
    <div class="grid g3" style="margin-top:12px">
      <div><div class="n">1</div><h3>Answer honestly</h3><p class="muted small">16 short multiple-choice questions about the last few weeks and months.</p></div>
      <div><div class="n">2</div><h3>See your result and why</h3><p class="muted small">The tuned Random Forest scores your answers. SHAP shows which answers mattered.</p></div>
      <div><div class="n">3</div><h3>Act on it</h3><p class="muted small">Get a 7-day plan, track your journey on this device, and find support in Bangladesh.</p></div>
    </div></div>`;
  $("#c-info").onchange = e => { S.consent.info = e.target.checked; $("#c-err").textContent = ""; };
  $("#c-store").onchange = e => { S.consent.store = e.target.checked; };
  $("#cta").onclick = e => { e.preventDefault(); $("#start").scrollIntoView({behavior: "smooth"}); };
  $$(".path").forEach(p => { const f = () => start(p.dataset.path); p.onclick = f; p.onkeydown = e => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), f()); });
};

function start(path) {
  if (!S.consent.info) { $("#c-err").textContent = "Please tick the first box to start."; $("#c-info").focus(); return; }
  if (path === "check") { S.step = 0; S.answers = {}; } else { S.phqItems = Array(9).fill(null); S.phqDiff = null; }
  go(path);
}

/* --- thesis questionnaire */
const SCALES = new Set(["B1", "B2", "E1", "E2", "E3"]);
function qHTML(code) {
  const q = C.questions[code], multi = q.multi, name = "q-" + code, cur = S.answers[code];
  const opts = q.options.map((o, i) => { const on = multi ? (cur || []).includes(o) : cur === o;
    return `<label class="opt ${multi ? "multi" : ""}"><input type="${multi ? "checkbox" : "radio"}" name="${name}" value="${esc(o)}" ${on ? "checked" : ""}><span>${esc(o)}</span></label>`; }).join("");
  return `<fieldset class="q ${SCALES.has(code) ? "scale" : ""}" id="q-${code}" style="border:0;margin:0;padding-left:0;padding-right:0">
    <legend class="q-title" style="padding:0"><span class="q-code">${code}</span><span>${esc(q.text)}</span></legend>
    ${multi ? `<p class="q-help">Select all that apply.</p>` : ""}<div class="opts">${opts}</div></fieldset>`;
}
RENDER.check = () => {
  const secs = C.sections, i = S.step, sec = secs[i], n = secs.length;
  $("#v-check").innerHTML = `<div class="survey">
    <aside class="side"><div class="eyebrow">Check-in</div><h3 style="margin:4px 0 12px">16 questions · 5 steps</h3>
      <ol>${secs.map((s, k) => `<li class="${k === i ? "on" : k < i ? "done" : ""}"><span class="dot">${k < i ? "✓" : k + 1}</span>${esc(s.title)}</li>`).join("")}</ol>
      <p class="muted small" style="margin-top:14px">Your answers stay in this browser tab until you submit.</p></aside>
    <div class="card">
      <div class="row"><div class="eyebrow">Step ${i + 1} of ${n}</div><div class="spacer"></div><span class="muted small">${Math.round(i / n * 100)}% done</span></div>
      <div class="bar"><span style="width:${(i + 1) / n * 100}%"></span></div>
      <h2>${esc(sec.title)}</h2>${sec.hint ? `<p class="muted">${esc(sec.hint)}</p>` : ""}
      <form id="qf" novalidate>${sec.codes.map(qHTML).join("")}
        <p class="err" id="q-err" role="alert"></p>
        <div class="nav-btns"><button type="button" class="btn ghost" id="q-back">${i === 0 ? "← Home" : "← Back"}</button>
        <button type="submit" class="btn primary" id="q-next">${i === n - 1 ? "See my result →" : "Continue →"}</button></div></form>
    </div></div>`;
  const form = $("#qf");
  form.onchange = e => {
    const code = e.target.name.slice(2), q = C.questions[code];
    if (q.multi) {
      const none = q.options[q.options.length - 1];
      let v = $$(`input[name="q-${code}"]:checked`, form).map(x => x.value);
      if (e.target.value === none && e.target.checked) v = [none];          // "None of the above" clears the others
      else if (e.target.checked) v = v.filter(x => x !== none);
      $$(`input[name="q-${code}"]`, form).forEach(x => x.checked = v.includes(x.value));
      S.answers[code] = v;
    } else {
      S.answers[code] = e.target.value;
      const next = sec.codes.find(c => !S.answers[c] || (Array.isArray(S.answers[c]) && !S.answers[c].length));
      if (next && next !== code) setTimeout(() => $("#q-" + next)?.scrollIntoView({behavior: "smooth", block: "center"}), 120);
    }
    $("#q-" + code).classList.remove("missing");
  };
  $("#q-back").onclick = () => { if (S.step === 0) go("home"); else { S.step--; RENDER.check(); scrollTo({top: 0}); } };
  form.onsubmit = async e => {
    e.preventDefault();
    const miss = sec.codes.filter(c => !S.answers[c] || (Array.isArray(S.answers[c]) && !S.answers[c].length));
    if (miss.length) { miss.forEach(c => $("#q-" + c).classList.add("missing")); $("#q-err").textContent = `Please answer ${miss.join(", ")} to continue.`;
      $("#q-" + miss[0]).scrollIntoView({behavior: "smooth", block: "center"}); return; }
    if (S.step < n - 1) { S.step++; RENDER.check(); scrollTo({top: 0}); return; }
    const b = $("#q-next"); b.disabled = true; b.textContent = "Scoring…";
    await new Promise(res => setTimeout(res, 30));          // let the button update before the model runs
    try {
      const r = Engine.predict(S.answers);
      S.ml = {...r, answers: {...S.answers}, ts: Date.now(), record_id: S.consent.store && STORE_URL ? rid() : ""}; S.lastType = "ml"; saveLast(); addJourney("ml"); refreshNav(); go("result");
      storeThesis(S.ml);
    } catch (err) { console.error(err); $("#q-err").textContent = "Something went wrong. Please try again."; b.disabled = false; b.textContent = "See my result →"; }
  };
};

/* --- PHQ-9 */
RENDER.phq = () => {
  const P = C.phq9, done = S.phqItems.filter(Boolean).length;
  $("#v-phq").innerHTML = `<div class="card phq">
    <div class="row"><div class="eyebrow">PHQ-9 · Patient Health Questionnaire</div><div class="spacer"></div><span class="muted small" id="phq-count">${done} of 9 answered</span></div>
    <div class="bar"><span id="phq-bar" style="width:${done / 9 * 100}%"></span></div>
    <h2>${esc(P.stem)}</h2>
    <form id="pf" novalidate>
      ${P.items.map((it, i) => `<fieldset class="q" id="p-${i}" style="border:0;margin:0;padding-left:0;padding-right:0"><legend class="q-title" style="padding:0"><span class="q-code">${i + 1}</span><span>${esc(it)}</span></legend>
        <div class="opts">${P.options.map((o, k) => `<label class="opt"><input type="radio" name="p-${i}" value="${esc(o)}" ${S.phqItems[i] === o ? "checked" : ""}><span>${esc(o)}<small class="muted">${k} point${k === 1 ? "" : "s"}</small></span></label>`).join("")}</div></fieldset>`).join("")}
      <fieldset class="q" style="border:0;margin:0;padding-left:0;padding-right:0"><legend class="q-title" style="padding:0"><span class="q-code">+</span><span>${esc(P.difficulty_q)} <span class="muted small">(optional)</span></span></legend>
        <div class="opts">${P.difficulty.map(o => `<label class="opt"><input type="radio" name="p-diff" value="${esc(o)}" ${S.phqDiff === o ? "checked" : ""}><span>${esc(o)}</span></label>`).join("")}</div></fieldset>
      <p class="muted small">${esc(P.credit)}</p>
      <p class="err" id="p-err" role="alert"></p>
      <div class="nav-btns"><button type="button" class="btn ghost" id="p-back">← Home</button><button class="btn primary" id="p-next" type="submit">See my PHQ-9 result →</button></div>
    </form></div>`;
  const f = $("#pf");
  f.onchange = e => {
    if (e.target.name === "p-diff") { S.phqDiff = e.target.value; return; }
    const i = +e.target.name.slice(2); S.phqItems[i] = e.target.value; $("#p-" + i).classList.remove("missing");
    const d = S.phqItems.filter(Boolean).length; $("#phq-count").textContent = `${d} of 9 answered`; $("#phq-bar").style.width = d / 9 * 100 + "%";
    const nx = S.phqItems.findIndex(x => !x); if (nx > -1 && nx > i) setTimeout(() => $("#p-" + nx)?.scrollIntoView({behavior: "smooth", block: "center"}), 120);
  };
  $("#p-back").onclick = () => go("home");
  f.onsubmit = async e => {
    e.preventDefault();
    const miss = S.phqItems.map((x, i) => x ? -1 : i).filter(i => i > -1);
    if (miss.length) { miss.forEach(i => $("#p-" + i).classList.add("missing")); $("#p-err").textContent = `Please answer question${miss.length > 1 ? "s" : ""} ${miss.map(i => i + 1).join(", ")}.`;
      $("#p-" + miss[0]).scrollIntoView({behavior: "smooth", block: "center"}); return; }
    const b = $("#p-next"); b.disabled = true; b.textContent = "Scoring…";
    try {
      const r = Engine.phq(S.phqItems, S.phqDiff);
      S.phq = {...r, items: [...S.phqItems], ts: Date.now()}; S.lastType = "phq"; saveLast(); addJourney("phq"); refreshNav(); go("result");
      store({type: "phq9", record_id: rid(), pair_id: S.pairId, ...Object.fromEntries(r.points.map((p, i) => ["phq9_" + (i + 1), p])),
             phq9_total: r.total, phq9_band: r.band, phq9_difficulty: S.phqDiff || ""});
    } catch (err) { console.error(err); $("#p-err").textContent = "Something went wrong. Please try again."; b.disabled = false; b.textContent = "See my PHQ-9 result →"; }
  };
};

/* --- result */
function mlSection(showHelp = true) {
  const r = S.ml, sup = r.support, col = sup ? "#ea7a2f" : "#22a06b";
  const text = sup
    ? "Your answers are similar to those of students in our study who said they were struggling emotionally or might be experiencing depression. This is not a diagnosis, but it may really help to talk to someone you trust or to a counsellor. You don't have to wait until things get worse."
    : "Your answers are similar to those of students in our study who said they felt mentally well or were managing. Keep looking after your sleep, your friendships and your time online. If things change, support is always there.";
  return `
  <div class="verdict ${sup ? "support" : "okay"}"><div class="avatar">${moni(r.areas, r.score)}</div>
    <div><div class="eyebrow">Thesis questionnaire · ${fmtDate(r.ts)}</div><h1>${esc(r.label)}</h1><p>${text}</p>
    <div class="row no-print" style="margin-top:12px"><a class="btn primary sm" href="#why">Why this result?</a><a class="btn ghost sm" href="#plan">My 7-day plan</a><button class="btn ghost sm" id="print">Save or print</button></div></div></div>
  ${sup && showHelp ? `<div class="card"><h2>People you can talk to</h2><p class="muted">Talking to someone early helps. You can also talk to a friend, a family member or a teacher you trust.</p>${helpCards()}</div>` : ""}
  <div class="grid g2">
    <div class="card gauge-wrap"><div class="eyebrow" style="align-self:flex-start">Screening score</div>${gauge(r.score, Math.round(C.threshold * 100), 100, col)}
      <div class="big">${Math.round(r.score)}<span class="muted" style="font-size:1rem;font-weight:600"> / 100</span></div>
      <p class="muted small center">"You may need some support" from ${Math.round(C.threshold * 100)} upward. Study average: ${Math.round(C.base)}.</p></div>
    <div class="card"><div class="eyebrow">Life-area map</div><h3>Which parts of life shaped your score</h3>${heatmap(r.areas)}</div>
  </div>
  <div class="grid g2">
    <div class="card"><h3 class="up">▲ Raised your score most</h3>${reasonsList(r.shap, r.answers, 1)}</div>
    <div class="card"><h3 class="down">▼ Lowered your score most</h3>${reasonsList(r.shap, r.answers, -1)}</div>
  </div>
  <div class="alert info small"><b>This is not a diagnosis.</b> The model was right for about 83 of every 100 students it had not seen before, so it can be wrong. Only a qualified doctor or psychologist can diagnose depression.</div>
  ${r.record_id ? `<div class="card no-print" id="rate"><h3>One last optional question</h3><p class="muted small">This was the last question of the study survey. It helps us check how well the model works on new people, and is saved anonymously with your answers.</p>
    <p style="font-weight:700;margin:10px 0 0">${esc(C.self_rating.question)}</p>
    <div class="opts">${C.self_rating.options.map(o => `<label class="opt"><input type="radio" name="rate" value="${esc(o)}"><span>${esc(o)}</span></label>`).join("")}</div>
    <p class="small" id="rate-msg" style="min-height:1.2em;margin:8px 0 0"></p></div>` : ""}`;
}
function phqSection(showHelp = true) {
  const r = S.phq, sup = r.support, P = C.phq9;
  const bands = P.bands.map(([lo, hi, b]) => `<div style="flex:${hi - lo + 1};padding:6px 4px;font-size:.72rem;text-align:center;border-radius:6px;background:${b === r.band ? "#17202e" : "#efebe3"};color:${b === r.band ? "#fff" : "#475467"}">${b}<br>${lo}–${hi}</div>`).join("");
  const text = r.item9 ? "You told us you have had thoughts of being better off dead or of hurting yourself. Please talk to someone today. You deserve support, and you don't have to handle this alone."
    : sup ? `Your PHQ-9 score is ${r.total}, in the ${r.band.toLowerCase()} range. A score of 10 or more usually means it's a good idea to talk to a doctor or psychologist for a proper assessment.`
    : `Your PHQ-9 score is ${r.total}, in the ${r.band.toLowerCase()} range. Keep an eye on how you feel, and check in again if things change.`;
  const mx = 3;
  return `
  ${r.item9 ? urgentBox() : ""}
  <div class="verdict ${sup ? "support" : "okay"}"><div class="avatar">${moni({sleep: r.points[2] >= 2 ? 3 : 0, mood: (r.points[0] + r.points[1] + r.points[5]) * 1.2, function: (r.points[3] + r.points[6]) * 1.2}, r.total / 27 * 100)}</div>
    <div><div class="eyebrow">PHQ-9 · ${fmtDate(r.ts)}</div><h1>${esc(r.label)}</h1><p>${text}</p>
    <div class="row no-print" style="margin-top:12px"><a class="btn ghost sm" href="#plan">My 7-day plan</a><button class="btn ghost sm" id="print2">Save or print</button></div></div></div>
  ${sup && showHelp ? `<div class="card"><h2>People you can talk to</h2>${helpCards()}</div>` : ""}
  <div class="grid g2">
    <div class="card"><div class="eyebrow">PHQ-9 total</div><div class="row" style="align-items:baseline;margin:6px 0 10px"><span style="font-size:2.6rem;font-weight:800">${r.total}</span><span class="muted">/ 27 · ${r.band}</span></div>
      <div style="display:flex;gap:4px">${bands}</div><p class="muted small" style="margin-top:10px">Standard PHQ-9 bands. Scored by the official rules, separately from our machine-learning models.</p></div>
    <div class="card"><div class="eyebrow">Your answers</div><h3>How often each problem bothered you</h3>
      ${P.short.map((s, i) => `<div class="wi-row ${i === 8 && r.points[8] > 0 ? "cur" : ""}"><span>${esc(s)}</span><div class="wi-track"><span style="width:${r.points[i] / mx * 100}%;background:${r.points[i] >= 2 ? "var(--up)" : "#5eb8ad"}"></span></div><span class="muted small">${r.points[i]}/3</span></div>`).join("")}</div>
  </div>
  <div class="alert info small"><b>The PHQ-9 is a screening questionnaire, not a diagnosis.</b> A doctor or psychologist uses it together with a conversation to understand how you are.</div>`;
}
RENDER.result = () => {
  const parts = [];
  const order = S.lastType === "phq" ? ["phq", "ml"] : ["ml", "phq"];
  let helpShown = false;
  for (const t of order) if (S[t]) { parts.push(t === "ml" ? mlSection(!helpShown) : phqSection(!helpShown)); if (S[t].support) helpShown = true; }
  const other = !S.ml ? `<div class="card no-print row"><div><h3>Want a second view?</h3><p class="muted small" style="margin:0">Take our study's 16-question check for a machine-learning result with explanations, a life-area map and Itnan.</p></div><div class="spacer"></div><button class="btn primary" id="do-ml">Start the thesis check</button></div>`
    : !S.phq ? `<div class="card no-print row"><div><h3>Compare with the clinical standard</h3><p class="muted small" style="margin:0">Take the 9-question PHQ-9, the questionnaire doctors use. ${S.consent.store ? "Your two results are saved together, anonymously, which helps validate the study's model." : ""}</p></div><div class="spacer"></div><button class="btn soft" id="do-phq">Take the PHQ-9</button></div>`
    : `<div class="card"><h3>Your two results side by side</h3><p class="muted small">Thesis model: <b>${Math.round(S.ml.score)}/100</b> (${esc(S.ml.label)}). PHQ-9: <b>${S.phq.total}/27</b>, ${S.phq.band} (${esc(S.phq.label)}). The two tools ask different questions, so they don't always agree.</p></div>`;
  $("#v-result").innerHTML = `<div class="stack">${parts.join('<hr style="border:0;border-top:1px solid var(--line);margin:28px 0">')}${other}
    <div class="row no-print"><button class="btn ghost" id="again">Start a new check-in</button></div></div>`;
  $("#print") && ($("#print").onclick = printResult); $("#print2") && ($("#print2").onclick = printResult);
  $("#do-ml") && ($("#do-ml").onclick = () => start("check")); $("#do-phq") && ($("#do-phq").onclick = () => start("phq"));
  $("#again").onclick = () => go("home");
  const rate = $("#rate");
  if (rate) rate.onchange = e => { store({type: "self_rating", record_id: S.ml.record_id, pair_id: S.pairId, self_rating: e.target.value}); $("#rate-msg").textContent = "Thank you. Your answer was saved."; };
};
function printResult() { const v = $("#v-result"); v.classList.add("print-on"); window.print(); setTimeout(() => v.classList.remove("print-on"), 500); }

/* --- explainable AI */
RENDER.why = () => {
  if (!S.ml.top5) {
    $("#v-why").innerHTML = `<div class="card empty"><h3>Loading the comparison models…</h3><p class="muted small">About 7 MB, only the first time.</p></div>`;
    Engine.loadExtra().then(() => { Object.assign(S.ml, Engine.compare(S.ml.answers)); saveLast(); if (location.hash === "#why") RENDER.why(); })
      .catch(() => { $("#v-why").innerHTML = `<div class="card empty"><h3>Could not load the models</h3><p class="muted">Please check your connection and refresh.</p></div>`; });
    return;
  }
  const r = S.ml, base = C.base, codes = Object.keys(C.questions);
  const sorted = Object.entries(r.shap).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
  let cum = base;
  const rows = sorted.map(([q, v]) => { const from = cum; cum += v; const lo = Math.min(from, cum), hi = Math.max(from, cum);
    return `<div class="wf-row"><span class="wf-lab" title="${esc(C.short[q])}">${esc(C.short[q])}</span><div class="wf-track"><span style="left:${lo}%;width:${Math.max(.6, hi - lo)}%;background:${v > 0 ? "var(--up)" : "var(--down)"}"></span></div><span class="small ${v > 0 ? "up" : "down"}">${v > 0 ? "+" : "−"}${Math.abs(v).toFixed(1)}</span></div>`; }).join("");
  const thr = Math.round(C.threshold * 100);
  const gi = Object.entries(C.global_importance), gmx = gi[0][1];
  const t = r.temporal, tsorted = Object.entries(t.shap).sort((a, b) => b[1] - a[1]).slice(0, 3);
  $("#v-why").innerHTML = `<div class="stack">
    <div><div class="eyebrow">Explainable AI</div><h1>Why did the model say this?</h1><p class="muted">Four ways to look inside the model: how your answers built the score, what would change it, what a behaviour-only model says, and what mattered across the whole study.</p></div>
    <div class="card"><h2>1. How your score was built</h2><p class="muted small">The model starts from the study average (<b>${Math.round(base)}</b>). Each answer moves the score up (orange) or down (green), from the biggest effect to the smallest, until it reaches your score of <b>${Math.round(r.score)}</b>. These are SHAP values from the tuned Random Forest.</p>
      <div style="margin-top:12px">${rows}</div>
      <div class="wf-row"><span class="wf-lab"><b>Your score</b></span><div class="wf-track"><span style="left:0;width:${r.score}%;background:#17202e;opacity:.85"></span><i class="axis" style="left:${thr}%"></i></div><b class="small">${Math.round(r.score)}</b></div>
      <p class="muted small">The black line marks the screening threshold (${thr}).</p></div>
    <div class="card"><h2>2. What if?</h2><p class="muted small">Pick a question. The model re-scores your answers with each possible option for that question, keeping everything else the same. This shows how the model reacts. It does not mean that changing one thing will change how you feel.</p>
      <div class="row" style="margin:10px 0"><label for="wi-q" class="small" style="font-weight:700">Question</label><select id="wi-q">${codes.map(c => `<option value="${c}" ${c === sorted[0][0] ? "selected" : ""}>${c} · ${esc(C.short[c])}</option>`).join("")}</select></div>
      <div id="wi-out" aria-live="polite"></div></div>
    <div class="grid g2">
      <div class="card"><h2>3. Behaviour-only view</h2><p class="muted small">The thesis's second model uses 34 behaviour, social-media and recalled-change features, <b>without</b> the sadness and self-blame questions (E1–E3). Test accuracy ${(C.temporal.Accuracy * 100).toFixed(1)}%, ROC-AUC ${(C.temporal["ROC-AUC"] * 100).toFixed(1)}%.</p>
        <div class="row" style="margin:12px 0"><div style="flex:1"><div class="small muted">Main model</div><div style="font-size:1.8rem;font-weight:800">${Math.round(r.score)}</div><span class="pill ${r.support ? "support" : "okay"}">${r.support ? "May need support" : "Doing okay"}</span></div>
          <div style="flex:1"><div class="small muted">Behaviour-only</div><div style="font-size:1.8rem;font-weight:800">${Math.round(t.score)}</div><span class="pill ${t.support ? "support" : "okay"}">${t.support ? "May need support" : "Doing okay"}</span></div></div>
        <p class="small"><b>Behaviour answers that raised it most:</b> ${tsorted.filter(x => x[1] > 0.3).map(([q]) => esc(C.short[q])).join(", ") || "none"}.</p></div>
      <div class="card"><h2>4. What mattered across the study</h2><p class="muted small">Average size of each question's effect on the 260 test students (mean |SHAP|, in score points).</p>
        ${gi.slice(0, 8).map(([q, v]) => `<div class="wi-row"><span>${esc(C.short[q])}</span><div class="wi-track"><span style="width:${v / gmx * 100}%;background:#5eb8ad"></span></div><span class="small muted">${(v * 100).toFixed(1)}</span></div>`).join("")}</div>
    </div>
    <div class="card"><h2>5. The five best models compared</h2><p class="muted small">Your answers scored by the five best models from the thesis, ranked by cross-validated Macro F1. The main model uses the screening threshold of ${thr}; the others use 50. Accuracy, Macro F1 and ROC-AUC are on the 260 held-out test students.</p>
      <div class="tw"><table><thead><tr><th>#</th><th>Model</th><th>Your score</th><th>Result</th><th>Accuracy</th><th>Macro F1</th><th>ROC-AUC</th></tr></thead><tbody>
      ${Object.entries(C.models).map(([name, m]) => { const s = r.top5[name], th = name === "Tuned Random Forest" ? thr : 50;
        return `<tr><td>${m.cv_rank}</td><td><b>${esc(name)}</b>${name === "Tuned Random Forest" ? ' <span class="badge">main</span>' : ""}</td><td><span class="mini"><span style="width:${s.score}%"></span><i style="left:${th}%"></i></span>${Math.round(s.score)}</td>
        <td><span class="pill ${s.support ? "support" : "okay"}">${s.support ? "May need support" : "Doing okay"}</span></td><td>${(m.Accuracy * 100).toFixed(1)}%</td><td>${(m["Macro F1"] * 100).toFixed(1)}%</td><td>${(m["ROC-AUC"] * 100).toFixed(1)}%</td></tr>`; }).join("")}
      </tbody></table></div>
      <p class="small" style="margin-top:10px"><b>${Object.values(r.top5).filter(s => s.support === r.support).length} of 5</b> models agree with the main result.</p></div>
  </div>`;
  const runWI = async code => {
    $("#wi-out").innerHTML = `<p class="muted small">Calculating…</p>`;
    try {
      await new Promise(res => setTimeout(res, 10));
      const w = {items: Engine.whatIf(r.answers, code)};
      const multi = C.questions[code].multi;
      $("#wi-out").innerHTML = (multi ? `<p class="muted small">Each row adds or removes one option from your answer.</p>` : "") + w.items.map(it => {
        const cur = it.current || false, lab = multi ? `${it.action === "add" ? "+ add" : "− remove"}: ${it.option}` : it.option;
        return `<div class="wi-row ${cur ? "cur" : ""}"><span>${esc(lab)}${cur ? " (your answer)" : ""}</span><div class="wi-track"><span style="width:${it.score}%;background:${it.score >= thr ? "var(--up)" : "var(--down)"}"></span><i style="left:${thr}%"></i></div><b class="small">${Math.round(it.score)}</b></div>`; }).join("")
        + `<p class="muted small" style="margin-top:6px">Your current score: ${Math.round(r.score)}. Black line = threshold ${thr}.</p>`;
    } catch (e) { $("#wi-out").innerHTML = `<p class="err">${esc(e.message)}</p>`; }
  };
  $("#wi-q").onchange = e => runWI(e.target.value);
  runWI(sorted[0][0]);
};

/* --- plan */
RENDER.plan = () => {
  const src = S.lastType === "phq" && S.phq ? S.phq : S.ml || S.phq, plan = src.plan, key = "msc_ticks_" + src.ts;
  const ticks = LS.get(key, {}), total = plan.days.reduce((n, d) => n + d.tasks.length, 0);
  const names = {support: "Get support", ...Object.fromEntries(Object.entries(C.areas).map(([k, a]) => [k, a.name]))};
  const draw = () => {
    const done = Object.values(ticks).filter(Boolean).length, pct = done / total;
    $("#plan-ring").innerHTML = `<svg viewBox="0 0 40 40" class="ring"><circle cx="20" cy="20" r="16" fill="none" stroke="#eee8dd" stroke-width="5"/>
      <circle cx="20" cy="20" r="16" fill="none" stroke="#0f766e" stroke-width="5" stroke-linecap="round" stroke-dasharray="${pct * 100.5} 100.5" transform="rotate(-90 20 20)"/>
      <text x="20" y="23.5" text-anchor="middle" font-size="9" font-weight="800">${Math.round(pct * 100)}%</text></svg>`;
    $("#plan-done").textContent = `${done} of ${total} steps done`;
  };
  $("#v-plan").innerHTML = `<div class="stack">
    <div class="row"><div><div class="eyebrow">Your 7-day plan</div><h1>Small steps, one day at a time</h1>
      <p class="muted">Built from the life areas that raised your score: <b>${plan.focus.map(f => names[f]).join(", ")}</b>. Tick steps off as you go; your ticks stay on this device. When you check in again, the plan updates to your new answers.</p></div>
      <div class="spacer"></div><div class="center"><div id="plan-ring"></div><div class="small muted" id="plan-done"></div></div></div>
    <div class="grid g3">${plan.days.map(d => `<div class="day"><h3>Day ${d.day}</h3>${d.tasks.map((t, i) => { const id = `d${d.day}t${i}`;
      return `<label class="task ${ticks[id] ? "done" : ""}"><input type="checkbox" data-id="${id}" ${ticks[id] ? "checked" : ""}><span><span class="a">${esc(names[t.area])}</span><br>${esc(t.text)}</span></label>`; }).join("")}</div>`).join("")}</div>
    <div class="alert info small">These are general wellbeing steps (sleep habits, activity, social contact and mindful phone use). They are not treatment. If you feel worse or stay low for more than two weeks, please talk to a professional. <a href="#help">Find support</a>.</div></div>`;
  $$("#v-plan .task input").forEach(c => c.onchange = () => { ticks[c.dataset.id] = c.checked; LS.set(key, ticks); c.closest(".task").classList.toggle("done", c.checked); draw(); });
  draw();
};

/* --- journey (on this device only) */
function addJourney(type) {
  const j = LS.get("msc_journey", []), r = S[type];
  j.push(type === "ml" ? {id: rid(), ts: r.ts, type, score: r.score, label: r.label, support: r.support, areas: r.areas, note: ""}
                       : {id: rid(), ts: r.ts, type, score: r.total, band: r.band, label: r.label, support: r.support, note: ""});
  LS.set("msc_journey", j.slice(-60));
}
function lineChart(pts, max, thr, color, label) {
  const W = 640, H = 200, p = 34, n = pts.length;
  const X = i => n === 1 ? W / 2 : p + i * (W - 2 * p) / (n - 1), Y = v => H - 26 - v / max * (H - 50);
  const path = pts.map((e, i) => `${i ? "L" : "M"}${X(i).toFixed(1)} ${Y(e.score).toFixed(1)}`).join(" ");
  return `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="${esc(label)} over time">
    <line x1="${p}" x2="${W - p}" y1="${Y(thr)}" y2="${Y(thr)}" stroke="#17202e" stroke-dasharray="4 4" opacity=".5"/><text x="${W - p}" y="${Y(thr) - 6}" text-anchor="end" font-size="11" fill="#667085">support threshold ${thr}</text>
    <line x1="${p}" x2="${W - p}" y1="${H - 26}" y2="${H - 26}" stroke="#e7e2d8"/>
    <path d="${path}" fill="none" stroke="${color}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>
    ${pts.map((e, i) => `<circle cx="${X(i)}" cy="${Y(e.score)}" r="5.5" fill="#fff" stroke="${color}" stroke-width="3"><title>${fmtDate(e.ts)}: ${Math.round(e.score)}</title></circle>
      <text x="${X(i)}" y="${H - 8}" text-anchor="middle" font-size="10.5" fill="#667085">${new Date(e.ts).toLocaleDateString(undefined, {day: "numeric", month: "short"})}</text>`).join("")}</svg>`;
}
RENDER.journey = () => {
  const j = LS.get("msc_journey", []), ml = j.filter(e => e.type === "ml"), ph = j.filter(e => e.type === "phq");
  let trend = "";
  if (ml.length > 1) { const d = ml[ml.length - 1].score - ml[ml.length - 2].score;
    trend = `<div class="alert ${d > 0 ? "warn" : "info"}">Since your check-in on ${fmtDate(ml[ml.length - 2].ts)}, your score went <b>${d > 0 ? "up" : "down"} by ${Math.abs(d).toFixed(0)} points</b>${d > 0 ? ". If things are getting harder, consider talking to someone." : ". Keep going with what helps."}</div>`; }
  $("#v-journey").innerHTML = `<div class="stack">
    <div><div class="eyebrow">My journey · stored only on this device</div><h1>Your check-ins over time</h1>
    <p class="muted">Every check-in you do on this phone or computer appears here. Nothing on this page is sent to our server. Add a short note to remember what was going on.</p></div>
    ${!j.length ? `<div class="card empty">${moni({}, 18, 120)}<h3>No check-ins yet</h3><p>Do your first check-in to start your journey.</p><a class="btn primary" href="#home">Start a check-in</a></div>` : `
    ${trend}
    ${ml.length ? `<div class="card"><h3>Thesis model score (0–100)</h3>${lineChart(ml, 100, Math.round(C.threshold * 100), "#0f766e", "Thesis model score")}</div>` : ""}
    ${ph.length ? `<div class="card"><h3>PHQ-9 score (0–27)</h3>${lineChart(ph, 27, 10, "#6366f1", "PHQ-9 score")}</div>` : ""}
    <div class="card"><h3>All check-ins</h3>${j.slice().reverse().map(e => `<div class="entry"><div><b>${fmtDate(e.ts)}</b><div class="small muted">${e.type === "ml" ? "Thesis check" : "PHQ-9"}</div></div>
      <div><span class="pill ${e.support ? "support" : "okay"}">${e.type === "ml" ? Math.round(e.score) + "/100" : e.score + "/27 · " + e.band}</span> <span class="small">${esc(e.label)}</span></div>
      <input data-id="${e.id}" value="${esc(e.note)}" placeholder="Add a note (only saved on this device)" maxlength="140"></div>`).join("")}
      <div class="row" style="margin-top:14px"><div class="spacer"></div><button class="btn ghost sm" id="j-clear">Delete my journey from this device</button></div></div>`}</div>`;
  $$("#v-journey .entry input").forEach(inp => inp.onchange = () => { const all = LS.get("msc_journey", []); const e = all.find(x => x.id === inp.dataset.id); if (e) { e.note = inp.value; LS.set("msc_journey", all); } });
  $("#j-clear") && ($("#j-clear").onclick = () => { if (confirm("Delete all check-ins, notes and plan ticks from this device?")) {
    Object.keys(localStorage).filter(k => k.startsWith("msc_")).forEach(k => LS.del(k)); S.ml = null; S.phq = null; refreshNav(); RENDER.journey(); } });
};

RENDER.help = () => {
  $("#v-help").innerHTML = `<div class="stack"><div><div class="eyebrow">Support in Bangladesh</div><h1>You don't have to handle it alone</h1>
    <p class="muted">If you're struggling, talking to someone helps. These services are free or low-cost. Every contact was checked on its official website.</p></div>
    ${urgentBox()}<div class="card">${helpCards()}</div>
    <div class="card"><h3>Helping a friend?</h3><p class="muted small">Listen without judging, take what they say seriously, and help them contact one of the services above. If they are in immediate danger, call 999 and stay with them.</p></div></div>`;
};

RENDER.about = () => {
  const m = C.models["Tuned Random Forest"];
  $("#v-about").innerHTML = `<div class="stack"><div><div class="eyebrow">About the study</div><h1>Where this tool comes from</h1>
    <p class="muted">Based on the undergraduate thesis <b>"A Social Media Behavioural Survey: Classification of Self-Reported Depression Using Retrospective-Temporal Behaviour"</b>, Department of Computer Science and Engineering, Daffodil International University.</p></div>
    <div class="grid g2">
      <div class="card"><h3>The data</h3><p class="small">1,300 undergraduate students who actively use social media answered a survey online and in person (June–November 2026). It covered social-media use, recent behaviour, feelings and changes over the last 3–6 months. Each student rated their own mental state. <i>Well</i> and <i>slightly down</i> were grouped as <b>lower distress</b> (722). <i>Struggling</i> and <i>may be experiencing depression</i> were grouped as <b>elevated distress</b> (578).</p></div>
      <div class="card"><h3>The model</h3><p class="small">Answers became 48 features. 18 models were compared with repeated 5-fold cross-validation on 1,040 training responses. A <b>tuned Random Forest</b> was best, and was tested once on 260 unseen responses.</p>
        <table><tbody><tr><td>Accuracy</td><td><b>${(m.Accuracy * 100).toFixed(2)}%</b></td></tr><tr><td>Macro F1</td><td><b>${(m["Macro F1"] * 100).toFixed(2)}%</b></td></tr><tr><td>ROC-AUC</td><td><b>${(m["ROC-AUC"] * 100).toFixed(2)}%</b></td></tr>
        <tr><td>Precision / recall (elevated)</td><td><b>${(m.Precision * 100).toFixed(2)}% / ${(m.Recall * 100).toFixed(2)}%</b></td></tr>
        <tr><td>Recall at screening threshold 0.41</td><td><b>${(C.screening.recall * 100).toFixed(2)}%</b> (precision ${(C.screening.precision * 100).toFixed(2)}%)</td></tr></tbody></table></div>
      <div class="card"><h3>Explainable AI</h3><p class="small">Your reasons come from SHAP (TreeExplainer) on the same model, grouped by question and by life area. The "What if?" tool re-scores your answers with one question changed. The behaviour-only view is the thesis's 34-feature temporal model (accuracy ${(C.temporal.Accuracy * 100).toFixed(2)}%).</p></div>
      <div class="card"><h3>PHQ-9</h3><p class="small">The PHQ-9 is scored with the standard rules: 0–4 minimal, 5–9 mild, 10–14 moderate, 15–19 moderately severe, 20–27 severe. The app shows "You may need some support" from 10 upward, or whenever question 9 is answered above "Not at all". It is not used by our models. ${esc(C.phq9.credit)}</p></div>
      <div class="card"><h3>What this tool cannot do</h3><ul class="small" style="padding-left:18px;margin:0"><li>It does not diagnose depression. The study's outcome was each student's own rating, not a clinical assessment.</li><li>It was built from one survey of students in Bangladesh, and may work less well for other people.</li><li>Some questions rely on memory of 3–6 months ago.</li><li>It shows patterns, not causes. It cannot predict the future.</li></ul></div>
      <div class="card"><h3>Developed by</h3><p class="small"><b>Nafis Bin Amir</b> and <b>Kamruzzaman</b><br>Department of Computer Science and Engineering, Daffodil International University</p>
        <p class="small muted">Supervisor: Dr. Md. Abbas Ali Khan, Assistant Professor, Department of CSE, Daffodil International University</p></div>
      <div class="card"><h3>Your privacy</h3><p class="small">We never ask for your name, email or phone number, and we don't store IP addresses. If you agree, your answers and results are saved anonymously for research. Your journey, notes and plan ticks are stored only in your own browser. Scoring happens on your own device. The chatbot runs in your browser and does not save conversations.</p></div>
    </div></div>`;
};

/* ---------------------------------------------------------------- chat */
const chat = {msgs: []};
function md(s) { return esc(s).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>"); }
function addMsg(role, text, extra = {}) {
  const d = document.createElement("div"); d.className = `msg ${role === "user" ? "u" : "a"} ${extra.crisis ? "crisis" : ""}`;
  d.innerHTML = md(text) + (extra.src ? `<span class="src">${extra.src === "ai" ? "AI answer · may contain mistakes" : extra.src === "safety" ? "Safety message" : "Built-in answer"}</span>` : "");
  $("#chat-b").appendChild(d); $("#chat-b").scrollTop = 1e6;
}
function chatCtx() {
  if (!S.ml) return S.phq ? {score: S.phq.total + "/27 (PHQ-9)", label: S.phq.label, top_up: [], top_down: []} : null;
  const e = Object.entries(S.ml.shap);
  return {score: Math.round(S.ml.score), label: S.ml.label,
    top_up: e.filter(x => x[1] > 0.3).sort((a, b) => b[1] - a[1]).map(([q]) => C.short[q]),
    top_down: e.filter(x => x[1] < -0.3).sort((a, b) => a[1] - b[1]).map(([q]) => C.short[q])};
}
async function sendChat(text) {
  text = text.trim(); if (!text) return;
  addMsg("user", text); chat.msgs.push({role: "user", content: text}); $("#chat-i").value = "";
  const t = document.createElement("div"); t.className = "msg a"; t.innerHTML = `<span class="typing"><i></i><i></i><i></i></span>`; $("#chat-b").appendChild(t);
  try { await new Promise(res => setTimeout(res, 450)); const r = Engine.chat(text, chatCtx()); t.remove(); addMsg("assistant", r.reply, {src: r.source, crisis: r.crisis}); chat.msgs.push({role: "assistant", content: r.reply}); }
  catch { t.remove(); addMsg("assistant", "Sorry, I couldn't answer just now. If you need to talk to someone, Kaan Pete Roi is on 09612-119911."); }
}
function initChat() {
  addMsg("assistant", "Hi, I'm Itnan 🌱 I can explain your result, how the model works, or where to find support. What would you like to know?");
  const chips = ["Why did I get this result?", "How accurate is it?", "Tips to sleep better", "Where can I get help?"];
  $("#chips").innerHTML = chips.map(c => `<button type="button">${c}</button>`).join("");
  $$("#chips button").forEach(b => b.onclick = () => sendChat(b.textContent));
  const open = on => { $("#chat").classList.toggle("on", on); $("#fab").setAttribute("aria-expanded", on); if (on) $("#chat-i").focus(); };
  $("#fab").onclick = () => open(!$("#chat").classList.contains("on"));
  $("#chat-x").onclick = () => open(false);
  $("#chat-f").onsubmit = e => { e.preventDefault(); sendChat($("#chat-i").value); };
  document.addEventListener("keydown", e => e.key === "Escape" && open(false));
}

/* ---------------------------------------------------------------- boot */
(async () => {
  try { C = await Engine.load("./"); }
  catch { $("#main").innerHTML = `<div class="card">The app is starting up. Please refresh in a few seconds.</div>`; return; }
  initChat(); refreshNav();
  window.addEventListener("hashchange", route); route();
})();
