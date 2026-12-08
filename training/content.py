"""Text content: labels, life areas, support contacts, the 7-day plan library and the chatbot's knowledge."""
import re
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

SHORT = {"C3": "Gender", "S1": "Platforms you use", "S2": "Daily time on social media", "S3": "How often you post or comment",
         "S4": "Tone of your comments", "B1": "Trouble sleeping", "B2": "Withdrawing from others",
         "B3": "Changes in eating, focus or weight", "B4": "Whether a specific event triggered this",
         "E1": "Feeling sad, empty or hopeless", "E2": "Feeling worthless or blaming yourself",
         "E3": "Negative thoughts in your posts", "T1": "Change in your mood", "T2": "Change in your social-media use",
         "T3": "What has worsened recently", "T4": "How long this has lasted"}

AREAS = {
    "sleep": {"name": "Sleep", "icon": "🌙", "desc": "Trouble sleeping, sleep getting worse or sleeping much more"},
    "social": {"name": "Social life", "icon": "🤝", "desc": "Withdrawing from others, socialising less, enjoying company less"},
    "mood": {"name": "Mood and feelings", "icon": "💭", "desc": "Sadness, self-blame and how your mood has changed"},
    "media": {"name": "Social media", "icon": "📱", "desc": "Time online, posting, comment tone, negative posts, changes in use"},
    "function": {"name": "Daily functioning", "icon": "⚡", "desc": "Changes in eating, focus, thinking speed and weight"},
    "duration": {"name": "Duration and triggers", "icon": "⏳", "desc": "How long this has lasted and whether an event triggered it"},
}

CHECKED_ON = "8 December 2026"
HELPLINES = [
    {"tag": "Emergency, 24 hours", "name": "National Emergency Service", "phones": [["999", "999"]],
     "text": "Police, fire service and ambulance. Call if you or someone else is in immediate danger.",
     "source": "https://www.gov.uk/government/publications/bangladesh-mental-health-support-abroad/mental-health-support-for-british-nationals-in-bangladesh"},
    {"tag": "Emotional support helpline", "name": "Kaan Pete Roi", "phones": [["09612-119911", "+8809612119911"]],
     "text": "Free, confidential listening and suicide-prevention support from trained volunteers. Every day, 3 PM to 3 AM, including holidays.",
     "source": "https://kaanpeteroi.org/helpline-service/"},
    {"tag": "Government hospital", "name": "National Institute of Mental Health and Hospital (NIMH)",
     "phones": [["02-223374409", "+880223374409"], ["01340-337733", "+8801340337733"]],
     "text": "Sher-e-Bangla Nagar, Dhaka-1207. Psychiatrists and psychologists; outpatient, inpatient and emergency care. Email nimhr@hospi.dghs.gov.bd",
     "source": "https://nimh.gov.bd/english"},
    {"tag": "For DIU students, free", "name": "DIU Office of Students' Affairs: psychologists",
     "phones": [["01847-140065", "+8801847140065"], ["01769-191550", "+8801769191550"], ["01779-532144", "+8801779532144"]],
     "text": "Confidential counselling for Daffodil International University students.",
     "link": ["Book an appointment", "https://studentsaffairs.daffodilvarsity.edu.bd/make-an-appointment"],
     "source": "https://studentsaffairs.daffodilvarsity.edu.bd/meet-the-psychologist"},
]

