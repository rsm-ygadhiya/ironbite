"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { query } from "@/lib/db";
import { hashPassword, requireUser, sameSecret, stampOf, verifyPassword } from "@/lib/auth";
import { SESSION_COOKIE, makeSession } from "@/lib/session";
import { isISODay, isSlot, shiftDay, todayISO } from "@/lib/day";
import { getProgress } from "@/lib/progress";
import { lookupBarcode, searchOnline, type OnlineFood } from "@/lib/off";

export type FormState = { error?: string; ok?: string } | undefined;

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

async function cookieOptions() {
  return {
    // Secure only when actually served over HTTPS, so plain-http testing on the home network still logs in.
    httpOnly: true, secure: (await headers()).get("x-forwarded-proto") === "https", sameSite: "lax" as const,
    path: "/", maxAge: 60 * 60 * 24 * 365,
  };
}

// ---------- sign-in & account ----------

const slow = () => new Promise((r) => setTimeout(r, 700));

async function findByName(name: string) {
  const [p] = await query<{ id: number; password_hash: string | null }>(
    "select id, password_hash from profiles where lower(name) = lower($1) order by id limit 1", [name],
  );
  return p ?? null;
}

async function startSession(profileId: number, passwordHash: string): Promise<boolean> {
  const value = await makeSession(profileId, stampOf(passwordHash));
  if (!value) return false;
  (await cookies()).set(SESSION_COOKIE, value, await cookieOptions());
  return true;
}

export async function login(_: FormState, formData: FormData): Promise<FormState> {
  const name = text(formData.get("name"), 24);
  const password = text(formData.get("password"), 200);
  const p = name ? await findByName(name) : null;
  if (!p?.password_hash || !(await verifyPassword(password, p.password_hash))) {
    await slow();
    return { error: p && !p.password_hash ? "That name has no password yet. Use “Create an account” below." : "Wrong name or password." };
  }
  if (!(await startSession(p.id, p.password_hash))) return { error: "APP_PASSCODE isn't set on the server yet." };
  redirect("/");
}

/**
 * Create your own username and password. The invite code (APP_PASSCODE) keeps strangers out, since the
 * site is on the public internet. A name that already exists but has never had a password is claimed
 * (keeping its data); otherwise a new profile is made.
 */
export async function signup(_: FormState, formData: FormData): Promise<FormState> {
  const code = process.env.APP_PASSCODE;
  if (!code) return { error: "APP_PASSCODE isn't set on the server yet." };
  const name = text(formData.get("name"), 24);
  const password = text(formData.get("password"), 200);
  if (!sameSecret(text(formData.get("code"), 200), code)) {
    await slow();
    return { error: "Wrong invite code." };
  }
  if (name.length < 2) return { error: "Pick a username of at least 2 characters." };
  if (password.length < 8) return { error: "Pick a password of at least 8 characters." };
  if (sameSecret(password, code)) return { error: "Pick a password that's different from the invite code." };
  const existing = await findByName(name);
  if (existing?.password_hash) return { error: "That username is taken. Sign in instead, or pick another." };
  const hash = await hashPassword(password);
  let id = existing?.id;
  if (id) {
    await query("update profiles set password_hash = $1 where id = $2 and password_hash is null", [hash, id]);
  } else {
    const [{ n }] = await query<{ n: number }>("select count(*)::int as n from profiles");
    if (n >= 8) return { error: "This app is full (8 people)." };
    [{ id }] = await query<{ id: number }>("insert into profiles (name, password_hash) values ($1, $2) returning id", [name, hash]);
  }
  await startSession(id, hash);
  redirect("/");
}

export async function logout() {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
  jar.delete("ib_profile");
  redirect("/login");
}

export async function changePassword(_: FormState, formData: FormData): Promise<FormState> {
  const me = await requireUser();
  const [row] = await query<{ password_hash: string | null }>("select password_hash from profiles where id = $1", [me.id]);
  const next = text(formData.get("next"), 200);
  if (!(await verifyPassword(text(formData.get("current"), 200), row?.password_hash ?? null))) {
    await slow();
    return { error: "Current password is wrong." };
  }
  if (next.length < 8) return { error: "Pick a password of at least 8 characters." };
  const hash = await hashPassword(next);
  await query("update profiles set password_hash = $1 where id = $2", [hash, me.id]);
  await startSession(me.id, hash); // other devices are signed out; this one stays in
  return { ok: "Password changed. Other devices have been signed out." };
}

