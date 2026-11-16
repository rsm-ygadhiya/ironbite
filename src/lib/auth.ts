import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { SESSION_COOKIE, readSession } from "./session";
import { query } from "./db";
import type { Activity, Aim, Sex } from "./vocab";

export type Profile = {
  id: number; name: string;
  calorie_goal: number | null; protein_goal: number | null; carbs_goal: number | null; fat_goal: number | null;
  sex: Sex | null; age: number | null; height_cm: number | null; weight_lb: number | null;
  activity: Activity | null; aim: Aim | null;
  goal_rate: number | null; goal_weight_lb: number | null; last_checkin: string | null;
};

const PROFILE_COLS = "id, name, calorie_goal, protein_goal, carbs_goal, fat_goal, sex, age, height_cm, weight_lb, activity, aim, goal_rate, goal_weight_lb, last_checkin";

// ---------- passwords ----------

const derive = (password: string, salt: Buffer) =>
  new Promise<Buffer>((resolve, reject) => scrypt(password, salt, 32, (err, key) => (err ? reject(err) : resolve(key))));

/** `scrypt$<salt hex>$<key hex>` */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  return `scrypt$${salt.toString("hex")}$${(await derive(password, salt)).toString("hex")}`;
}

export async function verifyPassword(password: string, stored: string | null): Promise<boolean> {
  const [scheme, salt, key] = (stored ?? "").split("$");
  if (scheme !== "scrypt" || !salt || !key) return false;
  const want = Buffer.from(key, "hex");
  const got = await derive(password, Buffer.from(salt, "hex"));
  return want.length === got.length && timingSafeEqual(want, got);
}

/** Short fingerprint of a stored password hash; goes in the session so a password change ends old sessions. */
export const stampOf = (stored: string) => createHash("sha256").update(stored).digest("hex").slice(0, 16);

export function sameSecret(a: string, b: string): boolean {
  const x = createHash("sha256").update(a).digest(), y = createHash("sha256").update(b).digest();
  return timingSafeEqual(x, y);
}

// ---------- who is signed in ----------

/**
 * Call at the top of every Server Action and protected page.
 * Returns the signed-in person's profile, or sends them to the login page.
 */
export const requireUser = cache(async (): Promise<Profile> => {
  const session = await readSession((await cookies()).get(SESSION_COOKIE)?.value);
  if (session) {
    const [p] = await query<Profile & { password_hash: string | null }>(`select ${PROFILE_COLS}, password_hash from profiles where id = $1`, [session.profileId]);
    if (p?.password_hash && stampOf(p.password_hash) === session.stamp) {
      const { password_hash: _, ...profile } = p;
      void _;
      return profile;
    }
  }
  redirect("/login");
});