# ------------------------------------------------------------------ 7-day plan
# General wellbeing steps (sleep hygiene, behavioural activation, social contact, mindful phone use).
# They are self-help suggestions, not treatment.
TASKS = {
    "sleep": ["Get up at the same time today, even if you slept badly.",
              "Put your phone away 30 minutes before bed. Read, stretch or listen to calm audio instead.",
              "Get 10 minutes of daylight within an hour of waking up.",
              "No tea, coffee or energy drinks after 4 PM today.",
              "If you can't sleep after 20 minutes, get up and do something calm in dim light, then try again.",
              "Keep naps under 30 minutes and before 4 PM.",
              "Write tomorrow's worries on paper before bed, so your mind can let them go."],
    "social": ["Send a short message to one friend you haven't talked to in a while.",
               "Eat one meal with someone today: family, a roommate or a classmate.",
               "Say yes to one small social plan this week, even for 20 minutes.",
               "Call (not text) someone you trust for 5 minutes.",
               "Sit with classmates before or after one class today.",
               "Do one kind thing for someone: help, share notes or say thanks.",
               "Plan a walk or tea with a friend for the weekend."],
    "mood": ["Write down 3 small things that went okay today.",
             "Do one activity you used to enjoy, for 15 minutes, even if you don't feel like it.",
             "Take a 10-minute walk outside.",
             "When a harsh thought about yourself comes, ask: what would I say to a friend who thought this?",
             "Name how you feel in one word, three times today. Naming feelings makes them easier to handle.",
             "Listen to music that calms you, or try 5 slow breaths: in for 4, out for 6.",
             "Look back at the week: which day felt a little better, and what was different?"],
    "media": ["Set a daily time limit for your most-used app in your phone settings.",
              "Mute or unfollow 3 accounts that leave you feeling worse.",
              "Keep your phone out of reach for the first 30 minutes after you wake up.",
              "Have one meal today with no phone at the table.",
              "Before you open an app, ask yourself: what am I looking for right now?",
              "Turn off non-essential notifications.",
              "Spend 30 minutes offline on a hobby: a game, a sport, drawing, cooking or reading."],
    "function": ["Eat three regular meals today, even small ones.",
                 "Split one task into 25-minute blocks with a 5-minute break between them.",
                 "Write a short to-do list of only 3 things for today.",
                 "Drink a glass of water first thing in the morning and keep a bottle with you.",
                 "Do your hardest task at the time of day you feel most alert.",
                 "Tidy one small space, like your desk or bag.",
                 "Move your body for 20 minutes: walking, cycling, sport or stretching."],
    "duration": ["If you've felt this way for more than 2 weeks, plan to talk to a counsellor or doctor.",
                 "Tell one person you trust how the last few weeks have been for you.",
                 "Write down when this started and what was happening then. It helps when you talk to a professional.",
                 "Save a helpline number in your phone, just in case.",
                 "Notice one thing that made a hard day slightly easier, and repeat it.",
                 "Be patient with yourself. Recovery is not a straight line.",
                 "Check in again with this app in 2 weeks to see how things have changed."],
}
SUPPORT_TASK = "Contact a counsellor, a psychologist or Kaan Pete Roi (09612-119911) this week. Asking for help early is a strength."


def make_plan(areas: dict, support: bool):
    ranked = sorted(areas.items(), key=lambda kv: -kv[1])
    focus = [a for a, v in ranked if v > 0.5][:3]  # areas that raised the score by more than half a point
    if not focus:
        focus = ["mood", "sleep", "social"]  # general wellbeing if nothing raised the score
    while len(focus) < 3:
        for a in ("mood", "sleep", "social", "media"):
            if a not in focus:
                focus.append(a)
                break
    days = []
    for d in range(7):
        tasks = [{"area": a, "text": TASKS[a][d]} for a in focus]
        if support and d == 0:
            tasks.insert(0, {"area": "support", "text": SUPPORT_TASK})
        days.append({"day": d + 1, "tasks": tasks})
    return {"focus": focus, "days": days}


# ------------------------------------------------------------------ chatbot
CRISIS_PATTERNS = [r"suicid", r"kill (my ?self|me)", r"end (my|it all|my life)", r"want to die", r"don'?t want to (live|be alive)",
                   r"self[- ]?harm", r"hurt(ing)? my ?self", r"cut(ting)? my ?self", r"no reason to live", r"better off dead",
                   r"আত্মহত্যা", r"মরে যেতে", r"বাঁচতে চাই না", r"নিজেকে শেষ"]


def is_crisis(text: str) -> bool:
    t = text.lower()
    return any(re.search(p, t) for p in CRISIS_PATTERNS)


CRISIS_REPLY = ("I'm really glad you told me. You don't have to go through this alone. Please reach out to someone right now:\n\n"
                "• **Kaan Pete Roi**: 09612-119911 (every day, 3 PM to 3 AM). Free and confidential.\n"
                "• **Emergency**: 999, if you are in danger or might act on these thoughts.\n"
                "• **National Institute of Mental Health**, Dhaka: 02-223374409.\n\n"
                "If you can, tell a friend or family member nearby how you are feeling, and stay with them.")

