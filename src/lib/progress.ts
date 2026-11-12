import "server-only";
import { query } from "./db";
import type { Profile } from "./auth";
import { shiftDay } from "./day";
import {
  dayDiff, daysToGoal, expenditureAt, formulaExpenditure, targetsFor, trendSeries,
  type Aim, type Expenditure, type Targets, type TrendPoint, type Weigh,
} from "./coach";

export type Checkin = {
  id: number; day: string; expenditure: number; trend_lb: number | null; avg_intake: number | null;
  calorie_goal: number | null; accepted: boolean;
};

export type Progress = {
  weighIns: Weigh[];
  trend: TrendPoint[];
  /** Calories eaten per logged day (unlogged days are absent). */
  intake: Map<string, number>;
  todayWeight: number | null;
  trendNow: number | null;
  expenditure: Expenditure | null;
  aim: Aim | null;
  /** Targets the coach would set today; null until there is an aim, a weight and an expenditure. */
  proposal: Targets | null;
  checkinDue: boolean;
  daysToCheckin: number;
  daysToGoal: number | null;
};

const isAim = (v: string | null): v is Aim => v === "cut" || v === "maintain" || v === "bulk";

export async function getWeighIns(profileId: number): Promise<Weigh[]> {
  return query<Weigh>("select day, weight_lb from weigh_ins where profile_id = $1 order by day", [profileId]);
}

export async function getDailyIntake(profileId: number, fromDay: string, toDay: string): Promise<Map<string, number>> {
  const rows = await query<{ day: string; calories: number }>(
    "select day, sum(calories)::int as calories from food_entries where profile_id = $1 and day between $2 and $3 group by day",
    [profileId, fromDay, toDay],
  );
  return new Map(rows.map((r) => [r.day, r.calories]));
}

function priorFor(me: Profile, weightLb: number | null): number | null {
  return formulaExpenditure({ ...me, weight_lb: weightLb ?? me.weight_lb });
}

/** Everything the coach knows as of `today`. Today's food is left out of the maths because the day isn't over. */
export async function getProgress(me: Profile, today: string, historyDays = 400): Promise<Progress> {
  const yesterday = shiftDay(today, -1);
  const [weighIns, intake] = await Promise.all([getWeighIns(me.id), getDailyIntake(me.id, shiftDay(today, -historyDays), yesterday)]);
  const trend = trendSeries(weighIns);
  const trendNow = trend.at(-1)?.trend ?? null;
  const weightNow = trendNow ?? me.weight_lb;
  const expenditure = expenditureAt(weighIns, intake, yesterday, priorFor(me, weightNow));
  const aim = isAim(me.aim) ? me.aim : null;
  const proposal = aim && weightNow && expenditure ? targetsFor(expenditure.kcal, aim, me.goal_rate, weightNow) : null;
  const sinceCheckin = me.last_checkin ? dayDiff(me.last_checkin, today) : Infinity;
  return {
    weighIns, trend, intake,
    todayWeight: weighIns.find((w) => w.day === today)?.weight_lb ?? null,
    trendNow, expenditure, aim, proposal,
    checkinDue: !!proposal && sinceCheckin >= 7,
    daysToCheckin: Math.max(0, 7 - (Number.isFinite(sinceCheckin) ? sinceCheckin : 7)),
    daysToGoal: aim && weightNow ? daysToGoal(weightNow, me.goal_weight_lb, aim, me.goal_rate) : null,
  };
}

/** Expenditure estimate for each day in [fromDay, toDay], for the chart. */
export function expenditureHistory(p: Progress, me: Profile, fromDay: string, toDay: string): { day: string; v: number }[] {
  const out: { day: string; v: number }[] = [];
  const trendBy = new Map(p.trend.map((t) => [t.day, t.trend]));
  let lastTrend: number | null = null;
  for (let day = fromDay; day <= toDay; day = shiftDay(day, 1)) {
    lastTrend = trendBy.get(day) ?? lastTrend;
    const e = expenditureAt(p.weighIns, p.intake, day, priorFor(me, lastTrend));
    if (e && e.confidence > 0) out.push({ day, v: e.kcal });
  }
  return out;
}

export async function getCheckins(profileId: number, limit = 8): Promise<Checkin[]> {
  return query<Checkin>(
    "select id, day, expenditure, trend_lb, avg_intake, calorie_goal, accepted from checkins where profile_id = $1 order by day desc, id desc limit $2",
    [profileId, limit],
  );
}
