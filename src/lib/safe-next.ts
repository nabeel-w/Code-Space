const HOME = "/workspace";

/** Where to go after signing in. Only paths inside the app, so a link cannot send people elsewhere. */
export function safeNext(value: unknown): string {
  if (typeof value !== "string" || !value.startsWith("/")) return HOME;
  const base = "http://app.invalid";
  try {
    const url = new URL(value, base);
    return url.origin === base ? url.pathname + url.search : HOME;
  } catch {
    return HOME;
  }
}
