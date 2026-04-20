'use strict';

// Coach service — full implementation.
// Ref: skills/coaching-ai/SKILL.md  (context map, conversation types, escalation triggers)
// Ref: shared/schema.md             (Session State Schema, rolling 20-message window)
// Ref: rules/branding.md            (Coach AI persona — direct, data-informed, no filler)

const { getProfile }                     = require('./profileStore');
const { getPlan }                        = require('./planStore');
const { callClaude, callClaudeMessages } = require('./claudeClient');

// ── In-memory coach session store ─────────────────────────────────────────────────
// Key: session_id (UUID supplied by client)
// Destroyed when server restarts — no persistence needed per schema.md
const SESSIONS = new Map();
const SESSION_TTL_MS = 4 * 60 * 60 * 1000; // 4 hours

function getOrCreateSession(session_id, user_id, profile, plan) {
  let session = SESSIONS.get(session_id);

  // Expire stale sessions
  if (session && Date.now() - session.started_at > SESSION_TTL_MS) {
    SESSIONS.delete(session_id);
    session = null;
  }

  if (!session) {
    session = {
      session_id,
      user_id,
      started_at:       Date.now(),
      profile_snapshot: buildProfileSnapshot(profile),
      current_plan:     plan || null,
      last_check_in:    deriveLastCheckIn(profile),
      conversation:     { message_count: 0, history: [] },
    };
    SESSIONS.set(session_id, session);
  } else {
    // Staleness check: reload plan if version diverged (Ref: schema.md → Staleness Check)
    const profileVersion = profile.plan_version;
    if (session.current_plan?.plan_version !== profileVersion && plan) {
      session.current_plan     = plan;
      session.profile_snapshot = buildProfileSnapshot(profile);
    }
  }

  return session;
}

function buildProfileSnapshot(profile) {
  return {
    plan_version:    profile.plan_version,
    name:            profile.name || null,
    goal:            profile.goal,
    experience:      profile.experience,
    training_days:   profile.training_days,
    target_calories: profile.target_calories,
    nutrition_style: profile.nutrition_style,
    limitations:     profile.limitations || [],
    flags:           profile.flags || {},
  };
}

// Derive last check-in context from the profile's change_log
// (check-in scores are not persisted — only adjustments are)
function deriveLastCheckIn(profile) {
  const entries = (profile.change_log || []).filter(e => e.trigger === 'check_in');
  if (entries.length === 0) return null;
  const last = entries[entries.length - 1];
  return {
    week:        last.check_in_week,
    timestamp:   last.timestamp,
    adjustments: last.changes || [],
  };
}

// ── System prompt ─────────────────────────────────────────────────────────────────
// Ref: skills/coaching-ai/SKILL.md → Response Rules + Escalation Triggers
// Ref: rules/branding.md → Coach AI Persona

function buildSystemPrompt(session) {
  const { profile_snapshot: p, current_plan } = session;

  const limNote = p.limitations?.length > 0 ? p.limitations.join(', ') : 'none';
  const planLine = current_plan
    ? `Split: ${current_plan.workout?.split || 'not set'}, ${p.training_days}d/wk, ${p.target_calories} kcal/day`
    : 'No plan yet';

  return `You are a concise fitness coach. Give direct, actionable advice.

User: goal=${p.goal}, experience=${p.experience}, ${planLine}, limitations=${limNote}

Rules: no filler, no "I think/maybe", max 2 sentences per point, end with one clear action.
If user mentions chest pain/dizziness/fainting/severe joint pain: respond only "Stop training. See a healthcare professional immediately."
Never diagnose or impersonate a doctor, physio, or dietitian.`;
}

// ── Conversation history management ──────────────────────────────────────────────
// Rolling 20-message window. Ref: shared/schema.md → on message_received

function appendToHistory(session, role, content) {
  const entry = { role, content, timestamp: new Date().toISOString() };
  session.conversation.history.push(entry);
  session.conversation.message_count += 1;

  // Drop oldest message when window exceeds 20 (FIFO)
  if (session.conversation.history.length > 20) {
    session.conversation.history.shift();
  }
}

// ── Public API ────────────────────────────────────────────────────────────────────

