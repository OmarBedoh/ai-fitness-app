'use strict';

// Plan service — deterministic implementation.
// Ref: skills/plan-generator/SKILL.md  (validate → generate → write change_log)
// Ref: rules/fitness.md                (splits, RPE, exercise selection, progressive overload)
// Ref: rules/nutrition.md              (macros, meal structure)
// Ref: shared/schema.md                (required fields, change_log format)

const { getProfile, updateProfile } = require('./profileStore');
const { setPlan }                   = require('./planStore');
const { computeMacros }             = require('./nutritionUtils');

// ── Exercise library ──────────────────────────────────────────────────────────
// equipment: which equipment tiers can use this exercise
// loads:     body areas engaged (used to filter against limitations)
// lower:     true = lower-body dominant (10% max weight increase vs 5% upper)

const EXERCISES = [
  // QUADS
  { name: 'Barbell Back Squat',    muscle: 'quads',       type: 'compound',  lower: true,  equipment: ['gym','home_full'],                          loads: ['knee','lower_back','hip'] },
  { name: 'Goblet Squat',          muscle: 'quads',       type: 'compound',  lower: true,  equipment: ['gym','home_full','home_basic'],              loads: ['knee','hip'] },
  { name: 'Leg Press',             muscle: 'quads',       type: 'compound',  lower: true,  equipment: ['gym'],                                       loads: ['knee','hip'] },
  { name: 'Bulgarian Split Squat', muscle: 'quads',       type: 'compound',  lower: true,  equipment: ['gym','home_full','home_basic','no_equipment'], loads: ['knee','hip'] },
  { name: 'Bodyweight Squat',      muscle: 'quads',       type: 'compound',  lower: true,  equipment: ['gym','home_full','home_basic','no_equipment'], loads: ['knee','hip'] },
  { name: 'Dumbbell Lunge',        muscle: 'quads',       type: 'compound',  lower: true,  equipment: ['gym','home_full','home_basic'],              loads: ['knee','hip'] },
  { name: 'Step-Up',               muscle: 'quads',       type: 'accessory', lower: true,  equipment: ['gym','home_full','home_basic','no_equipment'], loads: ['knee','hip'] },
  { name: 'Leg Extension',         muscle: 'quads',       type: 'accessory', lower: true,  equipment: ['gym'],                                       loads: ['knee'] },

  // HAMSTRINGS
  { name: 'Romanian Deadlift',     muscle: 'hamstrings',  type: 'compound',  lower: true,  equipment: ['gym','home_full'],                          loads: ['lower_back','hip'] },
  { name: 'Dumbbell RDL',          muscle: 'hamstrings',  type: 'compound',  lower: true,  equipment: ['gym','home_full','home_basic'],              loads: ['lower_back','hip'] },
  { name: 'Leg Curl',              muscle: 'hamstrings',  type: 'accessory', lower: true,  equipment: ['gym'],                                       loads: ['knee'] },
  { name: 'Nordic Curl',           muscle: 'hamstrings',  type: 'accessory', lower: true,  equipment: ['gym','home_full','home_basic','no_equipment'], loads: ['knee'] },
  { name: 'Swiss Ball Leg Curl',   muscle: 'hamstrings',  type: 'accessory', lower: true,  equipment: ['gym','home_full','home_basic','no_equipment'], loads: ['knee'] },

  // GLUTES
  { name: 'Barbell Hip Thrust',    muscle: 'glutes',      type: 'compound',  lower: true,  equipment: ['gym','home_full'],                          loads: ['hip','lower_back'] },
  { name: 'Hip Thrust',            muscle: 'glutes',      type: 'compound',  lower: true,  equipment: ['gym','home_full','home_basic','no_equipment'], loads: ['hip'] },
  { name: 'Glute Bridge',          muscle: 'glutes',      type: 'accessory', lower: true,  equipment: ['gym','home_full','home_basic','no_equipment'], loads: ['hip'] },
  { name: 'Cable Kickback',        muscle: 'glutes',      type: 'accessory', lower: true,  equipment: ['gym'],                                       loads: ['hip'] },
  { name: 'Sumo Deadlift',         muscle: 'glutes',      type: 'compound',  lower: true,  equipment: ['gym','home_full'],                          loads: ['lower_back','hip','knee'] },

  // CHEST
  { name: 'Barbell Bench Press',   muscle: 'chest',       type: 'compound',  lower: false, equipment: ['gym','home_full'],                          loads: ['shoulder','elbow','wrist'] },
  { name: 'Dumbbell Bench Press',  muscle: 'chest',       type: 'compound',  lower: false, equipment: ['gym','home_full','home_basic'],              loads: ['shoulder','elbow'] },
  { name: 'Incline DB Press',      muscle: 'chest',       type: 'compound',  lower: false, equipment: ['gym','home_full','home_basic'],              loads: ['shoulder','elbow'] },
  { name: 'Push-Up',               muscle: 'chest',       type: 'compound',  lower: false, equipment: ['gym','home_full','home_basic','no_equipment'], loads: ['shoulder','elbow','wrist'] },
  { name: 'Decline Push-Up',       muscle: 'chest',       type: 'compound',  lower: false, equipment: ['gym','home_full','home_basic','no_equipment'], loads: ['shoulder','wrist'] },
  { name: 'Dumbbell Fly',          muscle: 'chest',       type: 'accessory', lower: false, equipment: ['gym','home_full','home_basic'],              loads: ['shoulder','elbow'] },
  { name: 'Cable Chest Fly',       muscle: 'chest',       type: 'accessory', lower: false, equipment: ['gym'],                                       loads: ['shoulder'] },

  // BACK
  { name: 'Barbell Deadlift',      muscle: 'back',        type: 'compound',  lower: false, equipment: ['gym','home_full'],                          loads: ['lower_back','hip','knee','wrist'] },
  { name: 'Barbell Row',           muscle: 'back',        type: 'compound',  lower: false, equipment: ['gym','home_full'],                          loads: ['lower_back','shoulder','elbow'] },
  { name: 'Dumbbell Row',          muscle: 'back',        type: 'compound',  lower: false, equipment: ['gym','home_full','home_basic'],              loads: ['lower_back','shoulder','elbow'] },
  { name: 'Pull-Up',               muscle: 'back',        type: 'compound',  lower: false, equipment: ['gym','home_full','home_basic','no_equipment'], loads: ['shoulder','elbow','wrist'] },
  { name: 'Lat Pulldown',          muscle: 'back',        type: 'compound',  lower: false, equipment: ['gym'],                                       loads: ['shoulder','elbow'] },
  { name: 'Inverted Row',          muscle: 'back',        type: 'compound',  lower: false, equipment: ['gym','home_full','home_basic','no_equipment'], loads: ['shoulder','elbow'] },
  { name: 'Cable Row',             muscle: 'back',        type: 'compound',  lower: false, equipment: ['gym'],                                       loads: ['lower_back','shoulder','elbow'] },
  { name: 'Face Pull',             muscle: 'back',        type: 'accessory', lower: false, equipment: ['gym'],                                       loads: ['shoulder','elbow'] },

  // SHOULDERS
  { name: 'Barbell Overhead Press', muscle: 'shoulders',  type: 'compound',  lower: false, equipment: ['gym','home_full'],                          loads: ['shoulder','elbow','wrist','lower_back'] },
  { name: 'DB Overhead Press',      muscle: 'shoulders',  type: 'compound',  lower: false, equipment: ['gym','home_full','home_basic'],              loads: ['shoulder','elbow'] },
  { name: 'Pike Push-Up',           muscle: 'shoulders',  type: 'compound',  lower: false, equipment: ['gym','home_full','home_basic','no_equipment'], loads: ['shoulder','wrist'] },
  { name: 'Lateral Raise',          muscle: 'shoulders',  type: 'accessory', lower: false, equipment: ['gym','home_full','home_basic'],              loads: ['shoulder','elbow'] },
  { name: 'Rear Delt Fly',          muscle: 'shoulders',  type: 'accessory', lower: false, equipment: ['gym','home_full','home_basic'],              loads: ['shoulder','elbow'] },
  { name: 'Front Raise',            muscle: 'shoulders',  type: 'accessory', lower: false, equipment: ['gym','home_full','home_basic'],              loads: ['shoulder','elbow'] },

  // BICEPS
  { name: 'Chin-Up',               muscle: 'biceps',      type: 'compound',  lower: false, equipment: ['gym','home_full','home_basic','no_equipment'], loads: ['shoulder','elbow','wrist'] },
  { name: 'Barbell Curl',          muscle: 'biceps',      type: 'accessory', lower: false, equipment: ['gym','home_full'],                          loads: ['elbow','wrist'] },
  { name: 'Dumbbell Curl',         muscle: 'biceps',      type: 'accessory', lower: false, equipment: ['gym','home_full','home_basic'],              loads: ['elbow'] },
  { name: 'Hammer Curl',           muscle: 'biceps',      type: 'accessory', lower: false, equipment: ['gym','home_full','home_basic'],              loads: ['elbow','wrist'] },
  { name: 'Incline DB Curl',       muscle: 'biceps',      type: 'accessory', lower: false, equipment: ['gym','home_full','home_basic'],              loads: ['elbow','shoulder'] },

  // TRICEPS
  { name: 'Dip',                   muscle: 'triceps',     type: 'compound',  lower: false, equipment: ['gym','home_full','home_basic','no_equipment'], loads: ['shoulder','elbow','wrist'] },
  { name: 'Close-Grip Bench Press',muscle: 'triceps',     type: 'compound',  lower: false, equipment: ['gym','home_full'],                          loads: ['shoulder','elbow','wrist'] },
  { name: 'Skull Crusher',         muscle: 'triceps',     type: 'accessory', lower: false, equipment: ['gym','home_full'],                          loads: ['elbow','wrist'] },
  { name: 'Tricep Pushdown',       muscle: 'triceps',     type: 'accessory', lower: false, equipment: ['gym'],                                       loads: ['elbow','shoulder'] },
  { name: 'DB Overhead Tricep Ext',muscle: 'triceps',     type: 'accessory', lower: false, equipment: ['gym','home_full','home_basic'],              loads: ['elbow','shoulder'] },
  { name: 'Close-Grip Push-Up',    muscle: 'triceps',     type: 'accessory', lower: false, equipment: ['gym','home_full','home_basic','no_equipment'], loads: ['elbow','wrist','shoulder'] },

  // CORE
  { name: 'Plank',                 muscle: 'core',        type: 'accessory', lower: false, equipment: ['gym','home_full','home_basic','no_equipment'], loads: ['shoulder','wrist'] },
  { name: 'Hanging Leg Raise',     muscle: 'core',        type: 'accessory', lower: false, equipment: ['gym','home_full','home_basic','no_equipment'], loads: ['shoulder'] },
  { name: 'Ab Wheel Rollout',      muscle: 'core',        type: 'accessory', lower: false, equipment: ['gym','home_full','home_basic'],              loads: ['shoulder','lower_back'] },
  { name: 'Cable Crunch',          muscle: 'core',        type: 'accessory', lower: false, equipment: ['gym'],                                       loads: ['lower_back'] },
  { name: 'Dead Bug',              muscle: 'core',        type: 'accessory', lower: false, equipment: ['gym','home_full','home_basic','no_equipment'], loads: [] },
];

