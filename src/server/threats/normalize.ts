import type { LanguageId } from "@/lib/languages";

const HASH_COMMENTS = new Set<LanguageId>(["python", "ruby", "bash"]);

/**
 * Blanks out comments and keeps line numbers. This is a rough scanner, not a
 * parser, and hostile code can confuse it. That is why a match inside a comment
 * still flags a run instead of being ignored.
 */
export function stripComments(code: string, language: LanguageId): string {
  const hash = HASH_COMMENTS.has(language) || language === "php";
  const slash = !HASH_COMMENTS.has(language);
  let output = "";
  let quote = "";

  for (let i = 0; i < code.length; i++) {
    const char = code[i];
    if (quote) {
      output += char;
      if (char === "\\") output += code[++i] ?? "";
      else if (char === quote || (char === "\n" && quote !== "`")) quote = "";
      continue;
    }
    const startsWord = i === 0 || /\s/.test(code[i - 1]);
    if ((hash && char === "#" && startsWord) || (slash && code.startsWith("//", i))) {
      const end = code.indexOf("\n", i);
      if (end === -1) break;
      i = end - 1;
      continue;
    }
    if (slash && code.startsWith("/*", i)) {
      const end = code.indexOf("*/", i + 2);
      const comment = code.slice(i, end === -1 ? undefined : end + 2);
      output += comment.replace(/[^\n]/g, " ");
      i += comment.length - 1;
      continue;
    }
    if (char === '"' || char === "'" || char === "`") quote = char;
    output += char;
  }
  return output;
}

const MAX_DECODED = 64 * 1024;
const isText = (value: string) => value.length > 3 && /^[\t\n\r\x20-\x7e]+$/.test(value);

function unescape(code: string): string {
  return code
    .replace(/\\x([0-9a-f]{2})/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/\\u\{?([0-9a-f]{4})\}?/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/\\([0-3][0-7]{2})/g, (_, octal) => String.fromCharCode(parseInt(octal, 8)));
}

/** "a" + "b", "a" . "b" and "a" "b" become "ab". */
function joinStrings(code: string): string {
  return code.replace(/(["'`])[ \t]{0,20}[+.]?[ \t]{0,20}\1/g, (match) =>
    match.length > 2 ? "" : match,
  );
}

/** Lenient, like most decoders. Works in the browser too, for the demo on the home page. */
function fromBase64(value: string): string {
  const digits = value.replace(/-/g, "+").replace(/_/g, "/").replace(/=+$/, "");
  return atob(digits.length % 4 === 1 ? digits.slice(0, -1) : digits);
}

function* encodedStrings(code: string): Generator<string> {
  for (const [value] of code.matchAll(/[A-Za-z0-9+/_-]{12,}={0,2}/g)) {
    if (/^(?:[0-9a-f]{2})+$/i.test(value))
      yield value.replace(/../g, (pair) => String.fromCharCode(parseInt(pair, 16)));
    yield fromBase64(value);
  }
  // Character code lists, such as String.fromCharCode(47, 98) or [47, 98].
  for (const [value] of code.matchAll(/(?:\b(?:0x[0-9a-f]{2}|\d{2,3})\b\s{0,5},?\s{0,5}){5,}/gi)) {
    yield String.fromCharCode(
      ...value
        .split(/[\s,]+/)
        .filter(Boolean)
        .slice(0, 4096)
        .map(Number),
    );
  }
  for (const [, , value] of code.matchAll(/(["'`])([^"'`\n]{6,2000})\1/g)) {
    yield [...value].reverse().join("");
  }
}

/** Returns readable text hidden in the code. Follows encodings two levels deep. */
export function decodeHidden(code: string): string {
  const found = new Set<string>();
  let size = 0;
  let layer = [joinStrings(unescape(code))];
  if (layer[0] !== code) found.add(layer[0]);

  for (let depth = 0; depth < 2; depth++) {
    const next: string[] = [];
    for (const text of layer) {
      for (const decoded of encodedStrings(text)) {
        if (!isText(decoded) || found.has(decoded)) continue;
        size += decoded.length;
        if (size > MAX_DECODED) return [...found].join("\n");
        found.add(decoded);
        next.push(decoded);
      }
    }
    layer = next;
  }
  return [...found].join("\n");
}
