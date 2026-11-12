import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION_COOKIE, isValidSession } from "./session";
import { query } from "./db";

export const PROFILE_COOKIE = "ib_profile";

export type Profile = {
  id: number; name: string;
  calorie_goal: number | null; protein_goal: number | null; carbs_goal: number | null; fat_goal: number | null;
  sex: string | null; age: number | null; height_cm: number | null; weight_lb: number | null;
  activity: string | null; aim: string | null;
  goal_rate: number | null; goal_weight_lb: number | null; last_checkin: string | null;
};

const PROFILE_COLS = "id, name, calorie_goal, protein_goal, carbs_goal, fat_goal, sex, age, height_cm, weight_lb, activity, aim, goal_rate, goal_weight_lb, last_checkin";

export async function listProfiles(): Promise<Profile[]> {
  return query<Profile>(`select ${PROFILE_COLS} from profiles order by id`);
}

/** Passcode check only (for the profile picker itself). */
export async function requireSession(): Promise<void> {
  const jar = await cookies();
  if (!(await isValidSession(jar.get(SESSION_COOKIE)?.value))) redirect("/login");
}

/**
 * Call at the top of every Server Action and protected page.
 * Returns the profile this device is logging as; sends them to the picker if none is chosen yet.
 */
export const requireUser = cache(async (): Promise<Profile> => {
  await requireSession();
  const id = Number((await cookies()).get(PROFILE_COOKIE)?.value);
  if (Number.isInteger(id) && id > 0) {
    const [p] = await query<Profile>(`select ${PROFILE_COLS} from profiles where id = $1`, [id]);
    if (p) return p;
  }
  redirect("/profiles");
});
