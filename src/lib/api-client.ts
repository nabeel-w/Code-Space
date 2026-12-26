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
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const message = data?.error ?? "Something went wrong. Try again.";
    throw new ApiFailure(message, response.status, data?.findings);
  }
  return data;
}

export const messageOf = (error: unknown): string =>
  error instanceof ApiFailure ? error.message : "Something went wrong. Try again.";
