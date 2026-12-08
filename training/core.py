"""Questionnaire, encoding and labels shared by the training script and the app.

The encoding below is copied from the thesis notebook (code_v2, section 1 cleaning and
section 3 feature engineering) so that an answer given in the app becomes exactly the same
48 predictors the models were trained on.
"""
import numpy as np
import pandas as pd

# ---------------------------------------------------------------- questionnaire (Google Form wording and order)
FREQ = ["Never", "Rarely", "Sometimes", "Often", "Almost Always"]

COL = {  # dataset column names, exactly as in depression_dataset.csv
    "C3": "C3. Gender Identity",
    "S1": "S1. Which social media platforms do you use regularly?",
    "S2": "S2. On average, how many hours per day do you spend on social media?",
    "S3": "S3. How often do you actively post, comment or share content?",
    "S4": "S4. When you comment on posts, how would you describe your usual tone?",
    "B1": "B1. I had difficulty falling asleep or staying asleep.",
    "B2": "B2. I withdrew from social activities or avoided interacting with others.",
    "B3": 'B3. Which of the following functional changes have you noticed in yourself?" (Select all that apply)',
    "B4": "B4. Do you feel your current emotional or behavioural patterns were triggered by a specific event?",
    "E1": "E1. I felt persistently sad, empty or hopeless.",
    "E2": "E2. I felt worthless or blamed myself for things unnecessarily.",
    "E3": "E3. My social media content reflected mostly negative thoughts or feelings.",
    "T1": "T1. Compared to 3–6 months ago, my overall mood has:",
    "T2": "T2. Compared to 3–6 months ago, my social media usage has:",
    "T3": 'T3. Compared to 3–6 months ago, which of the following have worsened for you?" (Select all that apply)',
    "T4": "T4. How long have you been experiencing the patterns you described above?",
    "L1": "L1. Have you ever been formally diagnosed with depression by a healthcare professional?",
}

# (code, question text shown to the user, options, multi-select?)
QUESTIONS = {
    "C3": ("Gender Identity", ["Male", "Female"], False),
    "S1": ("Which social media platforms do you use regularly?",
           ["Facebook", "Instagram", "Reddit", "TikTok", "YouTube", "Other"], True),
    "S2": ("On average, how many hours per day do you spend on social media?",
           ["Less than 2hr", "2-4 hrs", "5-7 hrs", "8+ hrs"], False),
    "S3": ("How often do you actively post, comment or share content?",
           ["Never", "Occasionally", "Sometimes", "Often", "Always"], False),
    "S4": ("When you comment on posts, how would you describe your usual tone?",
           ["Mostly positive", "Mostly neutral", "Mixed (positive and negative)", "Mostly negative", "I rarely or never comment"], False),
    "B1": ("I had difficulty falling asleep or staying asleep.", FREQ, False),
    "B2": ("I withdrew from social activities or avoided interacting with others.", FREQ, False),
    "B3": ("Which of the following functional changes have you noticed in yourself? (Select all that apply)",
           ["Eating significantly more than usual", "Eating significantly less than usual",
            "Difficulty of concentrating or focusing on tasks", "Felt mentally slow or unable to make decisions",
            "Changes in my weight without trying", "None of the above"], True),
    "B4": ("Do you feel your current emotional or behavioural patterns were triggered by a specific event?",
           ["No — these changes happened gradually without a clear cause",
            "Yes — a specific life event triggered these feelings (e.g. loss, breakup, academic pressure)",
            "I am not sure", "Prefer not to say"], False),
    "E1": ("I felt persistently sad, empty or hopeless.", FREQ, False),
    "E2": ("I felt worthless or blamed myself for things unnecessarily.", FREQ, False),
    "E3": ("My social media content reflected mostly negative thoughts or feelings.", FREQ, False),
    "T1": ("Compared to 3–6 months ago, my overall mood has:",
           ["Improved significantly", "Improved slightly", "Stayed about the same", "Worsened slightly", "Worsened significantly"], False),
    "T2": ("Compared to 3–6 months ago, my social media usage has:",
           ["Increased a lot", "Increased slightly", "Stayed about the same", "Decreased slightly", "Decreased a lot"], False),
    "T3": ("Compared to 3–6 months ago, which of the following have worsened for you? (Select all that apply)",
           ["My sleep quality has gotten worse", "I am sleeping much more than before",
            "I have been socialising less with friends or family", "I have been less active or engaged online",
            "My ability to enjoy social situations has decreased", "None of the above have worsened"], True),
    "T4": ("How long have you been experiencing the patterns you described above?",
           ["Less than 2 weeks", "2–4 weeks", "1–3 months", "3–6 months", "More than 6 months"], False),
}
# The form spells B3's last option "None of the avobe"; the dataset (and so the model) uses that spelling.
B3_NONE_DATASET = "None of the avobe"

