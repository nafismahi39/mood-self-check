/* Mood Self-Check: in-browser engine.
   Runs the thesis models (Random Forests, Extra Trees, SVM, XGBoost, soft-voting ensemble), exact TreeSHAP,
   the "What if?" analysis, PHQ-9 scoring, the 7-day plan and the built-in chatbot. Nothing here needs a server. */
(function (root) {
  "use strict";
  const E = {};
  let C = null, F = null, FT = null;           // config, feature names, temporal feature names
  const forests = {}, extra = {};
  let fetcher = (p, type) => fetch(p).then(r => { if (!r.ok) throw new Error("Could not load " + p); return type === "bin" ? r.arrayBuffer() : r.json(); });
  E.setFetcher = f => { fetcher = f; };

  /* ---------------- loading */
  function parseForest(buf) {
    const h = new Uint32Array(buf, 0, 4), T = h[0], N = h[1], hasCov = h[2] === 1;
    let o = 16;
    const counts = new Uint32Array(buf, o, T); o += 4 * T;
    const val = new Float32Array(buf, o, N); o += 4 * N;
    const right = new Uint16Array(buf, o, N); o += 2 * N;
    let cov = null; if (hasCov) { cov = new Uint16Array(buf, o, N); o += 2 * N; }
    const feat = new Uint8Array(buf, o, N); o += N;
    const thr = new Int8Array(buf, o, N);
    const start = new Uint32Array(T); let s = 0; for (let t = 0; t < T; t++) { start[t] = s; s += counts[t]; }
    return {T, start, val, right, cov, feat, thr};
  }
  E.load = async (base = "data/") => {
    C = await fetcher(base + "config.json", "json");
    F = C.col_order; FT = C.temporal_features;
    forests.main = parseForest(await fetcher(base + "rf_main.bin", "bin"));
    E.base = base;
    return C;
  };
  E.loadExtra = async () => {                    // the comparison models are loaded only when needed
    if (extra.ready) return;
    const b = E.base;
    const [t, r, x, s, ens] = await Promise.all([fetcher(b + "rf_temporal.bin", "bin"), fetcher(b + "rf_base.bin", "bin"),
      fetcher(b + "extra_trees.bin", "bin"), fetcher(b + "svm.json", "json"), fetcher(b + "ensemble_extra.json", "json")]);
    forests.temporal = parseForest(t); forests.rf = parseForest(r); forests.et = parseForest(x);
    extra.svm = s; extra.xgb = ens.xgb; extra.esvm = ens.svm; extra.ready = true;
  };
  E.extraReady = () => !!extra.ready;

  /* ---------------- encoding (same as the thesis notebook) */
  E.encode = (a, names = F) => {
    const enc = C.encoding, cols = enc.cols, v = {};
    for (const [code, map] of Object.entries(enc.ordinal)) v[cols[code]] = map[a[code]];
    const b3 = new Set(a.B3 || []), t3 = new Set(a.T3 || []);
    let anyB = 0, anyT = 0;
    for (const [k, txt] of Object.entries(enc.b3)) { v[k] = b3.has(txt) ? 1 : 0; anyB += v[k]; }
    for (const [k, txt] of Object.entries(enc.t3)) { v[k] = t3.has(txt) ? 1 : 0; anyT += v[k]; }
    v.B3_None_of_the_Above = b3.has("None of the above") ? 1 : 0;
    v.T3_None_of_the_Above = t3.has("None of the above have worsened") ? 1 : 0;
    v.B3_Contradictory = anyB > 0 && v.B3_None_of_the_Above ? 1 : 0;
    v.T3_Contradictory = anyT > 0 && v.T3_None_of_the_Above ? 1 : 0;
    for (const p of enc.platforms) v["Platform_" + p] = (a.S1 || []).includes(p) ? 1 : 0;
    v.B3_Not_Reported = 0; v.T3_Not_Reported = 0;
    for (const code of ["C3", "S4", "B4", "T2"]) v[cols[code] + "_" + a[code]] = 1;
    return names.map(n => v[n] ?? 0);
  };

  /* ---------------- models */
  function forestProba(f, x) {
    let s = 0;
    for (let t = 0; t < f.T; t++) {
      const o = f.start[t]; let n = 0;
      while (f.feat[o + n] !== 255) n = x[f.feat[o + n]] <= f.thr[o + n] ? n + 1 : f.right[o + n];
      s += f.val[o + n];
    }
    return s / f.T;
  }
  function svmProba(m, x) {
    const z = x.map((v, i) => (v - m.mean[i]) / m.scale[i]);
    let d = m.intercept;
    for (let k = 0; k < m.sv.length; k++) { const sv = m.sv[k]; let q = 0; for (let i = 0; i < z.length; i++) { const e = z[i] - sv[i]; q += e * e; } d += m.coef[k] * Math.exp(-m.gamma * q); }
    // libsvm: Platt sigmoid on its own decision value (sign flipped in scikit-learn), clipped, then two-class coupling
    const fApB = -d * m.probA + m.probB;
    let r01 = fApB >= 0 ? Math.exp(-fApB) / (1 + Math.exp(-fApB)) : 1 / (1 + Math.exp(fApB));
    r01 = Math.min(Math.max(r01, 1e-7), 1 - 1e-7);
    return couple(r01)[1];
  }
  function couple(r01) {                       // libsvm multiclass_probability() for k = 2, step by step
    const r = [[0, r01], [1 - r01, 0]], Q = [[r[1][0] ** 2, -r[1][0] * r[0][1]], [-r[0][1] * r[1][0], r[0][1] ** 2]];
    const p = [0.5, 0.5], Qp = [0, 0];
    for (let it = 0; it < 100; it++) {
      let pQp = 0;
      for (let t = 0; t < 2; t++) { Qp[t] = Q[t][0] * p[0] + Q[t][1] * p[1]; pQp += p[t] * Qp[t]; }
      if (Math.max(Math.abs(Qp[0] - pQp), Math.abs(Qp[1] - pQp)) < 0.0025) break;
      for (let t = 0; t < 2; t++) {
        const diff = (-Qp[t] + pQp) / Q[t][t]; p[t] += diff;
        pQp = (pQp + diff * (diff * Q[t][t] + 2 * Qp[t])) / (1 + diff) / (1 + diff);
        for (let j = 0; j < 2; j++) { Qp[j] = (Qp[j] + diff * Q[t][j]) / (1 + diff); p[j] /= (1 + diff); }
      }
    }
    return p;
  }
  function xgbProba(m, x) {
    let s = m.base_margin;
    for (const t of m.trees) { let n = t; while (Array.isArray(n)) n = x[n[0]] < n[1] ? n[2] : n[3]; s += n; }
    return 1 / (1 + Math.exp(-s));
  }

  /* ---------------- exact TreeSHAP (Lundberg et al. 2018, Algorithm 2; port of the shap C++ code) */
  const P = 2048, pf = new Int32Array(P), pz = new Float64Array(P), po = new Float64Array(P), pw = new Float64Array(P);
  function extend(u, d, z, one, fi) {
    pf[u + d] = fi; pz[u + d] = z; po[u + d] = one; pw[u + d] = d === 0 ? 1 : 0;
    for (let i = d - 1; i >= 0; i--) { pw[u + i + 1] += one * pw[u + i] * (i + 1) / (d + 1); pw[u + i] = z * pw[u + i] * (d - i) / (d + 1); }
  }
  function unwind(u, d, pi) {
    const one = po[u + pi], z = pz[u + pi]; let next = pw[u + d];
    for (let i = d - 1; i >= 0; i--) {
      if (one !== 0) { const t = pw[u + i]; pw[u + i] = next * (d + 1) / ((i + 1) * one); next = t - pw[u + i] * z * (d - i) / (d + 1); }
      else pw[u + i] = pw[u + i] * (d + 1) / (z * (d - i));
    }
    for (let i = pi; i < d; i++) { pf[u + i] = pf[u + i + 1]; pz[u + i] = pz[u + i + 1]; po[u + i] = po[u + i + 1]; }
  }
  function unwoundSum(u, d, pi) {
    const one = po[u + pi], z = pz[u + pi]; let next = pw[u + d], tot = 0;
    for (let i = d - 1; i >= 0; i--) {
      if (one !== 0) { const t = next * (d + 1) / ((i + 1) * one); tot += t; next = pw[u + i] - t * z * (d - i) / (d + 1); }
      else tot += pw[u + i] / z / ((d - i) / (d + 1));
    }
    return tot;
  }
  function recurse(f, o, n, x, phi, pu, u, d, z, one, fi) {
    for (let i = 0; i < d; i++) { pf[u + i] = pf[pu + i]; pz[u + i] = pz[pu + i]; po[u + i] = po[pu + i]; pw[u + i] = pw[pu + i]; }
    extend(u, d, z, one, fi);
    const ft = f.feat[o + n];
    if (ft === 255) {
      const v = f.val[o + n];
      for (let i = 1; i <= d; i++) { const w = unwoundSum(u, d, i); phi[pf[u + i]] += w * (po[u + i] - pz[u + i]) * v; }
      return;
    }
    const L = n + 1, R = f.right[o + n], goLeft = x[ft] <= f.thr[o + n];
    const hot = goLeft ? L : R, cold = goLeft ? R : L, w = f.cov[o + n];
    let iz = 1, io = 1, k = 0;
    for (; k <= d; k++) if (pf[u + k] === ft) break;
    if (k !== d + 1) { iz = pz[u + k]; io = po[u + k]; unwind(u, d, k); d -= 1; }
    recurse(f, o, hot, x, phi, u, u + d + 1, d + 1, f.cov[o + hot] / w * iz, io, ft);
    recurse(f, o, cold, x, phi, u, u + d + 1, d + 1, f.cov[o + cold] / w * iz, 0, ft);
  }
  function forestShap(f, x) {
    const phi = new Float64Array(x.length);
    for (let t = 0; t < f.T; t++) recurse(f, f.start[t], 0, x, phi, 0, 0, 0, 1, 1, -1);
    for (let i = 0; i < phi.length; i++) phi[i] /= f.T;
    return phi;
  }
  E.forestShap = forestShap;

  /* ---------------- grouping */
  const qOf = f => f.startsWith("B3_") ? "B3" : f.startsWith("T3_") ? "T3" : f.startsWith("Platform_") ? "S1" : f.split(".")[0];
  function areaOf(f) {
    const q = qOf(f);
    if (q === "B1" || f === "T3_Sleep_Quality_Worse" || f === "T3_Sleeping_More") return "sleep";
    if (q === "B2" || f === "T3_Socializing_Less" || f === "T3_Social_Enjoyment_Less") return "social";
    if (["E1", "E2", "T1"].includes(q)) return "mood";
    if (["S1", "S2", "S3", "S4", "E3", "T2"].includes(q) || f === "T3_Online_Engagement_Less") return "media";
    if (q === "B3") return "function";
    if (["T4", "B4", "T3"].includes(q)) return "duration";
    return null;
  }

  /* ---------------- public API */
  E.predictMain = a => forestProba(forests.main, E.encode(a));
  E.predict = a => {
    const t0 = performance.now(), x = E.encode(a), p = forestProba(forests.main, x), phi = forestShap(forests.main, x);
    const shap = {}, areas = Object.fromEntries(Object.keys(C.areas).map(k => [k, 0]));
    F.forEach((f, i) => { const q = qOf(f), ar = areaOf(f); shap[q] = (shap[q] || 0) + phi[i] * 100; if (ar) areas[ar] += phi[i] * 100; });
    const support = p >= C.threshold;
    return {score: p * 100, support, label: support ? "You may need some support" : "You seem to be doing okay", shap, areas,
            plan: E.makePlan(areas, support), ms: Math.round(performance.now() - t0)};
  };
  E.compare = a => {                            // needs loadExtra()
    const x = E.encode(a), xt = E.encode(a, FT), main = forestProba(forests.main, x);
    const ens = (main + xgbProba(extra.xgb, x) + svmProba(extra.esvm, x)) / 3;
    const raw = {"Tuned Random Forest": main, "Random Forest": forestProba(forests.rf, x), "Extra Trees": forestProba(forests.et, x),
                 "Soft Voting Ensemble": ens, "SVM": svmProba(extra.svm, x)};
    const top5 = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, {score: v * 100, support: v >= (k === "Tuned Random Forest" ? C.threshold : 0.5)}]));
    const tp = forestProba(forests.temporal, xt), tphi = forestShap(forests.temporal, xt), tshap = {};
    FT.forEach((f, i) => { const q = qOf(f); tshap[q] = (tshap[q] || 0) + tphi[i] * 100; });
    return {top5, temporal: {score: tp * 100, support: tp >= 0.5, shap: tshap}};
  };
  E.rawProbs = a => { const x = E.encode(a), xt = E.encode(a, FT); return {"Tuned Random Forest": forestProba(forests.main, x), "Random Forest": forestProba(forests.rf, x),
    "Extra Trees": forestProba(forests.et, x), "Soft Voting Ensemble": (forestProba(forests.main, x) + xgbProba(extra.xgb, x) + svmProba(extra.esvm, x)) / 3,
    "SVM": svmProba(extra.svm, x), "Temporal RF": forestProba(forests.temporal, xt)}; };
  E.shapRaw = a => Array.from(forestShap(forests.main, E.encode(a)));
  E.shapTemporalRaw = a => Array.from(forestShap(forests.temporal, E.encode(a, FT)));

  E.whatIf = (a, code) => {
    const q = C.questions[code], none = q.options[q.options.length - 1];
    if (!q.multi) return q.options.map(o => ({option: o, action: "set", current: o === a[code], score: E.predictMain({...a, [code]: o}) * 100}));
    const cur = a[code];
    return q.options.map(o => {
      let nv, action;
      if (cur.includes(o)) { nv = cur.filter(x => x !== o); if (!nv.length) nv = [none]; action = "remove"; }
      else { nv = o === none ? [none] : [...cur.filter(x => x !== none), o]; action = "add"; }
      return {option: o, action, score: E.predictMain({...a, [code]: nv}) * 100};
    });
  };

  E.phq = (items, difficulty) => {
    const P9 = C.phq9, pts = items.map(x => P9.options.indexOf(x)), total = pts.reduce((s, v) => s + v, 0);
    const band = P9.bands.find(([lo, hi]) => total >= lo && total <= hi)[2], item9 = pts[8] > 0, support = total >= P9.cutoff || item9;
    const areas = {};
    pts.forEach((p, i) => { const ar = P9.item_area[i]; if (ar) areas[ar] = (areas[ar] || 0) + p / 2; });
    return {total, band, points: pts, item9, support, difficulty, label: support ? "You may need some support" : "You seem to be doing okay", plan: E.makePlan(areas, support)};
  };

  E.makePlan = (areas, support) => {
    const focus = Object.entries(areas).sort((a, b) => b[1] - a[1]).filter(([, v]) => v > 0.5).map(([k]) => k).slice(0, 3);
    if (!focus.length) focus.push("mood", "sleep", "social");
    for (const a of ["mood", "sleep", "social", "media"]) if (focus.length < 3 && !focus.includes(a)) focus.push(a);
    const days = [];
    for (let d = 0; d < 7; d++) {
      const tasks = focus.map(a => ({area: a, text: C.tasks[a][d]}));
      if (support && d === 0) tasks.unshift({area: "support", text: C.support_task});
      days.push({day: d + 1, tasks});
    }
    return {focus, days};
  };

  /* ---------------- built-in chatbot */
  const STOP = new Set("a an the is are was were be to of and or in on at for with my me i you your it this that do does did can how what why which who where when about".split(" "));
  const tok = s => s.toLowerCase().replace(/[^a-z0-9ঀ-৿\s-]/g, " ").split(/\s+/).filter(w => w && !STOP.has(w));
  let idx = null;
  function buildIndex() {
    const docs = C.faq.map(f => { const t = tok(f.keys.join(" ") + " " + f.keys.join(" ") + " " + f.answer); return t.concat(t.slice(1).map((w, i) => t[i] + "_" + w)); });
    const df = {}; docs.forEach(d => new Set(d).forEach(w => df[w] = (df[w] || 0) + 1));
    const idf = w => Math.log((1 + docs.length) / (1 + (df[w] || 0))) + 1;
    const vec = d => { const v = {}; d.forEach(w => v[w] = (v[w] || 0) + 1); let n = 0; for (const w in v) { v[w] *= idf(w); n += v[w] * v[w]; } n = Math.sqrt(n) || 1; for (const w in v) v[w] /= n; return v; };
    idx = {vec, docs: docs.map(vec)};
  }
  E.isCrisis = text => C.crisis_patterns.some(p => new RegExp(p, "i").test(text));
  E.chat = (text, ctx) => {
    if (E.isCrisis(text)) return {reply: C.crisis_reply, crisis: true, source: "safety"};
    const t = text.toLowerCase();
    if (ctx && /(my result|my score|why|reason|what shaped)/.test(t))
      return {reply: `Your score was ${ctx.score}, so the result was "${ctx.label}". The answers that raised it most were: ${(ctx.top_up || []).slice(0, 3).join(", ") || "none of your answers in particular"}. The "Why?" page shows each answer's effect, and the "What if?" tool lets you test changes.`, source: "faq"};
    if (!idx) buildIndex();
    const w = tok(text), q = idx.vec(w.concat(w.slice(1).map((x, i) => w[i] + "_" + x)));
    let best = -1, bi = 0;
    idx.docs.forEach((d, i) => { let s = 0; for (const k in q) if (d[k]) s += q[k] * d[k]; if (s > best) { best = s; bi = i; } });
    if (best < 0.08) return {reply: "I can answer questions about this app, your result, the study, sleep, social media, stress and where to get help in Bangladesh. Could you ask in a different way? If you are struggling right now, Kaan Pete Roi (09612-119911) is there to listen.", source: "faq"};
    return {reply: C.faq[bi].answer, source: "faq"};
  };

  root.Engine = E;
})(typeof window !== "undefined" ? window : globalThis);
