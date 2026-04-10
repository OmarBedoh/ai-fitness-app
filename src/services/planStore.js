'use strict';

// In-memory plan store (workout + nutrition plan, keyed by user_id).
// Production: replace with database queries.
// Written by planService after generation; read by coachService for session context.

const PLANS = new Map();

function getPlan(userId) {
  return PLANS.get(userId) ?? null;
}

function setPlan(userId, plan) {
  PLANS.set(userId, plan);
}

module.exports = { getPlan, setPlan };