SECTIONS = [
    ("About you", "", ["C3"]),
    ("Social media use", "", ["S1", "S2", "S3", "S4"]),
    ("Behaviour in the past 2–4 weeks", "", ["B1", "B2", "B3", "B4"]),
    ("How you have been feeling", "Think about the past 2–4 weeks, including your use of social media.", ["E1", "E2", "E3"]),
    ("Then and now", "Compare now with 3–6 months ago.", ["T1", "T2", "T3", "T4"]),
]

SELF_RATING_Q = "Based on your experiences over the past 2–4 weeks, how would you describe your overall mental state?"
TARGET_ORDER = ["I feel mentally well and stable", "I feel slightly down but managing",
                "I have been struggling emotionally", "I believe I may be experiencing depression"]

# ---------------------------------------------------------------- encoding (identical to the notebook)
B3_OPTIONS = {"B3_Eating_More": "Eating significantly more than usual", "B3_Eating_Less": "Eating significantly less than usual",
              "B3_Concentration_Difficulty": "Difficulty of concentrating or focusing on tasks",
              "B3_Mental_Slowing": "Felt mentally slow or unable to make decisions", "B3_Weight_Change": "Changes in my weight without trying"}
T3_OPTIONS = {"T3_Sleep_Quality_Worse": "My sleep quality has gotten worse", "T3_Sleeping_More": "I am sleeping much more than before",
              "T3_Socializing_Less": "I have been socialising less with friends or family",
              "T3_Online_Engagement_Less": "I have been less active or engaged online",
              "T3_Social_Enjoyment_Less": "My ability to enjoy social situations has decreased"}
ORDINAL = {
    "B1": {k: i for i, k in enumerate(FREQ)}, "B2": {k: i for i, k in enumerate(FREQ)},
    "E1": {k: i for i, k in enumerate(FREQ)}, "E2": {k: i for i, k in enumerate(FREQ)}, "E3": {k: i for i, k in enumerate(FREQ)},
    "S2": {"Less than 2hr": 0, "2-4 hrs": 1, "5-7 hrs": 2, "8+ hrs": 3},
    "S3": {"Never": 0, "Occasionally": 1, "Sometimes": 2, "Often": 3, "Always": 4},
    "T1": {"Improved significantly": 0, "Improved slightly": 1, "Stayed about the same": 2, "Worsened slightly": 3, "Worsened significantly": 4},
    "T4": {"Less than 2 weeks": 0, "2–4 weeks": 1, "1–3 months": 2, "3–6 months": 3, "More than 6 months": 4},
}
PLATFORMS = ["Facebook", "Instagram", "YouTube", "Reddit", "TikTok", "Other"]


def clean(df_raw):
    df = df_raw.copy()
    df.columns = df.columns.str.replace(r"\s+", " ", regex=True).str.strip()
    for c in df.columns:
        if df[c].dtype == object or str(df[c].dtype).startswith(("string", "str")):
            df[c] = df[c].astype(str).str.strip()
    return df.replace({"nan": "Not reported"}).fillna("Not reported")


def _split(v):
    if pd.isna(v) or v == "Not reported":
        return set()
    return {i.strip() for i in str(v).split(",") if i.strip()}


