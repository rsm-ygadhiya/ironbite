import "server-only";
import { SEED_FOODS } from "./foods-seed";

/**
 * Tiny SQL layer. In production DATABASE_URL points at Postgres (Neon/Supabase).
 * Without it, an embedded Postgres (PGlite) stores data in ./.data.nosync for local dev.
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

-- Profiles: each person has their own goals, food log, saved meals and gym sets.
create table if not exists profiles (
  id serial primary key,
  name text not null,
  calorie_goal int,
  protein_goal int,
  carbs_goal int,
  fat_goal int,
  sex text,
  age int,
  height_cm real,
  weight_lb real,
  activity text,
  aim text,
  created_at timestamptz not null default now()
);
insert into profiles (id, name, calorie_goal, protein_goal, carbs_goal, fat_goal)
  select 1, 'Yug', calorie_goal, protein_goal, carbs_goal, fat_goal from settings
   where id = 1 and not exists (select 1 from profiles);
insert into profiles (id, name)
  select 2, 'Brother' where (select count(*) from profiles) = 1 and not exists (select 1 from profiles where id = 2);
select setval(pg_get_serial_sequence('profiles', 'id'), (select max(id) from profiles));
alter table food_entries add column if not exists profile_id int not null default 1;
alter table saved_meals add column if not exists profile_id int not null default 1;
alter table gym_sets add column if not exists profile_id int not null default 1;
create index if not exists food_entries_profile_day on food_entries (profile_id, day);
create index if not exists gym_sets_profile_day on gym_sets (profile_id, day);

-- Built-in food list (shared by all profiles).
create table if not exists foods (
  id serial primary key,
  name text not null unique,
  serving text not null,
  category text not null,
  calories real not null,
  protein real not null,
  carbs real not null,
  fat real not null
);

-- Scale readings (one per profile per day) and the coaching program built on them.
create table if not exists weigh_ins (
  profile_id int not null,
  day text not null,
  weight_lb real not null,
  created_at timestamptz not null default now(),
  primary key (profile_id, day)
);
alter table profiles add column if not exists goal_rate real;
alter table profiles add column if not exists goal_weight_lb real;
alter table profiles add column if not exists last_checkin text;
create table if not exists checkins (
  id serial primary key,
  profile_id int not null,
  day text not null,
  expenditure int not null,
  trend_lb real,
  avg_intake int,
  calorie_goal int,
  protein_goal int,
  carbs_goal int,
  fat_goal int,
  accepted boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists checkins_profile_day on checkins (profile_id, day);
`;

const q = (s: string) => `'${s.replace(/'/g, "''")}'`;
const FOODS_SQL = `insert into foods (name, serving, category, calories, protein, carbs, fat) values
${SEED_FOODS.map(([n, sv, c, cal, p, cb, f]) => `(${q(n)}, ${q(sv)}, ${q(c)}, ${cal}, ${p}, ${cb}, ${f})`).join(",\n")}
on conflict (name) do update set serving = excluded.serving, category = excluded.category,
  calories = excluded.calories, protein = excluded.protein, carbs = excluded.carbs, fat = excluded.fat;`;

const globalForDb = globalThis as unknown as { ironbiteDb?: Promise<Runner> };

async function connect(): Promise<Runner> {
  let run: Runner;
  if (process.env.DATABASE_URL) {
    const { default: postgres } = await import("postgres");
    const sql = postgres(process.env.DATABASE_URL, { max: 3, prepare: false });
    run = async (q, p = []) => (await sql.unsafe(q, p as never[])) as unknown as Row[];
    await sql.unsafe(SCHEMA);
    await sql.unsafe(FOODS_SQL);
  } else {
    if (process.env.VERCEL) throw new Error("DATABASE_URL is not set. Add a Postgres database in Vercel.");
    const { mkdir } = await import("node:fs/promises");
    const dir = process.env.IRONBITE_DATA_DIR || "./.data.nosync";
    await mkdir(dir, { recursive: true });
    const { PGlite } = await import("@electric-sql/pglite");
    const db = await PGlite.create(`${dir}/pglite`);
    run = async (q, p = []) => (await db.query<Row>(q, p)).rows;
    await db.exec(SCHEMA);
    await db.exec(FOODS_SQL);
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
