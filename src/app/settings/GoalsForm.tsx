"use client";

import { useActionState, useState } from "react";
import { saveGoals, type FormState } from "../actions";
import type { Profile } from "@/lib/auth";
import { DEFAULT_RATE, formulaExpenditure, targetsFor } from "@/lib/coach";

const FIELDS = [
  ["calorie_goal", "Calories", "kcal", "text-lime"],
  ["protein_goal", "Protein", "g", "text-protein"],
  ["carbs_goal", "Carbs", "g", "text-carbs"],
  ["fat_goal", "Fat", "g", "text-fat"],
] as const;
type GoalKey = (typeof FIELDS)[number][0];

const ACTIVITY = { sedentary: "Mostly sitting", light: "Light (1–3 workouts/wk)", moderate: "Moderate (3–5/wk)", very: "Very active (6–7/wk)" } as const;
const AIM = { cut: "Lose fat", maintain: "Maintain", bulk: "Build muscle" } as const;
const RATES = { cut: [0.5, 1, 1.5, 2], bulk: [0.25, 0.5, 0.75, 1] } as const;

export function GoalsForm({ profile, next = "" }: { profile: Profile; next?: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveGoals, undefined);
  const [goals, setGoals] = useState<Record<GoalKey, string>>({
    calorie_goal: String(profile.calorie_goal ?? ""), protein_goal: String(profile.protein_goal ?? ""),
    carbs_goal: String(profile.carbs_goal ?? ""), fat_goal: String(profile.fat_goal ?? ""),
  });
  const totalIn = profile.height_cm ? Math.round(profile.height_cm / 2.54) : null;
  const [body, setBody] = useState({
    sex: profile.sex ?? "male", age: String(profile.age ?? ""), ft: totalIn ? String(Math.floor(totalIn / 12)) : "", inch: totalIn ? String(totalIn % 12) : "",
    lb: String(profile.weight_lb ?? ""), activity: (profile.activity ?? "moderate") as keyof typeof ACTIVITY, aim: (profile.aim ?? "maintain") as keyof typeof AIM,
    rate: String(profile.goal_rate ?? ""), goalLb: String(profile.goal_weight_lb ?? ""),
  });
  const rate = body.aim === "maintain" ? 0 : Number(body.rate) || DEFAULT_RATE[body.aim];
  const [note, setNote] = useState("");
  const cm = (Number(body.ft) * 12 + Number(body.inch)) * 2.54;
  const ready = Number(body.age) > 0 && cm > 0 && Number(body.lb) > 0;
  const set = (k: keyof typeof body) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setBody({ ...body, [k]: e.target.value });

  function fill() {
    const burn = formulaExpenditure({ sex: body.sex, age: Number(body.age), height_cm: cm, weight_lb: Number(body.lb), activity: body.activity })!;
    const g = targetsFor(burn, body.aim, rate, Number(body.lb));
    setGoals({ calorie_goal: String(g.calorie_goal), protein_goal: String(g.protein_goal), carbs_goal: String(g.carbs_goal), fat_goal: String(g.fat_goal) });
    setNote("Filled in below. Tweak anything, then save.");
  }

  const macroCals = Number(goals.protein_goal) * 4 + Number(goals.carbs_goal) * 4 + Number(goals.fat_goal) * 9;

  return (
    <form action={action} className="mt-2 space-y-3">
      <input type="hidden" name="next" value={next} />
      <section className="space-y-3 rounded-2xl border border-line bg-surface p-4">
        <h2 className="text-sm font-semibold">Work it out for me</h2>
        <div className="grid grid-cols-2 gap-2">
          <label className="block"><span className="mb-1 block text-xs text-muted">Sex</span>
            <select name="sex" value={body.sex} onChange={set("sex")} className="field"><option value="male">Male</option><option value="female">Female</option></select>
          </label>
          <label className="block"><span className="mb-1 block text-xs text-muted">Age</span>
            <input name="age" type="number" inputMode="numeric" value={body.age} onChange={set("age")} className="field" placeholder="–" />
          </label>
          <div><span className="mb-1 block text-xs text-muted">Height</span>
            <div className="flex gap-1.5">
              <input type="number" inputMode="numeric" value={body.ft} onChange={set("ft")} className="field" placeholder="ft" aria-label="Height, feet" />
              <input type="number" inputMode="numeric" value={body.inch} onChange={set("inch")} className="field" placeholder="in" aria-label="Height, inches" />
            </div>
            <input type="hidden" name="height_cm" value={cm > 0 ? cm.toFixed(1) : ""} />
          </div>
          <label className="block"><span className="mb-1 block text-xs text-muted">Weight (lb)</span>
            <input name="weight_lb" type="number" inputMode="decimal" step="any" value={body.lb} onChange={set("lb")} className="field" placeholder="–" />
          </label>
          <label className="block"><span className="mb-1 block text-xs text-muted">Activity</span>
            <select name="activity" value={body.activity} onChange={set("activity")} className="field">
              {Object.entries(ACTIVITY).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
            </select>
          </label>
          <label className="block"><span className="mb-1 block text-xs text-muted">Aim</span>
            <select name="aim" value={body.aim} onChange={set("aim")} className="field">
              {Object.entries(AIM).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
            </select>
          </label>
          {body.aim !== "maintain" && (
            <label className="block"><span className="mb-1 block text-xs text-muted">Pace (lb per week)</span>
              <select name="goal_rate" value={String(rate)} onChange={set("rate")} className="field">
                {RATES[body.aim].map((r) => <option key={r} value={r}>{body.aim === "cut" ? "−" : "+"}{r} lb/week</option>)}
              </select>
            </label>
          )}
          {body.aim !== "maintain" && (
            <label className="block"><span className="mb-1 block text-xs text-muted">Target weight (lb)</span>
              <input name="goal_weight_lb" type="number" inputMode="decimal" step="any" value={body.goalLb} onChange={set("goalLb")} className="field" placeholder="optional" />
            </label>
          )}
        </div>
        <button type="button" onClick={fill} disabled={!ready} className="w-full rounded-xl bg-surface-2 py-2.5 text-sm font-semibold text-lime disabled:text-muted">Suggest my goals</button>
        <p className="text-xs text-muted">{note || "A standard starting estimate (Mifflin-St Jeor), not medical advice. Once you log weigh-ins, the weekly check-in on Progress re-tunes these from your real results."}</p>
      </section>

      <p className="px-1 text-sm text-muted">Leave any of these blank and the app just tracks the number without a target.</p>
      {FIELDS.map(([name, label, unit, color]) => (
        <label key={name} className="flex items-center gap-3 rounded-2xl border border-line bg-surface px-4 py-2">
          <span className={`w-20 text-sm font-semibold ${color}`}>{label}</span>
          <input name={name} type="number" inputMode="numeric" value={goals[name]} onChange={(e) => setGoals({ ...goals, [name]: e.target.value })} placeholder="–"
            className="min-w-0 flex-1 bg-transparent py-2 text-right text-lg tabular-nums outline-none" />
          <span className="w-8 text-sm text-muted">{unit}</span>
        </label>
      ))}
      {macroCals > 0 && Number(goals.calorie_goal) > 0 && (
        <p className="px-1 text-xs text-muted tabular-nums">
          Those macros add up to {Math.round(macroCals)} cal
          {Math.abs(macroCals - Number(goals.calorie_goal)) > 50 ? `, ${Math.abs(Math.round(macroCals - Number(goals.calorie_goal)))} ${macroCals > Number(goals.calorie_goal) ? "over" : "under"} your calorie goal.` : ", matching your calorie goal."}
        </p>
      )}
      {state?.error && <p className="text-sm text-danger">{state.error}</p>}
      <button disabled={pending} className="btn-primary w-full">{pending ? "Saving…" : "Save goals"}</button>
    </form>
  );
}
