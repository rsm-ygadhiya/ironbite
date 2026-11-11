/** Calorie ring. Fills to the goal; past the goal the overflow wraps in a warning color. */
export function Ring({ value, goal, size = 220 }: { value: number; goal: number | null; size?: number }) {
  const stroke = 18;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const ratio = goal ? value / goal : 0;
  const main = Math.min(ratio, 1);
  const over = goal ? Math.min(Math.max(ratio - 1, 0), 1) : 0;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--surface-2)" strokeWidth={stroke} />
      <circle
        cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--lime)" strokeWidth={stroke}
        strokeLinecap="round" strokeDasharray={`${main * c} ${c}`}
        style={{ transition: "stroke-dasharray 600ms ease" }}
      />
      {over > 0 && (
        <circle
          cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--danger)" strokeWidth={stroke}
          strokeLinecap="round" strokeDasharray={`${over * c} ${c}`}
        />
      )}
    </svg>
  );
}

export function MacroBar({ label, value, goal, color }: { label: string; value: number; goal: number | null; color: string }) {
  const pct = goal ? Math.min(value / goal, 1) * 100 : 0;
  return (
    <div className="flex-1">
      <div className="text-xs text-muted">{label}</div>
      <div className="text-sm tabular-nums">
        <b className="text-ink">{Math.round(value)}</b>
        <span className="text-muted">{goal ? ` / ${goal}g` : "g"}</span>
      </div>
      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-surface-2">
        <div className="h-full rounded-full" style={{ width: `${goal ? pct : value > 0 ? 100 : 0}%`, background: color, opacity: goal ? 1 : 0.35 }} />
      </div>
    </div>
  );
}
