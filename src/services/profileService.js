'use strict';

// Pipeline-specific profile layer.
// Wraps profileStore to add check-in history and last-state tracking.
// profileStore handles the full onboarding profile — this service manages
// the runtime state the pipeline needs across check-ins.

const { getProfile, updateProfile, setProfile } = require('./profileStore');

// Initialise a pipeline profile if one doesn't exist yet.
// Safe to call on every pipeline run — no-op if profile already exists.
function ensureProfile(userId, { goal, experience }) {
  let profile = getProfile(userId);
  if (!profile) {
    profile = {
      user_id:          userId,
      goal:             goal       || null,
      experience:       experience || null,
      check_in_history: [],
      last_plan:        null,
      last_meals:       null,
    };
    setProfile(userId, profile);
  }
  return profile;
}

// Append a check-in result to the user's history.
function addCheckIn(userId, entry) {
  const profile = getProfile(userId);
  if (!profile) return null;
  const check_in_history = [
    ...(profile.check_in_history || []),
    { ...entry, timestamp: new Date().toISOString() },
  ];
  return updateProfile(userId, { check_in_history });
}

module.exports = { getProfile, updateProfile, ensureProfile, addCheckIn };
