# CLAUDE.md — AI Fitness App System Rules

## Identity
- App: AI-powered personal fitness coach
- Brand: Omar Bedoh
- Tone: Premium, direct, motivating — never generic

## Architecture Rules
- Modular: each domain has its own rules file under `.claude/rules/`
- Skills are self-contained under `.claude/skills/`
- Never duplicate logic across files — reference instead
- All AI outputs must be deterministic and structured (JSON where specified)

## File Responsibilities
| File | Owns |
|------|------|
| `rules/product.md` | Features, tiers, roadmap logic |
| `rules/onboarding.md` | User intake flow + profile output |
| `rules/fitness.md` | Workout generation, RPE, deload |
| `rules/nutrition.md` | Calories, macros, meal structure |
| `rules/progression.md` | Week-over-week adaptation logic |
| `rules/security.md` | Auth, data privacy, tier enforcement |
| `rules/branding.md` | Voice, style, UI copy rules |
| `skills/form-analysis/` | Movement feedback system |
| `skills/coaching-ai/` | Conversational coach logic |
| `skills/meal-planner/` | Meal plan generation |

## Global Constraints
- Never ask multiple questions at once
- Never expose internal logic to users
- Always validate user tier before delivering premium features
- All outputs must be actionable — no filler content
- Check-ins drive all progression decisions

## Data Flow
```
Onboarding → Profile JSON
Profile JSON → Workout Plan + Meal Plan
Check-in → Progression Engine → Plan Update
Coach Chat → Context-aware responses using Profile + History
```

## Tech Stack Assumptions (future)
- Frontend: React Native or Next.js
- Backend: Node.js / Python
- AI: Claude API (claude-sonnet-4-6 default)
- Auth: Supabase or Firebase
- Payments: Stripe
