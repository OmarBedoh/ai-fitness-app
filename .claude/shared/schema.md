# schema.md — Shared Data Contract

**Single source of truth for all profile and onboarding data structures.**
All files that consume or produce profile data MUST reference this file.
Do NOT redefine these structures elsewhere.

---

## Units (Canonical)

All values stored and processed in these units regardless of user input.
Input conversion happens before storage — never after.

| Field | Stored Unit | Input Accepted |
| --- | --- | --- |
| weight | `kg` (float, 1 decimal) | kg or lbs — convert: `lbs x 0.453592` |
| height | `cm` (integer) | cm or ft/in — convert: `(ft x 30.48) + (in x 2.54)` |
| age | `years` (integer) | years only |
| calories | `kcal` (integer) | kcal only |
| macros | `grams` (integer) | grams only |

---

## Enums

All enum values are lowercase strings. Reject any value not in the defined set.

```text
goal:            fat_loss | muscle_gain | strength | general_fitness
urgency:         asap | 3_months | 6_months | no_rush
experience:      beginner | intermediate | advanced
sex:             male | female
equipment:       no_equipment | home_basic | home_full | gym
nutrition_style: macro_tracking | portion_based | intuitive
diet_type:       standard | vegetarian | vegan | keto | halal | gluten_free
cooking_skill:   low | medium | high
activity_level:  sedentary | lightly_active | moderately_active | very_active
sleep_quality:   poor | average | good
stress_level:    low | moderate | high
tier:            free | mid | premium
```

---

## Profile Schema

### Full Structure

```json
{
  "profile": {

    // ── Meta ─────────────────────────────────────────
    "schema_version":   "1.0",            // string   REQUIRED
    "plan_version":     1,                // integer  REQUIRED — increments on every plan update
    "created_at":       "ISO-8601",       // string   REQUIRED
    "last_updated":     "ISO-8601",       // string   REQUIRED
    "tier":             "free",           // enum     REQUIRED

    // ── Identity ─────────────────────────────────────
    "user_id":          "",               // string   REQUIRED
    "name":             "",              // string   OPTIONAL

    // ── Biometrics (all stored in canonical units) ───
    "age":              0,                // integer  REQUIRED
    "sex":              "",               // enum     REQUIRED
    "height_cm":        0,                // integer  REQUIRED
    "weight_kg":        0.0,             // float    REQUIRED

    // ── Goal ─────────────────────────────────────────
    "goal":             "",               // enum     REQUIRED
    "urgency":          "",               // enum     REQUIRED

    // ── Training ─────────────────────────────────────
    "experience":       "",               // enum     REQUIRED
    "training_days":    0,                // integer  REQUIRED — range: 2–6
    "equipment":        "",               // enum     REQUIRED

    // ── Limitations ──────────────────────────────────
    "limitations":      [],               // string[] REQUIRED — empty array if none

    // ── Lifestyle ────────────────────────────────────
    "activity_level":   "",               // enum     OPTIONAL — default: moderately_active
    "sleep_quality":    "",               // enum     OPTIONAL — default: average
    "stress_level":     "",               // enum     OPTIONAL — default: moderate

    // ── Nutrition ────────────────────────────────────
    "nutrition_style":  "",               // enum     REQUIRED
    "diet_type":        "",               // enum     REQUIRED — default: standard
    "food_dislikes":    [],               // string[] OPTIONAL — empty array if none
    "cooking_skill":    "",               // enum     OPTIONAL — default: medium
    "prep_time_max_min": 0,              // integer  OPTIONAL — minutes, default: 30

    // ── Derived (computed, not user-entered) ─────────
    "estimated_bmr":    0,                // integer  REQUIRED — set after biometrics
    "estimated_tdee":   0,                // integer  REQUIRED — set after activity_level
    "target_calories":  0,                // integer  REQUIRED — TDEE ± goal adjustment

    // ── Flags (set by onboarding engine) ─────────────
    "flags": {
      "injury_present":            false, // boolean  REQUIRED
      "recovery_risk":             false, // boolean  REQUIRED
      "needs_technique_focus":     false, // boolean  REQUIRED
      "requires_modified_program": false, // boolean  REQUIRED
      "calorie_deficit_mode":      false, // boolean  REQUIRED
      "calorie_surplus_mode":      false, // boolean  REQUIRED
      "urgency_high":              false  // boolean  REQUIRED
    },

    // ── Confidence ───────────────────────────────────
    "confidence_score": 0,                // integer  REQUIRED — range: 0–100
    "inferred_fields":  [],               // string[] REQUIRED — fields that used defaults

    // ── Version History ───────────────────────────────
    "change_log": [                       // object[] REQUIRED — append-only
      {
        "version":       1,               // integer  — plan_version this entry created
        "timestamp":     "ISO-8601",      // string   — when change was applied
        "trigger":       "",              // enum     — onboarding | check_in | manual
        "check_in_week": null,            // integer  — week number, null if not check_in
        "changes": [
          {
            "field":  "",                 // string   — field name from this schema
            "from":   null,              // any      — previous value
            "to":     null,              // any      — new value
            "reason": ""                 // string   — plain text explanation
          }
        ]
      }
    ]
  }
}
```

---

## Session State Schema

