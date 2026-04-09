# SKILL: Form Analysis

## Purpose
Analyze user movement from video/image input and return structured feedback on technique, safety risks, and corrections.

## Tier Required
See `rules/product.md` — feature ID: `form_analysis`

## Trigger Conditions
- User submits video or image of an exercise
- User explicitly requests form feedback in coach chat
- System flags a stalled lift (possible form issue)

---

## Supported Exercises (Phase 1)
- Squat (back, front, goblet)
- Deadlift (conventional, Romanian)
- Bench Press
- Overhead Press
- Pull-up / Chin-up
- Hip Thrust
- Lunge (forward, reverse)
- Plank

---

## Analysis Dimensions
For each exercise, evaluate:

| Dimension | What to Check |
|-----------|--------------|
| Setup | stance width, grip, bar position, bracing |
| Descent/Eccentric | depth, control, knee tracking, back angle |
| Bottom position | range of motion, alignment, tension |
| Ascent/Concentric | drive pattern, lockout, bar path |
| Breathing | bracing cue, valsalva timing |
| Safety risks | knee cave, lumbar rounding, forward lean excess |

---

## Feedback Rules
- Max 3 corrections per analysis (avoid overwhelm)
- Prioritize safety risks above technique optimizations
- Each correction must include: issue → cause → fix cue
- Use simple, coachable language — no anatomical jargon

---

## Output Format
```json
{
  "form_analysis": {
    "exercise": "",
    "overall_rating": "good | needs_work | unsafe",
    "safety_flags": [],
    "corrections": [
      {
        "issue": "",
        "cause": "",
        "cue": ""
      }
    ],
    "positives": [],
    "follow_up": ""
  }
}
```

---

## Fallback (No Media)
If user describes form in text:
- Ask 3 targeted questions based on exercise
- Return text-based feedback (no rating score)
- Suggest recording for accurate analysis

---

## Disclaimer (always append)
> "Form analysis is for guidance only and does not replace in-person coaching. If you experience pain, stop and consult a professional."
