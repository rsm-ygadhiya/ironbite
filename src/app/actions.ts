"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { query } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { SESSION_COOKIE, sessionToken } from "@/lib/session";
import { isISODay, isSlot, todayISO } from "@/lib/day";

export type FormState = { error?: string } | undefined;

function num(v: FormDataEntryValue | null, { required = false, max = 100000 } = {}): number | null {
  const s = typeof v === "string" ? v.trim() : "";
  if (!s) {
    if (required) throw new Error("missing");
    return null;
  }
  const n = Number(s);
  if (!Number.isFinite(n) || n < 0 || n > max) throw new Error("bad number");
  return n;
}

function text(v: FormDataEntryValue | null, max = 120): string {
  return (typeof v === "string" ? v : "").trim().slice(0, max);
}

function back(day: string): never {
  revalidatePath("/");
  redirect(day === todayISO() ? "/" : `/?day=${day}`);
}

// ---------- auth ----------

export async function login(_: FormState, formData: FormData): Promise<FormState> {
  const expected = await sessionToken();
  if (!expected) return { error: "APP_PASSCODE isn't set on the server yet." };
  const given = text(formData.get("passcode"), 200);
  if (given !== process.env.APP_PASSCODE) {
    await new Promise((r) => setTimeout(r, 600));
    return { error: "Wrong passcode." };
  }
  (await cookies()).set(SESSION_COOKIE, expected, {
    // Secure only when actually served over HTTPS, so plain-http testing on the home network still logs in.
    httpOnly: true, secure: (await headers()).get("x-forwarded-proto") === "https", sameSite: "lax",
    path: "/", maxAge: 60 * 60 * 24 * 365,
  });
  redirect("/");
}

export async function logout() {
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/login");
}

// ---------- food ----------

