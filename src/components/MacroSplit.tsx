import type { Entry, Totals } from "@/lib/data";

type MacroGoals = { protein_goal: number | null; carbs_goal: number | null; fat_goal: number | null };

const MACROS = [
  { key: "protein", label: "Protein", color: "var(--protein)", kcal: 4, goal: "protein_goal" },
  { key: "carbs", label: "Carbs", color: "var(--carbs)", kcal: 4, goal: "carbs_goal" },
  { key: "fat", label: "Fat", color: "var(--fat)", kcal: 9, goal: "fat_goal" },
] as const;

/** Where the day's calories came from: grams, calories and share for protein, carbs and fat. */
export function MacroSplit({ totals, goals, entries }: { totals: Totals; goals: MacroGoals; entries: Entry[] }) {
  const rows = MACROS.map((m) => ({ ...m, grams: totals[m.key], cals: totals[m.key] * m.kcal, target: goals[m.goal] }));
  const macroCals = rows.reduce((s, r) => s + r.cals, 0);
  if (macroCals <= 0) return null;
  // Calories logged with no macro info at all (e.g. a quick add with only a calorie number).
  const untracked = entries.filter((e) => e.protein == null && e.carbs == null && e.fat == null).reduce((s, e) => s + e.calories, 0);

  return (
    <section className="mt-4 rounded-3xl border border-line bg-surface p-5">
      <h2 className="text-sm font-semibold">Macro breakdown</h2>
      <div className="mt-3 flex h-3 gap-0.5 overflow-hidden rounded-full" role="img"
        aria-label={rows.map((r) => `${r.label} ${Math.round((r.cals / macroCals) * 100)}%`).join(", ")}>
        {rows.map((r) => r.cals > 0 && <div key={r.key} style={{ width: `${(r.cals / macroCals) * 100}%`, background: r.color }} />)}
      </div>
      <table className="mt-3 w-full text-sm tabular-nums">
        <thead>
          <tr className="text-xs text-muted">
            <th className="text-left font-normal" />
            <th className="text-right font-normal">grams</th>
            <th className="text-right font-normal">cal</th>
            <th className="text-right font-normal">share</th>
            <th className="text-right font-normal">vs goal</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const left = r.target == null ? null : Math.round(r.target - r.grams);
            return (
              <tr key={r.key} className="border-t border-line">
                <td className="py-2">
                  <span className="mr-2 inline-block size-2.5 rounded-full" style={{ background: r.color }} />
                  {r.label}
                </td>
                <td className="text-right font-semibold">{Math.round(r.grams)}g</td>
                <td className="text-right text-muted">{Math.round(r.cals)}</td>
                <td className="text-right">{Math.round((r.cals / macroCals) * 100)}%</td>
                <td className={`text-right ${left == null ? "text-muted" : left < 0 ? "text-danger" : "text-muted"}`}>
                  {left == null ? "–" : left < 0 ? `${-left}g over` : `${left}g left`}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {untracked > 0 && (
        <p className="mt-2 text-xs text-muted">{untracked} cal today were logged without macros, so they aren’t in this split.</p>
      )}
    </section>
  );
}
