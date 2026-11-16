import "server-only";
import { query } from "./db";
import { countBack, shiftDay, weekStart } from "./day";

export type Exercise = { id: number; name: string; muscle: string; last_day: string | null; uses: number };
export type GymSet = { id: number; day: string; exercise_id: number; reps: number; weight: number; is_pr: boolean };

/** Epley estimated one-rep max; bodyweight sets (weight 0) fall back to reps. */
export function e1rm(weight: number, reps: number): number {
  return weight > 0 ? weight * (1 + reps / 30) : reps;
}

/** A set's load for display; weight 0 is a bodyweight set. */
export const fmtWeight = (weight: number) => (weight > 0 ? `${+weight.toFixed(1)}` : "BW");
export const fmtSet = (s: { weight: number; reps: number }) => `${fmtWeight(s.weight)}×${s.reps}`;

export async function listExercises(profileId: number): Promise<Exercise[]> {
  return query<Exercise>(
    `select e.id, e.name, e.muscle, max(s.day) as last_day, count(s.id)::int as uses
       from exercises e left join gym_sets s on s.exercise_id = e.id and s.profile_id = $1
      group by e.id order by max(s.day) desc nulls last, e.name`,
    [profileId],
  );
}

export async function getExercise(id: number) {
  const [e] = await query<{ id: number; name: string; muscle: string }>("select id, name, muscle from exercises where id = $1", [id]);
  return e ?? null;
}

export async function getSetsForDay(profileId: number, day: string): Promise<GymSet[]> {
  return query<GymSet>("select id, day, exercise_id, reps, weight, is_pr from gym_sets where profile_id = $1 and day = $2 order by created_at, id", [profileId, day]);
}

/** The most recent earlier session's sets for each exercise (for "last time" hints and prefill). */
export async function getLastSessions(profileId: number, exerciseIds: number[], beforeDay: string): Promise<Map<number, GymSet[]>> {
  const out = new Map<number, GymSet[]>();
  if (!exerciseIds.length) return out;
  const rows = await query<GymSet>(
    `select s.id, s.day, s.exercise_id, s.reps, s.weight, s.is_pr from gym_sets s
      join (select exercise_id, max(day) as day from gym_sets
             where profile_id = $3 and exercise_id = any($1::int[]) and day < $2 group by exercise_id) last
        on last.exercise_id = s.exercise_id and last.day = s.day
      where s.profile_id = $3
      order by s.created_at, s.id`,
    [exerciseIds, beforeDay, profileId],
  );
  for (const r of rows) out.set(r.exercise_id, [...(out.get(r.exercise_id) ?? []), r]);
  return out;
}

export async function getExerciseHistory(profileId: number, id: number): Promise<GymSet[]> {
  return query<GymSet>(
    "select id, day, exercise_id, reps, weight, is_pr from gym_sets where profile_id = $1 and exercise_id = $2 order by day desc, created_at, id limit 600",
    [profileId, id],
  );
}

/** The Monday-to-Sunday week of `day`, with which days had at least one set. */
export async function getWeek(profileId: number, day: string): Promise<{ days: string[]; trained: Set<string> }> {
  const start = weekStart(day);
  const days = Array.from({ length: 7 }, (_, i) => shiftDay(start, i));
  const rows = await query<{ day: string }>("select distinct day from gym_sets where profile_id = $1 and day between $2 and $3", [profileId, days[0], days[6]]);
  return { days, trained: new Set(rows.map((r) => r.day)) };
}

/** Consecutive weeks (Mon-Sun) with a training day, counting this week only once it has one. */
export async function getWeekStreak(profileId: number, today: string): Promise<number> {
  const rows = await query<{ day: string }>("select distinct day from gym_sets where profile_id = $1 and day <= $2 order by day desc limit 800", [profileId, today]);
  const weeks = new Set(rows.map((r) => weekStart(r.day)));
  const thisWeek = weekStart(today);
  return countBack(weeks.has(thisWeek) ? thisWeek : shiftDay(thisWeek, -7), 7, (w) => weeks.has(w));
}
