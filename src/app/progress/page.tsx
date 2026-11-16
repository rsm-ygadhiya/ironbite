import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { dayDiff, prettyDay, shiftDay, todayISO } from "@/lib/day";
import { KCAL_PER_DAY_PER_LB_WEEK, signedRate } from "@/lib/coach";
import { LIMITS, MACROS } from "@/lib/vocab";
import { expenditureHistory, getCheckins, getProgress } from "@/lib/progress";
import { BottomBar } from "@/components/BottomBar";
import { ProfileChip } from "@/components/ProfileChip";
import { TimeChart } from "@/components/TimeChart";
import { WeightForm } from "./WeightForm";
import { completeCheckin, deleteWeight } from "./actions";

const RANGES = { "1m": ["1M", 30], "3m": ["3M", 90], all: ["All", LIMITS.historyDays] } as const;
type RangeKey = keyof typeof RANGES;
const signed = (v: number, digits = 1) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toFixed(digits)}`;

export default async function ProgressPage({ searchParams }: PageProps<"/progress">) {
  const me = await requireUser();
  const sp = await searchParams;
  const today = todayISO();
  const range: RangeKey = sp.range === "3m" || sp.range === "all" ? sp.range : "1m";
  const [p, checkins] = await Promise.all([getProgress(me, today), getCheckins(me.id, 6)]);

  const firstData = [p.weighIns[0]?.day, [...p.intake.keys()].sort()[0]].filter(Boolean).sort()[0] ?? today;
  const from = [shiftDay(today, -RANGES[range][1]), range === "all" ? firstData : ""].sort().at(-1)!;
  const start = from > shiftDay(today, -13) ? shiftDay(today, -13) : from;
  const inRange = <T extends { day: string }>(xs: T[]) => xs.filter((x) => x.day >= start && x.day <= today);

  const scale = inRange(p.weighIns).map((w) => ({ day: w.day, v: w.weight_lb }));
  const trend = inRange(p.trend).map((t) => ({ day: t.day, v: t.trend }));
  const spent = expenditureHistory(p, me, start, shiftDay(today, -1));
  const intakeFrom = start > shiftDay(today, -29) ? start : shiftDay(today, -29);
  const eaten = [...p.intake].filter(([d]) => d >= intakeFrom).map(([day, v]) => ({ day, v })).sort((a, b) => a.day.localeCompare(b.day));

  const e = p.expenditure;
  const showCheckin = !!p.proposal && (p.checkinDue || sp.checkin === "1");
  const plan = p.aim ? signedRate(p.aim, me.goal_rate) : 0;
  const proposal = p.proposal;
  const rows = proposal ? [
    { label: "Calories", now: me.calorie_goal, next: proposal.calorie_goal, unit: "" },
    ...MACROS.map((m) => ({ label: m.label, now: me[m.goal], next: proposal[m.goal], unit: "g" })),
  ] : [];
  const rangeHref = (r: RangeKey) => (r === "1m" ? "/progress" : `/progress?range=${r}`);

  return (
    <main className="pt-safe px-4 pb-32">
      <header className="flex items-center justify-between py-2">
        <h1 className="font-display text-2xl tracking-tight">IRON<span className="text-lime">BITE</span></h1>
        <div className="flex items-center gap-2">
          <Link href="/settings?next=progress" className="rounded-full border border-line bg-surface px-3 py-1 text-sm">Goals</Link>
          <ProfileChip name={me.name} />
        </div>
      </header>

      <section className="mt-2 rounded-3xl border border-line bg-surface p-4">
        <h2 className="mb-2 text-sm font-semibold">Weigh in</h2>
        <WeightForm day={today} current={p.todayWeight} pickDay />
        <p className="mt-2 text-xs text-muted">Same time each day works best. Missed days are fine; you can back-fill with the date.</p>
      </section>

      <section className="mt-3 grid grid-cols-2 gap-2">
        <Tile label="Trend weight" value={p.trendNow ? p.trendNow.toFixed(1) : "–"} unit="lb"
          note={e?.ratePerWeek != null ? `${signed(e.ratePerWeek)} lb/week lately` : "Smoothed, ignores daily swings"} />
        <Tile label="Expenditure" value={e ? e.kcal.toLocaleString("en-US") : "–"} unit="cal/day"
          note={!e ? "Needs weigh-ins and food logs" : e.confidence === 0 ? "Formula estimate for now" : e.confidence < 1 ? `Adapting · ${Math.round(e.confidence * 100)}% from your data` : "From your own data"} />
        <Tile label="Average intake" value={e?.avgIntake != null ? Math.round(e.avgIntake).toLocaleString("en-US") : "–"} unit="cal/day"
          note={e?.loggedDays ? `${e.loggedDays} logged day${e.loggedDays > 1 ? "s" : ""}, last ${LIMITS.windowDays / 7} weeks` : "No logged days yet"} />
        <Tile label="Goal" value={p.aim ? (plan === 0 ? "Maintain" : `${signed(plan)}`) : "–"} unit={p.aim && plan !== 0 ? "lb/week" : ""}
          note={!p.aim ? "Set a program in Goals" : me.goal_weight_lb && p.daysToGoal
            ? `${+me.goal_weight_lb.toFixed(1)} lb around ${prettyDay(shiftDay(today, p.daysToGoal))}`
            : me.goal_weight_lb ? `Target ${+me.goal_weight_lb.toFixed(1)} lb` : "No target weight set"} />
      </section>

      <section id="checkin" className={`mt-3 rounded-3xl border p-4 ${showCheckin ? "border-lime/50 bg-lime/5" : "border-line bg-surface"}`}>
        <h2 className="text-sm font-semibold">Weekly check-in</h2>
        {!p.aim ? (
          <p className="mt-1 text-sm text-muted">
            Pick a program (lose, maintain or gain) and your targets get re-tuned each week from how your weight actually responds.{" "}
            <Link href="/settings?next=progress" className="text-lime">Set it up →</Link>
          </p>
        ) : !p.proposal || !e ? (
          <p className="mt-1 text-sm text-muted">
            Not enough to go on yet. Log your weight{me.age && me.height_cm ? "" : ", or fill in age and height in Goals,"} and the first check-in unlocks.
          </p>
        ) : showCheckin ? (
          <>
            <p className="mt-1 text-sm text-muted">
              You’re burning about <b className="text-ink tabular-nums">{e.kcal.toLocaleString("en-US")}</b> cal a day
              {e.confidence === 0 ? " (formula estimate until there’s a week of data)" : ""}.
              {plan === 0 ? " Eating that holds your weight steady." : ` To ${plan < 0 ? "lose" : "gain"} ${Math.abs(plan)} lb a week, eat ${Math.abs(Math.round(plan * KCAL_PER_DAY_PER_LB_WEEK))} ${plan < 0 ? "under" : "over"} it.`}
            </p>
            <table className="mt-3 w-full text-sm tabular-nums">
              <thead>
                <tr className="text-xs text-muted">
                  <th className="text-left font-normal" /><th className="text-right font-normal">now</th><th className="text-right font-normal">new</th><th className="text-right font-normal">change</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ label, now, next, unit }) => (
                  <tr key={label} className="border-t border-line">
                    <td className="py-2">{label}</td>
                    <td className="text-right text-muted">{now == null ? "–" : `${now}${unit}`}</td>
                    <td className="text-right font-semibold">{next}{unit}</td>
                    <td className="text-right text-muted">{now == null || now === next ? "–" : `${signed(next - now, 0)}${unit}`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <form action={completeCheckin} className="mt-3 grid grid-cols-2 gap-2">
              <button name="accept" value="0" className="rounded-2xl bg-surface-2 py-3 text-sm font-semibold">Keep current</button>
              <button name="accept" value="1" className="btn-primary py-3 text-sm">Use new targets</button>
            </form>
          </>
        ) : (
          <p className="mt-1 text-sm text-muted">
            {p.daysToCheckin > 0 ? `Next one in ${p.daysToCheckin} day${p.daysToCheckin > 1 ? "s" : ""}.` : "Ready when you are."}{" "}
            <Link href="/progress?checkin=1#checkin" className="text-lime">Check in now →</Link>
          </p>
        )}
        {checkins.length > 0 && !showCheckin && (
          <ul className="mt-3 divide-y divide-line border-t border-line text-sm tabular-nums">
            {checkins.map((c) => (
              <li key={c.id} className="flex items-center justify-between py-2">
                <span className="text-muted">{prettyDay(c.day)}</span>
                <span>
                  burning {c.expenditure.toLocaleString("en-US")}
                  <span className="text-muted"> → </span>
                  {c.calorie_goal ? `${c.calorie_goal.toLocaleString("en-US")} cal target` : "no target"}
                  {!c.accepted && <span className="text-muted"> (kept)</span>}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <nav className="mt-4 grid grid-cols-3 rounded-2xl bg-surface p-1 text-sm" aria-label="Chart range">
        {(Object.keys(RANGES) as RangeKey[]).map((r) => (
          <Link key={r} href={rangeHref(r)} scroll={false} aria-current={r === range ? "true" : undefined}
            className={`rounded-xl py-1.5 text-center ${r === range ? "bg-surface-2 font-semibold text-ink" : "text-muted"}`}>
            {RANGES[r][0]}
          </Link>
        ))}
      </nav>

      <ChartCard title="Weight" empty={scale.length === 0 && "Log a weigh-in to start your trend line."}>
        <TimeChart from={start} to={today} unit=" lb" digits={1}
          refLine={me.goal_weight_lb && scale.length && Math.abs(me.goal_weight_lb - scale.at(-1)!.v) < 6 ? { v: me.goal_weight_lb, label: "goal" } : undefined}
          series={[{ label: "Scale", color: "var(--muted)", kind: "dots", points: scale }, { label: "Trend", color: "var(--lime)", kind: "line", points: trend }]} />
      </ChartCard>

      <ChartCard title="Expenditure" empty={spent.length === 0 && "Shows up after about a week of weigh-ins and food logs."}>
        <TimeChart from={start} to={today} unit=" cal"
          series={[{ label: "Burned per day", color: "var(--carbs)", kind: "line", points: spent }]} />
      </ChartCard>

      <ChartCard title="Calories eaten" empty={eaten.length === 0 && "No completed days logged in this range."}>
        <TimeChart from={intakeFrom} to={today} unit=" cal" refLine={me.calorie_goal ? { v: me.calorie_goal, label: "target" } : undefined}
          series={[{ label: "Eaten", color: "var(--lime)", kind: "bars", points: eaten }]} />
      </ChartCard>

      {p.weighIns.length > 0 && (
        <section className="mt-4">
          <h2 className="px-1 text-xs uppercase tracking-wider text-muted">Recent weigh-ins</h2>
          <ul className="mt-2 divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
            {p.weighIns.slice(-8).reverse().map((w) => {
              const t = p.trend.find((x) => x.day === w.day)?.trend;
              return (
                <li key={w.day} className="flex items-center gap-3 px-4 py-2.5 text-sm tabular-nums">
                  <span className="flex-1">{prettyDay(w.day)}{dayDiff(w.day, today) > 300 ? ` ${w.day.slice(0, 4)}` : ""}</span>
                  <b>{w.weight_lb.toFixed(1)} lb</b>
                  <span className="w-24 text-right text-xs text-muted">{t ? `trend ${t.toFixed(1)}` : ""}</span>
                  <form action={deleteWeight}>
                    <input type="hidden" name="day" value={w.day} />
                    <button className="grid size-8 place-items-center rounded-full text-muted hover:bg-surface-2 hover:text-danger" aria-label={`Delete weigh-in for ${prettyDay(w.day)}`}>×</button>
                  </form>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <BottomBar active="progress" />
    </main>
  );
}

function Tile({ label, value, unit, note }: { label: string; value: string; unit: string; note: string }) {
  return (
    <div className="rounded-2xl border border-line bg-surface p-3">
      <div className="text-xs text-muted">{label}</div>
      <div className="mt-0.5 font-display text-2xl tabular-nums">
        {value} <span className="font-sans text-xs font-normal text-muted">{unit}</span>
      </div>
      <div className="mt-0.5 text-xs text-muted">{note}</div>
    </div>
  );
}

function ChartCard({ title, empty, children }: { title: string; empty: string | false; children: React.ReactNode }) {
  return (
    <section className="mt-3 rounded-3xl border border-line bg-surface p-4">
      <h2 className="mb-2 text-sm font-semibold">{title}</h2>
      {empty ? <p className="py-6 text-center text-sm text-muted">{empty}</p> : children}
    </section>
  );
}
