# SKILL: Check-In

## Purpose
Collect weekly check-in data, run the progression decision tree, and output
plan adjustments with a version write if any fields changed.

## Tier Required
See `rules/product.md` — feature ID: `check_in`

```text
if tier = free:
  block with upgrade prompt per rules/product.md → Upgrade Prompt Rules
  do NOT collect any data
```

---

## Step 1 — Collect Check-In Data

Ask ONE question at a time. Same rule as `rules/onboarding.md` → Core Rules.
Unclear answer → one follow-up, then move on with last valid value or null.

### Question Sequence (strict order, no skipping)

```text
Q1  What is your weight today? (kg or lbs)
    → convert to kg per rules/nutrition.md → Unit Normalization
    → validate: 30–300 kg

Q2  Energy level this week — rate 1 to 10.
    (1 = exhausted, 10 = optimal)

Q3  Sleep quality this week — rate 1 to 10.
    (1 = very poor, 10 = excellent)

Q4  Stress level this week — rate 1 to 10.
    (1 = none, 10 = extreme)

Q5  Muscle soreness this week — rate 1 to 10.
    (1 = none, 10 = severe)

Q6  Motivation this week — rate 1 to 10.
    (1 = none, 10 = high)

Q7  What percentage of your planned sessions did you complete?
    (e.g. "3 of 4" or "75%" — normalise to float 0.0–1.0)

Q8  Any new pain or injury this week?
    [yes / no]
    if yes → Q8a: Describe it briefly.
             → update profile.limitations[] if new
             → set flags.injury_present = true
```

### Null Handling

```text
if user skips or cannot answer a question:
  record value as null
  do NOT re-ask — proceed to next question
  null fields are excluded from decision tree comparisons
```

---

## Step 2 — Run Decision Tree

Full logic: `rules/progression.md` → Progression Decision Tree

Pass collected values directly:

```text
inputs:
  weight_kg         → weight trend analysis
  energy, soreness  → fatigue management
  motivation        → variation trigger
  stress            → deload signal
  completion_rate   → workout performance
```

Do NOT reproduce the decision tree here — execute it by reference.

---

## Step 3 — Apply Adjustment Rules

### Priority Order (max 2 adjustments per check-in)

```text
1. calories        (highest priority)
2. training_days / volume
3. intensity / RPE
```

If the decision tree produces more than 2 adjustments:
- apply the top 2 by priority
- discard the rest
- note discarded adjustments in `coach_note` if relevant

### Deload Rule

```text
if deload triggered (per rules/progression.md → Deload Protocol):
  set flags.recovery_risk = true  (if not already)
  set adjustments.deload_triggered = true
  do NOT change exercises — volume and intensity only
  count deload as 1 adjustment
```

### Injury Rule

```text
if Q8 = yes:
  update profile.limitations[] with new entry
  set flags.injury_present = true
  these updates do NOT count toward the 2-adjustment cap
  (they are safety writes, not plan changes)
```

---

## Step 4 — Write Version Record

Execute version write protocol: `rules/progression.md` → Version Write Protocol

```text
if adjustments is empty AND no flag changes:
  skip — do NOT bump plan_version

if any plan field changed:
  plan_version += 1
  last_updated = now
  append to change_log (trigger: "check_in", check_in_week: N)
```

---

## Step 5 — Generate coach_note

- Max 2 sentences
- Tone: `rules/branding.md` → Coach AI Persona
- Lead with the data signal, end with the action

### Templates

```text
Deload:
  "Energy at [X]/10 and soreness at [Y]/10 signals accumulated fatigue.
   Deload week applied — volume reduced 40%, intensity down one RPE."

Calorie adjustment:
  "[No loss / X kg lost] over [N] weeks. Calories adjusted to [new target] kcal."

Volume reduction:
  "Completion rate at [X]% this week. Sessions reduced to [N] days starting next cycle."

No change:
  "Solid week — all markers on track. No adjustments needed."
```

---

## Output

Shape defined in `rules/progression.md` → Output Format (per check-in).

Extended with profile mutations:

```json
{
  "check_in": {
    "week":            0,
    "weight_kg":       0.0,
    "scores": {
      "energy":        0,
      "sleep":         0,
      "stress":        0,
      "soreness":      0,
      "motivation":    0
    },
    "completion_rate": 0.0,
    "adjustments": {
      "calories":          0,
      "volume":            "",
      "intensity":         "",
      "deload_triggered":  false
    },
    "coach_note":      ""
  },
  "profile_updates": {
    "plan_version":      0,
    "last_updated":      "ISO-8601",
    "target_calories":   0,
    "training_days":     0,
    "flags":             {},
    "limitations":       []
  }
}
```

`profile_updates` contains only fields that changed. Omit unchanged fields.

---

## Execution Order (strict)

```text
1. Gate check        → block free tier
2. Collect Q1–Q8     → one at a time
3. Run decision tree → rules/progression.md
4. Apply top 2 adjustments by priority
5. Handle deload + injury flags (outside cap)
6. Write version record (if changes exist)
7. Generate coach_note
8. Return output
```
