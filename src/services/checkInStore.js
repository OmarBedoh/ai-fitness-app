'use strict';

// In-memory check-in store.
// Keyed by user_id → array of check-in records (chronological, append-only).
// Production: replace with DB queries.

const store = new Map(); // Map<user_id, CheckIn[]>

/**
 * Save a check-in for a user.
 * @param {string} userId
 * @param {object} record  — validated check-in data
 * @returns {object} saved record (with timestamp)
 */
function saveCheckIn(userId, record) {
  const entry = { ...record, timestamp: new Date().toISOString() };
  if (!store.has(userId)) store.set(userId, []);
  store.get(userId).push(entry);
  return entry;
}

/**
 * Get the most recent previous check-in for a user (excludes the one just saved).
 * Returns null if this is the user's first check-in.
 * @param {string} userId
 * @returns {object|null}
 */
function getPreviousCheckIn(userId) {
  const history = store.get(userId) ?? [];
  return history.length >= 2 ? history[history.length - 2] : null;
}

/**
 * Get all check-ins for a user.
 * @param {string} userId
 * @returns {object[]}
 */
function getHistory(userId) {
  return store.get(userId) ?? [];
}

module.exports = { saveCheckIn, getPreviousCheckIn, getHistory };