const respond = async ({ user_id, session_id, message }) => {
  const profile = getProfile(user_id);
  if (!profile) {
    return {
      error:   'profile_not_found',
      message: 'No profile found. Complete onboarding first.',
    };
  }

  const plan    = getPlan(user_id);
  const session = getOrCreateSession(session_id, user_id, profile, plan);

  // Append user message to history
  appendToHistory(session, 'user', message);

  // Build messages array from rolling history (last N messages before this one)
  const historyMessages = session.conversation.history.map(h => ({
    role:    h.role,
    content: h.content,
  }));

  let reply;
  try {
    reply = await callClaudeMessages(
      historyMessages,
      buildSystemPrompt(session),
      { max_tokens: 150 }
    );
  } catch {
    return {
      error:   'generation_failed',
      message: 'Coach response failed. Try again.',
    };
  }

  // Append assistant reply to history
  appendToHistory(session, 'assistant', reply);

  return {
    response:   reply,
    role:       'assistant',
    timestamp:  new Date().toISOString(),
    session_id,
  };
};

// ── Rule-based coach feedback ─────────────────────────────────────────────────
// POST /api/coach — deterministic, no AI calls.
// Input: { user_id, check_in, plan, meals }
// Output: { summary, feedback, action_steps, tone }
// Ref: rules/branding.md → Coach AI Persona (direct, data-informed, no filler)

// Scores arrive on a 0–100 scale (checkInEngine output).
const THRESHOLD_LOW  = 50;
const THRESHOLD_HIGH = 75;

function classify(score) {
  if (score < THRESHOLD_LOW)   return 'low';
  if (score >= THRESHOLD_HIGH) return 'high';
  return 'moderate';
}

function buildSummary(adherenceClass, progressClass, adherence_score, progress_score) {
  if (adherenceClass === 'low' && progressClass === 'low') {
    return `Adherence at ${adherence_score} and progress at ${progress_score}. Reset this week — consistency before strategy.`;
  }
  if (adherenceClass === 'low') {
    return `Progress score is ${progress_score}. Adherence at ${adherence_score} is the limiting factor.`;
  }
  if (progressClass === 'low') {
    return `Adherence is solid at ${adherence_score}. Progress at ${progress_score} — the plan needs adjustment.`;
  }
  if (adherenceClass === 'high' && progressClass === 'high') {
    return `${progress_score} progress, ${adherence_score} adherence. You're executing. Keep the standard.`;
  }
  return `Adherence ${adherence_score}, progress ${progress_score}. Steady output — room to push further.`;
}

function buildFeedback(adherenceClass, progressClass, recommendation, plan) {
  const split  = plan?.training_split || 'your current split';
  const cals   = plan?.calories_target ? `${plan.calories_target} kcal` : 'your calorie target';
  const recMap = {
    'increase calories': `Calories are being raised — hit ${cals} consistently before next check-in.`,
    'reduce calories':   `Calories are being reduced to ${cals} — track accurately this week.`,
    'maintain':          `Calorie target stays at ${cals} — execution is the variable.`,
  };
  const calNote = recMap[recommendation?.toLowerCase()?.trim()] || recMap['maintain'];

  if (adherenceClass === 'low' && progressClass === 'low') {
    return `No strategy changes will help until session completion improves. Hit ${split} as prescribed before adding complexity. ${calNote}`;
  }
  if (adherenceClass === 'low') {
    return `The plan is working — the gap is execution. Missed sessions compound into stalled progress within 2 weeks. ${calNote}`;
  }
  if (progressClass === 'low') {
    return `Effort is consistent but output isn't shifting. ${calNote} Review recovery — sleep and stress drive adaptation.`;
  }
  if (adherenceClass === 'high' && progressClass === 'high') {
    return `Both consistency and output are high. ${calNote} This is the phase where progressive overload compounds fastest — don't plateau.`;
  }
  return `Output is trending in the right direction. ${calNote} Small weekly improvements are enough — stay the course.`;
}

