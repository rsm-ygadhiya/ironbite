/**
 * Per-person sessions. The cookie is `<profile id>.<stamp>.<signature>`: the signature proves the server
 * issued it, and the stamp ties it to the password that was current at sign-in, so changing a password
 * signs every other device out. Edge- and Node-safe (Web Crypto only).
 */
export const SESSION_COOKIE = "ib_session";

function secret(): string | null {
  return process.env.SESSION_SECRET || process.env.APP_PASSCODE || null;
}

async function sign(payload: string): Promise<string | null> {
  const s = secret();
  if (!s) return null;
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(`ironbite:v2:${s}`), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = await crypto.subtle.sign("HMAC", key, enc.encode(payload));
  return Array.from(new Uint8Array(mac), (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function makeSession(profileId: number, stamp: string): Promise<string | null> {
  const sig = await sign(`${profileId}.${stamp}`);
  return sig ? `${profileId}.${stamp}.${sig}` : null;
}

/** Verifies the signature only; the caller still checks the profile exists and the stamp is current. */
export async function readSession(value: string | undefined): Promise<{ profileId: number; stamp: string } | null> {
  const m = value?.match(/^(\d{1,9})\.([a-f0-9]{8,32})\.([a-f0-9]{64})$/);
  if (!m) return null;
  const expected = await sign(`${m[1]}.${m[2]}`);
  if (!expected) return null;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ m[3].charCodeAt(i);
  return diff === 0 ? { profileId: Number(m[1]), stamp: m[2] } : null;
}
