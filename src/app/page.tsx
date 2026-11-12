import Link from "next/link";
import { getEntries, getLogStreak, totalsOf, type Entry } from "@/lib/data";
import { isISODay, prettyDay, shiftDay, todayISO, SLOTS } from "@/lib/day";
import { requireUser } from "@/lib/auth";
import { copySlot, deleteEntry } from "./actions";
import { getProgress } from "@/lib/progress";
import { WeightForm } from "@/components/WeightForm";
import { MacroBar, Ring } from "@/components/Ring";
import { BottomBar } from "@/components/BottomBar";
import { ProfileChip } from "@/components/ProfileChip";
import { MacroSplit } from "@/components/MacroSplit";

const SLOT_LABEL = { breakfast: "Breakfast", lunch: "Lunch", dinner: "Dinner", snack: "Snacks" } as const;

function macroLine(e: Entry): string {
  return ([["P", e.protein], ["C", e.carbs], ["F", e.fat]] as const)
    .filter(([, v]) => v != null)
    .map(([k, v]) => `${k} ${Math.round(v!)}`)
    .join(" · ");
}

function cheer(eaten: number, goal: number | null, count: number): string {
  if (count === 0) return "Nothing logged yet. First bite counts.";
  if (!goal) return "Logging is the habit. Set a goal when you're ready.";
  const left = goal - eaten;
  if (left > goal * 0.5) return "Plenty of room left today.";
  if (left > 150) return "On track. Keep it steady.";
  if (left >= -100) return "Right on target. Nice.";
  return "Over today, and that's fine. Tomorrow resets.";
}

