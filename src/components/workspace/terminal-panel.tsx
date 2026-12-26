"use client";

import "@xterm/xterm/css/xterm.css";
import { FitAddon } from "@xterm/addon-fit";
import { Terminal } from "@xterm/xterm";
import { LoaderCircle, Square, SquareTerminal } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import type { LiveInfo, useLive } from "@/hooks/use-live";
import { api, ApiFailure } from "@/lib/api-client";
import { CREDIT_COST } from "@/lib/credits";
import { Notice } from "./notice";
import { TimeLeft } from "./time-left";

export type TerminalInfo = LiveInfo & { token: string };
type File = { name: string; content: string } | null;

const THEME = {
  background: "#050805",
  foreground: "#c9f5d3",
  cursor: "#00ff66",
  cursorAccent: "#050805",
  selectionBackground: "#00ff6640",
  green: "#00d957",
  brightGreen: "#00ff66",
  red: "#ff6b6b",
  brightRed: "#ff8f8f",
  yellow: "#ffcc4d",
  blue: "#5c9cfa",
  brightBlue: "#8ab8ff",
  cyan: "#5cc8fa",
  magenta: "#f79ac0",
  brightBlack: "#6f9a7b",
};

export function TerminalPanel({
  live,
  onStart,
  file,
}: {
  live: ReturnType<typeof useLive<TerminalInfo>>;
  onStart: () => void;
  /** Kept up to date in the terminal's home folder. */
  file: File;
}) {
  const { state, stop, end } = live;
  const button = (label: string) => (
    <Button onClick={onStart}>
      <SquareTerminal aria-hidden /> {label}
    </Button>
  );

  switch (state.status) {
    case "starting":
      return (
        <div className="flex items-center gap-2 p-4 font-mono text-sm text-primary" role="status">
          <LoaderCircle className="size-4 animate-spin" aria-hidden /> Booting a microVM…
        </div>
      );
    case "running":
      return (
        <Session key={state.info.id} info={state.info} file={file} onStop={stop} onEnd={end} />
      );
    case "ended":
      return (
        <Notice icon={SquareTerminal} title="The terminal has ended" action={button("Start again")}>
          {state.reason} Its files are gone.
        </Notice>
      );
    case "idle":
      return state.error ? (
        <Notice icon={SquareTerminal} title={state.error.message} action={button("Try again")} />
      ) : (
        <Notice icon={SquareTerminal} title="Open a terminal" action={button("Start terminal")}>
          A real Linux shell with every language installed, and no network. It costs{" "}
          {CREDIT_COST.terminal} credits and runs for up to 20 minutes.
        </Notice>
      );
  }
}

// Close codes sent by sandbox/terminal/server.mjs.
const NORMAL = 1000;
const REPLACED = 4409;
const MAX_FAILURES = 4;
const PING_MS = 10_000;
/** A connection that leaves a message unanswered for this long is dead, even if it looks open. */
const SILENCE_MS = 5000;

