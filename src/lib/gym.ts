import "server-only";
import { query } from "./db";
import { shiftDay } from "./day";

export type Exercise = { id: number; name: string; muscle: string; last_day: string | null; uses: number };
export type GymSet = { id: number; day: string; exercise_id: number; reps: number; weight: number; is_pr: boolean };

/** Epley estimated one-rep max; bodyweight sets (weight 0) fall back to reps. */
export function e1rm(weight: number, reps: number): number {
  return weight > 0 ? weight * (1 + reps / 30) : reps;
}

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

/** Mon-based week of `day`, with which days had at least one set. */
export async function getWeek(profileId: number, day: string): Promise<{ days: string[]; trained: Set<string> }> {
  const dow = (new Date(day + "T12:00:00Z").getUTCDay() + 6) % 7;
  const start = shiftDay(day, -dow);
  const days = Array.from({ length: 7 }, (_, i) => shiftDay(start, i));
  const rows = await query<{ day: string }>("select distinct day from gym_sets where profile_id = $1 and day between $2 and $3", [profileId, days[0], days[6]]);
  return { days, trained: new Set(rows.map((r) => r.day)) };
}

/** Consecutive weeks (Mon-Sun) with at least `perWeek` training days, counting this week only once it qualifies. */
export async function getWeekStreak(profileId: number, today: string, perWeek = 1): Promise<number> {
  const rows = await query<{ day: string }>("select distinct day from gym_sets where profile_id = $1 and day <= $2 order by day desc limit 800", [profileId, today]);
  const weekKey = (d: string) => {
    const dow = (new Date(d + "T12:00:00Z").getUTCDay() + 6) % 7;
    return shiftDay(d, -dow);
  };
  const counts = new Map<string, number>();
  for (const r of rows) counts.set(weekKey(r.day), (counts.get(weekKey(r.day)) ?? 0) + 1);
  let wk = weekKey(today);
  if ((counts.get(wk) ?? 0) < perWeek) wk = shiftDay(wk, -7);
  let streak = 0;
  while ((counts.get(wk) ?? 0) >= perWeek) {
    streak++;
    wk = shiftDay(wk, -7);
  }
  return streak;
}
