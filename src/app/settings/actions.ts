"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { query } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { numbers, text, type FormState } from "@/lib/form";
import { isActivity, isAim, isSex } from "@/lib/vocab";

export async function saveGoals(_: FormState, formData: FormData): Promise<FormState> {
  const me = await requireUser();
  const n = numbers(formData, {
    calorie_goal: { max: 10000 }, protein_goal: { max: 1000 }, carbs_goal: { max: 1500 }, fat_goal: { max: 1000 },
    age: { max: 120 }, height_cm: { max: 260 }, weight_lb: { max: 900 }, goal_rate: { max: 3 }, goal_weight_lb: { max: 900 },
  });
  if (!n.ok) return { error: "Those have to be numbers of zero or more, or left blank." };
  const v = n.values;
  const whole = (x: number | null) => (x == null ? null : Math.round(x));
  const pick = <T extends string>(name: string, allowed: (value: unknown) => value is T) => {
    const value = text(formData.get(name), 20);
    return allowed(value) ? value : null;
  };
  await query(
    `update profiles set calorie_goal = $1, protein_goal = $2, carbs_goal = $3, fat_goal = $4,
            age = $5, height_cm = $6, weight_lb = $7, sex = $8, activity = $9, aim = $10,
            goal_rate = $11, goal_weight_lb = $12 where id = $13`,
    [whole(v.calorie_goal), whole(v.protein_goal), whole(v.carbs_goal), whole(v.fat_goal),
      whole(v.age), v.height_cm, v.weight_lb, pick("sex", isSex), pick("activity", isActivity), pick("aim", isAim),
      v.goal_rate, v.goal_weight_lb || null, me.id],
  );
  revalidatePath("/", "layout");
  redirect(text(formData.get("next"), 20) === "progress" ? "/progress" : "/");
}
