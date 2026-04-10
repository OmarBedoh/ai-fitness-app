'use strict';

// Check-in service — full implementation
// Ref: skills/check-in/SKILL.md (question sequence, adjustment rules, output shape)
// Ref: rules/progression.md    (decision tree, version write protocol, coach note templates)
// Ref: shared/schema.md        (profile shape, change_log format)

const { createSession, getSession, deleteSession } = require('./sessionStore');
const { getProfile, updateProfile } = require('./profileStore');

// ─── Question Definitions ─────────────────────────────────────────────────────
// Sequence: Q1 → Q2 → Q3 → Q4 → Q5 → Q6 → Q7 → Q8 → Q8a (conditional)

const QUESTIONS = {
  Q1: {
    text: 'What is your weight today?',
    hint: 'e.g. 82 kg  or  180 lbs',
    validate(v) {
      const kg = parseWeight(v);
      if (kg === null || kg < 30 || kg > 300) return 'Weight must be between 30–300 kg (or equivalent in lbs).';
      return null;
    },
    parse(v) { return parseWeight(v); },
  },
  Q2: {
    text: 'Energy level this week — rate 1 to 10.',
    hint: '1 = exhausted, 10 = optimal',
    validate: validateScore,
    parse(v) { return parseInt(v, 10); },
  },
  Q3: {
    text: 'Sleep quality this week — rate 1 to 10.',
    hint: '1 = very poor, 10 = excellent',
    validate: validateScore,
    parse(v) { return parseInt(v, 10); },
  },
  Q4: {
    text: 'Stress level this week — rate 1 to 10.',
    hint: '1 = none, 10 = extreme',
    validate: validateScore,
    parse(v) { return parseInt(v, 10); },
  },
  Q5: {
    text: 'Muscle soreness this week — rate 1 to 10.',
    hint: '1 = none, 10 = severe',
    validate: validateScore,
    parse(v) { return parseInt(v, 10); },
  },
  Q6: {
    text: 'Motivation this week — rate 1 to 10.',
    hint: '1 = none, 10 = high',
    validate: validateScore,
    parse(v) { return parseInt(v, 10); },
  },
  Q7: {
    text: 'What percentage of your planned sessions did you complete?',
    hint: 'e.g. "3 of 4"  or  "75%"  or  "75"',
    validate(v) {
      if (parseCompletionRate(v) === null) return 'Enter a number or fraction, e.g. "3 of 4" or "75%".';
      return null;
    },
    parse(v) { return parseCompletionRate(v); },
  },
  Q8: {
    text: 'Any new pain or injury this week?',
    hint: 'yes / no',
    validate(v) {
      if (!['yes', 'no'].includes(v.trim().toLowerCase())) return 'Answer must be yes or no.';
      return null;
    },
    parse(v) { return v.trim().toLowerCase(); },
  },
  Q8a: {
    text: 'Describe the pain or injury briefly.',
    hint: 'e.g. sharp pain in left knee, dull lower back ache',
    validate() { return null; },
    parse(v) { return v.trim(); },
  },
};

// ─── Validators ───────────────────────────────────────────────────────────────

function validateScore(v) {
  const n = parseInt(v, 10);
  if (isNaN(n) || n < 1 || n > 10) return 'Enter a number between 1 and 10.';
  return null;
}

// ─── Unit Parsers ─────────────────────────────────────────────────────────────

function parseWeight(input) {
  const s = String(input).trim();
  const lbs = s.match(/^(\d+(?:\.\d+)?)\s*(?:lbs?|pounds?)$/i);
  if (lbs) return Math.round(parseFloat(lbs[1]) * 0.453592 * 10) / 10;
  const kg = s.match(/^(\d+(?:\.\d+)?)\s*(?:kg|kilograms?)?$/i);
  if (kg) return Math.round(parseFloat(kg[1]) * 10) / 10;
  return null;
}

function parseCompletionRate(input) {
  const s = String(input).trim();
  // "3 of 4" or "3/4"
  const fraction = s.match(/^(\d+)\s*(?:of|\/)\s*(\d+)$/i);
  if (fraction) {
    const den = parseInt(fraction[2], 10);
    if (den === 0) return null;
    return Math.round((parseInt(fraction[1], 10) / den) * 100) / 100;
  }
  // "75%" or "75"
  const percent = s.match(/^(\d+(?:\.\d+)?)\s*%?$/);
  if (percent) {
    const val = parseFloat(percent[1]);
    if (val < 0 || val > 100) return null;
    return Math.round((val / 100) * 100) / 100;
  }
  return null;
}

