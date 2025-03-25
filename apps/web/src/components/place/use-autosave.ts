"use client";

import { useEffect, useRef, useState } from "react";

export type SaveState = "idle" | "saving" | "saved" | "failed";

/**
 * A text field that saves itself a moment after typing stops, and once more when it is left, the
 * card closes or the tab is hidden. Typing is never overwritten by the server's copy while a save is pending.
 */
export function useAutosave(saved: string, save: (text: string) => Promise<boolean>, delay = 800) {
  const [text, setText] = useState(saved);
  const [state, setState] = useState<SaveState>("idle");
  const latest = useRef({ text, saved, save });
  useEffect(() => {
    latest.current = { text, saved, save };
  });

  // A new value from the server (another tab, an undo) shows when nothing typed is waiting.
  const [lastSaved, setLastSaved] = useState(saved);
  if (saved !== lastSaved) {
    setLastSaved(saved);
    if (text === lastSaved) setText(saved);
  }

  // flush reads the latest values through the ref, so effects need not list it.
  const flush = async () => {
    const { text: current, saved: stored, save: send } = latest.current;
    if (current === stored) return;
    setState("saving");
    setState((await send(current)) ? "saved" : "failed");
  };

  useEffect(() => {
    if (text === latest.current.saved) return;
    const timer = setTimeout(() => void flush(), delay);
    return () => clearTimeout(timer);
  }, [text, delay]);

  // The card closing (or moving to the next place) saves what was typed.
  useEffect(() => () => void flush(), []);

  // Leaving the page: a hidden tab saves at once; a reload or close with text still unsaved asks first,
  // since a request started while the page unloads may never arrive.
  useEffect(() => {
    const onHidden = () => {
      if (document.visibilityState === "hidden") void flush();
    };
    const onLeave = (event: BeforeUnloadEvent) => {
      if (latest.current.text !== latest.current.saved) event.preventDefault();
    };
    document.addEventListener("visibilitychange", onHidden);
    window.addEventListener("beforeunload", onLeave);
    return () => {
      document.removeEventListener("visibilitychange", onHidden);
      window.removeEventListener("beforeunload", onLeave);
    };
  }, []);

  return { text, setText, state, flush };
}
