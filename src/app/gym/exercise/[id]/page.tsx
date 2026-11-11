import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { prettyDay } from "@/lib/day";
import { e1rm, getExercise, getExerciseHistory, type GymSet } from "@/lib/gym";

export default async function ExercisePage({ params }: PageProps<"/gym/exercise/[id]">) {
  const me = await requireUser();
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const [ex, history] = await Promise.all([getExercise(id), getExerciseHistory(me.id, id)]);
  if (!ex) notFound();

  const sessions = new Map<string, GymSet[]>();
  for (const s of history) sessions.set(s.day, [...(sessions.get(s.day) ?? []), s]);
  const bodyweight = history.length > 0 && history.every((s) => s.weight === 0);
  const score = (s: GymSet) => (bodyweight ? s.reps : e1rm(s.weight, s.reps));
  const best = history.reduce<GymSet | null>((b, s) => (!b || score(s) > score(b) ? s : b), null);
  const heaviest = history.reduce((m, s) => Math.max(m, s.weight), 0);
  // Chart: best set score per session, oldest → newest.
  const points = [...sessions.entries()].reverse().slice(-20).map(([day, sets]) => ({ day, v: Math.max(...sets.map(score)) }));

  return (
    <main className="pt-safe px-4 pb-16">
      <header className="flex items-center gap-3 py-2">
        <Link href="/gym" className="grid size-10 place-items-center rounded-full bg-surface text-xl" aria-label="Back">‹</Link>
        <h1 className="text-lg font-semibold">{ex.name}</h1>
      </header>

      {!best ? (
        <p className="mt-6 text-center text-muted">No sets logged yet.</p>
      ) : (
        <>
          <section className="mt-2 grid grid-cols-3 gap-2 text-center">
            <Card label={bodyweight ? "best reps" : "est. 1RM"} value={bodyweight ? best.reps : `${Math.round(score(best))}`} />
            <Card label="best set" value={`${best.weight > 0 ? +best.weight.toFixed(1) : "BW"}×${best.reps}`} />
            <Card label={bodyweight ? "sessions" : "heaviest"} value={bodyweight ? sessions.size : `${+heaviest.toFixed(1)}`} />
          </section>

          {points.length >= 2 && <Trend points={points} label={bodyweight ? "Best reps per session" : "Est. 1RM per session (lb)"} />}

          <h2 className="mt-6 px-1 text-xs uppercase tracking-wider text-muted">History</h2>
          <ul className="mt-2 divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
            {[...sessions.entries()].map(([day, sets]) => (
              <li key={day} className="px-4 py-3">
                <Link href={`/gym?day=${day}`} className="text-sm font-semibold">{prettyDay(day)}</Link>
                <div className="mt-1 flex flex-wrap gap-1.5 text-sm tabular-nums">
                  {sets.map((s) => (
                    <span key={s.id} className={`rounded-lg px-2 py-0.5 ${s.is_pr ? "bg-fat/15 text-fat" : "bg-surface-2"}`}>
                      {s.weight > 0 ? +s.weight.toFixed(1) : "BW"}×{s.reps}
                    </span>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </main>
  );
}

function Card({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-line bg-surface px-2 py-3">
      <div className="font-display text-xl tabular-nums">{value}</div>
      <div className="text-xs text-muted">{label}</div>
    </div>
  );
}

function Trend({ points, label }: { points: { day: string; v: number }[]; label: string }) {
  const W = 340, H = 120, P = 10;
  const vs = points.map((p) => p.v);
  const lo = Math.min(...vs), hi = Math.max(...vs), span = hi - lo || 1;
  const xy = points.map((p, i) => [P + (i * (W - 2 * P)) / (points.length - 1), H - P - ((p.v - lo) / span) * (H - 2 * P)] as const);
  const d = xy.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const first = vs[0], lastV = vs.at(-1)!;
  const change = first ? ((lastV - first) / first) * 100 : 0;
  return (
    <section className="mt-4 rounded-2xl border border-line bg-surface p-4">
      <div className="flex items-baseline justify-between text-sm">
        <span className="text-muted">{label}</span>
        <span className={change >= 0 ? "text-lime" : "text-danger"}>{change >= 0 ? "▲" : "▼"} {Math.abs(change).toFixed(0)}%</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-2 w-full" role="img" aria-label={`${label}: from ${Math.round(first)} to ${Math.round(lastV)}`}>
        <path d={`${d} L${xy.at(-1)![0]},${H} L${xy[0][0]},${H} Z`} fill="var(--lime)" opacity="0.08" />
        <path d={d} fill="none" stroke="var(--lime)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
        {xy.map(([x, y], i) => <circle key={i} cx={x} cy={y} r="3" fill="var(--bg)" stroke="var(--lime)" strokeWidth="2" />)}
      </svg>
    </section>
  );
}
