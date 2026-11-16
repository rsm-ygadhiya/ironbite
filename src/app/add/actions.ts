"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { query } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { dayHref, isISODay } from "@/lib/day";
import { numbers, text, type FormState } from "@/lib/form";
import { scale } from "@/lib/nutrition";
import { lookupBarcode, searchOnline, type OnlineFood } from "@/lib/off";
import { LIMITS, MACROS, isSlot, type Slot, type Source } from "@/lib/vocab";

function back(day: string): never {
  revalidatePath("/");
  redirect(dayHref("/", day));
}

type Item = { name: string; calories: number; protein: number | null; carbs: number | null; fat: number | null };

async function logEntry(profileId: number, day: string, slot: Slot, item: Item, servings: number, source: Source, mealId: number | null) {
  await query(
    `insert into food_entries (profile_id, day, slot, name, calories, protein, carbs, fat, servings, source, meal_id)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
    [profileId, day, slot, item.name, item.calories, item.protein, item.carbs, item.fat, servings, source, mealId],
  );
}

export async function addFood(_: FormState, formData: FormData): Promise<FormState> {
  const me = await requireUser();
  const day = text(formData.get("day"), 10);
  const slot = text(formData.get("slot"), 20);
  const name = text(formData.get("name"));
  const n = numbers(formData, { calories: { required: true, max: 20000 }, protein: { max: 2000 }, carbs: { max: 3000 }, fat: { max: 2000 } });
  if (!n.ok) {
    const macro = MACROS.find((m) => m.key === n.field);
    return { error: macro ? `${macro.label} has to be a number from 0 to ${n.max}, or left blank.` : "Calories are required, and every number has to be zero or more." };
  }
  if (!name) return { error: "Give it a name, even a rough one." };
  if (!isISODay(day) || !isSlot(slot)) return { error: "Something's off with the date or meal." };
  const given = text(formData.get("source"), 20);
  const source = given === "claude" || given === "label" || given === "online" ? given : "manual";
  const item = { ...n.values, name, calories: Math.round(n.values.calories) };

  let mealId: number | null = null;
  if (formData.get("save") === "on") {
    const [m] = await query<{ id: number }>(
      `insert into saved_meals (profile_id, name, calories, protein, carbs, fat, times_used, last_used_at)
       values ($1, $2, $3, $4, $5, $6, 1, now()) returning id`,
      [me.id, item.name, item.calories, item.protein, item.carbs, item.fat],
    );
    mealId = m.id;
  }
  await logEntry(me.id, day, slot, item, 1, source, mealId);
  back(day);
}

export async function logSavedMeal(formData: FormData) {
  const me = await requireUser();
  const id = Number(formData.get("meal_id"));
  const day = text(formData.get("day"), 10);
  const slot = text(formData.get("slot"), 20);
  const servings = Number(formData.get("servings") || 1);
  if (!Number.isInteger(id) || !isISODay(day) || !isSlot(slot) || !(servings > 0 && servings <= LIMITS.savedMealServingsMax)) return;
  const [m] = await query<Item>(
    "select name, calories, protein, carbs, fat from saved_meals where id = $1 and profile_id = $2", [id, me.id],
  );
  if (!m) return;
  await logEntry(me.id, day, slot, { name: m.name, ...scale(m, servings) }, servings, "meal", id);
  await query("update saved_meals set times_used = times_used + 1, last_used_at = now() where id = $1", [id]);
  back(day);
}

export async function logFood(formData: FormData) {
  const me = await requireUser();
  const id = Number(formData.get("food_id"));
  const day = text(formData.get("day"), 10);
  const slot = text(formData.get("slot"), 20);
  const qty = Number(formData.get("qty") || 1);
  if (!Number.isInteger(id) || !isISODay(day) || !isSlot(slot) || !(qty > 0 && qty <= LIMITS.servingsMax)) return;
  const [f] = await query<{ name: string; serving: string; calories: number; protein: number; carbs: number; fat: number }>(
    "select name, serving, calories, protein, carbs, fat from foods where id = $1", [id],
  );
  if (!f) return;
  await logEntry(me.id, day, slot, { name: `${f.name} (${f.serving})`, ...scale(f, qty) }, qty, "food", null);
  back(day);
}

export async function deleteEntry(formData: FormData) {
  const me = await requireUser();
  const id = Number(formData.get("id"));
  if (Number.isInteger(id)) await query("delete from food_entries where id = $1 and profile_id = $2", [id, me.id]);
  revalidatePath("/");
}

export async function copySlot(formData: FormData) {
  const me = await requireUser();
  const from = text(formData.get("from"), 10);
  const day = text(formData.get("day"), 10);
  const slot = text(formData.get("slot"), 20);
  if (!isISODay(from) || !isISODay(day) || !isSlot(slot) || from === day) return;
  await query(
    `insert into food_entries (profile_id, day, slot, name, calories, protein, carbs, fat, servings, source, meal_id)
     select profile_id, $3, slot, name, calories, protein, carbs, fat, servings, source, meal_id
       from food_entries where profile_id = $1 and day = $2 and slot = $4 order by created_at, id`,
    [me.id, from, day, slot],
  );
  revalidatePath("/");
}

export async function deleteSavedMeal(formData: FormData) {
  const me = await requireUser();
  const id = Number(formData.get("id"));
  if (Number.isInteger(id)) await query("delete from saved_meals where id = $1 and profile_id = $2", [id, me.id]);
  revalidatePath("/add");
}

export async function searchOnlineFoods(q: string): Promise<{ foods: OnlineFood[]; error?: string }> {
  await requireUser();
  const term = String(q ?? "").trim().slice(0, 80);
  if (term.length < LIMITS.searchMin) return { foods: [] };
  try {
    if (/^\d{8,14}$/.test(term)) {
      const f = await lookupBarcode(term);
      return f ? { foods: [f] } : { foods: [], error: "That barcode isn't in the database. Try Quick add or scan the label." };
    }
    return { foods: await searchOnline(term) };
  } catch {
    return { foods: [], error: "Couldn't reach the food database. Try again in a moment." };
  }
}
