import { cookies } from "next/headers";
import { PROFILE_COOKIE, listProfiles, requireSession } from "@/lib/auth";
import { chooseProfile } from "../actions";
import { ProfileEditor } from "./ProfileEditor";

const TINTS = ["bg-lime text-bg", "bg-carbs text-bg", "bg-protein text-bg", "bg-fat text-bg", "bg-ink text-bg", "bg-danger text-bg"];

export default async function ProfilesPage() {
  await requireSession();
  const [profiles, jar] = await Promise.all([listProfiles(), cookies()]);
  const current = Number(jar.get(PROFILE_COOKIE)?.value);
  return (
    <main className="pt-safe px-6 pb-16">
      <h1 className="mt-10 text-center font-display text-3xl tracking-tight">Who’s logging?</h1>
      <p className="mt-2 text-center text-sm text-muted">Each profile keeps its own food, gym sets and goals. This phone remembers your pick.</p>
      <div className="mt-8 grid grid-cols-2 gap-3">
        {profiles.map((p, i) => (
          <form key={p.id} action={chooseProfile}>
            <input type="hidden" name="id" value={p.id} />
            <button className={`flex w-full flex-col items-center gap-3 rounded-3xl border bg-surface p-5 ${p.id === current ? "border-lime" : "border-line"}`}>
              <span className={`grid size-16 place-items-center rounded-full font-display text-2xl ${TINTS[i % TINTS.length]}`}>{p.name.slice(0, 1).toUpperCase()}</span>
              <span className="font-semibold">{p.name}</span>
              {p.id === current && <span className="-mt-2 text-xs text-lime">current</span>}
            </button>
          </form>
        ))}
      </div>
      <ProfileEditor profiles={profiles.map((p) => ({ id: p.id, name: p.name }))} />
    </main>
  );
}
