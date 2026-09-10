# AI Fitness Coach — backend

A production-shaped **Node/Express backend that wraps the Claude API in a real coaching product** — the server behind an app built to replace basic online personal training. Built AI-assisted (Claude Code + Codex).

## What it does

A full backend pipeline: onboarding, workout-plan generation, meal plans, daily check-ins, and an AI coach that responds — with authentication and tiered access built in.

## Highlights

| Area | Detail |
| --- | --- |
| AI | Claude API generates plans & check-in feedback, with deterministic fallbacks when a model call isn't needed |
| Auth | JWT authentication middleware (with a dev mock fallback) |
| Access | Tiered feature-gating (free / mid / premium) + rate limiting |
| Structure | Clean separation: routes to controllers to services |
| Endpoints | check-in, plan, meals, coach, auth, and a combined pipeline route |

## Stack

`Node.js` · `Express` · `Claude API` · `JWT`

## Run locally

Copy `.env.example` to `.env` and add your keys, then run `npm install` and `npm start`. System rules and data flow are documented in `CLAUDE.md`. All secrets are read from environment variables — none are committed.

---

*Built by [Omar Bedoh](https://github.com/OmarBedoh) — a salesperson who builds AI. Studying Security+ & CCNA; open to SDR/BDR roles at AI and cybersecurity companies.*
