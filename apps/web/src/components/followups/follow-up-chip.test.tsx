import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { dueState } from "@/lib/api/follow-ups";
import { FollowUpChip } from "./follow-up-chip";

describe("dueState", () => {
  it("compares calendar dates with the caller's today", () => {
    expect(dueState("2026-12-18", "2026-12-19")).toBe("overdue");
    expect(dueState("2026-12-19", "2026-12-19")).toBe("today");
    expect(dueState("2027-01-02", "2026-12-19")).toBe("later");
    expect(dueState(null, "2026-12-19")).toBeNull();
  });
});

describe("FollowUpChip", () => {
  it("says when a follow-up is due, in words a screen reader reads too", () => {
    render(
      <>
        <FollowUpChip date="2026-12-17" today="2026-12-19" />
        <FollowUpChip date="2026-12-19" today="2026-12-19" />
        <FollowUpChip date="2026-12-22" today="2026-12-19" />
      </>,
    );
    expect(screen.getByText("Overdue · Thu, Dec 17")).toBeVisible();
    expect(screen.getByText("Follow-up overdue, was due Thursday, December 17, 2026")).toBeInTheDocument();
    expect(screen.getByText("Today")).toBeVisible();
    expect(screen.getByText("Follow-up on Tuesday, December 22, 2026")).toBeInTheDocument();
  });
});
