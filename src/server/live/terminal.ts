import { createHmac, hkdfSync, randomUUID } from "node:crypto";

const TOKEN_MS = 60_000;

/** A key for one terminal. Derived, so it does not have to be stored. */
export const terminalKey = (secret: string, id: string): string =>
  Buffer.from(hkdfSync("sha256", secret, id, "code-space terminal", 32)).toString("base64url");

/** Lets the browser connect once, within a minute. Checked by sandbox/terminal/server.mjs. */
export function terminalToken(secret: string, id: string, now = Date.now()): string {
  const claim = `${now + TOKEN_MS}.${randomUUID()}`;
  const signature = createHmac("sha256", terminalKey(secret, id)).update(claim);
  return `${claim}.${signature.digest("base64url")}`;
}