// ─── Question Sequencer ───────────────────────────────────────────────────────
// Uses strict === undefined (not == null) so null (skipped) advances the sequencer.

function getNextQuestionId(session) {
  const a = session.answers;
  if (a.Q1 === undefined) return 'Q1';
  if (a.Q2 === undefined) return 'Q2';
  if (a.Q3 === undefined) return 'Q3';
  if (a.Q4 === undefined) return 'Q4';
  if (a.Q5 === undefined) return 'Q5';
  if (a.Q6 === undefined) return 'Q6';
  if (a.Q7 === undefined) return 'Q7';
  if (a.Q8 === undefined) return 'Q8';
  if (a.Q8 === 'yes' && a.Q8a === undefined) return 'Q8a';
  return null; // all questions answered
}

// ─── Progression Decision Tree ────────────────────────────────────────────────
// Strictly implements rules/progression.md → Progression Decision Tree.
// Returns an unsorted array of decision objects.
// applyAdjustments() enforces the priority + 2-cap rule.

function lastCheckInChangedField(profile, field) {
  const checkInEntries = (profile.change_log || []).filter(e => e.trigger === 'check_in');
  if (checkInEntries.length === 0) return false;
  const last = checkInEntries[checkInEntries.length - 1];
  return last.changes.some(c => c.field === field);
}

function runDecisionTree(answers, profile) {
  const decisions = [];
  const { Q1: currentWeight, Q2: energy, Q4: stress, Q5: soreness, Q6: motivation, Q7: completionRate } = answers;
  const { goal, weight_kg: previousWeight } = profile;

  // ── Weight Trend Analysis (rules/progression.md) ──────────────────────────
  if (currentWeight != null && previousWeight != null) {
    const diff = currentWeight - previousWeight; // positive = gained

    if (goal === 'fat_loss') {
      if (diff < -1) {
        // Losing >1kg/week — deficit too aggressive
        decisions.push({
          type: 'calories', adjustment: +150,
          reason: `weight_trend: lost ${Math.abs(diff).toFixed(1)}kg this week → calories raised to avoid muscle loss`,
        });
      } else if (diff > 0) {
        // Gaining on fat_loss
        decisions.push({
          type: 'calories', adjustment: -200,
          reason: `weight_trend: gained ${diff.toFixed(1)}kg on fat_loss goal → calories decreased`,
        });
      } else if (diff >= -0.1 && !lastCheckInChangedField(profile, 'target_calories')) {
        // No meaningful loss for 2 weeks (last check-in also had no calorie change)
        decisions.push({
          type: 'calories', adjustment: -150,
          reason: `weight_trend: no loss in 2 weeks → deficit increased`,
        });
      }
    } else if (goal === 'muscle_gain') {
      if (diff > 0.5) {
        // Gaining >0.5kg/week — reduce surplus
        decisions.push({
          type: 'calories', adjustment: -100,
          reason: `weight_trend: gaining ${diff.toFixed(1)}kg/week → surplus reduced to control fat gain`,
        });
      } else if (diff <= 0 && !lastCheckInChangedField(profile, 'target_calories')) {
        // No gain for 2 weeks
        decisions.push({
          type: 'calories', adjustment: +150,
          reason: `weight_trend: no gain in 2 weeks → calories increased`,
        });
      }
    }
    // strength / general_fitness: no weight-based calorie changes per rules/progression.md
  }

  // ── Fatigue Management (rules/progression.md) ─────────────────────────────
  if (energy != null && stress != null && energy < 4 && stress > 8) {
    // Highest signal → deload (energy < 4 AND stress > 8)
    decisions.push({
      type: 'deload',
      reason: `energy: ${energy}/10, stress: ${stress}/10 → deload triggered`,
    });
  } else if (energy != null && soreness != null && energy < 5 && soreness > 7) {
    // Volume reduction (energy < 5 AND soreness > 7)
    decisions.push({
      type: 'volume', adjustment: -0.2,
      reason: `energy: ${energy}/10, soreness: ${soreness}/10 → volume reduced 20%`,
    });
  }

  if (motivation != null && motivation < 4 && !lastCheckInChangedField(profile, 'training_days')) {
    // Low motivation for 2+ weeks
    decisions.push({
      type: 'variation',
      reason: `motivation: ${motivation}/10 for 2+ weeks → training variation recommended`,
    });
  }

  // ── Workout Performance (rules/progression.md) ────────────────────────────
  if (completionRate != null && completionRate < 0.70) {
    decisions.push({
      type: 'training_days', adjustment: -1,
      reason: `completion_rate: ${Math.round(completionRate * 100)}% → training days reduced by 1`,
    });
  }

  return decisions;
}

