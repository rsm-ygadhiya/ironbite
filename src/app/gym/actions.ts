"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { query } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { dayHref, isISODay, todayISO } from "@/lib/day";
import { numbers, text, type FormState } from "@/lib/form";
import { e1rm } from "@/lib/gym";

function backToGym(day: string, extra = ""): never {
  revalidatePath("/gym");
  redirect(dayHref("/gym", day, extra));
}

export async function addSet(_: FormState, formData: FormData): Promise<FormState> {
  const me = await requireUser();
  const day = text(formData.get("day"), 10);
  const exerciseId = Number(formData.get("exercise_id"));
  const n = numbers(formData, { reps: { required: true, max: 1000 }, weight: { max: 3000 } });
  if (!n.ok) {
    return { error: n.field === "weight" ? `Weight has to be a number from 0 to ${n.max}, or blank for bodyweight.` : "Reps are required; weight can be blank for bodyweight." };
  }
  const reps = n.values.reps;
  const weight = n.values.weight ?? 0;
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
    ? weight > (best.best_w ?? 0) || e1rm(weight, reps) > (best.best_e ?? 0) + 0.01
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
