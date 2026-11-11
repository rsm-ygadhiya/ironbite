/** Single-user auth: the passcode in APP_PASSCODE unlocks a long-lived signed cookie. Edge- and Node-safe. */
export const SESSION_COOKIE = "ib_session";

export async function sessionToken(): Promise<string | null> {
  const pass = process.env.APP_PASSCODE;
  if (!pass) return null;
  const secret = process.env.SESSION_SECRET || pass;
  const data = new TextEncoder().encode(`ironbite:v1:${pass}:${secret}`);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function isValidSession(value: string | undefined): Promise<boolean> {
  const expected = await sessionToken();
  if (!expected || !value || value.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ value.charCodeAt(i);
  return diff === 0;
}
