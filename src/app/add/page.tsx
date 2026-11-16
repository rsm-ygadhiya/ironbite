import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { getFoods, getSavedMeals } from "@/lib/data";
import { dayHref, dayParam, prettyDay, slotForNow, todayISO } from "@/lib/day";
import { isSlot } from "@/lib/vocab";
import { AddFood } from "./AddFood";

export default async function AddPage({ searchParams }: PageProps<"/add">) {
  const me = await requireUser();
  const sp = await searchParams;
  const today = todayISO();
  const day = dayParam(sp.day, today);
  const slot = isSlot(sp.slot) ? sp.slot : slotForNow();
  const [meals, foods] = await Promise.all([getSavedMeals(me.id), getFoods()]);
  return (
    <main className="pt-safe px-4 pb-16">
      <header className="flex items-center gap-3 py-2">
        <Link href={dayHref("/", day, "", today)} className="grid size-10 place-items-center rounded-full bg-surface text-xl" aria-label="Back">‹</Link>
        <h1 className="text-lg font-semibold">Log food · <span className="text-muted">{prettyDay(day)}</span></h1>
      </header>
      <AddFood day={day} initialSlot={slot} meals={meals} foods={foods} />
    </main>
  );
}
