import type { Finding } from "@/server/threats/analyze";

/** An error from the API, with a message that can be shown as it is. */
export class ApiFailure extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly findings: Finding[] = [],
  ) {
    super(message);
  }
}

type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

export async function api<Result = void>(
  method: Method,
  path: string,
  body?: unknown,
  options?: RequestInit,
): Promise<Result> {
  let response: Response;
  try {
    response = await fetch(path, {
      method,
      ...(body !== undefined && {
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      }),
      ...options,
    });
  } catch {
    throw new ApiFailure("Could not reach the server. Check your connection and try again.", 0);
  }
  if (response.status === 204) return undefined as Result;
  if (!response.ok) throw await failureOf(response);
  return response.json().catch(() => null);
}

async function failureOf(response: Response): Promise<ApiFailure> {
  const data = await response.json().catch(() => null);
  const message = data?.error ?? "Something went wrong. Try again.";
  return new ApiFailure(message, response.status, data?.findings);
}

/** Posts to a route that answers with one JSON event per line, and passes them on as they come. */
export async function apiEvents<Event>(
  path: string,
  body: unknown,
  onEvent: (event: Event) => void,
  signal: AbortSignal,
): Promise<void> {
  try {
    const response = await fetch(path, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      signal,
    });
    if (!response.ok || !response.body) throw await failureOf(response);

    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
    let rest = "";
    for (;;) {
      const { value, done } = await reader.read();
      if (done) return;
      const lines = (rest + value).split("\n");
      rest = lines.pop()!;
      for (const line of lines) onEvent(JSON.parse(line));
    }
  } catch (error) {
    if (error instanceof ApiFailure) throw error;
    throw new ApiFailure("The connection was lost. Check it and try again.", 0);
  }
}

export const messageOf = (error: unknown): string =>
  error instanceof ApiFailure ? error.message : "Something went wrong. Try again.";