// ─── Apply Adjustments ────────────────────────────────────────────────────────
// Priority order: calories(0) > deload(1) > training_days/volume(2) > intensity(3) > variation(4)
// Cap: max 2 adjustments. Deload counts as 1. Injury writes are outside the cap.

const PRIORITY = { calories: 0, deload: 1, training_days: 2, volume: 2, intensity: 3, variation: 4 };

function applyAdjustments(decisions, profile, injuryDetail) {
  const adjustments = { calories: 0, volume: '', intensity: '', deload_triggered: false };
  const profileUpdates = {};

  // Deload — highest-signal override, always applied first, counts as 1 adjustment
  const deloadDecision = decisions.find(d => d.type === 'deload');
  let deloadApplied = false;
  if (deloadDecision) {
    adjustments.deload_triggered = true;
    adjustments.volume = 'reduced 40%';
    adjustments.intensity = 'reduced 1 RPE point';
    deloadApplied = true;
    if (!profile.flags.recovery_risk) {
      profileUpdates['flags.recovery_risk'] = { from: false, to: true, reason: deloadDecision.reason };
    }
  }

  // Remaining decisions: sort by priority, apply top 2 (or top 1 if deload was applied)
  const remaining = decisions
    .filter(d => d.type !== 'deload')
    .sort((a, b) => (PRIORITY[a.type] ?? 99) - (PRIORITY[b.type] ?? 99));

  const cap = deloadApplied ? 1 : 2;
  const applied = remaining.slice(0, cap);
  const discarded = remaining.slice(cap);

  for (const d of applied) {
    switch (d.type) {
      case 'calories': {
        const newCalories = profile.target_calories + d.adjustment;
        adjustments.calories = d.adjustment;
        profileUpdates.target_calories = { from: profile.target_calories, to: newCalories, reason: d.reason };
        break;
      }
      case 'training_days': {
        const newDays = Math.max(2, profile.training_days + d.adjustment);
        profileUpdates.training_days = { from: profile.training_days, to: newDays, reason: d.reason };
        break;
      }
      case 'volume':
        // Volume reduction — noted in adjustments; applied by plan re-generation
        adjustments.volume = 'reduced 20%';
        break;
      case 'variation':
        // Variation flag — surfaced in coach_note only, no profile field change
        break;
    }
  }

  // Injury — safety write, outside the 2-adjustment cap
  if (injuryDetail) {
    const newEntry = injuryDetail.trim();
    const existing = [...profile.limitations];
    if (!existing.includes(newEntry)) {
      profileUpdates.limitations = {
        from: existing,
        to: [...existing, newEntry],
        reason: 'Q8: new injury reported → limitations updated',
      };
    }
    if (!profile.flags.injury_present) {
      profileUpdates['flags.injury_present'] = {
        from: false, to: true,
        reason: 'Q8: new injury reported',
      };
    }
  }

  return { adjustments, profileUpdates, discarded };
}

// ─── Version Write Protocol ───────────────────────────────────────────────────
// Ref: rules/progression.md → Version Write Protocol
// Only these fields trigger a plan_version bump when they change.

const VERSION_TRIGGER_FIELDS = new Set([
  'target_calories', 'training_days', 'estimated_tdee',
  'flags.recovery_risk', 'flags.injury_present',
  'flags.calorie_deficit_mode', 'flags.calorie_surplus_mode',
]);

