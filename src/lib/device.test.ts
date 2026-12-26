import { expect, it } from "vitest";
import { describeDevice } from "./device";

const APPLE = "AppleWebKit/537.36 (KHTML, like Gecko)";
it.each([
  [
    `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) ${APPLE} Chrome/149.0 Safari/537.36`,
    "Chrome on Mac",
    false,
  ],
  [
    `Mozilla/5.0 (Windows NT 10.0; Win64) ${APPLE} Chrome/149.0 Safari/537.36 Edg/149.0`,
    "Edge on Windows",
    false,
  ],
  [
    `Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) ${APPLE} Version/26.1 Mobile Safari/604.1`,
    "Safari on iPhone",
    true,
  ],
  [
    `Mozilla/5.0 (Linux; Android 16) ${APPLE} Chrome/149.0 Mobile Safari/537.36`,
    "Chrome on Android",
    true,
  ],
  [
    "Mozilla/5.0 (X11; Linux x86_64; rv:148.0) Gecko/20100101 Firefox/148.0",
    "Firefox on Linux",
    false,
  ],
  ["curl/8.7.1", "Unknown browser", false],
  [null, "Unknown browser", false],
])("%s", (userAgent, name, mobile) => {
  expect(describeDevice(userAgent)).toEqual({ name, mobile });
});
