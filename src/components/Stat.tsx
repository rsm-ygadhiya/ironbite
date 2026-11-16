/** A big number over a small caption. `boxed` draws it as a card of its own. */
export function Stat({ value, label, boxed = false }: { value: React.ReactNode; label: string; boxed?: boolean }) {
  return (
    <div className={boxed ? "rounded-2xl border border-line bg-surface px-2 py-3" : undefined}>
      <div className={`font-display tabular-nums ${boxed ? "text-xl" : "text-2xl"}`}>{value}</div>
      <div className="text-xs text-muted">{label}</div>
    </div>
  );
}
