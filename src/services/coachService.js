'use strict';

// Coach service — full implementation.
// Ref: skills/coaching-ai/SKILL.md  (context map, conversation types, escalation triggers)
// Ref: shared/schema.md             (Session State Schema, rolling 20-message window)
// Ref: rules/branding.md            (Coach AI persona — direct, data-informed, no filler)

const { getProfile }             = require('./profileStore');
const { getPlan }                = require('./planStore');
const { callClaudeMessages }     = require('./claudeClient');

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

module.exports = { respond };
