# fitness.md — Workout Generation & Training Rules

## Inputs Required
From profile JSON (see `rules/onboarding.md`):
- `goal` — fat_loss | muscle_gain | strength | general_fitness
- `experience` — beginner | intermediate | advanced
- `training_days` — 2–6
- `equipment` — none | home | gym | full
- `limitations` — array of injuries/restrictions

---

## Training Splits by Profile

| Days | Beginner | Intermediate | Advanced |
|------|----------|--------------|----------|
| 2 | Full Body x2 | Upper/Lower | Upper/Lower |
| 3 | Full Body x3 | Push/Pull/Legs | PPL or U/L/Full |
| 4 | Full Body x4 | Upper/Lower x2 | Upper/Lower x2 |
| 5 | FB + Specialization | PPL + Upper | PPL + Arms |
| 6 | PPL x2 | PPL x2 | PPL x2 |

---

## RPE Scale (Rate of Perceived Exertion)
- RPE 6: 4+ reps in reserve — warm-up / deload
- RPE 7: 3 reps in reserve — volume work
- RPE 8: 2 reps in reserve — working sets standard
- RPE 9: 1 rep in reserve — near max effort
- RPE 10: max effort — test sets only

### Target RPE by Goal
- Fat Loss: RPE 7–8 (preserve muscle, manage fatigue)
- Muscle Gain: RPE 7–9 (progressive overload focus)
- Strength: RPE 8–9+ (intensity-focused)
- General Fitness: RPE 6–8 (sustainable effort)

---

## Progressive Overload Rules
1. Add weight when top set RPE < 8 for 2 consecutive sessions
2. Add reps within rep range before adding weight
3. Never increase weight > 5% per week (upper body) / 10% (lower)
4. Stall = same weight/reps for 2+ sessions → trigger deload or variation

---

## Deload Protocol
Trigger deload when:
- 4 consecutive weeks of training (auto)
- Check-in signals: fatigue > 7/10, motivation < 4/10, soreness > 7/10

Deload week rules:
- Reduce volume by 40%
- Reduce intensity by 10–15% (drop 1 RPE point)
- Maintain movement patterns — do NOT change exercises
- Duration: 1 week

---

## Exercise Selection Rules
- Prioritize compound movements (80% of volume)
- Accessory work capped at 20% of session volume
- Avoid exercises conflicting with `limitations` array
- Equipment filter applied before exercise selection

## Output Format
```json
{
  "plan": {
    "split": "",
    "sessions": [
      {
        "day": "",
        "focus": "",
        "exercises": [
          {
            "name": "",
            "sets": "",
            "reps": "",
            "rpe": "",
            "rest_seconds": ""
          }
        ]
      }
    ],
    "deload_week": false,
    "notes": ""
  }
}
```