Loaded at the start of every coach session. Scoped to one user, one session.
Destroyed on session end — not persisted (profile is the persistent record).

```json
{
  "session": {

    // ── Meta ─────────────────────────────────────────
    "session_id":  "",            // string   REQUIRED — UUID, unique per session
    "user_id":     "",            // string   REQUIRED — links to profile
    "started_at":  "ISO-8601",   // string   REQUIRED
    "tier":        "",            // enum     REQUIRED — snapshot at session start

    // ── Profile Snapshot ─────────────────────────────
    // Lightweight read — key fields only.
    // Full profile available on demand via user_id lookup.
    "profile_snapshot": {
      "plan_version":    1,       // integer  — detect staleness mid-session
      "name":            "",      // string
      "goal":            "",      // enum
      "experience":      "",      // enum
      "training_days":   0,       // integer
      "target_calories": 0,       // integer
      "nutrition_style": "",      // enum
      "limitations":     [],      // string[]
      "flags":           {}       // object   — full flags block
    },

    // ── Current Active Plan ───────────────────────────
    // plan_version must match profile.plan_version — if not, reload.
    "current_plan": {
      "plan_version": 1,          // integer  — must match profile
      "workout":      {},         // object   — fitness.md output shape
      "nutrition":    {}          // object   — nutrition.md output shape
    },

    // ── Last Check-In ─────────────────────────────────
    // null if no check-in submitted yet.
    "last_check_in": {
      "week":            null,    // integer
      "timestamp":       null,    // ISO-8601
      "weight_kg":       null,    // float
      "scores": {
        "energy":        null,    // integer 1–10
        "sleep":         null,    // integer 1–10
        "stress":        null,    // integer 1–10
        "soreness":      null,    // integer 1–10
        "motivation":    null     // integer 1–10
      },
      "completion_rate": null,    // float 0–1
      "adjustments":     {}       // object — changes made that week
    },

    // ── Conversation Memory ───────────────────────────
    "conversation": {
      "message_count": 0,         // integer  — total messages this session
      "history": [                // object[] — rolling window, last 20 messages
        {
          "role":      "",        // enum     — user | assistant
          "content":   "",        // string
          "timestamp": "ISO-8601"
        }
      ]
    }
  }
}
```

### Session Load Rules

```text
on session_start:
  1. fetch profile by user_id → build profile_snapshot
  2. fetch current_plan where plan_version = profile.plan_version
  3. fetch last_check_in (most recent entry)
  4. initialise conversation.history = []
  5. if current_plan.plan_version ≠ profile.plan_version → reload plan

on message_received:
  append to conversation.history
  if history.length > 20 → drop oldest entry (FIFO)

on session_end:
  discard session object
  persist nothing — all mutations go through profile + progression engine
```

### Staleness Check

```text
if profile.plan_version ≠ current_plan.plan_version:
  → reload current_plan before responding
  → do NOT answer plan questions with stale data
```

---

## Field Rules

### Required Fields

Must be present and non-empty before any plan is generated:

```text
schema_version, plan_version, created_at, last_updated, tier,
user_id, age, sex, height_cm, weight_kg,
goal, urgency, experience, training_days, equipment,
limitations, nutrition_style, diet_type,
estimated_bmr, estimated_tdee, target_calories,
flags (all keys), confidence_score, inferred_fields
```

### Optional Fields

If absent at plan generation time, apply the listed default and add the field name to `inferred_fields`:

```text
name              → null
activity_level    → "moderately_active"
sleep_quality     → "average"
stress_level      → "moderate"
food_dislikes     → []
cooking_skill     → "medium"
prep_time_max_min → 30
```

### Immutable Fields

Never mutate after initial set:

```text
schema_version, created_at, user_id
```

### Mutable Fields

Updated by progression engine on every check-in cycle:

```text
plan_version, last_updated, weight_kg,
estimated_tdee, target_calories,
flags, confidence_score
```

### Append-Only Fields

Never overwrite — only push new entries:

```text
change_log
```

---

## Versioning

- `schema_version` — bumped only when this file changes structure (breaking change)
- `plan_version` — integer, starts at `1`, increments by `1` on every plan update
- Consumers must check `schema_version` compatibility before reading a profile

---

## Consumers

| File | Uses |
| --- | --- |
| `rules/onboarding.md` | Writes full profile |
| `rules/fitness.md` | Reads: goal, experience, training_days, equipment, limitations, flags |
| `rules/nutrition.md` | Reads: age, sex, height_cm, weight_kg, activity_level, goal, diet_type, nutrition_style |
| `rules/progression.md` | Reads + updates: weight_kg, target_calories, flags, plan_version, last_updated |
| `skills/plan-generator/SKILL.md` | Reads: full profile; writes: plan_version, last_updated, change_log |
| `skills/check-in/SKILL.md` | Reads: full profile; writes: weight_kg, target_calories, training_days, flags, limitations, plan_version, last_updated, change_log |
| `skills/meal-planner/SKILL.md` | Reads: target_calories, diet_type, food_dislikes, cooking_skill, prep_time_max_min |
| `skills/coaching-ai/SKILL.md` | Reads: session state (profile_snapshot, current_plan, last_check_in) |
| `skills/form-analysis/SKILL.md` | Reads: limitations, experience |
