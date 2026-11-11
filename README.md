# Ironbite

Personal food + gym log, built as a phone-first web app (add it to the iPhone home screen).

## What works now
- **Today view**: calorie ring, protein/carbs/fat bars, meals grouped by breakfast/lunch/dinner/snack, day-by-day history, logging streak.
- **Log food** three ways:
  - **My meals**: one-tap re-logging of saved meals (×0.5 / ×1 / ×1.5 / ×2).
  - **Quick add**: name + calories (+ optional macros), optionally saved to My meals.
  - **Ask Claude** (no API key needed): describe the meal → *Open in Claude* → paste the reply back → the estimate fills Quick add.
- **Goals**: calories and macros, all optional.
- **Gym**: pick an exercise, log sets (weight × reps, blank weight = bodyweight). Inputs prefill from last time, PRs are flagged, a rest timer starts after each set, and each exercise has a progress page (est. 1RM trend + history). Week strip and weekly streak.
- Single-user passcode login.

## Run locally
```bash
npm install
echo "APP_PASSCODE=pick-something" > .env.local
npm run dev
```
Without `DATABASE_URL`, data lives in an embedded Postgres under `./.data` (git-ignored).

## Deploy (Vercel)
Env vars: `APP_PASSCODE`, `SESSION_SECRET` (any long random string), `DATABASE_URL` (Neon or Supabase Postgres),
optional `APP_TIME_ZONE` (default `America/Los_Angeles`). Tables are created automatically on first request.

## Roadmap
1. ~~Food log + totals + goals~~
2. Food database search (Open Food Facts / USDA)
3. ~~Ask Claude copy/paste~~
4. ~~Gym: sets × reps × weight, PRs, last-time prefill, rest timer, per-exercise progress~~
5. Streaks, charts, weekly recap
6. Apple Watch data via an iOS Shortcut → `/api/health`
