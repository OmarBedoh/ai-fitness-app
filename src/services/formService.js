'use strict';

// Form analysis service — rule-based only. No AI calls.
// Input: exercise (string) + description (string describing the issue).
// Output: matched corrections from FORM_RULES table.
// Ref: skills/form-analysis/SKILL.md
// Ref: rules/security.md → AI Safety (disclaimer required)

const { getProfile } = require('./profileStore');

const SUPPORTED_EXERCISES = [
  'squat', 'deadlift', 'bench press', 'overhead press',
  'pull-up', 'chin-up', 'hip thrust', 'lunge', 'plank',
];

const DISCLAIMER = 'Form feedback is for guidance only and does not replace in-person coaching. If you experience pain, stop and consult a healthcare professional.';

// ── Rules table ───────────────────────────────────────────────────────────────
// Each rule: { keywords[], issue, cause, cue, safety? }
// keywords: tokens to match against user description (lowercase substring)
// safety: true → flagged in safety_flags output

const FORM_RULES = {
  squat: [
    {
      keywords: ['knee', 'cave', 'valgus', 'collapse', 'caving'],
      issue:    'Knee valgus (knees caving in)',
      cause:    'Weak glutes and hip abductors',
      cue:      'Drive knees out over toes throughout the entire movement.',
    },
    {
      keywords: ['forward lean', 'torso', 'chest down', 'bent forward', 'lean forward'],
      issue:    'Excessive forward torso lean',
      cause:    'Tight ankles or weak upper back',
      cue:      'Keep chest up, brace core, think "tall spine".',
    },
    {
      keywords: ['heel', 'lift', 'rise', 'off ground', 'heels up'],
      issue:    'Heels lifting off the floor',
      cause:    'Limited ankle dorsiflexion',
      cue:      'Elevate heels slightly or work on ankle mobility daily.',
    },
    {
      keywords: ['depth', 'shallow', 'parallel', 'high', 'not deep', 'quarter'],
      issue:    'Insufficient squat depth',
      cause:    'Tight hips or limited mobility',
      cue:      'Aim for thighs parallel to floor; warm up hip flexors before each set.',
    },
    {
      keywords: ['butt wink', 'pelvic', 'tuck', 'lower back round', 'lower back'],
      issue:    'Posterior pelvic tilt (butt wink) at depth',
      cause:    'Limited hip mobility or hamstring tightness',
      cue:      'Stop just above the point where your lower back rounds; work hip mobility daily.',
      safety:   true,
    },
  ],
  deadlift: [
    {
      keywords: ['round', 'rounding', 'back round', 'spine', 'hunch', 'slouch', 'hunched'],
      issue:    'Lower or upper back rounding',
      cause:    'Weak spinal erectors or bar drifting away from body',
      cue:      'Pack shoulders, brace hard, keep bar dragging close to your legs.',
      safety:   true,
    },
    {
      keywords: ['hips rise', 'shoot up', 'hips first', 'legs not engaged'],
      issue:    'Hips rising before the bar breaks the floor',
      cause:    'Initiating with back instead of legs',
      cue:      'Think "push the floor away" — drive with legs first, then extend hips.',
    },
    {
      keywords: ['hyperextend', 'lean back', 'over lockout', 'back at top'],
      issue:    'Hyperextending at lockout',
      cause:    'Overcompensating to finish the lift',
      cue:      'At lockout: hips neutral, glutes squeezed, stand tall — do not lean back.',
      safety:   true,
    },
    {
      keywords: ['bar drift', 'away from body', 'far from shins', 'swing forward'],
      issue:    'Bar drifting forward',
      cause:    'Lats not engaged before the pull',
      cue:      'Squeeze lats as if protecting your armpits — keep bar scraping your shins.',
    },
    {
      keywords: ['neck', 'look up', 'head back', 'chin up'],
      issue:    'Neck strain from looking up excessively',
      cause:    'Overcueing "head up" causing cervical hyperextension',
      cue:      'Keep a neutral neck — eyes looking at the floor 6–8 feet ahead.',
    },
  ],
  'bench press': [
    {
      keywords: ['elbow flare', 'elbows out', 'wide elbows', '90 degree', 'arms out'],
      issue:    'Excessive elbow flare',
      cause:    'Bar path or grip width too wide',
      cue:      'Tuck elbows to 45–75° from torso to protect the shoulder joint.',
      safety:   true,
    },
    {
      keywords: ['arch', 'excessive arch', 'back off bench', 'lower back arch'],
      issue:    'Excessive lower back arch',
      cause:    'Compensating for shoulder tightness',
      cue:      'A slight arch is fine — keep both feet flat and glutes on bench.',
    },
    {
      keywords: ['bounce', 'slam', 'bar bounce', 'off chest'],
      issue:    'Bouncing bar off chest',
      cause:    'Using momentum to assist the lift',
      cue:      'Brief 1-second pause at chest — build pressing strength through full range.',
    },
    {
      keywords: ['wrist', 'bent wrist', 'break wrist', 'wrist fold', 'wrist back'],
      issue:    'Broken wrists under load',
      cause:    'Bar positioned too high in the palm',
      cue:      'Place bar over the wrist joint low in the palm — keep wrists straight.',
      safety:   true,
    },
    {
      keywords: ['uneven', 'one side', 'imbalance', 'left right', 'bar tilt'],
      issue:    'Uneven bar path between sides',
      cause:    'Strength imbalance or asymmetric setup',
      cue:      'Focus on equal drive from both arms; use a spotter to verify bar path.',
    },
  ],
  'overhead press': [
    {
      keywords: ['lean back', 'arch', 'lower back', 'excessive arch', 'back lean'],
      issue:    'Excessive lower back lean during press',
      cause:    'Insufficient core bracing or hip flexor tightness',
      cue:      'Squeeze glutes, brace core before every rep — stay completely vertical.',
      safety:   true,
    },
    {
      keywords: ['elbow', 'not under bar', 'forward elbow', 'flare', 'rack position'],
      issue:    'Elbows not positioned under the bar',
      cause:    'Wrist or shoulder mobility restriction',
      cue:      'Set elbows slightly in front of bar; establish rack position before pressing.',
    },
    {
      keywords: ['bar drift', 'forward', 'not straight up', 'path'],
      issue:    'Bar path drifting forward instead of vertical',
      cause:    'Pressing with a push-forward motion instead of vertical drive',
      cue:      'Tuck chin briefly so bar clears face, then drive straight up.',
    },
    {
      keywords: ['shrug', 'neck', 'shoulder shrug', 'trap', 'ears'],
      issue:    'Shoulders shrugging during the press',
      cause:    'Weak deltoids or poor pressing sequence',
      cue:      'Initiate with deltoids; shrug up only at full lockout.',
    },
  ],
  'pull-up': [
    {
      keywords: ['swing', 'kip', 'momentum', 'rock', 'kipping'],
      issue:    'Excessive body swing or kipping',
      cause:    'Insufficient pulling strength',
      cue:      'Cross ankles, brace core, initiate with controlled lat engagement from dead hang.',
    },
    {
      keywords: ['chin not over', 'half rep', 'partial', 'not high enough', 'chin below'],
      issue:    'Not achieving full range of motion',
      cause:    'Insufficient strength at the top range',
      cue:      'Pull until chin clears the bar; use resistance bands to assist if needed.',
    },
    {
      keywords: ['shrug', 'shoulder elevate', 'neck shrug', 'passive hang'],
      issue:    'Shoulders not depressed at the start',
      cause:    'Skipping the scapular retraction cue',
      cue:      'Pull shoulder blades down first before bending elbows.',
    },
    {
      keywords: ['arms only', 'bicep only', 'no lat', 'arms pulling'],
      issue:    'Pulling with arms only, no lat engagement',
      cause:    'Poor lat-to-hand neural connection',
      cue:      'Think "pull elbows to hips" — not "pull hands to chin".',
    },
  ],
  'chin-up': [
    {
      keywords: ['swing', 'kip', 'momentum', 'rock'],
      issue:    'Excessive body swing',
      cause:    'Using momentum instead of strength',
      cue:      'Cross ankles, brace core, control every rep from a dead hang.',
    },
    {
      keywords: ['lockout', 'not full extension', 'arm bent', 'no dead hang'],
      issue:    'Not achieving full arm extension at the bottom',
      cause:    'Skipping range of motion to reduce difficulty',
      cue:      'Dead hang at the bottom of each rep — full ROM builds more strength.',
    },
    {
      keywords: ['bicep only', 'arms only', 'no back', 'no lat'],
      issue:    'All bicep, no back engagement',
      cause:    'Narrow neural focus on arm muscles',
      cue:      'Squeeze shoulder blades together at the top — feel the lats engage.',
    },
  ],
  'hip thrust': [
    {
      keywords: ['hyperextend', 'arch', 'lower back', 'back not ribs'],
      issue:    'Lower back hyperextension at the top',
      cause:    'Driving with lumbar spine rather than glutes',
      cue:      'Posteriorly tilt pelvis at top — ribs down, glutes maximally squeezed.',
      safety:   true,
    },
    {
      keywords: ['knee cave', 'knees in', 'valgus', 'knees collapse'],
      issue:    'Knees caving inward',
      cause:    'Weak glute medius and hip abductors',
      cue:      'Push knees outward throughout the range — align with toes.',
    },
    {
      keywords: ['foot position', 'feet placement', 'too close', 'too far', 'quad dominant'],
      issue:    'Incorrect foot placement',
      cause:    'Feet too close = quad dominant; too far = hamstring dominant',
      cue:      'Set feet so shins are vertical at the top of the movement.',
    },
    {
      keywords: ['bench slip', 'bench slide', 'unstable', 'bench move'],
      issue:    'Bench shifting during the movement',
      cause:    'Bench not anchored or incorrect body position',
      cue:      'Anchor bench against a wall; upper back (not neck) across the bench.',
    },
  ],
  lunge: [
    {
      keywords: ['knee over toe', 'knee past', 'knee forward', 'knee tracking'],
      issue:    'Front knee tracking excessively past toes',
      cause:    'Stride length too short',
      cue:      'Step long enough that the front shin stays near-vertical at the bottom.',
    },
    {
      keywords: ['lean forward', 'torso lean', 'forward lean', 'hunch'],
      issue:    'Excessive forward torso lean',
      cause:    'Weak core or tight hip flexors',
      cue:      'Keep torso upright; hands on hips to detect any forward pitch.',
    },
    {
      keywords: ['balance', 'wobble', 'unstable', 'shaky', 'fall'],
      issue:    'Balance instability',
      cause:    'Foot placement too narrow (tightrope stepping)',
      cue:      'Step straight forward at hip-width — not along a tightrope line.',
    },
    {
      keywords: ['back knee', 'slam knee', 'crash floor', 'knee hit'],
      issue:    'Back knee slamming to the floor',
      cause:    'Uncontrolled descent',
      cue:      'Lower the back knee slowly — stop 1–2 inches off the floor.',
    },
  ],
  plank: [
    {
      keywords: ['hips sag', 'sagging', 'hips drop', 'lower back dip', 'dip'],
      issue:    'Hips sagging toward the floor',
      cause:    'Weak core or hold duration too long',
      cue:      'Squeeze glutes and pull belly button toward spine to lift hips.',
      safety:   true,
    },
    {
      keywords: ['hips high', 'hips up', 'pike', 'butt up', 'raised hips'],
      issue:    'Hips piking upward',
      cause:    'Overcompensating to avoid hip sag',
      cue:      'Body should form a straight line from shoulders to heels — lower the hips.',
    },
    {
      keywords: ['neck strain', 'head drop', 'head hang', 'looking up', 'neck pain'],
      issue:    'Neck strain from poor head position',
      cause:    'Head drooping or craning upward',
      cue:      'Keep a neutral neck — eyes on the floor 12 inches ahead.',
    },
    {
      keywords: ['hold breath', 'breathing', 'no breath', 'breath hold'],
      issue:    'Holding breath during the hold',
      cause:    'Concentration overriding natural breathing',
      cue:      'Breathe steadily — controlled inhale and exhale throughout.',
    },
  ],
};

