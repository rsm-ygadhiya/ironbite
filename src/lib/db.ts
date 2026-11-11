import "server-only";

/**
 * Tiny SQL layer. In production DATABASE_URL points at Postgres (Neon/Supabase).
 * Without it, an embedded Postgres (PGlite) stores data in ./.data for local dev.
 */
type Row = Record<string, unknown>;
type Runner = (sql: string, params?: unknown[]) => Promise<Row[]>;

const SCHEMA = `
create table if not exists settings (
  id int primary key default 1 check (id = 1),
  calorie_goal int,
  protein_goal int,
  carbs_goal int,
  fat_goal int
);
insert into settings (id) values (1) on conflict do nothing;

create table if not exists food_entries (
  id serial primary key,
  day text not null,
  slot text not null default 'snack',
  name text not null,
  calories int not null,
  protein real,
  carbs real,
  fat real,
  servings real not null default 1,
  source text not null default 'manual',
  meal_id int,
  created_at timestamptz not null default now()
);
create index if not exists food_entries_day on food_entries (day);

create table if not exists saved_meals (
  id serial primary key,
  name text not null,
  calories int not null,
  protein real,
  carbs real,
  fat real,
  times_used int not null default 0,
  last_used_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists exercises (
  id serial primary key,
  name text not null unique,
  muscle text not null default 'other',
  created_at timestamptz not null default now()
);
insert into exercises (name, muscle) values
  ('Bench Press', 'chest'), ('Incline Dumbbell Press', 'chest'), ('Chest Fly', 'chest'), ('Dips', 'chest'),
  ('Squat', 'legs'), ('Leg Press', 'legs'), ('Romanian Deadlift', 'legs'), ('Lunge', 'legs'),
  ('Leg Curl', 'legs'), ('Leg Extension', 'legs'), ('Calf Raise', 'legs'),
  ('Deadlift', 'back'), ('Barbell Row', 'back'), ('Pull-up', 'back'), ('Lat Pulldown', 'back'), ('Seated Cable Row', 'back'),
  ('Overhead Press', 'shoulders'), ('Lateral Raise', 'shoulders'), ('Face Pull', 'shoulders'),
  ('Bicep Curl', 'arms'), ('Hammer Curl', 'arms'), ('Tricep Pushdown', 'arms'), ('Skull Crusher', 'arms'),
  ('Plank', 'core'), ('Cable Crunch', 'core')
on conflict (name) do nothing;

create table if not exists gym_sets (
  id serial primary key,
  day text not null,
  exercise_id int not null references exercises(id) on delete cascade,
  reps int not null,
  weight real not null default 0,
  is_pr boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists gym_sets_day on gym_sets (day);
create index if not exists gym_sets_ex on gym_sets (exercise_id, day);
`;

const globalForDb = globalThis as unknown as { ironbiteDb?: Promise<Runner> };

async function connect(): Promise<Runner> {
  let run: Runner;
  if (process.env.DATABASE_URL) {
    const { default: postgres } = await import("postgres");
    const sql = postgres(process.env.DATABASE_URL, { max: 3, prepare: false });
    run = async (q, p = []) => (await sql.unsafe(q, p as never[])) as unknown as Row[];
    await sql.unsafe(SCHEMA);
  } else {
    if (process.env.VERCEL) throw new Error("DATABASE_URL is not set. Add a Postgres database in Vercel.");
    const { mkdir } = await import("node:fs/promises");
    await mkdir("./.data", { recursive: true });
    const { PGlite } = await import("@electric-sql/pglite");
    const db = await PGlite.create("./.data/pglite");
    run = async (q, p = []) => (await db.query<Row>(q, p)).rows;
    await db.exec(SCHEMA);
  }
  return run;
}

export async function query<T = Row>(sql: string, params: unknown[] = []): Promise<T[]> {
  globalForDb.ironbiteDb ??= connect().catch((e) => {
    globalForDb.ironbiteDb = undefined;
    throw e;
  });
  const run = await globalForDb.ironbiteDb;
  return (await run(sql, params)) as T[];
}
