"""PHQ-9 (Kroenke, Spitzer & Williams, 2001). Standard wording and scoring; kept separate from the thesis models.
Developed by Drs. Robert L. Spitzer, Janet B.W. Williams, Kurt Kroenke and colleagues, with an educational grant from
Pfizer Inc. No permission required to reproduce, translate, display or distribute."""

STEM = "Over the last 2 weeks, how often have you been bothered by any of the following problems?"
OPTIONS = ["Not at all", "Several days", "More than half the days", "Nearly every day"]  # 0-3 points
ITEMS = [
    "Little interest or pleasure in doing things",
    "Feeling down, depressed, or hopeless",
    "Trouble falling or staying asleep, or sleeping too much",
    "Feeling tired or having little energy",
    "Poor appetite or overeating",
    "Feeling bad about yourself — or that you are a failure or have let yourself or your family down",
    "Trouble concentrating on things, such as reading the newspaper or watching television",
    "Moving or speaking so slowly that other people could have noticed? Or the opposite — being so fidgety or restless that you have been moving around a lot more than usual",
    "Thoughts that you would be better off dead or of hurting yourself in some way",
]
SHORT = ["Little interest or pleasure", "Feeling down or hopeless", "Sleep problems", "Tired, little energy", "Appetite changes",
         "Feeling bad about yourself", "Trouble concentrating", "Moving slowly or restless", "Thoughts of self-harm"]
DIFFICULTY_Q = ("If you checked off any problems, how difficult have these problems made it for you to do your work, "
                "take care of things at home, or get along with other people?")
DIFFICULTY = ["Not difficult at all", "Somewhat difficult", "Very difficult", "Extremely difficult"]
CREDIT = ("PHQ-9: developed by Drs. Robert L. Spitzer, Janet B.W. Williams, Kurt Kroenke and colleagues, with an educational "
          "grant from Pfizer Inc. No permission required to reproduce, translate, display or distribute.")
BANDS = [(0, 4, "Minimal"), (5, 9, "Mild"), (10, 14, "Moderate"), (15, 19, "Moderately severe"), (20, 27, "Severe")]
CUTOFF = 10  # standard screening cut-off for further assessment
# PHQ items mapped to the app's life areas, used to build the 7-day plan
ITEM_AREA = ["mood", "mood", "sleep", "function", "function", "mood", "function", "function", None]


def score(items):
    pts = [OPTIONS.index(x) for x in items]
    total = sum(pts)
    band = next(b for lo, hi, b in BANDS if lo <= total <= hi)
    item9 = pts[8] > 0
    support = total >= CUTOFF or item9
    areas = {}
    for p, a in zip(pts, ITEM_AREA):
        if a:
            areas[a] = areas.get(a, 0) + p
    return {"total": total, "band": band, "points": pts, "item9": item9, "support": support, "areas": areas}
