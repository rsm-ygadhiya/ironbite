"use client";

import { useRef, useState } from "react";

export type Pt = { day: string; v: number };
export type Series = { label: string; color: string; kind: "line" | "dots" | "bars"; points: Pt[] };

const W = 340, PL = 6, PR = 34, PT = 8, PB = 18;
const toMs = (d: string) => Date.parse(d + "T12:00:00Z");
const fmtDay = (d: string) => new Date(toMs(d)).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

/**
 * Small time-series chart on one shared y-axis. Drag or hover to read any day; the readout row
 * doubles as the legend, so series are never told apart by color alone.
 */
export function TimeChart({ series, from, to, unit = "", digits = 0, refLine, height = 150 }: {
  series: Series[]; from: string; to: string; unit?: string; digits?: number;
  refLine?: { v: number; label: string }; height?: number;
}) {
  const ref = useRef<SVGSVGElement>(null);
  const [hover, setHover] = useState<number | null>(null);
  const n = Math.max(1, Math.round((toMs(to) - toMs(from)) / 86400000));
  const idx = (d: string) => Math.round((toMs(d) - toMs(from)) / 86400000);
  const hasBars = series.some((s) => s.kind === "bars");
  const all = series.flatMap((s) => s.points.map((p) => p.v)).concat(refLine ? [refLine.v] : []);
  if (!all.length) return null;
  let lo = hasBars ? 0 : Math.min(...all), hi = Math.max(...all);
  const pad = (hi - lo || Math.abs(hi) * 0.02 || 1) * 0.12;
  if (!hasBars) lo -= pad;
  hi += pad;
  const H = height;
  const x = (i: number) => PL + (i * (W - PL - PR)) / n;
  const y = (v: number) => H - PB - ((v - lo) / (hi - lo)) * (H - PT - PB);
  const ticks = [0, 0.5, 1].map((t) => lo + (hi - lo) * (hasBars ? t * 0.9 : 0.08 + t * 0.8));
  const barW = Math.max(2, Math.min(14, (W - PL - PR) / (n + 1) - 2));

  // The day being read: the hovered one, else the latest day that has any data.
  const lastIdx = Math.max(...series.flatMap((s) => s.points.map((p) => idx(p.day))));
  const at = hover ?? lastIdx;
  const atDay = new Date(toMs(from) + at * 86400000).toISOString().slice(0, 10);
  const valueAt = (s: Series) => s.points.find((p) => p.day === atDay)?.v;
  const fmt = (v: number) => v.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });

  function move(e: React.PointerEvent) {
    const box = ref.current?.getBoundingClientRect();
    if (!box) return;
    const px = ((e.clientX - box.left) / box.width) * W;
    setHover(Math.min(n, Math.max(0, Math.round(((px - PL) / (W - PL - PR)) * n))));
  }

  return (
    <div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs tabular-nums">
        <span className="text-muted">{fmtDay(atDay)}</span>
        {series.map((s) => {
          const v = valueAt(s);
          return (
            <span key={s.label} className="flex items-center gap-1.5">
              {s.kind === "line"
                ? <span className="inline-block h-0.5 w-3.5 rounded-full" style={{ background: s.color }} />
                : <span className={`inline-block size-2 ${s.kind === "dots" ? "rounded-full" : "rounded-[2px]"}`} style={{ background: s.color }} />}
              <span className="text-muted">{s.label}</span>
              <b className="text-ink">{v == null ? "–" : `${fmt(v)}${unit}`}</b>
            </span>
          );
        })}
      </div>
      <svg ref={ref} viewBox={`0 0 ${W} ${H}`} className="mt-2 w-full touch-pan-y select-none" role="img"
        aria-label={series.map((s) => `${s.label}: ${s.points.length} points${s.points.length ? `, latest ${fmt(s.points.at(-1)!.v)}${unit}` : ""}`).join("; ")}
        onPointerMove={move} onPointerDown={move} onPointerLeave={() => setHover(null)}>
        {ticks.map((t, i) => (
          <g key={i}>
            <line x1={PL} x2={W - PR} y1={y(t)} y2={y(t)} stroke="var(--line)" strokeWidth="1" />
            <text x={W - PR + 4} y={y(t) + 3} fontSize="9" fill="var(--muted)">{fmt(t)}</text>
          </g>
        ))}
        {refLine && (
          <g>
            <line x1={PL} x2={W - PR} y1={y(refLine.v)} y2={y(refLine.v)} stroke="var(--ink)" strokeWidth="1" strokeDasharray="3 3" opacity="0.6" />
            <text x={PL + 2} y={y(refLine.v) - 3} fontSize="9" fill="var(--ink)" opacity="0.8">{refLine.label}</text>
          </g>
        )}
        {series.map((s) => {
          if (s.kind === "bars") {
            return s.points.map((p) => {
              const top = y(p.v), h = Math.max(1, H - PB - top);
              return <rect key={p.day} x={x(idx(p.day)) - barW / 2} y={top} width={barW} height={h} rx={Math.min(3, barW / 2)} fill={s.color}
                opacity={hover == null || idx(p.day) === at ? 1 : 0.45} />;
            });
          }
          if (s.kind === "dots") {
            return s.points.map((p) => <circle key={p.day} cx={x(idx(p.day))} cy={y(p.v)} r={n > 120 ? 1.5 : 2.5} fill={s.color} />);
          }
          const d = s.points.map((p, i) => `${i ? "L" : "M"}${x(idx(p.day)).toFixed(1)},${y(p.v).toFixed(1)}`).join(" ");
          return (
            <g key={s.label}>
              <path d={d} fill="none" stroke={s.color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
              {s.points.length === 1 && <circle cx={x(idx(s.points[0].day))} cy={y(s.points[0].v)} r="3" fill={s.color} />}
            </g>
          );
        })}
        {hover != null && (
          <g>
            <line x1={x(at)} x2={x(at)} y1={PT} y2={H - PB} stroke="var(--muted)" strokeWidth="1" />
            {series.filter((s) => s.kind !== "bars").map((s) => {
              const v = valueAt(s);
              return v == null ? null : <circle key={s.label} cx={x(at)} cy={y(v)} r="4" fill={s.color} stroke="var(--surface)" strokeWidth="2" />;
            })}
          </g>
        )}
        <text x={PL} y={H - 4} fontSize="9" fill="var(--muted)">{fmtDay(from)}</text>
        <text x={W - PR} y={H - 4} fontSize="9" fill="var(--muted)" textAnchor="end">{fmtDay(to)}</text>
      </svg>
    </div>
  );
}