function buildVersionRecord(profile, profileUpdates, checkInWeek) {
  const triggeringChanges = Object.entries(profileUpdates)
    .filter(([field]) => VERSION_TRIGGER_FIELDS.has(field));

  if (triggeringChanges.length === 0) return null; // no version bump needed

  const now = new Date().toISOString();
  const newVersion = profile.plan_version + 1;

  return {
    newVersion,
    now,
    changeLogEntry: {
      version:       newVersion,
      timestamp:     now,
      trigger:       'check_in',
      check_in_week: checkInWeek,
      changes:       triggeringChanges.map(([field, data]) => ({
        field,
        from:   data.from,
        to:     data.to,
        reason: data.reason,
      })),
    },
  };
}

// ─── Coach Note ───────────────────────────────────────────────────────────────
// Ref: skills/check-in/SKILL.md → Step 5 — templates
// Max 2 sentences. Lead with data signal, end with action.

function generateCoachNote(answers, adjustments, discarded) {
  const { Q2: energy, Q5: soreness } = answers;

  if (adjustments.deload_triggered) {
    return `Energy at ${energy}/10 and soreness at ${soreness}/10 signals accumulated fatigue. Deload week applied — volume reduced 40%, intensity down one RPE.`;
  }

  const parts = [];

  if (adjustments.calories !== 0) {
    const sign = adjustments.calories > 0 ? `+${adjustments.calories}` : `${adjustments.calories}`;
    parts.push(`Calories adjusted ${sign} kcal based on weight trend.`);
  }

  if (adjustments.volume === 'reduced 20%') {
    parts.push(`Volume reduced 20% — energy at ${energy}/10, soreness at ${soreness}/10.`);
  }

  if (parts.length > 0) return parts.slice(0, 2).join(' ');

  if (discarded && discarded.length > 0) {
    return `Solid week — primary markers on track. ${discarded.length} additional signal(s) logged for next cycle.`;
  }

  return 'Solid week — all markers on track. No adjustments needed.';
}

// ─── Analytics ────────────────────────────────────────────────────────────────
// Deterministic output for the 4 required analytics fields.
// Ref: rules/progression.md → Progression Decision Tree (thresholds are canonical)

/**
 * Weight change analysis against the user's goal.
 * Thresholds: rules/progression.md → Weight Trend Analysis
 */
function computeWeightAnalysis(currentWeight, previousWeight, goal) {
  if (currentWeight == null || previousWeight == null) {
    return { trend: 'no_data', delta_kg: null };
  }
  const delta = Math.round((currentWeight - previousWeight) * 10) / 10;

  let trend;
  if (goal === 'fat_loss') {
    if (delta < -1)       trend = 'losing_too_fast'; // >1 kg/week — deficit too aggressive
    else if (delta < 0)   trend = 'on_track';
    else if (delta === 0) trend = 'no_change';
    else                  trend = 'gaining';
  } else if (goal === 'muscle_gain') {
    if (delta > 0.5)      trend = 'gaining_too_fast'; // >0.5 kg/week — surplus too high
    else if (delta > 0)   trend = 'on_track';
    else                  trend = 'no_change';
  } else {
    // strength / general_fitness — weight change is informational only
    if (delta > 1)        trend = 'gaining_fast';
    else if (delta < -1)  trend = 'losing_fast';
    else                  trend = 'on_track';
  }

  return { trend, delta_kg: delta };
}

/**
 * Session adherence score derived from workout completion rate.
 * rating: high (≥80%) | moderate (≥60%) | low (<60%)
 */
function computeAdherenceScore(completionRate) {
  if (completionRate == null) return { score: null, rating: 'no_data' };
  const score  = Math.round(completionRate * 100);
  const rating = score >= 80 ? 'high' : score >= 60 ? 'moderate' : 'low';
  return { score, rating };
}

/**
 * Recovery status from the four subjective wellbeing scores.
 * Priority: at_risk > fatigued > stressed > recovered
 * Thresholds mirror the deload/volume decision triggers in rules/progression.md.
 */
function computeRecoveryStatus(energy, sleep, stress, soreness) {
  const available = [energy, sleep, stress, soreness].filter(v => v != null);
  if (available.length === 0) return 'no_data';

  if (energy != null && stress   != null && energy < 4 && stress   > 8) return 'at_risk';
  if (energy != null && soreness != null && energy < 5 && soreness > 7) return 'fatigued';
  if ((sleep != null && sleep < 5) || (stress != null && stress > 7))   return 'stressed';
  return 'recovered';
}