// ── Equipment access hierarchy ────────────────────────────────────────────────
const EQUIPMENT_ACCESS = {
  gym:          ['gym', 'home_full', 'home_basic', 'no_equipment'],
  home_full:    ['home_full', 'home_basic', 'no_equipment'],
  home_basic:   ['home_basic', 'no_equipment'],
  no_equipment: ['no_equipment'],
};

// ── Split session templates ───────────────────────────────────────────────────
// Ref: rules/fitness.md → Training Splits by Profile
// primary: muscle groups that get compound exercises
// secondary: muscle groups that get accessory exercises
const SPLIT_SESSIONS = {
  'Full Body x2': [
    { focus: 'Full Body A', primary: ['quads','chest','back'],             secondary: ['shoulders','core'] },
    { focus: 'Full Body B', primary: ['hamstrings','glutes','back','chest'], secondary: ['shoulders','core'] },
  ],
  'Full Body x3': [
    { focus: 'Full Body A', primary: ['quads','chest','back'],              secondary: ['shoulders','core'] },
    { focus: 'Full Body B', primary: ['hamstrings','glutes','back'],        secondary: ['chest','core'] },
    { focus: 'Full Body C', primary: ['quads','chest','shoulders'],         secondary: ['biceps','triceps'] },
  ],
  'Full Body x4': [
    { focus: 'Full Body A',  primary: ['quads','chest','back'],             secondary: ['shoulders','core'] },
    { focus: 'Full Body B',  primary: ['hamstrings','glutes','back'],       secondary: ['chest','core'] },
    { focus: 'Full Body A+', primary: ['quads','chest','shoulders'],        secondary: ['triceps','core'] },
    { focus: 'Full Body B+', primary: ['hamstrings','glutes','back'],       secondary: ['biceps','core'] },
  ],
  'Full Body + Specialization': [
    { focus: 'Full Body A',       primary: ['quads','chest','back'],        secondary: ['shoulders','core'] },
    { focus: 'Full Body B',       primary: ['hamstrings','glutes','back'],  secondary: ['chest','core'] },
    { focus: 'Specialization',    primary: ['biceps','triceps'],            secondary: ['shoulders','chest'] },
    { focus: 'Full Body A+',      primary: ['quads','chest','back'],        secondary: ['core'] },
    { focus: 'Full Body B+',      primary: ['hamstrings','glutes','back'],  secondary: ['core'] },
  ],
  'Upper/Lower': [
    { focus: 'Upper', primary: ['chest','back','shoulders'],                secondary: ['biceps','triceps'] },
    { focus: 'Lower', primary: ['quads','hamstrings','glutes'],             secondary: ['core'] },
  ],
  'Upper/Lower x2': [
    { focus: 'Upper A', primary: ['chest','back','shoulders'],              secondary: ['triceps','biceps'] },
    { focus: 'Lower A', primary: ['quads','hamstrings','glutes'],           secondary: ['core'] },
    { focus: 'Upper B', primary: ['back','chest','shoulders'],              secondary: ['biceps','triceps'] },
    { focus: 'Lower B', primary: ['hamstrings','glutes','quads'],           secondary: ['core'] },
  ],
  'Push/Pull/Legs': [
    { focus: 'Push', primary: ['chest','shoulders','triceps'],              secondary: [] },
    { focus: 'Pull', primary: ['back','biceps'],                            secondary: [] },
    { focus: 'Legs', primary: ['quads','hamstrings','glutes'],              secondary: ['core'] },
  ],
  'PPL x2': [
    { focus: 'Push',  primary: ['chest','shoulders','triceps'],             secondary: [] },
    { focus: 'Pull',  primary: ['back','biceps'],                           secondary: [] },
    { focus: 'Legs',  primary: ['quads','hamstrings','glutes'],             secondary: ['core'] },
    { focus: 'Push+', primary: ['chest','shoulders','triceps'],             secondary: [] },
    { focus: 'Pull+', primary: ['back','biceps'],                           secondary: [] },
    { focus: 'Legs+', primary: ['hamstrings','glutes','quads'],             secondary: ['core'] },
  ],
  'PPL + Upper': [
    { focus: 'Push',  primary: ['chest','shoulders','triceps'],             secondary: [] },
    { focus: 'Pull',  primary: ['back','biceps'],                           secondary: [] },
    { focus: 'Legs',  primary: ['quads','hamstrings','glutes'],             secondary: ['core'] },
    { focus: 'Upper', primary: ['chest','back','shoulders'],                secondary: ['biceps','triceps'] },
    { focus: 'Push+', primary: ['chest','shoulders','triceps'],             secondary: [] },
  ],
  'PPL + Arms': [
    { focus: 'Push',  primary: ['chest','shoulders','triceps'],             secondary: [] },
    { focus: 'Pull',  primary: ['back','biceps'],                           secondary: [] },
    { focus: 'Legs',  primary: ['quads','hamstrings','glutes'],             secondary: ['core'] },
    { focus: 'Arms',  primary: ['biceps','triceps'],                        secondary: ['shoulders'] },
    { focus: 'Push+', primary: ['chest','shoulders','triceps'],             secondary: [] },
  ],
  'PPL or Upper/Lower/Full': [
    { focus: 'Push', primary: ['chest','shoulders','triceps'],              secondary: [] },
    { focus: 'Pull', primary: ['back','biceps'],                            secondary: [] },
    { focus: 'Legs', primary: ['quads','hamstrings','glutes'],              secondary: ['core'] },
  ],
};

