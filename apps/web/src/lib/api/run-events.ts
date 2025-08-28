"use client";

import { useEffect, useReducer, useRef } from "react";
import type { RunStatus } from "./client";
import { isTerminal } from "@/lib/format";

export type Connection = "connecting" | "open" | "reconnecting" | "offline" | "closed";

export type RunProgress = {
  status: RunStatus | null;
  /** Queries searched so far, and how many the plan has once the worker reports it. */
  done: number;
  total: number | null;
  usd: number;
  credits: number;
  error: string | null;
  failedQueries: number;
  /** The last search the worker finished, from `query_done`, and when it arrived (ms). */
  lastQuery: { query: string; places: number; at: number } | null;
  /** The search in flight, from `query_started`, and when it started (ms). */
  current: { term: string; city: string; source: string; at: number } | null;
  connection: Connection;
};

export const INITIAL_PROGRESS: RunProgress = {
  status: null,
  done: 0,
  total: null,
  usd: 0,
  credits: 0,
  error: null,
  failedQueries: 0,
  lastQuery: null,
  current: null,
  connection: "connecting",
};

type Payload = Record<string, unknown>;
export type RunEvent =
  | { kind: string; payload: Payload; at?: number }
  | { kind: "connection"; connection: Connection }
  | { kind: "reset" };

const num = (value: unknown, fallback: number) => (typeof value === "number" ? value : fallback);

/** Fold one server event into the progress; unknown kinds are ignored so the API can add more. */
export function applyRunEvent(progress: RunProgress, event: RunEvent): RunProgress {
  if ("connection" in event) return { ...progress, connection: event.connection };
  if (!("payload" in event)) return INITIAL_PROGRESS;
  const { kind, payload, at = 0 } = event;
  switch (kind) {
    case "status":
      return {
        ...progress,
        status: payload.status as RunStatus,
        total: typeof payload.queries === "number" ? payload.queries : progress.total,
        error: typeof payload.error === "string" ? payload.error : progress.error,
      };
    case "cost":
      return {
        ...progress,
        done: num(payload.done, progress.done),
        usd: num(payload.usd, progress.usd),
        credits: num(payload.credits, progress.credits),
      };
    case "query_done":
      return {
        ...progress,
        lastQuery: { query: String(payload.query ?? ""), places: num(payload.places, 0), at },
      };
    case "query_started":
      return {
        ...progress,
        current: {
          term: String(payload.term ?? ""),
          city: String(payload.city ?? ""),
          source: String(payload.source ?? ""),
          at,
        },
      };
    case "error":
      return { ...progress, failedQueries: progress.failedQueries + 1 };
    default:
      return progress;
  }
}

const KINDS = ["status", "cost", "query_started", "query_done", "leads", "error"] as const;
const MAX_RETRY_MS = 30_000;

type Handlers = {
  /** New or merged leads were stored: refetch the list. */
  onLeads?: () => void;
  /** The run reached a terminal status. */
  onEnd?: (status: RunStatus) => void;
  /** The stream dropped: refetch the run, which may have ended without a final event. */
  onDrop?: () => void;
};

/**
 * Follows a run over SSE. The browser reconnects on its own after a dropped stream and sends
 * Last-Event-ID; after an error response it gives up, so the hook opens a new stream with backoff and
 * skips the events it has already seen. `settled` (the run fetch says the run ended) stops the retries.
 * With no run (the explorer, a plan) it opens nothing.
 */
export function useRunEvents(runId: string | null, handlers: Handlers = {}, settled = false): RunProgress {
  const [progress, dispatch] = useReducer(applyRunEvent, INITIAL_PROGRESS);
  const handlersRef = useRef(handlers);
  const settledRef = useRef(settled);
  useEffect(() => {
    handlersRef.current = handlers;
    settledRef.current = settled;
  });

  useEffect(() => {
    // The hook outlives a run (the map screen stays mounted): another run starts from nothing.
    dispatch({ kind: "reset" });
    if (runId === null) return;
    let source: EventSource | null = null;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let failures = 0;
    let lastId = 0;
    let ended = false;
    const finish = () => {
      ended = true;
      source?.close();
      dispatch({ kind: "connection", connection: "closed" });
    };
    const lost = (): Connection => (navigator.onLine === false ? "offline" : "reconnecting");

    const connect = () => {
      if (ended) return;
      const current = new EventSource(`/api/runs/${encodeURIComponent(runId)}/events`);
      source = current;
      current.onopen = () => {
        failures = 0;
        dispatch({ kind: "connection", connection: "open" });
      };
      current.onerror = () => {
        handlersRef.current.onDrop?.();
        if (settledRef.current) return finish();
        dispatch({ kind: "connection", connection: lost() });
        if (current.readyState !== EventSource.CLOSED) return;
        failures += 1;
        const delay = Math.min(MAX_RETRY_MS, 1000 * 2 ** (failures - 1));
        retry = setTimeout(() => (settledRef.current ? finish() : connect()), delay);
      };
      for (const kind of KINDS) {
        current.addEventListener(kind, (message: MessageEvent<string>) => {
          const id = Number(message.lastEventId);
          if (id) {
            // A new stream replays the run from the start; skip what was already applied.
            if (id <= lastId) return;
            lastId = id;
          }
          const payload = JSON.parse(message.data) as Payload;
          dispatch({ kind, payload, at: Date.now() });
          if (kind === "leads") handlersRef.current.onLeads?.();
          if (kind === "status" && isTerminal(payload.status as RunStatus)) {
            finish();
            handlersRef.current.onEnd?.(payload.status as RunStatus);
          }
        });
      }
    };
    const reconnectNow = () => {
      if (source?.readyState !== EventSource.CLOSED || ended) return;
      clearTimeout(retry);
      failures = 0;
      connect();
    };

    connect();
    window.addEventListener("online", reconnectNow);
    return () => {
      ended = true;
      clearTimeout(retry);
      source?.close();
      window.removeEventListener("online", reconnectNow);
    };
  }, [runId]);

  return progress;
}