export default async function Home({ searchParams }: PageProps<"/">) {
  const me = await requireUser();
  const goals = me;
  const sp = await searchParams;
  const today = todayISO();
  const day = isISODay(sp.day) ? sp.day : today;
  const prevDay = shiftDay(day, -1);
  const [entries, streak, progress, prevEntries] = await Promise.all([
    getEntries(me.id, day), getLogStreak(me.id, today), getProgress(me, today, 30), getEntries(me.id, prevDay),
  ]);
  const t = totalsOf(entries);
  const goal = goals.calorie_goal;
  const left = goal ? goal - t.calories : null;
  const bySlot = Object.fromEntries(SLOTS.map((s) => [s, entries.filter((e) => e.slot === s)])) as Record<string, Entry[]>;
  const dayQ = day === today ? "" : `day=${day}&`;

  return (
    <main className="pt-safe px-4 pb-44">
      <header className="flex items-center justify-between py-2">
        <h1 className="font-display text-2xl tracking-tight">
          IRON<span className="text-lime">BITE</span>
        </h1>
        <div className="flex items-center gap-2">
          <span
            className="rounded-full border border-line bg-surface px-3 py-1 text-sm tabular-nums"
            title="Days in a row with food logged"
          >
            🔥 {streak}
          </span>
          <Link href="/settings" className="rounded-full border border-line bg-surface px-3 py-1 text-sm">Goals</Link>
          <ProfileChip name={me.name} />
        </div>
      </header>

      <nav className="mt-2 flex items-center justify-between">
        <Link href={`/?day=${shiftDay(day, -1)}`} className="grid size-10 place-items-center rounded-full bg-surface text-xl" aria-label="Previous day">‹</Link>
        <Link href="/" className="font-semibold">{prettyDay(day)}</Link>
        {day < today ? (
          <Link href={`/?day=${shiftDay(day, 1)}`} className="grid size-10 place-items-center rounded-full bg-surface text-xl" aria-label="Next day">›</Link>
        ) : (
          <span className="size-10" />
        )}
      </nav>

      <section className="mt-4 rounded-3xl border border-line bg-surface p-5">
        <div className="relative mx-auto grid w-fit place-items-center">
          <Ring value={t.calories} goal={goal} />
          <div className="absolute text-center">
            {left !== null ? (
              <>
                <div className={`font-display text-5xl tabular-nums ${left < 0 ? "text-danger" : ""}`}>{Math.abs(left)}</div>
                <div className="text-sm text-muted">{left < 0 ? "over" : "left"}</div>
              </>
            ) : (
              <>
                <div className="font-display text-5xl tabular-nums">{t.calories}</div>
                <div className="text-sm text-muted">eaten</div>
              </>
            )}
          </div>
        </div>
        <div className="mt-3 flex justify-center gap-6 text-sm">
          <span><b className="tabular-nums">{t.calories}</b> <span className="text-muted">eaten</span></span>
          {goal ? (
            <span><b className="tabular-nums">{goal}</b> <span className="text-muted">goal</span></span>
          ) : (
            <Link href="/settings" className="text-lime underline-offset-2 hover:underline">Set a goal →</Link>
          )}
        </div>
        <p className="mt-2 text-center text-sm text-muted">{cheer(t.calories, goal, entries.length)}</p>
        <div className="mt-5 flex gap-4">
          <MacroBar label="Protein" value={t.protein} goal={goals.protein_goal} color="var(--protein)" />
          <MacroBar label="Carbs" value={t.carbs} goal={goals.carbs_goal} color="var(--carbs)" />
          <MacroBar label="Fat" value={t.fat} goal={goals.fat_goal} color="var(--fat)" />
        </div>
      </section>

      {day === today && progress.checkinDue && (
        <Link href="/progress#checkin" className="mt-4 flex items-center justify-between rounded-2xl border border-lime/50 bg-lime/5 px-4 py-3 text-sm">
          <span><b>Weekly check-in is ready.</b> <span className="text-muted">See your updated targets.</span></span>
          <span className="text-lime">→</span>
        </Link>
      )}

      {day === today && (
        <section className="mt-4 rounded-2xl border border-line bg-surface p-4">
          <div className="mb-2 flex items-baseline justify-between text-sm">
            <h2 className="font-semibold">{progress.todayWeight ? "Weighed in today" : "Weigh in"}</h2>
            <Link href="/progress" className="text-muted tabular-nums">
              {progress.trendNow ? `trend ${progress.trendNow.toFixed(1)} lb` : "Progress"} ›
            </Link>
          </div>
          <WeightForm day={today} current={progress.todayWeight} />
        </section>
      )}

      <MacroSplit totals={t} goals={goals} entries={entries} />

      {SLOTS.map((slot) => {
        const list = bySlot[slot];
        const cals = list.reduce((s, e) => s + e.calories, 0);
        const before = prevEntries.filter((e) => e.slot === slot);
        return (
          <section key={slot} className="mt-4">
            <div className="flex items-center justify-between px-1">
              <h2 className="font-semibold">
                {SLOT_LABEL[slot]} {cals > 0 && <span className="ml-1 text-sm font-normal text-muted tabular-nums">{cals} cal</span>}
              </h2>
              <Link href={`/add?${dayQ}slot=${slot}`} className="text-sm text-lime">+ Add</Link>
            </div>
            {list.length === 0 && before.length > 0 && (
              <form action={copySlot} className="mt-1 px-1">
                <input type="hidden" name="from" value={prevDay} />
                <input type="hidden" name="day" value={day} />
                <input type="hidden" name="slot" value={slot} />
                <button className="max-w-full truncate text-left text-sm text-muted underline-offset-2 hover:underline">
                  ⧉ Same as {prettyDay(prevDay).toLowerCase()}: {before.map((e) => e.name).join(", ")} ({before.reduce((s, e) => s + e.calories, 0)} cal)
                </button>
              </form>
            )}
            {list.length > 0 && (
              <ul className="mt-2 divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
                {list.map((e) => (
                  <li key={e.id} className="flex items-center gap-3 px-4 py-3">
                    <div className="min-w-0 flex-1">
                      <div className="truncate">
                        {e.name}
                        {e.servings !== 1 && <span className="text-muted"> ×{e.servings}</span>}
                        {e.source === "claude" && <span className="ml-1.5 rounded bg-surface-2 px-1.5 py-0.5 text-[10px] text-muted">est.</span>}
                      </div>
                      {macroLine(e) && <div className="text-xs text-muted tabular-nums">{macroLine(e)}</div>}
                    </div>
                    <div className="tabular-nums font-semibold">{e.calories}</div>
                    <form action={deleteEntry}>
                      <input type="hidden" name="id" value={e.id} />
                      <button className="grid size-8 place-items-center rounded-full text-muted hover:bg-surface-2 hover:text-danger" aria-label={`Delete ${e.name}`}>×</button>
                    </form>
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}

      <BottomBar
        active="food"
        cta={<Link href={`/add${dayQ ? `?${dayQ.slice(0, -1)}` : ""}`} className="btn-primary block text-center text-lg">+ Log food</Link>}
      />
    </main>
  );
}
