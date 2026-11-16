"use client";

import { useActionState, useState } from "react";
import type { Profile } from "@/lib/auth";
import { DEFAULT_RATE, formulaExpenditure, targetsFor } from "@/lib/coach";
import type { FormState } from "@/lib/form";
import { ACTIVITIES, AIMS, MACROS, SEXES, type Activity, type Aim, type Sex } from "@/lib/vocab";
import { saveGoals } from "./actions";

const FIELDS = [
  { name: "calorie_goal", label: "Calories", unit: "kcal", text: "text-lime" },
  ...MACROS.map((m) => ({ name: m.goal, label: m.label, unit: "g", text: m.text })),
] as const;
type GoalKey = (typeof FIELDS)[number]["name"];

const SEX: Record<Sex, string> = { male: "Male", female: "Female" };
const ACTIVITY: Record<Activity, string> = { sedentary: "Mostly sitting", light: "Light (1–3 workouts/wk)", moderate: "Moderate (3–5/wk)", very: "Very active (6–7/wk)" };
const AIM: Record<Aim, string> = { cut: "Lose fat", maintain: "Maintain", bulk: "Build muscle" };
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
    lb: String(profile.weight_lb ?? ""), activity: profile.activity ?? "moderate", aim: profile.aim ?? "maintain",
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

  const macroCals = MACROS.reduce((sum, m) => sum + Number(goals[m.goal]) * m.kcal, 0);

  return (
    <form action={action} className="mt-2 space-y-3">
      <input type="hidden" name="next" value={next} />
      <section className="space-y-3 rounded-2xl border border-line bg-surface p-4">
        <h2 className="text-sm font-semibold">Work it out for me</h2>
        <div className="grid grid-cols-2 gap-2">
          <label className="block"><span className="mb-1 block text-xs text-muted">Sex</span>
            <select name="sex" value={body.sex} onChange={set("sex")} className="field">{SEXES.map((k) => <option key={k} value={k}>{SEX[k]}</option>)}</select>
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
              {ACTIVITIES.map((k) => <option key={k} value={k}>{ACTIVITY[k]}</option>)}
            </select>
          </label>
          <label className="block"><span className="mb-1 block text-xs text-muted">Aim</span>
            <select name="aim" value={body.aim} onChange={set("aim")} className="field">
              {AIMS.map((k) => <option key={k} value={k}>{AIM[k]}</option>)}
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
      {FIELDS.map(({ name, label, unit, text }) => (
        <label key={name} className="flex items-center gap-3 rounded-2xl border border-line bg-surface px-4 py-2">
          <span className={`w-20 text-sm font-semibold ${text}`}>{label}</span>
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
