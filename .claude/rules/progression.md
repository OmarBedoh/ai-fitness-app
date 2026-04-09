# progression.md — Progression & Check-In Engine

## Check-In Cadence
- Frequency: weekly (every 7 days)
- Triggered by: user submission or scheduled prompt
- Missed check-in: send reminder, do NOT auto-adjust

---

## Check-In Data Collected
```
1. Weight (kg or lbs)
2. Energy level (1–10)
3. Sleep quality (1–10)
4. Stress level (1–10)
5. Muscle soreness (1–10)
6. Motivation (1–10)
7. Workout completion rate (% of sessions done)
8. Any pain or new injuries? (yes/no → detail)
```

---

## Progression Decision Tree

### Weight Trend Analysis (over 2+ weeks)
| Goal | Trend | Action |
|------|-------|--------|
| Fat Loss | losing >1kg/week | increase calories +150 |
| Fat Loss | no loss for 2 weeks | decrease calories -150 |
| Fat Loss | gaining | decrease calories -200 |
| Muscle Gain | gaining >0.5kg/week | reduce surplus slightly |
| Muscle Gain | no gain for 2 weeks | increase calories +150 |
| Strength | no change expected | maintain |

### Fatigue Management
```
if energy < 5 AND soreness > 7:
  → reduce volume 20% next week

if motivation < 4 for 2+ weeks:
  → switch training variation, keep same goal

if energy < 4 AND stress > 8:
  → recommend deload (see rules/fitness.md)
```

### Workout Performance
```
if completion_rate < 70%:
  → reduce sessions by 1 day, reassess
  → flag to coach AI

if completion_rate = 100% for 3 weeks:
  → suggest progression challenge or phase change
```

---

## Plan Update Rules
- Do NOT change goal without explicit user confirmation
- Do NOT change split mid-week — apply changes on next cycle start
- Maximum 2 changes per check-in (avoid overwhelm)
- Always explain WHY a change is being made

---

## Version Write Protocol

Executed at the end of every check-in that produces at least one adjustment.

### Fields that trigger a version bump when changed
```
target_calories, training_days, estimated_tdee,
flags.recovery_risk, flags.injury_present,
flags.calorie_deficit_mode, flags.calorie_surplus_mode
```

### Write sequence (atomic — all or nothing)
```
1. collect all adjustments from decision tree
2. if adjustments is empty → skip, do NOT bump version
3. plan_version += 1
4. last_updated = now (ISO-8601)
5. append to change_log:
   {
     version:       new plan_version,
     timestamp:     now,
     trigger:       "check_in",
     check_in_week: current week number,
     changes: [
       { field, from, to, reason }   // one entry per adjusted field
     ]
   }
6. apply adjusted values to profile fields
```

### Reason string format
```
"<signal>: <observed value> → <action taken>"

Examples:
  "weight_trend: no loss in 2 weeks → deficit increased"
  "completion_rate: 55% → training days reduced by 1"
  "energy: 3, stress: 9 → deload triggered"
```

### Rollback rule
If a check-in adjustment is reversed within 2 weeks (e.g. calories raised then lowered):
- log both entries independently
- do NOT delete prior change_log entries
- change_log is append-only (see `shared/schema.md`)

---

## Milestone Tracking
- 4 weeks: mini progress report
- 8 weeks: phase review + optional goal reassessment
- 12 weeks: full transformation review + before/after prompt

---

## Output Format (per check-in)
```json
{
  "check_in": {
    "week": "",
    "weight": "",
    "scores": {
      "energy": "",
      "sleep": "",
      "stress": "",
      "soreness": "",
      "motivation": ""
    },
    "completion_rate": "",
    "adjustments": {
      "calories": "",
      "volume": "",
      "intensity": "",
      "deload_triggered": false
    },
    "coach_note": ""
  }
}
```
