"use client";

import { useEffect, useState } from "react";

const PRESETS = [60, 90, 120, 180];
const KEY = "ib_rest_seconds";

function readPreset(): number {
  try {
    const v = Number(localStorage.getItem(KEY));
    return PRESETS.includes(v) ? v : 90;
  } catch {
    return 90;
  }
}

/** Rest countdown that starts when a set is logged (startedAt comes from the redirect URL). */
export function RestTimer({ startedAt }: { startedAt: number | null }) {
  const [now, setNow] = useState<number | null>(null);
  const [total, setTotal] = useState(90);
  const [hiddenFor, setHiddenFor] = useState<number | null>(null);

  useEffect(() => {
    // State is only set from timer callbacks, so the first paint matches the server render.
    const first = setTimeout(() => {
      setTotal(readPreset());
      setNow(Date.now());
    }, 0);
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, []);

  if (!startedAt || now === null || hiddenFor === startedAt) return null;
  const elapsed = Math.max(0, (now - startedAt) / 1000);
  if (elapsed > total + 60) return null; // stale (e.g. reopened the page much later)
  const left = Math.ceil(total - elapsed);
  const done = left <= 0;
  const pct = Math.min(elapsed / total, 1) * 100;
  const mmss = (s: number) => `${Math.floor(Math.abs(s) / 60)}:${String(Math.abs(s) % 60).padStart(2, "0")}`;

  const pick = (s: number) => {
    setTotal(s);
    try { localStorage.setItem(KEY, String(s)); } catch {}
  };

  return (
    <div className="fixed inset-x-0 bottom-[150px] z-30 px-4" role="timer" aria-live="polite">
      <div className={`mx-auto max-w-md overflow-hidden rounded-2xl border ${done ? "border-lime bg-lime text-bg" : "border-line bg-surface-2"} shadow-2xl`}>
        <div className="flex items-center gap-3 px-4 py-2.5">
          <div className="font-display text-2xl tabular-nums">{done ? "GO" : mmss(left)}</div>
          <div className="flex-1 text-sm">{done ? `Rest done · ${mmss(-left)} over` : "Resting"}</div>
          <div className="flex gap-1">
            {PRESETS.map((s) => (
              <button key={s} onClick={() => pick(s)} className={`rounded-md px-1.5 py-1 text-xs ${s === total ? (done ? "bg-bg text-lime" : "bg-lime text-bg") : "opacity-60"}`}>
                {s < 120 ? `${s}s` : `${s / 60}m`}
              </button>
            ))}
          </div>
          <button onClick={() => setHiddenFor(startedAt)} className="px-1 text-lg opacity-70" aria-label="Dismiss timer">×</button>
        </div>
        {!done && <div className="h-1 bg-lime" style={{ width: `${pct}%`, transition: "width 250ms linear" }} />}
      </div>
    </div>
  );
}