// ── Split selection ───────────────────────────────────────────────────────────
// Ref: rules/fitness.md → Training Splits by Profile table
const SPLIT_MAP = {
  beginner: {
    2: 'Full Body x2',            3: 'Full Body x3',
    4: 'Full Body x4',            5: 'Full Body + Specialization',
    6: 'PPL x2',
  },
  intermediate: {
    2: 'Upper/Lower',             3: 'Push/Pull/Legs',
    4: 'Upper/Lower x2',          5: 'PPL + Upper',
    6: 'PPL x2',
  },
  advanced: {
    2: 'Upper/Lower',             3: 'PPL or Upper/Lower/Full',
    4: 'Upper/Lower x2',          5: 'PPL + Arms',
    6: 'PPL x2',
  },
};

// ── Training parameters ───────────────────────────────────────────────────────
// Ref: rules/fitness.md → RPE Scale + target RPE by goal + exercise selection rules
const EXERCISE_PARAMS = {
  fat_loss:        { compound: { sets: 3, reps: '10-12', rpe: 7 }, accessory: { sets: 3, reps: '12-15', rpe: 7 } },
  muscle_gain:     { compound: { sets: 4, reps: '6-10',  rpe: 8 }, accessory: { sets: 3, reps: '10-12', rpe: 8 } },
  strength:        { compound: { sets: 4, reps: '3-5',   rpe: 8 }, accessory: { sets: 3, reps: '6-8',   rpe: 8 } },
  general_fitness: { compound: { sets: 3, reps: '8-12',  rpe: 7 }, accessory: { sets: 3, reps: '10-15', rpe: 7 } },
};

