# api-surface.md — API Surface Contract

Single source of truth for the backend API layer.
Maps every user action to its skill, tier gate, and I/O contract.

---

## Global Rules (apply to all endpoints)

**Auth:** Every endpoint requires `Authorization: Bearer <token>`
See `rules/security.md` → API Security for token spec and enforcement.

**Rate limits:** Defined in `rules/security.md` → API Security.
Do NOT redeclare values here.

**Tier enforcement:** Server-side only, before skill execution.
Gate logic: `rules/product.md` → Gate Logic.

**Error envelope:**

```json
{
  "error": "auth_failed | feature_gated | validation_failed | generation_failed",
  "message": "",
  "feature": "",
  "required_tier": ""
}
```

---

## Endpoints

---

### 1. POST /onboarding

**Skill:** `rules/onboarding.md`
**Tier gate:** `rules/product.md` → feature: `onboarding` (all tiers)

**Input:**

| Field | Type | Required |
| --- | --- | --- |
| `user_id` | string | yes |
| `question_id` | string | yes — e.g. `Q1.1` |
| `answer` | string | yes |
| `session_token` | string | yes — tracks question state within session |

Stateful — each call advances the onboarding question tree by one step.
See `rules/onboarding.md` → Question Tree for question IDs and branching.

**Output:**
- In progress: `{ "next_question": { "id": "", "text": "" }, "progress": 0.0 }`
- On completion: profile JSON — shape: `shared/schema.md` → Profile Schema

---

### 2. POST /plan/generate

**Skill:** `skills/plan-generator/SKILL.md`
**Tier gate:** `rules/product.md` → feature: `static_plan` (all tiers)

**Input:**

| Field | Type | Required |
| --- | --- | --- |
| `user_id` | string | yes |

Profile is loaded server-side from `user_id`. No profile fields accepted in request body.

**Output:**
Shape: `skills/plan-generator/SKILL.md` → Output Format

---

### 3. POST /check-in

**Skill:** `skills/check-in/SKILL.md`
**Tier gate:** `rules/product.md` → feature: `check_in` (mid + premium)

**Input:**

| Field | Type | Required |
| --- | --- | --- |
| `user_id` | string | yes |
| `question_id` | string | yes — `Q1` through `Q8` |
| `answer` | string | yes |
| `session_token` | string | yes — tracks check-in state within session |

Stateful — same one-question-at-a-time model as onboarding.
See `skills/check-in/SKILL.md` → Question Sequence.

**Output:**
- In progress: `{ "next_question": { "id": "", "text": "" } }`
- On completion: check-in JSON + profile updates — shape: `skills/check-in/SKILL.md` → Output

---

### 4. POST /coach/message

**Skill:** `skills/coaching-ai/SKILL.md`
**Tier gate:** `rules/product.md` → features: `coach_chat_limited` (mid), `coach_chat_unlimited` (premium)

**Input:**

| Field | Type | Required |
| --- | --- | --- |
| `user_id` | string | yes |
| `session_id` | string | yes — must match active session in `shared/schema.md` → Session State |
| `message` | string | yes |
| `role` | string | yes — must be `"user"` |

**Output:**

```json
{
  "response": "",
  "role": "assistant",
  "timestamp": "ISO-8601",
  "session_id": ""
}
```

Session state (history, plan snapshot, last check-in) is loaded server-side.
See `shared/schema.md` → Session State Schema for full context shape.

---

### 5. POST /form/analyze

**Skill:** `skills/form-analysis/SKILL.md`
**Tier gate:** `rules/product.md` → feature: `form_analysis` (premium only)

**Input:**

| Field | Type | Required |
| --- | --- | --- |
| `user_id` | string | yes |
| `exercise` | string | yes — must match supported list in `skills/form-analysis/SKILL.md` |
| `media_url` | string | conditional — required if media_type is `video` or `image` |
| `media_type` | string | yes — `video` \| `image` \| `text_description` |
| `description` | string | conditional — required if media_type is `text_description` |

**Output:**
Shape: `skills/form-analysis/SKILL.md` → Output Format

---

### 6. POST /meal-plan/generate

**Skill:** `skills/meal-planner/SKILL.md`
**Tier gate:** `rules/product.md` → features: `meal_plan_basic` (mid), `meal_plan_full` (premium)

**Input:**

| Field | Type | Required |
| --- | --- | --- |
| `user_id` | string | yes |
| `week_start` | string | yes — ISO-8601 date (Monday of target week) |

Nutrition targets, diet type, and preferences loaded server-side from profile.
See `shared/schema.md` → Profile Schema → Nutrition fields.

**Tier behaviour:**
```text
mid tier:     3-day plan, no swap endpoint access
premium tier: 7-day plan, swap endpoint accessible
```

**Output:**
Shape: `skills/meal-planner/SKILL.md` → Output Format

---

### 7. POST /meal-plan/swap

**Skill:** `skills/meal-planner/SKILL.md` → Swap System
**Tier gate:** `rules/product.md` → feature: `meal_plan_full` (premium only)

**Input:**

| Field | Type | Required |
| --- | --- | --- |
| `user_id` | string | yes |
| `week_start` | string | yes — ISO-8601 date — must match an existing generated plan |
| `day` | string | yes — `monday` \| `tuesday` \| ... \| `sunday` |
| `slot` | string | yes — `breakfast` \| `lunch` \| `dinner` \| `snack` |
| `reason` | string | no — user's dislike reason (used to improve swap selection) |

**Output:**

```json
{
  "swapped_slot": {
    "day": "",
    "slot": "",
    "meal": {}
  }
}
```

`meal` shape: one meal object from `skills/meal-planner/SKILL.md` → Output Format → days[].meals[].
Full plan is NOT returned — updated slot only.

---

## Endpoint Summary

| Method + Path | Feature ID | Min Tier | Skill |
| --- | --- | --- | --- |
| POST /onboarding | `onboarding` | free | `rules/onboarding.md` |
| POST /plan/generate | `static_plan` | free | `skills/plan-generator` |
| POST /check-in | `check_in` | mid | `skills/check-in` |
| POST /coach/message | `coach_chat_limited` | mid | `skills/coaching-ai` |
| POST /form/analyze | `form_analysis` | premium | `skills/form-analysis` |
| POST /meal-plan/generate | `meal_plan_basic` | mid | `skills/meal-planner` |
| POST /meal-plan/swap | `meal_plan_full` | premium | `skills/meal-planner` |
