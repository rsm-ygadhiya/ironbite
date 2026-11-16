"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { query } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { isISODay, shiftDay, todayISO } from "@/lib/day";
import { numbers, text, type FormState } from "@/lib/form";
import { getProgress } from "@/lib/progress";

export async function logWeight(_: FormState, formData: FormData): Promise<FormState> {
  const me = await requireUser();
  const day = text(formData.get("day"), 10) || todayISO();
  const n = numbers(formData, { weight_lb: { required: true, max: 900 } });
  if (!n.ok) return { error: "Type your weight in pounds." };
  const lb = n.values.weight_lb;
  if (!isISODay(day) || day > shiftDay(todayISO(), 1)) return { error: "That date doesn't look right." };
  if (lb < 50) return { error: "That looks too low to be a body weight in pounds." };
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
