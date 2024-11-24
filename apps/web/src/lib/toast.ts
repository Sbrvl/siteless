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
let deadline = 0;
let remaining = 0;
let paused = false;
let nextId = 1;

const emit = () => listeners.forEach((listener) => listener());

/** One toast at a time: a new one replaces the last. It stays 6 s, long enough to reach Undo. */
export function showToast(toast: Omit<Toast, "id">, ms = 6000) {
  clearTimeout(timer);
  paused = false;
  current = { ...toast, id: nextId++ };
  emit();
  startTimer(ms);
}

function startTimer(ms: number) {
  deadline = Date.now() + ms;
  timer = setTimeout(dismissToast, ms);
}

/** Holds the toast on screen while the pointer or focus is on it (WCAG 2.2.1). */
export function pauseToast() {
  if (!current || paused) return;
  clearTimeout(timer);
  paused = true;
  remaining = Math.max(0, deadline - Date.now());
}

/** Restarts the countdown with the time that was left when it paused. */
export function resumeToast() {
  if (!current || !paused) return;
  paused = false;
  startTimer(remaining);
}

export function dismissToast() {
  clearTimeout(timer);
  paused = false;
  current = null;
  emit();
}

/** The action of the toast on screen, for ⌘Z: it runs Undo if the toast offers one, never Retry or another action. */
export function runToastAction(): boolean {
  if (current?.action?.label !== "Undo") return false;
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