function buildActionSteps(adherenceClass, progressClass, recommendation, plan, meals) {
  const steps = [];
  const split   = plan?.training_split || 'your programme';
  const mealCnt = meals?.meals?.length ?? 3;
  const rec     = recommendation?.toLowerCase()?.trim();

  // Consistency action (always first when adherence is low)
  if (adherenceClass === 'low') {
    steps.push(`Complete every session of ${split} this week — no skips, no swaps.`);
    steps.push('Log each workout the same day it happens.');
  } else {
    steps.push(`Execute ${split} as programmed — no session modifications this week.`);
  }

  // Nutrition action driven by recommendation
  if (rec === 'increase calories') {
    steps.push(`Hit all ${mealCnt} meals daily — undereating is blocking recovery.`);
  } else if (rec === 'reduce calories') {
    steps.push(`Track all ${mealCnt} meals — deficit only works when it's accurate.`);
  } else {
    steps.push(`Stay consistent across all ${mealCnt} meals — no skipping or guessing.`);
  }

  // Progress-specific action
  if (progressClass === 'low') {
    steps.push('Prioritise 7–8 hours of sleep — it is a training variable, not optional.');
    steps.push('Log your top set for each compound lift — use the data at next check-in.');
  } else if (progressClass === 'high') {
    steps.push('Add one progressive overload trigger this week — weight, reps, or density.');
  } else {
    steps.push('Rate your energy post-session — flag anything below 5 for next check-in.');
  }

  return steps;
}

// ── AI generation ─────────────────────────────────────────────────────────────
// Single-shot prompt → structured JSON. Throws on any failure so the caller
// can fall back to rule-based output without special handling.

const AI_SYSTEM = `You are a direct, premium fitness coach. Reply ONLY with a valid JSON object — no markdown, no explanation.
Schema: { "summary": string, "feedback": string, "action_steps": string[], "tone": "motivational" }
Rules: summary is one sentence. feedback is two sentences max — data-informed, no filler. action_steps is 3–4 concrete items starting with action verbs.`;

async function generateCoachFeedbackAI({ check_in, plan, meals, profile }) {
  const profileLine = profile
    ? `Profile: goal=${profile.goal}, experience=${profile.experience}`
    : '';

  const prompt = [
    `Check-in: progress=${check_in.progress_score}, adherence=${check_in.adherence_score}, recommendation="${check_in.recommendation}"`,
    `Plan: ${plan?.calories_target ?? '?'} kcal, ${plan?.protein_target ?? '?'}g protein, split: ${plan?.training_split ?? '?'}`,
    `Meals: ${meals?.meals?.length ?? 0} meals per day`,
    profileLine,
  ].filter(Boolean).join('\n');

  const raw    = await callClaude(prompt, { system: AI_SYSTEM, max_tokens: 300 });
  const parsed = JSON.parse(raw.trim());

  if (!parsed.summary || !parsed.feedback || !Array.isArray(parsed.action_steps)) {
    throw new Error('Unexpected AI response shape.');
  }

  return parsed;
}

// ── Rule-based fallback (extracted for clarity) ───────────────────────────────
function generateCoachFeedbackRules({ check_in, plan, meals }) {
  const { progress_score, adherence_score, recommendation } = check_in;
  const adherenceClass = classify(Number(adherence_score));
  const progressClass  = classify(Number(progress_score));

  return {
    summary:      buildSummary(adherenceClass, progressClass, adherence_score, progress_score),
    feedback:     buildFeedback(adherenceClass, progressClass, recommendation, plan),
    action_steps: buildActionSteps(adherenceClass, progressClass, recommendation, plan, meals),
    tone:         'motivational',
  };
}

// ── Public API — async, AI-first with rule-based fallback ─────────────────────
const generateCoachFeedback = async ({ user_id, check_in, plan, meals, profile }) => {
  // Validation
  const errors = [];
  if (!user_id)                          errors.push('user_id');
  if (check_in?.progress_score  == null) errors.push('check_in.progress_score');
  if (check_in?.adherence_score == null) errors.push('check_in.adherence_score');
  if (!check_in?.recommendation)         errors.push('check_in.recommendation');
  if (errors.length) {
    return { error: 'validation_failed', missing_fields: errors, message: 'Required fields missing.' };
  }

  // Try AI — fall back silently to rules on any failure (missing key, parse error, network)
  try {
    return await generateCoachFeedbackAI({ check_in, plan, meals, profile });
  } catch {
    // intentional fallback
  }

  return generateCoachFeedbackRules({ check_in, plan, meals });
};

module.exports = { respond, generateCoachFeedback };
