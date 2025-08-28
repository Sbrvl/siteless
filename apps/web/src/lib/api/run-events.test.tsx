import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { applyRunEvent, INITIAL_PROGRESS, useRunEvents } from "./run-events";

class FakeEventSource {
  static CONNECTING = 0;
  static OPEN = 1;
  static CLOSED = 2;
  static last: FakeEventSource;
  readyState = FakeEventSource.CONNECTING;
  onopen: (() => void) | null = null;
  onerror: (() => void) | null = null;
  listeners = new Map<string, (event: MessageEvent<string>) => void>();
  close = vi.fn(() => {
    this.readyState = FakeEventSource.CLOSED;
  });

  constructor(public url: string) {
    FakeEventSource.last = this;
  }

  addEventListener(kind: string, listener: (event: MessageEvent<string>) => void) {
    this.listeners.set(kind, listener);
  }

  emit(kind: string, payload: object, id = "") {
    act(() =>
      this.listeners.get(kind)?.(new MessageEvent(kind, { data: JSON.stringify(payload), lastEventId: id })),
    );
  }

  /** The browser's behaviour after an error response: onerror with the stream closed for good. */
  fail() {
    this.readyState = FakeEventSource.CLOSED;
    act(() => this.onerror?.());
  }
}

beforeEach(() => vi.stubGlobal("EventSource", FakeEventSource));
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("useRunEvents", () => {
  it("subscribes to the run's stream through the web origin", () => {
    renderHook(() => useRunEvents("abc"));
    expect(FakeEventSource.last.url).toBe("/api/runs/abc/events");
  });

  it("tracks status, query progress and cost", () => {
    const { result } = renderHook(() => useRunEvents("abc"));
    const source = FakeEventSource.last;
    act(() => {
      source.readyState = FakeEventSource.OPEN;
      source.onopen?.();
    });
    source.emit("status", { status: "searching", queries: 56 });
    source.emit("cost", { queries: 3, credits: 9, usd: 0.009, done: 3 });
    expect(result.current).toMatchObject({
      status: "searching",
      total: 56,
      done: 3,
      usd: 0.009,
      connection: "open",
    });
  });

  it("starts from nothing when another run opens, not from the last run's numbers", () => {
    const { result, rerender } = renderHook(({ id }) => useRunEvents(id), { initialProps: { id: "run-a" } });
    FakeEventSource.last.emit("status", { status: "done", queries: 56 });
    FakeEventSource.last.emit("cost", { queries: 56, credits: 56, usd: 0.05, done: 56 });
    expect(result.current).toMatchObject({ status: "done", done: 56 });
    rerender({ id: "run-b" });
    expect(result.current).toMatchObject({
      status: INITIAL_PROGRESS.status,
      done: 0,
      total: INITIAL_PROGRESS.total,
    });
  });

  it("asks for a refetch when leads are stored", () => {
    const onLeads = vi.fn();
    renderHook(() => useRunEvents("abc", { onLeads }));
    FakeEventSource.last.emit("leads", { new: 4, merged: 1 });
    expect(onLeads).toHaveBeenCalledOnce();
  });

  it("closes the stream when the run ends so the browser does not reconnect", () => {
    const onEnd = vi.fn();
    const { result } = renderHook(() => useRunEvents("abc", { onEnd }));
    const source = FakeEventSource.last;
    source.emit("status", { status: "failed", error: "Serper rejected the key" });
    expect(source.close).toHaveBeenCalled();
    expect(onEnd).toHaveBeenCalledWith("failed");
    expect(result.current).toMatchObject({
      status: "failed",
      error: "Serper rejected the key",
      connection: "closed",
    });
  });

  it("reports a dropped connection as reconnecting while the browser retries", () => {
    const { result } = renderHook(() => useRunEvents("abc"));
    act(() => FakeEventSource.last.onerror?.());
    expect(result.current.connection).toBe("reconnecting");
  });

  it("opens a new stream with backoff after an error response, and refetches the run", () => {
    vi.useFakeTimers();
    const onDrop = vi.fn();
    const { result } = renderHook(() => useRunEvents("abc", { onDrop }));
    const first = FakeEventSource.last;
    first.fail();
    expect(onDrop).toHaveBeenCalledOnce();
    expect(result.current.connection).toBe("reconnecting");
    act(() => vi.advanceTimersByTime(999));
    expect(FakeEventSource.last).toBe(first);
    act(() => vi.advanceTimersByTime(1));
    expect(FakeEventSource.last).not.toBe(first);
    FakeEventSource.last.fail();
    act(() => vi.advanceTimersByTime(1999));
    const second = FakeEventSource.last;
    act(() => vi.advanceTimersByTime(1));
    expect(FakeEventSource.last).not.toBe(second);
  });

  it("skips events a new stream replays", () => {
    vi.useFakeTimers();
    const { result } = renderHook(() => useRunEvents("abc"));
    FakeEventSource.last.emit("error", { query: "q" }, "4");
    FakeEventSource.last.fail();
    act(() => vi.advanceTimersByTime(1000));
    FakeEventSource.last.emit("error", { query: "q" }, "4");
    FakeEventSource.last.emit("error", { query: "q2" }, "5");
    expect(result.current.failedQueries).toBe(2);
  });

  it("stops retrying once the run fetch says the run ended", () => {
    vi.useFakeTimers();
    const { result, rerender } = renderHook(({ settled }) => useRunEvents("abc", {}, settled), {
      initialProps: { settled: false },
    });
    const first = FakeEventSource.last;
    first.fail();
    rerender({ settled: true });
    act(() => vi.advanceTimersByTime(60_000));
    expect(FakeEventSource.last).toBe(first);
    expect(result.current.connection).toBe("closed");
  });

  it("closes a stream that keeps ending without a final event once the run has ended", () => {
    const { result, rerender } = renderHook(({ settled }) => useRunEvents("abc", {}, settled), {
      initialProps: { settled: true },
    });
    const source = FakeEventSource.last;
    source.emit("status", { status: "searching" }, "1");
    rerender({ settled: true });
    act(() => source.onerror?.());
    expect(source.close).toHaveBeenCalled();
    expect(result.current.connection).toBe("closed");
  });

  it("reports offline when the browser has no network, and reconnects when it is back", () => {
    vi.useFakeTimers();
    const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    const { result } = renderHook(() => useRunEvents("abc"));
    const first = FakeEventSource.last;
    first.fail();
    expect(result.current.connection).toBe("offline");
    online.mockReturnValue(true);
    act(() => window.dispatchEvent(new Event("online")));
    expect(FakeEventSource.last).not.toBe(first);
    online.mockRestore();
  });

  it("closes the stream on unmount", () => {
    const { unmount } = renderHook(() => useRunEvents("abc"));
    unmount();
    expect(FakeEventSource.last.close).toHaveBeenCalled();
  });
});

