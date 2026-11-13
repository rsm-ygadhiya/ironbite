# Ironbite

Personal food + gym log, built as a phone-first web app (add it to the iPhone home screen).

## What works now
- **Accounts**: each person signs in with their own username and password and sees only their own food log, saved meals, gym sets and goals. New people create an account on the sign-in page using the invite code (`APP_PASSCODE`). The form is marked up for password managers, so a phone can save the login and fill it with Face ID / Touch ID. Changing a password signs out other devices.
- **Foods**: ~120 built-in foods with calories, protein, carbs and fat per serving (`src/lib/foods-seed.ts`), scaled by servings.
- **Scan a nutrition label**: in Quick add, take a photo of a Nutrition Facts panel; Tesseract (WebAssembly) reads it in the browser, `src/app/add/label.ts` pulls out calories/protein/carbs/fat, you pick servings and confirm. No API key; the photo stays on the device (the recognition engine itself downloads from a CDN on first use).
- **Macro breakdown**: grams, calories and share of protein/carbs/fat for the day, against goals.
- **Goal calculator**: suggests calories and macros from sex, age, height, weight, activity and aim.
- **Today view**: calorie ring, protein/carbs/fat bars, meals grouped by breakfast/lunch/dinner/snack, day-by-day history, logging streak.
- **Log food** three ways:
  - **My meals**: one-tap re-logging of saved meals (×0.5 / ×1 / ×1.5 / ×2).
  - **Quick add**: name + calories (+ optional macros), optionally saved to My meals.
  - **Ask Claude** (no API key needed): describe the meal → *Open in Claude* → paste the reply back → the estimate fills Quick add.
- **Goals**: calories and macros, all optional.
- **Progress tab (adaptive coaching)**:
  - **Weigh-ins**: log scale weight from Today or Progress (back-fill any date). A smoothed **trend weight** filters out daily water/food swings.
  - **Expenditure**: calories burned per day, worked out from what you ate versus how your weight actually moved over the last 4 weeks (`src/lib/coach.ts`). Starts from a formula estimate and shifts to your own data as weigh-ins and logged days accumulate; unlogged days are skipped, not counted as zero.
  - **Weekly check-in**: pick a program in Goals (lose / maintain / gain, a pace in lb/week, optional target weight). Every 7 days the app proposes new calorie and macro targets from your current expenditure; accept them or keep the old ones. Shows a projected date for the target weight.
  - **Charts**: scale vs trend weight, expenditure, calories eaten vs target (1M / 3M / All; drag to read any day).
- **Packaged food search**: the Search tab in Log food looks up products on Open Food Facts by name or barcode number, or from a **photo of the barcode** (decoded in the browser). Log by servings or grams. Only the search text/barcode is sent out.
- **Same as yesterday**: an empty meal slot offers a one-tap copy of the previous day's entries for that slot.
- **Gym**: pick an exercise, log sets (weight × reps, blank weight = bodyweight). Inputs prefill from last time, PRs are flagged, a rest timer starts after each set, and each exercise has a progress page (est. 1RM trend + history). Week strip and weekly streak.

## Run locally
```bash
npm install
echo "APP_PASSCODE=pick-an-invite-code" > .env.local
npm run dev
```
Without `DATABASE_URL`, data lives in an embedded Postgres under `./.data.nosync` (git-ignored; the `.nosync` suffix keeps iCloud Drive from syncing and corrupting it).

## Deploy (Vercel)
Env vars: `APP_PASSCODE` (the invite code for creating accounts), optional `SESSION_SECRET` (any long random string; signs session cookies, defaults to the invite code), `DATABASE_URL` (Neon or Supabase Postgres),
optional `APP_TIME_ZONE` (default `America/Los_Angeles`). Tables are created automatically on first request.

## Roadmap
1. ~~Food log + totals + goals~~
2. ~~Food database search (Open Food Facts) + barcode~~
3. ~~Ask Claude copy/paste~~
4. ~~Gym: sets × reps × weight, PRs, last-time prefill, rest timer, per-exercise progress~~
5. ~~Weigh-ins, trend weight, adaptive expenditure, weekly check-in, charts~~
6. Apple Watch data via an iOS Shortcut → `/api/health`
