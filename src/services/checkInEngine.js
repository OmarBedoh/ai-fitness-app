'use strict';

// Check-in scoring engine — no AI, no external APIs.
// Computes progress_score, adherence_score, and recommendation
// from current check-in data and the previous one.
//
// Scores are 0–100 integers.
// Recommendation is a single actionable string.

// ─── Adherence Score ──────────────────────────────────────────────────────────
// Measures how well the user is hitting activity and recovery targets.
// Independent of goal — evaluates steps, sleep, and calorie logging.
//
// Breakdown (max 100):
//   Steps (40 pts): physical activity proxy
//   Sleep (30 pts): recovery quality
//   Calories (30 pts): tracking consistency + reasonable range

function computeAdherenceScore({ steps, sleep, calories }) {
  let score = 0;

  // Steps (0–40 pts)
  if (steps >= 10000)     score += 40;
  else if (steps >= 7500) score += 30;
  else if (steps >= 5000) score += 20;
  else if (steps > 0)     score += 10;

  // Sleep (0–30 pts)
  if (sleep >= 7)      score += 30;
  else if (sleep >= 5) score += 20;
  else if (sleep > 0)  score += 10;

  // Calories (0–30 pts) — reward logging a reasonable amount
  if (calories >= 1200 && calories <= 4000) score += 30;
  else if (calories > 0)                    score += 15;

  return Math.min(score, 100);
}

// ─── Progress Score ───────────────────────────────────────────────────────────
// Measures week-over-week progress.
// Without a previous check-in: baseline from sleep + steps.
// With a previous check-in: weight stability + sleep + steps trends.
//
// Breakdown (max 100):
//   Weight (40 pts): stability or controlled movement
//   Sleep  (30 pts): current sleep quality
//   Steps  (30 pts): current activity level

function computeProgressScore(current, previous) {
  let score = 0;

  // Sleep contribution (0–30 pts)
  if (current.sleep >= 7)      score += 30;
  else if (current.sleep >= 5) score += 20;
  else if (current.sleep > 0)  score += 10;

  // Steps contribution (0–30 pts)
  if (current.steps >= 10000)      score += 30;
  else if (current.steps >= 7500)  score += 22;
  else if (current.steps >= 5000)  score += 14;
  else if (current.steps > 0)      score += 6;

  // Weight contribution (0–40 pts)
  if (!previous) {
    // No baseline — award 20 (neutral)
    score += 20;
  } else {
    const delta = current.weight - previous.weight; // positive = gained
    const absDelta = Math.abs(delta);

    if (absDelta <= 0.3)      score += 40; // stable — excellent
    else if (absDelta <= 0.7) score += 28; // minor movement — good
    else if (absDelta <= 1.2) score += 16; // moderate swing — ok
    else                      score += 5;  // large swing — flag
  }

  return Math.min(score, 100);
}

// ─── Recommendation ───────────────────────────────────────────────────────────
// Returns one actionable string.
// Priority: weight signals → sleep → steps → on track.

function computeRecommendation(current, previous) {
  const { weight, calories, steps, sleep } = current;

  if (previous) {
    const delta = weight - previous.weight; // kg gained since last check-in

    if (delta > 0.5 && calories > 2500) {
      return 'Reduce calories by 200kcal. Current intake is driving weight gain.';
    }

    if (delta < -1) {
      return 'Increase calories by 150kcal. Weight loss rate is too aggressive.';
    }

    if (delta > 0.5) {
      return 'Weight trending up. Review calorie intake and increase steps.';
    }

    if (delta < -0.5 && calories < 1500) {
      return 'Increase calories by 150kcal. Deficit is too steep — muscle loss risk.';
    }
  }

  if (sleep < 6) {
    return 'Prioritise sleep. Aim for 7–8 hours — recovery is the limiting factor.';
  }

  if (steps < 5000) {
    return 'Increase daily steps. Target 8,000+ to improve TDEE and recovery.';
  }

  return 'Stay the course. Current approach is working — no adjustments needed.';
}

// ─── Trend analysis ───────────────────────────────────────────────────────────
// Requires at least 2 historical entries. Looks at the last 3.
// Returns null when there is insufficient history.

function computeTrends(history) {
  if (history.length < 2) return null;

  const recent = history.slice(-3);

  // Weight stall: every consecutive pair differs by < 0.2 kg
  let weightStalled = recent.length >= 2;
  for (let i = 1; i < recent.length; i++) {
    if (Math.abs(recent[i].weight - recent[i - 1].weight) >= 0.2) {
      weightStalled = false;
      break;
    }
  }

  // Adherence trend: compare oldest vs latest in the window (10-pt threshold)
  const scores            = recent.map(r => computeAdherenceScore(r));
  const adherenceDeclining = scores[scores.length - 1] < scores[0] - 10;
  const adherenceImproving = scores[scores.length - 1] > scores[0] + 10;

  return { weightStalled, adherenceDeclining, adherenceImproving };
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * @param {object}       current   — validated current check-in
 * @param {object|null}  previous  — immediately previous check-in (or null)
 * @param {object[]}     history   — full check-in history before current (optional)
 * @returns {{ progress_score, adherence_score, recommendation, trend_flag? }}
 */
function evaluate(current, previous, history = []) {
  const progress_score  = computeProgressScore(current, previous);
  const adherence_score = computeAdherenceScore(current);
  let   recommendation  = computeRecommendation(current, previous);
  let   trend_flag      = null;

  const trends = computeTrends(history);
  if (trends) {
    if (trends.weightStalled && !recommendation.toLowerCase().includes('calorie')) {
      recommendation = 'Weight unchanged across multiple check-ins. Adjust calories by ±150 kcal or review training intensity.';
    }
    if (trends.adherenceDeclining) {
      recommendation += ' Consistency is declining — prioritise hitting sessions over adding intensity.';
      trend_flag = 'consistency_issue';
    } else if (trends.adherenceImproving) {
      recommendation = 'Consistent improvement across check-ins. ' + recommendation;
      trend_flag = 'reinforcement';
    }
  }

  const result = { progress_score, adherence_score, recommendation };
  if (trend_flag) result.trend_flag = trend_flag;
  return result;
}

module.exports = { evaluate };