// Rest seconds per movement type + goal
const REST_SECONDS = {
  compound:  { strength: 240, muscle_gain: 180, fat_loss: 120, general_fitness: 120 },
  accessory: { strength: 120, muscle_gain: 90,  fat_loss: 60,  general_fitness: 90  },
};

// ── Progression markers ───────────────────────────────────────────────────────
// Ref: rules/fitness.md → Progressive Overload Rules
const PROGRESSION = {
  beginner: {
    compound:  { trigger_rpe: 8, add_reps_first: true, max_weight_increase_upper_pct: 5, max_weight_increase_lower_pct: 10, stall_sessions: 2 },
    accessory: { trigger_rpe: 8, add_reps_first: true, max_weight_increase_upper_pct: 5, max_weight_increase_lower_pct: 5,  stall_sessions: 2 },
  },
  intermediate: {
    compound:  { trigger_rpe: 8, add_reps_first: true, max_weight_increase_upper_pct: 5, max_weight_increase_lower_pct: 10, stall_sessions: 2 },
    accessory: { trigger_rpe: 8, add_reps_first: true, max_weight_increase_upper_pct: 5, max_weight_increase_lower_pct: 5,  stall_sessions: 2 },
  },
  advanced: {
    compound:  { trigger_rpe: 8, add_reps_first: true, max_weight_increase_upper_pct: 2.5, max_weight_increase_lower_pct: 5, stall_sessions: 2 },
    accessory: { trigger_rpe: 8, add_reps_first: true, max_weight_increase_upper_pct: 2.5, max_weight_increase_lower_pct: 5, stall_sessions: 2 },
  },
};