FAQ = [
    (["what is this app", "what does it do", "how does it work", "about the app"],
     "This app asks the 16 questions from a thesis survey at Daffodil International University and estimates whether your answers look more like students with lower or elevated distress. It shows the reasons, a 7-day wellbeing plan and support contacts. It is a research screening tool, not a diagnosis."),
    (["is this a diagnosis", "do i have depression", "am i depressed", "diagnose"],
     "No. This app cannot diagnose depression. Only a qualified doctor or psychologist can do that. The result only says whether your answers are similar to students in the study who rated themselves as struggling. If you are worried, talking to a professional is the best next step."),
    (["how accurate", "accuracy", "can it be wrong", "reliable", "trust the result"],
     "On 260 students the model had never seen, it was right 83.1% of the time (ROC-AUC 86.1%). With the screening threshold of 41, it found 72.4% of students with elevated distress. So it can be wrong in both directions. Use it as a prompt to reflect, not as a final answer."),
    (["which model", "random forest", "what model", "machine learning", "algorithm"],
     "The main model is a tuned Random Forest: 500 decision trees that vote together. It was chosen from 18 models by repeated 5-fold cross-validation on 1,040 training responses. The 'Compare models' page shows the five best models scoring your answers."),
    (["threshold", "41", "screening score", "what does my score mean", "score mean"],
     "Your score is the model's estimated chance, out of 100, that your answers belong to the elevated-distress group. From 41 upward the app says 'You may need some support'. The threshold is lower than 50 so that fewer people who are struggling are missed."),
    (["shap", "explain", "why did i get", "reasons", "what shaped", "why this result"],
     "The reasons come from SHAP, a method that splits the score between your answers. The model starts at the study average (about 44) and each answer moves the score up or down. The 'Why' page shows these moves, and the 'What if?' tool lets you change one answer to see its effect."),
    (["what if", "change an answer", "simulate"],
     "On the 'Why' page, pick a question in the 'What if?' tool. The app re-scores your answers with each possible option for that question, keeping everything else the same. It shows how the model reacts. It does not mean that changing one habit will change how you feel."),
    (["temporal", "behaviour only", "34 features", "without mood"],
     "The behaviour-only view uses the thesis's second model. It has 34 features on behaviour, social-media use and recalled change, without the sadness and self-blame questions (E1 to E3). It reached 75.8% accuracy, which shows that behaviour alone carries much of the signal."),
    (["data", "privacy", "stored", "save my answers", "anonymous", "personal information"],
     "The app never asks for your name, email or phone number, and it does not store your IP address. If you ticked the box, your answers and result are saved anonymously for research. Your journey history and plan ticks are saved only in your own browser, and you can delete them on the Journey page."),
    (["dataset", "how many students", "survey", "who took part", "sample"],
     "The study surveyed 1,300 undergraduate students who actively use social media, between June and November 2026. 722 were in the lower-distress group and 578 in the elevated-distress group, based on their own rating of their mental state."),
    (["sleep", "can't sleep", "insomnia", "sleep better"],
     "Some steps that help many people: wake up at the same time every day, get daylight in the morning, avoid caffeine after 4 PM, and put the phone away 30 minutes before bed. If you can't sleep after 20 minutes, get up and do something calm, then try again. If poor sleep lasts for weeks, talk to a doctor."),
    (["social media", "screen time", "phone", "facebook", "tiktok", "addicted"],
     "Try a daily time limit in your phone settings, mute accounts that make you feel worse, and keep the phone out of the bedroom. In the study, the comment tone and changes in use mattered more than which platform people used."),
    (["lonely", "alone", "no friends", "isolated"],
     "Feeling lonely is common among students, and it is hard. Small steps help: message one person, eat a meal with someone, or join one club activity. If loneliness weighs on you, Kaan Pete Roi (09612-119911) offers free, confidential listening from 3 PM to 3 AM."),
    (["stress", "exam", "pressure", "study", "academic"],
     "Exam pressure is a common trigger. Break study into 25-minute blocks with short breaks, keep regular meals and sleep, and talk to your teachers early if you fall behind. DIU students can book a free session with a university psychologist."),
    (["help", "counsellor", "psychologist", "doctor", "where can i get help", "hospital", "contact", "number"],
     "You can contact: Kaan Pete Roi on 09612-119911 (every day, 3 PM to 3 AM), the National Institute of Mental Health in Dhaka on 02-223374409, or, for DIU students, the Students' Affairs psychologists (01847-140065). In an emergency, call 999. The full list is on the 'Get help' page."),
    (["feel better", "what can i do", "improve", "tips", "plan", "roadmap"],
     "Open 'My plan' for a 7-day plan built from the areas that raised your score. It has 3 to 4 small tasks a day. Tick them off and check in again in about 2 weeks to see your trend on the Journey page."),
    (["avatar", "character", "moni"],
     "Itnan, the character on your result page, reflects your answers. Its eyes show sleep, its face shows mood, the friends around it show social life and the phone shows social-media use. It changes when you check in again."),
    (["journey", "history", "timeline", "track", "progress"],
     "Each time you check in, your score and life-area map are saved on this device only. The Journey page shows them as a timeline, with an optional note for each check-in. Nothing from the journey is sent to our server."),
    (["phq", "phq-9", "phq9", "patient health questionnaire", "clinical questionnaire"],
     "The PHQ-9 is a 9-question depression screening questionnaire used by doctors worldwide. Each answer scores 0 to 3, for a total of 0 to 27: 0-4 minimal, 5-9 mild, 10-14 moderate, 15-19 moderately severe, 20-27 severe. From 10 upward, or if question 9 is answered above 'Not at all', the app suggests support. It is scored separately from the thesis models."),
    (["which one should i take", "difference between", "both questionnaires", "thesis or phq"],
     "The thesis check (16 questions) looks at social media, behaviour and recent changes, and gives a machine-learning result with explanations. The PHQ-9 (9 questions) is the clinical standard for depression symptoms. Doing both gives you two views, and if you agreed to save answers, it helps validate the study's model."),
    (["who made", "thesis", "author", "university"],
     "The app is based on the undergraduate thesis 'A Social Media Behavioural Survey: Classification of Self-Reported Depression Using Retrospective-Temporal Behaviour', Department of CSE, Daffodil International University."),
]
_docs = [" ".join(k) + " " + a for k, a in FAQ]
_vec = TfidfVectorizer(ngram_range=(1, 2), stop_words="english").fit(_docs)
_M = _vec.transform(_docs)


