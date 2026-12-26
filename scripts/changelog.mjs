// Reads CHANGELOG.md for CI and releases.
//   node scripts/changelog.mjs notes 2.0.0        print the notes for a version
//   git diff --name-only A B | node scripts/changelog.mjs check
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/** Returns the body of a version's section, or null if it is missing or empty. */
export function sectionFor(changelog, version) {
  const lines = changelog.split(/\r?\n/);
  const start = lines.findIndex((line) => line.startsWith(`## [${version}]`));
  if (start === -1) return null;
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((line) => line.startsWith("## "));
  const body = (end === -1 ? rest : rest.slice(0, end)).join("\n").trim();
  return /^\s*[-*] \S/m.test(body) ? body : null;
}

const IGNORED = [/\.md$/, /^\.github\//, /^\.prettierignore$/, /\.test\.tsx?$/];

/** True when the changed files affect the app but the changelog was not touched. */
export function needsEntry(files) {
  const changed = files.map((file) => file.trim()).filter(Boolean);
  if (changed.includes("CHANGELOG.md")) return false;
  return changed.some((file) => !IGNORED.some((pattern) => pattern.test(file)));
}

function main([command, version]) {
  if (command === "notes" && version) {
    const notes = sectionFor(readFileSync("CHANGELOG.md", "utf8"), version);
    if (!notes) {
      console.error(`CHANGELOG.md has no entries under "## [${version}]".`);
      return 1;
    }
    console.log(notes);
    return 0;
  }
  if (command === "check") {
    if (needsEntry(readFileSync(0, "utf8").split("\n"))) {
      console.error(
        "This change affects the app but CHANGELOG.md was not updated.\n" +
          'Add a line under "Unreleased", or apply the "skip-changelog" label.',
      );
      return 1;
    }
    console.log("Changelog check passed.");
    return 0;
  }
  console.error("Usage: changelog.mjs notes <version> | changelog.mjs check < files");
  return 2;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}
