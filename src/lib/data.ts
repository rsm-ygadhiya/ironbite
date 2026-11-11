import "server-only";
import { query } from "./db";
import type { Slot } from "./day";

export type Goals = { calorie_goal: number | null; protein_goal: number | null; carbs_goal: number | null; fat_goal: number | null };
export type Entry = {
  id: number; day: string; slot: Slot; name: string; calories: number;
  protein: number | null; carbs: number | null; fat: number | null;
  servings: number; source: string; meal_id: number | null;
};
export type SavedMeal = {
  id: number; name: string; calories: number;
  protein: number | null; carbs: number | null; fat: number | null; times_used: number;
};
export type Totals = { calories: number; protein: number; carbs: number; fat: number };

export async function getGoals(): Promise<Goals> {
  const [row] = await query<Goals>("select calorie_goal, protein_goal, carbs_goal, fat_goal from settings where id = 1");
  return row;
}

export async function getEntries(day: string): Promise<Entry[]> {
  return query<Entry>(
    `select id, day, slot, name, calories, protein, carbs, fat, servings, source, meal_id
       from food_entries where day = $1 order by created_at, id`,
    [day],
  );
}

export function totalsOf(entries: Entry[]): Totals {
  return entries.reduce(
    (t, e) => ({
      calories: t.calories + e.calories,
      protein: t.protein + (e.protein ?? 0),
      carbs: t.carbs + (e.carbs ?? 0),
      fat: t.fat + (e.fat ?? 0),
    }),
    { calories: 0, protein: 0, carbs: 0, fat: 0 },
  );
}

export async function getSavedMeals(): Promise<SavedMeal[]> {
  return query<SavedMeal>(
    `select id, name, calories, protein, carbs, fat, times_used from saved_meals
      order by times_used desc, coalesce(last_used_at, created_at) desc, id desc`,
  );
}

/** Consecutive days (ending today, or yesterday if today is still empty) with at least one food entry. */
export async function getLogStreak(today: string): Promise<number> {
  const rows = await query<{ day: string }>(
    "select distinct day from food_entries where day <= $1 order by day desc limit 400",
    [today],
  );
  const days = new Set(rows.map((r) => r.day));
  const d = new Date(today + "T12:00:00Z");
  if (!days.has(today)) d.setUTCDate(d.getUTCDate() - 1);
  let streak = 0;
  while (days.has(d.toISOString().slice(0, 10))) {
    streak++;
    d.setUTCDate(d.getUTCDate() - 1);
  }
  return streak;
}
