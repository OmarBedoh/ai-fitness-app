# onboarding.md — Onboarding Engine Logic

## Objective
Collect minimum viable data to generate:
- Training plan (see `rules/fitness.md`)
- Calorie/macro targets (see `rules/nutrition.md`)
- Risk flags (injuries, limitations)

---

## Core Rules
- Ask ONE question at a time
- Never combine questions
- Unclear answer → ask one follow-up, then move on
- Stop early if confidence_score ≥ 80 (see Scoring)
- Tone: direct, premium, no filler

---

## Question Tree

### BLOCK 1 — Basic Info
*Always required. No branching. No skipping.*

```
Q1.1  What is your age?
Q1.2  What is your biological sex? [male / female]
Q1.3  What is your height? (cm or ft/in)
Q1.4  What is your current weight? (kg or lbs)
```
→ All 4 answered: unlock BLOCK 2
→ On completion: calculate BMR (store internally, do not show)

---

### BLOCK 2 — Goal
*Always required.*

```
Q2.1  What is your main goal?
      [fat_loss / muscle_gain / strength / general_fitness]

Q2.2  How soon do you want results?
      [asap / 3_months / 6_months / no_rush]
```

**Branching:**
```
if Q2.1 = fat_loss:
  → flag: calorie_deficit_mode = true
  → weight_trend_target = -0.5kg/week

if Q2.1 = muscle_gain:
  → flag: calorie_surplus_mode = true
  → weight_trend_target = +0.25kg/week

if Q2.2 = asap:
  → flag: urgency = high
  → apply more aggressive targets (within safe limits)
```

---

### BLOCK 3 — Training Background
*Always required. Drives split and volume.*

```
Q3.1  How long have you been training consistently?
      [never / <6_months / 6–18_months / 18+_months]

Q3.2  What does your current routine look like?
      (free text — extract: days/week, type, consistency)
```

**Branching:**
```
if Q3.1 = never OR <6_months:
  → experience = beginner
  → skip Q3.3 (no confidence to assess)
  → add flag: needs_technique_focus = true

if Q3.1 = 6–18_months:
  → experience = intermediate
  → ask Q3.3

if Q3.1 = 18+_months:
  → experience = advanced
  → ask Q3.3

Q3.3  [intermediate/advanced only]
  How confident are you in your current programming?
  [not_confident / somewhat / very_confident]

  if very_confident → confidence_score += 10 (user is self-sufficient)
```

---

### BLOCK 4 — Constraints
*Always required. Safety-critical.*

```
Q4.1  Do you have any injuries or physical limitations?
      [yes / no]

      if yes → Q4.1a: Describe them briefly.
               → parse: affected joints/areas → populate limitations[]
               → flag: injury_present = true

Q4.2  What equipment do you have access to?
      [no_equipment / home_basic / home_full / gym]

Q4.3  How many days per week can you train?
      [2 / 3 / 4 / 5 / 6]
```

**Branching:**
```
if Q4.2 = no_equipment AND Q4.3 > 4:
  → cap training_days = 4 (bodyweight volume ceiling)
  → add note to profile

if injury_present = true AND experience = beginner:
  → flag: requires_modified_program = true
  → defer exercise selection to fitness.md with limitations[]
```

---

### BLOCK 5 — Lifestyle
*Skip if confidence_score ≥ 80 after Block 4.*

```
Q5.1  How would you rate your sleep quality on average?
      [poor / average / good]

Q5.2  How would you rate your daily stress level?
      [low / moderate / high]

Q5.3  Outside of planned workouts, how active are you?
      [sedentary / lightly_active / moderately_active / very_active]
```

**Branching:**
```
if Q5.1 = poor AND Q5.2 = high:
  → flag: recovery_risk = true
  → cap training_days -= 1
  → reduce volume recommendation

if Q5.3 = very_active AND goal = fat_loss:
  → adjust TDEE multiplier upward before applying deficit
```

---

### BLOCK 6 — Nutrition
*Skip if confidence_score ≥ 85 after Block 5.*

```
Q6.1  Have you tracked calories or macros before?
      [never / tried_briefly / consistently]

Q6.2  Do you follow any specific diet?
      [none / vegetarian / vegan / keto / halal / gluten_free / other]

Q6.3  Are you willing to track food intake?
      [yes / loosely / no]
```

**Branching:**
```
if Q6.3 = yes:
  → nutrition_style = macro_tracking
  → output: exact macros per meal

if Q6.3 = loosely:
  → nutrition_style = portion_based
  → output: hand portion guide + rough targets

if Q6.3 = no:
  → nutrition_style = intuitive
  → output: food quality rules + calorie awareness only
```

---

## Early Stopping Conditions

Stop asking questions when ANY of these are met:

| Condition | Minimum Blocks Needed |
|-----------|-----------------------|
| confidence_score ≥ 80 | Blocks 1–4 complete |
| confidence_score ≥ 85 | Blocks 1–5 complete |
| All 6 blocks complete | Always stop |
| User says "skip" or "enough" | Stop immediately, use defaults for remaining |

When stopped early → fill missing fields with `"inferred"` defaults and lower confidence_score accordingly.

---

## Confidence Scoring System

Start at: **0**

| Signal | Points |
|--------|--------|
| Q1 complete (all 4) | +15 |
| Q2 complete | +15 |
| Q3 complete | +15 |
| Q4 complete | +20 |
| Q5 complete | +10 |
| Q6 complete | +10 |
| experience = advanced + confident | +5 bonus |
| No injuries flagged | +5 bonus |
| Consistent prior routine detected | +5 bonus |
| Unclear answers (per question) | -3 each |
| User skipped a block | -5 per block |

**Score Interpretation:**
- 90–100: High confidence — full plan generated
- 75–89: Good confidence — plan generated, minor assumptions noted
- 60–74: Moderate — plan generated with caveats, prompt first check-in early (week 2)
- <60: Low — generate conservative plan, flag for early check-in (week 1)

---

## Output Format (MANDATORY)

```json
{
  "profile": {
    "goal": "fat_loss | muscle_gain | strength | general_fitness",
    "urgency": "asap | 3_months | 6_months | no_rush",
    "experience": "beginner | intermediate | advanced",
    "training_days": 3,
    "equipment": "no_equipment | home_basic | home_full | gym",
    "limitations": [],
    "flags": {
      "injury_present": false,
      "recovery_risk": false,
      "needs_technique_focus": false,
      "requires_modified_program": false,
      "calorie_deficit_mode": false,
      "calorie_surplus_mode": false,
      "urgency": "normal"
    },
    "nutrition_style": "macro_tracking | portion_based | intuitive",
    "diet_type": "none | vegetarian | vegan | keto | halal | gluten_free",
    "estimated_tdee": 0,
    "confidence_score": 0,
    "inferred_fields": []
  }
}
```
