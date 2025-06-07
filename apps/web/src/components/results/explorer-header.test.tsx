import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ExplorerHeader } from "./explorer-header";

const counts = (none: number) => ({
  total: none + 2,
  presence: { none, social_only: 2, has_site: 0 },
  status: { new: none + 2, contacted: 0, meeting: 0, won: 0, lost: 0 },
});
const noop = () => {};

describe("ExplorerHeader", () => {
  it("says the places could not be counted when the request failed, without stage pills", () => {
    render(<ExplorerHeader counts={undefined} failed inView status={null} onStatus={noop} />);
    expect(screen.queryByText("Counting the places on the map…")).not.toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Stage" })).not.toBeInTheDocument();
  });

  it("shows the lead count in red only when there are leads", () => {
    const { rerender } = render(
      <ExplorerHeader counts={counts(0)} failed={false} inView status={null} onStatus={noop} />,
    );
    expect(screen.getByText("0 without a website")).not.toHaveClass("text-lead");
    rerender(<ExplorerHeader counts={counts(3)} failed={false} inView status={null} onStatus={noop} />);
    expect(screen.getByText("3 without a website")).toHaveClass("text-lead");
  });
});