def faq_answer(q: str, result: dict | None):
    ql = q.lower()
    if result and any(w in ql for w in ("my result", "my score", "why", "reason", "what shaped")):
        top = ", ".join(result.get("top_up", [])[:3]) or "none of your answers in particular"
        return (f"Your score was {result.get('score')} out of 100, so the result was \"{result.get('label')}\". "
                f"The answers that raised it most were: {top}. The 'Why' page shows each answer's effect, and the 'What if?' tool lets you test changes.")
    sims = cosine_similarity(_vec.transform([q]), _M)[0]
    i = int(sims.argmax())
    if sims[i] < 0.08:
        return ("I can answer questions about this app, your result, the study, sleep, social media, stress and where to get help in Bangladesh. "
                "Could you ask in a different way? If you are struggling right now, Kaan Pete Roi (09612-119911) is there to listen.")
    return FAQ[i][1]


def chat_system_prompt(result):
    r = ""
    if result:
        r = (f"\nThe user's latest result: score {result.get('score')}/100 (threshold 41), \"{result.get('label')}\". "
             f"Answers that raised the score most: {', '.join(result.get('top_up', [])[:4])}. "
             f"Answers that lowered it most: {', '.join(result.get('top_down', [])[:3])}.")
    return ("You are Itnan, a warm, brief assistant inside 'Mood Self-Check', a research screening app from an undergraduate thesis at "
            "Daffodil International University (1,300 students; tuned Random Forest, 83.1% test accuracy, screening threshold 41; SHAP explanations). "
            "Rules: never diagnose, never say the user has or does not have depression; remind them the app is not a diagnosis when relevant. "
            "Give practical, general wellbeing advice (sleep, activity, social contact, phone use, study stress) in short plain sentences, at most 120 words. "
            "Do not give medication advice. Encourage professional help when someone is struggling. Bangladesh support: Kaan Pete Roi 09612-119911 "
            "(daily 3 PM-3 AM), emergency 999, National Institute of Mental Health Dhaka 02-223374409, DIU students' psychologists 01847-140065. "
            "If the user mentions self-harm or suicide, respond with care and give these contacts first. Answer in the user's language (English or Bangla)." + r)