// ── Exercise selection ────────────────────────────────────────────────────────

// Normalise a limitation string to match load keywords.
// e.g. "bad knees" → contains 'knee', "lower back pain" → contains 'lower_back' (as 'lower back')
function conflictsWithLimitations(loads, limitations) {
  return limitations.some(lim => {
    const l = lim.toLowerCase();
    return loads.some(load => l.includes(load.replace('_', ' ')) || l.includes(load));
  });
}

// Returns exercises for a muscle, filtered by equipment access and limitations.
// Sorted by name for determinism. Type filter is optional.
function filterExercises(muscle, equipment, limitations, type) {
  const allowed = EQUIPMENT_ACCESS[equipment] || EQUIPMENT_ACCESS.no_equipment;
  return EXERCISES
    .filter(e => e.muscle === muscle)
    .filter(e => type == null || e.type === type)
    .filter(e => e.equipment.some(eq => allowed.includes(eq)))
    .filter(e => !conflictsWithLimitations(e.loads, limitations))
    .sort((a, b) => a.name.localeCompare(b.name));
}

// Build a single exercise entry with sets/reps/rpe/rest/progression.
function buildEntry(ex, eParams, progMarkers, goal) {
  const restMap = ex.type === 'compound' ? REST_SECONDS.compound : REST_SECONDS.accessory;
  return {
    name:         ex.name,
    muscle_group: ex.muscle,
    sets:         eParams.sets,
    reps:         eParams.reps,
    rpe:          eParams.rpe,
    rest_seconds: restMap[goal] || (ex.type === 'compound' ? 180 : 90),
    progression:  {
      trigger_rpe:               progMarkers.trigger_rpe,
      add_reps_first:            progMarkers.add_reps_first,
      max_weight_increase_pct:   ex.lower
        ? progMarkers.max_weight_increase_lower_pct
        : progMarkers.max_weight_increase_upper_pct,
      stall_sessions:            progMarkers.stall_sessions,
    },
  };
}

