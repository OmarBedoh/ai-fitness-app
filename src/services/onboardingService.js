'use strict';

// Onboarding service — deterministic question tree.
//
// Implements the full flow defined in .claude/rules/onboarding.md:
//   BLOCK 1  Basic Info      (always required)
//   BLOCK 2  Goal            (always required)
//   BLOCK 3  Training        (always required, Q3.3 conditional)
//   BLOCK 4  Constraints     (always required, Q4.1a conditional)
//   BLOCK 5  Lifestyle       (skip if confidence >= 80 after block 4)
//   BLOCK 6  Nutrition       (skip if confidence >= 85 after block 5)
//
// Profile output shape: .claude/shared/schema.md → Profile Schema

const { createSession, getSession, deleteSession } = require('./sessionStore');

// ─── Question Definitions ─────────────────────────────────────────────────────

const QUESTIONS = {
  'Q1.1': {
    text: 'What is your age?',
    hint: 'Enter a number (13–100)',
    validate(v) {
      const n = parseInt(v, 10);
      if (isNaN(n) || n < 13 || n > 100) return 'Age must be between 13 and 100.';
      return null;
    },
    parse(v) { return parseInt(v, 10); },
  },
  'Q1.2': {
    text: 'What is your biological sex?',
    hint: 'male / female',
    validate(v) {
      if (!['male', 'female'].includes(v.trim().toLowerCase())) return 'Answer must be male or female.';
      return null;
    },
    parse(v) { return v.trim().toLowerCase(); },
  },
  'Q1.3': {
    text: 'What is your height?',
    hint: "e.g. 175 (cm)  or  5'11\"  or  5 11",
    validate(v) {
      const cm = parseHeight(v);
      if (cm === null || cm < 100 || cm > 250) return 'Height must be between 100–250 cm (or equivalent in ft/in).';
      return null;
    },
    parse(v) { return parseHeight(v); },
  },
  'Q1.4': {
    text: 'What is your current weight?',
    hint: 'e.g. 75 (kg)  or  165 lbs',
    validate(v) {
      const kg = parseWeight(v);
      if (kg === null || kg < 30 || kg > 300) return 'Weight must be between 30–300 kg (or equivalent in lbs).';
      return null;
    },
    parse(v) { return parseWeight(v); },
  },

  'Q2.1': {
    text: 'What is your main goal?',
    hint: 'fat_loss / muscle_gain / strength / general_fitness',
    validate(v) {
      const valid = ['fat_loss', 'muscle_gain', 'strength', 'general_fitness'];
      if (!valid.includes(v.trim().toLowerCase())) return `Answer must be one of: ${valid.join(', ')}.`;
      return null;
    },
    parse(v) { return v.trim().toLowerCase(); },
  },
  'Q2.2': {
    text: 'How soon do you want results?',
    hint: 'asap / 3_months / 6_months / no_rush',
    validate(v) {
      const valid = ['asap', '3_months', '6_months', 'no_rush'];
      if (!valid.includes(v.trim().toLowerCase())) return `Answer must be one of: ${valid.join(', ')}.`;
      return null;
    },
    parse(v) { return v.trim().toLowerCase(); },
  },

  'Q3.1': {
    text: 'How long have you been training consistently?',
    hint: 'never / <6_months / 6-18_months / 18+_months',
    validate(v) {
      const valid = ['never', '<6_months', '6-18_months', '18+_months'];
      if (!valid.includes(v.trim().toLowerCase())) return `Answer must be one of: ${valid.join(', ')}.`;
      return null;
    },
    parse(v) { return v.trim().toLowerCase(); },
  },
  'Q3.2': {
    text: 'What does your current routine look like?',
    hint: 'Describe days per week, type of training, and how consistent you are.',
    validate() { return null; },
    parse(v) { return v.trim(); },
  },
  'Q3.3': {
    text: 'How confident are you in your current programming?',
    hint: 'not_confident / somewhat / very_confident',
    validate(v) {
      const valid = ['not_confident', 'somewhat', 'very_confident'];
      if (!valid.includes(v.trim().toLowerCase())) return `Answer must be one of: ${valid.join(', ')}.`;
      return null;
    },
    parse(v) { return v.trim().toLowerCase(); },
  },

  'Q4.1': {
    text: 'Do you have any injuries or physical limitations?',
    hint: 'yes / no',
    validate(v) {
      if (!['yes', 'no'].includes(v.trim().toLowerCase())) return 'Answer must be yes or no.';
      return null;
    },
    parse(v) { return v.trim().toLowerCase(); },
  },
  'Q4.1a': {
    text: 'Describe your injuries or limitations briefly.',
    hint: 'e.g. bad left knee, lower back pain, shoulder impingement',
    validate() { return null; },
    parse(v) { return v.trim(); },
  },
  'Q4.2': {
    text: 'What equipment do you have access to?',
    hint: 'no_equipment / home_basic / home_full / gym',
    validate(v) {
      const valid = ['no_equipment', 'home_basic', 'home_full', 'gym'];
      if (!valid.includes(v.trim().toLowerCase())) return `Answer must be one of: ${valid.join(', ')}.`;
      return null;
    },
    parse(v) { return v.trim().toLowerCase(); },
  },
  'Q4.3': {
    text: 'How many days per week can you train?',
    hint: '2 / 3 / 4 / 5 / 6',
    validate(v) {
      const n = parseInt(v, 10);
      if (isNaN(n) || n < 2 || n > 6) return 'Training days must be between 2 and 6.';
      return null;
    },
    parse(v) { return parseInt(v, 10); },
  },

  'Q5.1': {
    text: 'How would you rate your sleep quality on average?',
    hint: 'poor / average / good',
    validate(v) {
      const valid = ['poor', 'average', 'good'];
      if (!valid.includes(v.trim().toLowerCase())) return `Answer must be one of: ${valid.join(', ')}.`;
      return null;
    },
    parse(v) { return v.trim().toLowerCase(); },
  },
  'Q5.2': {
    text: 'How would you rate your daily stress level?',
    hint: 'low / moderate / high',
    validate(v) {
      const valid = ['low', 'moderate', 'high'];
      if (!valid.includes(v.trim().toLowerCase())) return `Answer must be one of: ${valid.join(', ')}.`;
      return null;
    },
    parse(v) { return v.trim().toLowerCase(); },
  },
  'Q5.3': {
    text: 'Outside of planned workouts, how active are you day-to-day?',
    hint: 'sedentary / lightly_active / moderately_active / very_active',
    validate(v) {
      const valid = ['sedentary', 'lightly_active', 'moderately_active', 'very_active'];
      if (!valid.includes(v.trim().toLowerCase())) return `Answer must be one of: ${valid.join(', ')}.`;
      return null;
    },
    parse(v) { return v.trim().toLowerCase(); },
  },

  'Q6.1': {
    text: 'Have you tracked calories or macros before?',
    hint: 'never / tried_briefly / consistently',
    validate(v) {
      const valid = ['never', 'tried_briefly', 'consistently'];
      if (!valid.includes(v.trim().toLowerCase())) return `Answer must be one of: ${valid.join(', ')}.`;
      return null;
    },
    parse(v) { return v.trim().toLowerCase(); },
  },
  'Q6.2': {
    text: 'Do you follow any specific diet?',
    hint: 'none / vegetarian / vegan / keto / halal / gluten_free / other',
    validate(v) {
      const valid = ['none', 'vegetarian', 'vegan', 'keto', 'halal', 'gluten_free', 'other'];
      if (!valid.includes(v.trim().toLowerCase())) return `Answer must be one of: ${valid.join(', ')}.`;
      return null;
    },
    parse(v) { return v.trim().toLowerCase(); },
  },
  'Q6.3': {
    text: 'Are you willing to track food intake?',
    hint: 'yes / loosely / no',
    validate(v) {
      const valid = ['yes', 'loosely', 'no'];
      if (!valid.includes(v.trim().toLowerCase())) return `Answer must be one of: ${valid.join(', ')}.`;
      return null;
    },
    parse(v) { return v.trim().toLowerCase(); },
  },
};

