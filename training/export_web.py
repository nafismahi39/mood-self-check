"""Export the thesis models and app content for a static (in-browser) Hugging Face Space.

Usage: python -I export_web.py <v2_space_dir> <v3_space_dir> <fixtures_out.json> <dataset.csv>

Trees are packed into binary files. All model inputs are whole numbers (ordinal codes and 0/1 flags) and no answer
is ever missing in the app, so each split threshold t is stored as floor(t), which gives exactly the same decision
(x <= t  <=>  x <= floor(t) for whole-number x). The script then checks the packed models against scikit-learn.
"""
import json, math, struct, sys
from pathlib import Path
import numpy as np, pandas as pd, joblib, shap

v2, v3, fx_path, data_path = map(Path, sys.argv[1:5])
sys.path.insert(0, str(v2))
import core, content, phq9  # noqa: E402

M = joblib.load(v2 / "models" / "models.joblib")
INFO = json.loads((v2 / "models" / "model_info.json").read_text(encoding="utf-8"))
FEATURES, TEMPORAL = INFO["features"], INFO["temporal"]["features"]
out = v3 / "data"
out.mkdir(parents=True, exist_ok=True)


def pack_forest(est, path, with_cover):
    trees = est.estimators_
    counts = [t.tree_.node_count for t in trees]
    N = sum(counts)
    feat = np.full(N, 255, np.uint8); thr = np.zeros(N, np.int8); right = np.zeros(N, np.uint16)
    val = np.zeros(N, np.float32); cov = np.zeros(N, np.uint16)
    o = 0
    for t in trees:
        tr = t.tree_
        n = tr.node_count
        leaf = tr.children_left == -1
        assert np.all(tr.children_left[~leaf] == np.arange(n)[~leaf] + 1)  # left child is the next node
        f = tr.feature.copy(); f[leaf] = 255
        feat[o:o + n] = f
        th = np.floor(tr.threshold); th[leaf] = 0
        assert th.min() >= -128 and th.max() <= 127
        thr[o:o + n] = th
        r = tr.children_right.copy(); r[leaf] = 0
        right[o:o + n] = r
        v = tr.value[:, 0, :]
        val[o:o + n] = v[:, 1] / v.sum(1)
        w = tr.weighted_n_node_samples
        assert np.allclose(w, np.round(w)) and w.max() < 65536
        cov[o:o + n] = np.round(w)
        o += n
    header = np.array([len(trees), N, 1 if with_cover else 0, 0], np.uint32)
    parts = [header.tobytes(), np.array(counts, np.uint32).tobytes(), val.tobytes(), right.tobytes()]
    if with_cover:
        parts.append(cov.tobytes())
    parts += [feat.tobytes(), thr.tobytes()]
    path.write_bytes(b"".join(parts))
    return path.stat().st_size


sizes = {}
clf = lambda name: M[name].named_steps["classifier"]
sizes["rf_main"] = pack_forest(clf("Tuned Random Forest"), out / "rf_main.bin", True)
sizes["rf_temporal"] = pack_forest(clf("Temporal RF"), out / "rf_temporal.bin", True)
sizes["rf_base"] = pack_forest(clf("Random Forest"), out / "rf_base.bin", False)
sizes["extra_trees"] = pack_forest(clf("Extra Trees"), out / "extra_trees.bin", False)

# SVM (imputer -> scaler -> RBF SVC with Platt scaling)
svm_pipe = M["SVM"]
svc, sc = svm_pipe.named_steps["classifier"], svm_pipe.named_steps["scaler"]
svm = {"mean": sc.mean_.tolist(), "scale": sc.scale_.tolist(), "sv": svc.support_vectors_.round(7).tolist(),
       "coef": svc.dual_coef_[0].tolist(), "intercept": float(svc.intercept_[0]), "gamma": float(svc._gamma),
       "probA": float(svc.probA_[0]), "probB": float(svc.probB_[0])}
# soft-voting ensemble: same tuned RF + XGBoost + its own SVM
ens = M["Soft Voting Ensemble"]
xgb = ens.estimators_[1].named_steps["classifier"]
cfg = json.loads(xgb.get_booster().save_config())
base_score = float(cfg["learner"]["learner_model_param"]["base_score"].strip("[]"))
dump = [json.loads(d) for d in xgb.get_booster().get_dump(dump_format="json")]


def flat(node):  # xgb tree -> compact nested list [feature, threshold, yes, no] / leaf value
    if "leaf" in node:
        return node["leaf"]
    kids = {c["nodeid"]: c for c in node["children"]}
    return [int(node["split"][1:]), node["split_condition"], flat(kids[node["yes"]]), flat(kids[node["no"]])]