// Build one training session from a template.
// sessionIndex is used as a deterministic offset so A/B sessions pick different exercises.
function buildSession(sessionDef, profile, sessionIndex) {
  const { focus, primary, secondary } = sessionDef;
  const { goal, experience, equipment, limitations } = profile;
  const params = EXERCISE_PARAMS[goal]    || EXERCISE_PARAMS.general_fitness;
  const prog   = PROGRESSION[experience]  || PROGRESSION.beginner;

  // Target: 4 exercises for beginner, 5 intermediate, 6 advanced (rule: 80% compound)
  const TARGET       = experience === 'beginner' ? 4 : experience === 'intermediate' ? 5 : 6;
  const MAX_ACCESSORY = Math.max(1, Math.floor(TARGET * 0.2));

  const entries    = [];
  const usedNames  = new Set();
  let accessCount  = 0;

  function pick(muscle, preferType, offset) {
    const pool = filterExercises(muscle, equipment, limitations)
      .filter(e => !usedNames.has(e.name));
    const typed = pool.filter(e => e.type === preferType);
    const source = typed.length > 0 ? typed : pool;
    return source.length > 0 ? source[offset % source.length] : null;
  }

  function add(muscle, preferType, eParams, pMarkers, offset) {
    if (entries.length >= TARGET) return;
    const ex = pick(muscle, preferType, offset);
    if (!ex) return;
    usedNames.add(ex.name);
    entries.push(buildEntry(ex, eParams, pMarkers, goal));
  }

  // Phase 1: one compound per primary muscle group
  primary.forEach((m, i) => add(m, 'compound', params.compound, prog.compound, sessionIndex + i));

  // Phase 2: accessories from secondary (up to MAX_ACCESSORY total)
  for (const [i, m] of secondary.entries()) {
    if (accessCount >= MAX_ACCESSORY || entries.length >= TARGET) break;
    add(m, 'accessory', params.accessory, prog.accessory, sessionIndex + i);
    accessCount++;
  }

  // Phase 3: fill remaining slots with additional compounds from primary
  for (const [i, m] of primary.entries()) {
    if (entries.length >= TARGET) break;
    add(m, 'compound', params.compound, prog.compound, sessionIndex + i + 10);
  }

  return { day: `Day ${sessionIndex + 1}`, focus, exercises: entries };
}

// ── Workout plan builder ──────────────────────────────────────────────────────

