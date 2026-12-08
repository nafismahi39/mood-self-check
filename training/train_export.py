"""Re-fit the five best thesis models on the thesis training split and export them for the app.

Usage: python -I train_export.py <dataset.csv> <space_dir> <expected_T15.csv>
Settings are copied from code_v2/depression_thesis_analysis_v2.ipynb (seed 42, 80:20 stratified split).
The script stops if any test metric differs from the thesis run.
"""
import json, sys, os
import numpy as np, pandas as pd, joblib, sklearn
from sklearn.pipeline import Pipeline
from sklearn.impute import SimpleImputer
from sklearn.preprocessing import StandardScaler
from sklearn.model_selection import train_test_split
from sklearn.ensemble import RandomForestClassifier, ExtraTreesClassifier, VotingClassifier
from sklearn.svm import SVC
from sklearn.metrics import accuracy_score, precision_score, recall_score, f1_score, roc_auc_score, confusion_matrix
from xgboost import XGBClassifier

data_path, space_dir, t15_path = sys.argv[1:4]
sys.path.insert(0, space_dir)
import core  # noqa: E402

SEED = 42
df = core.clean(pd.read_csv(data_path))
assert df.shape == (1300, 18)
X = core.encode(df)
y = df["Mental_State"].map({t: int(i >= 2) for i, t in enumerate(core.TARGET_ORDER)})
assert X.shape == (1300, 48) and y.notna().all()
FEATURES = list(X.columns)
X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.20, random_state=SEED, stratify=y)

imp = lambda: ("imputer", SimpleImputer(strategy="median"))
best = dict(n_estimators=500, min_samples_split=2, min_samples_leaf=1, max_features="sqrt", max_depth=20,
            criterion="gini", class_weight=None, bootstrap=True)  # T09_rf_best_hyperparameters
TUNED_RF = Pipeline([imp(), ("classifier", RandomForestClassifier(random_state=SEED, n_jobs=-1, **best))])
MODELS = {
    "Tuned Random Forest": TUNED_RF,
    "Random Forest": Pipeline([imp(), ("classifier", RandomForestClassifier(n_estimators=300, max_depth=15, min_samples_split=5, random_state=SEED, n_jobs=-1))]),
    "Extra Trees": Pipeline([imp(), ("classifier", ExtraTreesClassifier(n_estimators=500, max_depth=20, min_samples_split=2, min_samples_leaf=1,
                                                                         max_features="sqrt", random_state=SEED, n_jobs=-1))]),
    "Soft Voting Ensemble": VotingClassifier(estimators=[
        ("random_forest", sklearn.base.clone(TUNED_RF)),
        ("xgboost", Pipeline([imp(), ("classifier", XGBClassifier(n_estimators=300, max_depth=5, learning_rate=0.05, subsample=0.8, colsample_bytree=0.8,
                                                                    objective="binary:logistic", eval_metric="logloss", random_state=SEED, n_jobs=1))])),
        ("svm", Pipeline([imp(), ("scaler", StandardScaler()), ("classifier", SVC(kernel="rbf", C=1.0, probability=True, random_state=SEED))]))],
        voting="soft", weights=[1, 1, 1], n_jobs=1),
    "SVM": Pipeline([imp(), ("scaler", StandardScaler()), ("classifier", SVC(kernel="rbf", C=1.0, probability=True, random_state=SEED))]),
}

