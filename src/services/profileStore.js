'use strict';

// In-memory profile store.
// Production: replace all functions with Supabase/Firebase DB queries.
// Ref: shared/schema.md → Profile Schema
//
// setProfile()  → called by onboarding on completion
// getProfile()  → called by check-in, plan generator, coach, etc.
// updateProfile() → called by progression engine on check-in completion

const PROFILES = new Map();

function getProfile(userId) {
  return PROFILES.get(userId) ?? null;
}

function setProfile(userId, profile) {
  PROFILES.set(userId, profile);
}

// Shallow-merge patch into stored profile.
// For nested objects (flags, change_log), caller must provide the full updated value.
function updateProfile(userId, patch) {
  const existing = PROFILES.get(userId);
  if (!existing) return null;
  const updated = { ...existing, ...patch };
  PROFILES.set(userId, updated);
  return updated;
}

module.exports = { getProfile, setProfile, updateProfile };