// Generic fallback cues per exercise when no description matches
const GENERIC_CUES = {
  squat:           [{ issue: 'General form check', cause: 'No specific issue identified from description', cue: 'Record a rep from the side and front to identify specific issues.' }],
  deadlift:        [{ issue: 'General form check', cause: 'No specific issue identified from description', cue: 'Film from the side — check bar path, back position, and hip hinge depth.' }],
  'bench press':   [{ issue: 'General form check', cause: 'No specific issue identified from description', cue: 'Check grip width, elbow angle, and bar contact point on your chest.' }],
  'overhead press':[{ issue: 'General form check', cause: 'No specific issue identified from description', cue: 'Film from the side — check bar path verticality and core bracing.' }],
  'pull-up':       [{ issue: 'General form check', cause: 'No specific issue identified from description', cue: 'Check full range of motion — dead hang at bottom, chin over bar at top.' }],
  'chin-up':       [{ issue: 'General form check', cause: 'No specific issue identified from description', cue: 'Ensure full dead hang to lockout range on every rep.' }],
  'hip thrust':    [{ issue: 'General form check', cause: 'No specific issue identified from description', cue: 'Check foot position and ensure glutes are the primary driver at lockout.' }],
  lunge:           [{ issue: 'General form check', cause: 'No specific issue identified from description', cue: 'Check stride length, torso upright, and controlled descent.' }],
  plank:           [{ issue: 'General form check', cause: 'No specific issue identified from description', cue: 'Body should be a straight line: shoulders, hips, heels all aligned.' }],
};

