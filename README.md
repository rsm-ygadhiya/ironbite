# Ironbite

Personal food + gym log, built as a phone-first web app (add it to the iPhone home screen).

## What works now
- **Today view**: calorie ring, protein/carbs/fat bars, meals grouped by breakfast/lunch/dinner/snack, day-by-day history, logging streak.
- **Log food** three ways:
  - **My meals**: one-tap re-logging of saved meals (×0.5 / ×1 / ×1.5 / ×2).
  - **Quick add**: name + calories (+ optional macros), optionally saved to My meals.
  - **Ask Claude** (no API key needed): describe the meal → *Open in Claude* → paste the reply back → the estimate fills Quick add.
- **Goals**: calories and macros, all optional.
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
4. Gym: sets × reps × weight, PRs, "same as last time", rest timer
5. Streaks, charts, weekly recap
6. Apple Watch data via an iOS Shortcut → `/api/health`
