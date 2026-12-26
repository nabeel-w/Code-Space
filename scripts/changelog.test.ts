import { describe, expect, it } from "vitest";
import { needsEntry, sectionFor } from "./changelog.mjs";

const changelog = `# Changelog

## [Unreleased]

## [2.0.0] - 2026-12-27

### Added

- Sandboxes

## [1.0.0]

- First version
`;

describe("sectionFor", () => {
  it("returns only the requested version", () => {
    expect(sectionFor(changelog, "2.0.0")).toBe("### Added\n\n- Sandboxes");
  });

  it("reads the last section", () => {
    expect(sectionFor(changelog, "1.0.0")).toBe("- First version");
  });

  it("rejects missing and empty sections", () => {
    expect(sectionFor(changelog, "3.0.0")).toBeNull();
    expect(sectionFor(changelog, "Unreleased")).toBeNull();
  });

  it("does not match a version prefix", () => {
    expect(sectionFor(changelog, "2.0")).toBeNull();
  });
});

describe("needsEntry", () => {
  it("requires an entry when app code changes", () => {
    expect(needsEntry(["src/app/page.tsx"])).toBe(true);
  });

  it("passes when the changelog is updated", () => {
    expect(needsEntry(["src/app/page.tsx", "CHANGELOG.md"])).toBe(false);
  });

  it("ignores docs, workflows and tests", () => {
    expect(needsEntry(["README.md", ".github/workflows/ci.yml", "src/env.test.ts", ""])).toBe(
      false,
    );
  });
});
