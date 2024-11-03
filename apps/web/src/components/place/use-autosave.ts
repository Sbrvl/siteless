"use client";

import { useEffect, useRef, useState } from "react";

export type SaveState = "idle" | "saving" | "saved" | "failed";

/**
 * A text field that saves itself a moment after typing stops, and once more when it is left or the
 * card closes. Typing is never overwritten by the server's copy while a save is pending.
 */
export function useAutosave(saved: string, save: (text: string) => Promise<boolean>, delay = 800) {
  const [text, setText] = useState(saved);
  const [state, setState] = useState<SaveState>("idle");
  const latest = useRef({ text, saved, save });
  latest.current = { text, saved, save };

  // A new value from the server (another tab, an undo) shows when nothing typed is waiting.
  const [lastSaved, setLastSaved] = useState(saved);
  if (saved !== lastSaved) {
    setLastSaved(saved);
    if (text === lastSaved) setText(saved);
  }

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
    // flush reads the latest values through the ref.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, delay]);

  // The card closing (or moving to the next place) saves what was typed.
  // eslint-disable-next-line react-hooks/exhaustive-deps -- flush reads the latest values through the ref
  useEffect(() => () => void flush(), []);

  return { text, setText, state, flush };
}
