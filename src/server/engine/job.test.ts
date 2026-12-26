import { describe, expect, it } from "vitest";
import { LANGUAGES } from "@/lib/languages";
import { createJob, readResult, RUNNER } from "./job";
import { EngineError } from "./types";

const stage = {
  stdout: "",
  stderr: "",
  exitCode: 0,
  signal: null,
  stoppedBy: null,
  durationMs: 5,
};

describe("createJob", () => {
  it.each(LANGUAGES.map((language) => language.id))("runs %s as the unprivileged user", (id) => {
    const job = createJob({ language: id, code: "code", stdin: "in", args: ["--flag"], env: {} });
    expect(job.user).toEqual(RUNNER);
    expect(Object.values(job.files)).toEqual(["code"]);
    expect(job.run.command.at(-1)).toBe("--flag");
    expect(job.compile?.command ?? []).not.toContain("--flag");
  });

  it("uses a unique id for every language", () => {
    expect(new Set(LANGUAGES.map((language) => language.id)).size).toBe(LANGUAGES.length);
  });
});

describe("readResult", () => {
  it("keeps compiler warnings when the program runs", () => {
    const output = JSON.stringify({ compile: { ...stage, stderr: "warning\n" }, run: stage });
    expect(readResult(output)).toMatchObject({ status: "success", stderr: "warning\n" });
  });

  it("reports a compiler that ran out of time", () => {
    const output = JSON.stringify({ compile: { ...stage, exitCode: null, stoppedBy: "timeout" } });
    expect(readResult(output).status).toBe("timeout");
  });

  it.each(["", "not json", "{}", '{"run":{"exitCode":0}}'])("rejects %j", (output) => {
    expect(() => readResult(output)).toThrow(EngineError);
  });
});
