"use client";

import { useSyncExternalStore } from "react";
import { todayIso } from "@/components/ui/calendar";

const subscribe = () => () => {};

/** The browser's local date as YYYY-MM-DD; empty on the server, where the user's day is unknown. */
export const useToday = () => useSyncExternalStore(subscribe, todayIso, () => "");
