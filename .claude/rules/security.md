# security.md — Auth, Privacy & Tier Enforcement

## Authentication
- Provider: Supabase Auth (default) or Firebase Auth
- Methods: email/password, Google OAuth, Apple Sign-In
- Sessions: JWT with refresh tokens
- Token expiry: 1 hour access / 30 day refresh

---

## Authorization Rules

### Tier Enforcement (enforce server-side, NEVER client-side only)
```
before every premium feature call:
  verify user.subscription_status === "active"
  verify user.tier in ["premium", "elite"]
  if fail → return 403 + upgrade prompt
```

### Role Hierarchy
- `user` — standard authenticated user
- `premium` — paid subscriber
- `elite` — top-tier subscriber
- `admin` — internal only, never exposed via API

---

## Data Privacy

### What We Store
- Profile data (goal, stats, preferences)
- Workout history
- Check-in logs
- Meal plans (generated, not uploaded)
- Chat history (coach conversations)

### What We NEVER Store
- Raw payment card data (Stripe handles this)
- Passwords in plaintext
- Biometric raw data (only derived metrics)

### Data Retention
- Active users: retained indefinitely
- Cancelled users: anonymized after 90 days
- Deleted accounts: purged within 30 days

---

## API Security
- All endpoints require auth header: `Authorization: Bearer <token>`
- Rate limiting:
  - Free tier: 20 API calls/min
  - Premium: 100 API calls/min
  - Coach chat: 50 messages/day (free: 0)
- Input validation on all user-submitted fields
- No raw SQL — use ORM or parameterized queries only

---

## Stripe Integration
- Never store card details server-side
- Use Stripe Checkout for payment flows
- Webhooks must verify `Stripe-Signature` header
- Subscription events to handle:
  - `checkout.session.completed` → activate tier
  - `customer.subscription.deleted` → downgrade to free
  - `invoice.payment_failed` → grace period 3 days → downgrade

---

## AI Safety
- Never return medical diagnoses
- Append disclaimer to any injury/pain-related advice:
  > "This is not medical advice. Consult a healthcare professional."
- Coach AI must not impersonate a licensed doctor, physiotherapist, or dietitian

---

## Logging
- Log: auth events, tier changes, payment events, errors
- Do NOT log: message content, personal data, form analysis images
- Logs retained: 30 days, then purged
