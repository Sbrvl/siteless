import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MapPin } from "lucide-react";
import { describe, expect, it, vi } from "vitest";
import { Button } from "./button";
import { EmptyState } from "./empty-state";
import { ErrorState } from "./error-state";
import { SkeletonList } from "./skeleton";

describe("EmptyState", () => {
  it("titles the empty screen and offers its action", () => {
    render(
      <EmptyState icon={MapPin} title="No places here yet" description="Search a trade in this area.">
        <Button variant="primary">Search this area</Button>
      </EmptyState>,
    );
    expect(screen.getByRole("heading", { name: "No places here yet" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Search this area" })).toBeInTheDocument();
  });
});

describe("ErrorState", () => {
  it("is an alert with the fix and a working Retry", async () => {
    const onRetry = vi.fn();
    render(
      <ErrorState title="Could not load places" fix="Check that the API is running." onRetry={onRetry} />,
    );
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("Could not load places");
    expect(alert).toHaveTextContent("Check that the API is running.");
    await userEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it("disables Retry while retrying and hides it when there is nothing to retry", () => {
    const { rerender } = render(<ErrorState title="Down" fix="Wait." onRetry={() => {}} retrying />);
    expect(screen.getByRole("button", { name: "Retry" })).toBeDisabled();
    rerender(<ErrorState title="Down" fix="Wait." />);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});

describe("SkeletonList", () => {
  it("is one labelled status whose blocks are hidden from screen readers", () => {
    render(<SkeletonList count={3} />);
    const status = screen.getByRole("status", { name: "Loading places" });
    expect(status.querySelectorAll('[aria-hidden="true"]').length).toBe(15);
  });

  it("can say in words what it is waiting for", () => {
    render(
      <SkeletonList count={1} label="Searching" caption="Searching… places appear here as they are found." />,
    );
    expect(screen.getByRole("status", { name: "Searching" })).toHaveTextContent(
      "Searching… places appear here as they are found.",
    );
  });
});
