import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { dayHref, dayParam, todayISO } from "@/lib/day";
import { listExercises } from "@/lib/gym";
import { Picker } from "./Picker";

export default async function PickPage({ searchParams }: PageProps<"/gym/pick">) {
  const me = await requireUser();
  const sp = await searchParams;
  const today = todayISO();
  const day = dayParam(sp.day, today);
  const added = String(sp.add ?? "").split(",").filter((s) => /^\d+$/.test(s));
  const exercises = await listExercises(me.id);
  const back = dayHref("/gym", day, added.length ? `add=${added.join(",")}` : "", today);
  return (
    <main className="pt-safe px-4 pb-16">
      <header className="flex items-center gap-3 py-2">
        <Link href={back} className="grid size-10 place-items-center rounded-full bg-surface text-xl" aria-label="Back">‹</Link>
        <h1 className="text-lg font-semibold">Add exercise</h1>
      </header>
      <Picker day={day} today={today} added={added} exercises={exercises} />
    </main>
  );
}
