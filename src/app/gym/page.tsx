import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { isISODay, prettyDay, shiftDay, todayISO } from "@/lib/day";
import { getLastSessions, getSetsForDay, getWeek, getWeekStreak, listExercises, type GymSet } from "@/lib/gym";
import { BottomBar } from "@/components/BottomBar";
import { ProfileChip } from "@/components/ProfileChip";
import { deleteSet } from "../actions";
import { SetForm } from "./SetForm";
import { RestTimer } from "./RestTimer";

const fmtW = (w: number) => (w > 0 ? `${+w.toFixed(1)} lb` : "BW");
const DOW = ["M", "T", "W", "T", "F", "S", "S"];

export default async function GymPage({ searchParams }: PageProps<"/gym">) {
  const me = await requireUser();
  const sp = await searchParams;
  const today = todayISO();
  const day = isISODay(sp.day) ? sp.day : today;
  const added = String(sp.add ?? "").split(",").map(Number).filter((n) => Number.isInteger(n) && n > 0);
  const restAt = Number(sp.rest);
  const prId = Number(sp.pr);

  const [sets, exercises, week, streak] = await Promise.all([getSetsForDay(me.id, day), listExercises(me.id), getWeek(me.id, day), getWeekStreak(me.id, today)]);
  const byId = new Map(exercises.map((e) => [e.id, e]));
  // Exercises in order of first set, then any just added from the picker.
  const order = [...new Set([...sets.map((s) => s.exercise_id), ...added])].filter((id) => byId.has(id));
  const last = await getLastSessions(me.id, order, day);
  const setsByEx = new Map<number, GymSet[]>();
  for (const s of sets) setsByEx.set(s.exercise_id, [...(setsByEx.get(s.exercise_id) ?? []), s]);

  const volume = sets.reduce((v, s) => v + s.weight * s.reps, 0);
  const prs = sets.filter((s) => s.is_pr).length;
  const trainedThisWeek = week.days.filter((d) => week.trained.has(d)).length;
  const dayQ = day === today ? "" : `day=${day}`;
  const keepAdded = (exId: number) => [dayQ, `add=${[...new Set([...added, exId])].join(",")}`].filter(Boolean).join("&");

  return (
    <main className="pt-safe px-4 pb-44">
      <header className="flex items-center justify-between py-2">
        <h1 className="font-display text-2xl tracking-tight">IRON<span className="text-lime">BITE</span></h1>
        <div className="flex items-center gap-2">
          <span className="rounded-full border border-line bg-surface px-3 py-1 text-sm tabular-nums" title="Weeks in a row with at least one workout">⚡ {streak} wk</span>
          <ProfileChip name={me.name} />
        </div>
      </header>

      <nav className="mt-2 flex items-center justify-between">
        <Link href={`/gym?day=${shiftDay(day, -1)}`} className="grid size-10 place-items-center rounded-full bg-surface text-xl" aria-label="Previous day">‹</Link>
        <Link href="/gym" className="font-semibold">{prettyDay(day)}</Link>
        {day < today ? (
          <Link href={`/gym?day=${shiftDay(day, 1)}`} className="grid size-10 place-items-center rounded-full bg-surface text-xl" aria-label="Next day">›</Link>
        ) : <span className="size-10" />}
      </nav>

      <section className="mt-4 rounded-3xl border border-line bg-surface p-4">
        <div className="flex justify-between">
          {week.days.map((d, i) => (
            <Link key={d} href={d === today ? "/gym" : `/gym?day=${d}`} className="flex flex-col items-center gap-1.5">
              <span className={`text-xs ${d === day ? "text-ink font-semibold" : "text-muted"}`}>{DOW[i]}</span>
              <span className={`grid size-9 place-items-center rounded-full text-sm ${week.trained.has(d) ? "bg-lime text-bg font-bold" : d > today ? "border border-dashed border-line text-muted" : "bg-surface-2 text-muted"} ${d === day ? "ring-2 ring-ink/60 ring-offset-2 ring-offset-surface" : ""}`}>
                {Number(d.slice(8))}
              </span>
            </Link>
          ))}
        </div>
        <div className="mt-4 grid grid-cols-3 text-center">
          <Stat value={trainedThisWeek} label="days this week" />
          <Stat value={sets.length} label="sets today" />
          <Stat value={volume >= 1000 ? `${(volume / 1000).toFixed(1)}k` : Math.round(volume)} label="lb volume" />
        </div>
        {prs > 0 && <p className="mt-3 text-center text-sm text-fat">🏆 {prs} PR{prs > 1 ? "s" : ""} today</p>}
      </section>

      {prId > 0 && byId.has(prId) && (
        <div className="pr-pop mt-4 rounded-2xl border border-fat/40 bg-fat/10 px-4 py-3 text-center">
          <div className="text-2xl">🏆</div>
          <div className="font-semibold">New PR on {byId.get(prId)!.name}!</div>
          <div className="text-sm text-muted">Heaviest or strongest set you’ve logged. Keep stacking.</div>
        </div>
      )}

      {order.length === 0 && (
        <div className="mt-6 rounded-2xl border border-dashed border-line p-6 text-center text-muted">
          <div className="text-3xl">🏋️</div>
          <p className="mt-2">No sets {day === today ? "yet today" : "this day"}. Add an exercise to start.</p>
        </div>
      )}

      {order.map((exId) => {
        const ex = byId.get(exId)!;
        const done = setsByEx.get(exId) ?? [];
        const prev = last.get(exId) ?? [];
        const seed = done.at(-1) ?? prev[done.length] ?? prev.at(-1);
        return (
          <section key={exId} className="mt-4 rounded-2xl border border-line bg-surface">
            <div className="flex items-center justify-between px-4 pt-3">
              <Link href={`/gym/exercise/${exId}`} className="font-semibold">{ex.name} <span className="text-muted">›</span></Link>
              <span className="text-xs text-muted capitalize">{ex.muscle}</span>
            </div>
            {prev.length > 0 && (
              <p className="px-4 text-xs text-muted">
                Last time ({prettyDay(prev[0].day)}): {prev.map((s) => `${s.weight > 0 ? +s.weight.toFixed(1) : "BW"}×${s.reps}`).join(", ")}
              </p>
            )}
            {done.length > 0 && (
              <ol className="mt-2 divide-y divide-line border-y border-line">
                {done.map((s, i) => {
                  const beat = prev[i] && (s.weight > prev[i].weight || (s.weight === prev[i].weight && s.reps > prev[i].reps));
                  return (
                    <li key={s.id} className="flex items-center gap-3 px-4 py-2">
                      <span className="w-6 text-sm text-muted tabular-nums">{i + 1}</span>
                      <span className="flex-1 tabular-nums">
                        <b>{fmtW(s.weight)}</b> <span className="text-muted">×</span> <b>{s.reps}</b>
                        {s.is_pr && <span className="ml-2 rounded bg-fat/15 px-1.5 py-0.5 text-xs text-fat">PR</span>}
                        {!s.is_pr && beat && <span className="ml-2 text-xs text-lime">▲ vs last</span>}
                      </span>
                      <form action={deleteSet}>
                        <input type="hidden" name="id" value={s.id} />
                        <button className="grid size-8 place-items-center rounded-full text-muted hover:text-danger" aria-label={`Delete set ${i + 1}`}>×</button>
                      </form>
                    </li>
                  );
                })}
              </ol>
            )}
            <SetForm day={day} exerciseId={exId} weight={seed?.weight ?? null} reps={seed?.reps ?? null} keep={keepAdded(exId)} />
          </section>
        );
      })}

      <RestTimer startedAt={Number.isFinite(restAt) && restAt > 0 ? restAt : null} />

      <BottomBar
        active="gym"
        cta={<Link href={`/gym/pick?${[dayQ, added.length ? `add=${added.join(",")}` : ""].filter(Boolean).join("&")}`} className="btn-primary block text-center text-lg">+ Add exercise</Link>}
      />
    </main>
  );
}

function Stat({ value, label }: { value: React.ReactNode; label: string }) {
  return (
    <div>
      <div className="font-display text-2xl tabular-nums">{value}</div>
      <div className="text-xs text-muted">{label}</div>
    </div>
  );
}