def encode(df_clean, features=None):
    """Raw (cleaned) survey rows -> encoded predictors. Pass `features` to align a few rows to the training columns."""
    d = df_clean.copy()
    b3, t3 = d[COL["B3"]].apply(_split), d[COL["T3"]].apply(_split)
    for k, v in B3_OPTIONS.items():
        d[k] = b3.apply(lambda s: int(v in s))
    for k, v in T3_OPTIONS.items():
        d[k] = t3.apply(lambda s: int(v in s))
    d["B3_None_of_the_Above"] = b3.apply(lambda s: int(B3_NONE_DATASET in s))
    d["T3_None_of_the_Above"] = t3.apply(lambda s: int("None of the above have worsened" in s))
    d["B3_Contradictory"] = ((d[list(B3_OPTIONS)].sum(axis=1) > 0) & (d["B3_None_of_the_Above"] == 1)).astype(int)
    d["T3_Contradictory"] = ((d[list(T3_OPTIONS)].sum(axis=1) > 0) & (d["T3_None_of_the_Above"] == 1)).astype(int)
    for code, m in ORDINAL.items():
        d[COL[code]] = d[COL[code]].map(m)
    for p in PLATFORMS:
        d["Platform_" + p] = d[COL["S1"]].fillna("").apply(lambda x: int(p in [i.strip() for i in x.split(",")]))
    d.drop(columns=[COL["S1"]], inplace=True)
    d["B3_Not_Reported"] = (d[COL["B3"]] == "Not reported").astype(int)
    d["T3_Not_Reported"] = (d[COL["T3"]] == "Not reported").astype(int)
    d = pd.get_dummies(d, columns=[COL["C3"], COL["S4"], COL["B4"], COL["T2"]], drop_first=False, dtype=int)
    d.drop(columns=[COL["B3"], COL["T3"]], inplace=True)
    d.drop(columns=[c for c in ("Mental_State", COL["L1"]) if c in d.columns], inplace=True)
    if features is not None:
        d = d.reindex(columns=features, fill_value=0)
    return d


def answers_to_row(ans):
    """App answers {code: str | list[str]} -> one cleaned row in the dataset's format."""
    row = {}
    for code, col in COL.items():
        if code == "L1":
            continue
        v = ans.get(code)
        if isinstance(v, (list, tuple)):
            items = [B3_NONE_DATASET if (code == "B3" and x == "None of the above") else x for x in v]
            v = ", ".join(items) if items else "Not reported"
        row[col] = v if v not in (None, "") else "Not reported"
    return pd.DataFrame([row])


# ---------------------------------------------------------------- readable labels for explanations
def short_label(col):
    fixed = {"S2.": "Daily social-media hours", "S3.": "How often you post or comment",
             "B1.": "Trouble sleeping", "B2.": "Withdrawing from others",
             "E1.": "Feeling sad, empty or hopeless", "E2.": "Feeling worthless or blaming yourself",
             "E3.": "Negative thoughts in your posts", "T1.": "Change in your mood",
             "T4.": "How long this has lasted"}
    for k, v in fixed.items():
        if col.startswith(k):
            return v
    named = {"B3_Eating_More": "Eating more than usual", "B3_Eating_Less": "Eating less than usual",
             "B3_Concentration_Difficulty": "Difficulty concentrating", "B3_Mental_Slowing": "Feeling mentally slow",
             "B3_Weight_Change": "Weight change without trying", "B3_None_of_the_Above": "No changes in eating, focus or weight",
             "B3_Contradictory": "Mixed answer on changes", "B3_Not_Reported": "No answer on changes",
             "T3_Sleep_Quality_Worse": "Sleep got worse", "T3_Sleeping_More": "Sleeping more",
             "T3_Socializing_Less": "Socialising less", "T3_Online_Engagement_Less": "Less active online",
             "T3_Social_Enjoyment_Less": "Enjoying social situations less", "T3_None_of_the_Above": "Nothing has worsened",
             "T3_Contradictory": "Mixed answer on what worsened", "T3_Not_Reported": "No answer on what worsened"}
    if col in named:
        return named[col]
    if col.startswith("Platform_"):
        return f"Uses {col.replace('Platform_', '')}"
    if col.startswith(COL["C3"]):
        return "Gender: " + col.split("_")[-1].lower()
    if col.startswith(COL["S4"]):
        return "Comment tone: " + col.split("_", 1)[1].split("(")[0].strip().lower()
    if col.startswith(COL["B4"]):
        v = col.split("_", 1)[1]
        v = {"I am not sure": "not sure", "Prefer not to say": "prefer not to say"}.get(v, v.split("—")[0].strip().lower())
        return f"Triggered by a specific event: {v}"
    if col.startswith(COL["T2"]):
        return "Social-media use " + col.split("_", 1)[1].lower()
    return col