xgb_json = {"base_margin": math.log(base_score / (1 - base_score)), "trees": [flat(t) for t in dump]}
ens_svm_pipe = ens.estimators_[2]
s2, sc2 = ens_svm_pipe.named_steps["classifier"], ens_svm_pipe.named_steps["scaler"]
ens_svm = {"mean": sc2.mean_.tolist(), "scale": sc2.scale_.tolist(), "sv": s2.support_vectors_.round(7).tolist(),
           "coef": s2.dual_coef_[0].tolist(), "intercept": float(s2.intercept_[0]), "gamma": float(s2._gamma),
           "probA": float(s2.probA_[0]), "probB": float(s2.probB_[0])}
(out / "svm.json").write_text(json.dumps(svm, separators=(",", ":")))
(out / "ensemble_extra.json").write_text(json.dumps({"xgb": xgb_json, "svm": ens_svm}, separators=(",", ":")))

# expected values for SHAP (study average)
ex_main = shap.TreeExplainer(clf("Tuned Random Forest"))
ex_temp = shap.TreeExplainer(clf("Temporal RF"))

config = {
    "questions": {c: {"text": q, "options": o, "multi": m} for c, (q, o, m) in core.QUESTIONS.items()},
    "sections": [{"title": t, "hint": h, "codes": c} for t, h, c in core.SECTIONS],
    "col_order": FEATURES, "temporal_features": TEMPORAL,
    "encoding": {"ordinal": {c: m for c, m in core.ORDINAL.items()}, "b3": core.B3_OPTIONS, "t3": core.T3_OPTIONS,
                 "platforms": core.PLATFORMS, "cols": core.COL},
    "short": content.SHORT, "areas": content.AREAS, "helplines": content.HELPLINES, "checked_on": content.CHECKED_ON,
    "threshold": INFO["threshold"], "base": round(float(np.ravel(ex_main.expected_value)[1]) * 100, 2),
    "temporal_base": round(float(np.ravel(ex_temp.expected_value)[1]) * 100, 2),
    "models": INFO["models"], "temporal": {k: v for k, v in INFO["temporal"].items() if k != "features"},
    "screening": INFO["screening"], "global_importance": INFO["global_importance"],
    "self_rating": {"question": core.SELF_RATING_Q, "options": core.TARGET_ORDER},
    "phq9": {"stem": phq9.STEM, "options": phq9.OPTIONS, "items": phq9.ITEMS, "short": phq9.SHORT, "difficulty_q": phq9.DIFFICULTY_Q,
             "difficulty": phq9.DIFFICULTY, "credit": phq9.CREDIT, "bands": phq9.BANDS, "cutoff": phq9.CUTOFF, "item_area": phq9.ITEM_AREA},
    "tasks": content.TASKS, "support_task": content.SUPPORT_TASK,
    "faq": [{"keys": k, "answer": a} for k, a in content.FAQ], "crisis_patterns": content.CRISIS_PATTERNS, "crisis_reply": content.CRISIS_REPLY,
    "model_files": {k: v for k, v in sizes.items()},
}
(out / "config.json").write_text(json.dumps(config, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

# ---------------------------------------------------------------- fixtures for the JavaScript check
df = core.clean(pd.read_csv(data_path))
rows = []
rng = np.random.default_rng(0)
idx = [i for i, r in df.iterrows() if not (r == "Not reported").any()]
for i in rng.choice(idx, 40, replace=False):
    r = df.loc[i]
    ans = {}
    for code, col in core.COL.items():
        if code == "L1":
            continue
        v = r[col]
        if core.QUESTIONS[code][2]:
            v = [x.strip() for x in v.split(",")]
            v = ["None of the above" if x == core.B3_NONE_DATASET else x for x in v]
        ans[code] = v
    X = core.encode(core.answers_to_row(ans), FEATURES).astype(float)
    probs = {n: float(M[n].predict_proba(X)[0, 1]) for n in INFO["models"]}
    probs["Temporal RF"] = float(M["Temporal RF"].predict_proba(X[TEMPORAL])[0, 1])
    sv = ex_main(M["Tuned Random Forest"].named_steps["imputer"].transform(X)).values[0, :, 1]
    svt = ex_temp(M["Temporal RF"].named_steps["imputer"].transform(X[TEMPORAL])).values[0, :, 1]
    rows.append({"answers": ans, "x": X.values[0].tolist(), "probs": probs, "shap": sv.tolist(), "shap_t": svt.tolist()})
Path(fx_path).write_text(json.dumps(rows))
print("sizes (bytes):", sizes, "| svm.json", (out / "svm.json").stat().st_size, "| ensemble_extra.json", (out / "ensemble_extra.json").stat().st_size,
      "| config.json", (out / "config.json").stat().st_size)