export async function addFood(_: FormState, formData: FormData): Promise<FormState> {
  await requireUser();
  const day = text(formData.get("day"), 10);
  const slot = text(formData.get("slot"), 20);
  const name = text(formData.get("name"));
  let values: (number | null)[];
  try {
    values = [
      num(formData.get("calories"), { required: true, max: 20000 }),
      num(formData.get("protein"), { max: 2000 }),
      num(formData.get("carbs"), { max: 3000 }),
      num(formData.get("fat"), { max: 2000 }),
    ];
  } catch {
    return { error: "Calories are required, and every number has to be zero or more." };
  }
  if (!name) return { error: "Give it a name, even a rough one." };
  if (!isISODay(day) || !isSlot(slot)) return { error: "Something's off with the date or meal." };
  const source = text(formData.get("source"), 20) === "claude" ? "claude" : "manual";
  const [calories, protein, carbs, fat] = values;

  let mealId: number | null = null;
  if (formData.get("save") === "on") {
    const [m] = await query<{ id: number }>(
      `insert into saved_meals (name, calories, protein, carbs, fat, times_used, last_used_at)
       values ($1, $2, $3, $4, $5, 1, now()) returning id`,
      [name, Math.round(calories!), protein, carbs, fat],
    );
    mealId = m.id;
  }
  await query(
    `insert into food_entries (day, slot, name, calories, protein, carbs, fat, source, meal_id)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
    [day, slot, name, Math.round(calories!), protein, carbs, fat, source, mealId],
  );
  back(day);
}

export async function logSavedMeal(formData: FormData) {
  await requireUser();
  const id = Number(formData.get("meal_id"));
  const day = text(formData.get("day"), 10);
  const slot = text(formData.get("slot"), 20);
  const servings = Number(formData.get("servings") || 1);
  if (!Number.isInteger(id) || !isISODay(day) || !isSlot(slot) || !(servings > 0 && servings <= 10)) return;
  const [m] = await query<{ name: string; calories: number; protein: number | null; carbs: number | null; fat: number | null }>(
    "select name, calories, protein, carbs, fat from saved_meals where id = $1", [id],
  );
  if (!m) return;
  const scale = (v: number | null) => (v == null ? null : Math.round(v * servings * 10) / 10);
  await query(
    `insert into food_entries (day, slot, name, calories, protein, carbs, fat, servings, source, meal_id)
     values ($1, $2, $3, $4, $5, $6, $7, $8, 'meal', $9)`,
    [day, slot, m.name, Math.round(m.calories * servings), scale(m.protein), scale(m.carbs), scale(m.fat), servings, id],
  );
  await query("update saved_meals set times_used = times_used + 1, last_used_at = now() where id = $1", [id]);
  back(day);
}

export async function deleteEntry(formData: FormData) {
  await requireUser();
  const id = Number(formData.get("id"));
  if (Number.isInteger(id)) await query("delete from food_entries where id = $1", [id]);
  revalidatePath("/");
}

export async function deleteSavedMeal(formData: FormData) {
  await requireUser();
  const id = Number(formData.get("id"));
  if (Number.isInteger(id)) await query("delete from saved_meals where id = $1", [id]);
  revalidatePath("/add");
}

// ---------- goals ----------

export async function saveGoals(_: FormState, formData: FormData): Promise<FormState> {
  await requireUser();
  let g: (number | null)[];
  try {
    g = [
      num(formData.get("calorie_goal"), { max: 10000 }),
      num(formData.get("protein_goal"), { max: 1000 }),
      num(formData.get("carbs_goal"), { max: 1500 }),
      num(formData.get("fat_goal"), { max: 1000 }),
    ].map((v) => (v == null ? null : Math.round(v)));
  } catch {
    return { error: "Goals have to be whole numbers, or left blank." };
  }
  await query(
    "update settings set calorie_goal = $1, protein_goal = $2, carbs_goal = $3, fat_goal = $4 where id = 1", g,
  );
  revalidatePath("/");
  redirect("/");
}

// ---------- gym ----------

function backToGym(day: string, extra = ""): never {
  revalidatePath("/gym");
  const qs = [day === todayISO() ? "" : `day=${day}`, extra].filter(Boolean).join("&");
  redirect(qs ? `/gym?${qs}` : "/gym");
}

export async function addSet(_: FormState, formData: FormData): Promise<FormState> {
  await requireUser();
  const day = text(formData.get("day"), 10);
  const exerciseId = Number(formData.get("exercise_id"));
  let reps: number, weight: number;
  try {
    reps = num(formData.get("reps"), { required: true, max: 1000 })!;
    weight = num(formData.get("weight"), { max: 3000 }) ?? 0;
  } catch {
    return { error: "Reps are required; weight can be blank for bodyweight." };
  }
  if (!isISODay(day) || !Number.isInteger(exerciseId) || !Number.isInteger(reps) || reps < 1) {
    return { error: "Reps need to be a whole number, 1 or more." };
  }
  const [best] = await query<{ best_w: number | null; best_e: number | null; best_reps: number | null; n: number }>(
    `select max(weight) as best_w, max(case when weight > 0 then weight * (1 + reps / 30.0) end) as best_e,
            max(case when weight = 0 then reps end) as best_reps, count(*)::int as n
       from gym_sets where exercise_id = $1`,
    [exerciseId],
  );
  // A PR only means something once there is history to beat.
  const isPr = best.n > 0 && (weight > 0
    ? weight > (best.best_w ?? 0) || weight * (1 + reps / 30) > (best.best_e ?? 0) + 0.01
    : reps > (best.best_reps ?? 0) && best.best_reps !== null);
  await query("insert into gym_sets (day, exercise_id, reps, weight, is_pr) values ($1, $2, $3, $4, $5)", [day, exerciseId, reps, weight, isPr]);
  const added = text(formData.get("keep"), 300).match(/add=([\d,]+)/)?.[1];
  backToGym(day, [added ? `add=${added}` : "", `rest=${Date.now()}`, isPr ? `pr=${exerciseId}` : ""].filter(Boolean).join("&"));
}

export async function deleteSet(formData: FormData) {
  await requireUser();
  const id = Number(formData.get("id"));
  if (Number.isInteger(id)) await query("delete from gym_sets where id = $1", [id]);
  revalidatePath("/gym");
}

export async function createExercise(_: FormState, formData: FormData): Promise<FormState> {
  await requireUser();
  const name = text(formData.get("name"), 60);
  const day = text(formData.get("day"), 10);
  const muscle = text(formData.get("muscle"), 20) || "other";
  if (!name) return { error: "Name it first." };
  const [row] = await query<{ id: number }>(
    `insert into exercises (name, muscle) values ($1, $2)
     on conflict (name) do update set name = excluded.name returning id`,
    [name, muscle],
  );
  backToGym(isISODay(day) ? day : todayISO(), `add=${row.id}`);
}
