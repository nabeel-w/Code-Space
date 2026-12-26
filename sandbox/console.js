// Sends console output and uncaught errors to the page that shows this preview.
(() => {
  if (window.parent === window) return;

  const show = (value) => {
    if (typeof value === "string") return value;
    if (value instanceof Error) return value.stack || String(value);
    try {
      return JSON.stringify(value) ?? String(value);
    } catch {
      return String(value);
    }
  };

  const format = ([first, ...rest]) => {
    if (typeof first !== "string") return [first, ...rest].map(show).join(" ");
    const text = first.replace(/%([sdifoOc%])/g, (match, kind) => {
      if (kind === "%") return "%";
      if (!rest.length) return match;
      const value = rest.shift();
      return kind === "c" ? "" : show(value);
    });
    return [text, ...rest.map(show)].join(" ");
  };

  const send = (level, values) => {
    const text = format(values);
    if (text.startsWith("Download the React DevTools")) return;
    window.parent.postMessage({ type: "preview-console", level, text: text.slice(0, 4000) }, "*");
  };

  for (const level of ["log", "info", "warn", "error"]) {
    const original = console[level];
    console[level] = (...values) => {
      original.apply(console, values);
      send(level, values);
    };
  }
  addEventListener("error", (event) => send("error", [event.error ?? event.message]));
  addEventListener("unhandledrejection", (event) => send("error", [event.reason]));
})();