// ── Matching logic ─────────────────────────────────────────────────────────────

function normalise(str) {
  return (str || '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ');
}

function scoreRule(rule, descNorm) {
  return rule.keywords.reduce((n, kw) => n + (descNorm.includes(kw) ? 1 : 0), 0);
}

function matchRules(exercise, description) {
  const exerciseKey = SUPPORTED_EXERCISES.find(s => exercise.toLowerCase().includes(s));
  if (!exerciseKey) return [];

  const rules    = FORM_RULES[exerciseKey];
  const descNorm = normalise(description);

  // Score each rule, take top 3 with at least 1 keyword hit
  const scored = rules
    .map(r => ({ rule: r, score: scoreRule(r, descNorm) }))
    .filter(x => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map(x => x.rule);

  if (scored.length === 0) {
    return GENERIC_CUES[exerciseKey] || [];
  }

  return scored;
}

function overallRating(matched) {
  if (matched.length === 0)    return 'good';
  if (matched.some(r => r.safety)) return 'unsafe';
  if (matched.length >= 2)     return 'needs_work';
  return 'needs_work';
}

// ── Public API ─────────────────────────────────────────────────────────────────

const analyze = ({ user_id, exercise, description }) => {
  const exerciseKey = SUPPORTED_EXERCISES.find(s => exercise?.toLowerCase().includes(s));

  if (!exerciseKey) {
    return {
      form_analysis: {
        exercise:       exercise || '',
        overall_rating: 'unsupported',
        safety_flags:   [],
        corrections:    [],
        follow_up:      `"${exercise}" is not supported. Supported: ${SUPPORTED_EXERCISES.join(', ')}.`,
        disclaimer:     DISCLAIMER,
      },
    };
  }

  const profile    = getProfile(user_id);
  const experience = profile?.experience || 'beginner';
  const matched    = matchRules(exerciseKey, description || '');
  const rating     = overallRating(matched);

  const corrections = matched.map(r => ({
    issue: r.issue,
    cause: r.cause,
    cue:   r.cue,
  }));

  const safety_flags = matched
    .filter(r => r.safety)
    .map(r => r.issue);

  const follow_up = matched.length === 0 || matched[0] === GENERIC_CUES[exerciseKey]?.[0]
    ? `Describe the specific issue (e.g. "knees cave in") for targeted corrections. Film a rep from the side for the most accurate feedback.`
    : `Focus on the ${corrections.length === 1 ? 'correction' : 'top correction'} above first. Reassess after 2 sessions.`;

  return {
    form_analysis: {
      exercise:       exerciseKey,
      experience,
      overall_rating: rating,
      safety_flags,
      corrections,
      follow_up,
      disclaimer:     DISCLAIMER,
    },
  };
};

module.exports = { analyze };
