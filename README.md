# 🌱 Mood Self-Check

**An explainable, privacy-first screening app for depression-related distress among university students.**

Built from the undergraduate thesis *"A Social Media Behavioural Survey: Classification of Self-Reported Depression Using Retrospective-Temporal Behaviour"*,
Department of Computer Science and Engineering, Daffodil International University.

🔗 **Live app:** https://huggingface.co/spaces/nafisamir/mood-self-check  
🌐 **GitHub Pages copy:** https://nafismahi39.github.io/mood-self-check/

> ⚠️ **This is a research screening tool, not a diagnosis.** If you are in danger, call **999** (Bangladesh) or Kaan Pete Roi on **09612-119911**.

![Result page](docs/screenshots/d_result.png)

---

## Features

| | |
|---|---|
| **Two check-ins** | The thesis questionnaire (16 questions) or the clinical **PHQ-9** (9 questions, standard scoring 0–27) |
| **Machine-learning result** | Tuned Random Forest (500 trees) with a screening threshold of 0.41: *"You seem to be doing okay"* or *"You may need some support"* |
| **Explainable AI** | Exact TreeSHAP per answer, a life-area heat map, a "What if?" tool, a behaviour-only model (34 features) and the five best models compared |
| **Itnan, the avatar** | A character whose face, sleep, friends, phone and energy reflect the user's answers |
| **7-day plan** | Personalised wellbeing steps built from the areas that raised the score |
| **Journey** | A timeline of past check-ins with notes, stored only on the user's device |
| **Ask Itnan** | A built-in help chatbot with crisis-safety replies |
| **Support** | Verified Bangladesh helplines, hospital and university counselling contacts |
| **Private by design** | All scoring runs in the browser. Optional anonymous storage to a Google Sheet (no name, email, phone or IP address) |

## Model performance (held-out test set, 260 students)

| Model | Accuracy | Macro F1 | ROC-AUC |
|---|---|---|---|
| **Tuned Random Forest (main)** | **83.08%** | **82.19%** | **86.12%** |
| Random Forest | 82.69% | 81.75% | 85.97% |
| Extra Trees | 82.31% | 81.51% | 85.90% |
| Soft Voting Ensemble | 81.92% | 81.01% | 85.00% |
| SVM | 80.00% | 78.79% | 83.26% |
| Behaviour-only RF (34 features) | 75.77% | 74.80% | 80.24% |

At the screening threshold of 0.41, recall for elevated distress is 72.41% and precision is 80.00%.
The browser versions of the models give the same outputs as the original scikit-learn models (differences below 0.0000001).

## Project structure

```
mood-self-check/
├── index.html              # page layout
├── styles.css              # design
├── app.js                  # screens, charts, plan, journey, chatbot
├── engine.js               # in-browser models, TreeSHAP, PHQ-9 scoring
├── config.js               # settings: Google Sheet storage link
├── config.json             # questions, helplines, model metrics, chatbot answers
├── rf_main.bin             # tuned Random Forest (main model)
├── rf_temporal.bin         # behaviour-only Random Forest (34 features)
├── rf_base.bin             # Random Forest
├── extra_trees.bin         # Extra Trees
├── svm.json                # SVM
├── ensemble_extra.json     # XGBoost + SVM parts of the soft-voting ensemble
├── .nojekyll               # lets GitHub Pages serve every file as it is
├── apps_script/
│   └── google_apps_script.gs   # optional: saves anonymous answers to a Google Sheet
├── training/               # Python scripts that train and export the models
│   ├── core.py             # questionnaire and feature encoding (same as the thesis notebook)
│   ├── content.py          # life areas, helplines, plan tasks, chatbot answers
│   ├── phq9.py             # PHQ-9 wording and scoring
│   ├── train_export.py     # re-fits the models on the thesis training split and checks them
│   └── export_web.py       # converts the models to browser files
└── docs/screenshots/
```

## Run it on your computer

No installation is needed. From the project folder:

```bash
python -m http.server 8000
```

Then open http://localhost:8000. (Opening `index.html` directly does not work, because browsers block loading the model files from disk.)

## Rebuild the models (optional)

Needs Python 3.13, `scikit-learn==1.9.1`, `xgboost==3.4.1`, `shap==0.54.1`, `pandas`, `joblib`, and the study dataset (not included in this repository).

```bash
# 1. Re-fit the 5 models + behaviour-only model on the thesis split (seed 42); stops if any test metric differs from the thesis
python training/train_export.py depression_dataset.csv training T15_test_set_performance_all_models.csv
# 2. Convert them for the browser and write a check file
python training/export_web.py training build_web fixtures.json depression_dataset.csv
# 3. Copy build_web/data/* to the project root
```

## Anonymous answer storage (optional)

1. Create a Google Sheet, then open **Extensions → Apps Script** and paste `apps_script/google_apps_script.gs`.
2. **Deploy → New deployment → Web app**, Execute as **Me**, Who has access **Anyone**.
3. Paste the web app URL into `config.js` (`storageUrl`).

Each submission becomes one row: the answers, the model scores, PHQ-9 item scores, and a `pair_id` that links the two questionnaires when one person does both.

## Limitations

- The outcome in the study was each student's own rating of their mental state, not a clinical diagnosis.
- The data come from one survey of undergraduate students in Bangladesh; results may not generalise.
- Some questions rely on recalling the last 3–6 months.
- The app shows patterns, not causes, and does not predict the future.

## Developers

**Nafis Bin Amir** and **Kamruzzaman**, Department of CSE, Daffodil International University
Supervisor: Dr. Md. Abbas Ali Khan, Assistant Professor, Department of CSE, Daffodil International University

PHQ-9: developed by Drs. Robert L. Spitzer, Janet B.W. Williams, Kurt Kroenke and colleagues, with an educational grant from Pfizer Inc. No permission required to reproduce, translate, display or distribute.