/**
 * Single top-level progression decision for this cycle.
 * Derived from adjustments already determined by the decision tree.
 *   deload   — deload triggered (highest priority)
 *   increase — calories increased
 *   decrease — calories decreased
 *   maintain — no calorie or deload change (volume/variation notes may still apply)
 */
function computeProgressionDecision(adjustments) {
  if (adjustments.deload_triggered) return 'deload';
  if (adjustments.calories > 0)     return 'increase';
  if (adjustments.calories < 0)     return 'decrease';
  return 'maintain';
}

// ─── Check-In Week ────────────────────────────────────────────────────────────

function computeCheckInWeek(profile) {
  const checkInEntries = (profile.change_log || []).filter(e => e.trigger === 'check_in');
  return checkInEntries.length + 1;
}

// ─── Complete Check-In ────────────────────────────────────────────────────────

function completeCheckIn(session) {
  const profile = session.profile;
  const answers = session.answers;

  // Fill any unanswered questions with null (skipped)
  for (const key of ['Q1', 'Q2', 'Q3', 'Q4', 'Q5', 'Q6', 'Q7', 'Q8', 'Q8a']) {
    if (answers[key] === undefined) answers[key] = null;
  }

  // Run decision tree per rules/progression.md
  const decisions = runDecisionTree(answers, profile);

  // Apply adjustments (injury writes are outside the 2-cap)
  const injuryDetail = answers.Q8 === 'yes' ? answers.Q8a : null;
  const { adjustments, profileUpdates, discarded } = applyAdjustments(decisions, profile, injuryDetail);

  // Version write protocol
  const versionRecord = buildVersionRecord(profile, profileUpdates, session.checkInWeek);

  // Build profile_updates output — only changed fields per SKILL.md
  const profileUpdatesOutput = {};

  if (answers.Q1 != null) profileUpdatesOutput.weight_kg = answers.Q1;

  if (versionRecord) {
    profileUpdatesOutput.plan_version = versionRecord.newVersion;
    profileUpdatesOutput.last_updated = versionRecord.now;
  }

  for (const [field, data] of Object.entries(profileUpdates)) {
    switch (field) {
      case 'target_calories':    profileUpdatesOutput.target_calories = data.to; break;
      case 'training_days':      profileUpdatesOutput.training_days   = data.to; break;
      case 'limitations':        profileUpdatesOutput.limitations     = data.to; break;
      case 'flags.recovery_risk':
        profileUpdatesOutput.flags = { ...profileUpdatesOutput.flags, recovery_risk: data.to };
        break;
      case 'flags.injury_present':
        profileUpdatesOutput.flags = { ...profileUpdatesOutput.flags, injury_present: data.to };
        break;
    }
  }

  // Persist updates to profile store
  const profilePatch = buildProfilePatch(profileUpdatesOutput, versionRecord, profile);
  if (Object.keys(profilePatch).length > 0) {
    updateProfile(profile.user_id, profilePatch);
  }

  const coachNote  = generateCoachNote(answers, adjustments, discarded);

  const analytics = {
    weight_change_analysis: computeWeightAnalysis(answers.Q1, profile.weight_kg, profile.goal),
    adherence_score:        computeAdherenceScore(answers.Q7),
    recovery_status:        computeRecoveryStatus(answers.Q2, answers.Q3, answers.Q4, answers.Q5),
    progression_decision:   computeProgressionDecision(adjustments),
  };

  deleteSession(session.sessionToken);

  // Output shape per skills/check-in/SKILL.md → Output
  return {
    check_in: {
      week:            session.checkInWeek,
      weight_kg:       answers.Q1,
      scores: {
        energy:        answers.Q2,
        sleep:         answers.Q3,
        stress:        answers.Q4,
        soreness:      answers.Q5,
        motivation:    answers.Q6,
      },
      completion_rate: answers.Q7,
      adjustments,
      analytics,
      coach_note:      coachNote,
    },
    profile_updates: profileUpdatesOutput,
  };
}

