import "server-only";
import { createSign } from "node:crypto";
import { outside } from "./mail/outside";

/** Talks to Google as the chapter's service account. That account can only open files somebody shared with its address. */
export class GoogleError extends Error {
  constructor(public status: number | "timeout" | "key") { super(`google_${status}`); }
}

const tokens = new Map<string, { value: Promise<string>; until: number }>();
const part = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");

/** Hosting settings often store the key on one line, with \n written out, sometimes inside quotes. */
const key = () => (process.env.GOOGLE_SERVICE_ACCOUNT_KEY ?? "").trim().replace(/^"|"$/g, "").replace(/\\n/g, "\n");

async function newToken(scope: string) {
  const address = "https://oauth2.googleapis.com/token", now = Math.floor(Date.now() / 1000);
  const body = `${part({ alg: "RS256", typ: "JWT" })}.${part({ iss: process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL, scope, aud: address, iat: now, exp: now + 3600 })}`;
  let signed: string;
  try { signed = createSign("RSA-SHA256").update(body).sign(key(), "base64url"); } catch { throw new GoogleError("key"); }
  const answer = await call(outside(address, "FAKE_GOOGLE_TOKEN"), {
    method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${body}.${signed}` }).toString(),
  });
  return ((await answer.json()) as { access_token: string }).access_token;
}

async function call(url: string, init: RequestInit) {
  let answer: Response;
  try { answer = await fetch(url, { ...init, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(10_000) }); } catch { throw new GoogleError("timeout"); }
  if (!answer.ok) {
    await answer.body?.cancel().catch(() => {});
    throw new GoogleError(answer.status);
  }
  return answer;
}

/** One token for an hour, shared by everyone who asks at once. A failed one is forgotten. */
function token(scope: string) {
  const known = tokens.get(scope);
  if (known && known.until > Date.now()) return known.value;
  const value = newToken(scope);
  tokens.set(scope, { value, until: Date.now() + 55 * 60_000 });
  value.catch(() => tokens.delete(scope));
  return value;
}

export async function google<T>(scope: string, url: string, body?: object): Promise<T> {
  const go = async () => (await call(url, {
    method: body ? "POST" : "GET", headers: { authorization: `Bearer ${await token(scope)}`, "content-type": "application/json" }, body: body && JSON.stringify(body),
  })).json() as Promise<T>;
  try { return await go(); } catch (e) {
    if (!(e instanceof GoogleError) || e.status !== 401) throw e;
    tokens.delete(scope);
    return go();
  }
}