expected = pd.read_csv(t15_path).set_index("Model")
meta = {"features": FEATURES, "threshold": 0.41, "models": {}, "versions": {"scikit-learn": sklearn.__version__}}
fitted, ok = {}, True
for rank, (name, m) in enumerate(MODELS.items(), 1):
    m.fit(X_train, y_train)
    p = m.predict_proba(X_test)[:, 1]; yhat = m.predict(X_test).astype(int)
    tn, fp, fn, tp = confusion_matrix(y_test, yhat).ravel()
    got = {"Accuracy": accuracy_score(y_test, yhat), "Precision": precision_score(y_test, yhat), "Recall": recall_score(y_test, yhat),
           "Specificity": tn / (tn + fp), "F1-Score": f1_score(y_test, yhat), "Macro F1": f1_score(y_test, yhat, average="macro"),
           "ROC-AUC": roc_auc_score(y_test, p)}
    diffs = {k: round(got[k] - expected.loc[name, k], 4) for k in got}
    match = all(abs(v) < 1e-4 for v in diffs.values())
    ok &= match
    print(f"{name:<22} acc={got['Accuracy']:.4f} macroF1={got['Macro F1']:.4f} AUC={got['ROC-AUC']:.4f}  matches thesis: {match}")
    if not match:
        print("   differences:", diffs)
    fitted[name] = m
    meta["models"][name] = {"cv_rank": rank, **{k: round(float(expected.loc[name, k]), 4) for k in got}}
# 34-feature temporal and behavioural model (thesis section 11), tuned RF settings
TEMPORAL = [c for c in FEATURES if c.startswith(("B1.", "B2.", "B3_", "S2.", "S3.", "T1.", "T2.", "T3_", "T4.", "Platform_"))]
assert len(TEMPORAL) == 34
tm = sklearn.base.clone(TUNED_RF).fit(X_train[TEMPORAL], y_train)
pt = tm.predict_proba(X_test[TEMPORAL])[:, 1]; yt = tm.predict(X_test[TEMPORAL]).astype(int)
tacc, tf1, tauc = accuracy_score(y_test, yt), f1_score(y_test, yt, average="macro"), roc_auc_score(y_test, pt)
print(f"Temporal RF acc={tacc:.4f} macroF1={tf1:.4f} AUC={tauc:.4f}")
ok &= abs(tacc - 0.7577) < 1e-4 and abs(tf1 - 0.7480) < 1e-4 and abs(tauc - 0.8024) < 1e-4
fitted["Temporal RF"] = tm
meta["temporal"] = {"features": TEMPORAL, "Accuracy": round(tacc, 4), "Macro F1": round(tf1, 4), "ROC-AUC": round(tauc, 4)}

# study-wide SHAP importance (test set, full model) grouped by question, for the "what matters in the study" chart
import shap
rf = fitted["Tuned Random Forest"]
sv = shap.TreeExplainer(rf.named_steps["classifier"])(rf.named_steps["imputer"].transform(X_test))
vals = sv.values[:, :, 1]
def q_of(f):
    return "B3" if f.startswith("B3_") else "T3" if f.startswith("T3_") else "S1" if f.startswith("Platform_") else f.split(".")[0]
grp = {}
for j, f in enumerate(FEATURES):
    grp.setdefault(q_of(f), np.zeros(len(X_test)))
    grp[q_of(f)] += vals[:, j]
meta["global_importance"] = dict(sorted(((k, round(float(np.abs(v).mean()), 4)) for k, v in grp.items()), key=lambda kv: -kv[1]))
print("global:", list(meta["global_importance"].items())[:6])
# screening threshold check (T20): recall 0.7241 / precision 0.80 at 0.41
p = fitted["Tuned Random Forest"].predict_proba(X_test)[:, 1]
r, pr = recall_score(y_test, p >= 0.41), precision_score(y_test, p >= 0.41)
print(f"Tuned RF at 0.41: recall={r:.4f} precision={pr:.4f}")
ok &= abs(r - 0.7241) < 1e-4 and abs(pr - 0.80) < 1e-4
meta["screening"] = {"recall": round(r, 4), "precision": round(pr, 4)}
if not ok:
    sys.exit("Exported models do not match the thesis results; nothing saved.")

os.makedirs(os.path.join(space_dir, "models"), exist_ok=True)
joblib.dump(fitted, os.path.join(space_dir, "models", "models.joblib"), compress=3)
# background sample for explanations of the non-tree models is not needed: SHAP is computed on the main model only
json.dump(meta, open(os.path.join(space_dir, "models", "model_info.json"), "w"), indent=1, ensure_ascii=False)
print("Saved to", os.path.join(space_dir, "models"))
