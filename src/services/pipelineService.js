'use strict';

// Pipeline service — chains check-in → plan → meals → coach in strict order.
// No external APIs. No duplicated logic — each step delegates to its own module.
//
// Key bridge: checkInEngine returns verbose recommendation strings.
// planService + coachService expect canonical keys: 'increase calories' |
// 'reduce calories' | 'maintain'. normalizeRecommendation() converts between them.
//
// Response shape (all fields snake_case, no internal engine state exposed):
//
// @returns {{
//   check_in: {
//     progress_score:  number,   // 0–100. Week-over-week output quality.
//     adherence_score: number,   // 0–100. Steps, sleep, calorie tracking compliance.
//     recommendation:  string    // Actionable plain-English guidance for this week.
//   },
//   plan: {
//     calories_target:  number,  // Adjusted daily calorie target (kcal).
//     protein_target:   number,  // Minimum daily protein (g), 2.2g/kg floor applied.
//     training_split:   string,  // e.g. "Upper/Lower x2", "Push/Pull/Legs".
//     sessions_per_week: number, // Clamped to 2–6.
//     focus:            string   // Plain-English phase description for the UI.
//   },
//   meals: {
//     meals: Array<{
//       name:          string,   // e.g. "Breakfast", "Lunch", "Snack".
//       calories:      number,   // Per-meal calorie target.
//       protein:       number,   // Per-meal protein target (g).
//       example_foods: string[]  // Simple food suggestions — not a strict meal plan.
//     }>
//   },
//   coach: {
//     summary:      string,    // One sentence — current state in plain terms.
//     feedback:     string,    // Two sentences max — data-informed, no filler.
//     action_steps: string[],  // 3–4 concrete items starting with action verbs.
//     tone:         string     // Always "motivational".
//   }
// }}

const { evaluate }              = require('./checkInEngine');
const { saveCheckIn,
        getPreviousCheckIn,
        getHistory }            = require('./checkInStore');
const { generateFromCheckIn }   = require('./planService');
const { generateFromTargets }   = require('./mealPlanService');
const { generateCoachFeedback } = require('./coachService');
const profileService            = require('./profileService');

// ── Recommendation normaliser ─────────────────────────────────────────────────
// Maps verbose checkInEngine strings → canonical keys used by plan + coach.
// Order matters: check 'reduce' before 'weight trending' (both map to reduce).
const REC_RULES = [
  { test: r => r.includes('reduce calories') || r.includes('weight trending'), key: 'reduce calories'  },
  { test: r => r.includes('increase calories'),                                 key: 'increase calories' },
];

function normalizeRecommendation(rec) {
  const lower = rec.toLowerCase();
  const match = REC_RULES.find(rule => rule.test(lower));
  return match ? match.key : 'maintain';
}

// ── Check-in input validation ─────────────────────────────────────────────────
// Mirrors rules applied in checkInController for the direct /check-in/log route.
const CI_RULES = [
  { field: 'weight',   min: 30,    max: 300,    unit: 'kg'    },
  { field: 'calories', min: 0,     max: 10000,  unit: 'kcal'  },
  { field: 'steps',    min: 0,     max: 100000, unit: 'steps' },
  { field: 'sleep',    min: 0,     max: 24,     unit: 'hours' },
];

function validateCheckInInput(input) {
  for (const rule of CI_RULES) {
    const val = Number(input[rule.field]);
    if (isNaN(val) || val < rule.min || val > rule.max) {
      return `${rule.field} must be ${rule.min}–${rule.max} ${rule.unit}.`;
    }
  }
  return null;
}

// ── Pipeline ──────────────────────────────────────────────────────────────────

const run = async ({ user_id, check_in_input, goal, experience, days_per_week, meals_per_day }) => {
  // ── Top-level validation ──────────────────────────────────────────────────
  const missing = [];
  if (!user_id)        missing.push('user_id');
  if (!check_in_input) missing.push('check_in_input');
  if (!goal)           missing.push('goal');
  if (!experience)     missing.push('experience');
  if (!days_per_week)  missing.push('days_per_week');
  if (!meals_per_day)  missing.push('meals_per_day');
  if (missing.length) {
    return { error: 'validation_failed', missing_fields: missing, message: 'Required fields missing.' };
  }

  const { weight, calories, steps, sleep, notes } = check_in_input;
  const ciErr = validateCheckInInput({ weight, calories, steps, sleep });
  if (ciErr) return { error: 'validation_failed', message: ciErr };

  // ── Ensure pipeline profile exists ───────────────────────────────────────
  profileService.ensureProfile(user_id, { goal, experience });

  // ── Step 1: Check-in ──────────────────────────────────────────────────────
  // Fetch previous before saving so history[length-2] is correct.
  const current  = { weight: Number(weight), calories: Number(calories),
                     steps: Number(steps),   sleep: Number(sleep),
                     notes: notes || '' };
  const history  = getHistory(user_id);         // full history before current
  const previous = getPreviousCheckIn(user_id); // used for weight delta
  saveCheckIn(user_id, current);

  const checkInResult = evaluate(current, previous, history);
  profileService.addCheckIn(user_id, checkInResult);
  // { progress_score, adherence_score, recommendation (verbose) }

  const normalizedRec = normalizeRecommendation(checkInResult.recommendation);
  const checkInForDownstream = {
    progress_score:  checkInResult.progress_score,
    adherence_score: checkInResult.adherence_score,
    recommendation:  normalizedRec,
  };

  // ── Step 2: Plan ─────────────────────────────────────────────────────────
  const planResult = generateFromCheckIn({
    user_id,
    goal,
    experience,
    days_per_week,
    check_in: checkInForDownstream,
  });
  if (planResult.error) return planResult;
  profileService.updateProfile(user_id, { last_plan: planResult });

  // ── Step 3: Meals ─────────────────────────────────────────────────────────
  const mealsResult = generateFromTargets({
    user_id,
    calories_target: planResult.calories_target,
    protein_target:  planResult.protein_target,
    meals_per_day,
  });
  if (mealsResult.error) return mealsResult;
  profileService.updateProfile(user_id, { last_meals: mealsResult });

  // ── Step 4: Coach ─────────────────────────────────────────────────────────
  const coachResult = await generateCoachFeedback({
    user_id,
    check_in: checkInForDownstream,
    plan:     planResult,
    meals:    mealsResult,
    profile:  profileService.getProfile(user_id),
  });
  if (coachResult.error) return coachResult;

  // ── Unified response ──────────────────────────────────────────────────────
  // Strip internal engine fields (trend_flag) before returning to the controller.
  return {
    check_in: {
      progress_score:  checkInResult.progress_score,
      adherence_score: checkInResult.adherence_score,
      recommendation:  checkInResult.recommendation,
    },
    plan:  planResult,
    meals: mealsResult,
    coach: coachResult,
  };
};

module.exports = { run };
