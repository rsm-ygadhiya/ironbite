import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { getSavedMeals } from "@/lib/data";
import { isISODay, isSlot, prettyDay, slotForNow, todayISO } from "@/lib/day";
import { AddFood } from "./AddFood";

export default async function AddPage({ searchParams }: PageProps<"/add">) {
  await requireUser();
  const sp = await searchParams;
  const today = todayISO();
  const day = isISODay(sp.day) ? sp.day : today;
  const slot = isSlot(sp.slot) ? sp.slot : slotForNow();
  const meals = await getSavedMeals();
  return (
    <main className="pt-safe px-4 pb-16">
      <header className="flex items-center gap-3 py-2">
        <Link href={day === today ? "/" : `/?day=${day}`} className="grid size-10 place-items-center rounded-full bg-surface text-xl" aria-label="Back">‹</Link>
        <h1 className="text-lg font-semibold">Log food · <span className="text-muted">{prettyDay(day)}</span></h1>
      </header>
      <AddFood day={day} initialSlot={slot} meals={meals} />
    </main>
  );
}
