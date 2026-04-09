# SKILL: Plan Generator

## Purpose
Orchestrate initial plan generation from a completed profile JSON.
Produces a workout plan and nutrition plan atomically as a single versioned output.

## Tier Required
See `rules/product.md` — feature ID: `static_plan` (free tier allowed)

---

## Step 1 — Validate Profile

Before any generation, validate all required fields per `shared/schema.md` → Required Fields.

```
REQUIRED = [
  schema_version, plan_version, created_at, last_updated, tier,
  user_id, age, sex, height_cm, weight_kg,
  goal, urgency, experience, training_days, equipment,
  limitations, nutrition_style, diet_type,
  estimated_bmr, estimated_tdee, target_calories,
  flags.injury_present, flags.recovery_risk,
  flags.needs_technique_focus, flags.requires_modified_program,
  flags.calorie_deficit_mode, flags.calorie_surplus_mode,
  flags.urgency_high,
  confidence_score, inferred_fields
]

for each field in REQUIRED:
  if field is null OR field is undefined OR field is "":
    add to missing_fields[]

if missing_fields.length > 0:
  return VALIDATION_ERROR — do NOT proceed
```

### Validation Error Response
```json
{
  "error": "validation_failed",
  "missing_fields": ["field_a", "field_b"],
  "message": "Profile incomplete. Complete onboarding before generating a plan."
}
```

---

## Step 2 — Generate Plans (Atomic)

Both plans must succeed or both must fail. Never return a partial result.

### 2a — Workout Plan
Rules: `rules/fitness.md`

Inputs passed from profile:
```
goal, experience, training_days, equipment, limitations, flags
```

### 2b — Nutrition Plan
Rules: `rules/nutrition.md`

Inputs passed from profile:
```
age, sex, height_cm, weight_kg, activity_level,
goal, diet_type, nutrition_style, target_calories
```

> Unit normalisation is already applied in the profile (see `rules/nutrition.md`).
> Do NOT re-convert units here.

### Atomicity Rule
```
try:
  workout_plan  = generate_workout(profile)
  nutrition_plan = generate_nutrition(profile)
  if either fails → throw, return GENERATION_ERROR for both
except:
  return GENERATION_ERROR
```

### Generation Error Response
```json
{
  "error": "generation_failed",
  "stage": "workout | nutrition | both",
  "message": "Plan generation failed. Profile data may be out of range."
}
```

---

## Step 3 — Write Version Record

On successful generation, update the profile before returning output.

```
profile.plan_version  = 1
profile.last_updated  = now (ISO-8601)

append to profile.change_log:
{
  "version":       1,
  "timestamp":     now,
  "trigger":       "onboarding",
  "check_in_week": null,
  "changes": [
    {
      "field":  "plan_version",
      "from":   null,
      "to":     1,
      "reason": "Initial plan generated from onboarding profile"
    }
  ]
}
```

Schema rules for change_log: `shared/schema.md` → Append-Only Fields

---

## Output Format

```json
{
  "plan": {
    "plan_version":   1,
    "generated_at":  "ISO-8601",
    "workout":        {},
    "nutrition":      {}
  }
}
```

`workout` shape: `rules/fitness.md` → Output Format
`nutrition` shape: `rules/nutrition.md` → Output Format

---

## Execution Order (strict)

```
1. Validate profile   → fail fast if invalid
2. Generate workout   ┐ atomic
3. Generate nutrition ┘
4. Write change_log + update plan_version, last_updated
5. Return output
```

No step may be skipped or reordered.