export async function renameProfile(_: FormState, formData: FormData): Promise<FormState> {
  const me = await requireUser();
  const name = text(formData.get("name"), 24);
  if (!name) return { error: "A name can't be blank." };
  const other = await findByName(name);
  if (other && other.id !== me.id) return { error: "Someone else already uses that name." };
  await query("update profiles set name = $1 where id = $2", [name, me.id]);
  revalidatePath("/", "layout");
  return { ok: "Saved. Sign in with this name from now on." };
}

// ---------- food ----------

export async function addFood(_: FormState, formData: FormData): Promise<FormState> {
  const me = await requireUser();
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
  const given = text(formData.get("source"), 20);
  const source = given === "claude" || given === "label" || given === "online" ? given : "manual";
  const [calories, protein, carbs, fat] = values;

  let mealId: number | null = null;
  if (formData.get("save") === "on") {
    const [m] = await query<{ id: number }>(
      `insert into saved_meals (profile_id, name, calories, protein, carbs, fat, times_used, last_used_at)
       values ($1, $2, $3, $4, $5, $6, 1, now()) returning id`,
      [me.id, name, Math.round(calories!), protein, carbs, fat],
    );
    mealId = m.id;
  }
  await query(
    `insert into food_entries (profile_id, day, slot, name, calories, protein, carbs, fat, source, meal_id)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
    [me.id, day, slot, name, Math.round(calories!), protein, carbs, fat, source, mealId],
  );
  back(day);
}

const round1 = (v: number) => Math.round(v * 10) / 10;

export async function logSavedMeal(formData: FormData) {
  const me = await requireUser();
  const id = Number(formData.get("meal_id"));
  const day = text(formData.get("day"), 10);
  const slot = text(formData.get("slot"), 20);
  const servings = Number(formData.get("servings") || 1);
  if (!Number.isInteger(id) || !isISODay(day) || !isSlot(slot) || !(servings > 0 && servings <= 10)) return;
  const [m] = await query<{ name: string; calories: number; protein: number | null; carbs: number | null; fat: number | null }>(
    "select name, calories, protein, carbs, fat from saved_meals where id = $1 and profile_id = $2", [id, me.id],
  );
  if (!m) return;
  const scale = (v: number | null) => (v == null ? null : round1(v * servings));
  await query(
    `insert into food_entries (profile_id, day, slot, name, calories, protein, carbs, fat, servings, source, meal_id)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'meal', $10)`,
    [me.id, day, slot, m.name, Math.round(m.calories * servings), scale(m.protein), scale(m.carbs), scale(m.fat), servings, id],
  );
  await query("update saved_meals set times_used = times_used + 1, last_used_at = now() where id = $1", [id]);
  back(day);
}

/** Log an item from the built-in food list, scaled by how many servings were eaten. */
export async function logFood(formData: FormData) {
  const me = await requireUser();
  const id = Number(formData.get("food_id"));
  const day = text(formData.get("day"), 10);
  const slot = text(formData.get("slot"), 20);
  const qty = Number(formData.get("qty") || 1);
  if (!Number.isInteger(id) || !isISODay(day) || !isSlot(slot) || !(qty > 0 && qty <= 20)) return;
  const [f] = await query<{ name: string; serving: string; calories: number; protein: number; carbs: number; fat: number }>(
    "select name, serving, calories, protein, carbs, fat from foods where id = $1", [id],
  );
  if (!f) return;
  await query(
    `insert into food_entries (profile_id, day, slot, name, calories, protein, carbs, fat, servings, source)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'food')`,
    [me.id, day, slot, `${f.name} (${f.serving})`, Math.round(f.calories * qty), round1(f.protein * qty), round1(f.carbs * qty), round1(f.fat * qty), qty],
  );
  back(day);
}

export async function deleteEntry(formData: FormData) {
  const me = await requireUser();
  const id = Number(formData.get("id"));
  if (Number.isInteger(id)) await query("delete from food_entries where id = $1 and profile_id = $2", [id, me.id]);
  revalidatePath("/");
}

/** Copy one meal slot's entries from another day (e.g. yesterday's breakfast) onto `day`. */
export async function copySlot(formData: FormData) {
  const me = await requireUser();
  const from = text(formData.get("from"), 10);
  const day = text(formData.get("day"), 10);
  const slot = text(formData.get("slot"), 20);
  if (!isISODay(from) || !isISODay(day) || !isSlot(slot) || from === day) return;
  await query(
    `insert into food_entries (profile_id, day, slot, name, calories, protein, carbs, fat, servings, source, meal_id)
     select profile_id, $3, slot, name, calories, protein, carbs, fat, servings, source, meal_id
       from food_entries where profile_id = $1 and day = $2 and slot = $4 order by created_at, id`,
    [me.id, from, day, slot],
  );
  revalidatePath("/");
}

// ---------- online food database ----------

export type OnlineResult = { foods: OnlineFood[]; error?: string };

export async function searchOnlineFoods(q: string): Promise<OnlineResult> {
  await requireUser();
  const term = String(q ?? "").trim().slice(0, 80);
  if (term.length < 2) return { foods: [] };
  try {
    // A string of digits is treated as a barcode.
    if (/^\d{8,14}$/.test(term)) {
      const f = await lookupBarcode(term);
      return f ? { foods: [f] } : { foods: [], error: "That barcode isn't in the database. Try Quick add or scan the label." };
    }
    return { foods: await searchOnline(term) };
  } catch {
    return { foods: [], error: "Couldn't reach the food database. Try again in a moment." };
  }
}

export async function deleteSavedMeal(formData: FormData) {
  const me = await requireUser();
  const id = Number(formData.get("id"));
  if (Number.isInteger(id)) await query("delete from saved_meals where id = $1 and profile_id = $2", [id, me.id]);
  revalidatePath("/add");
}

// ---------- goals ----------

const SEXES = ["male", "female"];
const ACTIVITIES = ["sedentary", "light", "moderate", "very"];
const AIMS = ["cut", "maintain", "bulk"];

export async function saveGoals(_: FormState, formData: FormData): Promise<FormState> {
  const me = await requireUser();
  let g: (number | null)[];
  let body: (number | null)[];
  try {
    g = [
      num(formData.get("calorie_goal"), { max: 10000 }),
      num(formData.get("protein_goal"), { max: 1000 }),
      num(formData.get("carbs_goal"), { max: 1500 }),
      num(formData.get("fat_goal"), { max: 1000 }),
    ].map((v) => (v == null ? null : Math.round(v)));
    body = [
      num(formData.get("age"), { max: 120 }), num(formData.get("height_cm"), { max: 260 }), num(formData.get("weight_lb"), { max: 900 }),
      num(formData.get("goal_rate"), { max: 3 }), num(formData.get("goal_weight_lb"), { max: 900 }),
    ];
  } catch {
    return { error: "Those have to be numbers of zero or more, or left blank." };
  }
  const pick = (name: string, allowed: string[]) => {
    const v = text(formData.get(name), 20);
    return allowed.includes(v) ? v : null;
  };
  await query(
    `update profiles set calorie_goal = $1, protein_goal = $2, carbs_goal = $3, fat_goal = $4,
            age = $5, height_cm = $6, weight_lb = $7, sex = $8, activity = $9, aim = $10,
            goal_rate = $11, goal_weight_lb = $12 where id = $13`,
    [...g, body[0] == null ? null : Math.round(body[0]), body[1], body[2], pick("sex", SEXES), pick("activity", ACTIVITIES), pick("aim", AIMS),
      body[3], body[4] || null, me.id],
  );
  revalidatePath("/", "layout");
  redirect(text(formData.get("next"), 20) === "progress" ? "/progress" : "/");
}

// ---------- weight & coaching ----------

export async function logWeight(_: FormState, formData: FormData): Promise<FormState> {
  const me = await requireUser();
  const day = text(formData.get("day"), 10) || todayISO();
  let lb: number | null;
  try {
    lb = num(formData.get("weight_lb"), { required: true, max: 900 });
  } catch {
    return { error: "Type your weight in pounds." };
  }
  if (!isISODay(day) || day > shiftDay(todayISO(), 1)) return { error: "That date doesn't look right." };
  if (lb! < 50) return { error: "That looks too low to be a body weight in pounds." };
  await query(
    `insert into weigh_ins (profile_id, day, weight_lb) values ($1, $2, $3)
     on conflict (profile_id, day) do update set weight_lb = excluded.weight_lb`,
    [me.id, day, lb],
  );
  // Keep the profile's body weight on the latest reading so formula estimates stay current.
  await query(
    `update profiles set weight_lb = (select weight_lb from weigh_ins where profile_id = $1 order by day desc limit 1) where id = $1`,
    [me.id],
  );
  revalidatePath("/", "layout");
  return undefined;
}

export async function deleteWeight(formData: FormData) {
  const me = await requireUser();
  const day = text(formData.get("day"), 10);
  if (isISODay(day)) await query("delete from weigh_ins where profile_id = $1 and day = $2", [me.id, day]);
  revalidatePath("/", "layout");
}

/** Weekly check-in: record the current expenditure estimate and, if accepted, move the targets to match it. */
export async function completeCheckin(formData: FormData) {
  const me = await requireUser();
  const today = todayISO();
  const p = await getProgress(me, today);
  if (!p.proposal || !p.expenditure) return;
  const accept = formData.get("accept") === "1";
  const t = accept ? p.proposal : { calorie_goal: me.calorie_goal, protein_goal: me.protein_goal, carbs_goal: me.carbs_goal, fat_goal: me.fat_goal };
  await query(
    `insert into checkins (profile_id, day, expenditure, trend_lb, avg_intake, calorie_goal, protein_goal, carbs_goal, fat_goal, accepted)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
    [me.id, today, p.expenditure.kcal, p.trendNow, p.expenditure.avgIntake == null ? null : Math.round(p.expenditure.avgIntake),
      t.calorie_goal, t.protein_goal, t.carbs_goal, t.fat_goal, accept],
  );
  if (accept) {
    await query(
      "update profiles set calorie_goal = $1, protein_goal = $2, carbs_goal = $3, fat_goal = $4, last_checkin = $5 where id = $6",
      [t.calorie_goal, t.protein_goal, t.carbs_goal, t.fat_goal, today, me.id],
    );
  } else {
    await query("update profiles set last_checkin = $1 where id = $2", [today, me.id]);
  }
  revalidatePath("/", "layout");
  redirect("/progress");
}

