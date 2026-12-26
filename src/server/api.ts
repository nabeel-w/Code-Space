import "server-only";
import type { z } from "zod";
import { auth, currentUser } from "./auth";
import type { Denial } from "./quota";
import type { Finding } from "./threats/analyze";

type User = NonNullable<Awaited<ReturnType<typeof currentUser>>>;

/** An error whose message is safe to show to the user. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly details?: Record<string, unknown>,
    readonly headers?: Record<string, string>,
  ) {
    super(message);
  }
}

/** Explains why a run was refused. */
export function denied(denial: Denial): ApiError {
  if (denial.reason === "budget") {
    return new ApiError(
      503,
      "Code-Space has used its sandbox allowance for now. Please try again another day.",
      { reason: denial.reason },
    );
  }
  if (denial.reason === "agent-budget") {
    return new ApiError(
      503,
      "The agent has reached its limit for this month. You can still run your code.",
      { reason: denial.reason },
    );
  }
  const message =
    denial.reason === "agent-uses"
      ? `You have used the agent ${denial.limit} times today, which is the limit. It resets at midnight UTC.`
      : denial.reason === "rate"
        ? `Too many runs. Try again in ${denial.retryAfter} seconds.`
        : `This needs ${denial.needed} credit${denial.needed === 1 ? "" : "s"} and you have ${denial.left} left today. Credits reset at midnight UTC.`;
  return new ApiError(
    429,
    message,
    { reason: denial.reason },
    { "Retry-After": String(denial.retryAfter) },
  );
}

export const blocked = (findings: Finding[]) =>
  new ApiError(422, "This code was blocked because it looks harmful.", { findings });

/**
 * Wraps a route handler: requires a signed-in user, rejects cross-site writes,
 * and turns thrown ApiErrors into JSON responses.
 */
export function withUser<Context>(
  handler: (request: Request, user: User, context: Context) => Promise<Response>,
) {
  return async (request: Request, routeContext: Context): Promise<Response> => {
    try {
      if (request.method !== "GET" && request.method !== "HEAD") {
        const origin = request.headers.get("origin");
        const context = await auth().$context;
        if (!origin || !context.isTrustedOrigin(origin))
          throw new ApiError(403, "Untrusted origin.");
      }
      const user = await currentUser();
      if (!user) throw new ApiError(401, "Sign in to continue.");
      return await handler(request, user, routeContext);
    } catch (error) {
      if (error instanceof ApiError) {
        return Response.json(
          { error: error.message, ...error.details },
          { status: error.status, headers: error.headers },
        );
      }
      console.error(error);
      return Response.json({ error: "Something went wrong. Try again." }, { status: 500 });
    }
  };
}

/** Reads a JSON body, with a size limit applied before parsing. */
export async function readJson<Schema extends z.ZodType>(
  request: Request,
  schema: Schema,
  maxBytes = 256 * 1024,
): Promise<z.output<Schema>> {
  if (Number(request.headers.get("content-length") ?? 0) > maxBytes) {
    throw new ApiError(413, "Request is too large.");
  }
  const text = await request.text();
  if (Buffer.byteLength(text) > maxBytes) throw new ApiError(413, "Request is too large.");

  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    throw new ApiError(400, "Request body must be JSON.");
  }
  const result = schema.safeParse(body);
  if (!result.success) {
    const issue = result.error.issues[0];
    const field = issue?.path.join(".");
    throw new ApiError(400, field ? `${field}: ${issue.message}` : "Invalid request.");
  }
  return result.data;
}
