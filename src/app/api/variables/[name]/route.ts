import { ApiError, readJson, withUser } from "@/server/api";
import { store } from "@/server/store";
import {
  deleteVariable,
  MAX_VARIABLES,
  setVariable,
  variableInput,
  variableName,
} from "@/server/variables";

type Context = RouteContext<"/api/variables/[name]">;

/** Adds a variable or replaces its value. */
export const PUT = withUser<Context>(async (request, user, { params }) => {
  const name = variableName.safeParse((await params).name);
  if (!name.success) throw new ApiError(400, `name: ${name.error.issues[0].message}`);
  const { value } = await readJson(request, variableInput);
  if (!(await setVariable(store(), user.id, name.data, value))) {
    throw new ApiError(409, `You can save up to ${MAX_VARIABLES} variables. Delete one first.`);
  }
  return new Response(null, { status: 204 });
});

export const DELETE = withUser<Context>(async (_request, user, { params }) => {
  if (!(await deleteVariable(store(), user.id, (await params).name))) {
    throw new ApiError(404, "Variable not found.");
  }
  return new Response(null, { status: 204 });
});
