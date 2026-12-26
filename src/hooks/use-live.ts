"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api, ApiFailure } from "@/lib/api-client";

export type LiveInfo = { id: string; url: string; expiresAt: string; endsAt: string };

export type LiveState<Info extends LiveInfo> =
  | { status: "idle"; error?: ApiFailure }
  | { status: "starting" }
  | { status: "running"; info: Info }
  | { status: "ended"; reason: string };

const HEARTBEAT_MS = 60_000;
const failure = (error: unknown) =>
  error instanceof ApiFailure ? error : new ApiFailure("Something went wrong. Try again.", 0);

/** Starts a live sandbox, keeps it running while the page is open, and stops it afterwards. */
export function useLive<Info extends LiveInfo>(path: "/api/previews" | "/api/terminals") {
  const [state, setState] = useState<LiveState<Info>>({ status: "idle" });
  const current = useRef<string | null>(null);

  const release = useCallback(() => {
    const id = current.current;
    current.current = null;
    // keepalive lets the request finish even if the page is closing.
    if (id) api("DELETE", `/api/sandboxes/${id}`, undefined, { keepalive: true }).catch(() => {});
  }, []);

  const start = useCallback(
    async (body?: unknown): Promise<Info | null> => {
      release();
      setState({ status: "starting" });
      try {
        const info = await api<Info>("POST", path, body);
        current.current = info.id;
        setState({ status: "running", info });
        return info;
      } catch (error) {
        setState({ status: "idle", error: failure(error) });
        return null;
      }
    },
    [path, release],
  );

  const end = useCallback(
    (reason: string) => {
      release();
      setState({ status: "ended", reason });
    },
    [release],
  );

  const stop = useCallback(() => {
    release();
    setState({ status: "idle" });
  }, [release]);

  const id = state.status === "running" ? state.info.id : null;
  const endsAt = state.status === "running" ? state.info.endsAt : null;
  useEffect(() => {
    if (!id || !endsAt) return;
    const beat = setInterval(() => {
      api("POST", `/api/sandboxes/${id}/heartbeat`).catch((error) => {
        if (failure(error).status === 410) end("It was stopped because the page was inactive.");
      });
    }, HEARTBEAT_MS);
    const limit = setTimeout(
      () => end("It reached its time limit."),
      new Date(endsAt).getTime() - Date.now(),
    );
    return () => {
      clearInterval(beat);
      clearTimeout(limit);
    };
  }, [id, endsAt, end]);

  useEffect(() => {
    window.addEventListener("pagehide", release);
    return () => {
      window.removeEventListener("pagehide", release);
      release();
    };
  }, [release]);

  return { state, start, stop, end };
}