describe("applyRunEvent", () => {
  it("keeps the search in flight, its source and when it started", () => {
    const next = applyRunEvent(INITIAL_PROGRESS, {
      kind: "query_started",
      payload: { term: "plombier", city: "Nanterre", index: 2, source: "osm" },
      at: 5000,
    });
    expect(next.current).toEqual({ term: "plombier", city: "Nanterre", source: "osm", at: 5000 });
  });

  it("keeps the last finished query, its place count and when it arrived", () => {
    const next = applyRunEvent(INITIAL_PROGRESS, {
      kind: "query_done",
      payload: { query: "desentupidora Odivelas", language: "pt", places: 6, cached: false },
      at: 1000,
    });
    expect(next.lastQuery).toEqual({ query: "desentupidora Odivelas", places: 6, at: 1000 });
  });

  it("counts failed queries", () => {
    const next = applyRunEvent(INITIAL_PROGRESS, { kind: "error", payload: { query: "q", message: "429" } });
    expect(next.failedQueries).toBe(1);
  });

  it("keeps the total when a later status event has none", () => {
    const searching = applyRunEvent(INITIAL_PROGRESS, {
      kind: "status",
      payload: { status: "searching", queries: 8 },
    });
    const done = applyRunEvent(searching, { kind: "status", payload: { status: "done", error: null } });
    expect(done.total).toBe(8);
  });

  it("ignores unknown event kinds", () => {
    expect(applyRunEvent(INITIAL_PROGRESS, { kind: "future", payload: {} })).toBe(INITIAL_PROGRESS);
  });
});
