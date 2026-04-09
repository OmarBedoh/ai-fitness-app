# product.md — Product Rules & Feature Gates

**Single source of truth for tier definitions and feature access.**
Skills and rules must NOT redeclare tier requirements — reference this file only.

---

## Tiers

| Tier | Label | Price (GBP) |
|------|-------|-------------|
| `free` | Free | £0 |
| `mid` | Pro | £4.99/month |
| `premium` | Elite | £9.99/month |

---

## Feature Registry

Every feature in the system is listed here exactly once.
**Gate enforcement is always server-side** (see `rules/security.md`).

| Feature ID | Description | free | mid | premium |
|------------|-------------|:----:|:---:|:-------:|
| `onboarding` | Full onboarding flow + profile generation | ✓ | ✓ | ✓ |
| `static_plan` | Single static workout plan (no updates) | ✓ | ✓ | ✓ |
| `calorie_estimate` | Basic TDEE estimate | ✓ | ✓ | ✓ |
| `coach_chat_limited` | Coach chat (10 messages/day cap) | ✗ | ✓ | ✓ |
| `meal_plan_basic` | 3-day meal plan, no swaps | ✗ | ✓ | ✓ |
| `check_in` | Weekly check-in submissions | ✗ | ✓ | ✓ |
| `progression` | Dynamic plan updates via check-in | ✗ | ✓ | ✓ |
| `coach_chat_unlimited` | Coach chat (unlimited) | ✗ | ✗ | ✓ |
| `meal_plan_full` | 7-day meal plan + swaps + shopping list | ✗ | ✗ | ✓ |
| `form_analysis` | Movement feedback from video/image | ✗ | ✗ | ✓ |
| `progress_tracking` | Charts, milestones, trend graphs | ✗ | ✗ | ✓ |
| `deload_auto` | Automatic deload detection + scheduling | ✗ | ✗ | ✓ |

---

## Gate Logic

```
function can_access(user.tier, feature_id):
  gate = FEATURE_REGISTRY[feature_id]

  if gate is undefined → deny, log warning
  if gate[user.tier] is false → deny, return GATE_BLOCKED
  return allow

GATE_BLOCKED response:
  {
    "error": "feature_gated",
    "feature": feature_id,
    "required_tier": minimum_tier_for_feature,
    "upgrade_url": "/upgrade"
  }
```

---

## Minimum Tier Per Feature (derived from registry)

```
free tier minimum:
  onboarding, static_plan, calorie_estimate

mid tier minimum:
  coach_chat_limited, meal_plan_basic, check_in, progression

premium tier minimum:
  coach_chat_unlimited, meal_plan_full, form_analysis,
  progress_tracking, deload_auto
```

---

## Upgrade Prompt Rules
- Max 1 upgrade prompt per session
- Never trigger mid-workout or mid-check-in
- Always lead with the value, not the price
- Template (see `rules/branding.md` for copy format):
  ```
  {feature} requires {tier} plan.
  {one-line value statement}.
  → Upgrade — {price}
  ```

---

## Roadmap (ungated, not yet built)
- `biometrics` — wearable data sync (Elite v2)
- `community` — leaderboards + challenges (Elite v2)
- `supplement_stack` — AI supplement recommendations (Elite v2)
- `calendar_sync` — Google Calendar integration (Pro v2)
