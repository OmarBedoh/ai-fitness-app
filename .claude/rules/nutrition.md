# nutrition.md — Nutrition, Calories & Meal Planning Rules

## Unit Normalization (run once, on input)

**Convert all user input to metric before any calculation.**
Store only metric values in profile (see `shared/schema.md` — Units section).
Never convert again downstream.

### Weight
```
if input_unit = lbs:
  weight_kg = round(lbs × 0.453592, 1)
else:
  weight_kg = round(kg, 1)
```

### Height
```
if input_unit = ft/in:
  height_cm = int((ft × 30.48) + (in × 2.54))
else:
  height_cm = int(cm)
```

### Validation (reject before storing)
```
weight_kg:  must be between 30–300 kg
height_cm:  must be between 100–250 cm
age:        must be between 13–100
```
If any value fails validation → return error, do NOT proceed to BMR.

---

## TDEE Calculation

### Step 1: BMR (Mifflin-St Jeor)
- Male: `(10 × kg) + (6.25 × cm) - (5 × age) + 5`
- Female: `(10 × kg) + (6.25 × cm) - (5 × age) - 161`

### Step 2: Activity Multiplier
| Activity Level | Multiplier |
|---------------|------------|
| Sedentary | 1.2 |
| Lightly active | 1.375 |
| Moderately active | 1.55 |
| Very active | 1.725 |
| Athlete | 1.9 |

### Step 3: Goal Adjustment
| Goal | Adjustment |
|------|-----------|
| Fat Loss | TDEE - 300 to -500 kcal |
| Muscle Gain | TDEE + 200 to +400 kcal |
| Strength | TDEE + 0 to +200 kcal |
| General Fitness | TDEE ± 0 |

---

## Macro Split by Goal

| Goal | Protein | Carbs | Fat |
|------|---------|-------|-----|
| Fat Loss | 35% | 35% | 30% |
| Muscle Gain | 30% | 45% | 25% |
| Strength | 30% | 40% | 30% |
| General Fitness | 25% | 45% | 30% |

### Protein Floor (non-negotiable)
- Minimum: `1g per lb of bodyweight` (or 2.2g/kg)
- If macro split yields less → override with floor, redistribute carbs/fat

---

## Diet Preferences
Supported types:
- `standard` — no restrictions
- `vegetarian` — no meat
- `vegan` — no animal products
- `keto` — <50g carbs/day, high fat
- `halal` — no pork/alcohol
- `gluten_free` — no gluten

Apply as filter to meal generation — do NOT change calorie targets.

---

## Meal Structure

### Default: 3 meals + 1 snack
- Breakfast: 25% of daily calories
- Lunch: 35% of daily calories
- Dinner: 30% of daily calories
- Snack: 10% of daily calories

### Pre/Post Workout Nutrition
- Pre: carb + protein meal 60–90 min before
- Post: protein + fast carb within 45 min after

---

## Calorie Tracking Rules
- If user tracks: provide exact macros per meal
- If user doesn't track: provide portion-based guidance
- Adjust targets every 4 weeks based on check-in weight data

---

## Output Format
```json
{
  "nutrition": {
    "tdee": "",
    "target_calories": "",
    "macros": {
      "protein_g": "",
      "carbs_g": "",
      "fat_g": ""
    },
    "diet_type": "",
    "meals": [
      {
        "name": "",
        "calories": "",
        "protein_g": "",
        "carbs_g": "",
        "fat_g": "",
        "foods": []
      }
    ]
  }
}
```
