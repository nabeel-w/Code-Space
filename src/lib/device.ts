/** The first match wins: most browsers also claim to be several others. */
const BROWSERS: [RegExp, string][] = [
  [/Edg/, "Edge"],
  [/OPR\//, "Opera"],
  [/SamsungBrowser/, "Samsung Internet"],
  [/Firefox|FxiOS/, "Firefox"],
  [/Chrome|CriOS/, "Chrome"],
  [/Safari/, "Safari"],
];
const SYSTEMS: [RegExp, string][] = [
  [/iPhone/, "iPhone"],
  [/iPad/, "iPad"],
  [/Android/, "Android"],
  [/Windows/, "Windows"],
  [/Mac OS X|Macintosh/, "Mac"],
  [/CrOS/, "ChromeOS"],
  [/Linux/, "Linux"],
];

const find = (names: [RegExp, string][], text: string) =>
  names.find(([pattern]) => pattern.test(text))?.[1];

/** Describes a user agent well enough to recognise your own device. */
export function describeDevice(userAgent: string | null): { name: string; mobile: boolean } {
  const text = userAgent ?? "";
  const system = find(SYSTEMS, text);
  return {
    name: [find(BROWSERS, text) ?? "Unknown browser", system].filter(Boolean).join(" on "),
    mobile: ["iPhone", "iPad", "Android"].includes(system ?? ""),
  };
}
