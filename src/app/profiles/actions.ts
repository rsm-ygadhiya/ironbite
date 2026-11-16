"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { query } from "@/lib/db";
import { hashPassword, requireUser, sameSecret, stampOf, verifyPassword } from "@/lib/auth";
import { SESSION_COOKIE, makeSession } from "@/lib/session";
import { text, type FormState } from "@/lib/form";
import { LIMITS } from "@/lib/vocab";

const PASSWORD_TOO_SHORT = `Pick a password of at least ${LIMITS.passwordMin} characters.`;
const NO_SECRET = "APP_PASSCODE isn't set on the server yet.";

async function cookieOptions() {
  return {
    // Secure only when actually served over HTTPS, so plain-http testing on the home network still logs in.
    httpOnly: true, secure: (await headers()).get("x-forwarded-proto") === "https", sameSite: "lax" as const,
    path: "/", maxAge: 60 * 60 * 24 * 365,
  };
}

const slow = () => new Promise((r) => setTimeout(r, 700));

async function findByName(name: string) {
  const [p] = await query<{ id: number; password_hash: string | null }>(
    "select id, password_hash from profiles where lower(name) = lower($1) order by id limit 1", [name],
  );
  return p ?? null;
}

async function startSession(profileId: number, passwordHash: string): Promise<boolean> {
  const value = await makeSession(profileId, stampOf(passwordHash));
  if (!value) return false;
  (await cookies()).set(SESSION_COOKIE, value, await cookieOptions());
  return true;
}

export async function login(_: FormState, formData: FormData): Promise<FormState> {
  const name = text(formData.get("name"), LIMITS.nameMax);
  const password = text(formData.get("password"), 200);
  const p = name ? await findByName(name) : null;
  if (!p?.password_hash || !(await verifyPassword(password, p.password_hash))) {
    await slow();
    return { error: p && !p.password_hash ? "That name has no password yet. Use “Create an account” below." : "Wrong name or password." };
  }
  if (!(await startSession(p.id, p.password_hash))) return { error: NO_SECRET };
  redirect("/");
}

/**
 * Create your own username and password. The invite code (APP_PASSCODE) keeps strangers out, since the
 * site is on the public internet. A name that already exists but has never had a password is claimed
 * (keeping its data); otherwise a new profile is made.
 */
export async function signup(_: FormState, formData: FormData): Promise<FormState> {
  const code = process.env.APP_PASSCODE;
  if (!code) return { error: NO_SECRET };
  const name = text(formData.get("name"), LIMITS.nameMax);
  const password = text(formData.get("password"), 200);
  if (!sameSecret(text(formData.get("code"), 200), code)) {
    await slow();
    return { error: "Wrong invite code." };
  }
  if (name.length < 2) return { error: "Pick a username of at least 2 characters." };
  if (password.length < LIMITS.passwordMin) return { error: PASSWORD_TOO_SHORT };
  if (sameSecret(password, code)) return { error: "Pick a password that's different from the invite code." };
  const existing = await findByName(name);
  if (existing?.password_hash) return { error: "That username is taken. Sign in instead, or pick another." };
  const hash = await hashPassword(password);
  let id = existing?.id;
  if (id) {
    await query("update profiles set password_hash = $1 where id = $2 and password_hash is null", [hash, id]);
  } else {
    const [{ n }] = await query<{ n: number }>("select count(*)::int as n from profiles");
    if (n >= 8) return { error: "This app is full (8 people)." };
    [{ id }] = await query<{ id: number }>("insert into profiles (name, password_hash) values ($1, $2) returning id", [name, hash]);
  }
  await startSession(id, hash);
  redirect("/");
}

export async function logout() {
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/login");
}

export async function changePassword(_: FormState, formData: FormData): Promise<FormState> {
  const me = await requireUser();
  const [row] = await query<{ password_hash: string | null }>("select password_hash from profiles where id = $1", [me.id]);
  const next = text(formData.get("next"), 200);
  if (!(await verifyPassword(text(formData.get("current"), 200), row?.password_hash ?? null))) {
    await slow();
    return { error: "Current password is wrong." };
  }
  if (next.length < LIMITS.passwordMin) return { error: PASSWORD_TOO_SHORT };
  const hash = await hashPassword(next);
  await query("update profiles set password_hash = $1 where id = $2", [hash, me.id]);
  await startSession(me.id, hash);
  return { ok: "Password changed. Other devices have been signed out." };
}

export async function renameProfile(_: FormState, formData: FormData): Promise<FormState> {
  const me = await requireUser();
  const name = text(formData.get("name"), LIMITS.nameMax);
  if (!name) return { error: "A name can't be blank." };
  const other = await findByName(name);
  if (other && other.id !== me.id) return { error: "Someone else already uses that name." };
  await query("update profiles set name = $1 where id = $2", [name, me.id]);
  revalidatePath("/", "layout");
  return { ok: "Saved. Sign in with this name from now on." };
}