// Converts profileUpdatesOutput back into a raw profile patch for the store.
function buildProfilePatch(profileUpdatesOutput, versionRecord, profile) {
  const patch = {};
  if (profileUpdatesOutput.weight_kg       != null) patch.weight_kg       = profileUpdatesOutput.weight_kg;
  if (profileUpdatesOutput.target_calories != null) patch.target_calories = profileUpdatesOutput.target_calories;
  if (profileUpdatesOutput.training_days   != null) patch.training_days   = profileUpdatesOutput.training_days;
  if (profileUpdatesOutput.limitations     != null) patch.limitations     = profileUpdatesOutput.limitations;
  if (profileUpdatesOutput.plan_version    != null) patch.plan_version    = profileUpdatesOutput.plan_version;
  if (profileUpdatesOutput.last_updated    != null) patch.last_updated    = profileUpdatesOutput.last_updated;
  if (profileUpdatesOutput.flags) {
    patch.flags = { ...profile.flags, ...profileUpdatesOutput.flags };
  }
  if (versionRecord) {
    patch.change_log = [...(profile.change_log || []), versionRecord.changeLogEntry];
  }
  return patch;
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Process one check-in answer.
 *
 * Session is created on the first call (no session_token).
 * Profile is loaded from profileStore by user_id on session creation.
 *
 * Returns:
 *   { session_token, next_question: { id, text, hint } }   — in progress
 *   { check_in, profile_updates }                          — complete
 *   { error, message }                                     — error
 *   { session_token, validation_error, repeat_question }   — bad answer
 */
const processAnswer = async ({ user_id, question_id, answer, session_token }) => {
  // ── Session resolution ─────────────────────────────────────────────────────
  let session;

  if (session_token) {
    session = getSession(session_token);
    if (!session) {
      return { error: 'session_not_found', message: 'Check-in session expired or not found. Start a new check-in.' };
    }
    if (session.userId !== user_id) {
      return { error: 'auth_failed', message: 'Session does not belong to this user.' };
    }
    if (session.type !== 'check_in') {
      return { error: 'session_not_found', message: 'Invalid check-in session token.' };
    }
  } else {
    // New check-in — load profile server-side
    const profile = getProfile(user_id);
    if (!profile) {
      return {
        error: 'profile_not_found',
        message: 'No profile found. Complete onboarding before submitting a check-in.',
      };
    }
    session = createSession(user_id, profile.tier);
    session.type        = 'check_in';
    session.profile     = profile;
    session.checkInWeek = computeCheckInWeek(profile);
  }

  // ── "skip" shortcut ────────────────────────────────────────────────────────
  if (typeof answer === 'string' && answer.trim().toLowerCase() === 'skip') {
    session.answers[question_id] = null; // null = skipped; sequencer uses === undefined
    const nextId = getNextQuestionId(session);
    if (!nextId) return completeCheckIn(session);
    const q = QUESTIONS[nextId];
    return { session_token: session.sessionToken, next_question: { id: nextId, text: q.text, hint: q.hint } };
  }

  // ── Validate question ID ───────────────────────────────────────────────────
  const questionDef = QUESTIONS[question_id];
  if (!questionDef) {
    return { error: 'invalid_question', message: `Unknown question ID: ${question_id}` };
  }

  // ── Enforce ordering ───────────────────────────────────────────────────────
  const expected = getNextQuestionId(session);
  if (expected === null) return completeCheckIn(session); // idempotent
  if (question_id !== expected) {
    return { error: 'question_out_of_order', message: `Expected ${expected}, received ${question_id}.` };
  }

  // ── Validate answer ────────────────────────────────────────────────────────
  const validationError = questionDef.validate(String(answer));
  if (validationError) {
    return {
      session_token: session.sessionToken,
      validation_error: validationError,
      repeat_question: { id: question_id, text: questionDef.text, hint: questionDef.hint },
    };
  }

  // ── Store parsed answer ────────────────────────────────────────────────────
  session.answers[question_id] = questionDef.parse(String(answer));

  // ── Advance sequencer ──────────────────────────────────────────────────────
  const nextId = getNextQuestionId(session);
  if (!nextId) return completeCheckIn(session);

  const next = QUESTIONS[nextId];
  return {
    session_token: session.sessionToken,
    next_question: { id: nextId, text: next.text, hint: next.hint },
  };
};

module.exports = { processAnswer };