function buildWorkoutPlan(profile) {
  const { experience, training_days, flags } = profile;
  const splitName = SPLIT_MAP[experience]?.[training_days] || 'Full Body x3';
  const template  = SPLIT_SESSIONS[splitName];

  if (!template) {
    throw new Error(`No session template for split: ${splitName}`);
  }

  // Deload: reduce volume 40%, drop 1 RPE — triggered by recovery_risk flag
  // Ref: rules/fitness.md → Deload Protocol
  const deloadWeek = flags?.recovery_risk === true;

  const sessions = template
    .slice(0, training_days)
    .map((def, i) => {
      const session = buildSession(def, profile, i);
      if (deloadWeek) {
        session.exercises = session.exercises.map(ex => ({
          ...ex,
          sets: Math.max(1, Math.round(ex.sets * 0.6)),  // 40% volume reduction
          rpe:  Math.max(1, ex.rpe - 1),                  // drop 1 RPE point
        }));
      }
      return session;
    });

  const notes = [
    flags?.needs_technique_focus ? 'Focus on movement quality — technique before load.' : null,
    flags?.requires_modified_program ? 'Programme modified for reported limitations.' : null,
    deloadWeek ? 'Deload week: volume reduced 40%, intensity reduced 1 RPE point.' : null,
  ].filter(Boolean).join(' ') || '';

  return { split: splitName, sessions, deload_week: deloadWeek, notes };
}

// ── Nutrition plan (deterministic) ───────────────────────────────────────────
// TDEE + target_calories already computed in onboarding.
// Ref: rules/nutrition.md → Meal Structure

const MEAL_SLOTS = [
  { name: 'Breakfast', pct: 0.25 },
  { name: 'Lunch',     pct: 0.35 },
  { name: 'Dinner',    pct: 0.30 },
  { name: 'Snack',     pct: 0.10 },
];

function buildNutritionPlan(profile) {
  const { estimated_tdee, target_calories, goal, weight_kg, diet_type } = profile;
  const macros = computeMacros(target_calories, goal, weight_kg);

  const meals = MEAL_SLOTS.map(s => ({
    name:      s.name,
    calories:  Math.round(target_calories * s.pct),
    protein_g: Math.round(macros.protein_g * s.pct),
    carbs_g:   Math.round(macros.carbs_g   * s.pct),
    fat_g:     Math.round(macros.fat_g     * s.pct),
    foods:     [],
  }));

  return { tdee: estimated_tdee || 0, target_calories, macros, diet_type: diet_type || 'standard', meals };
}

// ── Profile validation ────────────────────────────────────────────────────────
// Ref: skills/plan-generator/SKILL.md → Step 1

const REQUIRED_FIELDS = [
  'schema_version','plan_version','created_at','last_updated','tier',
  'user_id','age','sex','height_cm','weight_kg',
  'goal','urgency','experience','training_days','equipment',
  'limitations','nutrition_style','diet_type',
  'estimated_bmr','estimated_tdee','target_calories',
  'confidence_score','inferred_fields',
];
const REQUIRED_FLAG_KEYS = [
  'injury_present','recovery_risk','needs_technique_focus',
  'requires_modified_program','calorie_deficit_mode',
  'calorie_surplus_mode','urgency_high',
];

function validateProfile(p) {
  const missing = [];
  for (const f of REQUIRED_FIELDS) {
    if (p[f] === null || p[f] === undefined || p[f] === '') missing.push(f);
  }
  for (const f of REQUIRED_FLAG_KEYS) {
    if (p.flags?.[f] === undefined) missing.push(`flags.${f}`);
  }
  return missing;
}

// ── Change log write ──────────────────────────────────────────────────────────
// Ref: skills/plan-generator/SKILL.md → Step 3

function writeInitialVersion(profile) {
  const now = new Date().toISOString();
  updateProfile(profile.user_id, {
    plan_version: 1,
    last_updated: now,
    change_log: [...(profile.change_log || []), {
      version:       1,
      timestamp:     now,
      trigger:       'onboarding',
      check_in_week: null,
      changes: [{
        field:  'plan_version',
        from:   null,
        to:     1,
        reason: 'Initial plan generated from onboarding profile',
      }],
    }],
  });
}

