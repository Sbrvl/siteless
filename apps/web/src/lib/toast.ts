"use client";

import { useSyncExternalStore } from "react";

export type Toast = {
  id: number;
  message: string;
  action?: { label: string; run: () => void };
};

const listeners = new Set<() => void>();
let current: Toast | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
let nextId = 1;

const emit = () => listeners.forEach((listener) => listener());

/** One toast at a time: a new one replaces the last. It stays 6 s, long enough to reach Undo. */
export function showToast(toast: Omit<Toast, "id">, ms = 6000) {
  clearTimeout(timer);
  current = { ...toast, id: nextId++ };
  emit();
  timer = setTimeout(dismissToast, ms);
}

export function dismissToast() {
  clearTimeout(timer);
  current = null;
  emit();
}

/** The action of the toast on screen, for ⌘Z: it runs Undo if the toast offers one. */
export function runToastAction(): boolean {
  if (!current?.action) return false;
  const { run } = current.action;
  dismissToast();
  run();
  return true;
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const useToast = () =>
  useSyncExternalStore(
    subscribe,
    () => current,
    () => null,
  );
