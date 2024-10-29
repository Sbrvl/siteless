/**
 * Calendar dates as "YYYY-MM-DD" strings. A follow-up is a day, not an instant (spec, PR B), so all
 * arithmetic runs in UTC where no day is 23 or 25 hours long. Weeks start on Monday (ISO 8601).
 */
export type IsoDate = string;

const DAY_MS = 86_400_000;

function toUtc(date: IsoDate): Date {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

function fromUtc(date: Date): IsoDate {
  return date.toISOString().slice(0, 10);
}

/** The caller's local calendar date. */
export function todayIso(now: Date = new Date()): IsoDate {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function addDays(date: IsoDate, days: number): IsoDate {
  return fromUtc(new Date(toUtc(date).getTime() + days * DAY_MS));
}

/** Same day in another month, clamped to that month's last day (Jan 31 + 1 month = Feb 28). */
export function addMonths(date: IsoDate, months: number): IsoDate {
  const source = toUtc(date);
  const first = new Date(Date.UTC(source.getUTCFullYear(), source.getUTCMonth() + months, 1));
  const lastDay = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  first.setUTCDate(Math.min(source.getUTCDate(), lastDay));
  return fromUtc(first);
}

/** 0 for Monday through 6 for Sunday. */
export function weekday(date: IsoDate): number {
  return (toUtc(date).getUTCDay() + 6) % 7;
}

export function startOfWeek(date: IsoDate): IsoDate {
  return addDays(date, -weekday(date));
}

export function sameMonth(a: IsoDate, b: IsoDate): boolean {
  return a.slice(0, 7) === b.slice(0, 7);
}

/** Six Monday-first weeks covering the month of the given date, padded with the days around it. */
export function monthGrid(date: IsoDate): IsoDate[][] {
  const first = startOfWeek(`${date.slice(0, 7)}-01`);
  return Array.from({ length: 6 }, (_, week) =>
    Array.from({ length: 7 }, (_, day) => addDays(first, week * 7 + day)),
  );
}

/** The shortcuts the place card offers for a follow-up. "Next week" is next Monday. */
export function quickPicks(today: IsoDate): { label: string; date: IsoDate }[] {
  return [
    { label: "Tomorrow", date: addDays(today, 1) },
    { label: "In 3 days", date: addDays(today, 3) },
    { label: "Next week", date: addDays(startOfWeek(today), 7) },
    { label: "In 2 weeks", date: addDays(today, 14) },
  ];
}

const formatters = {
  day: new Intl.DateTimeFormat("en", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" }),
  full: new Intl.DateTimeFormat("en", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }),
  month: new Intl.DateTimeFormat("en", { month: "long", year: "numeric", timeZone: "UTC" }),
  weekday: new Intl.DateTimeFormat("en", { weekday: "short", timeZone: "UTC" }),
};

/** "Mon, Dec 21". */
export const formatDay = (date: IsoDate) => formatters.day.format(toUtc(date));
/** "Monday, December 21, 2026", for screen readers. */
export const formatFullDate = (date: IsoDate) => formatters.full.format(toUtc(date));
/** "December 2026". */
export const formatMonth = (date: IsoDate) => formatters.month.format(toUtc(date));
/** "Mon" … "Sun". */
export const weekdayNames = () =>
  monthGrid("2026-01-01")[0].map((date) => formatters.weekday.format(toUtc(date)));
