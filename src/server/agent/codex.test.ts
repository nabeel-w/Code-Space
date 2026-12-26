import { describe, expect, it, vi } from "vitest";
import { readEvents, toAgentError } from "./codex";

vi.mock("server-only", () => ({}));

const lines = (...events: object[]) => events.map((event) => JSON.stringify(event)).join("\n");

describe("readEvents", () => {
  it("reads the thread, the last answer and the tokens, and skips warnings", () => {
    const output = lines(
      { type: "thread.started", thread_id: "t1" },
      { type: "item.completed", item: { type: "error", message: "a warning" } },
      { type: "item.completed", item: { type: "agent_message", text: "first" } },
      { type: "item.completed", item: { type: "agent_message", text: "last" } },
      { type: "turn.completed", usage: { input_tokens: 100, output_tokens: 5 } },
    );
    expect(readEvents(`WARNING: something\n${output}\n`)).toEqual({
      thread: "t1",
      text: "last",
      tokens: 105,
      error: null,
    });
  });

  it("reads why a turn failed", () => {
    expect(readEvents(lines({ type: "turn.failed", error: { message: "no" } })).error).toBe("no");
  });
});

// The messages of Codex 0.180.0.
describe("toAgentError", () => {
  it.each([
    ["You’ve hit your usage limit. Upgrade to Pro or try again at 1:58 AM.", "limit"],
    [
      "Your access token could not be refreshed because your refresh token was already used. Please log out and sign in again.",
      "expired",
    ],
    ["stream disconnected before completion", "failed"],
  ])("%s", (message, problem) => expect(toAgentError(message).problem).toBe(problem));
});
