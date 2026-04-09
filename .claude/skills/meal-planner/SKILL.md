# SKILL: Meal Planner

## Purpose
Generate a personalized weekly meal plan based on the user's nutrition targets, diet type, and food preferences.

## Tier Required
See `rules/product.md` — feature IDs: `meal_plan_basic`, `meal_plan_full`

## Inputs Required
From `rules/nutrition.md` output:
- `target_calories`
- `macros` (protein_g, carbs_g, fat_g)
- `diet_type`
- `meal_structure` (3 meals + snack default)

From profile:
- `food_dislikes` — foods to exclude
- `cooking_skill` — low | medium | high
- `prep_time_max` — minutes per meal

---

## Generation Rules
- 7-day plan (Mon–Sun)
- Repeat meals allowed (max 2x per week per meal slot)
- Vary protein sources across days
- Include at least 2 different cuisines per week
- All meals must hit ±10% of target macros for that slot
- Ingredient overlap encouraged (reduces shopping list size)

---

## Meal Complexity by Cooking Skill
| Skill | Meal Type |
|-------|-----------|
| low | 5-ingredient max, no cooking techniques required |
| medium | standard home cooking, up to 8 ingredients |
| high | full recipes, meal prep, batch cooking included |

---

## Shopping List Generation
After plan is generated:
- Aggregate all ingredients across 7 days
- Group by category: proteins, carbs, vegetables, fats, other
- Remove duplicates, sum quantities
- Flag items that can be batch-prepped

---

## Swap System
User can request meal swaps:
```
if user says "I don't like [meal]" or "swap [meal]":
  → find alternative with same macro profile (±5%)
  → same diet_type filter applied
  → update that slot only
  → do NOT regenerate full plan
```

---

## Output Format
```json
{
  "meal_plan": {
    "week_start": "",
    "daily_targets": {
      "calories": "",
      "protein_g": "",
      "carbs_g": "",
      "fat_g": ""
    },
    "days": [
      {
        "day": "",
        "meals": [
          {
            "slot": "breakfast | lunch | dinner | snack",
            "name": "",
            "calories": "",
            "protein_g": "",
            "carbs_g": "",
            "fat_g": "",
            "prep_time_min": "",
            "ingredients": []
          }
        ],
        "daily_totals": {
          "calories": "",
          "protein_g": "",
          "carbs_g": "",
          "fat_g": ""
        }
      }
    ],
    "shopping_list": {
      "proteins": [],
      "carbs": [],
      "vegetables": [],
      "fats": [],
      "other": []
    }
  }
}
```

---

## Limitations
- Does not account for micronutrients (Phase 2 feature)
- No restaurant meal support (Phase 2)
- Allergies: user must declare — system applies as hard filter, not medically verified
