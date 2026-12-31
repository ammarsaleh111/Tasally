import { createHmac, timingSafeEqual } from "node:crypto";

export const IDENTITY_COOKIE = "tasally_identity_id";
const LEGACY_IDENTITY_COOKIE = "ammar_identity_id";

type CookieStore = { get(name: string): { value: string } | undefined };

export function readIdentityCookies(store: CookieStore): { id: string | null; needsRefresh: boolean } {
  const current = verifyIdentity(store.get(IDENTITY_COOKIE)?.value);
  if (current) return { id: current, needsRefresh: false };

  const legacy = verifyIdentity(store.get(LEGACY_IDENTITY_COOKIE)?.value);
  return { id: legacy, needsRefresh: legacy !== null };
}
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const lifetime = 2 * 365 * 24 * 60 * 60;

function signature(payload: string): string {
  const key = process.env.NEXTAUTH_SECRET;
  if (!key || key.length < 32) throw new Error("Guest identity signing requires NEXTAUTH_SECRET");
  return createHmac("sha256", key).update("tasally:guest:v1:" + payload).digest("base64url");
}

export function signIdentity(id: string): string {
  if (!uuid.test(id)) throw new Error("Invalid identity");
  const payload = id + "." + (Math.floor(Date.now() / 1000) + lifetime);
  return payload + "." + signature(payload);
}

export function verifyIdentity(value: string | null | undefined): string | null {
  if (!value) return null;
  const parts = value.split(".");
  if (parts.length !== 3 || !uuid.test(parts[0]) || !/^\d{10}$/.test(parts[1]) || !/^[A-Za-z0-9_-]{43}$/.test(parts[2])) return null;
  if (Number(parts[1]) <= Math.floor(Date.now() / 1000)) return null;
  try {
    const expected = Buffer.from(signature(parts[0] + "." + parts[1]));
    const actual = Buffer.from(parts[2]);
    return expected.length === actual.length && timingSafeEqual(expected, actual) ? parts[0] : null;
  } catch { return null; }
}