function Session({
  info,
  file,
  onStop,
  onEnd,
}: {
  info: TerminalInfo;
  file: File;
  onStop: () => void;
  onEnd: (reason: string) => void;
}) {
  const element = useRef<HTMLDivElement>(null);
  const socket = useRef<WebSocket>(null);
  const latest = useRef({ file, onEnd });
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    latest.current = { file, onEnd };
  });

  useEffect(() => {
    const terminal = new Terminal({
      theme: THEME,
      fontFamily: getComputedStyle(document.body).getPropertyValue("--font-jetbrains"),
      fontSize: 14,
      cursorBlink: !matchMedia("(prefers-reduced-motion: reduce)").matches,
      scrollback: 2000,
    });
    const fit = new FitAddon();
    terminal.loadAddon(fit);
    terminal.open(element.current!);
    let done = false;
    let ready = false;
    let unconfirmed: string[] = []; // Input that the shell may not have received.
    let confirmed: number | undefined; // How many inputs it has received.
    let waitingSince = 0;
    let heardAt = 0;
    let failures = 0;
    let retry: ReturnType<typeof setTimeout>;

    const send = (message: object) => {
      if (socket.current?.readyState === WebSocket.OPEN) {
        socket.current.send(JSON.stringify(message));
      }
    };
    const ask = (message: object) => {
      waitingSince ||= Date.now();
      send(message);
    };
    const confirm = (received: number) => {
      unconfirmed = unconfirmed.slice(received - (confirmed ?? received));
      confirmed = received;
    };
    const finish = (reason: string) => {
      done = true;
      latest.current.onEnd(reason);
    };

    function connect(token: string) {
      const connection = new WebSocket(info.url);
      connection.binaryType = "arraybuffer";
      socket.current = connection;
      waitingSince = Date.now();
      connection.onopen = () => {
        const { cols, rows } = terminal;
        send({ type: "auth", token, cols, rows });
        // Sent right away, so that the file is there before the first command.
        const { file } = latest.current;
        if (file) send({ type: "file", ...file });
      };
      connection.onmessage = ({ data }) => {
        heardAt = Date.now();
        waitingSince = 0;
        if (typeof data !== "string") return terminal.write(new Uint8Array(data));
        const message = JSON.parse(data);
        if (message.type === "ready") {
          failures = 0;
          ready = true;
          confirm(message.received);
          for (const data of unconfirmed) ask({ type: "input", data });
          terminal.reset(); // The server sends the recent output again.
          setConnected(true);
        } else if (message.type === "ack") {
          confirm(message.received);
        } else if (message.type === "end") {
          finish(
            message.reason === "exit" ? "The shell was closed." : "It printed too much output.",
          );
        }
      };
      connection.onclose = ({ code }) => {
        if (done || code === NORMAL) return;
        if (code === REPLACED) return finish("It was opened somewhere else.");
        reconnect();
      };
    }

    const watch = setInterval(() => {
      const connection = socket.current;
      if (waitingSince && Date.now() - waitingSince > SILENCE_MS) {
        // Closing a dead connection can take minutes, so do not wait for it.
        connection!.onmessage = connection!.onclose = connection!.onopen = null;
        connection!.close();
        reconnect();
      } else if (ready && !waitingSince && Date.now() - heardAt > PING_MS) {
        ask({ type: "ping" });
      }
    }, 1000);

    // Connections can drop while the sandbox and its shell carry on.
    function reconnect() {
      setConnected(false);
      ready = false;
      waitingSince = 0;
      failures += 1;
      if (failures > MAX_FAILURES) {
        return finish("It stopped answering. It may have used all of its CPU time.");
      }
      retry = setTimeout(
        async () => {
          try {
            const { token } = await api<{ token: string }>(
              "POST",
              `/api/sandboxes/${info.id}/token`,
            );
            if (!done) connect(token);
          } catch (error) {
            if (done) return;
            if (error instanceof ApiFailure && error.status === 410) finish("Its time ran out.");
            else reconnect();
          }
        },
        500 * 2 ** (failures - 1),
      );
    }

    const typing = terminal.onData((data) => {
      unconfirmed.push(data);
      if (ready) ask({ type: "input", data });
    });
    const sizing = terminal.onResize(({ cols, rows }) => send({ type: "resize", cols, rows }));
    const observer = new ResizeObserver(() => {
      // Hidden panes have no size, and fitting to one would shrink the shell to nothing.
      if (element.current?.offsetWidth) fit.fit();
    });
    observer.observe(element.current!);
    connect(info.token);
    terminal.focus();

    return () => {
      done = true;
      clearTimeout(retry);
      clearInterval(watch);
      observer.disconnect();
      typing.dispose();
      sizing.dispose();
      socket.current?.close();
      terminal.dispose();
    };
  }, [info]);

  useEffect(() => {
    if (!file || !connected) return;
    const timer = setTimeout(() => {
      socket.current?.send(JSON.stringify({ type: "file", ...file }));
    }, 500);
    return () => clearTimeout(timer);
  }, [file, connected]);

  return (
    <div className="flex h-full flex-col">
      <div className="flex shrink-0 items-center gap-2 border-b px-3 py-1 text-xs text-muted-foreground">
        <span
          className={`size-2 shrink-0 rounded-full ${connected ? "bg-primary" : "animate-pulse bg-warning"}`}
          aria-hidden
        />
        <span role="status">{connected ? "Connected" : "Connecting…"}</span>
        {file && <span className="truncate font-mono">~/{file.name} follows the editor</span>}
        <span className="flex-1" />
        <TimeLeft until={info.endsAt} />
        <Button variant="ghost" size="sm" onClick={onStop}>
          <Square aria-hidden /> Stop
        </Button>
      </div>
      <div ref={element} className="min-h-0 flex-1 overflow-hidden p-2" />
    </div>
  );
}
