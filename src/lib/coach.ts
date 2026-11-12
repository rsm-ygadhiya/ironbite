/**
 * The coaching maths: trend weight, energy expenditure worked out from what was eaten versus how
 * weight actually moved, and the calorie/macro targets that follow. Pure functions, no I/O.
 */

export const KCAL_PER_LB = 3500;
const TREND_ALPHA = 0.15;
const WINDOW_DAYS = 28;

export type Weigh = { day: string; weight_lb: number };
export type TrendPoint = { day: string; scale: number | null; trend: number };
export type Aim = "cut" | "maintain" | "bulk";

export const ACTIVITY_FACTOR = { sedentary: 1.2, light: 1.375, moderate: 1.55, very: 1.725 } as const;
export const DEFAULT_RATE: Record<Aim, number> = { cut: 1, maintain: 0, bulk: 0.5 };

const toMs = (day: string) => Date.parse(day + "T12:00:00Z");
/** Whole days from a to b. */
export const dayDiff = (a: string, b: string) => Math.round((toMs(b) - toMs(a)) / 86400000);
const addDays = (day: string, n: number) => new Date(toMs(day) + n * 86400000).toISOString().slice(0, 10);

/**
 * Daily trend weight: an exponential moving average over the scale readings, with missed days
 * filled by a straight line between the readings either side. Smooths out water and food weight.
 */
export function trendSeries(weighIns: Weigh[]): TrendPoint[] {
  const ws = [...weighIns].sort((a, b) => a.day.localeCompare(b.day));
  const out: TrendPoint[] = [];
  let trend = 0;
  for (let i = 0; i < ws.length; i++) {
    const w = ws[i];
    if (i === 0) {
      trend = w.weight_lb;
      out.push({ day: w.day, scale: w.weight_lb, trend });
      continue;
    }
    const prev = ws[i - 1];
    const gap = dayDiff(prev.day, w.day);
    for (let d = 1; d <= gap; d++) {
      const value = prev.weight_lb + ((w.weight_lb - prev.weight_lb) * d) / gap;
      trend += TREND_ALPHA * (value - trend);
      out.push({ day: addDays(prev.day, d), scale: d === gap ? w.weight_lb : null, trend });
    }
  }
  return out;
}

/** Least-squares slope (lb per day) through the weigh-ins inside a window. Null without enough spread. */
function slopeLbPerDay(ws: Weigh[]): { slope: number; span: number } | null {
  if (ws.length < 3) return null;
  const span = dayDiff(ws[0].day, ws[ws.length - 1].day);
  if (span < 6) return null;
  const xs = ws.map((w) => dayDiff(ws[0].day, w.day));
  const mx = xs.reduce((a, b) => a + b, 0) / xs.length;
  const my = ws.reduce((a, w) => a + w.weight_lb, 0) / ws.length;
  let num = 0, den = 0;
  xs.forEach((x, i) => { num += (x - mx) * (ws[i].weight_lb - my); den += (x - mx) ** 2; });
  return den > 0 ? { slope: num / den, span } : null;
}

export type Expenditure = {
  kcal: number;
  /** 0 = pure formula estimate, 1 = fully from logged food and weigh-ins. */
  confidence: number;
  loggedDays: number;
  weighIns: number;
  avgIntake: number | null;
  /** lb per week over the window; null when there aren't enough weigh-ins. */
  ratePerWeek: number | null;
};

/**
 * Expenditure as of `endDay` (inclusive), from the 4 weeks before it:
 *   expenditure = average intake − (weight change per day × 3500 kcal/lb)
 * Days with nothing logged are skipped rather than counted as zero. While data is thin the result
 * leans on `prior` (a body-stats formula estimate); with no prior it waits for a week of both.
 */
export function expenditureAt(weighIns: Weigh[], intake: Map<string, number>, endDay: string, prior: number | null): Expenditure | null {
  const start = addDays(endDay, -WINDOW_DAYS + 1);
  const ws = weighIns.filter((w) => w.day >= start && w.day <= endDay).sort((a, b) => a.day.localeCompare(b.day));
  let sum = 0, n = 0;
  for (const [day, cals] of intake) if (day >= start && day <= endDay && cals > 0) { sum += cals; n++; }
  const avgIntake = n ? sum / n : null;
  const fit = slopeLbPerDay(ws);
  const ratePerWeek = fit ? fit.slope * 7 : null;

  let observed: number | null = null;
  let confidence = 0;
  if (fit && avgIntake != null && n >= 4) {
    observed = Math.min(6000, Math.max(900, avgIntake - fit.slope * KCAL_PER_LB));
    confidence = Math.min(1, n / 14) * Math.min(1, fit.span / 14);
  }
  const base = { loggedDays: n, weighIns: ws.length, avgIntake, ratePerWeek };
  if (prior == null) {
    if (observed == null || n < 7) return null;
    return { kcal: Math.round(observed), confidence: Math.max(confidence, 0.5), ...base };
  }
  if (observed == null) return { kcal: Math.round(prior), confidence: 0, ...base };
  return { kcal: Math.round(confidence * observed + (1 - confidence) * prior), confidence, ...base };
}

/** Mifflin-St Jeor resting energy × activity. Null if any body stat is missing. */
export function formulaExpenditure(b: { sex: string | null; age: number | null; height_cm: number | null; weight_lb: number | null; activity: string | null }): number | null {
  if (!b.age || !b.height_cm || !b.weight_lb) return null;
  const bmr = 10 * (b.weight_lb / 2.2046) + 6.25 * b.height_cm - 5 * b.age + (b.sex === "female" ? -161 : 5);
  const factor = ACTIVITY_FACTOR[(b.activity ?? "moderate") as keyof typeof ACTIVITY_FACTOR] ?? 1.55;
  return Math.round(bmr * factor);
}

export type Targets = { calorie_goal: number; protein_goal: number; carbs_goal: number; fat_goal: number };

/** Signed lb/week the program is aiming for. */
export function signedRate(aim: Aim, rate: number | null): number {
  const r = rate ?? DEFAULT_RATE[aim];
  return aim === "cut" ? -Math.abs(r) : aim === "bulk" ? Math.abs(r) : 0;
}

/** Calories = expenditure shifted by the planned rate; protein by bodyweight, fat at 25%, carbs the rest. */
export function targetsFor(expenditure: number, aim: Aim, rate: number | null, weightLb: number): Targets {
  const calories = Math.max(1200, Math.round((expenditure + (signedRate(aim, rate) * KCAL_PER_LB) / 7) / 10) * 10);
  const protein = Math.round(weightLb * (aim === "maintain" ? 0.8 : 1));
  const fat = Math.round((calories * 0.25) / 9);
  const carbs = Math.max(0, Math.round((calories - protein * 4 - fat * 9) / 4));
  return { calorie_goal: calories, protein_goal: protein, carbs_goal: carbs, fat_goal: fat };
}

/** Days until the goal weight at the planned rate, or null if there's no goal or it's the wrong direction. */
export function daysToGoal(currentLb: number, goalLb: number | null, aim: Aim, rate: number | null): number | null {
  const perDay = signedRate(aim, rate) / 7;
  if (!goalLb || perDay === 0) return null;
  const days = (goalLb - currentLb) / perDay;
  return days > 0 ? Math.ceil(days) : null;
}