// ── Check-in driven plan generator ───────────────────────────────────────────
// Ref: DISPATCH: NEXT PHASE — PLAN GENERATOR IMPLEMENTATION
// Input: { user_id, goal, experience, days_per_week, check_in }
// Returns: { calories_target, protein_target, training_split, sessions_per_week, focus }
// No AI calls. Deterministic. Reads/writes in-memory stores only.

const CALORIE_DELTAS = {
  'increase calories': 200,
  'reduce calories':  -200,
  'maintain':          0,
};

const GOAL_FOCUS = {
  fat_loss:        'Fat Loss — Caloric Deficit + Hypertrophy',
  muscle_gain:     'Muscle Gain — Progressive Overload',
  maintenance:     'Maintenance — General Fitness',
  general_fitness: 'General Fitness — Balanced Training',
  strength:        'Strength — Intensity Focus',
};

// Map user-supplied goal → internal goal key (maintenance → general_fitness)
function normaliseGoal(goal) {
  return goal === 'maintenance' ? 'general_fitness' : goal;
}

const generateFromCheckIn = ({ user_id, goal: rawGoal, experience, days_per_week, check_in }) => {
  // ── Input validation ──────────────────────────────────────────────────────
  const errors = [];
  if (!user_id)                     errors.push('user_id');
  if (!rawGoal)                     errors.push('goal');
  if (!experience)                  errors.push('experience');
  if (!days_per_week)               errors.push('days_per_week');
  if (!check_in?.recommendation)    errors.push('check_in.recommendation');
  if (errors.length) {
    return { error: 'validation_failed', missing_fields: errors, message: 'Required fields missing.' };
  }

  const goal        = normaliseGoal(rawGoal);
  const days        = Math.min(6, Math.max(2, parseInt(days_per_week, 10)));
  const expKey      = ['beginner','intermediate','advanced'].includes(experience) ? experience : 'beginner';
  const recKey      = check_in.recommendation.toLowerCase().trim();
  const calorieDelta = CALORIE_DELTAS[recKey] ?? 0;

  // ── Base calories: read from stored profile, fall back to 2000 ─────────────
  const profile    = getProfile(user_id);
  const baseCalories = profile?.target_calories ?? 2000;
  const weightKg     = profile?.weight_kg ?? 70;

  const calories_target = Math.max(1200, baseCalories + calorieDelta);

  // ── Protein target (2.2g/kg floor applied internally) ────────────────────
  const { protein_g } = computeMacros(calories_target, goal, weightKg);

  // ── Training split ────────────────────────────────────────────────────────
  const training_split = SPLIT_MAP[expKey]?.[days] || 'Full Body x3';

  // ── Persist updated calories to profile (if profile exists) ──────────────
  if (profile && calorieDelta !== 0) {
    updateProfile(user_id, { target_calories: calories_target });
  }

  // ── Persist summary plan to planStore ────────────────────────────────────
  const result = {
    calories_target,
    protein_target:    protein_g,
    training_split,
    sessions_per_week: days,
    focus:             GOAL_FOCUS[goal] || GOAL_FOCUS.general_fitness,
  };
  setPlan(user_id, { ...result, generated_at: new Date().toISOString() });

  return result;
};

// ── Public API ────────────────────────────────────────────────────────────────

const generate = async ({ user_id }) => {
  const profile = getProfile(user_id);
  if (!profile) {
    return { error: 'profile_not_found', message: 'No profile found. Complete onboarding before generating a plan.' };
  }

  const missing = validateProfile(profile);
  if (missing.length > 0) {
    return { error: 'validation_failed', missing_fields: missing, message: 'Profile incomplete. Complete onboarding before generating a plan.' };
  }

  // Atomic: both must succeed or neither is returned
  let workout, nutrition;
  try {
    workout   = buildWorkoutPlan(profile);
    nutrition = buildNutritionPlan(profile);
  } catch (err) {
    return { error: 'generation_failed', message: err.message || 'Plan generation failed.' };
  }

  writeInitialVersion(profile);

  const plan = { plan_version: 1, generated_at: new Date().toISOString(), workout, nutrition };
  setPlan(user_id, plan);

  return { plan };
};

module.exports = { generate, generateFromCheckIn };
