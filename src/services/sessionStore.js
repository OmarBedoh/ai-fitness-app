'use strict';

// In-memory session store for onboarding state.
// Replace with Redis in production for multi-instance support.
//
// Session TTL: 2 hours — long enough for onboarding, prevents unbounded growth.

const SESSIONS = new Map();
const SESSION_TTL_MS = 2 * 60 * 60 * 1000;

function generateToken() {
  // Use crypto.randomUUID if available (Node 14.17+), else fallback
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return require('crypto').randomUUID();
}

function createSession(userId, tier) {
  const sessionToken = generateToken();
  const session = {
    sessionToken,
    userId,
    tier: tier || 'free',
    answers: {},           // { [questionId]: parsedValue }
    limitations: [],       // populated from Q4.1a
    skippedBlocks: [],     // block numbers the user skipped
    unclearCount: 0,       // number of validation-failed answers
    flags: {
      injury_present: false,
      recovery_risk: false,
      needs_technique_focus: false,
      requires_modified_program: false,
      calorie_deficit_mode: false,
      calorie_surplus_mode: false,
      urgency_high: false,
    },
    createdAt: Date.now(),
  };
  SESSIONS.set(sessionToken, session);
  return session;
}

function getSession(sessionToken) {
  const session = SESSIONS.get(sessionToken);
  if (!session) return null;

  // Expire stale sessions
  if (Date.now() - session.createdAt > SESSION_TTL_MS) {
    SESSIONS.delete(sessionToken);
    return null;
  }

  return session;
}

function deleteSession(sessionToken) {
  SESSIONS.delete(sessionToken);
}

module.exports = { createSession, getSession, deleteSession };