// ---------- gym ----------

function backToGym(day: string, extra = ""): never {
  revalidatePath("/gym");
  const qs = [day === todayISO() ? "" : `day=${day}`, extra].filter(Boolean).join("&");
  redirect(qs ? `/gym?${qs}` : "/gym");
}

export async function addSet(_: FormState, formData: FormData): Promise<FormState> {
  const me = await requireUser();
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
       from gym_sets where exercise_id = $1 and profile_id = $2`,
    [exerciseId, me.id],
  );
  // A PR only means something once there is history to beat.
  const isPr = best.n > 0 && (weight > 0
    ? weight > (best.best_w ?? 0) || weight * (1 + reps / 30) > (best.best_e ?? 0) + 0.01
    : reps > (best.best_reps ?? 0) && best.best_reps !== null);
  await query(
    "insert into gym_sets (profile_id, day, exercise_id, reps, weight, is_pr) values ($1, $2, $3, $4, $5, $6)",
    [me.id, day, exerciseId, reps, weight, isPr],
  );
  const added = text(formData.get("keep"), 300).match(/add=([\d,]+)/)?.[1];
  backToGym(day, [added ? `add=${added}` : "", `rest=${Date.now()}`, isPr ? `pr=${exerciseId}` : ""].filter(Boolean).join("&"));
}

export async function deleteSet(formData: FormData) {
  const me = await requireUser();
  const id = Number(formData.get("id"));
  if (Number.isInteger(id)) await query("delete from gym_sets where id = $1 and profile_id = $2", [id, me.id]);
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
