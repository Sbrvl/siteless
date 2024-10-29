import { describe, expect, it } from "vitest";
import {
  addDays,
  addMonths,
  formatDay,
  formatFullDate,
  monthGrid,
  quickPicks,
  startOfWeek,
  todayIso,
  weekday,
  weekdayNames,
} from "./calendar";
import { gridTarget } from "./calendar-grid";

describe("calendar dates", () => {
  it("adds days across month, year and daylight-saving boundaries", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
    expect(addDays("2026-03-28", 2)).toBe("2026-03-30");
    expect(addDays("2026-11-01", 1)).toBe("2026-11-02");
  });

  it("clamps the day when a month is shorter", () => {
    expect(addMonths("2026-01-31", 1)).toBe("2026-02-28");
    expect(addMonths("2028-01-31", 1)).toBe("2028-02-29");
    expect(addMonths("2026-12-15", 1)).toBe("2027-01-15");
    expect(addMonths("2026-01-15", -12)).toBe("2025-01-15");
  });

  it("starts weeks on Monday", () => {
    expect(weekday("2026-12-21")).toBe(0);
    expect(weekday("2026-12-27")).toBe(6);
    expect(startOfWeek("2026-12-24")).toBe("2026-12-21");
    expect(weekdayNames()).toEqual(["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]);
  });

  it("lays a month out as six Monday-first weeks", () => {
    const grid = monthGrid("2026-12-19");
    expect(grid).toHaveLength(6);
    expect(grid.every((week) => week.length === 7)).toBe(true);
    expect(grid[0][0]).toBe("2026-11-30");
    expect(grid[0][1]).toBe("2026-12-01");
    expect(grid[5][6]).toBe("2027-01-10");
  });

  it("reads today from local time, not UTC", () => {
    expect(todayIso(new Date(2026, 11, 19, 23, 30))).toBe("2026-12-19");
    expect(todayIso(new Date(2027, 0, 2, 0, 5))).toBe("2027-01-02");
  });

  it("offers tomorrow, three days, next Monday and two weeks", () => {
    expect(quickPicks("2026-12-19")).toEqual([
      { label: "Tomorrow", date: "2026-12-20" },
      { label: "In 3 days", date: "2026-12-22" },
      { label: "Next week", date: "2026-12-21" },
      { label: "In 2 weeks", date: "2027-01-02" },
    ]);
  });

  it("formats without shifting the day in any time zone", () => {
    expect(formatDay("2026-12-21")).toBe("Mon, Dec 21");
    expect(formatFullDate("2026-12-21")).toBe("Monday, December 21, 2026");
  });
});

describe("gridTarget", () => {
  it("moves by day, week, week edge and month", () => {
    expect(gridTarget("2026-12-23", "ArrowLeft", false)).toBe("2026-12-22");
    expect(gridTarget("2026-12-23", "ArrowRight", false)).toBe("2026-12-24");
    expect(gridTarget("2026-12-23", "ArrowUp", false)).toBe("2026-12-16");
    expect(gridTarget("2026-12-23", "ArrowDown", false)).toBe("2026-12-30");
    expect(gridTarget("2026-12-23", "Home", false)).toBe("2026-12-21");
    expect(gridTarget("2026-12-23", "End", false)).toBe("2026-12-27");
    expect(gridTarget("2026-12-23", "PageDown", false)).toBe("2027-01-23");
    expect(gridTarget("2026-12-23", "PageUp", true)).toBe("2025-12-23");
    expect(gridTarget("2026-12-23", "Enter", false)).toBeNull();
  });
});