// ─── Unit Parsers ─────────────────────────────────────────────────────────────

function parseHeight(input) {
  const s = String(input).trim();

  // ft + in: 5'11", 5'11, 5 11, 5ft 11in, 5ft11in
  const ftIn = s.match(/^(\d+)\s*(?:ft|'|feet)?\s*(\d+)\s*(?:in|"|inches?)?$/i);
  if (ftIn) {
    return Math.round(parseInt(ftIn[1], 10) * 30.48 + parseInt(ftIn[2], 10) * 2.54);
  }

  // ft only: 6ft, 6', 6 ft
  const ftOnly = s.match(/^(\d+(?:\.\d+)?)\s*(?:ft|'|feet)$/i);
  if (ftOnly) {
    return Math.round(parseFloat(ftOnly[1]) * 30.48);
  }

  // cm or bare number
  const cm = s.match(/^(\d+(?:\.\d+)?)\s*(?:cm|centimetres?|centimeters?)?$/i);
  if (cm) {
    return Math.round(parseFloat(cm[1]));
  }

  return null;
}

function parseWeight(input) {
  const s = String(input).trim();

  // lbs / pounds
  const lbs = s.match(/^(\d+(?:\.\d+)?)\s*(?:lbs?|pounds?)$/i);
  if (lbs) {
    return Math.round(parseFloat(lbs[1]) * 0.453592 * 10) / 10;
  }

  // kg or bare number
  const kg = s.match(/^(\d+(?:\.\d+)?)\s*(?:kg|kilograms?)?$/i);
  if (kg) {
    return Math.round(parseFloat(kg[1]) * 10) / 10;
  }

  return null;
}

// ─── Derived Values ───────────────────────────────────────────────────────────

function deriveExperience(q3_1) {
  if (!q3_1 || q3_1 === 'never' || q3_1 === '<6_months') return 'beginner';
  if (q3_1 === '6-18_months') return 'intermediate';
  if (q3_1 === '18+_months') return 'advanced';
  return 'beginner';
}

function detectConsistentRoutine(q3_2) {
  if (!q3_2) return false;
  return /(\d+\s*(?:days?|times?|x)\s*(?:a|per)?\s*week|daily|every\s+day|consistent|regularly)/i.test(q3_2);
}

function parseLimitations(text) {
  return text
    .split(/[,;&\n]+|\band\b/i)
    .map(s => s.trim())
    .filter(s => s.length > 0);
}

// ─── Confidence Scoring ───────────────────────────────────────────────────────

function calculateConfidenceScore(session) {
  const a = session.answers;
  let score = 0;

  // Block completions
  const b1 = a['Q1.1'] != null && a['Q1.2'] != null && a['Q1.3'] != null && a['Q1.4'] != null;
  if (b1) score += 15;

  const b2 = a['Q2.1'] != null && a['Q2.2'] != null;
  if (b2) score += 15;

  const exp = deriveExperience(a['Q3.1']);
  const b3 = a['Q3.1'] != null && a['Q3.2'] != null &&
    (exp === 'beginner' || a['Q3.3'] != null);
  if (b3) score += 15;

  const b4 = a['Q4.1'] != null &&
    (a['Q4.1'] !== 'yes' || a['Q4.1a'] != null) &&
    a['Q4.2'] != null && a['Q4.3'] != null;
  if (b4) score += 20;

  const b5 = a['Q5.1'] != null && a['Q5.2'] != null && a['Q5.3'] != null;
  if (b5) score += 10;

  const b6 = a['Q6.1'] != null && a['Q6.2'] != null && a['Q6.3'] != null;
  if (b6) score += 10;

  // Bonuses
  if (exp === 'advanced' && a['Q3.3'] === 'very_confident') score += 5;
  if (a['Q4.1'] === 'no') score += 5;
  if (detectConsistentRoutine(a['Q3.2'])) score += 5;

  // Deductions
  score -= session.skippedBlocks.length * 5;
  score -= session.unclearCount * 3;

  return Math.max(0, Math.min(100, score));
}

// ─── Question Sequencer ───────────────────────────────────────────────────────
// Returns the next question ID to ask, or null when onboarding is complete.

function getNextQuestionId(session) {
  const a = session.answers;

  // Block 1 — always required
  if (a['Q1.1'] == null) return 'Q1.1';
  if (a['Q1.2'] == null) return 'Q1.2';
  if (a['Q1.3'] == null) return 'Q1.3';
  if (a['Q1.4'] == null) return 'Q1.4';

  // Block 2 — always required
  if (a['Q2.1'] == null) return 'Q2.1';
  if (a['Q2.2'] == null) return 'Q2.2';

  // Block 3 — always required
  if (a['Q3.1'] == null) return 'Q3.1';
  if (a['Q3.2'] == null) return 'Q3.2';
  const exp = deriveExperience(a['Q3.1']);
  if ((exp === 'intermediate' || exp === 'advanced') && a['Q3.3'] == null) return 'Q3.3';

  // Block 4 — always required
  if (a['Q4.1'] == null) return 'Q4.1';
  if (a['Q4.1'] === 'yes' && a['Q4.1a'] == null) return 'Q4.1a';
  if (a['Q4.2'] == null) return 'Q4.2';
  if (a['Q4.3'] == null) return 'Q4.3';

  // Early stop: confidence >= 80 after block 4
  if (calculateConfidenceScore(session) >= 80) return null;

  // Block 5 — lifestyle
  if (a['Q5.1'] == null) return 'Q5.1';
  if (a['Q5.2'] == null) return 'Q5.2';
  if (a['Q5.3'] == null) return 'Q5.3';

  // Early stop: confidence >= 85 after block 5
  if (calculateConfidenceScore(session) >= 85) return null;

  // Block 6 — nutrition
  if (a['Q6.1'] == null) return 'Q6.1';
  if (a['Q6.2'] == null) return 'Q6.2';
  if (a['Q6.3'] == null) return 'Q6.3';

  return null; // all blocks complete
}

// ─── Branching Flags ──────────────────────────────────────────────────────────
// Applied immediately when an answer is stored.

function applyBranchingFlags(session, questionId, value) {
  switch (questionId) {
    case 'Q2.1':
      session.flags.calorie_deficit_mode = value === 'fat_loss';
      session.flags.calorie_surplus_mode = value === 'muscle_gain';
      break;
    case 'Q2.2':
      session.flags.urgency_high = value === 'asap';
      break;
    case 'Q3.1':
      if (deriveExperience(value) === 'beginner') {
        session.flags.needs_technique_focus = true;
      }
      break;
    case 'Q4.1':
      session.flags.injury_present = value === 'yes';
      break;
    case 'Q4.1a':
      session.limitations = parseLimitations(value);
      break;
    case 'Q5.2':
      // recovery_risk: poor sleep + high stress
      if (session.answers['Q5.1'] === 'poor' && value === 'high') {
        session.flags.recovery_risk = true;
      }
      break;
    default:
      break;
  }

  // requires_modified_program: injury + beginner (re-evaluate after every answer)
  if (
    session.flags.injury_present &&
    deriveExperience(session.answers['Q3.1']) === 'beginner'
  ) {
    session.flags.requires_modified_program = true;
  }
}

// ─── Progress Estimate ────────────────────────────────────────────────────────
// Rough fraction of expected questions answered. Never reaches 1.0 mid-flow.

const TYPICAL_QUESTION_COUNT = 14; // blocks 1-4 (13 max) + some of 5/6

function calculateProgress(session) {
  const answered = Object.keys(session.answers).length;
  return Math.min(Math.round((answered / TYPICAL_QUESTION_COUNT) * 100) / 100, 0.99);
}

// ─── Profile Builder ──────────────────────────────────────────────────────────
// Assembles the full profile JSON per shared/schema.md on onboarding completion.

const ACTIVITY_MULTIPLIERS = {
  sedentary: 1.2,
  lightly_active: 1.375,
  moderately_active: 1.55,
  very_active: 1.725,
};

function buildProfile(session, userId) {
  const a = session.answers;
  const now = new Date().toISOString();

  const experience = deriveExperience(a['Q3.1']);

  // Training days — apply equipment and recovery_risk caps
  let trainingDays = a['Q4.3'];
  if (a['Q4.2'] === 'no_equipment' && trainingDays > 4) trainingDays = 4;
  if (session.flags.recovery_risk && trainingDays > 2) trainingDays -= 1;

  // Lifestyle defaults when block 5 was skipped
  const activityLevel = a['Q5.3'] || 'moderately_active';
  const sleepQuality  = a['Q5.1'] || 'average';
  const stressLevel   = a['Q5.2'] || 'moderate';

  // Nutrition defaults when block 6 was skipped
  let dietType = a['Q6.2'] || 'standard';
  if (dietType === 'none' || dietType === 'other') dietType = 'standard';

  let nutritionStyle;
  switch (a['Q6.3']) {
    case 'yes':     nutritionStyle = 'macro_tracking'; break;
    case 'loosely': nutritionStyle = 'portion_based';  break;
    default:        nutritionStyle = 'intuitive';       // 'no' or absent
  }

  // BMR — Mifflin-St Jeor (nutrition.md)
  const weightKg  = a['Q1.4'];
  const heightCm  = a['Q1.3'];
  const age       = a['Q1.1'];
  const sex       = a['Q1.2'];

  const bmrBase = (10 * weightKg) + (6.25 * heightCm) - (5 * age);
  const bmr = Math.round(sex === 'male' ? bmrBase + 5 : bmrBase - 161);

  // TDEE — activity multiplier
  const multiplier = ACTIVITY_MULTIPLIERS[activityLevel] || 1.55;
  const tdee = Math.round(bmr * multiplier);

  // Target calories — goal adjustment (nutrition.md)
  const goal = a['Q2.1'];
  let targetCalories;
  switch (goal) {
    case 'fat_loss':
      targetCalories = tdee - (session.flags.urgency_high ? 500 : 350);
      break;
    case 'muscle_gain':
      targetCalories = tdee + (session.flags.urgency_high ? 400 : 300);
      break;
    case 'strength':
      targetCalories = tdee + 100;
      break;
    default: // general_fitness
      targetCalories = tdee;
  }

  // Track which optional fields were inferred from defaults
  const inferredFields = [];
  if (!a['Q5.3']) inferredFields.push('activity_level');
  if (!a['Q5.1']) inferredFields.push('sleep_quality');
  if (!a['Q5.2']) inferredFields.push('stress_level');
  if (!a['Q6.3']) inferredFields.push('nutrition_style');
  if (!a['Q6.2']) inferredFields.push('diet_type');

  const confidenceScore = calculateConfidenceScore(session);

  return {
    profile: {
      // Meta
      schema_version:  '1.0',
      plan_version:    1,
      created_at:      now,
      last_updated:    now,
      tier:            session.tier,

      // Identity
      user_id: userId,
      name:    null,

      // Biometrics (stored in canonical metric units)
      age,
      sex,
      height_cm:  heightCm,
      weight_kg:  weightKg,

      // Goal
      goal,
      urgency: a['Q2.2'],

      // Training
      experience,
      training_days: trainingDays,
      equipment:     a['Q4.2'],

      // Limitations
      limitations: session.limitations,

      // Lifestyle
      activity_level: activityLevel,
      sleep_quality:  sleepQuality,
      stress_level:   stressLevel,

      // Nutrition
      nutrition_style:   nutritionStyle,
      diet_type:         dietType,
      food_dislikes:     [],
      cooking_skill:     'medium',
      prep_time_max_min: 30,

      // Derived
      estimated_bmr:    bmr,
      estimated_tdee:   tdee,
      target_calories:  targetCalories,

      // Flags
      flags: { ...session.flags },

      // Confidence
      confidence_score: confidenceScore,
      inferred_fields:  inferredFields,

      // Version history — initial onboarding entry
      change_log: [
        {
          version:       1,
          timestamp:     now,
          trigger:       'onboarding',
          check_in_week: null,
          changes: [
            {
              field:  'plan_version',
              from:   null,
              to:     1,
              reason: 'Initial profile created from onboarding',
            },
          ],
        },
      ],
    },
  };
}

// ─── Skip Helpers ─────────────────────────────────────────────────────────────

const BLOCK_RANGES = {
  1: ['Q1.1', 'Q1.2', 'Q1.3', 'Q1.4'],
  2: ['Q2.1', 'Q2.2'],
  3: ['Q3.1', 'Q3.2', 'Q3.3'],
  4: ['Q4.1', 'Q4.1a', 'Q4.2', 'Q4.3'],
  5: ['Q5.1', 'Q5.2', 'Q5.3'],
  6: ['Q6.1', 'Q6.2', 'Q6.3'],
};

function blockForQuestion(questionId) {
  for (const [block, ids] of Object.entries(BLOCK_RANGES)) {
    if (ids.includes(questionId)) return parseInt(block, 10);
  }
  return null;
}

// Mark all questions in the current block as skipped (sentinel) so the
// sequencer advances past them. Blocks 1–4 cannot be meaningfully skipped
// (required), but we still honour the user's intent and fill with defaults.
function skipToNextBlock(session, currentQuestionId) {
  const block = blockForQuestion(currentQuestionId);
  if (block == null) return;
  const ids = BLOCK_RANGES[block];
  for (const id of ids) {
    if (session.answers[id] == null) {
      session.answers[id] = '__skipped__';
    }
  }
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Start a new onboarding session.
 * Returns the first question and a session_token for subsequent calls.
 */
function startSession(userId, tier) {
  const session = createSession(userId, tier);
  const firstId = getNextQuestionId(session);
  const q = QUESTIONS[firstId];

  return {
    session_token: session.sessionToken,
    next_question: { id: firstId, text: q.text, hint: q.hint },
    progress: 0,
  };
}

/**
 * Process one answer and return the next state.
 *
 * Returns one of:
 *   { session_token, next_question: { id, text, hint }, progress }   — in progress
 *   { session_token, profile }                                        — complete
 *   { error, message }                                                — error
 *   { session_token, validation_error, repeat_question }             — bad answer
 */
function processAnswer({ userId, questionId, answer, sessionToken, tier }) {
  // ── Session resolution ───────────────────────────────────────────
  let session;
  if (sessionToken) {
    session = getSession(sessionToken);
    if (!session) {
      return {
        error: 'session_not_found',
        message: 'Session expired or not found. Start a new session.',
      };
    }
    if (session.userId !== userId) {
      return { error: 'auth_failed', message: 'Session does not belong to this user.' };
    }
  } else {
    session = createSession(userId, tier);
  }

  // ── "skip" shortcut ──────────────────────────────────────────────
  if (typeof answer === 'string' && answer.trim().toLowerCase() === 'skip') {
    const block = blockForQuestion(questionId);
    if (block != null && !session.skippedBlocks.includes(block)) {
      session.skippedBlocks.push(block);
    }
    skipToNextBlock(session, questionId);
    const nextId = getNextQuestionId(session);
    if (!nextId) {
      const profile = buildProfile(session, userId);
      deleteSession(session.sessionToken);
      return { session_token: session.sessionToken, profile };
    }
    const q = QUESTIONS[nextId];
    return {
      session_token: session.sessionToken,
      next_question: { id: nextId, text: q.text, hint: q.hint },
      progress: calculateProgress(session),
    };
  }

  // ── Validate question ID ─────────────────────────────────────────
  const questionDef = QUESTIONS[questionId];
  if (!questionDef) {
    return { error: 'invalid_question', message: `Unknown question ID: ${questionId}` };
  }

  // ── Enforce ordering ─────────────────────────────────────────────
  const expected = getNextQuestionId(session);
  if (expected === null) {
    // Already complete — idempotent: return the profile again
    const profile = buildProfile(session, userId);
    return { session_token: session.sessionToken, profile };
  }
  if (questionId !== expected) {
    return {
      error: 'question_out_of_order',
      message: `Expected ${expected}, received ${questionId}.`,
    };
  }

  // ── Validate answer ──────────────────────────────────────────────
  const validationError = questionDef.validate(String(answer));
  if (validationError) {
    session.unclearCount += 1;
    return {
      session_token: session.sessionToken,
      validation_error: validationError,
      repeat_question: { id: questionId, text: questionDef.text, hint: questionDef.hint },
    };
  }

  // ── Store parsed answer and apply branching flags ────────────────
  const parsed = questionDef.parse(String(answer));
  session.answers[questionId] = parsed;
  applyBranchingFlags(session, questionId, parsed);

  // ── Determine next state ─────────────────────────────────────────
  const nextId = getNextQuestionId(session);

  if (!nextId) {
    const profile = buildProfile(session, userId);
    deleteSession(session.sessionToken);
    return { session_token: session.sessionToken, profile };
  }

  const next = QUESTIONS[nextId];
  return {
    session_token: session.sessionToken,
    next_question: { id: nextId, text: next.text, hint: next.hint },
    progress: calculateProgress(session),
  };
}

module.exports = { startSession, processAnswer };
